"""Dual Documents (FR-40, NFR-12): saved versions of the client Project Scope Document and the developer SRS,
and no-login share links to one document of one version.

The documents are built by code in the browser from the review's records (frontend/src/lib/documents.ts), the
same way as the brief, so the AI never writes them. The server stores each saved pair as a numbered version
(v1, v2…) that is never edited, checks the shape and size, and masks phones and emails once more.

A share link shows exactly one document of one version: never the request, the review, notes, other versions or
the freelancer's account. Its token is random (24 bytes), it lasts 30 days and can be cancelled. Making a new link
for the same kind of document cancels the project's older one, so "the latest link" is the only live one.
"""

import json
import secrets
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, model_validator
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .auth import current_user, get_db
from .models import DocumentLink, DocumentVersion, Project, User, now
from .payments import branding_of
from .preprocess import mask_contacts
from .projects import _own

LINK_DAYS = 30
MAX_VERSIONS = 50
MAX_DOC_BYTES = 400_000

owner_router = APIRouter(prefix="/api/projects/{project_id}/documents", tags=["documents"])
public_router = APIRouter(prefix="/api/d", tags=["shared documents"])

Kind = Literal["client", "srs"]
Text = str


# ---------- the document shape (mirrors DocModel in frontend/src/lib/documents.ts) ----------
class DocLine(BaseModel):
    text: Text = Field(max_length=3000)
    status: Literal["agreed", "assumption", "open"] | None = None
    source: Text | None = Field(default=None, max_length=3000)


class DocBlock(BaseModel):
    type: Literal["heading", "paragraph", "list", "table", "note"]
    text: Text | None = Field(default=None, max_length=5000)
    level: Literal[3] | None = None
    lines: list[DocLine] | None = Field(default=None, max_length=600)
    head: list[Text] | None = Field(default=None, max_length=10)
    rows: list[list[Text]] | None = Field(default=None, max_length=600)

    @model_validator(mode="after")
    def _fits_type(self) -> "DocBlock":
        if self.type in ("heading", "paragraph", "note") and self.text is None:
            raise ValueError(f"a {self.type} needs text")
        if self.type == "list" and self.lines is None:
            raise ValueError("a list needs lines")
        if self.type == "table" and (self.head is None or self.rows is None):
            raise ValueError("a table needs head and rows")
        if self.rows and any(len(r) > 10 or any(len(c) > 3000 for c in r) for r in self.rows):
            raise ValueError("table row too large")
        return self


class DocModel(BaseModel):
    kind: Kind
    title: Text = Field(max_length=120)
    projectName: Text = Field(max_length=200)  # noqa: N815  (same name as the frontend)
    meta: list[tuple[Text, Text]] = Field(default_factory=list, max_length=12)
    blocks: list[DocBlock] = Field(max_length=600)


def _clean(doc: DocModel) -> dict:
    """The stored JSON: only known fields, and no phone number or email, even from a modified browser (NFR-4)."""
    raw = json.dumps(doc.model_dump(exclude_none=True), ensure_ascii=False)
    if len(raw.encode()) > MAX_DOC_BYTES:
        raise HTTPException(413, "This document is too large to save.")
    return json.loads(mask_contacts(raw))


class VersionIn(BaseModel):
    client: DocModel
    srs: DocModel

    @model_validator(mode="after")
    def _kinds(self) -> "VersionIn":
        if self.client.kind != "client" or self.srs.kind != "srs":
            raise ValueError("client must be the client document and srs the SRS")
        return self


class LinkIn(BaseModel):
    kind: Kind


class LinkOut(BaseModel):
    id: str
    kind: Kind
    token: str
    created_at: datetime
    expires_at: datetime
    active: bool


class VersionSummary(BaseModel):
    id: str
    number: int
    created_at: datetime
    links: list[LinkOut]


class VersionOut(VersionSummary):
    client: dict
    srs: dict


class SharedOut(BaseModel):
    """All a share link reveals: one document, its version number and dates."""

    document: dict
    version: int
    saved_at: datetime
    expires_at: datetime
    branding: dict | None = None  # FR-43: the freelancer's business name and logo, only while their Pro is on


# ---------- helpers ----------
def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _active(link: DocumentLink) -> bool:
    return not link.revoked and _aware(link.expires_at) > now()


def _link_out(link: DocumentLink) -> LinkOut:
    return LinkOut(
        id=link.id,
        kind=link.kind,  # type: ignore[arg-type]
        token=link.token,
        created_at=link.created_at,
        expires_at=link.expires_at,
        active=_active(link),
    )


def _links(version: DocumentVersion, db: Session) -> list[LinkOut]:
    rows = db.scalars(
        select(DocumentLink).where(DocumentLink.version_id == version.id).order_by(DocumentLink.created_at.desc())
    )
    return [_link_out(r) for r in rows]


def _summary(v: DocumentVersion, db: Session) -> VersionSummary:
    return VersionSummary(id=v.id, number=v.number, created_at=v.created_at, links=_links(v, db))


def _owned_version(project_id: str, version_id: str, user: User, db: Session) -> DocumentVersion:
    project = _own(project_id, user, db)  # 404 for someone else's project, 401 with no login
    v = db.get(DocumentVersion, version_id)
    if v is None or v.project_id != project.id:
        raise HTTPException(404, "Version not found.")
    return v


# ---------- the freelancer (owner only) ----------
@owner_router.post("", status_code=201)
def save_version(
    project_id: str, body: VersionIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> VersionOut:
    project = _own(project_id, user, db)
    last = db.scalar(select(func.max(DocumentVersion.number)).where(DocumentVersion.project_id == project.id)) or 0
    if last >= MAX_VERSIONS:
        raise HTTPException(409, f"A project keeps at most {MAX_VERSIONS} versions.")
    number = last + 1
    client, srs = _clean(body.client), _clean(body.srs)
    for doc in (client, srs):  # the version number is the server's, not the browser's
        doc["meta"] = [m for m in doc.get("meta", []) if m[0] != "Version"] + [["Version", f"v{number}"]]
    v = DocumentVersion(project_id=project.id, number=number, client=client, srs=srs)
    db.add(v)
    project.updated_at = now()
    db.commit()
    return VersionOut(**_summary(v, db).model_dump(), client=v.client, srs=v.srs)


@owner_router.get("")
def list_versions(
    project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> list[VersionSummary]:
    project = _own(project_id, user, db)
    rows = db.scalars(
        select(DocumentVersion).where(DocumentVersion.project_id == project.id).order_by(DocumentVersion.number.desc())
    )
    return [_summary(v, db) for v in rows]


@owner_router.get("/{version_id}")
def get_version(
    project_id: str, version_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> VersionOut:
    v = _owned_version(project_id, version_id, user, db)
    return VersionOut(**_summary(v, db).model_dump(), client=v.client, srs=v.srs)


@owner_router.post("/{version_id}/links", status_code=201)
def share_version(
    project_id: str,
    version_id: str,
    body: LinkIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> LinkOut:
    v = _owned_version(project_id, version_id, user, db)
    versions = select(DocumentVersion.id).where(DocumentVersion.project_id == v.project_id)
    db.execute(
        update(DocumentLink)
        .where(DocumentLink.version_id.in_(versions), DocumentLink.kind == body.kind)
        .values(revoked=True)
    )
    link = DocumentLink(
        version_id=v.id,
        kind=body.kind,
        token=secrets.token_urlsafe(24),
        expires_at=now() + timedelta(days=LINK_DAYS),
    )
    db.add(link)
    db.commit()
    return _link_out(link)


@owner_router.delete("/{version_id}/links/{link_id}", status_code=204)
def cancel_link(
    project_id: str,
    version_id: str,
    link_id: str,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> None:
    v = _owned_version(project_id, version_id, user, db)
    link = db.get(DocumentLink, link_id)
    if link is None or link.version_id != v.id:
        raise HTTPException(404, "Link not found.")
    link.revoked = True
    db.commit()


# ---------- public (no login) ----------
@public_router.get("/{token}")
def open_document(token: str, db: Session = Depends(get_db)) -> SharedOut:
    link = db.scalar(select(DocumentLink).where(DocumentLink.token == token)) if len(token) <= 64 else None
    if link is None:
        raise HTTPException(404, "This link doesn’t exist. Please check you copied all of it.")
    if link.revoked:
        raise HTTPException(410, "This link was cancelled or replaced. Ask for the latest one.")
    if _aware(link.expires_at) <= now():
        raise HTTPException(410, "This link has expired. Ask for a new one.")
    v = db.get(DocumentVersion, link.version_id)
    if v is None:
        raise HTTPException(404, "This document no longer exists.")
    return SharedOut(
        document=v.client if link.kind == "client" else v.srs,
        version=v.number,
        saved_at=v.created_at,
        expires_at=link.expires_at,
        branding=_branding(v, db),
    )


def _branding(v: DocumentVersion, db: Session) -> dict | None:
    project = db.get(Project, v.project_id)
    return branding_of(db.get(User, project.owner_id)) if project else None

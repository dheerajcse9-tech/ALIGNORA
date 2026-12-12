"""Instant Proposal + Scope Lock (FR-41, NFR-12).

- The rate card lives on the user (a small JSON column, like the welcome answers).
- A proposal is built BY CODE in the browser from the review and the rate card (frontend/src/lib/proposal.ts); the
  AI never sets a price. The server stores each sent version as a snapshot, checks its shape, adds up the totals
  itself and masks phones and emails again.
- The client opens a no-login link (/q/<token>), types their name and accepts. That version is then LOCKED:
  no endpoint can change or cancel it, and accepting twice is refused. Every version stays readable.
- A later change is a new version of kind "change", based on the latest accepted one. Accepting it locks it too.
- Only one version waits for the client at a time: sending a new one replaces (cancels) the older waiting one.
"""

import json
import secrets
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import func, select, update
from sqlalchemy.orm import Session

from .auth import current_user, get_db
from .client_links import _limit
from .models import Project, ProposalVersion, User, now
from .payments import branding_of
from .preprocess import mask_contacts
from .projects import _own

LINK_DAYS = 30
MAX_VERSIONS = 50
MAX_PRICE = 100_000_000
MAX_DAYS = 3650

rate_router = APIRouter(prefix="/api/rate-card", tags=["proposals"])
owner_router = APIRouter(prefix="/api/projects/{project_id}/proposals", tags=["proposals"])
public_router = APIRouter(prefix="/api/q", tags=["proposal link"])


# ---------- rate card ----------
class RateUnit(BaseModel):
    price: float = Field(0, ge=0, le=MAX_PRICE)
    days: float = Field(0, ge=0, le=MAX_DAYS)


class RateCard(BaseModel):
    base: RateUnit = RateUnit()
    page: RateUnit = RateUnit()
    feature: RateUnit = RateUnit()
    integration: RateUnit = RateUnit()
    dayRate: float = Field(0, ge=0, le=MAX_PRICE)  # noqa: N815  (same name as the frontend)


@rate_router.get("")
def get_rates(user: User = Depends(current_user)) -> RateCard:
    return RateCard.model_validate(user.rate_card) if user.rate_card else RateCard()


@rate_router.put("")
def save_rates(body: RateCard, user: User = Depends(current_user), db: Session = Depends(get_db)) -> RateCard:
    user.rate_card = body.model_dump()
    db.commit()
    return body


# ---------- the snapshot (mirrors ProposalSnapshot in frontend/src/lib/proposal.ts) ----------
Short = Field(max_length=300)
Long = Field(max_length=1000)


class Line(BaseModel):
    id: str = Field(max_length=64)
    unit: Literal["base", "page", "feature", "integration", "custom"]
    text: str = Short
    source: str = Long
    status: Literal["agreed", "assumption"] | None = None
    price: float = Field(ge=0, le=MAX_PRICE)
    days: float = Field(ge=0, le=MAX_DAYS)
    edited: bool = False


class Point(BaseModel):
    text: str = Long
    source: str = Long


class ScopePoint(BaseModel):
    category: str = Field(max_length=30)
    title: str = Short
    quote: str | None = Field(default=None, max_length=1000)
    status: Literal["included", "excluded"]


class Snapshot(BaseModel):
    kind: Literal["proposal", "change"]
    projectName: str = Field(max_length=200)  # noqa: N815
    projectType: Literal["website", "app", "design", "other"]  # noqa: N815
    lines: list[Line] = Field(max_length=200)
    open: list[Point] = Field(default_factory=list, max_length=200)
    excluded: list[Point] = Field(default_factory=list, max_length=200)
    included: list[Point] = Field(default_factory=list, max_length=200)
    scope: list[ScopePoint] = Field(default_factory=list, max_length=500)
    total: float = 0
    days: float = 0
    basedOn: int | None = None  # noqa: N815


def _clean(s: Snapshot) -> dict:
    """Totals are added up here, never trusted from the browser; no phone or email is stored (NFR-4)."""
    s.total = round(sum(line.price for line in s.lines), 2)
    s.days = round(sum(line.days for line in s.lines), 1)
    return json.loads(mask_contacts(json.dumps(s.model_dump(), ensure_ascii=False)))


class SendIn(BaseModel):
    snapshot: Snapshot


Status = Literal["waiting", "accepted", "cancelled", "expired"]


class VersionOut(BaseModel):
    id: str
    number: int
    kind: Literal["proposal", "change"]
    token: str
    status: Status
    created_at: datetime
    expires_at: datetime
    accepted_at: datetime | None
    accepted_name: str | None
    snapshot: dict


class PublicOut(BaseModel):
    """All the client's link reveals: this one version, who sent it (first name) and whether it is locked."""

    number: int
    kind: Literal["proposal", "change"]
    status: Status
    freelancer: str
    snapshot: dict
    expires_at: datetime
    accepted_at: datetime | None
    accepted_name: str | None
    branding: dict | None = None  # FR-43: the freelancer's business name and logo, only while their Pro is on


class AcceptIn(BaseModel):
    name: str = Field(max_length=200)


# ---------- helpers ----------
def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _status(v: ProposalVersion) -> Status:
    if v.accepted_at is not None:
        return "accepted"
    if v.revoked:
        return "cancelled"
    if _aware(v.expires_at) <= now():
        return "expired"
    return "waiting"


def _out(v: ProposalVersion) -> VersionOut:
    return VersionOut(
        id=v.id,
        number=v.number,
        kind=v.kind,  # type: ignore[arg-type]
        token=v.token,
        status=_status(v),
        created_at=v.created_at,
        expires_at=v.expires_at,
        accepted_at=v.accepted_at,
        accepted_name=v.accepted_name,
        snapshot=v.snapshot,
    )


def _latest_accepted(project_id: str, db: Session) -> ProposalVersion | None:
    return db.scalar(
        select(ProposalVersion)
        .where(ProposalVersion.project_id == project_id, ProposalVersion.accepted_at.is_not(None))
        .order_by(ProposalVersion.number.desc())
        .limit(1)
    )


# ---------- the freelancer (owner only: another user gets 404, no login 401) ----------
@owner_router.get("")
def list_versions(
    project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> list[VersionOut]:
    p = _own(project_id, user, db)
    rows = db.scalars(
        select(ProposalVersion).where(ProposalVersion.project_id == p.id).order_by(ProposalVersion.number.desc())
    )
    return [_out(v) for v in rows]


@owner_router.post("", status_code=201)
def send_version(
    project_id: str, body: SendIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> VersionOut:
    p = _own(project_id, user, db)
    snap = body.snapshot
    locked = _latest_accepted(p.id, db)
    if snap.kind == "proposal" and locked is not None:
        raise HTTPException(409, f"v{locked.number} is accepted and locked. Send a change request instead.")
    if snap.kind == "change":
        if locked is None:
            raise HTTPException(409, "A change request needs an accepted proposal first.")
        if snap.basedOn != locked.number:
            raise HTTPException(409, f"The accepted scope is now v{locked.number}. Check the message again.")
    last = db.scalar(select(func.max(ProposalVersion.number)).where(ProposalVersion.project_id == p.id)) or 0
    if last >= MAX_VERSIONS:
        raise HTTPException(409, f"A project keeps at most {MAX_VERSIONS} versions.")
    # Only one version waits for the client: an older waiting one is replaced.
    db.execute(
        update(ProposalVersion)
        .where(ProposalVersion.project_id == p.id, ProposalVersion.accepted_at.is_(None))
        .values(revoked=True)
    )
    v = ProposalVersion(
        project_id=p.id,
        number=last + 1,
        kind=snap.kind,
        snapshot=_clean(snap),
        token=secrets.token_urlsafe(24),
        expires_at=now() + timedelta(days=LINK_DAYS),
    )
    db.add(v)
    p.updated_at = now()
    db.commit()
    return _out(v)


@owner_router.delete("/{version_id}", status_code=204)
def cancel_version(
    project_id: str, version_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    p = _own(project_id, user, db)
    v = db.get(ProposalVersion, version_id)
    if v is None or v.project_id != p.id:
        raise HTTPException(404, "Version not found.")
    if v.accepted_at is not None:
        raise HTTPException(409, "An accepted version is locked and can't be cancelled.")
    v.revoked = True
    db.commit()


# ---------- the client (no login) ----------
def _by_token(token: str, db: Session) -> ProposalVersion:
    v = db.scalar(select(ProposalVersion).where(ProposalVersion.token == token)) if len(token) <= 64 else None
    if v is None:
        raise HTTPException(404, "This link doesn’t exist. Please check you copied all of it.")
    status = _status(v)
    if status == "cancelled":
        raise HTTPException(410, "This proposal was replaced or cancelled. Ask for the latest one.")
    if status == "expired":
        raise HTTPException(410, "This proposal has expired. Ask for a new one.")
    return v  # an accepted version stays readable for good


def _public(v: ProposalVersion, db: Session) -> PublicOut:
    project = db.get(Project, v.project_id)
    owner = db.get(User, project.owner_id) if project else None
    return PublicOut(
        number=v.number,
        kind=v.kind,  # type: ignore[arg-type]
        status=_status(v),
        freelancer=(owner.name.split() or ["Your freelancer"])[0] if owner else "Your freelancer",
        snapshot=v.snapshot,
        expires_at=v.expires_at,
        accepted_at=v.accepted_at,
        accepted_name=v.accepted_name,
        branding=branding_of(owner),
    )


@public_router.get("/{token}")
def open_proposal(token: str, db: Session = Depends(get_db)) -> PublicOut:
    return _public(_by_token(token, db), db)


@public_router.post("/{token}/accept")
def accept_proposal(token: str, body: AcceptIn, request: Request, db: Session = Depends(get_db)) -> PublicOut:
    _limit(request)
    v = _by_token(token, db)
    name = " ".join(body.name.split())
    if not 2 <= len(name) <= 80:
        raise HTTPException(422, "Please type your full name to accept.")
    if v.accepted_at is not None:
        raise HTTPException(409, "This version was already accepted and is locked.")
    if v.kind == "change":
        locked = _latest_accepted(v.project_id, db)
        if locked is None or v.snapshot.get("basedOn") != locked.number:
            raise HTTPException(409, "The scope changed since this request was sent. Ask for the latest one.")
    v.accepted_at = now()
    v.accepted_name = name
    db.commit()
    return _public(v, db)

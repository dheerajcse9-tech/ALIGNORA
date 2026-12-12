"""Saved projects, the "My work" dashboard (FR-16). Only the owner can see, change or delete a project.

A project stores the frontend's ReviewState (the AI result + the user's edits). Before saving, the request
sentences are masked again (NFR-4/NFR-10), so a stored project never holds a phone number or email the
client wrote, even if a modified browser sent one.
"""

import json
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .auth import current_user, get_db
from .models import ClientLink, ClientResponse, DocumentLink, DocumentVersion, Project, ProposalVersion, User, now
from .preprocess import mask_contacts
from .schemas import Review

Status = Literal["draft", "questions_sent", "client_answered", "ready"]
MAX_STATE_BYTES = 1_000_000

router = APIRouter(prefix="/api/projects", tags=["projects"])


class ProjectSummary(BaseModel):
    id: str
    name: str
    project_type: str
    status: Status
    readiness: int
    created_at: datetime
    updated_at: datetime


class ProjectOut(ProjectSummary):
    state: dict[str, Any]


class ProjectIn(BaseModel):
    state: dict[str, Any]
    readiness: int = Field(0, ge=0, le=100)
    status: Status = "draft"


class ProjectPatch(BaseModel):
    state: dict[str, Any] | None = None
    readiness: int | None = Field(None, ge=0, le=100)
    status: Status | None = None


def _clean_state(state: dict[str, Any]) -> tuple[dict[str, Any], Review]:
    """Checks the shape, masks the sentences again, and returns (state, review)."""
    if len(json.dumps(state)) > MAX_STATE_BYTES:
        raise HTTPException(413, "This project is too large to save.")
    try:
        review = Review.model_validate(state.get("review"))
    except ValidationError as e:
        raise HTTPException(400, "This doesn't look like an ALIGNORA review.") from e
    for s in review.sentences:
        s.text = mask_contacts(s.text)
    return {**state, "review": review.model_dump()}, review


def _name(state: dict[str, Any], review: Review) -> str:
    """The user's own name for the project wins over the AI's."""
    edits = state.get("edits") if isinstance(state.get("edits"), dict) else {}
    name = edits.get("projectName") if isinstance(edits.get("projectName"), str) else None
    return " ".join((name or review.project_name).split())[:120] or "New project"


def _summary(p: Project) -> ProjectSummary:
    return ProjectSummary.model_validate(p, from_attributes=True)


def _own(project_id: str, user: User, db: Session) -> Project:
    p = db.get(Project, project_id)
    if p is None or p.owner_id != user.id:
        raise HTTPException(404, "Project not found.")  # same answer for "not yours": don't reveal it exists
    return p


@router.get("")
def list_projects(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[ProjectSummary]:
    rows = db.scalars(select(Project).where(Project.owner_id == user.id).order_by(Project.updated_at.desc()))
    return [_summary(p) for p in rows]


@router.post("", status_code=201)
def create_project(body: ProjectIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectOut:
    state, review = _clean_state(body.state)
    p = Project(
        owner_id=user.id,
        name=_name(state, review),
        project_type=review.project_type,
        status=body.status,
        readiness=body.readiness,
        state=state,
    )
    db.add(p)
    db.commit()
    return ProjectOut(**_summary(p).model_dump(), state=p.state)


@router.get("/{project_id}")
def get_project(project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectOut:
    p = _own(project_id, user, db)
    return ProjectOut(**_summary(p).model_dump(), state=p.state)


@router.patch("/{project_id}")
def update_project(
    project_id: str, body: ProjectPatch, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> ProjectSummary:
    p = _own(project_id, user, db)
    if body.state is not None:
        p.state, review = _clean_state(body.state)
        p.name = _name(p.state, review)
        p.project_type = review.project_type
    if body.readiness is not None:
        p.readiness = body.readiness
    if body.status is not None:
        p.status = body.status
    p.updated_at = now()
    db.commit()
    return _summary(p)


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    p = _own(project_id, user, db)
    links = select(ClientLink.id).where(ClientLink.project_id == p.id)
    db.execute(delete(ClientResponse).where(ClientResponse.link_id.in_(links)))  # M2: every answer the client sent
    db.execute(delete(ClientLink).where(ClientLink.project_id == p.id))  # its client links and answers too
    versions = select(DocumentVersion.id).where(DocumentVersion.project_id == p.id)
    db.execute(delete(DocumentLink).where(DocumentLink.version_id.in_(versions)))  # FR-40: shared documents
    db.execute(delete(DocumentVersion).where(DocumentVersion.project_id == p.id))
    db.execute(delete(ProposalVersion).where(ProposalVersion.project_id == p.id))  # FR-41: proposals, locked or not
    db.delete(p)
    db.commit()

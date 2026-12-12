"""Saved projects, the "My work" dashboard (FR-16). Only the owner can see, change or delete a personal project;
a team project (FR-22) is seen and edited by every member of its team, and anyone else gets 404.

A project stores the frontend's ReviewState (the AI result + the user's edits). Before saving, the request
sentences are masked again (NFR-4/NFR-10), so a stored project never holds a phone number or email the
client wrote, even if a modified browser sent one.
"""

import json
from datetime import datetime
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import delete, or_, select
from sqlalchemy.orm import Session

from .auth import current_user, get_db
from .models import (
    ClientLink,
    ClientResponse,
    DocumentLink,
    DocumentVersion,
    Project,
    ProposalVersion,
    Team,
    TeamMember,
    User,
    now,
)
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
    # FR-22
    version: int = 1
    team_id: str | None = None
    team_name: str | None = None
    owner_id: str = ""
    owner_name: str | None = None
    updated_by: str | None = None
    updated_by_name: str | None = None  # who saved it last (shown as "Edited by …" when it was someone else)


class ProjectOut(ProjectSummary):
    state: dict[str, Any]


class ProjectIn(BaseModel):
    state: dict[str, Any]
    readiness: int = Field(0, ge=0, le=100)
    status: Status = "draft"


class ProjectPatch(BaseModel):
    state: dict[str, Any] | None = None
    # FR-22: the version this page opened. A newer one on the server means someone else saved first: 409.
    version: int | None = None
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


def _first(name: str | None) -> str | None:
    return name.split()[0] if name and name.split() else None


def _summary(p: Project, db: Session | None = None) -> ProjectSummary:
    out = ProjectSummary.model_validate(p, from_attributes=True)
    if db is not None:
        team = db.get(Team, p.team_id) if p.team_id else None
        owner = db.get(User, p.owner_id)
        editor = db.get(User, p.updated_by) if p.updated_by else None
        out.team_name = team.name if team else None
        out.owner_name = owner.name if owner else None
        out.updated_by_name = editor.name if editor else None
    return out


def team_ids(user: User, db: Session) -> list[str]:
    """The teams this user belongs to (owner or member)."""
    return list(db.scalars(select(TeamMember.team_id).where(TeamMember.user_id == user.id)))


def can_access(p: Project, user: User, db: Session) -> bool:
    if p.owner_id == user.id:
        return True
    return p.team_id is not None and db.get(TeamMember, (p.team_id, user.id)) is not None


def _own(project_id: str, user: User, db: Session) -> Project:
    """The project, if this user may see and edit it: its owner, or a member of its team (FR-22).
    Every project endpoint (client links, documents, proposals, chat answers) goes through here."""
    p = db.get(Project, project_id)
    if p is None or not can_access(p, user, db):
        raise HTTPException(404, "Project not found.")  # same answer for "not yours": don't reveal it exists
    return p


@router.get("")
def list_projects(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[ProjectSummary]:
    teams = team_ids(user, db)
    mine = Project.owner_id == user.id
    visible = or_(mine, Project.team_id.in_(teams)) if teams else mine
    rows = db.scalars(select(Project).where(visible).order_by(Project.updated_at.desc()))
    return [_summary(p, db) for p in rows]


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
        updated_by=user.id,
    )
    db.add(p)
    db.commit()
    return ProjectOut(**_summary(p, db).model_dump(), state=p.state)


@router.get("/{project_id}")
def get_project(project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> ProjectOut:
    p = _own(project_id, user, db)
    return ProjectOut(**_summary(p, db).model_dump(), state=p.state)


@router.patch("/{project_id}")
def update_project(
    project_id: str, body: ProjectPatch, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> ProjectSummary:
    p = _own(project_id, user, db)
    if body.state is not None:
        if body.version is not None and body.version != p.version:
            # FR-22: never overwrite someone else's save silently
            editor = db.get(User, p.updated_by) if p.updated_by else None
            who = "You" if p.updated_by == user.id else (_first(editor.name) if editor else None) or "Someone"
            where = " in another tab" if who == "You" else ""
            msg = f"{who} changed this project{where} after you opened it. Reload to see the changes."
            raise HTTPException(409, msg)
        p.state, review = _clean_state(body.state)
        p.name = _name(p.state, review)
        p.project_type = review.project_type
        p.version = (p.version or 1) + 1
        p.updated_by = user.id
    if body.readiness is not None:
        p.readiness = body.readiness
    if body.status is not None:
        p.status = body.status
    p.updated_at = now()
    db.commit()
    return _summary(p, db)


class MoveIn(BaseModel):
    team_id: str | None = None  # None = back to personal


@router.put("/{project_id}/team")
def move_project(
    project_id: str, body: MoveIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> ProjectSummary:
    """FR-22: the project's owner moves it into one of their teams, or back to personal."""
    p = _own(project_id, user, db)
    if p.owner_id != user.id:
        raise HTTPException(403, "Only the project's owner can move it.")
    if body.team_id is not None and db.get(TeamMember, (body.team_id, user.id)) is None:
        raise HTTPException(404, "Team not found.")
    p.team_id = body.team_id
    p.updated_at = now()
    db.commit()
    return _summary(p, db)


@router.delete("/{project_id}", status_code=204)
def delete_project(project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    p = _own(project_id, user, db)
    if p.owner_id != user.id:
        team = db.get(Team, p.team_id) if p.team_id else None
        if team is None or team.owner_id != user.id:  # FR-22: members edit; the project's or team's owner deletes
            raise HTTPException(403, "Only the project's owner or the team's owner can delete it.")
    links = select(ClientLink.id).where(ClientLink.project_id == p.id)
    db.execute(delete(ClientResponse).where(ClientResponse.link_id.in_(links)))  # M2: every answer the client sent
    db.execute(delete(ClientLink).where(ClientLink.project_id == p.id))  # its client links and answers too
    versions = select(DocumentVersion.id).where(DocumentVersion.project_id == p.id)
    db.execute(delete(DocumentLink).where(DocumentLink.version_id.in_(versions)))  # FR-40: shared documents
    db.execute(delete(DocumentVersion).where(DocumentVersion.project_id == p.id))
    db.execute(delete(ProposalVersion).where(ProposalVersion.project_id == p.id))  # FR-41: proposals, locked or not
    db.delete(p)
    db.commit()

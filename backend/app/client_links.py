"""Client question form (FR-17): the freelancer shares a link; the client answers on a phone with no account.

Privacy: the client sees ONLY the questions (a copy taken when the link was made), the project's name and the
freelancer's first name. Never the request, the brief or any notes. Links expire after 14 days and can be cancelled.
A new link cancels the project's older ones, so only one link is live at a time.
"""

import secrets
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .auth import current_user, get_db
from .models import ClientLink, Project, User, now
from .projects import _own
from .schemas import Question

LINK_DAYS = 14
MAX_QUESTIONS = 12
ANSWERS_PER_MINUTE = 20

owner_router = APIRouter(prefix="/api/projects/{project_id}/links", tags=["client links"])
public_router = APIRouter(prefix="/api/c", tags=["client form"])


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


# ---------- shapes ----------
class FormQuestion(BaseModel):
    id: str
    text: str
    options: list[str] = []


class Answer(BaseModel):
    question_id: str = Field(max_length=64)
    choices: list[str] = Field(default_factory=list, max_length=10)
    other: str = Field("", max_length=1000)
    not_sure: bool = False


class LinkIn(BaseModel):
    questions: list[Question] = Field(min_length=1, max_length=MAX_QUESTIONS)


class LinkOut(BaseModel):
    id: str
    token: str
    created_at: datetime
    expires_at: datetime
    active: bool
    questions: list[FormQuestion]
    answers: list[Answer] | None
    answered_at: datetime | None


class FormOut(BaseModel):
    """What the client's browser receives. Nothing else about the project."""

    freelancer: str
    project_name: str
    questions: list[FormQuestion]
    expires_at: datetime
    answers: list[Answer] | None  # their earlier answers, so they can change them


class AnswersIn(BaseModel):
    answers: list[Answer] = Field(max_length=MAX_QUESTIONS)


def _active(link: ClientLink) -> bool:
    return not link.revoked and _aware(link.expires_at) > now()


def _out(link: ClientLink) -> LinkOut:
    return LinkOut(
        id=link.id,
        token=link.token,
        created_at=link.created_at,
        expires_at=link.expires_at,
        active=_active(link),
        questions=link.questions,
        answers=link.answers,
        answered_at=link.answered_at,
    )


# ---------- freelancer (owner only) ----------
@owner_router.post("", status_code=201)
def create_link(
    project_id: str, body: LinkIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> LinkOut:
    project = _own(project_id, user, db)
    questions = [
        FormQuestion(id=q.id[:64], text=" ".join(q.text.split())[:300], options=[o[:120] for o in q.options[:8]])
        for q in body.questions
        if q.text.strip()
    ]
    if not questions:
        raise HTTPException(400, "Add at least one question first.")
    db.execute(update(ClientLink).where(ClientLink.project_id == project.id).values(revoked=True))
    link = ClientLink(
        project_id=project.id,
        token=secrets.token_urlsafe(24),
        questions=[q.model_dump() for q in questions],
        expires_at=now() + timedelta(days=LINK_DAYS),
    )
    db.add(link)
    if project.status == "draft":
        project.status = "questions_sent"
    project.updated_at = now()
    db.commit()
    return _out(link)


@owner_router.get("")
def list_links(project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[LinkOut]:
    project = _own(project_id, user, db)
    rows = db.scalars(
        select(ClientLink).where(ClientLink.project_id == project.id).order_by(ClientLink.created_at.desc())
    )
    return [_out(link) for link in rows]


@owner_router.delete("/{link_id}", status_code=204)
def cancel_link(
    project_id: str, link_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    project = _own(project_id, user, db)
    link = db.get(ClientLink, link_id)
    if link is None or link.project_id != project.id:
        raise HTTPException(404, "Link not found.")
    link.revoked = True
    db.commit()


# ---------- client (no login) ----------
_HITS: defaultdict[str, deque[float]] = defaultdict(deque)


def _limit(request: Request) -> None:
    forwarded = request.headers.get("x-forwarded-for")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "?")
    t, hits = time.monotonic(), _HITS[ip]
    while hits and t - hits[0] > 60:
        hits.popleft()
    if len(hits) >= ANSWERS_PER_MINUTE:
        raise HTTPException(429, "Too many tries. Please wait a minute.")
    hits.append(t)


def _open_link(token: str, db: Session) -> ClientLink:
    link = db.scalar(select(ClientLink).where(ClientLink.token == token)) if len(token) <= 64 else None
    if link is None:
        raise HTTPException(404, "This link doesn’t exist. Please check you copied all of it.")
    if link.revoked:
        raise HTTPException(410, "This link was replaced or cancelled. Ask for the latest one.")
    if _aware(link.expires_at) <= now():
        raise HTTPException(410, "This link has expired. Ask for a new one.")
    return link


@public_router.get("/{token}")
def open_form(token: str, db: Session = Depends(get_db)) -> FormOut:
    link = _open_link(token, db)
    project = db.get(Project, link.project_id)
    owner = db.get(User, project.owner_id) if project else None
    return FormOut(
        freelancer=(owner.name.split() or ["Your freelancer"])[0] if owner else "Your freelancer",
        project_name=project.name if project else "your project",
        questions=link.questions,
        expires_at=link.expires_at,
        answers=link.answers,
    )


@public_router.post("/{token}/answers")
def send_answers(token: str, body: AnswersIn, request: Request, db: Session = Depends(get_db)) -> dict:
    _limit(request)
    link = _open_link(token, db)
    by_id = {q["id"]: q for q in link.questions}
    clean: list[dict] = []
    for a in body.answers:
        q = by_id.get(a.question_id)
        if q is None:
            continue  # only questions that are in this link
        choices = [c for c in a.choices if c in q["options"]]  # only the offered options; free text goes in "other"
        other = " ".join(a.other.split())
        if choices or other or a.not_sure:
            clean.append(
                Answer(question_id=a.question_id, choices=choices, other=other, not_sure=a.not_sure).model_dump()
            )
    if not clean:
        raise HTTPException(400, "Please answer at least one question.")
    link.answers = clean
    link.answered_at = now()
    project = db.get(Project, link.project_id)
    if project and project.status in ("draft", "questions_sent"):
        project.status = "client_answered"
        project.updated_at = now()
    db.commit()
    return {"ok": True, "answered": len(clean)}

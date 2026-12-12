"""Client question form (FR-17, M2): the freelancer shares a link; the client answers on a phone with no account.

Privacy: the client sees ONLY the questions, the project's name and the freelancer's first name (and, above a
follow-up question, their own earlier answer). Never the request, the brief, notes, or why an answer was rejected.
Links expire after 14 days and can be cancelled. A new link cancels the project's older ones.

M2, complete clarification:
- Every answer the client sends is its own row (client_responses), never overwritten: a newer answer to the same
  question marks the older one "superseded". The freelancer accepts, rejects (with a private reason) or undoes;
  each change is added to the row's events.
- The freelancer can ask a follow-up ("clarification") or "ask again" after a rejection. That adds a NEW question,
  linked to the original by `parent_id`; the original is closed for the client but kept with its answers.
- Question sets are versioned. A change bumps `version` and the previous set is kept in `history`. The form sends
  back the version it showed; an answer to an older version is refused (409, "please reload"), so a stale page can
  never attach answers to questions that changed.
- Recalculation: after an accepted answer, POST /api/projects/{id}/followups lists the follow-up decisions the
  answer brings (e.g. "UPI and cards" → payment provider, refunds). Plain code, nothing is confirmed by it.
"""

import secrets
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from .agents.questions import build_questions
from .auth import current_user, get_db
from .config import Settings, get_settings
from .emails import answered_alert
from .followups import add_followups
from .models import ClientLink, ClientResponse, Project, User, now
from .preprocess import mask_contacts
from .projects import _own
from .schemas import Because, Item, Question, Sentence

LINK_DAYS = 14
MAX_QUESTIONS = 12  # sent at once (the shortlist is 8)
MAX_TOTAL = 24  # with the follow-up questions added later
ANSWERS_PER_MINUTE = 20

owner_router = APIRouter(prefix="/api/projects/{project_id}/links", tags=["client links"])
project_router = APIRouter(prefix="/api/projects/{project_id}", tags=["client links"])
public_router = APIRouter(prefix="/api/c", tags=["client form"])

Kind = Literal["original", "clarification", "ask_again"]
Status = Literal["received", "accepted", "rejected", "clarification_requested", "superseded"]


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


# ---------- shapes ----------
class FormQuestion(BaseModel):
    id: str
    text: str
    options: list[str] = []
    parent_id: str | None = None  # a follow-up question points to the question it follows up
    kind: Kind = "original"
    closed: bool = False  # a follow-up replaced it: the client no longer answers it (its answers are kept)


class Answer(BaseModel):
    question_id: str = Field(max_length=80)
    choices: list[str] = Field(default_factory=list, max_length=10)
    other: str = Field("", max_length=1000)
    not_sure: bool = False


class ResponseEvent(BaseModel):
    at: datetime
    status: str
    note: str = ""


class ResponseOut(BaseModel):
    id: str
    question_id: str
    version: int
    choices: list[str]
    other: str
    not_sure: bool
    submitted_at: datetime
    status: Status
    reason: str | None  # the freelancer's private note
    events: list[ResponseEvent]
    channel: str = "form"  # FR-39: "chat" when answered in the Clarify Chat
    language: str | None = None
    turns: list[dict] | None = None  # [{asked, reply}]: the client's exact words in the chat
    suggestion: str | None = None  # the AI's summary: a suggestion only, never the answer


class QuestionSet(BaseModel):
    version: int
    at: datetime
    reason: str
    questions: list[FormQuestion]


class LinkIn(BaseModel):
    questions: list[Question] = Field(min_length=1, max_length=MAX_QUESTIONS)


class LinkOut(BaseModel):
    id: str
    token: str
    created_at: datetime
    expires_at: datetime
    active: bool
    version: int
    questions: list[FormQuestion]
    history: list[QuestionSet]
    responses: list[ResponseOut]
    answers: list[Answer] | None  # the latest answers (kept for older pages)
    answered_at: datetime | None


class FollowUpRef(BaseModel):
    question: str
    your_answer: str


class FormQuestionOut(BaseModel):
    id: str
    text: str
    options: list[str] = []
    follow_up_to: FollowUpRef | None = None
    done: bool = False  # the freelancer already accepted the answer: nothing to do


class FormOut(BaseModel):
    """What the client's browser receives. Nothing else about the project."""

    freelancer: str
    project_name: str
    version: int
    updated: bool  # the freelancer added questions after the link was first shared
    questions: list[FormQuestionOut]
    expires_at: datetime
    answers: list[Answer] | None  # their earlier answers to the open questions, so they can change them


class AnswersIn(BaseModel):
    version: int | None = None  # the question set the page showed; None = an older page (only version 1)
    answers: list[Answer] = Field(max_length=MAX_TOTAL)


class ReviewIn(BaseModel):
    action: Literal["accept", "reject", "reopen"]
    reason: str = Field("", max_length=300)


class FollowUpIn(BaseModel):
    parent_id: str = Field(max_length=80)
    kind: Literal["clarification", "ask_again"]
    text: str = Field(min_length=3, max_length=300)
    options: list[str] = Field(default_factory=list, max_length=8)


class FollowupsIn(BaseModel):
    question_id: str = Field(max_length=80)
    text: str = Field(min_length=1, max_length=1000)
    existing: list[str] = Field(default_factory=list, max_length=100)  # decision ids the review already has


class FollowupsOut(BaseModel):
    items: list[Item]
    questions: list[Question]


# ---------- helpers ----------
def _active(link: ClientLink) -> bool:
    return not link.revoked and _aware(link.expires_at) > now()


def _event(row: ClientResponse, status: str, note: str = "") -> None:
    row.status = status
    row.events = [*(row.events or []), {"at": now().isoformat(), "status": status, "note": note}]


def _rows(link: ClientLink, db: Session) -> list[ClientResponse]:
    """Every answer for this link, oldest first. A link made before M2 has its answers only in `link.answers`:
    they are copied into rows once, so nothing the client sent is lost."""
    rows = list(
        db.scalars(
            select(ClientResponse)
            .where(ClientResponse.link_id == link.id)
            .order_by(ClientResponse.submitted_at, ClientResponse.id)
        )
    )
    if not rows and link.answers:
        at = link.answered_at or link.created_at
        for a in link.answers:
            row = ClientResponse(
                link_id=link.id,
                question_id=a["question_id"],
                version=1,
                choices=a.get("choices", []),
                other=a.get("other", ""),
                not_sure=a.get("not_sure", False),
                submitted_at=at,
                events=[{"at": _aware(at).isoformat(), "status": "received", "note": "from an earlier version"}],
            )
            db.add(row)
            rows.append(row)
        db.commit()
    return rows


def _latest(rows: list[ClientResponse], question_id: str) -> ClientResponse | None:
    mine = [r for r in rows if r.question_id == question_id and r.status != "superseded"]
    return mine[-1] if mine else None


def _text(row: ClientResponse) -> str:
    words = ", ".join(x for x in [*row.choices, row.other] if x.strip())
    return words or ("Not sure yet" if row.not_sure else "")


def _history(link: ClientLink) -> list[QuestionSet]:
    if link.history:
        return [QuestionSet(**h) for h in link.history]
    return [QuestionSet(version=1, at=link.created_at, reason="Link created", questions=link.questions)]


def _out(link: ClientLink, db: Session) -> LinkOut:
    rows = _rows(link, db)
    return LinkOut(
        id=link.id,
        token=link.token,
        created_at=link.created_at,
        expires_at=link.expires_at,
        active=_active(link),
        version=link.version or 1,
        questions=link.questions,
        history=_history(link),
        responses=[
            ResponseOut(
                id=r.id,
                question_id=r.question_id,
                version=r.version,
                choices=r.choices,
                other=r.other,
                not_sure=r.not_sure,
                submitted_at=r.submitted_at,
                status=r.status,
                reason=r.reason,
                events=r.events or [],
                channel=r.channel or "form",
                language=r.language,
                turns=r.turns,
                suggestion=r.suggestion,
            )
            for r in rows
        ],
        answers=link.answers,
        answered_at=link.answered_at,
    )


def _owned_link(project_id: str, link_id: str, user: User, db: Session) -> tuple[Project, ClientLink]:
    project = _own(project_id, user, db)
    link = db.get(ClientLink, link_id)
    if link is None or link.project_id != project.id:
        raise HTTPException(404, "Link not found.")
    return project, link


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
    dumped = [q.model_dump() for q in questions]
    link = ClientLink(
        project_id=project.id,
        token=secrets.token_urlsafe(24),
        questions=dumped,
        version=1,
        history=[{"version": 1, "at": now().isoformat(), "reason": "Link created", "questions": dumped}],
        expires_at=now() + timedelta(days=LINK_DAYS),
    )
    db.add(link)
    if project.status == "draft":
        project.status = "questions_sent"
    project.updated_at = now()
    db.commit()
    return _out(link, db)


@owner_router.get("")
def list_links(project_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[LinkOut]:
    project = _own(project_id, user, db)
    rows = db.scalars(
        select(ClientLink).where(ClientLink.project_id == project.id).order_by(ClientLink.created_at.desc())
    )
    return [_out(link, db) for link in rows]


@owner_router.delete("/{link_id}", status_code=204)
def cancel_link(
    project_id: str, link_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    _, link = _owned_link(project_id, link_id, user, db)
    link.revoked = True
    db.commit()


ALLOWED: dict[str, tuple[str, ...]] = {
    # action → statuses it can start from
    "accept": ("received", "rejected", "clarification_requested"),
    "reject": ("received", "accepted", "clarification_requested"),
    "reopen": ("accepted", "rejected"),
}


@owner_router.post("/{link_id}/responses/{response_id}")
def review_response(
    project_id: str,
    link_id: str,
    response_id: str,
    body: ReviewIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> ResponseOut:
    """Accept, reject (with a private reason) or undo one answer. Only that answer changes."""
    _, link = _owned_link(project_id, link_id, user, db)
    row = db.get(ClientResponse, response_id)
    if row is None or row.link_id != link.id:
        raise HTTPException(404, "Answer not found.")
    if row.status not in ALLOWED[body.action]:
        raise HTTPException(409, f"This answer is {row.status.replace('_', ' ')}, so it can’t be changed that way.")
    reason = " ".join(body.reason.split())
    if body.action == "accept":
        # One accepted answer per question: an older accepted one is replaced, and says so.
        for other in _rows(link, db):
            if other.id != row.id and other.question_id == row.question_id and other.status == "accepted":
                _event(other, "superseded", "A newer answer was accepted")
        _event(row, "accepted", reason)
    elif body.action == "reject":
        row.reason = reason or None
        _event(row, "rejected", reason)
    else:
        _event(row, "received", "Undone")
    db.commit()
    return next(r for r in _out(link, db).responses if r.id == row.id)


@owner_router.post("/{link_id}/questions")
def add_follow_up(
    project_id: str,
    link_id: str,
    body: FollowUpIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
) -> LinkOut:
    """Ask the client a follow-up (or ask again). A new question version; the original and its answers stay."""
    project, link = _owned_link(project_id, link_id, user, db)
    if not _active(link):
        raise HTTPException(410, "This link is cancelled or expired. Make a new link first.")
    questions = [FormQuestion(**q) for q in link.questions]
    parent = next((q for q in questions if q.id == body.parent_id and not q.closed), None)
    if parent is None:
        raise HTTPException(404, "That question isn’t open in this link.")
    if len(questions) >= MAX_TOTAL:
        raise HTTPException(400, "This link already has the most questions it can hold. Make a new link instead.")
    rows = _rows(link, db)
    latest = _latest(rows, parent.id)
    if body.kind == "clarification":
        if latest is None or latest.status not in ("received", "rejected"):
            raise HTTPException(409, "Ask for clarification on an answer you haven’t accepted.")
        _event(latest, "clarification_requested", " ".join(body.text.split()))
    root = parent.id.split("~")[0]
    n = 1 + sum(q.id.split("~")[0] == root and "~" in q.id for q in questions)
    child = FormQuestion(
        id=f"{root}~{n}",
        text=" ".join(body.text.split()),
        options=[o.strip()[:120] for o in body.options if o.strip()],
        parent_id=parent.id,
        kind=body.kind,
    )
    parent.closed = True
    dumped = [q.model_dump() for q in [*questions, child]]
    link.questions = dumped
    link.version = (link.version or 1) + 1
    reason = ("Follow-up to “" if body.kind == "clarification" else "Asked again: “") + parent.text[:80] + "”"
    link.history = [
        *(h.model_dump(mode="json") for h in _history(link)),
        {"version": link.version, "at": now().isoformat(), "reason": reason, "questions": dumped},
    ]
    project.status = "questions_sent"
    project.updated_at = now()
    db.commit()
    return _out(link, db)


@project_router.post("/followups")
def followups_from_answer(
    project_id: str, body: FollowupsIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> FollowupsOut:
    """M2 recalculation: the follow-up decisions a client's answer brings, minus the ones the review already has.
    The answer is masked like the request. Nothing here is Confirmed: they are open decisions with a question."""
    _own(project_id, user, db)
    said = Sentence(id="answer", text=mask_contacts(" ".join(body.text.split())))
    have = set(body.existing)
    new = [i for i in add_followups([], [said]) if i.decision not in have]
    items = [
        i.model_copy(
            update={
                "id": f"f-{i.decision}",
                "note": f"Needed because of the client’s answer “{said.text[:80]}”. Not stated by the client.",
                "because": Because(
                    quote=i.because.quote, sentence_ids=[], question_id=body.question_id, feature=i.because.feature
                ),
            }
        )
        for i in new
        if i.because
    ]
    questions = [q.model_copy(update={"id": f"q-{body.question_id}-{q.item_id}"}) for q in build_questions(items, [])]
    return FollowupsOut(items=items, questions=questions)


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


def client_questions(link: ClientLink, db: Session) -> tuple[list[FormQuestionOut], list[Answer]]:
    """The questions the client sees (open ones, in the link's order: most important first) and their earlier
    answers that can still be changed. Shared by the form and the Clarify Chat (FR-39)."""
    questions = [FormQuestion(**q) for q in link.questions]
    by_id = {q.id: q for q in questions}
    rows = _rows(link, db)
    shown: list[FormQuestionOut] = []
    prefill: list[Answer] = []
    for q in questions:
        if q.closed:
            continue
        latest = _latest(rows, q.id)
        ref = None
        if q.parent_id and q.parent_id in by_id:
            before = _latest(rows, q.parent_id)
            ref = FollowUpRef(question=by_id[q.parent_id].text, your_answer=_text(before) if before else "")
        shown.append(
            FormQuestionOut(
                id=q.id,
                text=q.text,
                options=q.options,
                follow_up_to=ref,
                done=bool(latest and latest.status == "accepted"),
            )
        )
        if latest and latest.status in ("received", "clarification_requested"):
            prefill.append(
                Answer(question_id=q.id, choices=latest.choices, other=latest.other, not_sure=latest.not_sure)
            )
    return shown, prefill


def freelancer_name(link: ClientLink, db: Session) -> tuple[str, str]:
    """(the freelancer's first name, the project's name): all the client learns about them."""
    project = db.get(Project, link.project_id)
    owner = db.get(User, project.owner_id) if project else None
    first = (owner.name.split() or ["Your freelancer"])[0] if owner else "Your freelancer"
    return first, project.name if project else "your project"


@public_router.get("/{token}")
def open_form(token: str, db: Session = Depends(get_db)) -> FormOut:
    link = _open_link(token, db)
    shown, prefill = client_questions(link, db)
    freelancer, project_name = freelancer_name(link, db)
    return FormOut(
        freelancer=freelancer,
        project_name=project_name,
        version=link.version or 1,
        updated=(link.version or 1) > 1,
        questions=shown,
        expires_at=link.expires_at,
        answers=prefill or None,
    )


def check_version(link: ClientLink, version: int | None) -> int:
    current = link.version or 1
    if (version or 1) != current:
        raise HTTPException(
            409, "Your freelancer changed the questions. Please reload the page to see the latest ones."
        )
    return current


def store_answer(
    link: ClientLink,
    q: FormQuestion,
    rows: list[ClientResponse],
    db: Session,
    *,
    choices: list[str],
    other: str,
    not_sure: bool,
    channel: str = "form",
    language: str | None = None,
    turns: list[dict] | None = None,
) -> ClientResponse | None:
    """Saves one answer as a new row (M2: never overwriting; an older answer still waiting is marked
    superseded). Returns None when there is nothing to save or the question was already accepted."""
    latest = _latest(rows, q.id)
    if latest and latest.status == "accepted":
        return None  # already accepted into the brief: a stale page can't change it
    choices = [c for c in choices if c in q.options]  # only the offered options; free text goes in "other"
    other = " ".join(other.split())
    if not (choices or other or not_sure):
        return None
    if latest and latest.status == "received":
        _event(latest, "superseded", "The client sent a newer answer")
    row = ClientResponse(
        link_id=link.id,
        question_id=q.id,
        version=link.version or 1,
        choices=choices,
        other=other,
        not_sure=not_sure,
        events=[{"at": now().isoformat(), "status": "received", "note": "" if channel == "form" else "in the chat"}],
        channel=channel,
        language=language,
        turns=turns,
    )
    db.add(row)
    rows.append(row)
    return row


def mark_answered(link: ClientLink, rows: list[ClientResponse], db: Session) -> None:
    """After new answers: the link's latest answers (kept for older pages) and the project's status."""
    db.flush()
    latest_all = {r.question_id: r for r in rows if r.status != "superseded"}
    link.answers = [
        Answer(question_id=r.question_id, choices=r.choices, other=r.other, not_sure=r.not_sure).model_dump()
        for r in latest_all.values()
    ]
    link.answered_at = now()
    project = db.get(Project, link.project_id)
    if project and project.status in ("draft", "questions_sent"):
        project.status = "client_answered"
        project.updated_at = now()


@public_router.post("/{token}/answers")
def send_answers(
    token: str,
    body: AnswersIn,
    request: Request,
    tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> dict:
    _limit(request)
    link = _open_link(token, db)
    check_version(link, body.version)
    by_id = {q["id"]: FormQuestion(**q) for q in link.questions}
    rows = _rows(link, db)
    added = 0
    for a in body.answers:
        q = by_id.get(a.question_id)
        if q is None or q.closed:
            continue  # only questions that are open in this version of the link
        if store_answer(link, q, rows, db, choices=a.choices, other=a.other, not_sure=a.not_sure):
            added += 1
    if not added:
        raise HTTPException(400, "Please answer at least one question.")
    mark_answered(link, rows, db)
    db.flush()
    answered_alert(link, db, request.app.state.mailer, settings, tasks)  # FR-24: at most one email an hour
    db.commit()
    return {"ok": True, "answered": added}

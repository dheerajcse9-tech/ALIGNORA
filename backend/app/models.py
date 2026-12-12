"""Database tables (docs/03-design.md)."""

import uuid
from datetime import UTC, datetime

from sqlalchemy import JSON, Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


def new_id() -> str:
    return uuid.uuid4().hex


def now() -> datetime:
    return datetime.now(UTC)


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)  # stored lower-case
    name: Mapped[str] = mapped_column(String(80))
    # bcrypt, never the password itself. "" = no password: the account signs in with Google (FR-35)
    password_hash: Mapped[str] = mapped_column(String(100))
    # FR-35: Google's id for this person ("sub"); None = never signed in with Google
    google_sub: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True, default=None)
    # FR-27: answers to the welcome questions ({role, builds, sources}); None = not asked yet
    profile: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)
    # FR-41: the freelancer's rate card ({base, page, feature, integration: {price, days}, dayRate}); None = not set
    rate_card: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)
    # FR-24: set when the person opened the link we emailed (or signed in with Google, which verifies addresses)
    email_verified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    # FR-43: Pro is on while this is in the future (bought in Razorpay test mode); None = always Free
    pro_until: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    # FR-43: {name, logo (data: URL)} shown on documents and proposals while Pro is on
    branding: Mapped[dict | None] = mapped_column(JSON, nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class LoginSession(Base):
    """A signed-in browser. We store only a hash of the cookie's token, so a database leak can't log anyone in."""

    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class Project(Base):
    """One saved review: the AI result plus the user's edits (the frontend's ReviewState), as JSON."""

    __tablename__ = "projects"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    project_type: Mapped[str] = mapped_column(String(20), default="other")
    status: Mapped[str] = mapped_column(String(20), default="draft")
    readiness: Mapped[int] = mapped_column(Integer, default=0)
    state: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # FR-22: a project in a team is seen and edited by every member; None = personal (only the owner)
    team_id: Mapped[str | None] = mapped_column(
        ForeignKey("teams.id", ondelete="SET NULL"), nullable=True, index=True, default=None
    )
    updated_by: Mapped[str | None] = mapped_column(String(32), nullable=True, default=None)  # who saved it last
    version: Mapped[int] = mapped_column(Integer, default=1)  # +1 on every saved change, so a stale save is refused


class ClientLink(Base):
    """FR-17: a no-login link that shows the client ONLY the questions (a copy taken when the link was made)."""

    __tablename__ = "client_links"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)  # random, unguessable
    # The question set the client sees now: [{id, text, options, parent_id?, kind?, closed?}]. Never edited in
    # place: a change (a follow-up question) bumps `version` and the old set is kept in `history` (M2).
    questions: Mapped[list] = mapped_column(JSON)
    version: Mapped[int] = mapped_column(Integer, default=1)
    # [{version, at, reason, questions}]: every question set the client was shown
    history: Mapped[list | None] = mapped_column(JSON, nullable=True, default=None)
    # Latest answers, kept for older code and as the form's pre-fill. The full record is client_responses (M2).
    answers: Mapped[list | None] = mapped_column(JSON, nullable=True)  # [{question_id, choices, other, not_sure}]
    answered_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)
    # FR-24: the last "your client answered" email for this link (at most one an hour)
    notified_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)


class ClientResponse(Base):
    """M2: one answer the client sent to one question. Never deleted or overwritten: a newer answer to the same
    question marks this one "superseded", and the freelancer's review changes only its status (with a history)."""

    __tablename__ = "client_responses"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    link_id: Mapped[str] = mapped_column(ForeignKey("client_links.id", ondelete="CASCADE"), index=True)
    question_id: Mapped[str] = mapped_column(String(80))
    version: Mapped[int] = mapped_column(Integer, default=1)  # the question set the client answered
    choices: Mapped[list] = mapped_column(JSON, default=list)
    other: Mapped[str] = mapped_column(String(1000), default="")
    not_sure: Mapped[bool] = mapped_column(Boolean, default=False)
    submitted_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    # received | accepted | rejected | clarification_requested | superseded
    status: Mapped[str] = mapped_column(String(30), default="received")
    # the freelancer's own note (e.g. why an answer was rejected); never shown to the client
    reason: Mapped[str | None] = mapped_column(String(300), nullable=True)
    events: Mapped[list] = mapped_column(JSON, default=list)  # [{at, status, note}]
    # FR-39 Clarify Chat: how the answer came ("form" or "chat"), the chat's language, what was asked and the
    # client's exact reply for each turn (the question, then at most one follow-up), and the AI's short English
    # summary, which is only ever shown as a suggestion beside the exact words.
    channel: Mapped[str] = mapped_column(String(10), default="form")
    language: Mapped[str | None] = mapped_column(String(10), nullable=True)
    turns: Mapped[list | None] = mapped_column(JSON, nullable=True)  # [{asked, reply}]
    suggestion: Mapped[str | None] = mapped_column(String(400), nullable=True)


class DocumentVersion(Base):
    """FR-40: a saved version (v1, v2…) of a project's two documents, as the browser built them by code.
    Never edited: a change is a new version, so every version a client or developer saw stays readable."""

    __tablename__ = "document_versions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    number: Mapped[int] = mapped_column(Integer)
    client: Mapped[dict] = mapped_column(JSON)  # the Project Scope Document
    srs: Mapped[dict] = mapped_column(JSON)  # the developer SRS
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class DocumentLink(Base):
    """FR-40 / NFR-12: a no-login link to ONE document of ONE version (random token, cancellable, 30 days)."""

    __tablename__ = "document_links"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    version_id: Mapped[str] = mapped_column(ForeignKey("document_versions.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # client | srs
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


class ProposalVersion(Base):
    """FR-41: one version of a priced proposal (or a change request) sent to the client on a no-login link.
    The snapshot is built by code in the browser from the review and the rate card. Once the client accepts it,
    it is LOCKED: no endpoint can change it again; a later change is a new version (a change request)."""

    __tablename__ = "proposals"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id", ondelete="CASCADE"), index=True)
    number: Mapped[int] = mapped_column(Integer)  # v1, v2…
    kind: Mapped[str] = mapped_column(String(10))  # proposal | change
    snapshot: Mapped[dict] = mapped_column(JSON)
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)  # random, unguessable
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)  # cancelled, or replaced by a newer version
    accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    accepted_name: Mapped[str | None] = mapped_column(String(80), nullable=True, default=None)


class Team(Base):
    """FR-22: a small team that shares projects. The owner adds and removes members."""

    __tablename__ = "teams"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(80))
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class TeamMember(Base):
    __tablename__ = "team_members"
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    role: Mapped[str] = mapped_column(String(10), default="member")  # owner | member
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class TeamInvite(Base):
    """A secret link for one email address. Joining needs the link AND being signed in with that address."""

    __tablename__ = "team_invites"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    team_id: Mapped[str] = mapped_column(ForeignKey("teams.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(254))  # lower-case
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)  # random, unguessable
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


class EmailToken(Base):
    """FR-24: a single-use link we emailed: verify the address (24 hours) or reset the password (1 hour).
    Only the token's SHA-256 is stored, like login sessions, so a leaked database can't be used to reset anyone."""

    __tablename__ = "email_tokens"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(10))  # verify | reset
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)


class Payment(Base):
    """FR-43: one Razorpay test-mode order. Pro is added only after its signature is checked ("paid")."""

    __tablename__ = "payments"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    order_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    amount: Mapped[int] = mapped_column(Integer)  # paise
    currency: Mapped[str] = mapped_column(String(3))
    status: Mapped[str] = mapped_column(String(10), default="created")  # created | paid
    payment_id: Mapped[str | None] = mapped_column(String(64), nullable=True, default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    paid_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True, default=None)

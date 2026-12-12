"""Email + password accounts (FR-16, NFR-10). We send no emails, so a typed address is not verified (FR-24 is later);
sign-up checks it as well as code can (FR-36, email_check.py), and Google sign-in gives a verified one (FR-35).

- Passwords: bcrypt hash only (slow on purpose, salted). We pre-hash with SHA-256 so long passphrases work
  (bcrypt reads at most 72 bytes).
- Sessions: a random token in an httpOnly cookie (JavaScript can't read it); the database keeps only its SHA-256,
  so a leaked database can't be used to log in.
- SameSite=Lax + JSON-only endpoints: another website can't make a logged-in browser change anything.
"""

import base64
import hashlib
import secrets
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta
from typing import Literal

import bcrypt
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .config import Settings, get_settings
from .deps import get_mailer
from .email_check import check_email
from .mailer import Mailer
from .models import LoginSession, User, now

COOKIE = "alignora_session"
LOGIN_ATTEMPTS_PER_MINUTE = 10

router = APIRouter(prefix="/api/auth", tags=["auth"])


# ---------- helpers ----------
def _prehash(password: str) -> bytes:
    return base64.b64encode(hashlib.sha256(password.encode()).digest())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_prehash(password), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(_prehash(password), hashed.encode())
    except ValueError:
        return False


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)  # SQLite returns times without a time zone


def get_db(request: Request):
    yield from request.app.state.db.session()


def optional_user(request: Request, db: Session = Depends(get_db)) -> User | None:
    token = request.cookies.get(COOKIE)
    if not token:
        return None
    s = db.get(LoginSession, _token_hash(token))
    if s is None or _aware(s.expires_at) < now():
        return None
    return db.get(User, s.user_id)


def current_user(user: User | None = Depends(optional_user)) -> User:
    if user is None:
        raise HTTPException(401, "Please log in first.")
    return user


_ATTEMPTS: defaultdict[str, deque[float]] = defaultdict(deque)


def _limit_attempts(request: Request) -> None:
    forwarded = request.headers.get("x-forwarded-for")
    ip = forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "?")
    t, hits = time.monotonic(), _ATTEMPTS[ip]
    while hits and t - hits[0] > 60:
        hits.popleft()
    if len(hits) >= LOGIN_ATTEMPTS_PER_MINUTE:
        raise HTTPException(429, "Too many attempts. Please wait a minute and try again.")
    hits.append(t)


def _start_session(user: User, db: Session, response: Response, settings: Settings) -> None:
    token = secrets.token_urlsafe(32)
    expires = now() + timedelta(days=settings.session_days)
    db.add(LoginSession(token_hash=_token_hash(token), user_id=user.id, expires_at=expires))
    db.commit()
    response.set_cookie(
        COOKIE,
        token,
        max_age=settings.session_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path="/",
    )


# ---------- API ----------
class Profile(BaseModel):
    """FR-27: the welcome answers. Every answer may be skipped (None / empty list)."""

    role: Literal["freelancer", "team", "student", "agency"] | None = None
    builds: list[Literal["website", "app", "design", "other"]] = Field(default_factory=list, max_length=4)
    sources: list[Literal["whatsapp", "email", "marketplace", "instagram"]] = Field(default_factory=list, max_length=4)


class UserOut(BaseModel):
    id: str
    email: str
    name: str
    profile: Profile | None = None  # None: the welcome questions were never answered or skipped
    email_verified: bool = False  # FR-24: opened the emailed link, or signed in with Google


class MeOut(BaseModel):
    user: UserOut | None


class SignupIn(BaseModel):
    name: str
    email: str
    password: str
    keep_email: bool = False  # FR-36: "No, my address is right" after a "Did you mean …?" suggestion


class LoginIn(BaseModel):
    email: str
    password: str


def _out(u: User) -> UserOut:
    profile = Profile.model_validate(u.profile) if u.profile is not None else None
    return UserOut(id=u.id, email=u.email, name=u.name, profile=profile, email_verified=u.email_verified_at is not None)


@router.get("/me")
def me(user: User | None = Depends(optional_user)) -> MeOut:
    """Always 200: {user: null} when logged out, so a guest's browser shows no error."""
    return MeOut(user=_out(user) if user else None)


@router.put("/me/profile")
def save_profile(body: Profile, user: User = Depends(current_user), db: Session = Depends(get_db)) -> UserOut:
    """Save (or change) the welcome answers. Saving an empty profile means "skipped": we don't ask again."""
    # De-duplicate but keep the order the user picked
    user.profile = body.model_copy(
        update={"builds": list(dict.fromkeys(body.builds)), "sources": list(dict.fromkeys(body.sources))}
    ).model_dump()
    db.commit()
    return _out(user)


class EmailCheckIn(BaseModel):
    email: str = Field(max_length=320)


class EmailCheckOut(BaseModel):
    ok: bool
    code: str
    message: str
    suggestion: str | None = None


@router.post("/check-email")
def check_email_hint(body: EmailCheckIn) -> EmailCheckOut:
    """FR-36: the instant hint under the sign-up form ("Did you mean …?"). Format, typo and throwaway rules only;
    the DNS lookup runs at sign-up itself, so typing can't be used to make us look up thousands of domains."""
    c = check_email(body.email, dns_check=False)
    return EmailCheckOut(ok=c.ok, code=c.code, message=c.message, suggestion=c.suggestion)


@router.post("/signup", status_code=201)
def signup(
    body: SignupIn,
    request: Request,
    response: Response,
    tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
    mailer: Mailer = Depends(get_mailer),
) -> UserOut:
    _limit_attempts(request)
    name = " ".join(body.name.split())[:80]
    if not name:
        raise HTTPException(400, "Please enter your name.")
    checked = check_email(body.email, keep_typo=body.keep_email, dns_check=settings.email_dns_check)
    if not checked.ok:
        raise HTTPException(400, checked.message)
    email = checked.email
    if not 8 <= len(body.password) <= 200:
        raise HTTPException(400, "Use a password with at least 8 characters.")
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists. Log in instead.")
    user = User(name=name, email=email, password_hash=hash_password(body.password))
    db.add(user)
    db.commit()
    _start_session(user, db, response, settings)
    from .emails import send_verification  # here, not at the top: emails.py builds on this module

    send_verification(user, db, mailer, settings, tasks)  # FR-24: only when email is set up
    return _out(user)


@router.post("/login")
def login(
    body: LoginIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UserOut:
    _limit_attempts(request)
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if user is not None and not user.password_hash and user.google_sub:
        # Sign-up already says whether an email has an account, so this tells nobody anything new.
        raise HTTPException(401, "This account signs in with Google. Use “Continue with Google”.")
    # Same message either way, so nobody can find out which emails have accounts.
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Email or password is wrong.")
    db.execute(delete(LoginSession).where(LoginSession.expires_at < now()))  # tidy old sessions
    _start_session(user, db, response, settings)
    return _out(user)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> None:
    token = request.cookies.get(COOKIE)
    if token:
        db.execute(delete(LoginSession).where(LoginSession.token_hash == _token_hash(token)))
        db.commit()
    response.delete_cookie(COOKIE, path="/")

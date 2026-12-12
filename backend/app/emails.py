"""Real emails (FR-24): verify the address, reset a forgotten password, team invites, "your client answered".

Every email is sent after the answer has gone back (FastAPI background task), so a slow mail service never slows
the page, and the forgot-password answer takes the same time whether or not the address has an account.
Without RESEND_API_KEY / EMAIL_FROM nothing is sent: invites stay links, and "Forgot password" says email isn't
available. Emails never contain the client's request text.
"""

import hashlib
import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .auth import UserOut, _limit_attempts, _out, _start_session, current_user, get_db, hash_password
from .config import Settings, get_settings
from .deps import get_mailer
from .mailer import Mailer, compose, site_url
from .models import ClientLink, ClientResponse, EmailToken, LoginSession, Project, Team, User, now

VERIFY_HOURS = 24
RESET_HOURS = 1
RESEND_AFTER_S = 60  # one verification email a minute per account
ALERT_EVERY = timedelta(hours=1)  # "your client answered": at most one an hour per client link

router = APIRouter(prefix="/api/auth", tags=["email"])


def _hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def _first(name: str) -> str:
    return name.split()[0] if name.split() else name


def _new_token(user: User, kind: str, hours: int, db: Session) -> str:
    # One live link of each kind: a new one makes the older ones unusable
    db.execute(
        update(EmailToken)
        .where(EmailToken.user_id == user.id, EmailToken.kind == kind, EmailToken.used_at.is_(None))
        .values(used_at=now())
    )
    token = secrets.token_urlsafe(32)
    db.add(EmailToken(token_hash=_hash(token), user_id=user.id, kind=kind, expires_at=now() + timedelta(hours=hours)))
    db.commit()
    return token


def _use_token(token: str, kind: str, db: Session) -> EmailToken:
    row = db.get(EmailToken, _hash(token)) if 20 <= len(token) <= 100 else None
    if row is None or row.kind != kind:
        raise HTTPException(400, "This link isn't valid. Ask for a new one.")
    if row.used_at is not None:
        raise HTTPException(410, "This link has already been used. Ask for a new one.")
    if _aware(row.expires_at) <= now():
        raise HTTPException(410, "This link has expired. Ask for a new one.")
    row.used_at = now()
    return row


def send_verification(user: User, db: Session, mailer: Mailer, settings: Settings, tasks: BackgroundTasks) -> bool:
    if not mailer.available or user.email_verified_at is not None:
        return False
    token = _new_token(user, "verify", VERIFY_HOURS, db)
    email = compose(
        user.email,
        "Confirm your email for ALIGNORA",
        [f"Hi {_first(user.name)},", "Please confirm that this is your email address, so you can always get back in."],
        ("Confirm my email", f"{site_url(settings)}/verify?token={token}"),
        f"The link works for {VERIFY_HOURS} hours. If you didn't make an ALIGNORA account, ignore this email.",
    )
    tasks.add_task(mailer.send, email)
    return True


def invite_email(team: Team, inviter: User, to: str, token: str, settings: Settings) -> object:
    return compose(
        to,
        f"{_first(inviter.name)} invited you to {team.name} on ALIGNORA",
        [
            "Hi,",
            f"{inviter.name} invited you to join the team “{team.name}” on ALIGNORA, "
            "to work on client projects together.",
            "Sign in (or create an account) with this email address to join.",
        ],
        ("Join the team", f"{site_url(settings)}/join/{token}"),
        "The link works for 7 days. If you weren't expecting this, ignore this email.",
    )


def answered_alert(link: ClientLink, db: Session, mailer: Mailer, settings: Settings, tasks: BackgroundTasks) -> bool:
    """After a client sends answers: email the project's owner, at most once an hour per link.
    N = the questions whose latest answer is waiting for the freelancer."""
    if not mailer.available:
        return False
    if link.notified_at is not None and now() - _aware(link.notified_at) < ALERT_EVERY:
        return False
    project = db.get(Project, link.project_id)
    owner = db.get(User, project.owner_id) if project else None
    if project is None or owner is None:
        return False
    rows = db.scalars(select(ClientResponse).where(ClientResponse.link_id == link.id)).all()
    waiting = {r.question_id for r in rows if r.status == "received"}
    if not waiting:
        return False
    n = len(waiting)
    email = compose(
        owner.email,
        f"Your client answered {n} question{'s' if n != 1 else ''} on {project.name}",
        [
            f"Hi {_first(owner.name)},",
            f"Your client answered {n} question{'s' if n != 1 else ''} on “{project.name}”.",
            "Open the project to read the answers and accept the ones that settle a decision.",
        ],
        ("Open the project", f"{site_url(settings)}/p/{project.id}"),
        "We send this at most once an hour for each client link.",
    )
    link.notified_at = now()
    tasks.add_task(mailer.send, email)
    return True


# ---------- API ----------


class Sent(BaseModel):
    sent: bool
    message: str


@router.post("/verify/send")
def resend_verification(
    tasks: BackgroundTasks,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
    settings: Settings = Depends(get_settings),
) -> Sent:
    if user.email_verified_at is not None:
        return Sent(sent=False, message="Your email is already confirmed.")
    if not mailer.available:
        raise HTTPException(503, "Email isn't set up on this site yet, so we can't send the link.")
    last = db.scalar(
        select(EmailToken.created_at)
        .where(EmailToken.user_id == user.id, EmailToken.kind == "verify")
        .order_by(EmailToken.created_at.desc())
    )
    if last is not None and (now() - _aware(last)).total_seconds() < RESEND_AFTER_S:
        raise HTTPException(429, "We just sent one. Please wait a minute before asking again.")
    send_verification(user, db, mailer, settings, tasks)
    return Sent(sent=True, message=f"We sent a link to {user.email}. It works for {VERIFY_HOURS} hours.")


class TokenIn(BaseModel):
    token: str = Field(max_length=200)


@router.post("/verify")
def verify(body: TokenIn, db: Session = Depends(get_db)) -> dict:
    """Opening the emailed link. No login needed: the link itself proves the person reads that inbox."""
    row = _use_token(body.token, "verify", db)
    user = db.get(User, row.user_id)
    if user is None:
        raise HTTPException(400, "This link isn't valid. Ask for a new one.")
    user.email_verified_at = user.email_verified_at or now()
    db.commit()
    return {"ok": True, "email": user.email}


class ForgotIn(BaseModel):
    email: str = Field(max_length=320)


@router.post("/forgot")
def forgot(
    body: ForgotIn,
    request: Request,
    tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
    settings: Settings = Depends(get_settings),
) -> Sent:
    """Always the same answer, so nobody can use it to find out which addresses have accounts."""
    _limit_attempts(request)
    if not mailer.available:
        raise HTTPException(
            503, "Password reset by email isn't available on this site yet. Sign in with Google if you can."
        )
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if user is not None:
        token = _new_token(user, "reset", RESET_HOURS, db)
        email = compose(
            user.email,
            "Reset your ALIGNORA password",
            [f"Hi {_first(user.name)},", "Someone (we hope you) asked to reset the password of your ALIGNORA account."],
            ("Choose a new password", f"{site_url(settings)}/reset?token={token}"),
            "The link works for 1 hour and only once. "
            "If you didn't ask, ignore this email: your password stays the same.",
        )
        tasks.add_task(mailer.send, email)
    return Sent(
        sent=True,
        message="If an account uses this address, we've emailed it a link to choose a new password. "
        "It works for 1 hour.",
    )


class ResetIn(BaseModel):
    token: str = Field(max_length=200)
    password: str = Field(max_length=200)


@router.post("/reset")
def reset(
    body: ResetIn,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> UserOut:
    """A new password from the emailed link. It ends every other session of the account (someone who knew the old
    password is logged out) and signs this browser in. The link also proves the address, so it counts as verified."""
    _limit_attempts(request)
    if not 8 <= len(body.password) <= 200:
        raise HTTPException(400, "Use a password with at least 8 characters.")
    row = _use_token(body.token, "reset", db)
    user = db.get(User, row.user_id)
    if user is None:
        raise HTTPException(400, "This link isn't valid. Ask for a new one.")
    user.password_hash = hash_password(body.password)
    user.email_verified_at = user.email_verified_at or now()
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    db.commit()
    _start_session(user, db, response, settings)
    return _out(user)

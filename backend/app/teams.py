"""Teams (FR-22): create a team, invite members by email, share the team's projects.

Joining needs two things: the secret invite link AND being signed in with the invited email address (emails are not
verified in every case, so the link alone, or the address alone, is not enough). Roles: owner and member. The owner
invites and removes members; a member can leave. Anyone outside a team gets 404 for its projects and its page.
Invites are links for now; FR-24 also emails them once an email service is set up.
"""

import secrets
from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select, update
from sqlalchemy.orm import Session

from .auth import current_user, get_db
from .config import Settings, get_settings
from .deps import get_mailer
from .email_check import check_email
from .mailer import Mailer
from .models import Project, Team, TeamInvite, TeamMember, User, now

INVITE_DAYS = 7
MAX_MEMBERS = 20  # people in one team, the owner included
MAX_OWNED = 5  # teams one person can create
MAX_OPEN_INVITES = 20

router = APIRouter(prefix="/api/teams", tags=["teams"])
invites_router = APIRouter(prefix="/api/invites", tags=["teams"])


class MemberOut(BaseModel):
    id: str
    name: str
    email: str
    role: str
    joined_at: datetime


class InviteOut(BaseModel):
    id: str
    email: str
    token: str
    expires_at: datetime
    emailed: bool = False  # FR-24: also sent by email (only when email is set up)


class TeamOut(BaseModel):
    id: str
    name: str
    role: str  # this user's role
    members: list[MemberOut]
    invites: list[InviteOut]  # only the owner sees open invites
    projects: int


class TeamIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class InviteIn(BaseModel):
    email: str = Field(max_length=320)


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)  # SQLite gives back naive datetimes


def _clean_name(name: str) -> str:
    cleaned = " ".join(name.split())[:80]
    if not cleaned:
        raise HTTPException(400, "Give the team a name.")
    return cleaned


def _membership(team_id: str, user: User, db: Session) -> tuple[Team, TeamMember]:
    team = db.get(Team, team_id)
    member = db.get(TeamMember, (team_id, user.id)) if team else None
    if team is None or member is None:
        raise HTTPException(404, "Team not found.")  # not a member: don't reveal the team exists
    return team, member


def _owner_only(team_id: str, user: User, db: Session) -> Team:
    team, member = _membership(team_id, user, db)
    if member.role != "owner":
        raise HTTPException(403, "Only the team's owner can do this.")
    return team


def _open_invites(team_id: str, db: Session) -> list[TeamInvite]:
    rows = db.scalars(
        select(TeamInvite).where(
            TeamInvite.team_id == team_id, TeamInvite.used_at.is_(None), TeamInvite.revoked.is_(False)
        )
    )
    return [i for i in rows if _aware(i.expires_at) > now()]


def _team_out(team: Team, member: TeamMember, db: Session) -> TeamOut:
    rows = db.execute(
        select(TeamMember, User).join(User, User.id == TeamMember.user_id).where(TeamMember.team_id == team.id)
    ).all()
    members = sorted(
        (MemberOut(id=u.id, name=u.name, email=u.email, role=m.role, joined_at=m.joined_at) for m, u in rows),
        key=lambda m: (m.role != "owner", m.joined_at),
    )
    invites = (
        [InviteOut(id=i.id, email=i.email, token=i.token, expires_at=i.expires_at) for i in _open_invites(team.id, db)]
        if member.role == "owner"
        else []
    )
    count = db.scalar(select(func.count()).select_from(Project).where(Project.team_id == team.id)) or 0
    return TeamOut(id=team.id, name=team.name, role=member.role, members=members, invites=invites, projects=count)


@router.get("")
def list_teams(user: User = Depends(current_user), db: Session = Depends(get_db)) -> list[TeamOut]:
    rows = db.execute(
        select(Team, TeamMember)
        .join(TeamMember, TeamMember.team_id == Team.id)
        .where(TeamMember.user_id == user.id)
        .order_by(Team.created_at)
    ).all()
    return [_team_out(t, m, db) for t, m in rows]


@router.post("", status_code=201)
def create_team(body: TeamIn, user: User = Depends(current_user), db: Session = Depends(get_db)) -> TeamOut:
    owned = db.scalar(select(func.count()).select_from(Team).where(Team.owner_id == user.id)) or 0
    if owned >= MAX_OWNED:
        raise HTTPException(409, f"You can own up to {MAX_OWNED} teams.")
    team = Team(name=_clean_name(body.name), owner_id=user.id)
    db.add(team)
    db.flush()
    member = TeamMember(team_id=team.id, user_id=user.id, role="owner")
    db.add(member)
    db.commit()
    return _team_out(team, member, db)


@router.patch("/{team_id}")
def rename_team(
    team_id: str, body: TeamIn, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> TeamOut:
    team = _owner_only(team_id, user, db)
    team.name = _clean_name(body.name)
    db.commit()
    return _team_out(team, db.get(TeamMember, (team_id, user.id)), db)


@router.delete("/{team_id}", status_code=204)
def delete_team(team_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> None:
    """The team goes; its projects are kept and go back to the people who made them (personal again)."""
    team = _owner_only(team_id, user, db)
    db.execute(update(Project).where(Project.team_id == team.id).values(team_id=None))
    db.execute(delete(TeamInvite).where(TeamInvite.team_id == team.id))
    db.execute(delete(TeamMember).where(TeamMember.team_id == team.id))
    db.delete(team)
    db.commit()


@router.post("/{team_id}/invites", status_code=201)
def invite(
    team_id: str,
    body: InviteIn,
    tasks: BackgroundTasks,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    mailer: Mailer = Depends(get_mailer),
    settings: Settings = Depends(get_settings),
) -> InviteOut:
    team = _owner_only(team_id, user, db)
    checked = check_email(body.email, keep_typo=True, dns_check=False)
    if not checked.ok:
        raise HTTPException(400, checked.message)
    email = checked.email
    already = db.scalar(
        select(TeamMember)
        .join(User, User.id == TeamMember.user_id)
        .where(TeamMember.team_id == team.id, User.email == email)
    )
    if already:
        raise HTTPException(409, "This person is already in the team.")
    members = db.scalar(select(func.count()).select_from(TeamMember).where(TeamMember.team_id == team.id)) or 0
    open_invites = _open_invites(team.id, db)
    if members + len(open_invites) >= MAX_MEMBERS or len(open_invites) >= MAX_OPEN_INVITES:
        raise HTTPException(409, f"A team can have up to {MAX_MEMBERS} people.")
    for old in open_invites:  # one live invite per address: a new one cancels the older link
        if old.email == email:
            old.revoked = True
    inv = TeamInvite(
        team_id=team.id,
        email=email,
        token=secrets.token_urlsafe(24),
        expires_at=now() + timedelta(days=INVITE_DAYS),
    )
    db.add(inv)
    db.commit()
    emailed = False
    if mailer.available:  # FR-24: the invite is emailed as well as shown as a link
        from .emails import invite_email

        tasks.add_task(mailer.send, invite_email(team, user, inv.email, inv.token, settings))
        emailed = True
    return InviteOut(id=inv.id, email=inv.email, token=inv.token, expires_at=inv.expires_at, emailed=emailed)


@router.delete("/{team_id}/invites/{invite_id}", status_code=204)
def cancel_invite(
    team_id: str, invite_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    _owner_only(team_id, user, db)
    inv = db.get(TeamInvite, invite_id)
    if inv is None or inv.team_id != team_id:
        raise HTTPException(404, "Invite not found.")
    inv.revoked = True
    db.commit()


@router.delete("/{team_id}/members/{user_id}", status_code=204)
def remove_member(
    team_id: str, user_id: str, user: User = Depends(current_user), db: Session = Depends(get_db)
) -> None:
    """The owner removes a member, or a member leaves (user_id = their own id). The owner can't leave: delete
    the team instead. The projects they made in the team stay in the team."""
    team, me = _membership(team_id, user, db)
    target = db.get(TeamMember, (team_id, user_id))
    if target is None:
        raise HTTPException(404, "Member not found.")
    if user_id == user.id:
        if me.role == "owner":
            raise HTTPException(409, "The owner can't leave the team. Delete the team instead.")
    elif me.role != "owner":
        raise HTTPException(403, "Only the team's owner can remove members.")
    db.delete(target)
    db.commit()


# --- joining with an invite link ---


class InvitePreview(BaseModel):
    team: str
    invited_by: str | None
    email_hint: str  # d•••@gmail.com: enough to know which account to use, without showing the address
    status: str  # open | used | expired | cancelled


def _hint(email: str) -> str:
    local, _, domain = email.partition("@")
    return f"{local[:1]}•••@{domain}"


def _invite(token: str, db: Session) -> tuple[TeamInvite, Team]:
    inv = db.scalar(select(TeamInvite).where(TeamInvite.token == token)) if 16 <= len(token) <= 64 else None
    team = db.get(Team, inv.team_id) if inv else None
    if inv is None or team is None:
        raise HTTPException(404, "This invite link doesn't exist.")
    return inv, team


def _status(inv: TeamInvite) -> str:
    if inv.used_at is not None:
        return "used"
    if inv.revoked:
        return "cancelled"
    if _aware(inv.expires_at) <= now():
        return "expired"
    return "open"


@invites_router.get("/{token}")
def preview_invite(token: str, db: Session = Depends(get_db)) -> InvitePreview:
    """What the join page shows before sign-in: the team's name, who invited, and a hint of the address."""
    inv, team = _invite(token, db)
    owner = db.get(User, team.owner_id)
    first = owner.name.split()[0] if owner and owner.name.split() else None
    return InvitePreview(team=team.name, invited_by=first, email_hint=_hint(inv.email), status=_status(inv))


@invites_router.post("/{token}/accept")
def accept_invite(token: str, user: User = Depends(current_user), db: Session = Depends(get_db)) -> TeamOut:
    inv, team = _invite(token, db)
    state = _status(inv)
    if state != "open":
        words = {"used": "has already been used", "cancelled": "was cancelled", "expired": "has expired"}[state]
        raise HTTPException(410, f"This invite {words}. Ask the team's owner for a new link.")
    if user.email != inv.email:
        raise HTTPException(403, f"This invite is for {_hint(inv.email)}. Log in with that address to join the team.")
    member = db.get(TeamMember, (team.id, user.id))
    if member is None:
        member = TeamMember(team_id=team.id, user_id=user.id, role="member")
        db.add(member)
    inv.used_at = now()
    db.commit()
    return _team_out(team, member, db)

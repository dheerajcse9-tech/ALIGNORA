"""FR-35, NFR-11: "Continue with Google" (OpenID Connect, authorization-code flow with PKCE).

How it works, in plain words:
1. /start makes three random secrets (state, PKCE verifier, nonce), keeps them in a short-lived httpOnly cookie,
   and sends the browser to Google.
2. Google asks the person to pick an account, then sends the browser back to /callback with a one-time code.
3. /callback checks `state` (so another site can't start a login for you), swaps the code for an ID token
   directly with Google (server to server, with the secret and the PKCE verifier), checks the token
   (issuer, audience, expiry, nonce, verified email), then signs the person in with our normal session cookie.

The browser always talks to our own address (/api/... on Vercel, forwarded to Render), so the session cookie
is first-party and works in incognito. We ask Google only for `openid email profile`.

The ID token comes straight from Google's token endpoint over HTTPS, so (OpenID Connect Core §3.1.3.7) TLS
proves who sent it and we don't need a JWT library to check its signature. We still check every claim.
"""

import base64
import hashlib
import json
import secrets
import time
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, Request
from fastapi.responses import RedirectResponse
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .auth import _limit_attempts, _start_session, get_db
from .config import Settings, get_settings
from .models import LoginSession, User, now

ISSUERS = {"https://accounts.google.com", "accounts.google.com"}
FLOW_COOKIE = "alignora_google"
FLOW_SECONDS = 600  # the person has 10 minutes to finish at Google

router = APIRouter(prefix="/api/auth", tags=["auth"])


def enabled(settings: Settings) -> bool:
    return bool(settings.google_client_id and settings.google_client_secret)


def redirect_uri(settings: Settings) -> str:
    """The address Google sends the person back to: the site's own address (see the module notes)."""
    base = (settings.public_url or (settings.origins[0] if settings.origins else "")).rstrip("/")
    return f"{base}/api/auth/google/callback"


def _b64(data: bytes) -> str:
    return base64.urlsafe_b64encode(data).rstrip(b"=").decode()


def _safe_next(next_: str | None) -> str:
    """Only our own pages (or "save"), never another website: stops "open redirect" tricks."""
    if next_ == "save":
        return next_
    if next_ and next_.startswith("/") and not next_.startswith("//") and "\\" not in next_ and len(next_) <= 200:
        return next_
    return ""


def _to_login(result: str, next_: str = "", new: bool = False) -> RedirectResponse:
    """Back to /login, which finishes the job (it knows about a guest's unsaved review)."""
    query = {"google": result}
    if next_:
        query["next"] = next_
    if new:
        query["new"] = "1"
    return RedirectResponse(f"/login?{urlencode(query)}", status_code=303)


@router.get("/providers")
def providers(request: Request, settings: Settings = Depends(get_settings)) -> dict[str, bool]:
    """Which sign-in buttons to show. Google appears only when its keys are set; `email` (FR-24): whether we can
    send emails (password reset, address confirmation)."""
    return {
        "google": enabled(settings),
        "email": bool(getattr(request.app.state, "mailer", None)) and request.app.state.mailer.available,
    }


@router.get("/google/start")
def start(request: Request, next: str | None = None, settings: Settings = Depends(get_settings)) -> RedirectResponse:
    if not enabled(settings):
        return _to_login("unavailable", _safe_next(next))
    _limit_attempts(request)
    state, verifier, nonce = secrets.token_urlsafe(24), secrets.token_urlsafe(48), secrets.token_urlsafe(24)
    challenge = _b64(hashlib.sha256(verifier.encode()).digest())
    params = {
        "client_id": settings.google_client_id,
        "redirect_uri": redirect_uri(settings),
        "response_type": "code",
        "scope": "openid email profile",
        "state": state,
        "nonce": nonce,
        "code_challenge": challenge,
        "code_challenge_method": "S256",
        "prompt": "select_account",
    }
    response = RedirectResponse(f"{settings.google_auth_url}?{urlencode(params)}", status_code=303)
    flow = {"state": state, "verifier": verifier, "nonce": nonce, "next": _safe_next(next)}
    response.set_cookie(
        FLOW_COOKIE,
        _b64(json.dumps(flow).encode()),
        max_age=FLOW_SECONDS,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",  # sent when Google sends the browser back (a top-level GET)
        path="/api/auth/google",
    )
    return response


async def exchange_code(code: str, verifier: str, settings: Settings) -> dict:
    """Swap the one-time code for tokens, server to server. Tests replace this with a fake Google."""
    data = {
        "code": code,
        "client_id": settings.google_client_id,
        "client_secret": settings.google_client_secret,
        "redirect_uri": redirect_uri(settings),
        "grant_type": "authorization_code",
        "code_verifier": verifier,
    }
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.post(settings.google_token_url, data=data)
    r.raise_for_status()
    return r.json()


def claims_from(id_token: str, settings: Settings, nonce: str) -> dict | None:
    """The person's details from Google's ID token, or None if any check fails."""
    try:
        payload = id_token.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
    except (IndexError, ValueError):
        return None
    if not isinstance(claims, dict):
        return None
    ok = (
        claims.get("iss") in ISSUERS
        and claims.get("aud") == settings.google_client_id
        and isinstance(claims.get("exp"), int | float)
        and claims["exp"] > time.time()
        and isinstance(claims.get("nonce"), str)
        and secrets.compare_digest(claims["nonce"], nonce)
        and claims.get("email_verified") is True
        and isinstance(claims.get("email"), str)
        and isinstance(claims.get("sub"), str)
        and claims["sub"]
    )
    return claims if ok else None


def _read_flow(request: Request) -> dict | None:
    raw = request.cookies.get(FLOW_COOKIE)
    if not raw:
        return None
    try:
        flow = json.loads(base64.urlsafe_b64decode(raw + "=" * (-len(raw) % 4)))
    except ValueError:
        return None
    keys = ("state", "verifier", "nonce", "next")
    return flow if isinstance(flow, dict) and all(isinstance(flow.get(k), str) for k in keys) else None


def sign_in_user(db: Session, claims: dict) -> tuple[User | None, bool]:
    """Find or make the account for this Google person. Returns (user, is_new); (None, False) if it clashes."""
    sub, email = claims["sub"], claims["email"].strip().lower()
    user = db.scalar(select(User).where(User.google_sub == sub))
    if user:
        if user.email_verified_at is None:  # FR-24: Google only gives verified addresses
            user.email_verified_at = now()
            db.commit()
        return user, False
    user = db.scalar(select(User).where(User.email == email))
    if user:
        if user.google_sub:  # this email belongs to a different Google account: refuse rather than guess
            return None, False
        user.google_sub = sub
        if user.email_verified_at is None:
            # The real owner of the address has just proved it, and nobody had proved it for the password, so
            # switch the password off and end the account's other sessions (decision 2026-12-11). An address
            # confirmed by our email (FR-24) was proved by the same person: that account keeps its password.
            user.password_hash = ""
            db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
            user.email_verified_at = now()
        db.commit()
        return user, False
    name = " ".join(str(claims.get("name") or email.split("@")[0]).split())[:80] or "Friend"
    user = User(name=name, email=email, password_hash="", google_sub=sub, email_verified_at=now())
    db.add(user)
    db.commit()
    return user, True


@router.get("/google/callback")
async def callback(
    request: Request,
    code: str | None = None,
    state: str | None = None,
    error: str | None = None,
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
) -> RedirectResponse:
    flow = _read_flow(request)
    next_ = flow["next"] if flow else ""

    def finish(response: RedirectResponse) -> RedirectResponse:
        response.delete_cookie(FLOW_COOKIE, path="/api/auth/google")  # each flow is used once
        return response

    if not enabled(settings):
        return finish(_to_login("unavailable", next_))
    if error or not code:
        return finish(_to_login("cancelled", next_))  # the person pressed Cancel at Google
    if not flow or not state or not secrets.compare_digest(state, flow["state"]):
        return finish(_to_login("failed", next_))
    try:
        tokens = await exchange_code(code, flow["verifier"], settings)
    except (httpx.HTTPError, ValueError):
        return finish(_to_login("failed", next_))
    claims = claims_from(str(tokens.get("id_token", "")), settings, flow["nonce"])
    if claims is None:
        return finish(_to_login("failed", next_))
    user, is_new = sign_in_user(db, claims)
    if user is None:
        return finish(_to_login("failed", next_))
    response = _to_login("ok", next_, is_new)
    _start_session(user, db, response, settings)
    return finish(response)

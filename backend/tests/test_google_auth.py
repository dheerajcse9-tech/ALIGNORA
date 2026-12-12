"""FR-35, NFR-11: "Continue with Google", tested against a FAKE Google (no network, no real keys)."""

import base64
import hashlib
import json
import time
from urllib.parse import parse_qs, urlparse

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import google_auth, main
from app.config import Settings, get_settings
from app.google_auth import FLOW_COOKIE, claims_from
from app.models import User, now

SETTINGS = Settings(
    google_client_id="cid.apps.googleusercontent.com",
    google_client_secret="test-secret",
    public_url="https://alignora.test",
    email_dns_check=False,
)


def id_token(**claims) -> str:
    """An ID token shaped like Google's (header.payload.signature). Only the payload is read."""
    part = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).rstrip(b"=").decode()  # noqa: E731
    return f"{part({'alg': 'RS256'})}.{part(claims)}.sig"


def claims(expected_nonce, **over):
    base = {
        "iss": "https://accounts.google.com",
        "aud": SETTINGS.google_client_id,
        "exp": int(time.time()) + 600,
        "nonce": expected_nonce,
        "sub": "google-111",
        "email": "Asha@Gmail.com",
        "email_verified": True,
        "name": "Asha  Kumari",
    }
    return base | over


class FakeGoogle:
    """Plays Google's token endpoint: checks the PKCE verifier against the challenge from /start."""

    def __init__(self, monkeypatch):
        self.challenge = ""
        self.nonce = ""
        self.override: dict = {}
        self.fail = False
        monkeypatch.setattr(google_auth, "exchange_code", self.exchange)

    async def exchange(self, code, verifier, settings):
        if self.fail:
            raise httpx.ConnectError("google is down")
        made = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
        assert code == "one-time-code" and made == self.challenge, "PKCE verifier must match the challenge"
        return {"id_token": id_token(**claims(self.nonce, **self.override)), "access_token": "x"}


@pytest.fixture
def client():
    main.app.dependency_overrides[get_settings] = lambda: SETTINGS
    with TestClient(main.app, base_url="https://testserver", follow_redirects=False) as c:
        yield c
    main.app.dependency_overrides.clear()


@pytest.fixture
def google(monkeypatch):
    return FakeGoogle(monkeypatch)


def go_to_google(c, google, next_="/dashboard"):
    r = c.get("/api/auth/google/start", params={"next": next_})
    assert r.status_code == 303
    url = urlparse(r.headers["location"])
    q = {k: v[0] for k, v in parse_qs(url.query).items()}
    google.challenge, google.nonce = q["code_challenge"], q["nonce"]
    return r, q


def come_back(c, q, **params):
    return c.get("/api/auth/google/callback", params={"code": "one-time-code", "state": q["state"]} | params)


def back_to(r) -> dict:
    url = urlparse(r.headers["location"])
    assert url.path == "/login" and not url.netloc  # always our own page, never another site
    return {k: v[0] for k, v in parse_qs(url.query).items()}


def me(c):
    return c.get("/api/auth/me").json()["user"]


def test_button_shows_only_when_keys_are_set(client):
    assert client.get("/api/auth/providers").json() == {"google": True, "email": False}
    main.app.dependency_overrides[get_settings] = lambda: Settings(google_client_id="", google_client_secret="")
    assert client.get("/api/auth/providers").json() == {"google": False, "email": False}
    assert back_to(client.get("/api/auth/google/start")) == {"google": "unavailable"}


def test_start_sends_the_person_to_google_with_pkce_and_a_short_private_cookie(client, google):
    r, q = go_to_google(client, google)
    assert r.headers["location"].startswith("https://accounts.google.com/o/oauth2/v2/auth?")
    assert q["client_id"] == SETTINGS.google_client_id and q["scope"] == "openid email profile"
    assert q["redirect_uri"] == "https://alignora.test/api/auth/google/callback"  # the site's own address
    assert q["code_challenge_method"] == "S256" and len(q["state"]) >= 30 and q["response_type"] == "code"
    cookie = r.headers["set-cookie"]
    assert FLOW_COOKIE in cookie and "HttpOnly" in cookie and "Secure" in cookie and "Max-Age=600" in cookie
    assert "test-secret" not in r.headers["location"]


def test_new_google_user_gets_an_account_and_the_welcome_questions(client, google):
    _, q = go_to_google(client, google)
    r = come_back(client, q)
    assert back_to(r) == {"google": "ok", "next": "/dashboard", "new": "1"}
    assert f"{FLOW_COOKIE}=" in r.headers["set-cookie"]  # the one-time flow cookie is cleared
    user = me(client)
    assert user["email"] == "asha@gmail.com" and user["name"] == "Asha Kumari" and user["profile"] is None
    # Signing in again finds the same account (by Google's id) and is not "new"
    client.post("/api/auth/logout")
    _, q = go_to_google(client, google)
    assert back_to(come_back(client, q)).get("new") is None and me(client)["id"] == user["id"]


def test_google_account_has_no_password(client, google):
    _, q = go_to_google(client, google)
    come_back(client, q)
    client.post("/api/auth/logout")
    r = client.post("/api/auth/login", json={"email": "asha@gmail.com", "password": ""})
    assert r.status_code == 401 and "Continue with Google" in r.json()["detail"]


def test_existing_password_account_is_joined_and_its_password_switched_off(client, google):
    # Someone (maybe a stranger) signed up with this Gmail address in Round 2, when addresses weren't checked
    with TestClient(main.app, base_url="https://testserver") as stranger:
        body = {"name": "Stranger", "email": "asha@gmail.com", "password": "pass word 1"}
        stranger.post("/api/auth/signup", json=body)
        old_id = me(stranger)["id"]
        _, q = go_to_google(client, google)
        assert back_to(come_back(client, q)) == {"google": "ok", "next": "/dashboard"}
        assert me(client)["id"] == old_id  # same account: saved projects stay
        assert me(stranger) is None  # every other session ended
        r = stranger.post("/api/auth/login", json={"email": "asha@gmail.com", "password": "pass word 1"})
        assert r.status_code == 401  # the unproven password no longer works


def test_an_address_confirmed_by_our_email_keeps_its_password_when_google_joins(client, google):
    # FR-24: the person opened our emailed link, so they already proved the address: nothing to switch off
    with TestClient(main.app, base_url="https://testserver") as owner:
        owner.post("/api/auth/signup", json={"name": "Asha", "email": "asha@gmail.com", "password": "pass word 1"})
        with main.app.state.db.Session() as s:
            s.scalar(select(User).where(User.email == "asha@gmail.com")).email_verified_at = now()
            s.commit()
        _, q = go_to_google(client, google)
        assert back_to(come_back(client, q))["google"] == "ok"
        assert me(owner) is not None  # the other session stays
        r = owner.post("/api/auth/login", json={"email": "asha@gmail.com", "password": "pass word 1"})
        assert r.status_code == 200 and r.json()["email_verified"] is True


def test_google_accounts_count_as_verified(client, google):
    _, q = go_to_google(client, google)
    come_back(client, q)
    assert me(client)["email_verified"] is True


@pytest.mark.parametrize(
    "bad",
    [{"aud": "someone-else"}, {"iss": "https://evil.example"}, {"exp": int(time.time()) - 5},
     {"email_verified": False}, {"nonce": "replayed"}, {"sub": ""}],
)  # fmt: skip
def test_tokens_that_fail_any_check_sign_nobody_in(client, google, bad):
    _, q = go_to_google(client, google)
    google.override = bad
    assert back_to(come_back(client, q))["google"] == "failed"
    assert me(client) is None


def test_wrong_or_missing_state_is_refused(client, google):
    _, q = go_to_google(client, google)
    assert (
        back_to(client.get("/api/auth/google/callback", params={"code": "one-time-code", "state": "forged"}))["google"]
        == "failed"
    )
    client.cookies.clear()  # a login started in another browser
    assert back_to(come_back(client, q))["google"] == "failed"
    assert me(client) is None


def test_cancel_at_google_and_google_down_are_friendly(client, google):
    _, q = go_to_google(client, google)
    assert back_to(come_back(client, q, error="access_denied", code=""))["google"] == "cancelled"
    _, q = go_to_google(client, google)
    google.fail = True
    assert back_to(come_back(client, q))["google"] == "failed"


def test_an_email_owned_by_another_google_account_is_refused(client, google):
    _, q = go_to_google(client, google)
    come_back(client, q)
    client.post("/api/auth/logout")
    _, q = go_to_google(client, google)
    google.override = {"sub": "google-222"}  # different Google person, same address
    assert back_to(come_back(client, q))["google"] == "failed"
    db = next(main.app.state.db.session())
    assert [u.google_sub for u in db.scalars(select(User))] == ["google-111"]


@pytest.mark.parametrize(
    ("asked", "kept"),
    [("/p/abc", "/p/abc"), ("save", "save"), ("https://evil.example", None), ("//evil.example", None),
     ("/\\evil.example", None)],
)  # fmt: skip
def test_only_our_own_pages_are_used_after_login(client, google, asked, kept):
    _, q = go_to_google(client, google, next_=asked)
    assert back_to(come_back(client, q)).get("next") == kept


def test_claims_reader_ignores_junk():
    assert claims_from("not-a-token", SETTINGS, "n") is None
    assert claims_from("a.!!!.c", SETTINGS, "n") is None
    assert claims_from(id_token(**claims("n")), SETTINGS, "n")["email"] == "Asha@Gmail.com"

"""Accounts (FR-16, NFR-10): sign up, log in, log out, and the rules that keep them safe."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import main
from app.auth import COOKIE, hash_password, verify_password
from app.models import LoginSession, User


@pytest.fixture
def client():
    # https, because the login cookie is "Secure" (sent only over https), like in production
    with TestClient(main.app, base_url="https://testserver") as c:
        yield c


def signup(c, email="asha@example.com", password="correct horse", name="Asha"):
    return c.post("/api/auth/signup", json={"name": name, "email": email, "password": password})


def test_passwords_are_hashed_never_stored():
    h = hash_password("correct horse")
    assert "correct horse" not in h and h.startswith("$2")
    assert verify_password("correct horse", h) and not verify_password("wrong", h)
    assert verify_password("x" * 150, hash_password("x" * 150))  # long passphrases work too


def test_signup_logs_you_in_with_a_safe_cookie(client):
    r = signup(client, email="  Asha@Example.com ")
    assert r.status_code == 201 and r.json()["email"] == "asha@example.com"
    cookie = r.headers["set-cookie"]
    assert "HttpOnly" in cookie and "Secure" in cookie and "SameSite=lax" in cookie
    assert client.get("/api/auth/me").json()["user"]["name"] == "Asha"
    # The database keeps only a hash of the cookie's token
    with main.app.state.db.Session() as db:
        stored = db.scalar(select(LoginSession))
        assert stored.token_hash != client.cookies.get(COOKIE)
        assert db.scalar(select(User)).password_hash != "correct horse"


def test_signup_rules_give_clear_messages(client):
    assert "8 characters" in signup(client, password="short").json()["detail"]
    assert "email address" in signup(client, email="not-an-email").json()["detail"]
    assert "your name" in signup(client, name="   ").json()["detail"]
    assert signup(client).status_code == 201
    r = signup(client, email="ASHA@example.com")
    assert r.status_code == 409 and "Log in instead" in r.json()["detail"]


def test_login_logout_and_wrong_password(client):
    signup(client)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").json() == {"user": None}  # logged out: 200, not an error

    bad = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "nope nope"})
    nobody = client.post("/api/auth/login", json={"email": "ghost@example.com", "password": "nope nope"})
    assert bad.status_code == nobody.status_code == 401
    assert bad.json() == nobody.json()  # same message: doesn't reveal which emails have accounts

    ok = client.post("/api/auth/login", json={"email": "ASHA@example.com", "password": "correct horse"})
    assert ok.status_code == 200 and client.get("/api/auth/me").json()["user"]["email"] == "asha@example.com"


def test_logout_really_ends_the_session(client):
    signup(client)
    token = client.cookies.get(COOKIE)
    client.post("/api/auth/logout")
    client.cookies.set(COOKIE, token)  # someone replays the old cookie
    assert client.get("/api/auth/me").json() == {"user": None}


def test_password_guessing_is_slowed_down(client):
    for _ in range(10):
        client.post("/api/auth/login", json={"email": "a@b.co", "password": "guess1234"})
    r = client.post("/api/auth/login", json={"email": "a@b.co", "password": "guess1234"})
    assert r.status_code == 429


def test_no_answer_may_be_cached(client):
    # Vercel forwards /api to the server; a cached "who am I" could show one person's account to another.
    signup(client)
    for res in (client.get("/api/auth/me"), client.get("/api/projects"), client.get("/api/health")):
        assert res.headers["cache-control"] == "no-store"
        assert "Cookie" in res.headers["vary"]

"""FR-27: welcome answers after sign-up are saved on the account, can be skipped and changed later."""

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import main
from app.db import Database


@pytest.fixture
def client():
    with TestClient(main.app, base_url="https://testserver") as c:
        yield c


def signup(c, email="welcome@example.com"):
    return c.post("/api/auth/signup", json={"name": "Ravi", "email": email, "password": "correct horse"})


def test_new_account_has_not_answered_yet(client):
    assert signup(client).json()["profile"] is None
    assert client.get("/api/auth/me").json()["user"]["profile"] is None


def test_answers_are_saved_and_can_be_changed(client):
    signup(client, "w2@example.com")
    r = client.put(
        "/api/auth/me/profile",
        json={"role": "freelancer", "builds": ["website", "website", "design"], "sources": ["whatsapp"]},
    )
    assert r.status_code == 200
    assert r.json()["profile"] == {"role": "freelancer", "builds": ["website", "design"], "sources": ["whatsapp"]}
    assert client.get("/api/auth/me").json()["user"]["profile"]["role"] == "freelancer"

    changed = client.put("/api/auth/me/profile", json={"role": "agency", "builds": [], "sources": ["email"]}).json()
    assert changed["profile"] == {"role": "agency", "builds": [], "sources": ["email"]}


def test_skipping_saves_an_empty_profile(client):
    signup(client, "w3@example.com")
    r = client.put("/api/auth/me/profile", json={})
    assert r.json()["profile"] == {"role": None, "builds": [], "sources": []}  # not None: don't ask again


def test_only_known_answers_and_only_when_logged_in(client):
    signup(client, "w4@example.com")
    assert client.put("/api/auth/me/profile", json={"role": "hacker"}).status_code == 422
    assert client.put("/api/auth/me/profile", json={"sources": ["<script>"]}).status_code == 422
    client.post("/api/auth/logout")
    assert client.put("/api/auth/me/profile", json={"role": "student"}).status_code == 401


def test_old_database_gets_the_new_column(tmp_path):
    """A database made before FR-27 and FR-35 (no users.profile or google_sub) is upgraded at start-up."""
    db = Database(f"sqlite:///{tmp_path / 'old.db'}")
    with db.engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE users (id VARCHAR(32) PRIMARY KEY, email VARCHAR(254), name VARCHAR(80), "
                "password_hash VARCHAR(100), created_at DATETIME)"
            )
        )
        conn.execute(text("INSERT INTO users VALUES ('u1', 'old@example.com', 'Old', 'x', '2026-12-01')"))
    db.create_tables()
    db.create_tables()  # running twice is safe
    with db.engine.connect() as conn:
        row = conn.execute(text("SELECT email, profile, google_sub FROM users")).one()
        assert row == ("old@example.com", None, None)

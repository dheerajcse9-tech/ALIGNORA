"""Real emails (FR-24) with a fake mailer: nothing is really sent. Verify, reset, invites, client-answered alerts,
no request text in any email, and everything still works with no email set up."""

import copy
import json
import re
from datetime import timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app import auth, main
from app.config import Settings
from app.db import Database
from app.mailer import Email, NoMailer, ResendMailer, compose
from app.models import ClientLink, EmailToken, User, now
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider


class FakeMailer:
    available = True

    def __init__(self):
        self.sent: list[Email] = []

    def send(self, email: Email) -> bool:
        self.sent.append(email)
        return True


def start(mailer):
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main.app.state.mailer = mailer
    main._CACHE.clear()
    main._HITS.clear()
    auth._ATTEMPTS.clear()
    return TestClient(main.app, base_url="https://testserver")


@pytest.fixture
def mail():
    return FakeMailer()


@pytest.fixture
def client(mail):
    with start(mail) as c:
        yield c
    main.app.dependency_overrides.clear()
    main.app.state.mailer = NoMailer()


@pytest.fixture
def nomail():
    with start(NoMailer()) as c:
        yield c
    main.app.dependency_overrides.clear()


def signup(c, email="asha@example.com", password="password123"):
    c.cookies.clear()
    return c.post("/api/auth/signup", json={"name": "Asha Rao", "email": email, "password": password})


def token_in(email: Email, path: str) -> str:
    m = re.search(rf"{path}\?token=([\w-]+)", email.text)
    assert m, email.text
    assert m.group(1) in email.html  # the button and the plain link carry the same token
    return m.group(1)


def test_signup_sends_a_verification_link_that_works_once(client, mail):
    me = signup(client).json()
    assert me["email_verified"] is False
    assert len(mail.sent) == 1 and mail.sent[0].to == "asha@example.com"
    assert mail.sent[0].subject == "Confirm your email for ALIGNORA" and "24 hours" in mail.sent[0].text
    token = token_in(mail.sent[0], "/verify")

    client.cookies.clear()  # the link works without being signed in (a phone's mail app, another browser)
    assert client.post("/api/auth/verify", json={"token": token}).json() == {"ok": True, "email": "asha@example.com"}
    assert client.post("/api/auth/verify", json={"token": token}).status_code == 410  # once only
    assert client.post("/api/auth/verify", json={"token": "x" * 40}).status_code == 400
    client.post("/api/auth/login", json={"email": "asha@example.com", "password": "password123"})
    assert client.get("/api/auth/me").json()["user"]["email_verified"] is True
    assert client.post("/api/auth/verify/send").json()["sent"] is False  # nothing more to confirm


def test_resend_waits_a_minute_and_cancels_the_older_link(client, mail):
    signup(client)
    first = token_in(mail.sent[0], "/verify")
    assert client.post("/api/auth/verify/send").status_code == 429  # just sent at sign-up
    with main.app.state.db.Session() as s:  # a minute later
        for row in s.scalars(select(EmailToken)):
            row.created_at = now() - timedelta(minutes=2)
        s.commit()
    assert client.post("/api/auth/verify/send").json()["sent"] is True
    second = token_in(mail.sent[1], "/verify")
    assert client.post("/api/auth/verify", json={"token": first}).status_code == 410  # replaced
    assert client.post("/api/auth/verify", json={"token": second}).status_code == 200


def test_verification_link_expires_after_24_hours(client, mail):
    signup(client)
    token = token_in(mail.sent[0], "/verify")
    with main.app.state.db.Session() as s:
        s.scalars(select(EmailToken)).one().expires_at = now() - timedelta(seconds=1)
        s.commit()
    r = client.post("/api/auth/verify", json={"token": token})
    assert r.status_code == 410 and "expired" in r.json()["detail"]


def test_forgot_password_never_says_whether_an_address_has_an_account(client, mail):
    signup(client)
    mail.sent.clear()
    client.cookies.clear()
    known = client.post("/api/auth/forgot", json={"email": " Asha@Example.com "})
    unknown = client.post("/api/auth/forgot", json={"email": "nobody@example.com"})
    assert known.status_code == unknown.status_code == 200 and known.json() == unknown.json()
    assert [e.to for e in mail.sent] == ["asha@example.com"]  # only a real account gets an email
    assert "1 hour" in mail.sent[0].text and "only once" in mail.sent[0].text


def test_reset_sets_the_password_ends_other_sessions_and_works_once(client, mail):
    signup(client)
    with TestClient(main.app, base_url="https://testserver") as other_device:
        other_device.post("/api/auth/login", json={"email": "asha@example.com", "password": "password123"})
        assert other_device.get("/api/auth/me").json()["user"] is not None
        client.cookies.clear()
        client.post("/api/auth/forgot", json={"email": "asha@example.com"})
        token = token_in(mail.sent[-1], "/reset")

        assert client.post("/api/auth/reset", json={"token": token, "password": "short"}).status_code == 400
        r = client.post("/api/auth/reset", json={"token": token, "password": "a new password"})
        assert r.status_code == 200 and r.json()["email_verified"] is True  # the link proves the address
        assert client.get("/api/auth/me").json()["user"]["email"] == "asha@example.com"  # signed in here
        assert other_device.get("/api/auth/me").json()["user"] is None  # every other session ended
    assert client.post("/api/auth/reset", json={"token": token, "password": "another one!"}).status_code == 410
    auth._ATTEMPTS.clear()
    old = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "password123"})
    new = client.post("/api/auth/login", json={"email": "asha@example.com", "password": "a new password"})
    assert old.status_code == 401 and new.status_code == 200
    # a verify token can't be used as a reset token, and the other way round
    verify = token_in(mail.sent[0], "/verify")
    assert client.post("/api/auth/reset", json={"token": verify, "password": "sneaky one"}).status_code == 400


def test_reset_link_expires_after_an_hour(client, mail):
    signup(client)
    client.post("/api/auth/forgot", json={"email": "asha@example.com"})
    token = token_in(mail.sent[-1], "/reset")
    with main.app.state.db.Session() as s:
        for row in s.scalars(select(EmailToken).where(EmailToken.kind == "reset")):
            row.expires_at = now() - timedelta(seconds=1)
        s.commit()
    assert client.post("/api/auth/reset", json={"token": token, "password": "a new password"}).status_code == 410


def test_team_invites_are_emailed_as_well(client, mail):
    signup(client)
    team = client.post("/api/teams", json={"name": "Pixel Studio"}).json()
    inv = client.post(f"/api/teams/{team['id']}/invites", json={"email": "sana@example.com"}).json()
    assert inv["emailed"] is True
    email = mail.sent[-1]
    assert email.to == "sana@example.com" and email.subject == "Asha invited you to Pixel Studio on ALIGNORA"
    assert f"/join/{inv['token']}" in email.text and "7 days" in email.text


def make_link(c):
    review = c.post("/api/review", json={"text": CAFE}).json()
    state = {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}
    pid = c.post("/api/projects", json={"state": state}).json()["id"]
    link = c.post(f"/api/projects/{pid}/links", json={"questions": review["questions"]}).json()
    return pid, link, review


def answer(c, link, n):
    c.cookies.clear()
    qs = link["questions"][:n]
    body = {"answers": [{"question_id": q["id"], "other": "by 20 January"} for q in qs]}
    assert c.post(f"/api/c/{link['token']}/answers", json=body).status_code == 200


def test_client_answered_alert_at_most_once_an_hour_and_without_request_text(client, mail):
    signup(client)
    pid, link, review = make_link(client)
    mail.sent.clear()
    answer(client, link, 2)
    assert len(mail.sent) == 1
    email = mail.sent[0]
    assert email.to == "asha@example.com" and email.subject == "Your client answered 2 questions on Café website"
    assert f"/p/{pid}" in email.text
    for s in review["sentences"]:  # never the client's request text
        assert s["text"] not in email.text and s["text"] not in email.html
    assert "by 20 January" not in email.text  # nor the answers themselves

    answer(client, link, 3)  # more answers within the hour: no second email
    assert len(mail.sent) == 1
    with main.app.state.db.Session() as s:  # an hour later
        s.scalars(select(ClientLink)).one().notified_at = now() - timedelta(minutes=61)
        s.commit()
    answer(client, link, 3)
    assert len(mail.sent) == 2 and "3 questions" in mail.sent[1].subject


def test_everything_works_with_no_email_set_up(nomail):
    c = nomail
    assert c.get("/api/auth/providers").json()["email"] is False
    assert signup(c).json()["email_verified"] is False  # sign-up works, nothing is sent
    r = c.post("/api/auth/verify/send")
    assert r.status_code == 503 and "isn't set up" in r.json()["detail"]
    team = c.post("/api/teams", json={"name": "Pixel"}).json()
    assert c.post(f"/api/teams/{team['id']}/invites", json={"email": "s@example.com"}).json()["emailed"] is False
    _, link, _ = make_link(c)
    answer(c, link, 1)  # answers are saved as before
    c.cookies.clear()
    r = c.post("/api/auth/forgot", json={"email": "asha@example.com"})
    assert r.status_code == 503 and "isn't available" in r.json()["detail"]


def test_resend_mailer_sends_the_right_request_and_never_raises():
    seen = []

    def handler(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json={"id": "e1"})

    settings = Settings(resend_api_key="re_test_key", email_from="ALIGNORA <hi@example.com>")
    m = ResendMailer(settings, transport=httpx.MockTransport(handler))
    email = compose("a@example.com", "Hello <there>", ["Line & one"], ("Open", "https://x.example/p?a=1&b=2"), "Bye")
    assert m.send(email) is True
    r = seen[0]
    body = json.loads(r.content)
    assert str(r.url) == "https://api.resend.com/emails" and r.headers["authorization"] == "Bearer re_test_key"
    assert body["from"] == "ALIGNORA <hi@example.com>" and body["to"] == ["a@example.com"]
    assert "Line &amp; one" in body["html"] and "<there>" not in body["html"]  # escaped
    assert "https://x.example/p?a=1&b=2" in body["text"]

    down = ResendMailer(settings, transport=httpx.MockTransport(lambda _: httpx.Response(500)))
    assert down.send(email) is False
    broken = ResendMailer(
        settings, transport=httpx.MockTransport(lambda _: (_ for _ in ()).throw(httpx.ConnectError("x")))
    )
    assert broken.send(email) is False


def test_old_database_gets_the_email_columns(tmp_path):
    db = Database(f"sqlite:///{tmp_path / 'old.db'}")
    db.create_tables()
    with db.engine.begin() as conn:
        conn.execute(text("DROP TABLE users"))
        conn.execute(text("CREATE TABLE users (id VARCHAR(32) PRIMARY KEY, email VARCHAR(254), name VARCHAR(80), "
                          "password_hash VARCHAR(100), created_at DATETIME)"))  # fmt: skip
        conn.execute(text("INSERT INTO users VALUES ('u1', 'a@example.com', 'A', 'x', '2026-12-01')"))
    db.create_tables()
    db.create_tables()  # running twice is safe
    with db.Session() as s:
        user = s.get(User, "u1")
        assert user.email == "a@example.com" and user.email_verified_at is None
    with db.engine.connect() as conn:
        assert "notified_at" in {c[1] for c in conn.execute(text("PRAGMA table_info(client_links)"))}

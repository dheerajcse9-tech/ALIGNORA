"""Client question form (FR-17): no-login link, only the questions, answers come back, links expire."""

import copy
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select

from app import main
from app.models import ClientLink, now
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider


@pytest.fixture
def client():
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app, base_url="https://testserver") as c:
        yield c
    main.app.dependency_overrides.clear()


def setup_project(c):
    c.post("/api/auth/signup", json={"name": "Asha Rao", "email": "asha@example.com", "password": "password123"})
    review = c.post("/api/review", json={"text": CAFE}).json()
    state = {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}
    pid = c.post("/api/projects", json={"state": state}).json()["id"]
    return pid, review["questions"]


def make_link(c, pid, questions):
    r = c.post(f"/api/projects/{pid}/links", json={"questions": questions})
    assert r.status_code == 201
    return r.json()


def test_client_sees_only_the_questions_without_logging_in(client):
    pid, questions = setup_project(client)
    link = make_link(client, pid, questions)
    assert client.get(f"/api/projects/{pid}").json()["status"] == "questions_sent"

    client.cookies.clear()  # the client has no account
    form = client.get(f"/api/c/{link['token']}")
    assert form.status_code == 200
    body = form.json()
    assert body["freelancer"] == "Asha" and body["project_name"] == "Café website"
    assert [q["text"] for q in body["questions"]] == [q["text"] for q in questions]
    raw = form.text
    for secret in ("[phone]", "I'll send the logo", "summary", "why_it_matters", "asha@example.com"):
        assert secret not in raw  # no request text, no brief, no notes, no email


def test_answers_come_back_to_the_freelancer(client):
    pid, questions = setup_project(client)
    link = make_link(client, pid, questions)
    q1, q2, q3 = link["questions"][:3]
    client.cookies.clear()
    r = client.post(
        f"/api/c/{link['token']}/answers",
        json={
            "answers": [
                {"question_id": q1["id"], "choices": [q1["options"][0], "an option we never offered"]},
                {"question_id": q2["id"], "other": "  around   20 Jan  "},
                {"question_id": q3["id"], "not_sure": True},
                {"question_id": "not-in-this-link", "other": "sneaky"},
                {"question_id": q1["id"] + "x"},
            ]
        },
    )
    assert r.json() == {"ok": True, "answered": 3}

    client.post("/api/auth/login", json={"email": "asha@example.com", "password": "password123"})
    links = client.get(f"/api/projects/{pid}/links").json()
    answers = {a["question_id"]: a for a in links[0]["answers"]}
    assert answers[q1["id"]]["choices"] == [q1["options"][0]]  # only offered options are kept
    assert answers[q2["id"]]["other"] == "around 20 Jan"
    assert answers[q3["id"]]["not_sure"] is True
    assert client.get(f"/api/projects/{pid}").json()["status"] == "client_answered"


def test_empty_answers_are_refused(client):
    pid, questions = setup_project(client)
    link = make_link(client, pid, questions)
    r = client.post(f"/api/c/{link['token']}/answers", json={"answers": [{"question_id": questions[0]["id"]}]})
    assert r.status_code == 400 and "at least one" in r.json()["detail"]


def test_links_can_be_cancelled_replaced_and_expire(client):
    pid, questions = setup_project(client)
    first = make_link(client, pid, questions)
    second = make_link(client, pid, questions)  # a new link cancels the old one
    assert client.get(f"/api/c/{first['token']}").status_code == 410
    assert client.get(f"/api/c/{second['token']}").status_code == 200

    assert client.delete(f"/api/projects/{pid}/links/{second['id']}").status_code == 204
    r = client.get(f"/api/c/{second['token']}")
    assert r.status_code == 410 and "Ask for the latest one" in r.json()["detail"]

    third = make_link(client, pid, questions)
    with main.app.state.db.Session() as db:
        row = db.scalar(select(ClientLink).where(ClientLink.id == third["id"]))
        row.expires_at = now() - timedelta(minutes=1)
        db.commit()
    r = client.get(f"/api/c/{third['token']}")
    assert r.status_code == 410 and "expired" in r.json()["detail"]
    assert client.get("/api/c/made-up-token").status_code == 404


def test_only_the_owner_can_make_or_read_links(client):
    pid, questions = setup_project(client)
    make_link(client, pid, questions)
    client.cookies.clear()
    client.post("/api/auth/signup", json={"name": "Ravi", "email": "ravi@example.com", "password": "password123"})
    assert client.get(f"/api/projects/{pid}/links").status_code == 404
    assert client.post(f"/api/projects/{pid}/links", json={"questions": questions}).status_code == 404


def test_deleting_a_project_deletes_its_links(client):
    pid, questions = setup_project(client)
    link = make_link(client, pid, questions)
    client.delete(f"/api/projects/{pid}")
    assert client.get(f"/api/c/{link['token']}").status_code == 404


def test_saved_projects_keep_accepted_answers(client):
    """The answer evidence is part of the data contract, so saving a project keeps it."""
    pid, _ = setup_project(client)
    state = client.get(f"/api/projects/{pid}").json()["state"]
    budget = next(i for i in state["review"]["items"] if i["category"] == "budget")
    budget.update(
        label="confirmed",
        title="Under ₹10k",
        answer={"question_id": "q1", "text": "Under ₹10k", "answered_at": "2026-12-06T10:00:00Z"},
    )
    client.patch(f"/api/projects/{pid}", json={"state": state})
    saved = client.get(f"/api/projects/{pid}").json()["state"]["review"]["items"]
    assert next(i for i in saved if i["category"] == "budget")["answer"]["text"] == "Under ₹10k"

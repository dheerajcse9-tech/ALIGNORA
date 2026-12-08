"""Saved projects (FR-16): only the owner can see, change or delete one; guests still review freely."""

import copy

import pytest
from fastapi.testclient import TestClient

from app import main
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


def as_user(c, email):
    c.cookies.clear()
    c.post("/api/auth/signup", json={"name": email.split("@")[0], "email": email, "password": "password123"})


def review_state(c):
    review = c.post("/api/review", json={"text": CAFE}).json()
    return {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}


def test_guest_review_still_works_without_an_account(client):
    assert client.post("/api/review", json={"text": CAFE}).status_code == 200
    assert client.get("/api/projects").status_code == 401


def test_save_list_open_update_delete(client):
    as_user(client, "asha@example.com")
    state = review_state(client)
    created = client.post("/api/projects", json={"state": state, "readiness": 30})
    assert created.status_code == 201
    p = created.json()
    assert p["name"] == "Café website" and p["status"] == "draft" and p["readiness"] == 30

    listed = client.get("/api/projects").json()
    assert [x["id"] for x in listed] == [p["id"]] and "state" not in listed[0]  # the list stays small

    state["edits"]["projectName"] = "Brew & Bean site"
    r = client.patch(f"/api/projects/{p['id']}", json={"state": state, "readiness": 60, "status": "questions_sent"})
    assert r.json()["name"] == "Brew & Bean site" and r.json()["status"] == "questions_sent"
    assert client.get(f"/api/projects/{p['id']}").json()["state"]["edits"]["projectName"] == "Brew & Bean site"

    assert client.delete(f"/api/projects/{p['id']}").status_code == 204
    assert client.get(f"/api/projects/{p['id']}").status_code == 404
    assert client.get("/api/projects").json() == []


def test_nobody_else_can_see_or_change_your_project(client):
    as_user(client, "asha@example.com")
    pid = client.post("/api/projects", json={"state": review_state(client)}).json()["id"]
    as_user(client, "ravi@example.com")
    assert client.get("/api/projects").json() == []
    for r in (
        client.get(f"/api/projects/{pid}"),
        client.patch(f"/api/projects/{pid}", json={"status": "ready"}),
        client.delete(f"/api/projects/{pid}"),
    ):
        assert r.status_code == 404  # "not found", not "forbidden": doesn't reveal it exists
    client.cookies.clear()
    assert client.get(f"/api/projects/{pid}").status_code == 401


def test_stored_projects_never_keep_contacts(client):
    as_user(client, "asha@example.com")
    state = review_state(client)
    state["review"]["sentences"][0]["text"] = "Call me on 98765 43210 or asha@shop.in"  # a tampered browser
    pid = client.post("/api/projects", json={"state": state}).json()["id"]
    saved = client.get(f"/api/projects/{pid}").json()["state"]["review"]["sentences"][0]["text"]
    assert "98765" not in saved and "asha@shop.in" not in saved


def test_bad_or_huge_projects_are_refused(client):
    as_user(client, "asha@example.com")
    assert client.post("/api/projects", json={"state": {"review": {"nope": 1}}}).status_code == 400
    state = review_state(client)
    state["edits"]["summary"] = "x" * 1_100_000
    assert client.post("/api/projects", json={"state": state}).status_code == 413


def test_project_saved_before_m1b_m1c_m2_still_opens(client):
    """Data integrity: a project saved by an older version (no conflicts, part_of, priority, conflict_id,
    because.question_id) still saves and opens, and keeps what it had."""
    as_user(client, "old@example.com")
    state = review_state(client)
    review = state["review"]
    review.pop("conflicts", None)
    for item in review["items"]:
        for key in ("part_of", "decision", "because"):
            item.pop(key, None)
    for q in review["questions"]:
        q.pop("priority", None)
        q.pop("conflict_id", None)
    created = client.post("/api/projects", json={"state": state, "readiness": 30})
    assert created.status_code == 201
    opened = client.get(f"/api/projects/{created.json()['id']}").json()["state"]["review"]
    assert opened["conflicts"] == []  # filled in with a safe default
    assert [i["id"] for i in opened["items"]] == [i["id"] for i in review["items"]]
    assert [q["text"] for q in opened["questions"]] == [q["text"] for q in review["questions"]]

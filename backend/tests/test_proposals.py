"""Instant Proposal + Scope Lock (FR-41, NFR-12): rate card, sent versions, accept and lock, change requests."""

import copy
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import main
from app.models import ProposalVersion, now
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider


@pytest.fixture
def client():
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    from app import client_links

    client_links._HITS.clear()
    with TestClient(main.app, base_url="https://testserver") as c:
        yield c
    main.app.dependency_overrides.clear()


def line(id_, text, price, days, unit="feature", source="S1: “website”"):
    return {"id": id_, "unit": unit, "text": text, "source": source, "status": "agreed", "price": price, "days": days}


def snapshot(kind="proposal", based_on=None, marker="", lines=None):
    return {
        "kind": kind,
        "projectName": "Café website",
        "projectType": "website",
        "lines": lines
        if lines is not None
        else [line("base", "Setup", 8000, 3, "base"), line("i-1", f"Menu page {marker}", 2500, 1, "page")],
        "open": [{"text": "Style: “modern”", "source": "The client’s words are not clear yet"}],
        "excluded": [],
        "included": [],
        "scope": [{"category": "pages", "title": "Menu page", "quote": "menu", "status": "included"}],
        "total": 1,  # wrong on purpose: the server adds it up itself
        "days": 999,
        "basedOn": based_on,
    }


def signup(c, email="asha@example.com"):
    c.cookies.clear()
    c.post("/api/auth/signup", json={"name": "Asha Rao", "email": email, "password": "password123"})


def setup_project(c) -> str:
    signup(c)
    review = c.post("/api/review", json={"text": CAFE}).json()
    state = {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}
    return c.post("/api/projects", json={"state": state}).json()["id"]


def send(c, pid, snap):
    return c.post(f"/api/projects/{pid}/proposals", json={"snapshot": snap})


def accept(c, token, name="Meera Iyer"):
    c.cookies.clear()
    return c.post(f"/api/q/{token}/accept", json={"name": name})


def login(c):
    c.cookies.clear()
    c.post("/api/auth/login", json={"email": "asha@example.com", "password": "password123"})


def test_rate_card_is_saved_on_the_account(client):
    signup(client)
    assert client.get("/api/rate-card").json()["page"] == {"price": 0, "days": 0}
    rates = {"base": {"price": 8000, "days": 3}, "page": {"price": 2500, "days": 1}, "dayRate": 3000}
    assert client.put("/api/rate-card", json=rates).status_code == 200
    got = client.get("/api/rate-card").json()
    assert got["base"] == {"price": 8000, "days": 3} and got["dayRate"] == 3000
    assert client.put("/api/rate-card", json={"page": {"price": -1, "days": 1}}).status_code == 422
    client.cookies.clear()
    assert client.get("/api/rate-card").status_code == 401


def test_send_and_the_client_opens_it_without_login(client):
    pid = setup_project(client)
    r = send(client, pid, snapshot())
    assert r.status_code == 201
    v = r.json()
    assert v["number"] == 1 and v["status"] == "waiting"
    assert v["snapshot"]["total"] == 10500 and v["snapshot"]["days"] == 4  # added up by the server
    client.cookies.clear()
    page = client.get(f"/api/q/{v['token']}")
    assert page.status_code == 200
    body = page.json()
    assert body["freelancer"] == "Asha" and body["status"] == "waiting" and body["snapshot"]["total"] == 10500
    for secret in ("asha@example.com", "I'll send the logo", "[phone]", pid):
        assert secret not in page.text  # not the account, not the request, not the project id


def test_accept_locks_the_version(client):
    pid = setup_project(client)
    v = send(client, pid, snapshot()).json()
    assert accept(client, v["token"], "M").status_code == 422  # a name is needed
    r = accept(client, v["token"], "  Meera   Iyer ")
    assert r.status_code == 200
    assert r.json()["status"] == "accepted" and r.json()["accepted_name"] == "Meera Iyer"
    assert accept(client, v["token"], "Someone Else").status_code == 409  # can't be accepted again
    assert client.get(f"/api/q/{v['token']}").json()["accepted_name"] == "Meera Iyer"

    login(client)
    assert client.delete(f"/api/projects/{pid}/proposals/{v['id']}").status_code == 409  # locked: can't cancel
    again = send(client, pid, snapshot(marker="cheaper"))
    assert again.status_code == 409 and "change request" in again.json()["detail"]  # can't replace a locked scope
    # an accepted version stays readable for good, even after its link's date
    with main.app.state.db.Session() as db:
        db.get(ProposalVersion, v["id"]).expires_at = now() - timedelta(days=1)
        db.commit()
    assert client.get(f"/api/q/{v['token']}").json()["status"] == "accepted"


def test_a_new_version_replaces_the_waiting_one(client):
    pid = setup_project(client)
    v1 = send(client, pid, snapshot()).json()
    v2 = send(client, pid, snapshot(marker="v2")).json()
    assert v2["number"] == 2
    client.cookies.clear()
    assert client.get(f"/api/q/{v1['token']}").status_code == 410
    assert accept(client, v1["token"]).status_code == 410
    assert accept(client, v2["token"]).status_code == 200
    login(client)
    statuses = {v["number"]: v["status"] for v in client.get(f"/api/projects/{pid}/proposals").json()}
    assert statuses == {1: "cancelled", 2: "accepted"}


def test_cancel_and_expiry(client):
    pid = setup_project(client)
    v = send(client, pid, snapshot()).json()
    assert client.delete(f"/api/projects/{pid}/proposals/{v['id']}").status_code == 204
    assert client.get(f"/api/q/{v['token']}").status_code == 410
    w = send(client, pid, snapshot()).json()
    with main.app.state.db.Session() as db:
        db.get(ProposalVersion, w["id"]).expires_at = now() - timedelta(minutes=1)
        db.commit()
    assert accept(client, w["token"]).status_code == 410
    assert client.get("/api/q/not-a-token").status_code == 404
    assert client.get("/api/q/" + "x" * 300).status_code == 404


def test_change_request_flow(client):
    pid = setup_project(client)
    assert send(client, pid, snapshot("change", based_on=1)).status_code == 409  # nothing accepted yet
    v1 = send(client, pid, snapshot()).json()
    accept(client, v1["token"])
    login(client)
    assert send(client, pid, snapshot("change", based_on=7)).status_code == 409  # not the accepted version
    cr = send(client, pid, snapshot("change", based_on=1, lines=[line("c0", "Wishlist", 4000, 2)])).json()
    assert cr["number"] == 2 and cr["kind"] == "change" and cr["snapshot"]["total"] == 4000
    r = accept(client, cr["token"], "Meera Iyer")
    assert r.status_code == 200 and r.json()["kind"] == "change"
    login(client)
    versions = client.get(f"/api/projects/{pid}/proposals").json()
    assert [(v["number"], v["status"]) for v in versions] == [(2, "accepted"), (1, "accepted")]  # both readable

    # a change request based on v1 can't be accepted once v2 is the accepted scope
    stale = send(client, pid, snapshot("change", based_on=2, lines=[line("c0", "Blog", 2500, 1, "page")])).json()
    newer_base = send(client, pid, snapshot("change", based_on=2, lines=[line("c0", "Reviews", 4000, 2)])).json()
    assert accept(client, stale["token"]).status_code == 410  # replaced by the newer one
    assert accept(client, newer_base["token"]).status_code == 200


def test_only_the_owner(client):
    pid = setup_project(client)
    v = send(client, pid, snapshot()).json()
    signup(client, "ravi@example.com")
    assert client.get(f"/api/projects/{pid}/proposals").status_code == 404
    assert send(client, pid, snapshot()).status_code == 404
    assert client.delete(f"/api/projects/{pid}/proposals/{v['id']}").status_code == 404
    client.cookies.clear()
    assert client.get(f"/api/projects/{pid}/proposals").status_code == 401


def test_shape_checked_and_contacts_masked(client):
    pid = setup_project(client)
    bad = snapshot()
    bad["lines"][0]["price"] = -100
    assert send(client, pid, bad).status_code == 422
    bad = snapshot()
    bad["lines"][0]["unit"] = "bribe"
    assert send(client, pid, bad).status_code == 422
    v = send(client, pid, snapshot(marker="call 98765 43210 or ravi@shop.in")).json()
    text = str(v["snapshot"])
    assert "98765" not in text and "ravi@shop.in" not in text


def test_deleting_the_project_deletes_its_proposals(client):
    pid = setup_project(client)
    v = send(client, pid, snapshot()).json()
    accept(client, v["token"])
    login(client)
    assert client.delete(f"/api/projects/{pid}").status_code == 204
    assert client.get(f"/api/q/{v['token']}").status_code == 404
    with main.app.state.db.Session() as db:
        assert db.query(ProposalVersion).count() == 0

"""Dual Documents (FR-40, NFR-12): numbered versions, no-login share links to ONE document, privacy, cancel."""

import copy
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient

from app import main
from app.models import DocumentLink, DocumentVersion, now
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


def doc(kind: str, marker: str = "") -> dict:
    return {
        "kind": kind,
        "title": "Project Scope Document" if kind == "client" else "Software Requirements Specification",
        "projectName": "Café website",
        "meta": [["Date", "11 Dec 2026"], ["Version", "v99"]],
        "blocks": [
            {"type": "heading", "text": "1. Overview"},
            {"type": "paragraph", "text": f"A website for a café. {marker}"},
            {"type": "heading", "text": "Deliverables", "level": 3},
            {"type": "list", "lines": [{"text": "Café website", "status": "agreed", "source": "S1: “website”"}]},
            {"type": "table", "head": ["ID", "Requirement"], "rows": [["FR-001", "Menu page"]]},
            {"type": "note", "text": "Please reply with corrections."},
        ],
    }


def signup(c, email="asha@example.com"):
    c.cookies.clear()
    c.post("/api/auth/signup", json={"name": "Asha Rao", "email": email, "password": "password123"})


def setup_project(c) -> str:
    signup(c)
    review = c.post("/api/review", json={"text": CAFE}).json()
    state = {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}
    return c.post("/api/projects", json={"state": state}).json()["id"]


def save(c, pid, client_marker="", srs_marker=""):
    r = c.post(
        f"/api/projects/{pid}/documents", json={"client": doc("client", client_marker), "srs": doc("srs", srs_marker)}
    )
    assert r.status_code == 201, r.text
    return r.json()


def test_versions_are_numbered_and_never_edited(client):
    pid = setup_project(client)
    v1, v2 = save(client, pid, "first"), save(client, pid, "second")
    assert (v1["number"], v2["number"]) == (1, 2)
    # the version number is the server's, not what the browser wrote
    assert ["Version", "v2"] in v2["client"]["meta"] and ["Version", "v99"] not in v2["client"]["meta"]
    listed = client.get(f"/api/projects/{pid}/documents").json()
    assert [v["number"] for v in listed] == [2, 1]
    assert "client" not in listed[0]  # the list is light; one version is fetched on its own
    one = client.get(f"/api/projects/{pid}/documents/{v1['id']}").json()
    assert "first" in one["client"]["blocks"][1]["text"]  # v1 still reads as it was


def test_share_link_shows_one_document_without_login(client):
    pid = setup_project(client)
    v = save(client, pid, "CLIENT-ONLY", "SRS-ONLY")
    link = client.post(f"/api/projects/{pid}/documents/{v['id']}/links", json={"kind": "client"}).json()
    assert link["active"] and len(link["token"]) >= 32

    client.cookies.clear()  # the client has no account
    r = client.get(f"/api/d/{link['token']}")
    assert r.status_code == 200
    body = r.json()
    assert body["document"]["kind"] == "client" and body["version"] == 1
    for secret in ("SRS-ONLY", "I'll send the logo", "[phone]", "asha@example.com", "Asha", pid):
        assert secret not in r.text  # not the SRS, not the request, not the account, not the project id


def test_the_srs_link_shows_only_the_srs(client):
    pid = setup_project(client)
    v = save(client, pid, "CLIENT-ONLY", "SRS-ONLY")
    link = client.post(f"/api/projects/{pid}/documents/{v['id']}/links", json={"kind": "srs"}).json()
    client.cookies.clear()
    r = client.get(f"/api/d/{link['token']}")
    assert "SRS-ONLY" in r.text and "CLIENT-ONLY" not in r.text


def test_cancel_and_replace_and_expire(client):
    pid = setup_project(client)
    v1 = save(client, pid)
    first = client.post(f"/api/projects/{pid}/documents/{v1['id']}/links", json={"kind": "client"}).json()
    v2 = save(client, pid)
    second = client.post(f"/api/projects/{pid}/documents/{v2['id']}/links", json={"kind": "client"}).json()
    srs = client.post(f"/api/projects/{pid}/documents/{v2['id']}/links", json={"kind": "srs"}).json()
    assert client.get(f"/api/d/{first['token']}").status_code == 410  # replaced by the newer client link
    assert client.get(f"/api/d/{second['token']}").status_code == 200
    assert client.get(f"/api/d/{srs['token']}").status_code == 200  # an SRS link doesn't cancel the client's

    assert client.delete(f"/api/projects/{pid}/documents/{v2['id']}/links/{second['id']}").status_code == 204
    assert client.get(f"/api/d/{second['token']}").status_code == 410

    with main.app.state.db.Session() as db:
        row = db.get(DocumentLink, srs["id"])
        row.expires_at = now() - timedelta(minutes=1)
        db.commit()
    assert client.get(f"/api/d/{srs['token']}").status_code == 410
    assert client.get("/api/d/not-a-real-token").status_code == 404
    assert client.get("/api/d/" + "x" * 300).status_code == 404


def test_only_the_owner(client):
    pid = setup_project(client)
    v = save(client, pid)
    signup(client, "ravi@example.com")  # another user
    assert client.get(f"/api/projects/{pid}/documents").status_code == 404
    assert (
        client.post(f"/api/projects/{pid}/documents", json={"client": doc("client"), "srs": doc("srs")}).status_code
        == 404
    )
    assert client.post(f"/api/projects/{pid}/documents/{v['id']}/links", json={"kind": "client"}).status_code == 404
    client.cookies.clear()
    assert client.get(f"/api/projects/{pid}/documents").status_code == 401


def test_shape_is_checked_and_contacts_masked(client):
    pid = setup_project(client)
    swapped = client.post(f"/api/projects/{pid}/documents", json={"client": doc("srs"), "srs": doc("client")})
    assert swapped.status_code == 422
    bad = doc("client")
    bad["blocks"].append({"type": "table", "head": ["a"]})  # a table with no rows
    assert client.post(f"/api/projects/{pid}/documents", json={"client": bad, "srs": doc("srs")}).status_code == 422
    huge = doc("client")
    huge["blocks"] = [{"type": "paragraph", "text": "x" * 4900}] * 120
    assert client.post(f"/api/projects/{pid}/documents", json={"client": huge, "srs": doc("srs")}).status_code == 413
    v = save(client, pid, "Call 98765 43210 or mail ravi@shop.in", "")
    text = str(v["client"])
    assert "98765" not in text and "ravi@shop.in" not in text
    extra = doc("client")
    extra["blocks"][0]["script"] = "<script>"  # unknown fields are dropped, never stored
    v = client.post(f"/api/projects/{pid}/documents", json={"client": extra, "srs": doc("srs")}).json()
    assert "script" not in str(v["client"])


def test_deleting_the_project_deletes_its_documents_and_links(client):
    pid = setup_project(client)
    v = save(client, pid)
    link = client.post(f"/api/projects/{pid}/documents/{v['id']}/links", json={"kind": "client"}).json()
    assert client.delete(f"/api/projects/{pid}").status_code == 204
    assert client.get(f"/api/d/{link['token']}").status_code == 404
    with main.app.state.db.Session() as db:
        assert db.query(DocumentVersion).count() == 0 and db.query(DocumentLink).count() == 0

"""M2: reject, ask a follow-up, recalculate, and versioned question sets. Nothing the client sent is lost."""

import copy
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import select, text

from app import main
from app.db import Database
from app.models import ClientLink, ClientResponse, now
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


def login(c, email="asha@example.com"):
    c.cookies.clear()
    c.post("/api/auth/login", json={"email": email, "password": "password123"})


def setup(c):
    c.post("/api/auth/signup", json={"name": "Asha Rao", "email": "asha@example.com", "password": "password123"})
    review = c.post("/api/review", json={"text": CAFE}).json()
    state = {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}
    pid = c.post("/api/projects", json={"state": state}).json()["id"]
    link = c.post(f"/api/projects/{pid}/links", json={"questions": review["questions"][:3]}).json()
    return pid, link


def answer(c, link, answers, version=1):
    c.cookies.clear()
    return c.post(f"/api/c/{link['token']}/answers", json={"version": version, "answers": answers})


def links(c, pid):
    return c.get(f"/api/projects/{pid}/links").json()


def review(c, pid, link_id, response_id, action, reason=""):
    return c.post(
        f"/api/projects/{pid}/links/{link_id}/responses/{response_id}", json={"action": action, "reason": reason}
    )


def test_a_rejected_answer_is_kept_its_reason_stays_private_and_the_client_can_be_asked_again(client):
    pid, link = setup(client)
    q1 = link["questions"][0]
    answer(client, link, [{"question_id": q1["id"], "other": "soon-ish"}])
    login(client)
    row = links(client, pid)[0]["responses"][0]
    assert row["status"] == "received"

    r = review(client, pid, link["id"], row["id"], "reject", "Too vague to plan with")
    assert r.status_code == 200 and r.json()["status"] == "rejected" and r.json()["reason"] == "Too vague to plan with"
    kept = links(client, pid)[0]["responses"]
    assert [(x["other"], x["status"]) for x in kept] == [("soon-ish", "rejected")]  # not deleted

    ask = client.post(
        f"/api/projects/{pid}/links/{link['id']}/questions",
        json={"parent_id": q1["id"], "kind": "ask_again", "text": "Which exact date do you need it by?"},
    )
    assert ask.status_code == 200
    out = ask.json()
    assert out["version"] == 2 and len(out["history"]) == 2
    assert out["history"][0]["questions"] == link["questions"]  # the set first sent is preserved
    child = out["questions"][-1]
    assert child["parent_id"] == q1["id"] and child["kind"] == "ask_again" and child["id"] == f"{q1['id']}~1"

    client.cookies.clear()
    form = client.get(f"/api/c/{link['token']}")
    body = form.json()
    assert body["version"] == 2 and body["updated"] is True
    ids = [q["id"] for q in body["questions"]]
    assert q1["id"] not in ids and child["id"] in ids  # the old question is closed for the client
    shown = next(q for q in body["questions"] if q["id"] == child["id"])
    assert shown["follow_up_to"] == {"question": q1["text"], "your_answer": "soon-ish"}
    assert "Too vague" not in form.text  # the freelancer's reason is private


def test_a_clarification_links_to_the_original_and_both_answers_are_kept(client):
    pid, link = setup(client)
    q1 = link["questions"][0]
    answer(client, link, [{"question_id": q1["id"], "other": "Before the festival"}])
    login(client)
    first = links(client, pid)[0]["responses"][0]
    r = client.post(
        f"/api/projects/{pid}/links/{link['id']}/questions",
        json={"parent_id": q1["id"], "kind": "clarification", "text": "Which festival, and which date?"},
    )
    child = r.json()["questions"][-1]
    rows = r.json()["responses"]
    assert rows[0]["id"] == first["id"] and rows[0]["status"] == "clarification_requested"
    assert rows[0]["events"][-1]["note"] == "Which festival, and which date?"

    assert answer(client, link, [{"question_id": child["id"], "other": "Diwali, 1 Nov"}], version=2).json()["ok"]
    login(client)
    rows = links(client, pid)[0]["responses"]
    assert [(x["question_id"], x["other"], x["version"]) for x in rows] == [
        (q1["id"], "Before the festival", 1),
        (child["id"], "Diwali, 1 Nov", 2),
    ]


def test_stale_pages_cannot_answer_a_changed_question_set(client):
    pid, link = setup(client)
    q1, q2 = link["questions"][:2]
    answer(client, link, [{"question_id": q1["id"], "other": "x"}])
    login(client)
    client.post(
        f"/api/projects/{pid}/links/{link['id']}/questions",
        json={"parent_id": q1["id"], "kind": "ask_again", "text": "Please give an exact date."},
    )
    stale = answer(client, link, [{"question_id": q2["id"], "other": "y"}], version=1)
    assert stale.status_code == 409 and "reload" in stale.json()["detail"]
    old_page = client.post(
        f"/api/c/{link['token']}/answers", json={"answers": [{"question_id": q2["id"], "other": "y"}]}
    )
    assert old_page.status_code == 409  # a page from before versions existed is treated as version 1
    closed = answer(client, link, [{"question_id": q1["id"], "other": "z"}], version=2)
    assert closed.status_code == 400  # the replaced question can't be answered any more
    assert answer(client, link, [{"question_id": q2["id"], "other": "y"}], version=2).status_code == 200


def test_a_newer_answer_supersedes_the_older_one_and_accepted_answers_are_locked(client):
    pid, link = setup(client)
    q1, q2 = link["questions"][:2]
    answer(client, link, [{"question_id": q1["id"], "other": "first try"}])
    answer(client, link, [{"question_id": q1["id"], "other": "second try"}])
    login(client)
    rows = links(client, pid)[0]["responses"]
    assert [(x["other"], x["status"]) for x in rows] == [("first try", "superseded"), ("second try", "received")]

    assert review(client, pid, link["id"], rows[1]["id"], "accept").json()["status"] == "accepted"
    assert review(client, pid, link["id"], rows[0]["id"], "accept").status_code == 409  # superseded can't be accepted
    client.cookies.clear()
    form = client.get(f"/api/c/{link['token']}").json()
    assert next(q for q in form["questions"] if q["id"] == q1["id"])["done"] is True
    # A stale page sending q1 again changes nothing; q2 still goes through
    r = answer(client, link, [{"question_id": q1["id"], "other": "third"}, {"question_id": q2["id"], "other": "ok"}])
    assert r.json()["answered"] == 1
    login(client)
    statuses = {(x["question_id"], x["other"]): x["status"] for x in links(client, pid)[0]["responses"]}
    assert statuses[(q1["id"], "second try")] == "accepted" and (q1["id"], "third") not in statuses

    # Undo, then the history shows every step
    undone = review(client, pid, link["id"], rows[1]["id"], "reopen").json()
    assert undone["status"] == "received" and [e["status"] for e in undone["events"]] == [
        "received",
        "accepted",
        "received",
    ]
    assert review(client, pid, link["id"], rows[1]["id"], "reopen").status_code == 409  # nothing to undo


def test_only_the_owner_can_review_answers_or_change_questions(client):
    pid, link = setup(client)
    q1 = link["questions"][0]
    answer(client, link, [{"question_id": q1["id"], "other": "x"}])
    login(client)
    rid = links(client, pid)[0]["responses"][0]["id"]
    client.cookies.clear()
    client.post("/api/auth/signup", json={"name": "Ravi", "email": "ravi@example.com", "password": "password123"})
    assert review(client, pid, link["id"], rid, "accept").status_code == 404
    follow = {"parent_id": q1["id"], "kind": "ask_again", "text": "Again?"}
    assert client.post(f"/api/projects/{pid}/links/{link['id']}/questions", json=follow).status_code == 404
    assert client.post(f"/api/projects/{pid}/followups", json={"question_id": "q1", "text": "UPI"}).status_code == 404
    client.cookies.clear()
    assert review(client, pid, link["id"], rid, "accept").status_code == 401  # not logged in at all


def test_expired_links_refuse_answers_and_follow_ups(client):
    pid, link = setup(client)
    login(client)
    with main.app.state.db.Session() as db:
        row = db.scalar(select(ClientLink).where(ClientLink.id == link["id"]))
        row.expires_at = now() - timedelta(minutes=1)
        db.commit()
    follow = {"parent_id": link["questions"][0]["id"], "kind": "ask_again", "text": "Again?"}
    assert client.post(f"/api/projects/{pid}/links/{link['id']}/questions", json=follow).status_code == 410
    assert answer(client, link, [{"question_id": link["questions"][0]["id"], "other": "x"}]).status_code == 410


def test_recalculation_lists_only_new_follow_ups_from_an_answer(client):
    pid, _ = setup(client)
    login(client)
    r = client.post(
        f"/api/projects/{pid}/followups",
        json={"question_id": "q3", "text": "Customers pay online by UPI, mail me at a@b.com", "existing": ["refunds"]},
    )
    body = r.json()
    assert [i["decision"] for i in body["items"]] == ["payment-provider"]  # methods answered by "UPI"; refunds exists
    item = body["items"][0]
    assert item["label"] == "missing" and item["because"]["question_id"] == "q3"
    assert "a@b.com" not in r.text  # the answer is masked like the request
    assert (
        body["questions"][0]["item_id"] == "f-payment-provider"
        and body["questions"][0]["id"] == "q-q3-f-payment-provider"
    )


def test_deleting_a_project_deletes_every_answer(client):
    pid, link = setup(client)
    answer(client, link, [{"question_id": link["questions"][0]["id"], "other": "x"}])
    login(client)
    client.delete(f"/api/projects/{pid}")
    with main.app.state.db.Session() as db:
        assert db.scalars(select(ClientResponse)).all() == []


def test_a_link_from_before_m2_keeps_its_answers(client):
    pid, link = setup(client)
    q1 = link["questions"][0]
    with main.app.state.db.Session() as db:  # make it look like an old link: answers only in the JSON column
        row = db.scalar(select(ClientLink).where(ClientLink.id == link["id"]))
        row.answers = [{"question_id": q1["id"], "choices": [], "other": "old answer", "not_sure": False}]
        row.answered_at = now()
        row.history = None
        db.commit()
    login(client)
    out = links(client, pid)[0]
    assert [(r["other"], r["status"]) for r in out["responses"]] == [("old answer", "received")]
    assert out["history"][0]["version"] == 1
    assert len(links(client, pid)[0]["responses"]) == 1  # copied once, not on every read


def test_old_database_gets_the_new_link_columns(tmp_path):
    db = Database(f"sqlite:///{tmp_path / 'old.db'}")
    with db.engine.begin() as conn:
        conn.execute(text("CREATE TABLE users (id VARCHAR(32) PRIMARY KEY, email VARCHAR(254), name VARCHAR(80), "
                          "password_hash VARCHAR(100), created_at DATETIME)"))  # fmt: skip
        conn.execute(text("CREATE TABLE client_links (id VARCHAR(32) PRIMARY KEY, project_id VARCHAR(32), "
                          "token VARCHAR(64), questions JSON, answers JSON, answered_at DATETIME, "
                          "created_at DATETIME, expires_at DATETIME, revoked BOOLEAN)"))  # fmt: skip
        conn.execute(text("INSERT INTO client_links VALUES ('l1', 'p1', 't', '[]', NULL, NULL, '2026-12-01', "
                          "'2026-12-20', 0)"))  # fmt: skip
    db.create_tables()
    db.create_tables()  # running twice is safe
    with db.engine.connect() as conn:
        assert conn.execute(text("SELECT id, version, history FROM client_links")).one() == ("l1", 1, None)

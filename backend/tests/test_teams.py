"""Teams (FR-22): invite link + matching account, shared projects, roles, stale saves refused, outsiders get 404."""

import copy
from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import auth, main
from app.db import Database
from app.models import TeamInvite, now
from tests.conftest import CAFE_EXTRACT, FakeProvider
from tests.test_projects import review_state


@pytest.fixture
def client():
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app, base_url="https://testserver") as c:
        yield c
    main.app.dependency_overrides.clear()


OWNER, MEMBER, OUTSIDER = "ravi@example.com", "sana@example.com", "omar@example.com"


def as_user(c, email):
    """Sign up the first time, log in after that (the login limit is per minute; these switches aren't a real user)."""
    auth._ATTEMPTS.clear()
    c.cookies.clear()
    body = {"name": email.split("@")[0], "email": email, "password": "password123"}
    if c.post("/api/auth/signup", json=body).status_code == 409:
        assert c.post("/api/auth/login", json={"email": email, "password": "password123"}).status_code == 200


def make_team(c, name="Pixel Studio"):
    as_user(c, OWNER)
    team = c.post("/api/teams", json={"name": name}).json()
    project = c.post("/api/projects", json={"state": review_state(c), "readiness": 30}).json()
    return team, project


def invite_and_join(c, team, email=MEMBER):
    as_user(c, OWNER)
    inv = c.post(f"/api/teams/{team['id']}/invites", json={"email": email}).json()
    as_user(c, email)
    assert c.post(f"/api/invites/{inv['token']}/accept").status_code == 200
    return inv


def test_join_needs_the_link_and_an_account_with_that_email(client):
    team, _ = make_team(client)
    assert team["role"] == "owner" and [m["email"] for m in team["members"]] == [OWNER]
    inv = client.post(f"/api/teams/{team['id']}/invites", json={"email": "  Sana@Example.com "}).json()
    assert inv["email"] == MEMBER and len(inv["token"]) >= 30

    client.cookies.clear()
    preview = client.get(f"/api/invites/{inv['token']}").json()  # the join page, before sign-in
    assert preview == {"team": "Pixel Studio", "invited_by": "ravi", "email_hint": "s•••@example.com", "status": "open"}
    assert client.post(f"/api/invites/{inv['token']}/accept").status_code == 401

    as_user(client, OUTSIDER)  # has the link, wrong account
    r = client.post(f"/api/invites/{inv['token']}/accept")
    assert r.status_code == 403 and "s•••@example.com" in r.json()["detail"]
    assert client.get("/api/teams").json() == []

    as_user(client, MEMBER)
    joined = client.post(f"/api/invites/{inv['token']}/accept").json()
    assert joined["role"] == "member" and joined["invites"] == []  # only the owner sees open invites
    assert {m["email"]: m["role"] for m in joined["members"]} == {OWNER: "owner", MEMBER: "member"}
    assert client.post(f"/api/invites/{inv['token']}/accept").status_code == 410  # used once
    assert client.get("/api/invites/not-a-real-token-at-all").status_code == 404


def test_team_projects_are_shared_and_personal_ones_stay_private(client):
    team, project = make_team(client)
    personal = client.post("/api/projects", json={"state": review_state(client)}).json()
    assert client.put(f"/api/projects/{project['id']}/team", json={"team_id": team["id"]}).status_code == 200
    invite_and_join(client, team)

    listed = {p["id"]: p for p in client.get("/api/projects").json()}
    assert set(listed) == {project["id"]}  # the member sees the team project, never the owner's personal one
    assert listed[project["id"]]["team_name"] == "Pixel Studio" and listed[project["id"]]["owner_name"] == "ravi"
    assert client.get(f"/api/projects/{personal['id']}").status_code == 404

    # The member edits it, and everything inside it (client links, documents, proposals) is shared too
    opened = client.get(f"/api/projects/{project['id']}").json()
    state = opened["state"]
    state["edits"]["projectName"] = "Café site v2"
    saved = client.patch(f"/api/projects/{project['id']}", json={"state": state, "version": opened["version"]})
    assert saved.status_code == 200 and saved.json()["updated_by_name"] == "sana"
    assert saved.json()["version"] == opened["version"] + 1
    assert client.get(f"/api/projects/{project['id']}/links").status_code == 200
    assert client.get(f"/api/projects/{project['id']}/documents").status_code == 200
    assert client.get(f"/api/projects/{project['id']}/proposals").status_code == 200

    as_user(client, OUTSIDER)  # anyone outside the team: 404 everywhere, the team included
    for url in (f"/api/projects/{project['id']}", f"/api/projects/{project['id']}/links"):
        assert client.get(url).status_code == 404
    assert client.patch(f"/api/teams/{team['id']}", json={"name": "Mine"}).status_code == 404
    assert client.post(f"/api/teams/{team['id']}/invites", json={"email": OUTSIDER}).status_code == 404


def test_a_stale_save_is_refused_with_who_changed_it(client):
    team, project = make_team(client)
    client.put(f"/api/projects/{project['id']}/team", json={"team_id": team["id"]})
    owner_view = client.get(f"/api/projects/{project['id']}").json()
    invite_and_join(client, team)
    member_view = client.get(f"/api/projects/{project['id']}").json()
    r = client.patch(
        f"/api/projects/{project['id']}", json={"state": member_view["state"], "version": member_view["version"]}
    )
    assert r.status_code == 200

    as_user(client, OWNER)  # the owner's page still shows the older version
    r = client.patch(
        f"/api/projects/{project['id']}", json={"state": owner_view["state"], "version": owner_view["version"]}
    )
    assert r.status_code == 409 and r.json()["detail"].startswith("sana changed this project")
    # their own second tab gets a clear message too
    fresh = client.get(f"/api/projects/{project['id']}").json()
    client.patch(f"/api/projects/{project['id']}", json={"state": fresh["state"], "version": fresh["version"]})
    r = client.patch(f"/api/projects/{project['id']}", json={"state": fresh["state"], "version": fresh["version"]})
    assert r.status_code == 409 and "You changed this project in another tab" in r.json()["detail"]
    # a status change carries no state, so it never clashes; old pages without a version still save
    assert client.patch(f"/api/projects/{project['id']}", json={"status": "ready"}).status_code == 200
    assert client.patch(f"/api/projects/{project['id']}", json={"state": fresh["state"]}).status_code == 200


def test_roles_move_delete_remove_and_leave(client):
    team, project = make_team(client)
    client.put(f"/api/projects/{project['id']}/team", json={"team_id": team["id"]})
    invite_and_join(client, team)
    own = client.post("/api/projects", json={"state": review_state(client)}).json()  # the member's own project
    assert client.put(f"/api/projects/{own['id']}/team", json={"team_id": "someone-elses-team"}).status_code == 404
    assert client.put(f"/api/projects/{own['id']}/team", json={"team_id": team["id"]}).status_code == 200

    # members edit, but don't move or delete someone else's project, invite or remove people
    assert client.put(f"/api/projects/{project['id']}/team", json={"team_id": None}).status_code == 403
    assert client.delete(f"/api/projects/{project['id']}").status_code == 403
    assert client.post(f"/api/teams/{team['id']}/invites", json={"email": OUTSIDER}).status_code == 403
    owner_id = next(m["id"] for m in team["members"])
    assert client.delete(f"/api/teams/{team['id']}/members/{owner_id}").status_code == 403

    as_user(client, OWNER)
    assert client.delete(f"/api/teams/{team['id']}/members/{owner_id}").status_code == 409  # the owner can't leave
    member_id = next(m["id"] for m in client.get("/api/teams").json()[0]["members"] if m["email"] == MEMBER)
    assert client.delete(f"/api/teams/{team['id']}/members/{member_id}").status_code == 204
    as_user(client, MEMBER)  # removed: the team's projects are gone for them, their own stays theirs
    assert client.get(f"/api/projects/{project['id']}").status_code == 404
    assert [p["id"] for p in client.get("/api/projects").json()] == [own["id"]]
    assert client.get("/api/teams").json() == []

    invite_and_join(client, team)  # back in; this time they leave themselves
    me = next(m["id"] for m in client.get("/api/teams").json()[0]["members"] if m["email"] == MEMBER)
    assert client.delete(f"/api/teams/{team['id']}/members/{me}").status_code == 204
    assert client.get("/api/teams").json() == []

    as_user(client, OWNER)  # the team's owner can delete a member's project in the team
    assert client.delete(f"/api/projects/{own['id']}").status_code == 204


def test_deleting_a_team_keeps_its_projects_as_personal(client):
    team, project = make_team(client)
    client.put(f"/api/projects/{project['id']}/team", json={"team_id": team["id"]})
    invite_and_join(client, team)
    as_user(client, OWNER)
    assert client.delete(f"/api/teams/{team['id']}").status_code == 204
    kept = client.get(f"/api/projects/{project['id']}").json()
    assert kept["team_id"] is None and kept["name"] == "Café website"
    as_user(client, MEMBER)
    assert client.get(f"/api/projects/{project['id']}").status_code == 404


def test_invites_cancel_expire_and_check_the_address(client):
    team, _ = make_team(client)
    url = f"/api/teams/{team['id']}/invites"
    assert client.post(url, json={"email": "not an email"}).status_code == 400
    assert client.post(url, json={"email": OWNER}).status_code == 409  # already in the team
    first = client.post(url, json={"email": MEMBER}).json()
    second = client.post(url, json={"email": MEMBER}).json()  # a new link for the same address cancels the first
    assert client.get(f"/api/invites/{first['token']}").json()["status"] == "cancelled"
    assert [i["id"] for i in client.get("/api/teams").json()[0]["invites"]] == [second["id"]]
    assert client.delete(f"{url}/{second['id']}").status_code == 204
    as_user(client, MEMBER)
    r = client.post(f"/api/invites/{second['token']}/accept")
    assert r.status_code == 410 and "cancelled" in r.json()["detail"]

    as_user(client, OWNER)
    third = client.post(url, json={"email": MEMBER}).json()
    with main.app.state.db.Session() as s:  # a week later
        s.get(TeamInvite, third["id"]).expires_at = now() - timedelta(minutes=1)
        s.commit()
    as_user(client, MEMBER)
    assert client.post(f"/api/invites/{third['token']}/accept").status_code == 410


def test_no_login_no_teams(client):
    client.cookies.clear()
    assert client.get("/api/teams").status_code == 401
    assert client.post("/api/teams", json={"name": "X"}).status_code == 401


def test_old_database_gets_the_team_columns(tmp_path):
    db = Database(f"sqlite:///{tmp_path / 'old.db'}")
    db.create_tables()
    with db.engine.begin() as conn:
        conn.execute(text("DROP TABLE projects"))
        conn.execute(text("CREATE TABLE projects (id VARCHAR(32) PRIMARY KEY, owner_id VARCHAR(32), name VARCHAR(120), "
                          "project_type VARCHAR(20), status VARCHAR(20), readiness INTEGER, state JSON, "
                          "created_at DATETIME, updated_at DATETIME)"))  # fmt: skip
        conn.execute(text("INSERT INTO projects VALUES ('p1', 'u1', 'Old', 'website', 'draft', 10, '{}', "
                          "'2026-12-01', '2026-12-01')"))  # fmt: skip
    db.create_tables()
    db.create_tables()  # running twice is safe
    with db.engine.connect() as conn:
        row = conn.execute(text("SELECT id, team_id, updated_by, version FROM projects")).one()
    assert tuple(row) == ("p1", None, None, 1)

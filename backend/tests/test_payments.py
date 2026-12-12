"""Payments in Razorpay test mode (FR-43, NFR-11) with a fake Razorpay: no network, no real money.
The signature check is the real code; only Razorpay's Orders API is faked."""

import base64
import copy
import json
from datetime import timedelta

import httpx
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import auth, main
from app.config import Settings
from app.db import Database
from app.models import Payment, User, now
from app.payments import NoGateway, RazorpayGateway, expected_signature, make_gateway
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider
from tests.test_documents import doc
from tests.test_proposals import snapshot

SECRET = "test_secret_abc"
KEY = "rzp_test_ABC123"
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 40


class FakeRazorpay:
    def __init__(self):
        self.orders: list[dict] = []
        self.auth: list[str] = []
        self.fail = False

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.auth.append(request.headers.get("authorization", ""))
        if self.fail:
            return httpx.Response(500, json={"error": "down"})
        body = json.loads(request.content)
        order = {"id": f"order_{len(self.orders) + 1:04d}", "amount": body["amount"], "currency": body["currency"]}
        self.orders.append(body)
        return httpx.Response(200, json=order)


def settings(**kw) -> Settings:
    base = {"razorpay_key_id": KEY, "razorpay_key_secret": SECRET, "razorpay_url": "https://fake.razorpay/v1"}
    return Settings(**(base | kw))


@pytest.fixture
def rzp():
    return FakeRazorpay()


def start(gateway):
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main.app.state.payments = gateway
    auth._ATTEMPTS.clear()
    return TestClient(main.app, base_url="https://testserver")


@pytest.fixture
def client(rzp):
    gw = RazorpayGateway(settings(), transport=httpx.MockTransport(rzp.handler))
    with start(gw) as c:
        yield c
    main.app.dependency_overrides.clear()
    main.app.state.payments = NoGateway("not set up")


def signup(c, email="asha@example.com"):
    c.cookies.clear()
    auth._ATTEMPTS.clear()
    r = c.post("/api/auth/signup", json={"name": "Asha Rao", "email": email, "password": "password123"})
    assert r.status_code == 201, r.text


def pay(c, order_id: str, payment_id: str = "pay_001", secret: str = SECRET):
    sig = expected_signature(order_id, payment_id, secret)
    return c.post(
        "/api/billing/verify",
        json={"razorpay_order_id": order_id, "razorpay_payment_id": payment_id, "razorpay_signature": sig},
    )


def logo(raw: bytes = PNG, kind: str = "image/png") -> str:
    return f"data:{kind};base64,{base64.b64encode(raw).decode()}"


def test_plans_page_for_guests_and_free_users(client):
    client.cookies.clear()
    r = client.get("/api/billing").json()
    assert r["available"] and r["test_mode"] is True and r["price"] == 49900 and r["days"] == 30
    assert r["key_id"] == KEY and r["plan"] is None  # the public key id only; never the secret
    assert SECRET not in json.dumps(r)
    signup(client)
    assert client.get("/api/billing").json()["plan"] == "free"
    client.cookies.clear()
    assert client.post("/api/billing/order").status_code == 401


def test_order_is_made_server_side_and_a_good_signature_turns_pro_on(client, rzp):
    signup(client)
    o = client.post("/api/billing/order").json()
    assert o["amount"] == 49900 and o["currency"] == "INR" and o["key_id"] == KEY
    assert rzp.orders[0]["amount"] == 49900  # the price is set by the server, never the page
    assert rzp.auth[0] == "Basic " + base64.b64encode(f"{KEY}:{SECRET}".encode()).decode()
    r = pay(client, o["order_id"])
    assert r.status_code == 200 and r.json()["plan"] == "pro"
    until = r.json()["pro_until"]
    # the same success sent twice adds nothing
    again = pay(client, o["order_id"])
    assert again.status_code == 200 and again.json()["pro_until"] == until
    # a second purchase adds 30 days to the end of the current one
    o2 = client.post("/api/billing/order").json()
    later = pay(client, o2["order_id"], "pay_002").json()["pro_until"]
    assert later > until


def test_a_wrong_or_forged_signature_changes_nothing(client):
    signup(client)
    o = client.post("/api/billing/order").json()
    forged = {"razorpay_order_id": o["order_id"], "razorpay_payment_id": "pay_x", "razorpay_signature": "0" * 64}
    assert client.post("/api/billing/verify", json=forged).status_code == 400
    assert pay(client, o["order_id"], secret="someone_elses_secret").status_code == 400
    # a signature for another payment id can't be reused
    sig = expected_signature(o["order_id"], "pay_a", SECRET)
    body = {"razorpay_order_id": o["order_id"], "razorpay_payment_id": "pay_b", "razorpay_signature": sig}
    assert client.post("/api/billing/verify", json=body).status_code == 400
    assert client.get("/api/billing").json()["plan"] == "free"
    # an order we never made, even with a valid signature for it
    assert pay(client, "order_made_up").status_code == 404
    assert client.get("/api/billing").json()["plan"] == "free"


def test_someone_elses_order_cannot_be_used(client):
    signup(client, "asha@example.com")
    o = client.post("/api/billing/order").json()
    signup(client, "ravi@example.com")
    assert pay(client, o["order_id"]).status_code == 404
    assert client.get("/api/billing").json()["plan"] == "free"


def test_razorpay_down_or_too_many_attempts(client, rzp):
    signup(client)
    rzp.fail = True
    assert client.post("/api/billing/order").status_code == 502
    rzp.fail = False
    for _ in range(5):
        assert client.post("/api/billing/order").status_code == 200
    assert client.post("/api/billing/order").status_code == 429


def test_live_or_missing_keys_switch_payments_off():
    assert isinstance(make_gateway(settings(razorpay_key_id="rzp_live_REAL")), NoGateway)
    assert "test keys" in make_gateway(settings(razorpay_key_id="rzp_live_REAL")).reason
    assert isinstance(make_gateway(settings(razorpay_key_secret="")), NoGateway)
    assert isinstance(make_gateway(settings()), RazorpayGateway)
    with start(make_gateway(settings(razorpay_key_id="rzp_live_REAL"))) as c:
        r = c.get("/api/billing").json()
        assert r["available"] is False and r["key_id"] == ""
        signup(c)
        assert c.post("/api/billing/order").status_code == 503
        # every feature still works on Free: a guest review
        assert c.post("/api/review", json={"text": CAFE}).status_code == 200
    main.app.dependency_overrides.clear()


def _make_pro(c, rzp):
    o = c.post("/api/billing/order").json()
    assert pay(c, o["order_id"]).status_code == 200


def test_branding_is_pro_only_and_checked(client, rzp):
    signup(client)
    assert client.post("/api/billing/branding", json={"name": "Asha Studio"}).status_code == 403
    _make_pro(client, rzp)
    r = client.post("/api/billing/branding", json={"name": "  Asha   Studio ", "logo": logo()})
    assert r.status_code == 200 and r.json()["branding"]["name"] == "Asha Studio"
    assert r.json()["branding"]["logo"].startswith("data:image/png;base64,")
    bad = [
        logo(b"<svg onload=alert(1)>", "image/svg+xml"),  # SVG can carry script
        logo(b"GIF89a....", "image/png"),  # says PNG, isn't
        logo(PNG + b"\x00" * 150_001),  # too big
        "data:image/png;base64,@@@",
        "https://example.com/logo.png",
    ]
    for b in bad:
        assert client.post("/api/billing/branding", json={"logo": b}).status_code == 422, b[:30]


def _project_with_links(c):
    review = c.post("/api/review", json={"text": CAFE}).json()
    state = {"review": review, "edits": {"projectName": None, "summary": None, "sections": {}}}
    pid = c.post("/api/projects", json={"state": state}).json()["id"]
    v = c.post(f"/api/projects/{pid}/documents", json={"client": doc("client"), "srs": doc("srs")}).json()
    d = c.post(f"/api/projects/{pid}/documents/{v['id']}/links", json={"kind": "client"}).json()
    q = c.post(f"/api/projects/{pid}/proposals", json={"snapshot": snapshot()}).json()
    return d["token"], q["token"]


def test_free_shared_pages_show_no_branding(client):
    signup(client)
    d, q = _project_with_links(client)
    client.cookies.clear()
    assert client.get(f"/api/d/{d}").json()["branding"] is None
    assert client.get(f"/api/q/{q}").json()["branding"] is None


def test_branding_on_shared_pages(client, rzp):
    signup(client)
    _make_pro(client, rzp)
    client.post("/api/billing/branding", json={"name": "Asha Studio", "logo": logo()})
    d, q = _project_with_links(client)
    client.cookies.clear()
    doc = client.get(f"/api/d/{d}").json()
    assert doc["branding"]["name"] == "Asha Studio" and doc["branding"]["logo"].startswith("data:image/png")
    assert client.get(f"/api/q/{q}").json()["branding"]["name"] == "Asha Studio"
    # Pro runs out → the shared pages show no branding again
    db = main.app.state.db
    with db.Session() as s:
        u = s.query(User).filter_by(email="asha@example.com").one()
        u.pro_until = now() - timedelta(minutes=1)
        s.commit()
    assert client.get(f"/api/d/{d}").json()["branding"] is None
    assert client.get(f"/api/q/{q}").json()["branding"] is None


def test_old_database_gets_the_new_columns(tmp_path):
    db = Database(f"sqlite:///{tmp_path}/old.db")
    with db.engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE users (id VARCHAR(32) PRIMARY KEY, email VARCHAR(254), name VARCHAR(80), "
                "password_hash VARCHAR(100), created_at TIMESTAMP)"
            )
        )
        conn.execute(text("INSERT INTO users VALUES ('u1', 'a@b.co', 'A', 'x', '2026-12-01')"))
    db.create_tables()
    db.create_tables()  # safe twice
    with db.Session() as s:
        u = s.get(User, "u1")
        assert u.pro_until is None and u.branding is None
        assert s.query(Payment).count() == 0

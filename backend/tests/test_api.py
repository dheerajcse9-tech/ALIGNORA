import copy

import pytest
from fastapi.testclient import TestClient

from app import main
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider


@pytest.fixture
def client_and_fake():
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app) as client:
        yield client, fake
    main.app.dependency_overrides.clear()


def test_health(client_and_fake):
    client, _ = client_and_fake
    assert client.get("/api/health").json()["status"] == "ok"


def test_empty_and_too_long_input_get_clear_messages(client_and_fake):
    client, _ = client_and_fake
    r = client.post("/api/review", json={"text": "   "})
    assert r.status_code == 400 and "Paste a client request" in r.json()["detail"]
    r = client.post("/api/review", json={"text": "a" * 15001})
    assert r.status_code == 400 and "limit is 15,000" in r.json()["detail"]
    r = client.post("/api/review", json={"text": "🙏🙏"})
    assert r.status_code == 400


def test_review_works_without_login_and_is_cached(client_and_fake):
    client, fake = client_and_fake
    first = client.post("/api/review", json={"text": CAFE})
    assert first.status_code == 200 and first.json()["mode"] == "full"
    calls = len(fake.calls)
    second = client.post("/api/review", json={"text": CAFE})
    assert second.json() == first.json() and len(fake.calls) == calls  # served from cache


def test_rate_limit(client_and_fake):
    client, _ = client_and_fake
    codes = [client.post("/api/review", json={"text": f"Need app number {n}"}).status_code for n in range(14)]
    assert codes.count(429) == 2 and codes[:12] == [200] * 12

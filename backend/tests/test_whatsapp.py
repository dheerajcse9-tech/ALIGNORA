"""FR-18: an imported WhatsApp chat is one more part of the request, labelled "WhatsApp chat".

The chat file itself is read in the browser (frontend/src/lib/whatsapp.ts, unit-tested there); the server only
gets the client's messages as text, like a typed message, and masks and checks them the same way."""

import copy

import pytest
from fastapi.testclient import TestClient

from app import main
from app.preprocess import preprocess_parts
from tests.conftest import CAFE_EXTRACT, FakeProvider


@pytest.fixture
def setup():
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app) as client:
        yield client, fake
    main.app.dependency_overrides.clear()


def test_chat_part_keeps_its_label_and_one_message_per_sentence():
    s = preprocess_parts(
        [(None, "Please see the chat."), ("WhatsApp chat", "Hi, need a website for my bakery\nCall me on 9876543210")]
    )
    assert [x.origin for x in s] == [None, "WhatsApp chat", "WhatsApp chat"]
    assert s[1].text == "Hi, need a website for my bakery"
    assert "9876543210" not in s[2].text  # masked like any other part


def test_review_accepts_a_chat_part_and_quotes_stay_real(setup):
    client, _ = setup
    parts = [{"label": "WhatsApp chat", "text": "Hi, I need a website for my café\nMenu page and contact page"}]
    r = client.post("/api/review", json={"text": "", "parts": parts})
    assert r.status_code == 200, r.text
    body = r.json()
    assert {x["origin"] for x in body["sentences"]} == {"WhatsApp chat"}
    texts = " ".join(x["text"] for x in body["sentences"]).lower()
    for item in body["items"]:
        if item["quote"]:
            assert item["quote"].lower() in texts


def test_other_labels_still_refused(setup):
    client, _ = setup
    bad = [{"label": "WhatsApp", "text": "hi"}]
    assert client.post("/api/review", json={"text": "", "parts": bad}).status_code == 422

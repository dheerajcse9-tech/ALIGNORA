"""FR-37 Smart Intake: sentences remember their image, and "Understand with AI" is checked and private."""

import base64
import copy
import logging

import pytest
from fastapi.testclient import TestClient

from app import main
from app.llm.provider import LLMError
from app.preprocess import preprocess, preprocess_parts
from tests.conftest import CAFE_EXTRACT, FakeProvider

# The server judges a file by its first bytes ("magic numbers"), so these short stand-ins are enough.
PNG = b"\x89PNG\r\n\x1a\n" + b"\0" * 64
JPEG = b"\xff\xd8\xff\xe0" + b"\0" * 64
WEBP = b"RIFF\x40\0\0\0WEBPVP8 " + b"\0" * 64


def png() -> str:
    return base64.b64encode(PNG).decode()


@pytest.fixture
def setup():
    fake = FakeProvider(
        extractor=copy.deepcopy(CAFE_EXTRACT),
        verifier={"checks": []},
        clarifier={"questions": []},
        reader="Hi! Need a website for my café.\nCall me on 98765 43210",
    )
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app) as client:
        yield client, fake
    main.app.dependency_overrides.clear()


def test_parts_number_on_and_remember_their_image():
    s = preprocess_parts(
        [(None, "Need a website. Fast pls"), ("Image 1", "Budget is 20k"), ("Image 2", "Blue. Mail a@b.co")]
    )
    assert [x.id for x in s] == ["S1", "S2", "S3", "S4", "S5"]
    assert [x.origin for x in s] == [None, None, "Image 1", "Image 2", "Image 2"]
    assert s[4].text == "Mail [email]"  # masked, as before
    # no parts: exactly the old behaviour, no origin
    assert all(x.origin is None for x in preprocess("Need a website. Fast pls"))


def test_a_sentence_never_runs_across_two_images():
    s = preprocess_parts([("Image 1", "I need a shop with"), ("Image 2", "a blog")])
    assert [(x.text, x.origin) for x in s] == [("I need a shop with", "Image 1"), ("a blog", "Image 2")]


def test_review_with_parts_labels_sentences_and_text_is_rebuilt(setup):
    client, fake = setup
    parts = [
        {"label": "Image 1", "text": "Hi! Need a modern website for my café quickly pls, opening soon."},
        {"label": None, "text": "I'll send the logo. Call me on 98765 43210"},
    ]
    r = client.post("/api/review", json={"text": "ignored", "parts": parts})
    assert r.status_code == 200, r.text
    sentences = r.json()["sentences"]
    assert [(s["id"], s["origin"]) for s in sentences] == [
        ("S1", "Image 1"),
        ("S2", "Image 1"),
        ("S3", None),
        ("S4", None),
    ]
    assert "[phone]" in sentences[3]["text"] and "98765" not in fake.calls[0]["input"]
    # quotes are still checked by code against that text
    items = r.json()["items"]
    assert all(
        i["quote"] is None or i["quote"].lower() in " ".join(s["text"] for s in sentences).lower() for i in items
    )
    assert not any(i["title"] == "5 pages" for i in items)


def test_same_words_from_an_image_are_a_different_cached_review(setup):
    client, fake = setup
    text = "Hi! Need a modern website for my café quickly pls, opening soon."
    a = client.post("/api/review", json={"text": text}).json()
    calls = len(fake.calls)
    b = client.post("/api/review", json={"text": text, "parts": [{"label": "Image 1", "text": text}]}).json()
    assert len(fake.calls) > calls  # not served the typed review's copy
    assert a["sentences"][0].get("origin") is None and b["sentences"][0]["origin"] == "Image 1"


def test_bad_labels_and_too_many_parts_are_refused(setup):
    client, _ = setup
    assert (
        client.post("/api/review", json={"text": "", "parts": [{"label": "Image 9", "text": "hi"}]}).status_code == 422
    )
    assert client.post("/api/review", json={"text": "", "parts": [{"label": "<b>", "text": "hi"}]}).status_code == 422
    many = [{"label": None, "text": "need app"}] * 8  # typed + chat + 5 images = 7 at most
    assert client.post("/api/review", json={"text": "", "parts": many}).status_code == 422
    # the limit counts everything together
    big = [{"label": "Image 1", "text": "a " * 4000}, {"label": "Image 2", "text": "b " * 4000}]
    r = client.post("/api/review", json={"text": "", "parts": big})
    assert r.status_code == 400 and "limit is 15,000" in r.json()["detail"]


def test_read_again_with_ai_returns_text_without_login(setup, caplog):
    client, fake = setup
    caplog.set_level(logging.INFO)
    r = client.post("/api/intake/read", json={"image": png(), "name": "chat.png"})
    assert r.status_code == 200, r.text
    assert r.json()["text"].startswith("Hi! Need a website") and r.json()["model"] == main.settings.model_a
    assert fake.calls[-1]["mime"] == "image/png"
    # neither the image nor its text is written to the log (NFR-4)
    assert "café" not in caplog.text and "98765" not in caplog.text and png()[:40] not in caplog.text


def test_read_refuses_wrong_type_too_big_and_broken(setup):
    client, fake = setup
    gif = base64.b64encode(b"GIF89a" + b"\0" * 50).decode()
    assert client.post("/api/intake/read", json={"image": gif}).status_code == 415
    renamed = base64.b64encode(b"%PDF-1.4 hello").decode()
    assert client.post("/api/intake/read", json={"image": renamed}).status_code == 415
    assert client.post("/api/intake/read", json={"image": "not base64!!"}).status_code == 400
    big = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\0" * (5 * 1024 * 1024)).decode()
    assert client.post("/api/intake/read", json={"image": big}).status_code in (413, 422)
    assert not [c for c in fake.calls if c["agent"] == "reader"]  # nothing was sent to the AI


def test_jpeg_and_webp_are_accepted(setup):
    client, fake = setup
    for data, mime in ((JPEG, "image/jpeg"), (WEBP, "image/webp")):
        r = client.post("/api/intake/read", json={"image": base64.b64encode(data).decode()})
        assert r.status_code == 200 and fake.calls[-1]["mime"] == mime


def test_empty_image_gives_empty_text_and_failure_falls_back(setup):
    client, fake = setup
    fake.script["reader"] = "NO_TEXT"
    assert client.post("/api/intake/read", json={"image": png()}).json()["text"] == ""
    fake.script["reader"] = [LLMError("model-a: HTTP 500"), "```\nhello there\n```"]
    r = client.post("/api/intake/read", json={"image": png()})
    assert r.json() == {"text": "hello there", "model": main.settings.model_c, "kind": "message", "design": None}
    fake.script["reader"] = LLMError("down")
    r = client.post("/api/intake/read", json={"image": png()})
    assert r.status_code == 503 and "type or correct the text yourself" in r.json()["detail"]


def test_read_is_rate_limited(setup):
    client, _ = setup
    codes = [client.post("/api/intake/read", json={"image": png()}).status_code for _ in range(12)]
    assert codes[:10] == [200] * 10 and codes[10:] == [429, 429]

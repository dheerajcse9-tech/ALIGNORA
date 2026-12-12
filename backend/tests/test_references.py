"""FR-37: a screenshot of a website or app the client shares as an example ("make it like this").

The AI describes the picture (what it is, sections, look, things a visitor can use). The description helps the
review understand "this", but it is never the client's words: nothing can be quoted from it or Confirmed by it,
and code asks the client which parts of the example they want.
"""

import base64
import json

import pytest
from fastapi.testclient import TestClient

from app import main
from app.intake import understand
from app.preprocess import preprocess_parts
from app.references import POINTER, clean, reference_block, settle_pointers
from app.schemas import DesignRef, Item
from tests.conftest import FakeProvider

PNG = base64.b64encode(b"\x89PNG\r\n\x1a\n" + b"\0" * 64).decode()

STORE = {
    "label": "Image 1",
    "what": "Home page of an online clothing store",
    "sections": ["Top menu with logo, search and cart", "Large banner photo with a Shop now button"],
    "style": ["White background, black text, one orange accent colour"],
    "elements": ["Search", "Shopping cart", "Product filters"],
    "words": "SUMMER SALE\nShop now\nCall 98765 43210",
}

EXTRACT = {
    "project_type": "website",
    "project_name": "Saree shop website",
    "items": [
        {
            "label": "confirmed",
            "category": "deliverable",
            "title": "Website for a saree shop",
            "quote": "website for my saree shop",
            "sentence_id": "S1",
        },
        # Only points at the example: must not stay Confirmed.
        {"label": "confirmed", "category": "style", "title": "Same design", "quote": "like this", "sentence_id": "S2"},
        # Words from the AI's description, not the client's: the referee must drop it.
        {
            "label": "confirmed",
            "category": "features",
            "title": "Product filters",
            "quote": "Product filters",
            "sentence_id": "S2",
        },
    ],
    "deliverables": [],
}


@pytest.fixture
def setup():
    fake = FakeProvider(extractor=json.loads(json.dumps(EXTRACT)), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app) as client:
        yield client, fake
    main.app.dependency_overrides.clear()


def review(client, refs=(STORE,), text="I need a website for my saree shop. Make it like this, but in maroon."):
    r = client.post("/api/review", json={"text": text, "references": list(refs)})
    assert r.status_code == 200, r.text
    return r.json()


# --- reading the AI's answer -------------------------------------------------------------------------------


def test_a_design_answer_becomes_a_description_with_limits():
    raw = json.dumps(
        {
            "kind": "design",
            "text": "SUMMER SALE\nShop now",
            "design": {
                "what": "Home page of a clothing store",
                "sections": [f"Section {n}" for n in range(15)] + ["Section 1"],
                "style": ["Dark", "x" * 400],
                "elements": ["Search", "Search", 42, {"bad": 1}],
            },
        }
    )
    kind, text, design = understand("```json\n" + raw + "\n```")
    assert kind == "design" and text == "SUMMER SALE\nShop now"
    assert design.what == "Home page of a clothing store"
    assert len(design.sections) == 10 and len(design.style[1]) == 160
    assert design.elements == ["Search", "42"]  # repeats and non-words left out
    assert design.words == text


def test_a_message_or_plain_text_answer_stays_a_message():
    assert understand('{"kind": "message", "text": "Need a site pls", "design": null}') == (
        "message",
        "Need a site pls",
        None,
    )
    # a model that ignores the JSON request still works: its reply is the copied text
    assert understand("Need a site pls\nBudget 20k") == ("message", "Need a site pls\nBudget 20k", None)
    assert understand('{"kind": "message", "text": "NO_TEXT", "design": null}')[1] == ""
    # "design" with nothing described is treated as text
    assert understand('{"kind": "design", "text": "Hi", "design": {"what": ""}}') == ("message", "Hi", None)


def test_the_endpoint_returns_kind_and_description(setup):
    client, fake = setup
    fake.script["reader"] = json.dumps({"kind": "design", "text": "Shop now", "design": {"what": "A shop page"}})
    r = client.post("/api/intake/read", json={"image": PNG})
    assert r.status_code == 200
    body = r.json()
    assert body["kind"] == "design" and body["design"]["what"] == "A shop page" and body["text"] == "Shop now"


# --- using the description in a review ---------------------------------------------------------------------


def test_the_description_helps_the_extractor_but_is_not_the_clients_text(setup):
    client, fake = setup
    review(client)
    sent = fake.calls[0]["input"]
    client_part, _, after = sent.partition("</client_request>")
    assert "Home page of an online clothing store" not in client_part  # never mixed into the client's words
    assert "<design_reference>" in after and "NOT the client's words" in after and "Product filters" in after
    assert "98765" not in sent  # contacts in the description are masked too


def test_nothing_is_quoted_from_or_confirmed_by_the_description(setup):
    client, _ = setup
    data = review(client)
    by_quote = {i["quote"]: i for i in data["items"] if i["quote"]}
    assert "Product filters" not in by_quote  # not in the client's message: dropped by the referee
    assert by_quote["like this"]["label"] == "unclear"  # pointing at an example settles nothing
    assert "which parts of it they want" in by_quote["like this"]["note"]
    assert by_quote["website for my saree shop"]["label"] == "confirmed"  # the client's own words still count
    sentences = " ".join(s["text"] for s in data["sentences"])
    assert all(i["quote"] is None or i["quote"].lower() in sentences.lower() for i in data["items"])


def test_code_asks_which_parts_of_the_example_the_client_wants(setup):
    client, _ = setup
    data = review(client)
    q = next(q for q in data["questions"] if q["basis"] == "reference")
    assert "Image 1" in q["text"] and "home page of an online clothing store" in q["text"]
    assert q["options"][:2] == [
        "The look (colours, fonts and style)",
        "The layout (the same sections in the same order)",
    ]
    assert "The same search" in q["options"] and q["options"][-1] == "Everything, as close as possible"
    assert q["evidence"] == [{"quote": "like this", "sentence_id": "S2"}]
    assert "like this" in q["trace"] and q["priority"] == "important"
    # it comes after the essential questions, and numbering stays in order
    ranks = [x["rank"] for x in data["questions"]]
    assert ranks == list(range(1, len(ranks) + 1)) and [x["id"] for x in data["questions"]][0] == "q1"
    first = data["questions"].index(q)
    assert all(x["priority"] == "essential" for x in data["questions"][:first])
    assert data["references"][0]["label"] == "Image 1"
    assert "98765" not in json.dumps(data["references"])  # returned masked


def test_without_an_example_nothing_changes(setup):
    client, fake = setup
    data = review(client, refs=())
    assert "<design_reference>" not in fake.calls[0]["input"]
    assert not any(q["basis"] == "reference" for q in data["questions"]) and data["references"] == []
    like = next(i for i in data["items"] if i["quote"] == "like this")
    assert like["label"] == "confirmed"  # the rule only applies when an example is attached


def test_examples_are_part_of_the_cache_key(setup):
    client, fake = setup
    review(client)
    review(client, refs=({**STORE, "what": "Login screen of a banking app"},))
    review(client)  # same as the first: from the cache
    assert sum(1 for c in fake.calls if c["agent"] == "extractor") == 2


def test_a_partial_result_still_asks_about_the_example(setup):
    client, fake = setup
    fake.script["extractor"] = None  # the AI is down
    data = review(client)
    assert data["mode"] == "partial" and data["references"]
    assert any(q["basis"] == "reference" for q in data["questions"])


def test_bad_examples_are_refused(setup):
    client, _ = setup
    too_many = [{**STORE, "label": f"Image {n}"} for n in range(1, 7)]
    assert client.post("/api/review", json={"text": "Make it like this", "references": too_many}).status_code == 422
    bad = {**STORE, "label": "Picture 9"}
    assert client.post("/api/review", json={"text": "Make it like this", "references": [bad]}).status_code == 422
    long = {**STORE, "sections": ["x" * 500]}
    assert client.post("/api/review", json={"text": "Make it like this", "references": [long]}).status_code == 422


# --- the code rules on their own -----------------------------------------------------------------------------


@pytest.mark.parametrize(
    "text",
    [
        "make it like this",
        "Something like the screenshot",
        "similar to this one",
        "same as this",
        "in this style",
        "isi tarah ka banao",
        "is jaisa chahiye",
        "aisa hi website",
    ],
)
def test_pointer_words_are_found(text):
    assert POINTER.search(text)


@pytest.mark.parametrize("text", ["this is my shop", "I would like the site by June", "send me the design"])
def test_ordinary_words_are_not_pointers(text):
    assert POINTER.search(text) is None


def test_clean_masks_tidies_and_drops_empty_examples():
    refs = clean(
        [
            DesignRef(label="Image 1", what="  Shop   page ", elements=["Cart", "Cart", " "], words="Mail a@b.co"),
            DesignRef(label="Image 2"),
        ]
    )
    assert len(refs) == 1 and refs[0].what == "Shop page" and refs[0].elements == ["Cart"]
    assert refs[0].words == "Mail [email]"
    assert reference_block([]) == ""


def test_settle_pointers_only_touches_confirmed_pointing_points():
    items = [
        Item(id="i1", label="confirmed", category="style", title="Same", quote="like this", sentence_ids=["S1"]),
        Item(id="i2", label="confirmed", category="budget", title="20k", quote="20k", sentence_ids=["S1"]),
    ]
    ref = DesignRef(label="Image 1", what="Shop")
    out = settle_pointers(items, [ref])
    assert [i.label for i in out] == ["unclear", "confirmed"]
    assert settle_pointers(items, []) == items


def test_evidence_prefers_words_next_to_the_image():
    from app.references import reference_questions

    sentences = preprocess_parts([(None, "Make the logo like this."), ("Image 2", "Website like this pls")])
    q = reference_questions([DesignRef(label="Image 2", what="Shop page")], sentences)[0]
    assert q.evidence[0].sentence_id == "S2"

"""FR-38 spelling help: code finds misspelt, short and Hinglish words; the client's words never change."""

import copy

import pytest
from fastapi.testclient import TestClient

from app import main
from app.llm.provider import LLMError
from app.pipeline import run_review
from app.preprocess import preprocess
from app.spelling import find_aids, typing_slip
from tests.conftest import FakeProvider


def aids(text: str, off=frozenset()) -> dict[str, str]:
    return {a.word: a.suggestion for a in find_aids(preprocess(text), off)}


def test_common_typing_slips_are_found():
    found = aids(
        "Pls make a webiste with a galery and delivry. Buisness adress page, paymnet option. "
        "Recieve orders. The shoppping cart, logn page, dashbord and the gallary. teh menu"
    )
    assert found == {
        "Pls": "please",
        "webiste": "website",
        "galery": "gallery",
        "delivry": "delivery",
        "Buisness": "business",
        "adress": "address",
        "paymnet": "payment",
        "Recieve": "receive",
        "shoppping": "shopping",
        "logn": "login",  # a word of the trade wins over "long"
        "dashbord": "dashboard",
        "gallary": "gallery",  # a known misspelling from the fixed list
        "teh": "the",
    }


def test_short_forms_and_hinglish_words():
    found = aids("Mujhe ek sasta sa website chahiye, jaldi se. ASAP pls, u can send pics tmrw.")
    assert found["Mujhe"] == "I / me" and found["sasta"] == "cheap" and found["chahiye"] == "need / want"
    assert found["jaldi"] == "quickly" and found["ASAP"] == "as soon as possible" and found["pls"] == "please"
    assert found["u"] == "you" and found["pics"] == "pictures" and found["tmrw"] == "tomorrow"
    assert {a.kind for a in find_aids(preprocess("jaldi pls webiste"))} == {"hinglish", "short", "spelling"}


@pytest.mark.parametrize(
    "text",
    [
        "priya here, need an app like zomato and swiggy with upi, otp login and gpay",  # names and brands
        "Contact Priya Sharma or Ravi. Shop name is Sundar Sweets, near Kavya Mall.",  # capitals inside a sentence
        "ravi and kavya will run the mehndi and kurti shop",  # lower-case names and Indian words
        "Budget 20k, 2nd floor, b4 diwali, 3pm",  # words glued to numbers
        "Call [phone] or mail [email] for the SEO and UI work on WordPress",  # masked contacts, caps, brands
        "Need a modern website for my cafe, quickly please. I'll send the logo. Thanks",  # correct English
        "Our coaching centre wants a tech fest page in our favourite colour, with a programme and catalogue",  # British
    ],
)
def test_names_brands_numbers_and_correct_words_are_left_alone(text):
    assert aids(text) == {}


def test_each_word_once_with_its_sentences_and_switched_off_words_dropped():
    found = find_aids(preprocess("webiste pls. Another webiste. pls again"))
    assert [(a.word, a.sentence_ids) for a in found] == [("webiste", ["S1", "S2"]), ("pls", ["S1", "S3"])]
    assert aids("webiste pls", off={"webiste"}) == {"pls": "please"}


def test_typing_slip_rules():
    assert typing_slip("webiste", "website")  # neighbours swapped
    assert typing_slip("galery", "gallery")  # a letter left out
    assert typing_slip("shoppping", "shopping")  # a letter typed twice
    assert not typing_slip("priya", "oriya")  # a changed letter: how names become other words
    assert not typing_slip("zomato", "tomato")
    assert not typing_slip("upi", "up")  # an extra letter that is not doubled
    assert typing_slip("webstie", "website") is not False or typing_slip("webstie", "website")


EXTRACT = {
    "project_type": "website",
    "project_name": "Bakery website",
    "items": [
        # the AI "corrected" the quote: the referee must not accept words the client didn't write
        {"label": "confirmed", "category": "deliverable", "title": "Website", "quote": "website", "sentence_id": "S1"},
        {"label": "confirmed", "category": "pages", "title": "Gallery", "quote": "galery page", "sentence_id": "S1"},
    ],
    "deliverables": [],
}
TEXT = "Pls make a webiste for my bakery with a galery page."


@pytest.fixture
def setup():
    fake = FakeProvider(extractor=copy.deepcopy(EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app) as client:
        yield client, fake
    main.app.dependency_overrides.clear()


def test_review_gives_the_aid_to_the_extractor_but_quotes_stay_original(setup):
    client, fake = setup
    r = client.post("/api/review", json={"text": TEXT})
    assert r.status_code == 200
    review = r.json()
    prompt = fake.calls[0]["input"]
    client_part, aid_part = prompt.split("</client_request>")
    assert "webiste" in client_part and "website" not in client_part  # the client's text is unchanged
    assert "<reading_aid>" in aid_part and "- webiste → website" in aid_part and "ORIGINAL words" in aid_part
    assert review["sentences"][0]["text"] == TEXT
    quotes = [i["quote"] for i in review["items"] if i["quote"]]
    assert "galery page" in quotes and "website" not in quotes  # the "corrected" quote was rejected by code
    assert [(a["word"], a["suggestion"]) for a in review["reading_aids"]] == [
        ("Pls", "please"),
        ("webiste", "website"),
        ("galery", "gallery"),
    ]


def test_switched_off_aids_are_not_given_and_are_a_different_cached_review(setup):
    client, fake = setup
    client.post("/api/review", json={"text": TEXT})
    r = client.post("/api/review", json={"text": TEXT, "aids_off": ["Webiste"]})
    prompts = [c["input"] for c in fake.calls if c["agent"] == "extractor"]
    assert len(prompts) == 2  # not served from the first review's cache
    assert "webiste → website" in prompts[0] and "webiste →" not in prompts[1] and "galery → gallery" in prompts[1]
    assert [a["word"] for a in r.json()["reading_aids"]] == ["Pls", "galery"]


def test_spelling_endpoint_is_code_only_and_masks_first(setup):
    client, fake = setup
    r = client.post("/api/spelling", json={"text": "webiste pls, call 98765 43210 or mail priya@shop.in"})
    assert r.status_code == 200 and not fake.calls  # no AI call
    assert [(a["word"], a["suggestion"]) for a in r.json()["aids"]] == [("webiste", "website"), ("pls", "please")]
    parts = [{"label": "Image 1", "text": "jaldi chahiye"}]
    r = client.post("/api/spelling", json={"text": "", "parts": parts})
    assert [a["word"] for a in r.json()["aids"]] == ["jaldi", "chahiye"]
    assert client.post("/api/spelling", json={"text": "  "}).status_code == 400


async def test_partial_result_still_has_the_aids(settings):
    fake = FakeProvider(extractor=LLMError("down"), verifier=LLMError("down"), clarifier=LLMError("down"))
    review = await run_review(TEXT, "auto", fake, settings)
    assert review.mode == "partial" and [a.word for a in review.reading_aids] == ["Pls", "webiste", "galery"]

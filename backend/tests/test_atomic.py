"""M1b: one point per independently testable feature, each with the client's exact words."""

import copy

from app.agents.questions import build_questions
from app.atomic import split_compound, split_parts
from app.pipeline import run_review
from app.referee import find_span
from app.schemas import Item, Sentence
from tests.conftest import FakeProvider

LIST = "Students should log in, view attendance, download assignments and receive notifications."


def ids():
    n = iter(range(100, 1000))
    return lambda: f"i{next(n)}"


def item(quote, label="confirmed", category="features", sid="S1", **kw):
    return Item(id="i1", label=label, category=category, title="AI title", quote=quote, sentence_ids=[sid], **kw)


def split(text, *items):
    return split_compound(list(items), [Sentence(id="S1", text=text)], ids())


def test_a_compound_sentence_becomes_one_point_per_feature_with_exact_quotes():
    out = split(LIST, item("Students should log in, view attendance, download assignments and receive notifications"))
    assert [i.title for i in out] == ["Log in", "View attendance", "Download assignments", "Receive notifications"]
    for i in out:
        assert find_span(LIST, i.quote) is not None  # every quote is really in the sentence
        assert i.sentence_ids == ["S1"] and i.label == "confirmed" and i.category == "features"
        assert i.part_of.startswith("Students should log in")  # linked to the phrase it came from
    assert len({i.id for i in out}) == 4


def test_nested_requirements_keep_who_does_what():
    text = "Customers can book a table and pay online, and admins can see bookings and export reports."
    out = split(text, item("Customers can book a table and pay online, and admins can see bookings and export reports"))
    assert [i.quote for i in out] == ["book a table", "pay online", "admins can see bookings", "export reports"]
    assert out[2].title == "See bookings"


def test_things_that_are_not_lists_of_features_stay_whole():
    for quote in [
        "add, edit and delete products",  # one shared object: one feature
        "UPI, card or cash",  # options of one decision
        "login or OTP",  # "or" = alternatives, ambiguous: never split
        "terms and conditions page",  # a fixed pair
        "Home, About and Contact pages",  # not actions
        "a logo and brand colours",
        "fast and secure",
    ]:
        assert split_parts(quote) is None, quote
    out = split("Add, edit and delete products.", item("Add, edit and delete products"))
    assert [i.title for i in out] == ["AI title"]  # untouched


def test_an_exclusion_is_its_own_point_and_says_so():
    text = "Guests can book a table and pay online, but no chat."
    out = split(text, item("book a table and pay online, but no chat"))
    assert [i.title for i in out] == ["Book a table", "Pay online", "Not included: chat"]
    assert out[2].quote == "no chat"


def test_only_features_are_split_and_unclear_stays_unclear():
    text = "Pages: home, about and contact. Users can search products and filter them nicely."
    pages = item("home, about and contact", category="pages")
    vague = item("search products and filter them nicely", label="unclear")
    out = split(text, pages, vague)
    assert out[0] == pages
    assert [i.label for i in out[1:]] == ["unclear", "unclear"]
    assert [i.title for i in out[1:]] == ["Features: “search products”", "Features: “filter them nicely”"]


def test_a_part_already_covered_by_another_point_is_not_repeated():
    existing = Item(id="i9", label="confirmed", category="features", title="Login", quote="log in", sentence_ids=["S1"])
    whole = item("Students should log in, view attendance, download assignments and receive notifications")
    out = split(LIST, whole, existing)
    assert [i.quote for i in out].count("log in") == 1
    assert len(out) == 4


def test_each_split_point_gets_its_own_question_when_unclear():
    a = Item(id="u1", label="unclear", category="features", title="F", quote="maybe chat", sentence_ids=["S1"])
    b = Item(id="u2", label="unclear", category="features", title="F", quote="some reports", sentence_ids=["S1"])
    same = Item(id="u3", label="unclear", category="features", title="F", quote="Maybe chat", sentence_ids=["S2"])
    qs = build_questions([a, b, same], [])
    assert [q.item_id for q in qs] == ["u1", "u2"]  # the same vague words are asked once


async def test_the_pipeline_splits_before_the_second_check(settings):
    extract = {
        "project_type": "app",
        "project_name": "College app",
        "items": [
            {
                "label": "confirmed",
                "category": "features",
                "title": "Student portal features",
                "quote": "Students should log in, view attendance, download assignments and receive notifications",
                "sentence_id": "S1",
            }
        ],
        "deliverables": [],
    }
    fake = FakeProvider(
        extractor=copy.deepcopy(extract),
        verifier={"checks": []},
        clarifier={"questions": []},
    )
    review = await run_review(LIST, "app", fake, settings)
    feats = [i for i in review.items if i.category == "features" and i.label != "missing"]
    assert [i.title for i in feats] == ["Log in", "View attendance", "Download assignments", "Receive notifications"]
    verifier_input = next(c["input"] for c in fake.calls if c["agent"] == "verifier")
    for i in feats:
        assert i.id in verifier_input  # each part is checked by the second model on its own
    assert review.sentences[0].text == LIST  # the original request is untouched


def test_a_hedged_part_keeps_the_whole_phrase_together():
    # "maybe …" is not a clear action, so nothing is split (better one honest point than a wrong fragment)
    assert split_parts("search products and maybe filter them") is None

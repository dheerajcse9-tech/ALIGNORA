"""Pipeline tests with the fake model: the accuracy and reliability rules (NFR-1, NFR-3, NFR-4)."""

import copy

from app.llm.provider import LLMError
from app.pipeline import run_review
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider


def by_cat(review, category):
    return [i for i in review.items if i.category == category]


async def test_happy_path_referee_verifier_gaps_and_questions(settings):
    fake = FakeProvider(
        extractor=copy.deepcopy(CAFE_EXTRACT),
        verifier=lambda model, inp: {"checks": [{"id": "i1", "verdict": "stated", "reason": "says website"}]},
        clarifier={
            "questions": [
                {"item_id": "m-budget", "text": "What budget range works for you?", "options": ["Under ₹10k"]}
            ]
        },
    )
    r = await run_review(CAFE, "auto", fake, settings)

    assert r.mode == "full" and r.project_type == "website" and r.project_name == "Café website"
    # Every quote exists in the original sentence (the core promise)
    texts = {s.id: s.text for s in r.sentences}
    for i in r.items:
        if i.quote:
            assert i.quote in texts[i.sentence_ids[0]]
    # Invented "5 pages" and the broken item were rejected; pages is Missing, not Confirmed
    assert [i.label for i in by_cat(r, "pages")] == ["missing"]
    assert "2 suggested points were rejected" in r.warnings[0]
    # Wrong sentence id corrected, exact original words kept
    logo = by_cat(r, "responsibilities")[0]
    assert logo.sentence_ids == ["S3"] and logo.quote == "I'll send the logo"
    # Second model agreed on i1; i1 is the deliverable
    assert by_cat(r, "deliverable")[0].verification == "agreed"
    # Platform inferred from "website"; deadline/budget missing or unclear, never invented
    assert by_cat(r, "platform")[0].label == "confirmed"
    assert by_cat(r, "budget")[0].label == "missing"
    # Questions: deadline first, the AI wording used where valid
    assert r.questions[0].blocks == ["deadline"]
    assert any(q.text == "What budget range works for you?" for q in r.questions)
    # FR-29: every open decision has a question; the first 8 are the shortlist sent to the client
    open_ids = {i.id for i in r.items if i.label != "confirmed"}
    assert {q.item_id for q in r.questions} <= open_ids and len(r.questions) >= 5
    assert [q.rank for q in r.questions] == list(range(1, len(r.questions) + 1))
    assert [d.text for d in r.deliverables] == ["Café website"]


async def test_second_model_disagreement_moves_item_to_unclear(settings):
    fake = FakeProvider(
        extractor=copy.deepcopy(CAFE_EXTRACT),
        verifier={"checks": [{"id": "i4", "verdict": "assumed", "reason": "Sending a logo is not a commitment."}]},
        clarifier={"questions": []},
    )
    r = await run_review(CAFE, "auto", fake, settings)
    logo = by_cat(r, "responsibilities")[0]
    assert logo.label == "unclear" and logo.verification == "disagreed"
    assert "A second AI check disagreed: Sending a logo is not a commitment." in logo.note


async def test_invalid_json_is_retried_with_the_error(settings):
    fake = FakeProvider(
        extractor=["Sure! here you go", copy.deepcopy(CAFE_EXTRACT)],
        verifier={"checks": []},
        clarifier={"questions": []},
    )
    r = await run_review(CAFE, "auto", fake, settings)
    ext_calls = [c for c in fake.calls if c["agent"] == "extractor"]
    assert r.mode == "full" and [c["model"] for c in ext_calls] == ["model-a", "model-a"]
    assert "could not be used" in ext_calls[1]["input"]


async def test_backup_model_takes_over_when_model_a_is_down(settings):
    def extract(model, inp):
        if model == "model-a":
            raise LLMError("HTTP 503")
        return copy.deepcopy(CAFE_EXTRACT)

    fake = FakeProvider(extractor=extract, verifier={"checks": []}, clarifier={"questions": []})
    r = await run_review(CAFE, "auto", fake, settings)
    assert r.mode == "full" and any("backup model" in w for w in r.warnings)


async def test_everything_down_gives_rule_based_partial_result(settings):
    fake = FakeProvider(extractor=LLMError("down"), verifier=LLMError("down"), clarifier=LLMError("down"))
    r = await run_review(CAFE, "auto", fake, settings)
    assert r.mode == "partial" and "unavailable" in r.warnings[0]
    assert r.project_type == "website"
    assert {i.category for i in r.items if i.label == "unclear"} == {"style", "deadline"}  # modern, quickly
    assert all(i.label != "confirmed" for i in r.items)  # nothing confirmed without the AI + referee
    assert r.questions and r.questions[0].blocks == ["deadline"]


async def test_verifier_down_is_reported_not_hidden(settings):
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier=LLMError("down"), clarifier={"questions": []})
    r = await run_review(CAFE, "auto", fake, settings)
    assert r.mode == "full" and any("second-model check was unavailable" in w for w in r.warnings)
    assert all(i.verification == "not_checked" for i in r.items)


async def test_models_never_see_contacts_and_get_the_request_as_data(settings):
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    await run_review(CAFE + " or mail me at cafe.owner@gmail.com", "auto", fake, settings)
    for call in fake.calls:
        assert "98765" not in call["input"] and "gmail" not in call["input"]
        assert "<client_request>" in call["input"]


async def test_user_project_type_wins(settings):
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier={"checks": []}, clarifier={"questions": []})
    r = await run_review(CAFE, "app", fake, settings)
    assert r.project_type == "app" and not by_cat(r, "platform")[0].label == "confirmed"


async def test_verifier_uses_model_b_then_c_never_model_a(settings):
    def verify(model, inp):
        if model == "model-b":
            raise LLMError("HTTP 429")
        return {"checks": [{"id": "i1", "verdict": "stated", "reason": "ok"}]}

    settings.model_c = "model-c"
    fake = FakeProvider(extractor=copy.deepcopy(CAFE_EXTRACT), verifier=verify, clarifier={"questions": []})
    r = await run_review(CAFE, "auto", fake, settings)
    assert [c["model"] for c in fake.calls if c["agent"] == "verifier"] == ["model-b", "model-c"]
    assert by_cat(r, "deliverable")[0].verification == "agreed"


async def test_a_deliverable_only_in_the_list_becomes_a_confirmed_item(settings):
    """Seen on the gold set: the model listed "food delivery app" only under deliverables."""
    fake = FakeProvider(
        extractor={
            "project_type": "app",
            "project_name": "Food delivery app",
            "items": [{"label": "confirmed", "category": "deadline", "quote": "6 weeks", "sentence_id": "S2"}],
            "deliverables": [
                {"text": "food delivery app", "quote": "food delivery app", "sentence_id": "S1"},
                {"text": "made-up thing", "quote": "words not in the text", "sentence_id": "S1"},
            ],
        },
        verifier=lambda model, inp: {"checks": []},
        clarifier={"questions": []},
    )
    r = await run_review("We need a food delivery app. Launch in 6 weeks.", "auto", fake, settings)
    d = by_cat(r, "deliverable")
    assert [(i.label, i.quote, i.sentence_ids) for i in d] == [("confirmed", "food delivery app", ["S1"])]
    assert [x.text for x in r.deliverables] == ["Food delivery app"]  # the invented one is dropped
    # It is sent to the second model like any other confirmed point
    verifier_input = next(c["input"] for c in fake.calls if c["agent"] == "verifier")
    assert "food delivery app" in verifier_input

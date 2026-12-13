"""Checks the answer key itself and the scoring code (no AI calls)."""

import pytest

from app.categories import LABEL
from app.preprocess import preprocess
from app.referee import check_quote
from app.schemas import Item, Review
from tests.eval import load_cases, quotes_overlap, score, summary

CASES = load_cases()


def test_gold_set_has_enough_variety():
    assert len(CASES) == 40  # FR-19: the Accuracy Scorecard
    assert {c.project_type for c in CASES} == {"website", "app", "design", "other"}
    groups = {c.group for c in CASES}
    assert groups == {
        "Websites & shops",
        "Apps & software",
        "Design & video",
        "Hinglish & mixed languages",
        "Tricky messages",
    }
    assert all(sum(c.group == g for c in CASES) >= 6 for g in groups)
    assert sum(c.conflicts for c in CASES) >= 5  # clashes and changes of plan
    assert any(not c.expected for c in CASES)  # a message with no requirement at all


@pytest.mark.parametrize("case", CASES, ids=lambda c: c.id)
def test_every_gold_quote_exists_and_uses_real_categories(case):
    sentences = preprocess(case.text)
    for e in case.expected:
        assert check_quote(e.quote, "", sentences), f"{case.id}: “{e.quote}” is not in the text"
        assert e.category in LABEL and all(c in LABEL for c in e.also)
    assert all(c in LABEL for c in case.ignore_missing)


def test_quotes_overlap():
    assert quotes_overlap("website", "a modern website for my café")
    assert quotes_overlap("Budget is ₹30,000", "budget is ₹30,000 and I need it")
    assert quotes_overlap("pay by UPI and cards", "Customers should pay by UPI and cards")
    assert not quotes_overlap("modern", "quickly pls")
    assert not quotes_overlap("app", "")


def _review(case, items: list[Item]) -> Review:
    return Review(
        project_type=case.project_type,
        project_name="x",
        summary="",
        sentences=preprocess(case.text),
        items=items,
        questions=[],
        deliverables=[],
    )


def _item(n, label, category, quote=None, sentences=None):
    sid = check_quote(quote, "", sentences).sentence_id if quote else None
    return Item(id=f"i{n}", label=label, category=category, title="t", quote=quote, sentence_ids=[sid] if sid else [])


def test_a_perfect_review_scores_perfectly():
    case = next(c for c in CASES if c.id.startswith("g01"))
    sents = preprocess(case.text)
    items = [_item(n, e.label, e.category, e.quote, sents) for n, e in enumerate(case.expected)]
    items += [_item(99 + n, "missing", c) for n, c in enumerate(sorted(case.expected_missing))]
    s = score(case, _review(case, items))
    assert s.quotes_valid == s.quotes > 0
    assert s.predicted_matched == s.predicted and s.expected_found == s.expected
    assert s.label_right == s.label_checked and s.missing_caught == s.exp_missing
    assert not (s.invented or s.vague_confirmed or s.false_missing or s.wrong_label or s.unmatched)


def test_scoring_catches_the_dangerous_mistakes():
    case = next(c for c in CASES if c.id.startswith("g01"))  # café: modern, quickly, logo
    sents = preprocess(case.text)
    items = [
        _item(1, "confirmed", "style", "modern", sents),  # vague word presented as a fact
        _item(2, "confirmed", "budget", "Call me", sents),  # words exist, but no budget was ever said
        _item(3, "missing", "deliverable"),  # the client did say what they want
        _item(4, "confirmed", "pages", "website for my café", sents),  # closes the pages decision wrongly
    ]
    s = score(case, _review(case, items))
    assert s.vague_confirmed == ["confirmed style: “modern”"]
    assert s.invented == ["confirmed budget: “Call me”"]
    assert s.false_missing == ["deliverable"]
    assert "pages" in s.uncaught
    assert s.wrong_label == ["“modern” expected unclear, got confirmed"]


def test_summary_for_the_accuracy_page():
    """FR-19: the public page shows these numbers; a perfect review gives perfect numbers, per group too."""
    picked = [c for c in CASES if c.id[:3] in ("g01", "g08", "g40")]
    scores = []
    for case in picked:
        sents = preprocess(case.text)
        items = [_item(n, e.label, e.category, e.quote, sents) for n, e in enumerate(case.expected)]
        items += [_item(99 + n, "missing", c) for n, c in enumerate(sorted(case.expected_missing))]
        scores.append(score(case, _review(case, items), secs=8.0))
    data = summary(scores, picked, "test")
    o = data["overall"]
    assert o["cases"] == 3 and o["invented"] == 0 and o["label_accuracy"] == 1.0 and o["missing_caught"] == 1.0
    assert o["median_secs"] == 8.0
    assert [g["group"] for g in data["groups"]] == ["Design & video", "Tricky messages", "Websites & shops"]
    assert [c["id"] for c in data["cases"]] == [c.id for c in picked]
    assert "text" not in str(data["cases"])  # numbers only, never the requests themselves
    # The page reads percentages as fractions from 0 to 1 (lib/accuracy.ts); a percent here once hid a whole run.
    for m in [o, *data["groups"]]:
        for k in ("quote_validity", "label_accuracy", "missing_caught", "precision", "recall"):
            assert m[k] is None or 0 <= m[k] <= 1

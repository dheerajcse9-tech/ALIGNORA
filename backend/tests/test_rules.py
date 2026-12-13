from app.agents.gaps import add_missing, infer_platform
from app.pipeline import IdMaker
from app.preprocess import preprocess
from app.rules import apply_vague_rules
from app.schemas import Item
from app.vague_words import find_vague


def item(**kw) -> Item:
    base = {
        "id": "x",
        "label": "confirmed",
        "category": "deliverable",
        "title": "t",
        "quote": "q",
        "sentence_ids": ["S1"],
    }
    return Item(**{**base, **kw})


def test_vague_word_in_same_category_downgrades_confirmed():
    s = preprocess("I want a modern look.")
    out = apply_vague_rules([item(category="style", quote="modern look")], s, IdMaker())
    assert out[0].label == "unclear" and "Minimal" in out[0].options and "vague" in out[0].note


def test_vague_word_of_other_category_does_not_downgrade_deliverable():
    s = preprocess("Build a modern website for my café.")
    out = apply_vague_rules([item(quote="modern website for my café")], s, IdMaker())
    assert out[0].label == "confirmed"
    # ...but "modern" itself is added as an Unclear style item, because nothing covered style.
    assert any(i.category == "style" and i.label == "unclear" and i.quote == "modern" for i in out)


def test_hinglish_vague_words():
    s = preprocess("Bhai ek simple sa website chahiye, jaldi.")
    cats = {i.category: i.quote for i in apply_vague_rules([], s, IdMaker())}
    assert cats == {"features": "simple sa", "deadline": "jaldi"}


def test_common_non_vague_phrases_are_not_flagged():
    assert find_vague("fast loading pages for my small business") == []


def test_website_deliverable_settles_platform_with_same_quote():
    items = infer_platform([item(quote="website for my café")], "website", IdMaker())
    plat = [i for i in items if i.category == "platform"]
    assert plat and plat[0].quote == "website for my café" and plat[0].label == "confirmed"
    assert infer_platform([item(quote="an app")], "app", IdMaker()) == [item(quote="an app")]


def test_a_web_based_tool_settles_the_platform_for_any_project_type_but_only_when_plain():
    """g20 (40-request run, 13 Dec): "a web-based invoicing tool" was an app job, so the platform stayed Missing."""
    tool = item(quote="build a web-based invoicing tool")
    for ptype in ("app", "other", "website"):  # the 13 Dec rerun detected g20 as a website job
        plat = [i for i in infer_platform([tool], ptype, IdMaker()) if i.category == "platform"]
        assert plat and plat[0].quote == tool.quote and plat[0].label == "confirmed"
    # Not when other platforms are named with it, not from loose words, not from an unclear point, not for design
    assert len(infer_platform([item(quote="a web app and an Android app")], "app", IdMaker())) == 1
    assert len(infer_platform([item(quote="an app for my site")], "app", IdMaker())) == 1
    assert len(infer_platform([item(quote="web-based tool", label="unclear")], "app", IdMaker())) == 1
    assert len(infer_platform([item(quote="website design")], "design", IdMaker())) == 1
    assert len(infer_platform([item(quote="website for my café")], "app", IdMaker())) == 1  # the user said app


def test_every_uncovered_category_becomes_missing():
    items = add_missing([item()], "website")
    missing = {i.category for i in items if i.label == "missing"}
    assert "deliverable" not in missing and {"deadline", "budget", "pages", "hosting"} <= missing
    assert "constraints" not in missing  # only shown when stated
    assert "hosting" not in {i.category for i in add_missing([], "design")}

from app.agents.questions import Drafted, build_questions
from app.schemas import Item


def item(id, label, category, quote=None, options=None) -> Item:
    return Item(
        id=id,
        label=label,
        category=category,
        title=category,
        quote=quote,
        sentence_ids=["S1"] if quote else [],
        options=options or [],
    )


ITEMS = [
    item("a", "confirmed", "deliverable", "website"),
    item("b", "unclear", "style", "modern", ["Minimal", "Dark mode"]),
    item("c", "unclear", "deadline", "quickly"),
    *[
        item(f"m-{c}", "missing", c)
        for c in ["budget", "pages", "features", "content", "users", "payment", "done", "hosting", "platform"]
    ],
]


def test_ranked_deadline_scope_platform_budget_first_and_capped_at_8():
    qs = build_questions(ITEMS, [])
    assert [q.blocks[0] for q in qs] == [
        "deadline",
        "platform",
        "pages",
        "features",
        "budget",
        "content",
        "users",
        "style",
    ]
    assert [q.rank for q in qs] == list(range(1, 9))


def test_templates_quote_the_clients_vague_words_and_keep_options():
    qs = {q.item_id: q for q in build_questions(ITEMS, [])}
    assert qs["c"].text == "You said “quickly”. What date do you need it by?"
    assert qs["b"].text == "When you say “modern”, what do you mean exactly?"
    assert qs["b"].options == ["Minimal", "Dark mode"]


def test_ai_wording_is_used_when_valid():
    drafted = [
        Drafted(item_id="m-budget", text="Roughly how much can you spend?", options=["< ₹10k", "₹10k+"]),
        Drafted(item_id="b", text="Modern like which site?", options=[]),
        Drafted(item_id="c", text="?", options=[]),
    ]  # too short: template kept
    qs = {q.item_id: q for q in build_questions(ITEMS, drafted)}
    assert qs["m-budget"].text == "Roughly how much can you spend?" and qs["m-budget"].options == ["< ₹10k", "₹10k+"]
    assert qs["b"].options == ["Minimal", "Dark mode"]  # AI gave none: code options kept
    assert qs["c"].text.startswith("You said “quickly”")

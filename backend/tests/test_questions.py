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


def test_ranked_deadline_scope_platform_budget_first_and_none_dropped():
    qs = build_questions(ITEMS, [])
    # FR-7: the shortlist (first 8) is unchanged: what blocks scope, price and schedule comes first
    assert [q.blocks[0] for q in qs[:8]] == [
        "deadline",
        "platform",
        "pages",
        "features",
        "budget",
        "content",
        "users",
        "style",
    ]
    # FR-29: the other open decisions still get a question instead of being dropped
    assert [q.blocks[0] for q in qs[8:]] == ["payment", "done", "hosting"]
    assert [q.rank for q in qs] == list(range(1, len(qs) + 1))
    assert [q.priority for q in qs] == ["essential"] * 5 + ["important"] * 5 + ["refinement"]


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

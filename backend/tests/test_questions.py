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
    # FR-7 / FR-33: what blocks scope, price and schedule comes first (deadline, platform, pages, budget),
    # then the other functional decisions, then content, then planning. A generic "who are the users" question
    # is a refinement for a plain website (it changes little); it is kept, not dropped (FR-29).
    assert [q.blocks[0] for q in qs[:8]] == [
        "deadline",
        "platform",
        "pages",
        "budget",
        "features",
        "style",
        "content",
        "payment",
    ]
    assert [q.blocks[0] for q in qs[8:]] == ["done", "users", "hosting"]
    assert [q.rank for q in qs] == list(range(1, len(qs) + 1))
    assert [q.priority for q in qs] == ["essential"] * 5 + ["important"] * 4 + ["refinement"] * 2


def test_templates_quote_the_clients_vague_words_and_keep_options():
    qs = {q.item_id: q for q in build_questions(ITEMS, [])}
    assert qs["c"].text == "You said “quickly”. What date do you need it by?"
    assert qs["b"].text == "When you say “modern”, what do you mean exactly?"
    assert qs["b"].options == ["Minimal", "Dark mode"]


def test_ai_wording_is_used_only_for_the_clients_own_words():
    drafted = [
        Drafted(item_id="b", text="Modern like which site you like?", options=[]),
        Drafted(item_id="m-budget", text="Roughly how much can you spend?", options=["< ₹10k", "₹10k+"]),
        Drafted(item_id="c", text="?", options=[]),
    ]  # too short: template kept
    qs = {q.item_id: q for q in build_questions(ITEMS, drafted)}
    assert qs["b"].text == "Modern like which site you like?"
    assert qs["b"].options == ["Minimal", "Dark mode"]  # AI gave none: code options kept
    # FR-33: a standard decision keeps the code's plain question, so the AI can't drift (e.g. into tools)
    assert qs["m-budget"].text == "What budget range works for you?"
    assert qs["c"].text.startswith("You said “quickly”")

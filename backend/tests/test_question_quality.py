"""FR-33: every client question has a clear reason and can be traced to the request.

These tests check RULES that must hold for any request, never one example's exact questions:
- each question has a kind, a basis, a "why I'm asking" line, and evidence quotes that really are in the request;
- no duplicates; every open decision still gets a question (FR-29);
- no tools or systems (Excel, an existing system, an integration…) unless the client brought them up;
- e-commerce decisions are asked only while they are open and inside the agreed scope.

The extractor's output is scripted (the fake AI), like the real model would answer, so the tests are fast and free.
"""

import re

from app.agents.questions import Drafted, build_questions
from app.pipeline import run_review
from app.referee import find_span
from app.schemas import Review
from tests.conftest import FakeProvider

KINDS = {"functional", "technical", "content", "planning"}
BASES = {"client_words", "conflict", "feature", "project", "freelancer"}
# Written independently of the code's own guard, so the test doesn't just repeat it.
TOOLS = re.compile(
    r"\b(excel|google sheets?|spreadsheets?|existing (system|software|tools?)|integrat\w*|crm|erp|apis?)\b", re.I
)


def point(label, category, quote, sid="S1", title=None):
    return {"label": label, "category": category, "title": title or category, "quote": quote, "sentence_id": sid}


def fake(project_type, name, items, deliverables=(), clarifier=None):
    extract = {"project_type": project_type, "project_name": name, "items": items, "deliverables": list(deliverables)}
    return FakeProvider(extractor=extract, verifier={"checks": []}, clarifier=clarifier or {"questions": []})


async def review_of(text, provider, settings, project_type="auto") -> Review:
    review = await run_review(text, project_type, provider, settings)
    assert_quality(review, text)
    return review


def decisions(review: Review) -> set[str]:
    """The follow-up decisions that got a question."""
    by_id = {i.id: i for i in review.items}
    return {by_id[q.item_id].decision for q in review.questions if q.item_id in by_id and by_id[q.item_id].decision}


def assert_quality(review: Review, request: str) -> None:
    """The rules every review must follow, whatever the request."""
    sentences = {s.id: s.text for s in review.sentences}
    qs = review.questions
    assert [q.rank for q in qs] == list(range(1, len(qs) + 1))
    texts = [q.text.casefold() for q in qs]
    assert len(set(texts)) == len(texts), "duplicate question"
    item_ids = [q.item_id for q in qs if q.item_id]
    assert len(set(item_ids)) == len(item_ids), "two questions for one point"
    for q in qs:
        assert q.kind in KINDS and q.basis in BASES, q
        assert q.trace.strip(), f"no reason given for: {q.text}"
        assert len(q.text) <= 160, f"too long for a client: {q.text}"
        for e in q.evidence:  # every quote is the client's real words, in the sentence it names
            assert find_span(sentences[e.sentence_id], e.quote) is not None, (q.text, e)
        if q.basis in ("client_words", "conflict", "feature"):
            assert q.evidence, f"a question about the client's words must show them: {q.text}"
            assert any(e.quote in q.trace for e in q.evidence), q.trace
        for words in [q.text, *q.options]:
            for m in TOOLS.finditer(words):
                assert m.group(0).lower() in request.lower(), f"brings up “{m.group(0)}” uninvited: {q.text}"
    # FR-29: no open decision is dropped
    by_conflict = {c.id: set(c.item_ids) for c in review.conflicts}
    quoted = {e.quote.casefold() for q in qs for e in q.evidence}  # the same words asked once cover every copy
    for i in review.items:
        if i.label == "confirmed":
            continue
        covered = (
            i.id in item_ids
            or (i.quote and i.label == "unclear" and i.quote.casefold() in quoted)
            or any(q.conflict_id and i.id in by_conflict.get(q.conflict_id, set()) for q in qs)
        )
        assert covered, f"open point without a question: {i.category} {i.quote!r}"


# --- The clothing store (the request from the owner's test) ---------------------------------------

CLOTHES = (
    "I need a modern website for my clothing business. It should be like Myntra but simple. "
    "Customers should be able to buy products, make payments and track orders. Finish it quickly. Keep it affordable."
)
CLOTHES_ITEMS = [
    point("confirmed", "deliverable", "website for my clothing business"),
    point("unclear", "style", "modern"),
    point("unclear", "style", "like Myntra but simple", "S2"),
    point("confirmed", "features", "buy products", "S3"),
    point("confirmed", "features", "make payments", "S3"),
    point("confirmed", "features", "track orders", "S3"),
    point("unclear", "deadline", "quickly", "S4"),
    point("unclear", "budget", "affordable", "S5"),
]


async def test_clothing_store_asks_the_store_decisions_with_reasons(settings):
    r = await review_of(CLOTHES, fake("website", "Clothing store", CLOTHES_ITEMS), settings)
    asked = decisions(r)
    # Unresolved store decisions are asked: gateway, shipping, returns, checkout, stock
    assert {"payment-provider", "shipping", "returns", "checkout", "stock"} <= asked
    # A broader decision covers a narrower one: no separate refunds or courier question
    assert not {"refunds", "delivery-partner"} & asked
    # Each store question says which of the client's words made it relevant
    for q in r.questions:
        if q.basis == "feature":
            assert q.trace.startswith("Needed because the client asked for"), q.trace
    # "modern" and "like Myntra but simple" are both about the style: one question quoting both
    style = [q for q in r.questions if q.blocks == ["style"]]
    assert len(style) == 1 and {e.quote for e in style[0].evidence} == {"modern", "like Myntra but simple"}
    # The shortlist leads with what changes scope, cost, security and delivery; generic planning waits
    shortlist = r.questions[:8]
    assert all(q.priority == "essential" for q in shortlist[:5])
    assert not [q for q in shortlist if q.basis == "project" and q.kind == "planning" and q.blocks != ["budget"]]
    assert any(q.kind == "technical" for q in shortlist)  # the payment gateway
    # All four kinds are used where they apply
    assert {q.kind for q in r.questions} >= {"functional", "technical", "content", "planning"}


async def test_the_shortlist_quotes_the_clients_vague_words_before_generic_gaps(settings):
    r = await review_of(CLOTHES, fake("website", "Clothing store", CLOTHES_ITEMS), settings)
    first = r.questions[0]
    assert first.basis in ("conflict", "client_words") and first.evidence  # e.g. “quickly” before a blank topic
    vague = [q for q in r.questions if q.basis == "client_words"]
    assert {e.quote for q in vague for e in q.evidence} >= {"quickly", "affordable", "modern"}


# --- Scope: don't ask what is answered or outside the agreed scope --------------------------------


async def test_cash_on_delivery_only_needs_no_payment_gateway(settings):
    text = "I want an online store for my bakery. Customers pay cash on delivery only. We deliver within the city."
    items = [point("confirmed", "deliverable", "online store for my bakery")]
    r = await review_of(text, fake("website", "Bakery store", items), settings)
    asked = decisions(r)
    assert "payment-provider" not in asked and "refunds" not in asked  # outside the agreed scope
    assert "payment-methods" not in asked  # answered: cash on delivery
    assert "shipping" not in asked  # answered: within the city
    assert {"catalogue", "stock", "returns", "checkout"} <= asked  # still open


async def test_delivery_the_client_already_described_is_not_asked_again(settings):
    text = "I want a website where customers order cakes online. We will do home delivery in the city."
    items = [point("confirmed", "deliverable", "website")]
    r = await review_of(text, fake("website", "Bakery", items), settings)
    assert not {"shipping", "delivery-partner"} & decisions(r)  # where: in the city; who: we will
    assert {"catalogue", "returns", "checkout"} <= decisions(r)  # the rest of the store is still open


async def test_pickup_only_store_asks_nothing_about_shipping(settings):
    text = "Need an online shop for my plant nursery. Pickup only, customers collect from the shop. Payments by UPI."
    items = [point("confirmed", "deliverable", "online shop for my plant nursery")]
    r = await review_of(text, fake("website", "Nursery shop", items), settings)
    asked = decisions(r)
    assert not {"shipping", "delivery-partner", "tracking-detail"} & asked
    assert "payment-methods" not in asked and "payment-provider" in asked


async def test_a_store_that_already_answers_everything_gets_no_store_questions(settings):
    text = (
        "We need an e-commerce site for 200 products in three sizes. I will update the stock myself. "
        "We already use Razorpay for UPI and cards. Shiprocket delivers across India. "
        "Exchanges within 7 days, no refunds. Guest checkout is fine."
    )
    items = [point("confirmed", "deliverable", "e-commerce site")]
    r = await review_of(text, fake("website", "Store", items), settings)
    store = {"catalogue", "stock", "payment-methods", "payment-provider", "shipping", "returns", "checkout"}
    assert not store & decisions(r)


# --- Diverse requests: the same rules hold ---------------------------------------------------------


async def test_a_portfolio_site_gets_no_store_or_tool_questions(settings):
    text = "I need a simple portfolio website to show my photography. Pages: home, gallery and contact."
    items = [
        point("confirmed", "deliverable", "portfolio website"),
        point("unclear", "style", "simple"),
        point("confirmed", "pages", "home, gallery and contact", "S2"),
    ]
    r = await review_of(text, fake("website", "Portfolio", items), settings)
    assert not decisions(r)  # nothing in the request brings follow-ups
    users = [q for q in r.questions if q.blocks == ["users"]]
    assert all(q.priority == "refinement" for q in users)  # a generic audience question waits
    assert not [q for q in r.questions if q.blocks == ["pages"]]  # answered


async def test_a_logo_request_asks_design_questions_not_website_ones(settings):
    text = "Need a logo design for my tea brand, something classic. By next Friday."
    items = [
        point("confirmed", "deliverable", "logo design for my tea brand"),
        point("unclear", "style", "something classic"),
    ]
    r = await review_of(text, fake("design", "Tea logo", items), settings, "design")
    assert {"design-files", "usage-rights"} <= decisions(r)
    words = " ".join(q.text.lower() for q in r.questions)
    assert "page" not in words and "screen" not in words and "android" not in words  # not a website or an app


async def test_a_dashboard_asks_where_the_data_comes_from_without_naming_tools(settings):
    text = "We need an admin dashboard to see our daily sales."
    items = [point("confirmed", "deliverable", "admin dashboard")]
    r = await review_of(text, fake("app", "Sales dashboard", items), settings)  # the TOOLS check runs inside
    assert "data-source" in decisions(r)
    by_id = {i.id: i for i in r.items}
    src = next(q for q in r.questions if q.item_id in by_id and by_id[q.item_id].decision == "data-source")
    assert src.kind == "technical" and src.evidence


async def test_a_dashboard_from_a_named_sheet_does_not_ask_again(settings):
    text = "Build a dashboard that reads our Google Sheet of orders and updates daily."
    items = [point("confirmed", "deliverable", "dashboard")]
    r = await review_of(text, fake("app", "Orders dashboard", items), settings)
    assert not {"data-source", "data-refresh"} & decisions(r)  # both answered by the client


async def test_a_coaching_app_asks_login_and_notification_decisions(settings):
    text = "App for my coaching centre. Students should log in, view attendance and receive notifications."
    items = [
        point("confirmed", "deliverable", "App for my coaching centre"),
        point("confirmed", "features", "log in", "S2"),
        point("confirmed", "features", "view attendance", "S2"),
        point("confirmed", "features", "receive notifications", "S2"),
    ]
    r = await review_of(text, fake("app", "Coaching app", items), settings)
    assert {"login-method", "roles", "notify-channel"} <= decisions(r)
    assert not {"payment-provider", "shipping"} & decisions(r)


async def test_a_hinglish_store_request_is_understood(settings):
    text = "Mujhe kapdon ka online store chahiye. Customers UPI se payment kar sake. Jaldi chahiye."
    items = [
        point("confirmed", "deliverable", "online store"),
        point("unclear", "deadline", "Jaldi chahiye", "S3"),
    ]
    r = await review_of(text, fake("website", "Kapde store", items), settings)
    asked = decisions(r)
    assert {"payment-provider", "shipping", "returns"} <= asked
    assert "payment-methods" not in asked  # "UPI" answers it


async def test_when_the_ai_is_down_the_partial_review_follows_the_same_rules(settings):
    from app.llm.provider import LLMError

    r = await review_of(CLOTHES, FakeProvider(extractor=LLMError("down")), settings)
    assert r.mode == "partial"
    assert {"payment-provider", "shipping", "returns", "checkout"} <= decisions(r)


# --- The AI only rewords; code keeps it on topic ---------------------------------------------------


async def test_ai_wording_that_brings_up_tools_or_repeats_a_question_is_rejected(settings):
    def clarifier(model, user_input):
        ids = re.findall(r'"item_id":\s*"([^"]+)"', user_input)
        return {
            "questions": [
                # drifts into tools the client never mentioned
                {"item_id": ids[0], "text": "Do you track orders in Excel or an existing system?", "options": []},
                # repeats the first question's wording for another point
                *[
                    {"item_id": i, "text": "Do you track orders in Excel or an existing system?", "options": []}
                    for i in ids[1:2]
                ],
            ]
        }

    r = await review_of(CLOTHES, fake("website", "Clothing store", CLOTHES_ITEMS, clarifier=clarifier), settings)
    assert not [q for q in r.questions if "excel" in q.text.lower()]  # template kept for both


def test_ai_wording_is_never_used_for_a_standard_or_follow_up_decision():
    from app.schemas import Item

    items = [
        Item(id="m-budget", label="missing", category="budget", title="Budget"),
        Item(id="f-x", label="missing", category="features", title="Payments", decision="payment-provider"),
    ]
    drafted = [Drafted(item_id="m-budget", text="Is there an integration budget for your CRM?", options=[])]
    qs = build_questions(items, drafted)
    assert all("crm" not in q.text.lower() for q in qs)


def test_ai_wording_of_a_merged_question_must_keep_every_word_it_asks_about():
    from app.schemas import Item

    items = [
        Item(id="s1", label="unclear", category="style", title="Style", quote="modern", sentence_ids=["S1"]),
        Item(id="s2", label="unclear", category="style", title="Style", quote="simple", sentence_ids=["S1"]),
    ]
    dropped = [Drafted(item_id="s1", text="What does “modern” look like to you?", options=[])]
    kept = [Drafted(item_id="s1", text="What do “modern” and “simple” look like to you?", options=[])]
    assert "simple" in build_questions(items, dropped)[0].text  # template kept: the AI forgot "simple"
    assert build_questions(items, kept)[0].text == "What do “modern” and “simple” look like to you?"

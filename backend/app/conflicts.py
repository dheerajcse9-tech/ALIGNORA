"""Conflict records (M1c): two statements in the request that can't both be true.

The three labels stay as they are (Confirmed / Unclear / Missing). A conflict is a separate record that links the
statements, quotes both, explains the clash in plain words and asks ONE question. Nothing here picks a winner.

Where conflicts come from:
- CODE rules (certainty "verified": the clash is proven by the words themselves):
    budget    two different amounts ("Budget around 50k" · "can't go above 40k")
    timeline  two different deadlines ("in 6 weeks" · "in 2 months")
    platform  "Android only" · "iPhone too"
    functional a feature asked for and also ruled out ("online payments" · "should not be able to pay on the website")
- The AI (certainty "potential": a possible clash the AI noticed; code only checks both quotes really exist).
  It costs no extra AI call: the extractor lists them in the same answer.

What is NOT a conflict:
- an explicit exception or phase ("no online payment for bulk orders", "first version in 2 weeks");
- a maybe ("might need an app later"); a range in one sentence ("10k to 15k");
- a sentence that gives orders to the AI (NFR-8);
- shop money and customer rules in a store ("free shipping above ₹1,499", "returns within 7 days"): they are
  prices and policies of the client's business, not the project's budget or deadline (Round 2 bug, fixed 11 Dec).
A later "actually / instead" turns the record into type "scope_change": it may be an intentional change, and the
question asks the client to confirm it rather than assuming the later message wins.

Every point linked to an open conflict is Unclear (with a note naming the other statement), so a contradicted
statement is never shown as Confirmed. Resolving or dismissing a conflict is done by the user and recorded in its
history; an AI suggestion never resolves one.
"""

import re
from datetime import UTC, datetime
from typing import Any

from .categories import LABEL
from .referee import check_quote, find_span
from .schemas import Category, Conflict, ConflictEvent, ConflictType, Evidence, Item, Sentence

# ---------- shared words ----------
NEGATION = re.compile(r"\b(no|not|don'?t|do not|doesn'?t|does not|without|never|nahi|nahin|mat)\b[^.]{0,40}$", re.I)
HEDGE = re.compile(r"\b(might|maybe|perhaps|possibly|in (the )?future|later on|someday|shayad|baad mein)\b", re.I)
EXCEPTION = re.compile(
    r"\b(except|unless|apart from|other than|only (for|in|on|when|if)|for now|at first|initially|"
    r"first (version|phase)|phase \d|later|for (bulk|wholesale|corporate|offline|cash|walk-?in)\b|"
    # "don't need to log in" makes it optional, it doesn't forbid it
    r"(don'?t|doesn'?t|do not|does not|no) (need|have) to|not (required|necessary|mandatory)|optional)",
    re.I,
)
CHANGE = re.compile(
    r"\b(actually|instead|change of plan|changed my mind|scratch that|on second thought|rather|"
    r"now we (want|need)|forget (the|what|about))\b",
    re.I,
)

# ---------- budget ----------
AMOUNT = re.compile(
    r"(?:₹\s*|\brs\.?\s*|\binr\s*)?\b(\d+(?:[.,]\d+)*)\s*(k|thousand|lakhs?|lacs?|l)?\b(?!\s*(?:%|weeks?|days?|"
    r"months?|years?|hours?|pages?|screens?|products?|items?|people|users|members|students|videos?|reels?|posts?))",
    re.I,
)
# Words that say an amount is what the client will spend ON THIS PROJECT. A bare "₹" or "price" is not enough:
# a store request is full of product prices and shipping fees.
BUDGET_WORDS = re.compile(
    r"\b(budget|cost|costs|spend|afford|go above|go beyond|go up to|max(imum)?|invest|quote|quotation|total|"
    r"(can|could|will|would|ready to|willing to|able to) pay|pay (you|up to|around|about|max)|paying (you|around)|"
    # "25,000 rupees for this website"
    r"for (the|this|my|our) (whole |full )?(website|site|app|project|work|job|design|logo|store|portal))\b",
    re.I,
)
# Money of the client's business, not of the project: shipping fees, free-delivery thresholds, product prices.
SHOP_MONEY = re.compile(
    r"\b(shipping|courier|delivery (charges?|fees?)|free (above|over|for orders|delivery|shipping)|orders? (above|"
    r"over|below|under)|discount|% off|mrp|cash ?back|per (item|order|product|piece|plate|kg|person|ticket)|"
    r"tickets?|entry fee|registration fee|selling price|prices? (of|for|start|range)|products? (cost|costs|priced))\b",
    re.I,
)
BUDGET_NOT = re.compile(
    r"\b(per|each|monthly|a month|per month|advance|deposit|extra|additional|maintenance|yearly|annual|"
    r"hosting|domain)\b|\bbetween\b|"
    # a range ("20-30k", "20,000 to 30,000"): not one budget. "up to 60,000" IS one (a ceiling), so plain "to" is fine.
    r"\d[\d,.]*\s*(?:k|thousand|lakhs?)?\s*(?:-|–|to)\s*(?:₹\s*|rs\.?\s*)?\d",
    re.I,
)

# ---------- timeline ----------
NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "ten": 10, "twelve": 12,
}  # fmt: skip
DURATION = re.compile(r"\b(\d+|one|two|three|four|five|six|seven|eight|ten|twelve)\s*(days?|weeks?|months?)\b", re.I)
MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec"
DATE = re.compile(
    rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+({MONTHS})[a-z]*\b|\b({MONTHS})[a-z]*\s+(\d{{1,2}})(?:st|nd|rd|th)?\b", re.I
)
DEADLINE_WORDS = re.compile(
    r"\b(launch|live|deliver(ed|y)?|ready|deadline|by|within|in|before|finish(ed)?|complete(d)?|need it|done)\b", re.I
)
TIMELINE_NOT = re.compile(
    r"\b(first version|phase|demo|mvp|prototype|beta|milestone|draft|testing|each|per|every|maintenance|support|"
    r"warranty|after|ago|old|since|for the last)\b"
    # the client handing something over ("I will send the photos by 5 January") is not the project deadline
    r"|\b(i|we)\s*(?:'ll|’ll|will|can|shall)?\s+(?:send|share|give|provide|hand over|email|upload)\b",
    re.I,
)
# Periods in the client's business rules ("customers can return within 7 days", "orders delivered in 2 days"):
# promises to THEIR customers, not the date this project is due.
CUSTOMER_RULE = re.compile(
    r"\b(returns?|refunds?|exchanges?|replacements?|cancell?ations?|cancel|dispatch(ed)?|ship(s|ped|ping)?|courier|"
    r"warranty|guarantee|trial|validity|valid for|expires?|membership|subscription|"
    r"(orders?|parcels?|deliveries) (are |will be |get )?(delivered|reach|arrive)|"
    r"(customers?|buyers?|members?|students?|patients?|guests?|users?) (can|could|should|will|must|may|get))\b",
    re.I,
)

# ---------- platform ----------
ONLY = re.compile(
    r"\b(android|ios|iphone|web(?:site)?)\s+only\b|\bonly\s+(?:on\s+|for\s+)?(?:an?\s+|the\s+)?(android|ios|iphone|"
    r"web(?:site)?)\b|\bjust\s+(?:an?\s+)?(android|ios|iphone)\b|"
    # "it only needs to work on Android", "only runs on iPhone"
    r"\bonly\s+(?:(?:needs?|has|have|wants?|should|must)\s+to\s+)?(?:work|works|run|runs|be)\s+(?:on|for)\s+"
    r"(?:an?\s+|the\s+)?(android|ios|iphone|web(?:site)?)\b",
    re.I,
)
PLATFORM = re.compile(r"\b(android|ios|iphone|ipad|apple)\b", re.I)
PLATFORM_WORDS = re.compile(r"\b(work|run|available|support|launch|publish|also|need|want)\b", re.I)
_FAMILY = {"android": "android", "ios": "ios", "iphone": "ios", "ipad": "ios", "apple": "ios", "web": "web"}

# ---------- features (asked for vs ruled out) ----------
FEATURES: dict[str, str] = {
    "online payments": r"\bonline\s+payments?\b|\bpay(?:ing)?\s+(?:online|(?:on|through|via|in|inside)\s+"
    r"(?:the\s+|our\s+)?(?:website|site|app|store))\b|\bpayment\s+gateway\b"
    r"|\b(?:accept|take)\s+(?:online\s+)?payments?\b|\b(?:upi|card)\s+payments?\b",
    "user accounts and login": r"\blog ?in\b|\blogins?\b|\bsign ?(?:in|up)\b|\buser accounts?\b",
    "home delivery": r"\b(?:home|food|order|doorstep)\s+deliver(?:y|ies)\b|\bshipping\b",
    "chat": r"\bchat\b|\bmessaging\b",
    "notifications": r"\bnotifications?\b|\balerts?\b|\breminders?\b",
    "bookings": r"\bbookings?\b|\bbook\s+(?:a|an|the)\s+\w+|\bappointments?\b",
}

TYPES: tuple[ConflictType, ...] = (
    "functional", "scope", "platform", "budget", "timeline", "quality", "stakeholder", "scope_change",
)  # fmt: skip
TOPIC: dict[str, list[Category]] = {
    "budget": ["budget", "payment"],
    "timeline": ["deadline"],
    "platform": ["platform", "deliverable"],
    "functional": ["features"],
    "scope": ["features", "pages", "deliverable"],
    "quality": ["style", "done", "constraints"],
    "stakeholder": ["responsibilities", "users", "done"],
    # A change of plan: the scope points written with the new plan (the page names after
    # "Actually 6 pages: Home, About…") belong to it. Only on the later side (see _link).
    "scope_change": ["features", "pages", "deliverable"],
}
TYPE_NAME = {
    "functional": "Feature",
    "scope": "Scope",
    "platform": "Platform",
    "budget": "Budget",
    "timeline": "Deadline",
    "quality": "Quality",
    "stakeholder": "Who decides",
    "scope_change": "Change of plan",
}


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def _money(number: str, unit: str | None) -> float | None:
    try:
        value = float(number.replace(",", ""))
    except ValueError:
        return None
    unit = (unit or "").lower()
    if unit in ("k", "thousand"):
        value *= 1_000
    elif unit.startswith(("lakh", "lac")) or unit == "l":
        value *= 100_000
    return value


def _widen(text: str, start: int, end: int, words: re.Pattern[str], reach: int = 30) -> str:
    """The amount or date with the words that say what it is ("Budget around 50k", "Launch in 6 weeks")."""
    first = next((m.start() for m in words.finditer(text) if start - reach <= m.start() < start), start)
    return text[first:end].strip()


def _amounts(s: Sentence) -> list[tuple[float, str]]:
    if not BUDGET_WORDS.search(s.text) or BUDGET_NOT.search(s.text) or SHOP_MONEY.search(s.text):
        return []
    found = []
    for m in AMOUNT.finditer(s.text):
        has_marker = bool(m.group(2)) or m.group(0).strip().lower().startswith(("₹", "rs", "inr"))
        value = _money(m.group(1), m.group(2))
        if value and (has_marker or value >= 500):
            found.append((value, _widen(s.text, m.start(), m.end(), BUDGET_WORDS)))
    return found


def _deadlines(s: Sentence) -> list[tuple[str, str]]:
    if not DEADLINE_WORDS.search(s.text) or TIMELINE_NOT.search(s.text) or CUSTOMER_RULE.search(s.text):
        return []
    out = []
    for m in DURATION.finditer(s.text):
        n = NUMBER_WORDS.get(m.group(1).lower()) or int(m.group(1))
        unit = m.group(2).lower().rstrip("s")
        days = n * {"day": 1, "week": 7, "month": 30}[unit]
        out.append((f"{days}d", _widen(s.text, m.start(), m.end(), DEADLINE_WORDS, 20)))
    for m in DATE.finditer(s.text):
        day, month = (m.group(1), m.group(2)) if m.group(1) else (m.group(4), m.group(3))
        out.append((f"{int(day)}-{month.lower()[:3]}", _widen(s.text, m.start(), m.end(), DEADLINE_WORDS, 20)))
    return out


class _Builder:
    def __init__(self, sentences: list[Sentence]):
        self.sentences = sentences
        self.order = {s.id: n for n, s in enumerate(sentences)}
        self.found: list[Conflict] = []

    def add(self, kind: ConflictType, a: Evidence, b: Evidence, explanation: str, by: str) -> None:
        if a.sentence_id == b.sentence_id and a.quote.lower() == b.quote.lower():
            return
        pair = {a.sentence_id, b.sentence_id}
        if any({e.sentence_id for e in c.evidence} == pair for c in self.found):
            return  # one record per pair of statements (code rules come first, so they win over the AI)
        first, later = sorted((a, b), key=lambda e: self.order.get(e.sentence_id, 0))
        later_text = next(s.text for s in self.sentences if s.id == later.sentence_id)
        if CHANGE.search(later_text) and first.sentence_id != later.sentence_id:
            kind = "scope_change"
            explanation += " The later message may be an intentional change, so the client should confirm it."
        self.found.append(
            Conflict(
                id=f"k{len(self.found) + 1}",
                type=kind,
                certainty="verified" if by == "code" else "potential",
                found_by="code" if by == "code" else "ai",
                evidence=[first, later],
                explanation=explanation,
                question=_question(kind, first.quote, later.quote),
                options=_options(kind, first.quote, later.quote),
                history=[ConflictEvent(at=_now(), action="found", by="code" if by == "code" else "ai")],
            )
        )


def _short(q: str, n: int = 36) -> str:
    return q if len(q) <= n else q[: n - 1].rstrip() + "…"


def _question(kind: ConflictType, a: str, b: str) -> str:
    if kind == "scope_change":
        return f"Earlier you said “{a}”, and later “{b}”. Should I go with the later one?"
    ask = {
        "budget": "Which budget should I plan for?",
        "timeline": "Which deadline is right?",
        "platform": "Which platforms do you need?",
        "functional": "Which one is right?",
    }.get(kind, "Which one is right?")
    return f"You said “{a}” and also “{b}”. {ask}"


def _options(kind: ConflictType, a: str, b: str) -> list[str]:
    if kind == "scope_change":
        return ["Yes, the later one", "No, the earlier one", "Both"]
    if kind == "functional":
        return [_short(a), _short(b), "Only in some cases"]
    if kind == "platform":
        return [_short(a), _short(b), "Both"]
    return [_short(a), _short(b)]


def _code_rules(sentences: list[Sentence], skip: set[str] | frozenset[str], b: _Builder) -> None:
    usable = [s for s in sentences if s.id not in skip and not HEDGE.search(s.text)]

    # budget
    money = [(s, a) for s in usable for a in _amounts(s)]
    for i, (s1, (v1, q1)) in enumerate(money):
        for s2, (v2, q2) in money[i + 1 :]:
            if s1.id != s2.id and v1 != v2:
                b.add("budget", Evidence(quote=q1, sentence_id=s1.id), Evidence(quote=q2, sentence_id=s2.id),
                      f"Two different budgets: “{q1}” and “{q2}”.", "code")  # fmt: skip

    # timeline
    dates = [(s, d) for s in usable for d in _deadlines(s)]
    for i, (s1, (v1, q1)) in enumerate(dates):
        for s2, (v2, q2) in dates[i + 1 :]:
            if s1.id != s2.id and v1 != v2:
                b.add("timeline", Evidence(quote=q1, sentence_id=s1.id), Evidence(quote=q2, sentence_id=s2.id),
                      f"Two different deadlines: “{q1}” and “{q2}”.", "code")  # fmt: skip

    # platform: "Android only" and another platform elsewhere
    for s1 in usable:
        for m in ONLY.finditer(s1.text):
            only = _FAMILY[(next(g for g in m.groups() if g)).lower().replace("website", "web")]
            for s2 in usable:
                if s2.id == s1.id:
                    continue
                others = [
                    p for p in PLATFORM.finditer(s2.text) if _FAMILY[p.group(1).lower()] != only
                    and not NEGATION.search(s2.text[: p.start()])
                ]  # fmt: skip
                # Quote the mention that says what is needed ("must work on iPhone"), not a passing "use iPhone".
                said = [_widen(s2.text, p.start(), p.end(), PLATFORM_WORDS, 20) for p in others]
                wide = [w for w, p in zip(said, others, strict=True) if len(w) > len(p.group(0))]
                words = (wide or said or [""])[0]
                if words:
                    b.add("platform", Evidence(quote=m.group(0), sentence_id=s1.id),
                          Evidence(quote=words, sentence_id=s2.id),
                          f"“{m.group(0)}” rules out other platforms, but the client also mentions “{words}”.",
                          "code")  # fmt: skip

    # functional: asked for in one sentence, ruled out in another
    for name, pattern in FEATURES.items():
        rx = re.compile(pattern, re.I)
        yes, no = [], []
        for s in usable:
            for m in rx.finditer(s.text):
                (no if NEGATION.search(s.text[: m.start()]) else yes).append((s, m))
        for s1, m1 in yes[:1]:
            for s2, m2 in no[:1]:
                if s1.id == s2.id or EXCEPTION.search(s2.text) or EXCEPTION.search(s1.text):
                    continue  # an explicit exception or a phase is not a contradiction
                neg = NEGATION.search(s2.text[: m2.start()])
                ruled_out = s2.text[neg.start() : m2.end()] if neg else m2.group(0)
                asked = Evidence(quote=m1.group(0), sentence_id=s1.id)
                why = f"The client asks for {name} (“{m1.group(0)}”) but also seems to rule it out."
                b.add("functional", asked, Evidence(quote=ruled_out, sentence_id=s2.id), why, "code")


def _business_rule(kind: str, sides: list[Evidence], sentences: list[Sentence]) -> bool:
    """An AI "budget" or "deadline" clash that rests on a shop price or a customer rule: not about the project."""
    rule = {"budget": SHOP_MONEY, "timeline": CUSTOMER_RULE}.get(kind)
    text = {s.id: s.text for s in sentences}
    return bool(rule and any(rule.search(text.get(e.sentence_id, "")) for e in sides))


def _ai_conflicts(
    raw: list[dict[str, Any]], sentences: list[Sentence], skip: set[str] | frozenset[str], b: _Builder
) -> int:
    """The AI's suggested clashes: kept only if both quotes are found in the request. Returns how many were dropped."""
    dropped = 0
    for c in raw[:10]:
        kind = c.get("type") if c.get("type") in TYPES else "scope"
        sides = []
        for side in (c.get("a"), c.get("b")):
            side = side if isinstance(side, dict) else {}
            check = check_quote(str(side.get("quote") or ""), str(side.get("sentence_id") or ""), sentences)
            if check and check.sentence_id not in skip:
                sides.append(Evidence(quote=check.exact, sentence_id=check.sentence_id))
        if len(sides) != 2 or sides[0] == sides[1] or _business_rule(kind, sides, sentences):
            dropped += 1
            continue
        why = " ".join(str(c.get("explanation") or "").split())[:200]
        why = why or f"“{sides[0].quote}” and “{sides[1].quote}” may not both be true."
        b.add(kind, sides[0], sides[1], f"Possible clash: {why}", "ai")
    return dropped


def find_conflicts(
    sentences: list[Sentence],
    items: list[Item],
    ai_raw: list[dict[str, Any]] | None = None,
    skip: set[str] | frozenset[str] = frozenset(),
) -> list[Conflict]:
    b = _Builder(sentences)
    _code_rules(sentences, skip, b)
    _ai_conflicts(ai_raw or [], sentences, skip, b)
    return [_link(c, items, sentences) for c in b.found]


def _link(c: Conflict, items: list[Item], sentences: list[Sentence]) -> Conflict:
    """The points each side of the conflict is about: their quote overlaps it, or same sentence and topic."""
    text = {s.id: s.text for s in sentences}
    linked = []
    for item in items:
        if item.label == "missing" or not item.quote or not item.sentence_ids:
            continue
        sid = item.sentence_ids[0]
        for n, e in enumerate(c.evidence):
            if e.sentence_id != sid:
                continue
            a, bb = find_span(text[sid], item.quote), find_span(text[sid], e.quote)
            overlap = a and bb and a[0] < bb[1] and bb[0] < a[1]
            # In a change of plan, the first statement keeps its other points ("I need a website…");
            # only the new plan's sentence brings its scope points with it.
            on_topic = item.category in TOPIC.get(c.type, []) and (c.type != "scope_change" or n == len(c.evidence) - 1)
            if overlap or on_topic:
                linked.append(item.id)
                break
    return c.model_copy(update={"item_ids": linked})


def mark_items(items: list[Item], conflicts: list[Conflict]) -> list[Item]:
    """A point that is part of an open conflict can't be Confirmed: it becomes Unclear, quote kept."""
    out = []
    for item in items:
        c = next((c for c in conflicts if c.status == "open" and item.id in c.item_ids), None)
        if c and item.label == "confirmed":
            other = next((e for e in c.evidence if e.quote.lower() not in (item.quote or "").lower()), c.evidence[-1])
            item = item.model_copy(
                update={
                    "label": "unclear",
                    "title": f"{LABEL[item.category]}: “{item.quote}”",
                    "note": f"Conflicts with “{other.quote}” ({other.sentence_id}). Ask the client which is right.",
                }
            )
        out.append(item)
    return out

"""Atomic requirements (M1b): one point per independently testable feature.

The extractor prompt already asks the AI for one item per feature. This is the CODE safety net for the clearest
case it sometimes misses: a list of actions in one quote, e.g.
  "Students should log in, view attendance, download assignments and receive notifications"
  → "log in" · "view attendance" · "download assignments" · "receive notifications"

It is deliberately narrow, so it never makes meaningless fragments:
- only Features points; pages, options and everything else stay whole;
- every part must start with an action word (log in, view, download, book, pay…) and have at least two words,
  so a shared object stays one point ("add, edit and delete products");
- "or" never splits (alternatives or options of ONE decision: "UPI, card or cash", "login or OTP");
- fixed pairs never split ("terms and conditions", "drag and drop");
- a part the client rules out ("but no chat") becomes its own point titled "Not included: chat".

Each new point keeps the client's exact words (found in the sentence by the Code Referee's matcher), its sentence id,
its label, and `part_of`: the whole phrase it came from. A part already covered by another point is not repeated.
"""

import re

from .categories import LABEL
from .referee import find_span
from .schemas import Item, Sentence

ACTIONS = {
    # Common feature verbs in client requests. A part must start with one of these (after "should", "can"…).
    "access", "add", "apply", "approve", "attach", "book", "browse", "buy", "call", "cancel", "change", "chat",
    "check", "choose", "comment", "compare", "contact", "create", "delete", "download", "edit", "enter", "export",
    "fill", "filter", "find", "follow", "generate", "get", "give", "import", "invite", "join", "leave", "like",
    "list", "log", "login", "manage", "mark", "message", "order", "pay", "pick", "place", "post", "print", "rate",
    "read", "receive", "record", "register", "remove", "rent", "reply", "report", "request", "reschedule", "reserve",
    "reset", "review", "save", "scan", "schedule", "search", "see", "select", "sell", "send", "set", "share", "show",
    "sign", "signup", "sort", "start", "stream", "submit", "subscribe", "take", "track", "update", "upload", "use",
    "verify", "view", "vote", "watch", "write",
}  # fmt: skip
FIXED_PAIRS = re.compile(
    r"\b(terms and conditions|drag and drop|black and white|pros and cons|questions and answers|q ?& ?a|"
    r"buy and sell|log in and out|sign in and out|login and logout|step by step|back and forth)\b",
    re.I,
)
NEGATION = re.compile(r"^(?:but\s+)?(?:no|not|without|never|don'?t|do not|dont|nahi|nahin)\b\s*", re.I)
# Who + "should / can / must / be able to" at the start of the list: dropped from the title, not from the source.
LEAD = re.compile(
    r"^(?:(?:the\s+|our\s+|my\s+)?(?:students?|users?|customers?|clients?|members?|people|visitors?|parents?|"
    r"teachers?|admins?|staff|buyers?|patients?|they|we|i|you|everyone)\s+)?"
    r"(?:(?:should|must|can|could|will|would|shall|need to|needs to|want to|wants to|have to|has to)\s+)?"
    r"(?:also\s+)?(?:be\s+able\s+to\s+)?",
    re.I,
)
SPLIT = re.compile(r"\s*,\s*(?:and\s+|&\s+|but\s+)?|\s+(?:and|&|as well as|plus|but)\s+", re.I)


def _core(part: str) -> str:
    return LEAD.sub("", part.strip(" .;:!")).strip()


def split_parts(quote: str) -> list[tuple[str, bool]] | None:
    """The quote's parts as (words to quote, ruled out?) or None when it is not a clear list of actions."""
    if " or " in f" {quote.lower()} " or FIXED_PAIRS.search(quote):
        return None
    raw = [p.strip(" .;:!") for p in SPLIT.split(quote) if p and p.strip(" .;:!")]
    if len(raw) < 2:
        return None
    parts: list[tuple[str, bool]] = []
    for n, p in enumerate(raw):
        negated = bool(NEGATION.match(p))
        core = NEGATION.sub("", p).strip() if negated else _core(p)
        words = core.split()
        if negated:
            if not words:
                return None
            parts.append((p, True))
            continue
        if len(words) < 2 and words[:1] != ["login"]:
            return None  # "add, edit and delete products": a shared object, one point
        if words[0].lower() not in ACTIONS:
            return None  # not an action list ("Home, About and Contact pages", "a logo and colours")
        # The quote keeps who does it ("admins can see bookings"); the first part's "Students should" is shared
        # by the whole list, so that one quotes just the action.
        parts.append((core if n == 0 else p, False))
    return parts


def _title(words: str, negated: bool) -> str:
    if negated:
        return f"Not included: {NEGATION.sub('', words).strip()}"
    core = _core(words)
    return core[:1].upper() + core[1:]


def _covered(span: tuple[int, int], sid: str, others: list[Item], sentences: dict[str, str]) -> bool:
    for o in others:
        if o.category != "features" or not o.quote or sid not in o.sentence_ids:
            continue
        other = find_span(sentences[sid], o.quote)
        if other and span[0] < other[1] and other[0] < span[1]:
            return True
    return False


def split_compound(items: list[Item], sentences: list[Sentence], new_id) -> list[Item]:
    """Replace each Features point that is a clear list of actions by one point per action."""
    text = {s.id: s.text for s in sentences}
    out: list[Item] = []
    for n, item in enumerate(items):
        parts = (
            split_parts(item.quote)
            if item.category == "features" and item.quote and item.sentence_ids and item.source == "client"
            else None
        )
        sid = item.sentence_ids[0] if item.sentence_ids else ""
        if not parts or sid not in text:
            out.append(item)
            continue
        others = out + items[n + 1 :]
        children: list[Item] = []
        for words, negated in parts:
            span = find_span(text[sid], words)
            if span is None or _covered(span, sid, others + children, text):
                continue
            exact = text[sid][span[0] : span[1]]
            title = f"{LABEL['features']}: “{exact}”" if item.label == "unclear" else _title(exact, negated)
            children.append(
                item.model_copy(
                    update={
                        "id": new_id(),
                        "quote": exact,
                        "title": title,
                        "part_of": item.quote,
                    }
                )
            )
        out.extend(children or [item])
    return out

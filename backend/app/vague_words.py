"""Vague words (FR-14 rules part). A vague word makes a point Unclear and offers tick-box options.

Includes common Hinglish (deck slide 8: "simple sa", "jaldi"), widened for Hinglish mode (FR-18, 12 Dec).
Clear Hinglish dates ("kal tak", "2 din me") are NOT vague and are left out.
Patterns are matched as whole words, case-insensitive. Words that are often NOT vague
("fast loading", "small business") are left out on purpose, to avoid false alarms.
"""

import re
from dataclasses import dataclass

from .schemas import Category

DEADLINE = ["Within 1 week", "2–3 weeks", "Within a month"]
BUDGET = ["Under ₹10k", "₹10k–25k", "Above ₹25k"]
STYLE = ["Minimal", "Animations", "Dark mode", "Other"]


@dataclass(frozen=True)
class Vague:
    pattern: str
    category: Category
    options: tuple[str, ...]


VAGUE: list[Vague] = [
    # style
    Vague(r"modern", "style", tuple(STYLE)),
    Vague(r"professional(?:-looking)?", "style", ("Clean, minimal", "Corporate", "Bold and colourful", "Other")),
    Vague(r"attractive|beautiful|stylish|sleek|premium|fancy|eye[- ]catching|trendy", "style", tuple(STYLE)),
    Vague(r"clean look|clean design", "style", tuple(STYLE)),
    Vague(
        r"achha sa|accha sa|acha sa|badhiya|mast|ekdum mast|sundar(?: sa)?|khoobsurat|jhakaas|zabardast|dhansu"
        r"|dhamakedaar|classy|achha dikhe|accha dikhe|acha dikhe",
        "style",
        tuple(STYLE),
    ),
    # deadline
    Vague(r"quickly|asap|urgent(?:ly)?|soon|at the earliest|as early as possible", "deadline", tuple(DEADLINE)),
    Vague(
        r"jaldi se jaldi|jald se jald|jitna jaldi ho sake|jitni jaldi ho sake|ekdum jaldi|jaldi se|jaldi|turant"
        r"|fatafat|abhi ke abhi|time pe",
        "deadline",
        tuple(DEADLINE),
    ),
    # budget
    Vague(
        r"cheap|affordable|low[- ]budget|reasonable(?: price)?|budget[- ]friendly|not too expensive",
        "budget",
        tuple(BUDGET),
    ),
    Vague(
        r"sasta sa|sasta|kam budget|kam paise|kam paison|kam kharch[ae]?|kam rate|mehenga nahi|mehnga nahi"
        r"|theek thaak rate|thik thak rate|reasonable rate",
        "budget",
        tuple(BUDGET),
    ),
    # scope
    Vague(
        r"simple sa|simple|basic|chhota sa|basic sa|normal sa|seedha sa|simple type",
        "features",
        ("Only information pages", "A few key features", "Simple design, full features"),
    ),
    Vague(
        r"some pages|few pages|a few pages|couple of pages|kuch pages|thode pages",
        "pages",
        ("1–3 pages", "4–6 pages", "7+ pages"),
    ),
    Vague(
        r"etc\.?|and so on|and all|and more|wagaira|vagaira|wagera|vagera|sab kuch|aur bhi bahut kuch", "features", ()
    ),
    Vague(r"user[- ]friendly|easy to use", "features", ("Simple navigation", "Works well on phones", "Other")),
    # users
    Vague(
        r"scalable|lots of users|many users|lakhs of users|bahut (?:saare )?log|lakhon log|hazaron log|bahut users",
        "users",
        ("Under 500", "500–5,000", "Over 5,000"),
    ),
]

_COMPILED = [(re.compile(rf"(?<![\w])(?:{v.pattern})(?![\w])", re.IGNORECASE), v) for v in VAGUE]


@dataclass(frozen=True)
class Hit:
    text: str  # exact words as written
    start: int
    end: int
    vague: Vague


def find_vague(text: str) -> list[Hit]:
    """All vague words in a text, longest first when two overlap."""
    hits: list[Hit] = []
    for rx, v in _COMPILED:
        for m in rx.finditer(text):
            hits.append(Hit(m.group(0), m.start(), m.end(), v))
    hits.sort(key=lambda h: (h.start, -(h.end - h.start)))
    kept: list[Hit] = []
    for h in hits:
        if not kept or h.start >= kept[-1].end:
            kept.append(h)
    return kept

"""FR-37: design examples the client shared ("make my website like this" + a screenshot of another site).

An AI looked at the screenshot (only when the user asked, see intake.py) and described it: what the page is, its
sections, its look and what a visitor can use. That description helps the extractor understand "this", but it is
ALIGNORA's description, never the client's words:
- it reaches the extractor in its own block after the client's message, and quotes must still come from the message
  (the referee drops anything else);
- a point that only says "like this" can't be Confirmed: which parts of the example the client wants is not settled;
- code adds one question per example, so the client says what "like this" means (look, layout or features).
"""

import re
from collections.abc import Sequence

from .preprocess import mask_contacts
from .schemas import DesignRef, Evidence, Item, Question, Sentence

# The client points at an example: "like this", "similar to this", "same as this", "is jaisa", "aisa hi".
POINTER = re.compile(
    r"\b(?:(?:just |exactly |something |looks? )?like (?:this|these|that|the (?:image|screenshot|photo|picture|"
    r"example|design|attached|one)s?)|similar (?:to )?(?:this|these|that|the (?:image|screenshot|design|example))|"
    r"same (?:as|like) (?:this|these|that|the (?:image|screenshot|design|example))|"
    r"(?:in|with) (?:this|the same) (?:style|design|layout|way)|(?:this|the attached) (?:reference|example|screenshot)|"
    r"(?:is|isi|iske|iss?) (?:jaisa|jaisi|jaise|tarah)|aisa hi|aise hi|waisa hi|ilaa|ilage)\b",
    re.IGNORECASE,
)

POINTER_NOTE = (
    "The client points at an example image here; which parts of it they want (the look, the layout or the "
    "features) is not settled yet. ALIGNORA’s description of the image is not the client’s words."
)

WHY = (
    "“Like this” can mean the colours and style, the order of the sections, or the same features. "
    "Each is a different amount of work and price, so the client should say which."
)

LOOK = "The look (colours, fonts and style)"
LAYOUT = "The layout (the same sections in the same order)"
ALL = "Everything, as close as possible"


def clean(refs: Sequence[DesignRef]) -> list[DesignRef]:
    """Contacts masked, spaces tidied, empty lines and repeats left out. Only these copies are used or returned."""

    def tidy(s: str) -> str:
        return mask_contacts(" ".join(s.split()))

    def tidy_list(items: list[str]) -> list[str]:
        return list(dict.fromkeys(t for t in (tidy(i) for i in items) if t))

    out = []
    for r in refs:
        ref = DesignRef(
            label=r.label,
            what=tidy(r.what),
            sections=tidy_list(r.sections),
            style=tidy_list(r.style),
            elements=tidy_list(r.elements),
            words=mask_contacts(r.words.strip()),
        )
        if ref.what or ref.sections or ref.style or ref.elements:
            out.append(ref)
    return list({r.label: r for r in out}.values())  # one description per image card


def describe(ref: DesignRef) -> str:
    lines = [f"[{ref.label}] {ref.what or 'A design example'}"]
    if ref.sections:
        lines.append("Sections, top to bottom: " + "; ".join(ref.sections))
    if ref.style:
        lines.append("Look: " + "; ".join(ref.style))
    if ref.elements:
        lines.append("Things a visitor can use: " + "; ".join(ref.elements))
    return "\n".join(lines)


def reference_block(refs: Sequence[DesignRef]) -> str:
    """The examples for the extractor, after the client's message. They never add anything that may be quoted."""
    if not refs:
        return ""
    body = "\n\n".join(describe(r) for r in refs)
    return (
        "\n<design_reference>\nThe client also shared these images as examples (for instance “make it like this”). "
        "The descriptions below were written by an AI that looked at the images. They are NOT the client's words: "
        "never quote from them and never mark anything as confirmed because of them. Use them only to understand "
        "what “this” or “like this” in the client's message refers to. Wanting something “like this” does not say "
        "which parts of the example the client wants, so such points are unclear.\n"
        f"{body}\n</design_reference>"
    )


def pointer_in(text: str) -> str | None:
    m = POINTER.search(text)
    return m.group(0) if m else None


def settle_pointers(items: list[Item], refs: Sequence[DesignRef]) -> list[Item]:
    """With an example attached, a Confirmed point whose words only point at it ("like this") becomes Unclear."""
    if not refs:
        return items
    out = []
    for item in items:
        if item.label == "confirmed" and item.quote and pointer_in(item.quote):
            item = item.model_copy(update={"label": "unclear", "note": POINTER_NOTE, "verification": "not_checked"})
        out.append(item)
    return out


def _options(ref: DesignRef) -> list[str]:
    features = [f"The same {e[0].lower()}{e[1:]}" if len(e) > 1 else e for e in ref.elements[:4]]
    return [LOOK, LAYOUT, *features, ALL]


def _pointer_evidence(sentences: Sequence[Sentence], label: str) -> list[Evidence]:
    """The client's own words that point at an example; those next to the image first."""
    found = [(s, m.group(0)) for s in sentences if (m := POINTER.search(s.text))]
    found.sort(key=lambda f: f[0].origin != label)
    return [Evidence(quote=q, sentence_id=s.id) for s, q in found[:1]]


def reference_questions(refs: Sequence[DesignRef], sentences: Sequence[Sentence]) -> list[Question]:
    out = []
    for ref in refs:
        what = ref.what.rstrip(".") or "a design example"
        evidence = _pointer_evidence(sentences, ref.label)
        said = f" The client wrote “{evidence[0].quote}”." if evidence else ""
        out.append(
            Question(
                id="",
                rank=0,
                text=f"You shared an example ({ref.label}: {what[0].lower()}{what[1:]}). What should we take from it?",
                why_it_matters=WHY,
                options=_options(ref),
                blocks=["style", "features"],
                priority="important",
                kind="functional",
                basis="reference",
                evidence=evidence,
                trace=f"The client shared {ref.label} as an example.{said} Which parts they want is not settled.",
            )
        )
    return out


def add_reference_questions(
    questions: list[Question], refs: Sequence[DesignRef], sentences: Sequence[Sentence]
) -> list[Question]:
    """Each example's question goes after the essential ones (deadline, scope…), then everything is renumbered."""
    extra = reference_questions(refs, sentences)
    if not extra:
        return questions
    at = sum(1 for q in questions if q.priority == "essential")
    merged = [*questions[:at], *extra, *questions[at:]]
    return [q.model_copy(update={"id": f"q{n}", "rank": n}) for n, q in enumerate(merged, start=1)]

"""Runs the review pipeline (docs/03-design.md):

preprocess → extractor (Model A) → Code Referee → vague-word rules → gaps
→ [verifier (Model B) ‖ clarifier (Model A)] in parallel → questions ranked by code → brief.

If the extractor fails on both models, a rule-based partial result is returned instead (NFR-3).
"""

import asyncio
import logging
import re
import time

from .agents import extractor, verifier
from .agents import questions as clarifier
from .agents.brief import build_deliverables, build_summary
from .agents.gaps import add_missing, infer_platform
from .categories import LABEL, PRIORITY
from .config import Settings
from .injection import WARNING as INSTRUCTION_WARNING
from .injection import distrust, instruction_sentences
from .llm.provider import LLMError, LLMProvider, call_json
from .preprocess import numbered, preprocess
from .referee import check_quote
from .rules import apply_vague_rules
from .schemas import Item, ProjectType, Review, Sentence

log = logging.getLogger("alignora.pipeline")

PARTIAL_WARNING = (
    "The AI analysis is unavailable right now, so this is a rule-based partial result: "
    "vague words and missing decisions only. Try again in a minute for the full review."
)
VALID_TYPES: tuple[ProjectType, ...] = ("website", "app", "design", "other")


class IdMaker:
    def __init__(self) -> None:
        self.n = 0

    def __call__(self) -> str:
        self.n += 1
        return f"i{self.n}"


def guess_project_type(text: str) -> ProjectType:
    t = text.lower()
    if re.search(r"\b(website|web ?site|landing page|portfolio site|online (?:store|shop)|e-?commerce|web ?shop)\b", t):
        return "website"
    if re.search(r"\b(app|android|ios|iphone|mobile application)\b", t):
        return "app"
    if re.search(r"\b(logo|poster|banner|brochure|design|ui|ux|figma|branding)\b", t):
        return "design"
    return "other"


def _order(items: list[Item], sentences: list[Sentence]) -> list[Item]:
    """Stated items in reading order; Missing items in question priority."""
    pos = {s.id: n for n, s in enumerate(sentences)}
    stated = sorted(
        (i for i in items if i.label != "missing"),
        key=lambda i: pos.get(i.sentence_ids[0], 999) if i.sentence_ids else 999,
    )
    missing = sorted((i for i in items if i.label == "missing"), key=lambda i: PRIORITY.index(i.category))
    return [*stated, *missing]


def partial_review(sentences: list[Sentence], project_type: ProjectType | str, text: str) -> Review:
    ptype = project_type if project_type in VALID_TYPES else guess_project_type(text)
    new_id = IdMaker()
    flagged = instruction_sentences(sentences)
    items = add_missing(distrust(apply_vague_rules([], sentences, new_id), flagged), ptype)
    return Review(
        project_type=ptype,
        project_name="New project",
        summary=build_summary("New project", items),
        sentences=sentences,
        items=_order(items, sentences),
        questions=clarifier.build_questions(items, []),
        deliverables=[],
        mode="partial",
        warnings=[PARTIAL_WARNING] + ([INSTRUCTION_WARNING] if flagged else []),
        instruction_sentences=flagged,
    )


def _sentence_case(text: str) -> str:
    return text[:1].upper() + text[1:] if text else text


def _referee(raw_items: list[dict], sentences: list[Sentence], new_id) -> tuple[list[Item], int]:
    """Keep only items whose quote really exists. Returns (items, rejected count)."""
    items: list[Item] = []
    seen: set[tuple[str, str]] = set()
    rejected = 0
    for raw in raw_items:
        label, category = raw.get("label"), raw.get("category")
        quote, sid = str(raw.get("quote") or ""), str(raw.get("sentence_id") or "")
        title = " ".join(str(raw.get("title") or "").split())[:120]
        if label not in ("confirmed", "unclear") or category not in LABEL or not quote:
            rejected += 1
            continue
        check = check_quote(quote, sid, sentences)
        if check is None:
            rejected += 1  # the AI quoted words that are not in the request: never shown
            continue
        key = (category, check.exact.lower())
        if key in seen:
            continue
        seen.add(key)
        items.append(
            Item(
                id=new_id(),
                label=label,
                category=category,
                # Unclear titles show the client's own words (deck: Style: “modern”), never a guessed meaning.
                title=f"{LABEL[category]}: “{check.exact}”"
                if label == "unclear"
                else _sentence_case(title or LABEL[category]),
                quote=check.exact,
                sentence_ids=[check.sentence_id],
            )
        )
    return items, rejected


def _apply_checks(items: list[Item], out: verifier.VerifierOut) -> list[Item]:
    verdicts = {c.id: c for c in out.checks}
    result: list[Item] = []
    for item in items:
        check = verdicts.get(item.id)
        if item.label == "confirmed" and check is not None:
            if check.verdict == "stated":
                item = item.model_copy(update={"verification": "agreed"})
            else:
                reason = check.reason.strip() or "the text does not clearly state this."
                item = item.model_copy(
                    update={
                        "label": "unclear",
                        "verification": "disagreed",
                        "note": f"A second AI check disagreed: {reason} So it stays Unclear until the client confirms.",
                    }
                )
        result.append(item)
    return result


async def run_review(text: str, project_type: ProjectType | str, provider: LLMProvider, settings: Settings) -> Review:
    start = time.perf_counter()
    sentences = preprocess(text)
    if not sentences:
        raise ValueError("The request has no words to analyse.")
    num = numbered(sentences)
    new_id = IdMaker()
    flagged = instruction_sentences(sentences)  # NFR-8: orders aimed at the AI (checked by code)

    # 1. Extractor (Model A, falls back to Model B)
    try:
        ext, used = await call_json(
            provider,
            [settings.model_a, settings.model_b],
            extractor.INSTRUCTIONS,
            extractor.build_input(num),
            extractor.ExtractorOut,
            max_tokens=6000,  # room for the backup model's reasoning tokens
        )
    except LLMError as e:
        log.warning("extractor failed, returning partial result: %s", e)
        return partial_review(sentences, project_type, num)

    warnings: list[str] = []
    if used != settings.model_a:
        warnings.append("The main model was busy, so the backup model did the extraction.")
    ptype: ProjectType = (
        project_type
        if project_type in VALID_TYPES
        else ext.project_type
        if ext.project_type in VALID_TYPES
        else guess_project_type(num)
    )

    # 2. Code Referee + rules + gaps (deterministic)
    items, rejected = _referee(ext.items, sentences, new_id)
    if rejected:
        warnings.append(
            f"{rejected} suggested point{'s were' if rejected > 1 else ' was'} rejected because "
            "the quote was not found in the request."
        )
    deliverable_names: list[str] = []
    deliverable_quotes = []
    for d in ext.deliverables:
        check = check_quote(str(d.get("quote") or ""), str(d.get("sentence_id", "")), sentences)
        if d.get("text") and check and check.sentence_id not in flagged:
            deliverable_names.append(_sentence_case(" ".join(str(d["text"]).split())[:100]))
            deliverable_quotes.append(check)
    # The model sometimes names a deliverable only in its list. Keep the review consistent with the checklist:
    # a deliverable with a verified quote must not show up as "Missing".
    if not any(i.category == "deliverable" for i in items):
        for name, check in list(zip(deliverable_names, deliverable_quotes, strict=True))[:3]:
            items.append(
                Item(
                    id=new_id(),
                    label="confirmed",
                    category="deliverable",
                    title=name,
                    quote=check.exact,
                    sentence_ids=[check.sentence_id],
                )
            )

    items = apply_vague_rules(items, sentences, new_id)
    items = infer_platform(items, ptype, new_id)
    if flagged:
        items = distrust(items, flagged)
        warnings.append(INSTRUCTION_WARNING)
    items = add_missing(items, ptype)

    # 3. Verifier (Model B, backup C) and Clarifier (Model A) in parallel
    claims = [
        {"id": i.id, "topic": i.category, "claim": i.title, "quote": i.quote, "sentence_id": i.sentence_ids[0]}
        for i in items
        if i.label == "confirmed"
    ]
    open_now = clarifier.open_items(items)

    async def nothing():
        return None

    verify_task = (
        call_json(
            provider,
            [settings.model_b, settings.model_c],  # never Model A: a model can't check itself
            verifier.INSTRUCTIONS,
            verifier.build_input(num, claims),
            verifier.VerifierOut,
            max_tokens=6000,  # reasoning models need room, or they return nothing
        )
        if claims
        else nothing()
    )
    clarify_task = (
        call_json(
            provider,
            [settings.model_a, settings.model_b],
            clarifier.INSTRUCTIONS,
            clarifier.build_input(num, ptype, open_now),
            clarifier.ClarifierOut,
            max_tokens=4000,
        )
        if open_now
        else nothing()
    )
    verified, clarified = await asyncio.gather(verify_task, clarify_task, return_exceptions=True)

    if isinstance(verified, tuple):
        items = _apply_checks(items, verified[0])
    elif claims:
        warnings.append("The second-model check was unavailable, so confirmed points were checked by code only.")
    drafted = clarified[0].questions if isinstance(clarified, tuple) else []

    # 4. Questions (code ranks) and brief (code)
    name = " ".join(ext.project_name.split())[:60] or "New project"
    items = _order(items, sentences)
    review = Review(
        project_type=ptype,
        project_name=name,
        summary=build_summary(name, items),
        sentences=sentences,
        items=items,
        questions=clarifier.build_questions(items, drafted),
        deliverables=build_deliverables(deliverable_names, items),
        mode="full",
        warnings=warnings,
        instruction_sentences=flagged,
    )
    log.info(
        "review done secs=%.1f sentences=%d items=%d rejected=%d",
        time.perf_counter() - start,
        len(sentences),
        len(items),
        rejected,
    )
    return review

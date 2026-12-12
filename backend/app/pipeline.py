"""Runs the review pipeline (docs/03-design.md):

preprocess → extractor (Model A) → Code Referee → vague-word rules → gaps
→ [verifier (Model B) ‖ clarifier (Model A)] in parallel → questions ranked by code → brief.

If the extractor fails on both models, a rule-based partial result is returned instead (NFR-3).
"""

import asyncio
import logging
import re
import time

from . import references as refs_mod
from .agents import extractor, verifier
from .agents import questions as clarifier
from .agents.brief import build_deliverables, build_summary
from .agents.gaps import add_missing, infer_platform
from .atomic import split_compound
from .categories import LABEL, PRIORITY
from .config import Settings
from .conflicts import find_conflicts, mark_items
from .followups import add_followups
from .injection import WARNING as INSTRUCTION_WARNING
from .injection import distrust, instruction_sentences
from .llm.provider import LLMError, LLMProvider, call_json
from .preprocess import numbered, preprocess, preprocess_parts
from .referee import check_quote
from .rules import apply_vague_rules
from .schemas import Conflict, DesignRef, Item, ProjectType, Review, Sentence
from .spelling import aid_block, find_aids
from .steps import Emit, Tracker, plural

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


def gaps_detail(items: list[Item], conflicts: list[Conflict] = ()) -> str:
    gaps = sum(i.label == "missing" and not i.decision for i in items)
    follow = sum(bool(i.decision) for i in items)
    detail = f"{plural(gaps, 'decision')} not mentioned at all"
    detail += f" · {plural(follow, 'follow-up decision')} for what the client asked" if follow else ""
    return detail + (f" · {plural(len(conflicts), 'conflicting statement')}" if conflicts else "")


def _order(items: list[Item], sentences: list[Sentence]) -> list[Item]:
    """Stated items in reading order; Missing items in question priority, follow-up decisions last."""
    pos = {s.id: n for n, s in enumerate(sentences)}
    stated = sorted(
        (i for i in items if i.label != "missing"),
        key=lambda i: pos.get(i.sentence_ids[0], 999) if i.sentence_ids else 999,
    )
    missing = sorted(
        (i for i in items if i.label == "missing"), key=lambda i: (bool(i.decision), PRIORITY.index(i.category))
    )
    return [*stated, *missing]


def partial_review(
    sentences: list[Sentence],
    project_type: ProjectType | str,
    text: str,
    track: Tracker | None = None,
    references: list[DesignRef] | None = None,
) -> Review:
    track = track or Tracker()
    ptype = project_type if project_type in VALID_TYPES else guess_project_type(text)
    new_id = IdMaker()
    flagged = instruction_sentences(sentences)
    track.skip("referee", "No AI points to check")
    track.start("gaps")
    conflicts = find_conflicts(sentences, [], skip=set(flagged))  # code rules still work without the AI
    items = add_missing(distrust(apply_vague_rules([], sentences, new_id), flagged), ptype)
    items = add_followups(items, sentences, set(flagged))
    track.end("gaps", gaps_detail(items, conflicts))
    track.skip("checker", "AI unavailable right now")
    questions = clarifier.build_questions(items, [], conflicts, ptype, sentences)
    questions = refs_mod.add_reference_questions(questions, references or [], sentences)
    track.end("questions", f"{plural(len(questions), 'question')} from ready-made templates", "skipped")
    track.end("brief", "Built from the rules only · try again in a minute for the full review")
    return Review(
        project_type=ptype,
        project_name="New project",
        summary=build_summary("New project", items, conflicts),
        sentences=sentences,
        items=_order(items, sentences),
        questions=questions,
        deliverables=[],
        conflicts=conflicts,
        mode="partial",
        warnings=[PARTIAL_WARNING] + ([INSTRUCTION_WARNING] if flagged else []),
        instruction_sentences=flagged,
        steps=track.result(),
        references=references or [],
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


async def run_review(
    text: str,
    project_type: ProjectType | str,
    provider: LLMProvider,
    settings: Settings,
    emit: Emit | None = None,
    parts: list[tuple[str | None, str]] | None = None,
    aids_off: list[str] | None = None,
    references: list[DesignRef] | None = None,
) -> Review:
    """`emit` receives each step as it starts and ends (FR-26: the live "agents at work" view).
    `parts` (FR-37): the typed text and each image's checked text, so sentences remember their image.
    `references` (FR-37): design examples the client shared, as an AI described them (never the client's words)."""
    start = time.perf_counter()
    track = Tracker(emit)
    track.start("privacy")
    sentences = preprocess_parts(parts) if parts else preprocess(text)
    if not sentences:
        raise ValueError("The request has no words to analyse.")
    num = numbered(sentences)
    new_id = IdMaker()
    flagged = instruction_sentences(sentences)  # NFR-8: orders aimed at the AI (checked by code)
    masked = " ".join(s.text for s in sentences)
    hidden = [
        plural(masked.count(tag) - text.count(tag), word)
        for tag, word in (("[email]", "email"), ("[phone]", "phone number"))
        if masked.count(tag) > text.count(tag)
    ]
    track.end(
        "privacy",
        f"{plural(len(sentences), 'sentence')} · "
        + (f"hid {' and '.join(hidden)} before any AI sees it" if hidden else "no contact details found"),
    )

    # FR-38: spelling help found by code; only a reading aid for the extractor, never a change to the words
    aids = find_aids(sentences, {w.lower() for w in aids_off or []})
    examples = refs_mod.clean(references or [])

    # 1. Extractor (Model A, falls back to Model B)
    track.start("extractor", settings.model_a)
    try:
        ext, used = await call_json(
            provider,
            [settings.model_a, settings.model_b],
            extractor.INSTRUCTIONS,
            extractor.build_input(num) + refs_mod.reference_block(examples) + aid_block(aids),
            extractor.ExtractorOut,
            max_tokens=6000,  # room for the backup model's reasoning tokens
        )
    except LLMError as e:
        log.warning("extractor failed, returning partial result: %s", e)
        track.end("extractor", "AI unavailable right now · switched to a rule-based partial result", "failed")
        partial = partial_review(sentences, project_type, num, track, examples)
        partial.reading_aids = aids
        return partial
    track.end("extractor", f"Found {plural(len(ext.items), 'point')} with the client's words", model=used)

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
    track.start("referee")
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

    items = split_compound(items, sentences, new_id)  # M1b: one point per feature
    items = apply_vague_rules(items, sentences, new_id)
    items = refs_mod.settle_pointers(items, examples)  # "like this" with an example attached is not settled
    items = infer_platform(items, ptype, new_id)
    if flagged:
        items = distrust(items, flagged)
        warnings.append(INSTRUCTION_WARNING)
    # M1c: statements that can't both be true. Their points can't stay Confirmed (before the second check).
    conflicts = find_conflicts(sentences, items, ext.conflicts, skip=set(flagged))
    items = mark_items(items, conflicts)
    checked = f"Checked {plural(len(ext.items), 'quote')} · " + (
        f"rejected {rejected} not found in the message" if rejected else "all found in the message"
    )
    track.end("referee", checked + (f" · blocked {plural(len(flagged), 'order')} to the AI" if flagged else ""))
    track.start("gaps")
    items = add_missing(items, ptype)
    items = add_followups(items, sentences, set(flagged))
    track.end("gaps", gaps_detail(items, conflicts))

    # 3. Verifier (Model B, backup C) and Clarifier (Model A) in parallel
    claims = [
        {"id": i.id, "topic": i.category, "claim": i.title, "quote": i.quote, "sentence_id": i.sentence_ids[0]}
        for i in items
        if i.label == "confirmed"
    ]
    open_now = clarifier.to_draft(items, conflicts, ptype, sentences)

    async def nothing():
        return None

    async def check_claims():
        track.start("checker", settings.model_b)
        try:
            out = await call_json(
                provider,
                [settings.model_b, settings.model_c],  # never Model A: a model can't check itself
                verifier.INSTRUCTIONS,
                verifier.build_input(num, claims),
                verifier.VerifierOut,
                max_tokens=6000,  # reasoning models need room, or they return nothing
            )
        except LLMError:
            track.end("checker", "Unavailable right now · confirmed points were checked by code only", "failed")
            raise
        ids = {c["id"] for c in claims}
        agreed = sum(c.verdict == "stated" and c.id in ids for c in out[0].checks)
        doubted = sum(c.verdict == "assumed" and c.id in ids for c in out[0].checks)
        detail = f"Agreed on {agreed} of {plural(len(claims), 'confirmed point')}"
        track.end("checker", detail + (f" · moved {doubted} to Unclear" if doubted else ""), model=out[1])
        return out

    async def write_questions():
        track.start("questions", settings.model_a)
        try:
            out = await call_json(
                provider,
                [settings.model_a, settings.model_b],
                clarifier.INSTRUCTIONS,
                clarifier.build_input(num, ptype, open_now),
                clarifier.ClarifierOut,
                max_tokens=4000,
            )
        except LLMError:
            track.end("questions", "AI unavailable · ready-made questions used instead", "failed")
            raise
        track.end("questions", f"Wrote {plural(len(out[0].questions), 'question')} in plain words", model=out[1])
        return out

    if not claims:
        track.skip("checker", "Nothing is Confirmed, so there is nothing to double-check")
    if not open_now:
        track.skip("questions", "Nothing is open, so no questions are needed")
    verify_task = check_claims() if claims else nothing()
    clarify_task = write_questions() if open_now else nothing()
    verified, clarified = await asyncio.gather(verify_task, clarify_task, return_exceptions=True)

    if isinstance(verified, tuple):
        items = _apply_checks(items, verified[0])
    elif claims:
        warnings.append("The second-model check was unavailable, so confirmed points were checked by code only.")
    drafted = clarified[0].questions if isinstance(clarified, tuple) else []

    # 4. Questions (code ranks) and brief (code)
    track.start("brief")
    name = " ".join(ext.project_name.split())[:60] or "New project"
    items = _order(items, sentences)
    questions = clarifier.build_questions(items, drafted, conflicts, ptype, sentences)
    questions = refs_mod.add_reference_questions(questions, examples, sentences)
    deliverables = build_deliverables(deliverable_names, items)
    track.end(
        "brief",
        f"Built from Confirmed points only · {plural(len(questions), 'question')} ranked by what they block",
    )
    review = Review(
        project_type=ptype,
        project_name=name,
        summary=build_summary(name, items, conflicts),
        sentences=sentences,
        items=items,
        questions=questions,
        deliverables=deliverables,
        conflicts=conflicts,
        mode="full",
        warnings=warnings,
        instruction_sentences=flagged,
        steps=track.result(),
        reading_aids=aids,
        references=examples,
    )
    log.info(
        "review done secs=%.1f sentences=%d items=%d rejected=%d",
        time.perf_counter() - start,
        len(sentences),
        len(items),
        rejected,
    )
    return review

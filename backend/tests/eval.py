"""Gold-set evaluation (docs/04-test-plan.md, NFR-1). Run from backend/:

    python -m tests.eval                 # all cases, real AI, saves tests/results/<date-time>.md
    python -m tests.eval g01 g07         # only cases whose id starts with these
    python -m tests.eval --no-save

The expected answers in tests/gold/ were written by hand BEFORE running the model.
Scoring is pure code (no AI), so it is unit-tested in test_eval.py.

How an AI item "matches" an expected item: same category (or one the gold file allows in "also"),
and the quotes overlap (one contains the other, or they share most of their words).
"""

import asyncio
import json
import re
import statistics
import sys
import time
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path

from app.categories import required_for
from app.referee import check_quote
from app.schemas import Item, Review

GOLD_DIR = Path(__file__).parent / "gold"
RESULTS_DIR = Path(__file__).parent / "results"
# FR-19: the public /accuracy page reads the latest full run from here (built into the site, never typed by hand)
ACCURACY_PAGE = Path(__file__).parents[2] / "frontend" / "src" / "data" / "accuracy.json"

_FANCY = str.maketrans({"’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-"})


def norm(text: str) -> str:
    text = " ".join(text.translate(_FANCY).lower().split())
    return text.strip(" \"'.,;:!?()")


def words(text: str) -> set[str]:
    return set(re.findall(r"[\w₹]+", norm(text)))


def quotes_overlap(a: str, b: str) -> bool:
    a, b = norm(a), norm(b)
    if not a or not b:
        return False
    if a in b or b in a:
        return True
    wa, wb = words(a), words(b)
    small = min(len(wa), len(wb))
    return small >= 2 and len(wa & wb) / small >= 0.6


@dataclass
class Expected:
    label: str  # confirmed | unclear
    category: str
    quote: str
    also: list[str] = field(default_factory=list)
    label_ok: list[str] = field(default_factory=list)

    def categories(self) -> set[str]:
        return {self.category, *self.also}

    def accepts(self, label: str) -> bool:
        return label in (self.label_ok or [self.label])


@dataclass
class Case:
    id: str
    project_type: str
    text: str
    expected: list[Expected]
    ignore_missing: list[str]
    optional: list[Expected] = field(default_factory=list)  # fine if found, not required (see gold/README.md)
    conflicts: int = 0  # M1c: how many pairs of statements contradict each other
    group: str = ""  # FR-19: the kind of request, for results per group on /accuracy
    made_up: bool = True

    @property
    def expected_missing(self) -> set[str]:
        stated = {c for e in self.expected for c in e.categories()}
        return set(required_for(self.project_type)) - stated - set(self.ignore_missing)


def load_case(path: Path) -> Case:
    raw = json.loads(path.read_text(encoding="utf-8"))
    exp = raw["expected"]
    items = [
        Expected(
            label=label,
            category=e["category"],
            quote=e["quote"],
            also=e.get("also", []),
            label_ok=e.get("label_ok", []),
        )
        for label in ("confirmed", "unclear")
        for e in exp[label]
    ]
    optional = [
        Expected(label="confirmed", category=e["category"], quote=e["quote"], label_ok=["confirmed", "unclear"])
        for e in exp.get("optional", [])
    ]
    return Case(
        raw["id"], raw["project_type"], raw["text"], items, exp.get("ignore_missing", []), optional,
        exp.get("conflicts", 0), raw.get("group", ""), raw.get("made_up", True),
    )  # fmt: skip


def load_cases(prefixes: list[str] | None = None) -> list[Case]:
    cases = [load_case(p) for p in sorted(GOLD_DIR.glob("*.json"))]
    return [c for c in cases if not prefixes or any(c.id.startswith(p) for p in prefixes)]


def matches(item: Item, exp: Expected) -> bool:
    return bool(item.quote) and item.category in exp.categories() and quotes_overlap(item.quote, exp.quote)


@dataclass
class Score:
    case_id: str
    secs: float = 0.0
    mode: str = "full"
    type_ok: bool = True
    quotes: int = 0
    quotes_valid: int = 0
    predicted: int = 0  # stated (confirmed + unclear) items from the review
    predicted_matched: int = 0
    expected: int = 0
    expected_found: int = 0
    label_checked: int = 0
    label_right: int = 0
    exp_missing: int = 0
    missing_caught: int = 0
    invented: list[str] = field(default_factory=list)  # Confirmed with no source in the answer key
    vague_confirmed: list[str] = field(default_factory=list)  # Confirmed although the key says Unclear
    false_missing: list[str] = field(default_factory=list)  # Missing although the client stated it
    wrong_label: list[str] = field(default_factory=list)
    not_found: list[str] = field(default_factory=list)  # expected items the review did not find
    unmatched: list[str] = field(default_factory=list)  # review items not in the key (for a human to check)
    uncaught: list[str] = field(default_factory=list)  # expected-missing decisions the review closed
    warnings: list[str] = field(default_factory=list)
    conflicts_expected: int = 0  # M1c
    conflicts_found: int = 0  # up to the expected number
    false_conflicts: list[str] = field(default_factory=list)  # conflicts in a case whose key has none


def score(case: Case, review: Review, secs: float = 0.0) -> Score:
    s = Score(case.id, secs=secs, mode=review.mode, type_ok=review.project_type == case.project_type)
    s.warnings = list(review.warnings)
    stated = [i for i in review.items if i.label != "missing"]
    show = lambda i: f"{i.label} {i.category}: “{i.quote}”"  # noqa: E731

    # Quote validity: every quote must exist in the request (the referee should make this 100%).
    for i in stated:
        s.quotes += 1
        if i.quote and check_quote(i.quote, i.sentence_ids[0] if i.sentence_ids else "", review.sentences):
            s.quotes_valid += 1

    # Precision side: each review item either matches the key, or is reported.
    for i in stated:
        s.predicted += 1
        if any(matches(i, e) for e in case.optional) and not any(matches(i, e) for e in case.expected):
            s.predicted_matched += 1  # an acceptable extra point (listed as optional in the key)
            continue
        hits = [e for e in case.expected if matches(i, e)]
        if hits:
            s.predicted_matched += 1
            if i.label == "confirmed" and all(e.label == "unclear" and not e.accepts("confirmed") for e in hits):
                s.vague_confirmed.append(show(i))
            continue
        s.unmatched.append(show(i))
        if i.label == "confirmed" and not any(quotes_overlap(i.quote or "", e.quote) for e in case.expected):
            s.invented.append(show(i))  # not even the words of any expected point

    # Recall side + label accuracy.
    for e in case.expected:
        s.expected += 1
        hits = [i for i in stated if matches(i, e)]
        if not hits:
            s.not_found.append(f"{e.label} {e.category}: “{e.quote}”")
            continue
        s.expected_found += 1
        s.label_checked += 1
        if all(e.accepts(i.label) for i in hits):
            s.label_right += 1
        else:
            s.wrong_label.append(f"“{e.quote}” expected {e.label}, got {', '.join(sorted({i.label for i in hits}))}")

    # Missing decisions: caught when the review leaves the category open (Missing or Unclear).
    confirmed_cats = {i.category for i in review.items if i.label == "confirmed"}
    for c in sorted(case.expected_missing):
        s.exp_missing += 1
        if c in confirmed_cats:
            s.uncaught.append(c)
        else:
            s.missing_caught += 1
    # False missing: the review says "never mentioned", but the client did say it and the review
    # did not capture it under any allowed category either.
    found = {id(e) for e in case.expected if any(matches(i, e) for i in stated)}
    said_not_found = {e.category for e in case.expected if id(e) not in found}
    # Follow-up decisions (FR-28) are not "the client never mentioned this category", so they don't count here.
    gaps = {i.category for i in review.items if i.label == "missing" and not i.decision}
    s.false_missing = sorted(gaps & said_not_found)
    found = [c for c in review.conflicts if c.status == "open"]
    s.conflicts_expected = case.conflicts
    s.conflicts_found = min(len(found), case.conflicts)
    if case.conflicts == 0:
        s.false_conflicts = [f"{c.type}: {' / '.join(e.quote for e in c.evidence)}" for c in found]
    return s


def _ratio(n: int, d: int) -> float | None:
    """A fraction from 0 to 1 (the /accuracy page shows it as a percent, rounded down)."""
    return round(n / d, 4) if d else None


def summary(scores: list[Score], cases: list[Case], models: str) -> dict:
    """FR-19: the run as data for the public /accuracy page (numbers only; no request text beyond the case ids)."""
    t = lambda xs, attr: sum(getattr(s, attr) for s in xs)  # noqa: E731
    tl = lambda xs, attr: sum(len(getattr(s, attr)) for s in xs)  # noqa: E731
    by_id = {c.id: c for c in cases}

    def metrics(xs: list[Score]) -> dict:
        secs = [s.secs for s in xs if s.secs]
        return {
            "cases": len(xs),
            "quote_validity": _ratio(t(xs, "quotes_valid"), t(xs, "quotes")),
            "invented": tl(xs, "invented"),
            "vague_confirmed": tl(xs, "vague_confirmed"),
            "label_accuracy": _ratio(t(xs, "label_right"), t(xs, "label_checked")),
            "missing_caught": _ratio(t(xs, "missing_caught"), t(xs, "exp_missing")),
            "false_missing": tl(xs, "false_missing"),
            "precision": _ratio(t(xs, "predicted_matched"), t(xs, "predicted")),
            "recall": _ratio(t(xs, "expected_found"), t(xs, "expected")),
            "conflicts_expected": t(xs, "conflicts_expected"),
            "conflicts_found": t(xs, "conflicts_found"),
            "false_conflicts": tl(xs, "false_conflicts"),
            "partial": sum(s.mode == "partial" for s in xs),
            "median_secs": round(statistics.median(secs), 1) if secs else None,
        }

    groups = sorted({by_id[s.case_id].group for s in scores})
    return {
        "run_at": f"{datetime.now():%Y-%m-%d %H:%M}",
        "models": models,
        "overall": metrics(scores),
        "groups": [{"group": g, **metrics([s for s in scores if by_id[s.case_id].group == g])} for g in groups],
        "cases": [
            {
                "id": s.case_id,
                "group": by_id[s.case_id].group,
                "made_up": by_id[s.case_id].made_up,
                "labels": [s.label_right, s.label_checked],
                "found": [s.expected_found, s.expected],
                "missing_caught": [s.missing_caught, s.exp_missing],
                "invented": len(s.invented),
                "vague_confirmed": len(s.vague_confirmed),
                "false_missing": len(s.false_missing),
                "conflicts": [s.conflicts_found, s.conflicts_expected],
                "false_conflicts": len(s.false_conflicts),
                "secs": round(s.secs, 1),
            }
            for s in scores
        ],
    }


def pct(n: int, d: int) -> str:
    return f"{100 * n / d:.0f}%" if d else "n/a"


def report(scores: list[Score], models: str) -> str:
    t = lambda attr: sum(getattr(s, attr) for s in scores)  # noqa: E731
    tl = lambda attr: sum(len(getattr(s, attr)) for s in scores)  # noqa: E731
    secs = [s.secs for s in scores if s.secs]
    rows = [
        ("Quote validity (quotes found in the request)", pct(t("quotes_valid"), t("quotes")), "100%"),
        ("Invented confirmations", str(tl("invented")), "0"),
        ("Vague words marked Confirmed", str(tl("vague_confirmed")), "0"),
        ("Label accuracy (found items with the right label)", pct(t("label_right"), t("label_checked")), "≥ 85%"),
        ("Missing decisions caught (left open)", pct(t("missing_caught"), t("exp_missing")), "≥ 90%"),
        ("False missing (client stated it)", str(tl("false_missing")), "0"),
        ("Precision (review items that are in the key)", pct(t("predicted_matched"), t("predicted")), "report"),
        ("Recall (key items the review found)", pct(t("expected_found"), t("expected")), "report"),
        ("Project type right", f"{sum(s.type_ok for s in scores)}/{len(scores)}", "report"),
        ("Conflicts found (where the key has them)", pct(t("conflicts_found"), t("conflicts_expected")), "100%"),
        ("False conflicts (in cases with none)", str(tl("false_conflicts")), "0"),
        ("Partial (fallback) results", str(sum(s.mode == "partial" for s in scores)), "0"),
        ("Median time per review", f"{statistics.median(secs):.1f} s" if secs else "n/a", "< 20 s"),
    ]
    out = [
        f"# Gold-set eval · {datetime.now():%Y-%m-%d %H:%M}",
        "",
        f"{len(scores)} cases · models: {models} · times include waiting for the shared AI rate limit",
        "",
        "| Metric | Result | Target |",
        "|---|---|---|",
        *[f"| {a} | {b} | {c} |" for a, b, c in rows],
        "",
        "## Per case",
        "| Case | Type | Secs | Labels | Found | Missing caught | Problems |",
        "|---|---|---|---|---|---|---|",
    ]
    for s in scores:
        problems = len(s.invented) + len(s.vague_confirmed) + len(s.false_missing) + len(s.wrong_label)
        problems += len(s.false_conflicts) + (s.conflicts_expected - s.conflicts_found)
        out.append(
            f"| {s.case_id} | {'✓' if s.type_ok else '✗'} | {s.secs:.1f} | {s.label_right}/{s.label_checked} | "
            f"{s.expected_found}/{s.expected} | {s.missing_caught}/{s.exp_missing} | {problems or ''} |"
        )
    out += ["", "## Details (for a human to check)"]
    for s in scores:
        lines = [
            *(f"- ❌ invented confirmation: {x}" for x in s.invented),
            *(f"- ❌ vague word marked Confirmed: {x}" for x in s.vague_confirmed),
            *(f"- ❌ marked Missing but stated: {x}" for x in s.false_missing),
            *(f"- ❌ conflict where the key has none: {x}" for x in s.false_conflicts),
            *(f"- ⚠️ wrong label: {x}" for x in s.wrong_label),
            *(f"- ⚠️ missing decision closed: {x}" for x in s.uncaught),
            *(f"- · not found: {x}" for x in s.not_found),
            *(f"- · extra item (not in key): {x}" for x in s.unmatched if x not in s.invented),
            *(f"- · warning: {x}" for x in s.warnings),
        ]
        if lines:
            out += ["", f"**{s.case_id}**", *lines]
    return "\n".join(out) + "\n"


async def _run(cases: list[Case], save: bool) -> None:
    from app.config import get_settings
    from app.llm.provider import AdaptionProvider
    from app.pipeline import run_review

    # The eval measures accuracy, not capacity: let calls wait for the shared rate limit instead of giving up.
    settings = get_settings().model_copy(update={"llm_queue_max_s": 600.0})
    provider = AdaptionProvider(settings)
    gate = asyncio.Semaphore(2)

    async def one(case: Case) -> Score:
        async with gate:
            start = time.perf_counter()
            review = await run_review(case.text, "auto", provider, settings)
            s = score(case, review, time.perf_counter() - start)
            print(f"  {case.id:28} {s.secs:5.1f}s  labels {s.label_right}/{s.label_checked}", flush=True)
            return s

    try:
        scores = await asyncio.gather(*(one(c) for c in cases))
    finally:
        await provider.aclose()
    models = f"A={settings.model_a}, B={settings.model_b}, C={settings.model_c}"
    text = report(list(scores), models)
    print("\n" + text)
    if save:
        RESULTS_DIR.mkdir(exist_ok=True)
        path = RESULTS_DIR / f"{datetime.now():%Y-%m-%d-%H%M}.md"
        path.write_text(text, encoding="utf-8")
        data = json.dumps(summary(list(scores), cases, models), ensure_ascii=False, indent=2) + "\n"
        path.with_suffix(".json").write_text(data, encoding="utf-8")
        if len(cases) == len(load_cases()):  # only a full run goes on the public /accuracy page (FR-19)
            ACCURACY_PAGE.write_text(data, encoding="utf-8")
        print(f"Saved {path.relative_to(Path.cwd()) if path.is_relative_to(Path.cwd()) else path}")


if __name__ == "__main__":
    args = sys.argv[1:]
    save = "--no-save" not in args
    selected = load_cases([a for a in args if not a.startswith("--")] or None)
    print(f"Running {len(selected)} gold cases with the real AI…")
    asyncio.run(_run(selected, save))

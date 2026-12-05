"""Brief Builder (code, never AI): project name, summary and deliverables (FR-6, FR-8).

The brief *sections* are a view of the items, built in the frontend (frontend/src/lib/brief.ts),
so user edits update them instantly. The summary is built by code from confirmed items only,
so it cannot contain an invented fact.
"""

from ..schemas import ChecklistItem, Item


def build_summary(project_name: str, items: list[Item]) -> str:
    confirmed = [i.title for i in items if i.label == "confirmed"]
    unclear = sum(1 for i in items if i.label == "unclear")
    missing = sum(1 for i in items if i.label == "missing")
    parts = [f"Confirmed so far: {'; '.join(confirmed)}." if confirmed else "Nothing is clearly confirmed yet."]
    parts.append(
        f"Still open: {unclear} unclear point{'s' * (unclear != 1)} and "
        f"{missing} missing decision{'s' * (missing != 1)}."
    )
    return " ".join(parts)


def build_deliverables(verified: list[str], items: list[Item]) -> list[ChecklistItem]:
    """`verified` are deliverable names whose quotes passed the referee."""
    names: list[str] = []
    for name in verified:
        if name.lower() not in (n.lower() for n in names):
            names.append(name)
    if not names:
        names = [i.title for i in items if i.category == "deliverable" and i.label == "confirmed"]
    return [ChecklistItem(id=f"d{n}", text=t) for n, t in enumerate(names, start=1)]

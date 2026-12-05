"""Gap Checker (FR-5, FR-21): every required category with no item becomes Missing."""

import re

from ..categories import LABEL, required_for
from ..schemas import Item, ProjectType

WEB_WORDS = re.compile(r"\b(website|web ?site|site|webpage|web page|landing page|portfolio|web app)\b", re.I)


def infer_platform(items: list[Item], project_type: ProjectType, next_id) -> list[Item]:
    """If the client clearly asked for a website, the platform (web) is stated too, with the same quote."""
    if project_type != "website" or any(i.category == "platform" for i in items):
        return items
    for i in items:
        if i.category == "deliverable" and i.label == "confirmed" and i.quote and WEB_WORDS.search(i.quote):
            return [
                *items,
                i.model_copy(
                    update={"id": next_id(), "category": "platform", "title": "Web (a website)", "note": None}
                ),
            ]
    return items


def add_missing(items: list[Item], project_type: ProjectType) -> list[Item]:
    covered = {i.category for i in items}
    missing = [
        Item(id=f"m-{c}", label="missing", category=c, title=LABEL[c])
        for c in required_for(project_type)
        if c not in covered
    ]
    return [*items, *missing]

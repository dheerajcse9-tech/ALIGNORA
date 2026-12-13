"""Gap Checker (FR-5, FR-21): every required category with no item becomes Missing."""

import re

from ..categories import LABEL, required_for
from ..schemas import Item, ProjectType

WEB_WORDS = re.compile(r"\b(website|web ?site|site|webpage|web page|landing page|portfolio|web app)\b", re.I)
# For an app or "other" job the words must say web plainly ("a web-based invoicing tool") and name no other
# platform ("a web app and an Android app" is not web alone). A "website" in an app job stays a question,
# because the user said it is an app.
WEB_PLAIN = re.compile(r"\b(web[- ]?based|web app|web application|browser[- ]based)\b", re.I)
OTHER_PLATFORM = re.compile(
    r"\b(android|ios|iphone|ipad|mobile|phone app|play ?store|app ?store|desktop|windows|mac ?os|macbook)\b", re.I
)


def infer_platform(items: list[Item], project_type: ProjectType, next_id) -> list[Item]:
    """If the client clearly asked for a website or a web-based tool, the platform (web) is stated too, with the
    same quote. Design jobs are left alone (where a design is used is their own question)."""
    if project_type == "design" or any(i.category == "platform" for i in items):
        return items
    for i in items:
        if i.category != "deliverable" or i.label != "confirmed" or not i.quote:
            continue
        if project_type == "website" and WEB_WORDS.search(i.quote):
            title = "Web (a website)"
        elif project_type != "website" and WEB_PLAIN.search(i.quote) and not OTHER_PLATFORM.search(i.quote):
            title = "Web (works in a browser)"
        else:
            continue
        return [*items, i.model_copy(update={"id": next_id(), "category": "platform", "title": title, "note": None})]
    return items


def add_missing(items: list[Item], project_type: ProjectType) -> list[Item]:
    covered = {i.category for i in items}
    missing = [
        Item(id=f"m-{c}", label="missing", category=c, title=LABEL[c])
        for c in required_for(project_type)
        if c not in covered
    ]
    return [*items, *missing]

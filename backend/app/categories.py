"""Facts about the 14 categories. Mirrors frontend/src/lib/categories.ts."""

from .schemas import Category, ProjectType

LABEL: dict[str, str] = {
    "deliverable": "Deliverable",
    "platform": "Platform",
    "pages": "Pages or screens",
    "features": "Features",
    "content": "Content",
    "responsibilities": "Responsibilities",
    "style": "Style",
    "deadline": "Deadline",
    "budget": "Budget",
    "payment": "Payment terms",
    "users": "Users or scale",
    "hosting": "Hosting",
    "constraints": "Constraints",
    "done": "Definition of done",
}

# Plain meanings, used in the extractor prompt.
MEANING: dict[str, str] = {
    "deliverable": "what is to be built or delivered (website, app, logo, video...)",
    "platform": "where it runs: web, Android, iOS, desktop, print...",
    "pages": "named pages or screens, or how many",
    "features": "what it must do (booking, payments, login, search...)",
    "content": "text, names, photos, menu, products, data that go inside it (e.g. the business name on a logo)",
    "responsibilities": "who provides or does what (client sends logo, their team gives data...)",
    "style": "look and feel, colours, branding",
    "deadline": "dates, durations, launch timing",
    "budget": "money available for the work",
    "payment": "payment terms for the freelancer: advance, milestones",
    "users": "who will use it and how many (e.g. '300 students', '50 members')",
    "hosting": "domain, hosting, maintenance after launch",
    "constraints": "must-use technology, legal or other limits",
    "done": "what counts as finished: acceptance, revisions, handover",
}

KEY: list[Category] = [
    "deliverable",
    "platform",
    "pages",
    "features",
    "responsibilities",
    "style",
    "deadline",
    "budget",
    "users",
    "done",
]
BLOCKING: list[Category] = ["deadline", "pages", "features", "platform", "budget"]

# Question order: what blocks scope, price and schedule comes first (FR-7).
PRIORITY: list[Category] = [
    "deadline",
    "deliverable",
    "platform",
    "pages",
    "features",
    "budget",
    "responsibilities",
    "content",
    "users",
    "style",
    "payment",
    "done",
    "hosting",
    "constraints",
]

WHY: dict[str, str] = {
    "deadline": "Blocks scope, price and schedule, so it is asked first",
    "deliverable": "Defines the whole job",
    "platform": "Changes the whole build and the cost",
    "pages": "Sets the size of the job and the price",
    "features": "Features drive the price more than anything else",
    "budget": "Lets me suggest a plan that fits",
    "responsibilities": "Avoids waiting on each other later",
    "content": "Missing content is the most common cause of late launches",
    "users": "Decides hosting and performance needs",
    "style": "Avoids redesigns after the first demo",
    "payment": "Agreeing terms early avoids payment disputes",
    "done": "Agreeing on “done” prevents unpaid extra rounds",
    "hosting": "Someone has to own the domain and keep it running",
    "constraints": "Limits change how it can be built",
}


def required_for(project_type: ProjectType) -> list[Category]:
    """FR-21: categories every project of this type must settle (a gap becomes Missing)."""
    base: list[Category] = [c for c in PRIORITY if c != "constraints"]  # constraints only if stated
    if project_type == "design":
        return [c for c in base if c not in ("hosting", "users")]
    return base


def label_for(category: str, project_type: ProjectType) -> str:
    if category == "pages":
        return {"website": "Pages", "app": "Screens"}.get(project_type, LABEL["pages"])
    return LABEL[category]

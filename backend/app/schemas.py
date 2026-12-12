"""The data contract. Mirrors frontend/src/types.ts and docs/03-design.md: change them together."""

from typing import Annotated, Literal

from pydantic import BaseModel, Field, model_validator

Label = Literal["confirmed", "unclear", "missing"]
Category = Literal[
    "deliverable",
    "platform",
    "pages",
    "features",
    "content",
    "responsibilities",
    "style",
    "deadline",
    "budget",
    "payment",
    "users",
    "hosting",
    "constraints",
    "done",
]
Source = Literal["client", "freelancer"]
ProjectType = Literal["website", "app", "design", "other"]
Verification = Literal["agreed", "disagreed", "not_checked"]


class Sentence(BaseModel):
    id: str  # "S1"
    text: str  # already masked
    origin: str | None = None  # FR-37: "Image 2" when the sentence was read from the second image; None = typed


AidKind = Literal["spelling", "short", "hinglish"]


class ReadingAid(BaseModel):
    """FR-38: a spelling hint found by code ("webiste" → "website"). Only a reading aid: quotes never change."""

    word: str  # as the client wrote it (first time seen)
    suggestion: str
    kind: AidKind
    sentence_ids: list[str] = Field(default_factory=list)


class ClientAnswerEvidence(BaseModel):
    """FR-17: the client settled this point by answering a question (instead of a quote from the request)."""

    question_id: str
    text: str
    answered_at: str  # ISO date-time


class Because(BaseModel):
    """FR-28: the client's words that made a follow-up decision relevant. It is NOT a quote of the decision."""

    quote: str
    sentence_ids: list[str] = Field(default_factory=list)
    question_id: str | None = None  # M2: set when a client's answer (to this question) made it relevant
    feature: str | None = None  # what the client asked for, in plain words ("online payments")


class Item(BaseModel):
    id: str
    label: Label
    category: Category
    title: str
    quote: str | None = None
    sentence_ids: list[str] = Field(default_factory=list)
    note: str | None = None
    verification: Verification = "not_checked"
    options: list[str] = Field(default_factory=list)
    selected_options: list[str] = Field(default_factory=list)
    source: Source = "client"
    answer: ClientAnswerEvidence | None = None
    decision: str | None = None  # FR-28: id of a follow-up decision (e.g. "payment-methods"); None for others
    because: Because | None = None  # FR-28: why a follow-up decision is needed (the client's trigger words)
    part_of: str | None = None  # M1b: the client's whole phrase this point was split from (e.g. a list of features)


ConflictType = Literal[
    "functional", "scope", "platform", "budget", "timeline", "quality", "stakeholder", "scope_change"
]  # fmt: skip


class Evidence(BaseModel):
    """M1c: exact words from one sentence of the request."""

    quote: str
    sentence_id: str


class ConflictEvent(BaseModel):
    """M1c: one step in a conflict's history (never deleted)."""

    at: str  # ISO date-time
    action: Literal["found", "resolved", "dismissed", "reopened"]
    by: Literal["code", "ai", "freelancer", "client"]
    note: str = ""


class Conflict(BaseModel):
    """M1c: two statements that can't both be true. Separate from the labels; nothing picks a winner by itself.

    certainty: "verified" = proven by code from the words (two amounts, "Android only" + "iPhone too");
               "potential" = noticed by the AI, both quotes checked by code, the clash itself not proven.
    status: open → resolved (by the client's accepted answer, or the freelancer's decision) or dismissed
            ("not a conflict"); it can be reopened. Every change is added to `history`.
    """

    id: str
    type: ConflictType
    status: Literal["open", "resolved", "dismissed"] = "open"
    certainty: Literal["verified", "potential"]
    found_by: Literal["code", "ai"]
    item_ids: list[str] = Field(default_factory=list)  # the points on each side
    evidence: list[Evidence]  # both statements, in reading order
    explanation: str
    question: str  # the one question that settles it
    options: list[str] = Field(default_factory=list)
    resolution: str | None = None
    resolved_by: Literal["client", "freelancer"] | None = None
    resolved_at: str | None = None
    history: list[ConflictEvent] = Field(default_factory=list)


# FR-33: what kind of question it is
QuestionKind = Literal["functional", "technical", "content", "planning"]
# FR-33: where it comes from: the client's own (vague) words, two statements that disagree, a feature the client
# asked for (a dependency of it), a decision every project of this type needs, or the freelancer
QuestionBasis = Literal["client_words", "conflict", "feature", "project", "freelancer", "reference"]


class Question(BaseModel):
    id: str
    rank: int
    text: str
    why_it_matters: str
    options: list[str] = Field(default_factory=list)
    blocks: list[Category] = Field(default_factory=list)
    item_id: str | None = None
    priority: Literal["essential", "important", "refinement"] = "important"  # FR-29
    conflict_id: str | None = None  # M1c: this question settles a conflict
    # FR-33: why this question exists, traceable to the request. Older saved projects have none of these.
    kind: QuestionKind | None = None
    basis: QuestionBasis | None = None
    evidence: list[Evidence] = Field(default_factory=list)  # the client's exact words it comes from
    trace: str = ""  # one plain line: "You wrote “quickly”" / "Needed because you asked for online payments…"


class ChecklistItem(BaseModel):
    id: str
    text: str
    done: bool = False
    source: Source = "client"


StepId = Literal["privacy", "extractor", "referee", "gaps", "checker", "questions", "brief"]
StepStatus = Literal["working", "done", "skipped", "failed"]


class Step(BaseModel):
    """FR-26: one real step of the pipeline, as shown on screen ("agents at work")."""

    id: StepId
    status: StepStatus
    detail: str = ""  # the real result in plain words, e.g. "Found 9 points"
    model: str | None = None  # the AI family that did it, e.g. "Gemma (Google)"; None = plain code
    secs: float | None = None


Short = Annotated[str, Field(max_length=160)]


class DesignInfo(BaseModel):
    """What an AI saw in a screenshot of a website, app or design the client shared as an example ("like this").
    It is ALIGNORA's description, never the client's words: nothing in it can be quoted or Confirmed."""

    what: str = Field(default="", max_length=200)  # "Home page of an online clothing store"
    sections: list[Short] = Field(default_factory=list, max_length=12)  # top to bottom
    style: list[Short] = Field(default_factory=list, max_length=8)  # colours, fonts, spacing, mood
    elements: list[Short] = Field(default_factory=list, max_length=12)  # things a visitor can use
    words: str = Field(default="", max_length=1500)  # main headings and labels read in it (not the client's words)


class DesignRef(DesignInfo):
    """A design example attached to a request: which image card it was."""

    label: str = Field(pattern=r"^Image [1-5]$")


class Review(BaseModel):
    project_type: ProjectType
    project_name: str
    summary: str
    sentences: list[Sentence]
    items: list[Item]
    questions: list[Question]
    deliverables: list[ChecklistItem]
    mode: Literal["full", "partial"] = "full"
    warnings: list[str] = Field(default_factory=list)
    instruction_sentences: list[str] = Field(default_factory=list)  # NFR-8: sentences that try to order the AI
    steps: list[Step] = Field(default_factory=list)  # FR-26: how this review was made
    conflicts: list[Conflict] = Field(default_factory=list)  # M1c: statements that can't both be true
    reading_aids: list[ReadingAid] = Field(default_factory=list)  # FR-38: spelling help given to the extractor
    references: list[DesignRef] = Field(default_factory=list)  # FR-37: design examples the client shared (masked)


class RequestPart(BaseModel):
    """FR-37: one piece of the request: the typed message (label None), the checked text of one image, or
    (FR-18) the client's messages from an imported WhatsApp chat."""

    label: str | None = Field(default=None, pattern=r"^(Image [1-5]|WhatsApp chat)$")
    text: str


class ReviewRequest(BaseModel):
    text: str
    project_type: ProjectType | Literal["auto"] = "auto"
    # FR-37: when given, the request is these parts in order (text is then rebuilt from them), so every
    # sentence remembers which image it came from. Without parts, everything works as before.
    parts: list[RequestPart] = Field(default_factory=list, max_length=7)  # typed + chat + 5 images
    # FR-38: spelling hints the user switched off (lower case). The hints themselves are always worked out here.
    aids_off: list[str] = Field(default_factory=list, max_length=100)
    # FR-37: screenshots of a website, app or design the client shared as an example, as the AI described them.
    references: list[DesignRef] = Field(default_factory=list, max_length=5)

    @model_validator(mode="after")
    def _join_parts(self) -> "ReviewRequest":
        if self.parts:
            self.text = "\n\n".join(p.text for p in self.parts)
        return self

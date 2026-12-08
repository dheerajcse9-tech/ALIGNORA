"""The data contract. Mirrors frontend/src/types.ts and docs/03-design.md: change them together."""

from typing import Literal

from pydantic import BaseModel, Field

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


class ClientAnswerEvidence(BaseModel):
    """FR-17: the client settled this point by answering a question (instead of a quote from the request)."""

    question_id: str
    text: str
    answered_at: str  # ISO date-time


class Because(BaseModel):
    """FR-28: the client's words that made a follow-up decision relevant. It is NOT a quote of the decision."""

    quote: str
    sentence_ids: list[str] = Field(default_factory=list)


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


class Question(BaseModel):
    id: str
    rank: int
    text: str
    why_it_matters: str
    options: list[str] = Field(default_factory=list)
    blocks: list[Category] = Field(default_factory=list)
    item_id: str | None = None
    priority: Literal["essential", "important", "refinement"] = "important"  # FR-29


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


class ReviewRequest(BaseModel):
    text: str
    project_type: ProjectType | Literal["auto"] = "auto"

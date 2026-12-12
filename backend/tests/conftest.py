"""Test helpers: a FAKE model, so tests are fast, free and never call the real API."""

import os

# Tests use production-like settings, whatever is in a developer's local .env file
# (environment variables win over .env). Set before the app is imported.
os.environ["COOKIE_SECURE"] = "true"
os.environ["DATABASE_URL"] = "sqlite://"
os.environ["EMAIL_DNS_CHECK"] = "false"  # no network in tests; DNS is tested with a fake
os.environ["GOOGLE_CLIENT_ID"] = ""
os.environ["GOOGLE_CLIENT_SECRET"] = ""

import json  # noqa: E402

import pytest

from app.config import Settings
from app.llm.provider import LLMError


class FakeProvider:
    """Answers by agent (detected from the instructions). Each answer can be a dict (sent as JSON),
    a raw string (e.g. broken JSON), an LLMError to raise, or a list used one per call."""

    def __init__(self, extractor=None, verifier=None, clarifier=None, reader=None, translator=None, summarizer=None):
        self.script = {
            "extractor": extractor,
            "verifier": verifier,
            "clarifier": clarifier,
            "reader": reader,
            "translator": translator,
            "summarizer": summarizer,
        }
        self.calls: list[dict] = []

    @staticmethod
    def agent(instructions: str) -> str:
        if "strict reviewer" in instructions:
            return "verifier"
        if "short, friendly questions" in instructions:
            return "clarifier"
        if "You translate a freelancer's questions" in instructions:
            return "translator"
        if "You summarise a client's chat replies" in instructions:
            return "summarizer"
        return "extractor"

    async def complete(self, model, instructions, user_input, max_tokens):
        agent = self.agent(instructions)
        self.calls.append({"agent": agent, "model": model, "input": user_input})
        answer = self.script[agent]
        if isinstance(answer, list):
            answer = answer.pop(0) if len(answer) > 1 else answer[0]
        if answer is None:
            raise LLMError("no scripted answer")
        if isinstance(answer, Exception):
            raise answer
        if callable(answer):
            answer = answer(model, user_input)
        return answer if isinstance(answer, str) else json.dumps(answer)

    async def read_image(self, model, instructions, image_b64, mime, max_tokens):
        """FR-37: the scripted reply for "Understand with AI"; records the call without the image itself."""
        self.calls.append({"agent": "reader", "model": model, "mime": mime, "chars": len(image_b64)})
        answer = self.script["reader"]
        if isinstance(answer, list):
            answer = answer.pop(0) if len(answer) > 1 else answer[0]
        if isinstance(answer, Exception):
            raise answer
        if answer is None:
            raise LLMError("no scripted answer")
        return answer


@pytest.fixture
def settings() -> Settings:
    return Settings(adaption_api_key="test", model_a="model-a", model_b="model-b")


CAFE = "Hi! Need a modern website for my café quickly pls, opening soon.\nI'll send the logo. Call me on 98765 43210"

CAFE_EXTRACT = {
    "project_type": "website",
    "project_name": "Café website",
    "items": [
        {
            "label": "confirmed",
            "category": "deliverable",
            "title": "Café website",
            "quote": "website for my café",
            "sentence_id": "S1",
        },
        {"label": "unclear", "category": "style", "title": "Style: “modern”", "quote": "modern", "sentence_id": "S1"},
        {
            "label": "unclear",
            "category": "deadline",
            "title": "Timeline: “quickly”",
            "quote": "quickly",
            "sentence_id": "S1",
        },
        # Wrong sentence id: the referee must correct it to S2.
        {
            "label": "confirmed",
            "category": "responsibilities",
            "title": "Logo from client",
            "quote": "I’ll send the logo",
            "sentence_id": "S1",
        },
        # Invented: "5 pages" is not in the request. The referee must reject it.
        {"label": "confirmed", "category": "pages", "title": "5 pages", "quote": "5 pages", "sentence_id": "S1"},
        # Broken item (bad category): dropped, the rest survives.
        {"label": "confirmed", "category": "colour", "title": "Blue", "quote": "café", "sentence_id": "S1"},
    ],
    "deliverables": [{"text": "Café website", "quote": "website for my café", "sentence_id": "S1"}],
}


@pytest.fixture(autouse=True)
def fresh_database():
    """Every test gets its own empty in-memory database: no files, no leftovers between tests."""
    from app import auth, chat, client_links, intake, main
    from app.db import Database

    main.app.state.db = Database("sqlite://")
    main.app.state.db.create_tables()
    auth._ATTEMPTS.clear()
    client_links._HITS.clear()
    intake._HITS.clear()
    chat._HITS.clear()
    chat._AI_HITS.clear()
    chat._TRANSLATIONS.clear()
    yield

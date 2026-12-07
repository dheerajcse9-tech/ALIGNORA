"""FR-26: each real step of the pipeline is reported as it happens, with a real result."""

import copy
import json

import pytest
from fastapi.testclient import TestClient

from app import main
from app.llm.provider import LLMError
from app.pipeline import run_review
from tests.conftest import CAFE, CAFE_EXTRACT, FakeProvider

ORDER = ["privacy", "extractor", "referee", "gaps", "checker", "questions", "brief"]


def cafe_fake(**over):
    args = {
        "extractor": copy.deepcopy(CAFE_EXTRACT),
        "verifier": {"checks": [{"id": "i1", "verdict": "stated", "reason": ""}]},
        "clarifier": {"questions": [{"item_id": "m-budget", "text": "What budget works?", "options": []}]},
    }
    return FakeProvider(**(args | over))


async def test_every_step_reports_start_and_real_result(settings):
    seen = []
    r = await run_review(CAFE, "auto", cafe_fake(), settings, emit=seen.append)

    # Live events: each step says "working" before it says "done"
    for step in ORDER:
        statuses = [s.status for s in seen if s.id == step]
        assert statuses == ["working", "done"], (step, statuses)
    # The finished review keeps one final record per step, in the order they ran
    assert [s.id for s in r.steps] == ORDER and all(s.status == "done" for s in r.steps)
    by = {s.id: s for s in r.steps}
    assert by["privacy"].detail.startswith("4 sentences") and "hid 1 phone number" in by["privacy"].detail
    assert by["extractor"].model == "model-a" and "Found 6 points" in by["extractor"].detail
    assert "rejected 2 not found" in by["referee"].detail  # the invented "5 pages" and the broken item
    assert by["checker"].model == "model-b" and "Agreed on 1 of" in by["checker"].detail
    assert by["referee"].model is None and by["gaps"].model is None  # plain code, not AI
    assert by["extractor"].secs is not None


async def test_a_failed_ai_step_says_so(settings):
    r = await run_review(CAFE, "auto", cafe_fake(verifier=LLMError("down")), settings)
    checker = next(s for s in r.steps if s.id == "checker")
    assert checker.status == "failed" and "checked by code only" in checker.detail


async def test_partial_result_explains_each_step(settings):
    r = await run_review(CAFE, "auto", cafe_fake(extractor=LLMError("down")), settings)
    by = {s.id: s for s in r.steps}
    assert r.mode == "partial"
    assert by["extractor"].status == "failed" and "partial" in by["extractor"].detail
    assert by["referee"].status == "skipped" and by["checker"].status == "skipped"
    assert by["gaps"].status == "done"


@pytest.fixture
def client():
    fake = cafe_fake()
    main.app.dependency_overrides[main.get_provider] = lambda: fake
    main._CACHE.clear()
    main._HITS.clear()
    with TestClient(main.app) as c:
        yield c
    main.app.dependency_overrides.clear()


def events(res):
    return [json.loads(line) for line in res.text.splitlines() if line.strip()]


def test_stream_sends_steps_then_the_result(client):
    res = client.post("/api/review/stream", json={"text": CAFE})
    assert res.status_code == 200 and res.headers["content-type"].startswith("application/x-ndjson")
    ev = events(res)
    assert [e["type"] for e in ev][-1] == "result"
    steps = [e["step"]["id"] for e in ev if e["type"] == "step"]
    assert steps[0] == "privacy" and steps[-1] == "brief" and len(steps) == 14  # 7 steps × (working + done)
    assert ev[-1]["review"]["mode"] == "full" and len(ev[-1]["review"]["steps"]) == 7

    # Same message again: answered from memory, with the steps recorded when it really ran
    again = events(client.post("/api/review/stream", json={"text": CAFE}))
    assert [e["type"] for e in again] == ["cached", "result"]
    assert again[-1]["review"]["steps"] == ev[-1]["review"]["steps"]


def test_stream_bad_input_is_a_normal_error(client):
    res = client.post("/api/review/stream", json={"text": "  "})
    assert res.status_code == 400 and "Paste a client request" in res.json()["detail"]

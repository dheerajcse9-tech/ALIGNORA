"""The real Adaption client, tested against a fake HTTP server (httpx.MockTransport): no network."""

import httpx
import pytest

from app.config import Settings
from app.llm.provider import AdaptionProvider, LLMError, RateLimiter, call_json, parse_json_object


def provider(responses: list[httpx.Response], seen: list[dict]) -> AdaptionProvider:
    def handler(request: httpx.Request) -> httpx.Response:
        seen.append({"auth": request.headers["authorization"], "body": request.content})
        return responses.pop(0)

    p = AdaptionProvider(Settings(adaption_api_key="k"), transport=httpx.MockTransport(handler))
    p.RETRY_WAITS = (0.0, 0.0)
    p.MAX_RETRY_AFTER = 0.0
    return p


async def test_retries_on_rate_limit_then_succeeds():
    seen: list[dict] = []
    p = provider([httpx.Response(429), httpx.Response(200, json={"output_text": '{"ok": 1}'})], seen)
    assert await p.complete("m", "i", "x", 100) == '{"ok": 1}'
    assert len(seen) == 2 and seen[0]["auth"] == "Bearer k"
    assert b'"store":false' in seen[0]["body"] and b'"agentic_memory":false' in seen[0]["body"]


async def test_gives_up_after_retries_and_on_empty_answers():
    p = provider([httpx.Response(429)] * 3, [])
    with pytest.raises(LLMError, match="HTTP 429"):
        await p.complete("m", "i", "x", 100)
    p = provider([httpx.Response(200, json={"output": [], "output_text": ""})], [])
    with pytest.raises(LLMError, match="empty"):
        await p.complete("m", "i", "x", 100)


async def test_missing_key_fails_fast_without_calling_the_api():
    p = AdaptionProvider(Settings(adaption_api_key=""))
    with pytest.raises(LLMError, match="not set"):
        await p.complete("m", "i", "x", 100)


def test_parse_json_object_handles_fences_and_prose():
    assert parse_json_object('Sure!\n```json\n{"a": [1, 2]}\n```') == {"a": [1, 2]}
    with pytest.raises(ValueError):
        parse_json_object("no json here")


class FakeClock:
    """Time that only moves when someone 'sleeps', so a minute of traffic takes no real time."""

    def __init__(self):
        self.now = 0.0
        self.sleeps: list[float] = []

    def __call__(self) -> float:
        return self.now

    async def sleep(self, secs: float) -> None:
        self.sleeps.append(secs)
        self.now += secs


async def test_rate_limiter_queues_calls_beyond_the_limit():
    clock = FakeClock()
    rl = RateLimiter(limit=3, window=60, clock=clock, sleep=clock.sleep)
    waits = [await rl.acquire(max_wait=100) for _ in range(3)]
    assert waits == [0, 0, 0]  # first three go at once
    clock.now = 10
    assert await rl.acquire(max_wait=100) == 50  # the 4th waits until the 1st is a minute old
    assert clock.now == 60


async def test_rate_limiter_gives_up_when_the_queue_is_too_long():
    clock = FakeClock()
    rl = RateLimiter(limit=2, window=60, clock=clock, sleep=clock.sleep)
    await rl.acquire(5)
    await rl.acquire(5)
    with pytest.raises(LLMError, match="busy"):
        await rl.acquire(max_wait=30)  # would need 60 s
    clock.now = 61
    assert await rl.acquire(5) == 0  # a minute later there is room again


async def test_429_waits_as_long_as_retry_after_says(monkeypatch):
    slept: list[float] = []

    async def fake_sleep(secs):
        slept.append(secs)

    monkeypatch.setattr("app.llm.provider.asyncio.sleep", fake_sleep)
    p = provider(
        [httpx.Response(429, headers={"retry-after": "14"}), httpx.Response(200, json={"output_text": "ok"})], []
    )
    p.MAX_RETRY_AFTER = 20.0
    assert await p.complete("m", "i", "x", 100) == "ok"
    assert slept == [14.0]


async def test_a_busy_queue_does_not_burn_the_backup_model():
    class Busy:
        calls = 0

        async def complete(self, model, instructions, user_input, max_tokens):
            Busy.calls += 1
            raise LLMError("busy: the next free AI slot is in 50s")

    with pytest.raises(LLMError, match="busy"):
        await call_json(Busy(), ["a", "b"], "i", "x", dict)  # type: ignore[arg-type]
    assert Busy.calls == 1

"""The real Adaption client, tested against a fake HTTP server (httpx.MockTransport): no network."""

import httpx
import pytest

from app.config import Settings
from app.llm.provider import AdaptionProvider, LLMError, parse_json_object


def provider(responses: list[httpx.Response], seen: list[dict]) -> AdaptionProvider:
    def handler(request: httpx.Request) -> httpx.Response:
        seen.append({"auth": request.headers["authorization"], "body": request.content})
        return responses.pop(0)

    p = AdaptionProvider(Settings(adaption_api_key="k"), transport=httpx.MockTransport(handler))
    p.RETRY_WAITS = (0.0, 0.0)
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

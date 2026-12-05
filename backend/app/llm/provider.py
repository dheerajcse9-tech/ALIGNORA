"""The only place that talks to an AI model (NFR-3).

- `LLMProvider` is an interface: the pipeline depends on it, not on Adaption (dependency inversion),
  so tests use a fake provider and never call the real API.
- `call_json` asks for JSON, validates it with Pydantic, retries once with the error,
  then falls back to the next model. If everything fails it raises LLMError and the
  pipeline shows a rule-based partial result instead of crashing.
"""

import asyncio
import json
import logging
import time
from typing import Protocol, TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from ..config import Settings

log = logging.getLogger("alignora.llm")
T = TypeVar("T", bound=BaseModel)


class LLMError(Exception):
    """A model call failed (network, HTTP error, timeout, or no usable JSON)."""


class LLMProvider(Protocol):
    async def complete(self, model: str, instructions: str, user_input: str, max_tokens: int) -> str: ...


class AdaptionProvider:
    """Adaption Responses API. Client text is never stored: store=False, agentic_memory off."""

    RETRY_STATUS = {429, 500, 502, 503, 504}
    RETRY_WAITS = (1.0, 2.5)  # seconds; a busy model usually frees up quickly

    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = settings
        self.client = httpx.AsyncClient(
            base_url=settings.adaption_base_url,
            timeout=settings.llm_timeout_s,
            headers={"Authorization": f"Bearer {settings.adaption_api_key}"},
            transport=transport,
        )

    async def complete(self, model: str, instructions: str, user_input: str, max_tokens: int) -> str:
        if not self.settings.adaption_api_key:
            raise LLMError("ADAPTION_API_KEY is not set")
        body = {
            "model": model,
            "instructions": instructions,
            "input": user_input,
            "temperature": 0,
            "max_output_tokens": max_tokens,
            "agentic_memory": False,
            "store": False,
        }
        start = time.perf_counter()
        for wait in (*self.RETRY_WAITS, None):
            try:
                res = await self.client.post("/responses", json=body)
            except httpx.HTTPError as e:
                raise LLMError(f"{model}: network error {type(e).__name__}") from e
            if res.status_code not in self.RETRY_STATUS or wait is None:
                break
            # Rate limited or briefly unavailable: wait and try the same model again.
            log.info("llm model=%s status=%s retrying in %.1fs", model, res.status_code, wait)
            await asyncio.sleep(wait)
        secs = time.perf_counter() - start
        if res.status_code != 200:
            log.warning("llm model=%s status=%s secs=%.1f", model, res.status_code, secs)
            raise LLMError(f"{model}: HTTP {res.status_code}")
        data = res.json()
        text = data.get("output_text") or "".join(
            part.get("text", "")
            for item in data.get("output", [])
            if item.get("type") == "message"
            for part in item.get("content", [])
        )
        usage = data.get("usage") or {}
        # Log size and speed only, never the request text (NFR-4).
        log.info("llm model=%s secs=%.1f out_tokens=%s chars=%d", model, secs, usage.get("output_tokens"), len(text))
        if not text.strip():
            raise LLMError(f"{model}: empty answer")
        return text

    async def aclose(self) -> None:
        await self.client.aclose()


def parse_json_object(text: str) -> dict:
    """Pull the first JSON object out of a reply (models sometimes add ```json fences or a sentence)."""
    start = text.find("{")
    if start == -1:
        raise ValueError("no JSON object in the reply")
    obj, _ = json.JSONDecoder().raw_decode(text[start:])
    if not isinstance(obj, dict):
        raise ValueError("the reply is not a JSON object")
    return obj


async def call_json(
    provider: LLMProvider,
    models: list[str],
    instructions: str,
    user_input: str,
    schema: type[T],
    max_tokens: int = 3000,
) -> tuple[T, str]:
    """Returns (validated output, model used). Raises LLMError if every model fails."""
    last_error: Exception | None = None
    for model in models:
        prompt = user_input
        for attempt in (1, 2):
            try:
                raw = await provider.complete(model, instructions, prompt, max_tokens)
            except LLMError as e:
                last_error = e
                break  # network/HTTP problem: try the next model straight away
            try:
                return schema.model_validate(parse_json_object(raw)), model
            except (ValueError, ValidationError) as e:
                last_error = e
                log.warning("llm model=%s attempt=%d invalid JSON: %s", model, attempt, type(e).__name__)
                problem = str(e).splitlines()[0][:300]
                prompt = (
                    f"{user_input}\n\nYour previous reply could not be used ({problem}). "
                    "Reply again with ONLY the JSON object described in the instructions."
                )
    raise LLMError(f"all models failed: {last_error}")

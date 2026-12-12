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
from collections import deque
from collections.abc import Awaitable, Callable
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

    async def read_image(self, model: str, instructions: str, image_b64: str, mime: str, max_tokens: int) -> str: ...


class RateLimiter:
    """At most `limit` calls in any `window` seconds; extra calls WAIT their turn instead of failing.

    Adaption allows 25 calls a minute per API key, shared by all models (checked 2026-12-05), and a
    review needs about 3 calls. Each caller books the earliest free time slot, then sleeps until it.
    If the wait would be longer than `max_wait`, it gives up at once (the pipeline then shows a partial result).
    """

    def __init__(
        self,
        limit: int,
        window: float = 60.0,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ):
        self.limit, self.window, self.clock, self.sleep = limit, window, clock, sleep
        self.slots: deque[float] = deque()  # start times already booked, oldest first

    async def acquire(self, max_wait: float) -> float:
        """Waits for a free slot; returns how long it waited."""
        now = self.clock()
        while len(self.slots) > self.limit or (self.slots and self.slots[0] <= now - self.window):
            self.slots.popleft()
        start = now if len(self.slots) < self.limit else max(now, self.slots[-self.limit] + self.window)
        wait = start - now
        if wait > max_wait:
            raise LLMError(f"busy: the next free AI slot is in {wait:.0f}s")
        self.slots.append(start)  # booked before sleeping, so the next caller sees it (no await in between)
        if wait > 0:
            log.info("llm queue wait=%.1fs", wait)
            await self.sleep(wait)
        return wait


class AdaptionProvider:
    """Adaption Responses API. Client text is never stored: store=False, agentic_memory off."""

    RETRY_STATUS = {429, 500, 502, 503, 504}
    RETRY_WAITS = (1.0, 2.5)  # seconds, for 5xx; for 429 we wait as long as Retry-After says
    MAX_RETRY_AFTER = 20.0

    def __init__(self, settings: Settings, transport: httpx.AsyncBaseTransport | None = None):
        self.settings = settings
        self.limiter = RateLimiter(settings.llm_requests_per_minute)
        self.client = httpx.AsyncClient(
            base_url=settings.adaption_base_url,
            timeout=settings.llm_timeout_s,
            headers={"Authorization": f"Bearer {settings.adaption_api_key}"},
            transport=transport,
        )

    async def complete(self, model: str, instructions: str, user_input: str, max_tokens: int) -> str:
        return await self._send(model, instructions, user_input, max_tokens)

    async def read_image(self, model: str, instructions: str, image_b64: str, mime: str, max_tokens: int) -> str:
        """FR-37: one image (base64) goes to a model that can see images. Only on the user's request."""
        message = {
            "type": "message",
            "role": "user",
            "content": [
                {"type": "input_text", "text": "Look at this image and reply as the instructions say."},
                {"type": "input_image", "image_url": f"data:{mime};base64,{image_b64}"},
            ],
        }
        return await self._send(model, instructions, [message], max_tokens)

    async def _send(self, model: str, instructions: str, user_input: str | list, max_tokens: int) -> str:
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
            await self.limiter.acquire(self.settings.llm_queue_max_s)
            try:
                res = await self.client.post("/responses", json=body)
            except httpx.HTTPError as e:
                raise LLMError(f"{model}: network error {type(e).__name__}") from e
            if res.status_code not in self.RETRY_STATUS or wait is None:
                break
            if res.status_code == 429:  # the server says how long to wait; waiting less just wastes a call
                wait = min(_retry_after(res, default=5.0), self.MAX_RETRY_AFTER)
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


def _retry_after(res: httpx.Response, default: float) -> float:
    try:
        return max(0.0, float(res.headers.get("retry-after", default)))
    except ValueError:
        return default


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
                if str(e).startswith("busy"):
                    raise  # the limit is shared by every model: another model would wait just as long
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

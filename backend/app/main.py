"""ALIGNORA API: one FastAPI app. Guest mode: no login needed for a review."""

import asyncio
import hashlib
import json
import logging
import time
from collections import OrderedDict, defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse

from . import auth, chat, client_links, documents, emails, google_auth, intake, payments, projects, proposals, teams
from .config import get_settings
from .db import Database
from .deps import client_ip, get_provider
from .llm.provider import AdaptionProvider, LLMProvider
from .mailer import make_mailer
from .payments import make_gateway
from .pipeline import run_review
from .preprocess import mask_contacts, preprocess, preprocess_parts
from .schemas import Review, ReviewRequest
from .spelling import find_aids

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("alignora.api")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.provider = AdaptionProvider(settings)
    if not hasattr(app.state, "mailer"):  # tests put a fake one here
        app.state.mailer = make_mailer(settings)
    if not hasattr(app.state, "payments"):  # tests put their own gateway here
        app.state.payments = make_gateway(settings)
    if not hasattr(app.state, "db"):  # tests put their own in-memory database here
        app.state.db = Database(settings.database_url)
    app.state.db.create_tables()
    yield
    await app.state.provider.aclose()


app = FastAPI(title="ALIGNORA API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins,
    allow_origin_regex=settings.allowed_origin_regex or None,
    allow_methods=["GET", "POST", "PATCH", "DELETE"],
    allow_headers=["Content-Type"],
    allow_credentials=True,
)


@app.middleware("http")
async def never_cache(request: Request, call_next):
    """Every API answer is personal or fresh (login, projects, reviews). No proxy or browser may keep a copy,
    or one person's answer could be shown to another (Vercel forwards /api to this server, docs/09-deploy.md)."""
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    response.headers["Vary"] = "Cookie"
    return response


app.include_router(auth.router)
app.include_router(google_auth.router)
app.include_router(projects.router)
app.include_router(client_links.owner_router)
app.include_router(client_links.public_router)
app.include_router(chat.router)
app.include_router(chat.form_router)
app.include_router(chat.copy_router)
app.include_router(client_links.project_router)
app.include_router(documents.owner_router)
app.include_router(documents.public_router)
app.include_router(proposals.rate_router)
app.include_router(proposals.owner_router)
app.include_router(proposals.public_router)
app.include_router(intake.router)
app.include_router(teams.router)
app.include_router(emails.router)
app.include_router(teams.invites_router)
app.include_router(payments.router)


# NFR-7: identical requests are answered from memory (saves time and credits during judging).
_CACHE: OrderedDict[str, Review] = OrderedDict()
CACHE_SIZE = 200

# NFR-8: simple per-IP rate limit (in memory; fine for one server).
_HITS: defaultdict[str, deque[float]] = defaultdict(deque)


def check_rate_limit(ip: str) -> None:
    now = time.monotonic()
    hits = _HITS[ip]
    while hits and now - hits[0] > 60:
        hits.popleft()
    if len(hits) >= settings.rate_limit_per_minute:
        raise HTTPException(429, "Too many reviews in one minute. Please wait a moment and try again.")
    hits.append(now)


@app.get("/api/health")
async def health() -> dict:
    return {"status": "ok", "service": "alignora", "version": app.version}


def _validate(body: ReviewRequest) -> str:
    text = body.text
    if not text.strip():
        raise HTTPException(400, "Paste a client request first, or try one of the samples.")
    if len(text) > settings.max_chars:
        raise HTTPException(
            400,
            f"That is {len(text):,} characters. The limit is {settings.max_chars:,}: "
            "paste the most important part of the thread.",
        )
    return text


def _cache_key(body: ReviewRequest) -> str:
    off = ",".join(sorted({w.lower() for w in body.aids_off}))
    examples = json.dumps([r.model_dump() for r in body.references], sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(f"{off}\n{examples}\n{_text_key(body)}".encode()).hexdigest()


def _text_key(body: ReviewRequest) -> str:
    if body.parts:  # FR-37: the same words from different images are a different review (sentence labels differ)
        text = "\n".join(f"{p.label or ''}\x1f{mask_contacts(p.text).strip()}" for p in body.parts)
        return f"{body.project_type}\nparts\n{text}"
    return f"{body.project_type}\n{mask_contacts(body.text).strip()}"


def _parts(body: ReviewRequest) -> list[tuple[str | None, str]] | None:
    return [(p.label, p.text) for p in body.parts] or None


@app.post("/api/spelling")
async def spelling(body: ReviewRequest) -> dict:
    """FR-38: the spelling hints for a request, by code only (no AI, nothing stored). Shown on /new as you type."""
    text = _validate(body)
    sentences = preprocess_parts(_parts(body)) if body.parts else preprocess(text)
    return {"aids": [a.model_dump() for a in find_aids(sentences)]}


def _from_cache(key: str) -> Review | None:
    if key in _CACHE:
        _CACHE.move_to_end(key)
        log.info("review cache hit")
        return _CACHE[key]
    return None


def _remember(key: str, result: Review) -> None:
    if result.mode == "full":  # never cache a partial result: next time the AI may be back
        _CACHE[key] = result
        if len(_CACHE) > CACHE_SIZE:
            _CACHE.popitem(last=False)


NO_WORDS = "We couldn't find any words to analyse. Paste the client's message as text."


@app.post("/api/review", response_model=Review)
async def review(body: ReviewRequest, request: Request, provider: LLMProvider = Depends(get_provider)) -> Review:
    text = _validate(body)
    key = _cache_key(body)
    if cached := _from_cache(key):
        return cached
    check_rate_limit(client_ip(request))
    try:
        result = await run_review(
            text,
            body.project_type,
            provider,
            settings,
            parts=_parts(body),
            aids_off=body.aids_off,
            references=body.references,
        )
    except ValueError as e:
        raise HTTPException(400, NO_WORDS) from e
    _remember(key, result)
    return result


@app.post("/api/review/stream")
async def review_stream(
    body: ReviewRequest, request: Request, provider: LLMProvider = Depends(get_provider)
) -> StreamingResponse:
    """FR-26: the same review, but each real step is sent the moment it happens, one JSON object per line:
    {"type": "step", "step": {...}} … then {"type": "result", "review": {...}} or {"type": "error", "message": "..."}.
    A remembered review sends {"type": "cached"} first; its steps are the ones recorded when it really ran."""
    text = _validate(body)  # bad input still gets a normal 400 answer
    key = _cache_key(body)
    cached = _from_cache(key)
    if cached is None:
        check_rate_limit(client_ip(request))
    queue: asyncio.Queue[dict | None] = asyncio.Queue()

    async def work() -> None:
        try:
            if cached is not None:
                queue.put_nowait({"type": "cached"})
                result = cached
            else:
                result = await run_review(
                    text,
                    body.project_type,
                    provider,
                    settings,
                    emit=lambda step: queue.put_nowait({"type": "step", "step": step.model_dump(mode="json")}),
                    parts=_parts(body),
                    aids_off=body.aids_off,
                    references=body.references,
                )
                _remember(key, result)
            queue.put_nowait({"type": "result", "review": result.model_dump(mode="json")})
        except ValueError:
            queue.put_nowait({"type": "error", "message": NO_WORDS})
        except Exception:
            log.exception("streamed review failed")
            queue.put_nowait({"type": "error", "message": "Something went wrong on our side. Please try again."})
        finally:
            queue.put_nowait(None)

    task = asyncio.create_task(work())

    async def lines():
        try:
            while (event := await queue.get()) is not None:
                yield json.dumps(event, ensure_ascii=False) + "\n"
        finally:
            if not task.done():  # the browser went away: stop spending AI calls
                task.cancel()

    # X-Accel-Buffering: ask proxies to pass each line on at once instead of collecting the whole answer.
    return StreamingResponse(lines(), media_type="application/x-ndjson", headers={"X-Accel-Buffering": "no"})

"""ALIGNORA API: one FastAPI app. Guest mode: no login needed for a review."""

import hashlib
import logging
import time
from collections import OrderedDict, defaultdict, deque
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware

from . import auth, client_links, projects
from .config import get_settings
from .db import Database
from .llm.provider import AdaptionProvider, LLMProvider
from .pipeline import run_review
from .preprocess import mask_contacts
from .schemas import Review, ReviewRequest

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
log = logging.getLogger("alignora.api")
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    app.state.provider = AdaptionProvider(settings)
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
app.include_router(projects.router)
app.include_router(client_links.owner_router)
app.include_router(client_links.public_router)


def get_provider(request: Request) -> LLMProvider:
    return request.app.state.provider


# NFR-7: identical requests are answered from memory (saves time and credits during judging).
_CACHE: OrderedDict[str, Review] = OrderedDict()
CACHE_SIZE = 200

# NFR-8: simple per-IP rate limit (in memory; fine for one server).
_HITS: defaultdict[str, deque[float]] = defaultdict(deque)


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    return forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "?")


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


@app.post("/api/review", response_model=Review)
async def review(body: ReviewRequest, request: Request, provider: LLMProvider = Depends(get_provider)) -> Review:
    text = body.text
    if not text.strip():
        raise HTTPException(400, "Paste a client request first, or try one of the samples.")
    if len(text) > settings.max_chars:
        raise HTTPException(
            400,
            f"That is {len(text):,} characters. The limit is {settings.max_chars:,}: "
            "paste the most important part of the thread.",
        )

    key = hashlib.sha256(f"{body.project_type}\n{mask_contacts(text).strip()}".encode()).hexdigest()
    if key in _CACHE:
        _CACHE.move_to_end(key)
        log.info("review cache hit")
        return _CACHE[key]

    check_rate_limit(client_ip(request))
    try:
        result = await run_review(text, body.project_type, provider, settings)
    except ValueError as e:
        raise HTTPException(400, "We couldn't find any words to analyse. Paste the client's message as text.") from e

    if result.mode == "full":  # never cache a partial result: next time the AI may be back
        _CACHE[key] = result
        if len(_CACHE) > CACHE_SIZE:
            _CACHE.popitem(last=False)
    return result

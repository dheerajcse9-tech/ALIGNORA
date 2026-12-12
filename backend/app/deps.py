"""Small request helpers shared by the routers (kept apart from main.py so routers can import them)."""

from fastapi import Request

from .llm.provider import LLMProvider
from .mailer import Mailer


def get_provider(request: Request) -> LLMProvider:
    return request.app.state.provider


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    return forwarded.split(",")[0].strip() if forwarded else (request.client.host if request.client else "?")


def get_mailer(request: Request) -> Mailer:
    """FR-24: Resend when its keys are set, otherwise a mailer that sends nothing (tests put a fake one here)."""
    return request.app.state.mailer

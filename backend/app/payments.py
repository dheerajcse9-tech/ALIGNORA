"""Plans and payments in Razorpay TEST MODE (FR-43, NFR-11).

How a payment works (no real money, ever):
1. The page asks us for an order: we ask Razorpay's Orders API for one (server to server, with the secret key), and
   keep it as a `payments` row ("created").
2. The browser opens Razorpay's own checkout window with that order. Card or UPI details go to Razorpay only,
   never through this server.
3. Razorpay hands the browser three values: order id, payment id and a signature. The browser sends them here.
4. We work out the signature ourselves: HMAC-SHA256 of "<order id>|<payment id>" with the secret key. Only if it
   matches, and the order is this user's, does Pro turn on for 30 days. Anything else changes nothing.

Only test keys ("rzp_test_…") are accepted: live keys are refused, so a misconfigured server can't charge anyone.
Every feature stays on Free; Pro adds only a business name and logo on documents and proposals.
"""

import base64
import hashlib
import hmac
import logging
from datetime import UTC, datetime, timedelta
from typing import Literal, Protocol

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .auth import current_user, get_db, optional_user
from .config import Settings
from .models import Payment, User, now

log = logging.getLogger("alignora.payments")

PRO_PRICE = 49900  # in paise: ₹499
PRO_DAYS = 30
CURRENCY = "INR"
LOGO_MAX_BYTES = 150_000
NAME_MAX = 80

router = APIRouter(prefix="/api/billing", tags=["payments"])


# ---------- the gateway (real Razorpay test mode, or "not set up") ----------
class Gateway(Protocol):
    available: bool
    reason: str  # why it isn't available ("" when it is)
    key_id: str

    def create_order(self, amount: int, receipt: str) -> str | None: ...

    def signature_ok(self, order_id: str, payment_id: str, signature: str) -> bool: ...


class NoGateway:
    available = False
    key_id = ""

    def __init__(self, reason: str):
        self.reason = reason

    def create_order(self, amount: int, receipt: str) -> str | None:
        return None

    def signature_ok(self, order_id: str, payment_id: str, signature: str) -> bool:
        return False


def expected_signature(order_id: str, payment_id: str, secret: str) -> str:
    """Razorpay's checkout signature: HMAC-SHA256 of "order_id|payment_id" with the key secret, as hex."""
    return hmac.new(secret.encode(), f"{order_id}|{payment_id}".encode(), hashlib.sha256).hexdigest()


class RazorpayGateway:
    available = True
    reason = ""

    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.key_id = settings.razorpay_key_id
        self._secret = settings.razorpay_key_secret
        auth = base64.b64encode(f"{self.key_id}:{self._secret}".encode()).decode()
        self.url = settings.razorpay_url.rstrip("/")
        self.client = httpx.Client(timeout=15.0, transport=transport, headers={"Authorization": f"Basic {auth}"})

    def create_order(self, amount: int, receipt: str) -> str | None:
        try:
            body = {"amount": amount, "currency": CURRENCY, "receipt": receipt}
            r = self.client.post(f"{self.url}/orders", json=body)
        except httpx.HTTPError as e:
            log.warning("order not created: %s", type(e).__name__)
            return None
        if r.status_code >= 300:
            log.warning("order not created: Razorpay answered %s", r.status_code)
            return None
        order = r.json()
        if order.get("amount") != amount or order.get("currency") != CURRENCY or not str(order.get("id", "")):
            log.warning("order not created: unexpected answer")
            return None
        return str(order["id"])

    def signature_ok(self, order_id: str, payment_id: str, signature: str) -> bool:
        good = expected_signature(order_id, payment_id, self._secret)
        return hmac.compare_digest(good, signature.strip().lower())


def make_gateway(settings: Settings) -> Gateway:
    key, secret = settings.razorpay_key_id.strip(), settings.razorpay_key_secret.strip()
    if not key or not secret:
        return NoGateway("Payments aren't set up on this server yet. Every feature still works on Free.")
    if not key.startswith("rzp_test_"):
        log.error("Razorpay key refused: only test keys (rzp_test_…) are allowed")
        return NoGateway("Payments are switched off: this demo accepts only Razorpay test keys.")
    return RazorpayGateway(settings)


def get_gateway(request: Request) -> Gateway:
    return request.app.state.payments


# ---------- the user's plan ----------
def _aware(dt: datetime | None) -> datetime | None:
    return dt.replace(tzinfo=UTC) if dt is not None and dt.tzinfo is None else dt


def is_pro(user: User | None) -> bool:
    until = _aware(user.pro_until) if user else None
    return until is not None and until > now()


def branding_of(user: User | None) -> dict | None:
    """The business name and logo shown on documents and proposals, only while Pro is on."""
    if not is_pro(user) or not user or not user.branding:
        return None
    b = {k: user.branding.get(k) for k in ("name", "logo") if user.branding.get(k)}
    return b or None


class Branding(BaseModel):
    name: str | None = None
    logo: str | None = None  # a data: URL (PNG, JPEG or WebP)


class PlanOut(BaseModel):
    available: bool  # can Pro be bought on this server now?
    reason: str
    test_mode: Literal[True] = True
    price: int = PRO_PRICE  # paise
    currency: str = CURRENCY
    days: int = PRO_DAYS
    key_id: str  # Razorpay's public key id, needed by its checkout window (never the secret)
    plan: Literal["free", "pro"] | None = None  # None = not signed in
    pro_until: datetime | None = None
    branding: Branding | None = None


def _plan(user: User | None, gw: Gateway) -> PlanOut:
    out = PlanOut(available=gw.available, reason=gw.reason, key_id=gw.key_id if gw.available else "")
    if user is not None:
        out.plan = "pro" if is_pro(user) else "free"
        out.pro_until = _aware(user.pro_until)
        out.branding = Branding(**(user.branding or {}))
    return out


@router.get("")
def plan(user: User | None = Depends(optional_user), gw: Gateway = Depends(get_gateway)) -> PlanOut:
    return _plan(user, gw)


class OrderOut(BaseModel):
    order_id: str
    amount: int
    currency: str
    key_id: str


@router.post("/order")
def create_order(
    user: User = Depends(current_user), db: Session = Depends(get_db), gw: Gateway = Depends(get_gateway)
) -> OrderOut:
    if not gw.available:
        raise HTTPException(503, gw.reason)
    recent = db.scalars(
        select(Payment).where(Payment.user_id == user.id, Payment.created_at > now() - timedelta(minutes=10))
    ).all()
    if len(recent) >= 5:
        raise HTTPException(429, "Too many payment attempts. Please wait a few minutes.")
    order_id = gw.create_order(PRO_PRICE, receipt=f"pro-{user.id[:12]}-{int(now().timestamp())}")
    if order_id is None:
        raise HTTPException(502, "Razorpay didn't answer. Nothing was charged; please try again.")
    db.add(Payment(user_id=user.id, order_id=order_id, amount=PRO_PRICE, currency=CURRENCY, status="created"))
    db.commit()
    return OrderOut(order_id=order_id, amount=PRO_PRICE, currency=CURRENCY, key_id=gw.key_id)


class VerifyIn(BaseModel):
    razorpay_order_id: str = Field(max_length=64)
    razorpay_payment_id: str = Field(max_length=64)
    razorpay_signature: str = Field(max_length=128)


@router.post("/verify")
def verify(
    body: VerifyIn,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    gw: Gateway = Depends(get_gateway),
) -> PlanOut:
    pay = db.scalar(select(Payment).where(Payment.order_id == body.razorpay_order_id))
    if pay is None or pay.user_id != user.id:
        raise HTTPException(404, "We don't know this order. Nothing was changed.")
    if pay.status == "paid":  # the same success sent twice: Pro was already added once
        return _plan(user, gw)
    if not gw.signature_ok(body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature):
        log.warning("payment signature did not match")
        raise HTTPException(400, "The payment could not be verified. Pro was not turned on.")
    start = max(_aware(user.pro_until) or now(), now())
    user.pro_until = start + timedelta(days=PRO_DAYS)
    pay.status = "paid"
    pay.payment_id = body.razorpay_payment_id
    pay.paid_at = now()
    db.commit()
    return _plan(user, gw)


_LOGO_TYPES = {"image/png": b"\x89PNG\r\n\x1a\n", "image/jpeg": b"\xff\xd8\xff", "image/webp": b"RIFF"}


def _clean_logo(logo: str) -> str:
    head, _, data = logo.partition(",")
    kind = head.removeprefix("data:").removesuffix(";base64")
    if not head.startswith("data:") or not head.endswith(";base64") or kind not in _LOGO_TYPES:
        raise HTTPException(422, "The logo must be a PNG, JPEG or WebP image.")
    try:
        raw = base64.b64decode(data, validate=True)
    except ValueError:
        raise HTTPException(422, "The logo file is broken.") from None
    if len(raw) > LOGO_MAX_BYTES:
        raise HTTPException(422, "The logo is too big (at most 150 KB).")
    if not raw.startswith(_LOGO_TYPES[kind]) or (kind == "image/webp" and raw[8:12] != b"WEBP"):
        raise HTTPException(422, "The logo must be a PNG, JPEG or WebP image.")
    return f"data:{kind};base64,{base64.b64encode(raw).decode()}"


@router.post("/branding")
def save_branding(
    body: Branding,
    user: User = Depends(current_user),
    db: Session = Depends(get_db),
    gw: Gateway = Depends(get_gateway),
) -> PlanOut:
    if not is_pro(user):
        raise HTTPException(403, "Your business name and logo on documents are part of Pro.")
    name = " ".join((body.name or "").split())[:NAME_MAX] or None
    logo = _clean_logo(body.logo) if body.logo else None
    user.branding = {"name": name, "logo": logo}
    db.commit()
    return _plan(user, gw)

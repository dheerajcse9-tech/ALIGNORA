"""Sending email (FR-24). One small interface, two versions: Resend (real) and "not set up".

Emails never contain the client's request text: only the user's name, a project's name, a team's name and a link.
Nothing about an email is logged except that one was sent or failed (no address, no body).
"""

import logging
from dataclasses import dataclass
from typing import Protocol

import httpx

from .config import Settings

log = logging.getLogger("alignora.mail")


@dataclass
class Email:
    to: str
    subject: str
    text: str
    html: str


class Mailer(Protocol):
    available: bool

    def send(self, email: Email) -> bool: ...


class NoMailer:
    """Email isn't set up: features fall back to links (invites) or say so (password reset)."""

    available = False

    def send(self, email: Email) -> bool:
        return False


class ResendMailer:
    available = True

    def __init__(self, settings: Settings, transport: httpx.BaseTransport | None = None):
        self.sender = settings.email_from
        self.url = settings.resend_url
        self.client = httpx.Client(
            timeout=10.0, transport=transport, headers={"Authorization": f"Bearer {settings.resend_api_key}"}
        )

    def send(self, email: Email) -> bool:
        body = {"from": self.sender, "to": [email.to], "subject": email.subject, "text": email.text, "html": email.html}
        try:
            r = self.client.post(self.url, json=body)
        except httpx.HTTPError as e:
            log.warning("email not sent: %s", type(e).__name__)
            return False
        if r.status_code >= 300:
            log.warning("email not sent: Resend answered %s", r.status_code)
            return False
        return True


def make_mailer(settings: Settings) -> Mailer:
    return ResendMailer(settings) if settings.resend_api_key and settings.email_from else NoMailer()


def site_url(settings: Settings) -> str:
    return (settings.public_url or (settings.origins[0] if settings.origins else "")).rstrip("/")


def _escape(s: str) -> str:
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def compose(to: str, subject: str, lines: list[str], button: tuple[str, str], footer: str) -> Email:
    """A plain email with one button. Every value is escaped for the HTML part."""
    label, url = button
    text = "\n\n".join([*lines, f"{label}: {url}", footer, "ALIGNORA · From Vision to Clarity."])
    paragraphs = "".join(f'<p style="margin:0 0 14px">{_escape(line)}</p>' for line in lines)
    html = (
        '<div style="font-family:Arial,sans-serif;font-size:15px;color:#10132a;max-width:520px">'
        f"{paragraphs}"
        f'<p style="margin:22px 0"><a href="{_escape(url)}" style="background:#10132a;color:#fff;'
        f'padding:11px 18px;border-radius:10px;text-decoration:none;font-weight:bold">{_escape(label)}</a></p>'
        f'<p style="margin:0 0 6px;color:#5b6275;font-size:13px">{_escape(footer)}</p>'
        f'<p style="margin:0;color:#5b6275;font-size:13px">Or open this link: {_escape(url)}</p>'
        '<p style="margin:18px 0 0;color:#5b6275;font-size:12px">ALIGNORA · From Vision to Clarity.</p></div>'
    )
    return Email(to=to, subject=subject, text=text, html=html)

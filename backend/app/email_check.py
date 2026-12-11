"""FR-36: better email checks at sign-up. We still send no emails, so this can't prove an address is yours
(Google sign-in does, FR-35). It catches the mistakes people really make:

1. a badly formed address ("asha@gmail", "asha@@gmail.com"),
2. a typo in a big provider's name ("gmial.com") → "Did you mean asha@gmail.com?" (the user can still keep theirs),
3. a throwaway-mail domain (mailinator.com …): refused,
4. a domain that can't receive mail (no mail record and no address record, checked by DNS): refused.

If the DNS lookup itself fails (no network, slow server), we let the address through: a hiccup must never
lock people out. The browser runs rules 1 and 2 for an instant hint (frontend/src/lib/emailCheck.ts).
"""

import re
import time
from dataclasses import dataclass
from typing import Literal

# Local part: letters, digits and the usual symbols; no dot at the start or end, no two dots in a row.
_LOCAL = re.compile(r"^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$")
_LABEL = re.compile(r"^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$")
_TLD = re.compile(r"^[a-z]{2,24}$")

# Real providers people use in India and worldwide. A domain in this list is never "corrected", and needs no DNS check.
PROVIDERS = {
    "gmail.com", "googlemail.com", "yahoo.com", "yahoo.in", "yahoo.co.in", "yahoo.co.uk", "ymail.com", "rocketmail.com",
    "outlook.com", "outlook.in", "hotmail.com", "hotmail.co.uk", "live.com", "live.in", "msn.com",
    "icloud.com", "me.com", "mac.com", "rediffmail.com", "protonmail.com", "proton.me", "pm.me",
    "zoho.com", "zohomail.in", "zohomail.com", "aol.com", "gmx.com", "gmx.net", "mail.com", "email.com",
    "yandex.com", "tutanota.com",
}  # fmt: skip

# The providers we suggest, most used first.
_TARGETS = ["gmail.com", "yahoo.com", "outlook.com", "hotmail.com", "icloud.com", "rediffmail.com", "yahoo.co.in"]

# Typos seen in real sign-up forms. Anything else close to gmail.com is found by edit distance below.
KNOWN_TYPOS = {
    "gmial.com": "gmail.com", "gamil.com": "gmail.com", "gmai.com": "gmail.com", "gmal.com": "gmail.com",
    "gnail.com": "gmail.com", "gmaill.com": "gmail.com", "gmail.co": "gmail.com", "gmail.cm": "gmail.com",
    "gmail.con": "gmail.com", "gmail.cmo": "gmail.com", "gmail.om": "gmail.com", "gmail.in": "gmail.com",
    "gmail.co.in": "gmail.com", "gmail.comm": "gmail.com", "gmail.c": "gmail.com", "gmeil.com": "gmail.com",
    "yaho.com": "yahoo.com", "yahooo.com": "yahoo.com", "yahoo.co": "yahoo.com", "yahoo.con": "yahoo.com",
    "yhoo.com": "yahoo.com", "hotmial.com": "hotmail.com", "hotmal.com": "hotmail.com", "hotmail.co": "hotmail.com",
    "hotmai.com": "hotmail.com", "outlok.com": "outlook.com", "outllok.com": "outlook.com", "outlook.co": "outlook.com",
    "outlook.con": "outlook.com", "iclod.com": "icloud.com", "icloud.co": "icloud.com", "icoud.com": "icloud.com",
    "redifmail.com": "rediffmail.com", "rediffmail.co": "rediffmail.com", "rediff.com": "rediffmail.com",
}  # fmt: skip

# Throwaway inboxes: an account on one of these can never be reached again.
DISPOSABLE = {
    "mailinator.com", "10minutemail.com", "guerrillamail.com", "guerrillamail.net", "sharklasers.com", "yopmail.com",
    "tempmail.com", "temp-mail.org", "tempmail.net", "trashmail.com", "getnada.com", "dispostable.com", "maildrop.cc",
    "throwawaymail.com", "fakeinbox.com", "mintemail.com", "emailondeck.com", "moakt.com", "mohmal.com",
    "tempail.com", "mailnesia.com", "spamgourmet.com", "burnermail.io", "33mail.com", "mailcatch.com",
}  # fmt: skip

# Real domains that happen to sit one letter away from a big provider: never "corrected".
_LOOKALIKE_REAL = {
    "mail.com", "email.com", "gmx.com", "cloud.com", "live.com", "aol.com", "hotmail.de", "yahoo.de", "yahoo.fr",
}  # fmt: skip


@dataclass
class EmailCheck:
    ok: bool
    email: str  # cleaned: trimmed and lower-case
    code: Literal["ok", "format", "typo", "disposable", "no_mail"] = "ok"
    message: str = ""
    suggestion: str | None = None  # the corrected address, for code == "typo"


def _distance(a: str, b: str) -> int:
    """Edit distance (insert, delete, replace, or swap two neighbours) between two short strings."""
    prev2: list[int] = []
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, cb in enumerate(b, 1):
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb))
            if i > 1 and j > 1 and ca == b[j - 2] and a[i - 2] == cb:
                cur[j] = min(cur[j], prev2[j - 2] + 1)
        prev2, prev = prev, cur
    return prev[-1]


def well_formed(email: str) -> bool:
    if len(email) > 254 or email.count("@") != 1:
        return False
    local, domain = email.split("@")
    if not local or len(local) > 64 or not _LOCAL.match(local):
        return False
    labels = domain.split(".")
    return len(labels) >= 2 and all(_LABEL.match(x) for x in labels) and bool(_TLD.match(labels[-1]))


def suggest_domain(domain: str) -> str | None:
    """The big provider this domain is probably a typo of, or None."""
    if domain in PROVIDERS or domain in _LOOKALIKE_REAL:
        return None
    if domain in KNOWN_TYPOS:
        return KNOWN_TYPOS[domain]
    for target in _TARGETS:
        # gmail.com is so common that two slips are still worth asking about; others: one slip.
        if _distance(domain, target) <= (2 if target == "gmail.com" else 1):
            return target
    return None


_DNS_HEALTH: dict[str, float | bool] = {"checked_at": 0.0, "works": True}


def _dns_works(timeout: float) -> bool:
    """Does DNS answer at all? A broken resolver can say "no such domain" for everything (we saw this in a
    sandbox), and must never lock everyone out. Checked against gmail.com, remembered for 5 minutes."""
    if time.monotonic() - float(_DNS_HEALTH["checked_at"]) < 300 and _DNS_HEALTH["checked_at"]:
        return bool(_DNS_HEALTH["works"])
    works = _lookup("gmail.com", timeout) == "ok"
    _DNS_HEALTH.update(checked_at=time.monotonic(), works=works)
    return works


def mail_domain_status(domain: str, timeout: float = 2.5) -> Literal["ok", "no_mail", "unknown"]:
    """Can this domain receive email? "unknown" when DNS can't tell us (then we don't block)."""
    result = _lookup(domain, timeout)
    if result == "no_mail" and not _dns_works(timeout):
        return "unknown"
    return result


def _lookup(domain: str, timeout: float) -> Literal["ok", "no_mail", "unknown"]:
    import dns.exception
    import dns.resolver

    resolver = dns.resolver.Resolver()
    resolver.lifetime = timeout
    try:
        answer = resolver.resolve(domain, "MX")
        hosts = [str(r.exchange).rstrip(".") for r in answer]
        # RFC 7505 "null MX" (a single "."): the domain says it accepts no mail.
        return "no_mail" if hosts == [""] else "ok"
    except dns.resolver.NXDOMAIN:
        return "no_mail"  # the domain doesn't exist
    except dns.resolver.NoAnswer:
        pass  # no MX: mail may still go to the domain's own address (RFC 5321), so look for one
    except (dns.exception.DNSException, OSError):
        return "unknown"
    for kind in ("A", "AAAA"):
        try:
            resolver.resolve(domain, kind)
            return "ok"
        except dns.resolver.NoAnswer:
            continue
        except (dns.exception.DNSException, OSError):
            return "unknown"
    return "no_mail"


def check_email(raw: str, *, keep_typo: bool = False, dns_check: bool = True) -> EmailCheck:
    """Run every rule. keep_typo: the user said "No, my address is right" to our suggestion."""
    email = raw.strip().lower()
    if not well_formed(email):
        return EmailCheck(False, email, "format", "That doesn't look like an email address. Check it and try again.")
    local, domain = email.split("@")
    if domain in DISPOSABLE:
        message = "Please use a permanent email address, not a throwaway inbox, so you can get back in."
        return EmailCheck(False, email, "disposable", message)
    fix = suggest_domain(domain)
    if fix and not keep_typo:
        suggestion = f"{local}@{fix}"
        return EmailCheck(False, email, "typo", f"Did you mean {suggestion}?", suggestion)
    if dns_check and domain not in PROVIDERS and mail_domain_status(domain) == "no_mail":
        return EmailCheck(False, email, "no_mail", f"“{domain}” can't receive email. Check the part after the @.")
    return EmailCheck(True, email)

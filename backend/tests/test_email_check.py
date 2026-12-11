"""FR-36: email checks at sign-up. No network: DNS answers come from a fake resolver."""

import dns.exception
import dns.resolver
import pytest
from fastapi.testclient import TestClient

from app import email_check, main
from app.config import Settings, get_settings
from app.email_check import check_email, mail_domain_status, suggest_domain, well_formed


@pytest.mark.parametrize(
    "email",
    ["asha@gmail.com", "asha.k+work@outlook.com", "m.dheeraj@student.nitandhra.ac.in", "a_b@my-shop.co.in"],
)
def test_real_addresses_are_well_formed(email):
    assert well_formed(email)


@pytest.mark.parametrize(
    "email",
    ["asha", "asha@gmail", "asha@@gmail.com", "@gmail.com", "asha@.com", "as ha@gmail.com", ".asha@gmail.com",
     "asha..k@gmail.com", "asha@gmail.c0m", "asha@-shop.com", "asha@gmail.c"],
)  # fmt: skip
def test_badly_formed_addresses_are_refused(email):
    r = check_email(email, dns_check=False)
    assert not r.ok and r.code == "format"


@pytest.mark.parametrize(
    ("domain", "fix"),
    [("gmial.com", "gmail.com"), ("gamil.com", "gmail.com"), ("gmail.co", "gmail.com"), ("gmail.con", "gmail.com"),
     ("gmaul.com", "gmail.com"), ("gmali.com", "gmail.com"), ("yaho.com", "yahoo.com"), ("hotmial.com", "hotmail.com"),
     ("outlok.com", "outlook.com"), ("iclod.com", "icloud.com"), ("redifmail.com", "rediffmail.com")],
)  # fmt: skip
def test_typos_of_big_providers_get_a_suggestion(domain, fix):
    assert suggest_domain(domain) == fix
    r = check_email(f"Asha.K@{domain.upper()}", dns_check=False)
    assert not r.ok and r.code == "typo" and r.suggestion == f"asha.k@{fix}"
    assert r.message == f"Did you mean asha.k@{fix}?"


@pytest.mark.parametrize(
    "domain",
    ["gmail.com", "ymail.com", "mail.com", "email.com", "live.com", "yahoo.co.in", "proton.me", "nitandhra.ac.in",
     "iitm.ac.in", "infosys.com", "my-cafe.in", "gmx.com"],
)  # fmt: skip
def test_real_domains_are_never_corrected(domain):
    assert suggest_domain(domain) is None


def test_the_user_can_keep_an_address_we_thought_was_a_typo():
    assert check_email("asha@gmaul.com", keep_typo=True, dns_check=False).ok


def test_throwaway_inboxes_are_refused_even_when_kept():
    r = check_email("asha@mailinator.com", keep_typo=True, dns_check=False)
    assert not r.ok and r.code == "disposable"


# ---------- DNS (fake resolver) ----------
class _MX:
    def __init__(self, host):
        self.exchange = host


def fake_dns(monkeypatch, table, dns_works=True):
    """table: {(domain, kind): list of answers | an exception class}. Anything missing: NoAnswer.
    gmail.com answers (a working resolver) unless dns_works is False."""
    looked_up = []
    monkeypatch.setitem(email_check._DNS_HEALTH, "checked_at", 0.0)
    if dns_works:
        table = {("gmail.com", "MX"): [_MX("gmail-smtp-in.l.google.com.")]} | table

    def resolve(self, domain, kind):
        looked_up.append((domain, kind))
        answer = table.get((domain, kind), dns.resolver.NoAnswer)
        if isinstance(answer, type) and issubclass(answer, Exception):
            raise answer()
        return answer

    monkeypatch.setattr(dns.resolver.Resolver, "resolve", resolve)
    return looked_up


def test_dns_mail_record_means_ok(monkeypatch):
    fake_dns(monkeypatch, {("college.ac.in", "MX"): [_MX("mx1.college.ac.in.")]})
    assert mail_domain_status("college.ac.in") == "ok"


def test_dns_no_mail_record_but_an_address_is_ok(monkeypatch):
    fake_dns(monkeypatch, {("shop.in", "A"): ["1.2.3.4"]})
    assert mail_domain_status("shop.in") == "ok"


def test_dns_domain_that_does_not_exist_or_takes_no_mail(monkeypatch):
    fake_dns(monkeypatch, {("nope-xyz.com", "MX"): dns.resolver.NXDOMAIN, ("example.com", "MX"): [_MX(".")]})
    assert mail_domain_status("nope-xyz.com") == "no_mail"
    assert mail_domain_status("example.com") == "no_mail"  # RFC 7505 "null MX"
    assert mail_domain_status("empty.org") == "no_mail"  # no MX, no A, no AAAA


def test_dns_trouble_never_blocks_sign_up(monkeypatch):
    fake_dns(monkeypatch, {("slow.in", "MX"): dns.exception.Timeout})
    assert mail_domain_status("slow.in") == "unknown"
    assert check_email("asha@slow.in").ok


def test_a_resolver_that_says_no_to_everything_never_blocks(monkeypatch):
    every = {(d, k): dns.resolver.NXDOMAIN for d in ("gmail.com", "college.ac.in") for k in ("MX", "A", "AAAA")}
    fake_dns(monkeypatch, every, dns_works=False)
    assert mail_domain_status("college.ac.in") == "unknown"
    assert check_email("asha@college.ac.in").ok


def test_big_providers_skip_the_lookup(monkeypatch):
    looked_up = fake_dns(monkeypatch, {})
    assert check_email("asha@gmail.com").ok and looked_up == []


def test_domain_without_mail_is_refused(monkeypatch):
    fake_dns(monkeypatch, {("nope-xyz.com", "MX"): dns.resolver.NXDOMAIN})
    r = check_email("asha@nope-xyz.com")
    assert not r.ok and r.code == "no_mail" and "nope-xyz.com" in r.message


# ---------- API ----------
@pytest.fixture
def client():
    with TestClient(main.app, base_url="https://testserver") as c:
        yield c
    main.app.dependency_overrides.clear()


def signup(c, email, keep=False):
    return c.post(
        "/api/auth/signup", json={"name": "Asha", "email": email, "password": "correct horse", "keep_email": keep}
    )


def test_sign_up_refuses_a_typo_until_the_user_keeps_it(client):
    r = signup(client, "asha@gmial.com")
    assert r.status_code == 400 and r.json()["detail"] == "Did you mean asha@gmail.com?"
    assert signup(client, "asha@gmial.com", keep=True).status_code == 201


def test_sign_up_refuses_throwaway_and_dead_domains(client, monkeypatch):
    assert signup(client, "asha@yopmail.com").status_code == 400
    main.app.dependency_overrides[get_settings] = lambda: Settings(email_dns_check=True)
    fake_dns(monkeypatch, {("nope-xyz.com", "MX"): dns.resolver.NXDOMAIN})
    r = signup(client, "asha@nope-xyz.com")
    assert r.status_code == 400 and "can't receive email" in r.json()["detail"]


def test_the_hint_endpoint_suggests_without_dns(client, monkeypatch):
    monkeypatch.setattr(email_check, "mail_domain_status", lambda *a, **k: pytest.fail("no DNS while typing"))
    r = client.post("/api/auth/check-email", json={"email": "Asha@Gmail.con"})
    fix = "asha@gmail.com"
    assert r.json() == {"ok": False, "code": "typo", "message": f"Did you mean {fix}?", "suggestion": fix}
    assert client.post("/api/auth/check-email", json={"email": "asha@nitandhra.ac.in"}).json()["ok"] is True

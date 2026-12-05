# 06 — Decision log

Format: date · decision · why · alternatives considered. Add one entry for every real choice.

- **2026-12-05 · Core review works in guest mode, with sign-in optional.** Why: the Round 2 rules say judges must use the product without sign-in, and login-only screens don't count. Alternative: login required (rejected).
- **2026-12-05 · One FastAPI backend + one React frontend.** Why: easy for one person to build, test and explain. Alternative: microservices (no need to scale parts separately).
- **2026-12-05 · Backend on Render (long-running server), not serverless.** Why: multi-step LLM calls can exceed serverless timeouts. Trade-off: the free tier sleeps, so we show a "waking up" message.
- **2026-12-05 · Two LLM providers (A extracts, B verifies).** Why: one model can't reliably catch its own invented facts, and it gives a fallback if one is down.
- **2026-12-05 · Code checks every quote against the source.** Why: accuracy is our main claim; code checks are deterministic and testable.
- **2026-12-05 · Measure accuracy with a hand-labelled gold set.** Why: lets us prove accuracy with numbers and track improvement.

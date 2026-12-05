# 06 — Decision log

Format: date · decision · why · alternatives considered. Add one entry for every real choice.

- **2026-12-05 · Core review works in guest mode, with sign-in optional.** Why: the Round 2 rules say judges must use the product without sign-in, and login-only screens don't count. Alternative: login required (rejected).
- **2026-12-05 · One FastAPI backend + one React frontend.** Why: easy for one person to build, test and explain. Alternative: microservices (no need to scale parts separately).
- **2026-12-05 · Backend on Render (long-running server), not serverless.** Why: multi-step LLM calls can exceed serverless timeouts. Trade-off: the free tier sleeps, so we show a "waking up" message.
- **2026-12-05 · Two LLM providers (A extracts, B verifies).** *(Superseded below: now two model families on Adaption.)* Why: one model can't reliably catch its own invented facts, and it gives a fallback if one is down.
- **2026-12-05 · Code checks every quote against the source.** Why: accuracy is our main claim; code checks are deterministic and testable.
- **2026-12-05 · Measure accuracy with a hand-labelled gold set.** Why: lets us prove accuracy with numbers and track improvement.
- **2026-12-05 · Iterative, time-boxed increments (one per day), each ending in a deployed release.** Why: the live link always holds a working version, and problems show up early. Alternative: build everything, then deploy at the end (rejected: too risky solo).
- **2026-12-05 · Walking skeleton deployed before any AI work.** Why: deploy problems (CORS, env vars, cold starts) are found on Day 1 morning, not the last night.
- **2026-12-05 · `main` = production; work on a dev branch, merged by pull request at each milestone; tagged releases.** Why: we can always roll back to the last working version.
- **2026-12-05 · CI (GitHub Actions) runs tests and builds on every push; LLM tests use a fake provider.** Why: catches breakage immediately, costs no API quota, and needs no keys in CI.
- **2026-12-05 · Traceability audit of the Round 1 deck (08-traceability.md).** Why: makes sure every promise is either built, moved to Round 3 on purpose, or recorded as a change. It found gaps (constraints/responsibilities categories, Freelancer assumption label, project-type checklist, prompt injection, accessibility) and a data-terms issue with the Gemini free tier. Decisions pending with the owner.
- **2026-12-05 · Use the Adaption API (500 $ hackathon credits) instead of Gemini free + Groq free.** Why: no free-tier rate limits during judging; one key; the Gemini free tier lets Google use prompts to improve products (conflicts with deck slide 24); Adaption does not store responses by default. Trade-off: one platform = a single point of failure, covered by the rule-based fallback. Alternatives: Gemini free + Groq (rate limits, data terms), Gemini paid (billing needed).
- **2026-12-05 · Model A = gemma-4-31b-it, Model B = glm-5.3-flash.** Why: spike on two deck examples: fastest (1.5–6 s), 100% valid JSON, 100% exact quotes; different labs, so the second check is independent. Big reasoning models were slower and sometimes returned empty output. Evidence: docs/spikes/2026-12-05-model-bakeoff.md.

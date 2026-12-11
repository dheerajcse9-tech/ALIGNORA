# 00 — Project plan (how we build ALIGNORA)

This is the engineering plan for Round 2. It says **how** we work. *What* we build is in
`02-requirements.md`, and *how it is built inside* is in `03-design.md`.
Every promise in the Round 1 deck is traced to a requirement, a task and a test in `08-traceability.md`.

## 1. Goal and success criteria
**Goal:** a public link where a judge, with no login and no help, pastes a vague request and gets
a verified, editable, copyable brief. This must be done before **Tue 8 Dec 2026, 10:00 IST**.

We have succeeded when:
1. Every **M** requirement in `02-requirements.md` passes its acceptance criteria on the live link, in incognito.
2. The gold-set targets in `04-test-plan.md` are measured and the results are saved, even where a target is missed.
3. All 7 submission items are ready by **Tue 8 Dec 08:00 IST** (a 2-hour buffer).

## 2. Process model: iterative and incremental, time-boxed
We don't build everything and test at the end (waterfall). We build in **3 increments**, one per day.
**Each increment ends with a working, deployed version** (a "release"), so the live link always
holds the best working version.

- **Walking skeleton first.** Before any AI work, deploy a "hello world" frontend and backend that
  talk to each other. Deploy problems (CORS, env vars, cold starts) then show up on Day 1 morning,
  not on Monday night.
- **Vertical slices.** Each task goes through all layers (backend → API → screen), so it can be demoed
  as soon as it is done.
- **Fixed cut line (deck slide 25).** If time runs short, Meaning Picker (FR-14) and Readiness Score
  (FR-15) move to Round 3. The core flow and Evidence Lock never move.

## 3. Milestones (all times IST)
| # | Milestone | Release | Target | Done when |
|---|---|---|---|---|
| M0 | Project setup | — | Sat 5 Dec 13:00 | Repo has docs, `.gitignore`, both skeletons run locally, CI green |
| M1 | Walking skeleton live | v0.0 | Sat 5 Dec 16:00 | Vercel page shows "API: ok" from Render, in incognito |
| M2 | Core review live | v0.1 | Sat 5 Dec 23:59 | Paste → numbered original + labelled items with code-verified quotes, live |
| M3 | Every required capability | v0.2 | Sun 6 Dec 23:59 | Gaps, questions, brief, checklist, edit, copy, Evidence Lock, verifier, first eval run |
| M4 | Reliable and usable | v0.3 | Mon 7 Dec 20:00 | Fallbacks, cold start, mobile, Meaning Picker, Readiness, user tests, README |
| — | **Code freeze** | v1.0 | Mon 7 Dec 22:00 | Bug fixes only after this |
| M5 | Submission | — | Tue 8 Dec 08:00 | PDF + 7 items done, every link checked in incognito, submitted |

Sign-in and saved projects (FR-16) are built only after M3 works, and dropped if M4 is at risk.

**Round 3 (11 Dec 23:59 → 14 Dec 23:59 IST).** Same process, one release per finished step (`v2.x`), task list in `05-tasks.md`:
| # | Milestone | Done when |
|---|---|---|
| R3-A | Sign-in and fixes | Google sign-in + email checks + the Round 2 false-conflict bug fixed, deployed |
| R3-B | Documents and proposal | Dual Documents and Instant Proposal + Scope Lock work end to end, deployed |
| R3-C | Intake and chat | Smart Intake + Clarify Chat work end to end; Plan tab; payments in test mode if time |
| R3-D | Code freeze | 14 Dec 18:00 IST: bug fixes only; full test run and incognito check |
| R3-E | Submission | 14 Dec 22:00 IST: every item ready (2-hour buffer) |

## 4. How each task flows (from CLAUDE.md)
Understand → Plan (wait for "go") → Build in small steps → Test → Review against acceptance criteria
→ Record (tasks / decisions / changes) → Commit.

**Definition of Ready** (before starting a task): it has a requirement ID, acceptance criteria and a list of files.

**Definition of Done** (before ticking a task):
- [ ] Acceptance criteria in `02-requirements.md` checked
- [ ] Tests written and passing (`pytest`; `npm run build` for frontend)
- [ ] No secrets, no request text in logs
- [ ] `05-tasks.md` ticked; `06-decisions.md` / `07-changes-from-plan.md` updated if anything changed
- [ ] Committed with a clear message; CI green
- [ ] For a milestone: deployed and checked on the live link in incognito

## 5. Engineering principles we follow
| Principle | What it means here |
|---|---|
| **Separation of concerns** | Layers: UI (React) → API (FastAPI routes) → pipeline (agents + code checks) → providers (LLM, DB). Each layer only talks to the one below. |
| **Contract first** | `schemas.py` (Pydantic) is the single source of truth for data. The TypeScript types mirror it. Every agent's output is validated against it. |
| **AI suggests, code verifies** | Deterministic code (referee, gaps, brief builder, ranking) has the final say. The AI never writes the brief directly. |
| **Dependency inversion** | The pipeline depends on an `LLMProvider` interface, not on Gemini or Groq. Tests use a fake provider, so unit tests never call a real API. |
| **Fail safe, not fail silent** | Bad AI output → retry → other provider → rule-based partial result. The UI never shows a blank screen. |
| **Config in environment (12-factor)** | Keys, URLs and model names live in env vars. `.env` is never committed; `.env.example` is. |
| **Small modules, typed code** | Python type hints + Pydantic; TypeScript `strict`. One file, one job. |
| **Test pyramid** | Many fast unit tests (no network) → a few API tests → a gold-set evaluation → manual end-to-end checks before each release. |
| **Privacy by design** | Contacts are masked before any LLM call, and the request text is never logged. |

## 6. Repository and git workflow
- **Branches:** `main` = what is deployed (production). Work happens on the development branch
  `claude/awesome-albattani-1ecwe3`. At each milestone, a pull request merges it into `main` (with the owner's approval),
  and Render and Vercel deploy `main` automatically.
- **Commits:** Conventional Commits, one working step each. Examples: `feat(referee): reject quotes not found in source`,
  `fix(ui): keep edits after tab switch`, `test(preprocess): mask Indian phone numbers`, `docs: ...`, `chore: ...`.
- **Releases:** tag each milestone (`v0.1`, `v0.2`, `v0.3`, `v1.0`), so we can roll back if a deploy breaks.
- **CI (GitHub Actions):** every push runs backend tests and the frontend type-check and build. A red CI is fixed before new work.

## 7. Quality gates
| Gate | Tool | When |
|---|---|---|
| Lint / format | `ruff` (Python), `eslint` + TypeScript `tsc` (frontend) | Every commit (CI) |
| Unit + API tests | `pytest` with fake LLM provider | Every commit (CI) |
| Accuracy | `python -m tests.eval` on the gold set | After any prompt or pipeline change; saved to `tests/results/` |
| End-to-end | Checklist in `04-test-plan.md` §4, incognito | Before every release |
| Code review | Review of each milestone's diff | Before merging to `main` |

## 8. Environments
| Env | Frontend | Backend | LLM |
|---|---|---|---|
| Local | `npm run dev` (Vite, port 5173) | `uvicorn` (port 8000) | Real keys from local `.env`, or the fake provider |
| CI | build only | `pytest` | Fake provider only, no keys |
| Production | Vercel (from `main`) | Render (from `main`) | Real keys in Render env vars |

## 9. Risk register (from deck slide 27, plus build risks)
| Risk | Impact | Plan |
|---|---|---|
| AI invents a requirement | High | Referee rejects unquoted items; verifier must agree; default Unclear; measured on gold set |
| Free-tier limit / provider outage during judging | High | Second provider takes over; sample results cached; rule-based partial result as last resort |
| Render free server asleep when a judge opens it | High | "Waking up the server…" state; health ping on page load; consider a keep-alive ping |
| Solo build runs out of time | High | Walking skeleton first; deploy every day; fixed cut line; code freeze Mon 22:00 |
| Deploy breaks near the deadline | High | Tagged releases; never deploy after code freeze without a full incognito check |
| Two models make it slow | Medium | Verify only Confirmed items; run checks in parallel; target < 20 s |
| Messy input misread (Hinglish, long threads) | Medium | In the gold set; unsure → Unclear; user can edit any label |
| Prompt injection inside the request | Medium | Request wrapped as data in prompts; referee rejects unquoted items anyway |
| Client data privacy | High | Contacts masked before AI; no request text in logs; providers' data terms checked (see 06) |

## 10. Roles
Solo team. M. Dheeraj owns every role (product, AI pipeline, frontend, backend, testing, docs).
AI coding assistants are used and will be disclosed in the README and submission, as the rules require.

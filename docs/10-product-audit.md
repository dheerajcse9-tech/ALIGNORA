# 10 — Product audit and roadmap (8 Dec 2026)

Done against the owner's "master product" brief. Checked on the real working tree: branch
`claude/awesome-albattani-1ecwe3`, clean, 101 backend + 26 frontend tests green before any change.

## A. Architecture today
```
React 19 + Vite + TS + Tailwind (SPA, React Router)
  pages: Landing · NewReview (/new) · Review (/review, /p/:id) · Dashboard · Welcome · Login · ClientForm (/c/:token)
  state: one reducer (reviewReducer.ts); brief, readiness and Markdown are computed in the browser from the items
        │  /api (same domain; Vercel rewrite in production)
FastAPI (main.py)
  /api/review, /api/review/stream (NDJSON live steps) · /api/auth/* · /api/projects/* · client links
  pipeline.py: mask contacts → injection check → Extractor AI (Gemma) → Code Referee → vague-word rules
               → gaps (code) → Checker AI (DeepSeek, GLM backup) ‖ Question AI (Gemma) → brief (code)
  Adaption API (25 calls/min per key, shared) · in-memory cache · per-IP limits
SQLAlchemy 2: SQLite locally / Postgres (Neon) online; tables by create_all + one hand-written ALTER
Quality: pytest (fake LLM), Vitest, Playwright scripts (demo 35, accounts 22, client 22, welcome 27 checks),
         gold set of 12 hand-labelled cases + eval script + saved results, GitHub Actions CI
```

## B. Implemented and tested
Guest review · numbered, masked original · Confirmed / Unclear / Missing with exact quotes checked by code ·
second-model check ("Verified by 2 models", disagreement → Unclear) · vague words incl. Hinglish → Unclear with
tick options (Meaning Picker) · project type (website / app / design / other) · ranked questions · code-built brief
(10 sections) · deliverables checklist · editing of every label, title, question · copy as Markdown · Evidence Lock ·
"Freelancer assumption" provenance · readiness (client-confirmed key decisions only) · prompt-injection rule ·
rule-based partial result when the AI fails · live "agents at work" · accounts, saved projects, statuses ·
client question link (no login, phone-first, expiry, cancel, snapshot of questions, accept answer → Confirmed
with "Client answer, <date>") · welcome questions after sign-up.

## C. Partly there
| Area | What exists | Gap |
|---|---|---|
| Project-specific checklists | One checklist of 14 categories; "pages" vs "screens" | No conditional follow-ups (payments → gateway, methods, refunds…) |
| Questions | One per category, ranked by code | Capped at 8: the rest are **silently dropped**; no priority levels |
| Contradictions | Extractor labels both statements Unclear | No conflict record linking them, no explanation, no resolution |
| Client answers | Accept → Confirmed; undo | No reject / follow-up question; nothing recalculated except readiness |
| Readiness | One % of 10 key decisions + "don't quote yet" | No scope / estimation / handover split |
| Brief | 10 sections from items | No open decisions, exclusions, assumptions list, risks, versions, PDF |
| Atomic extraction | Prompt says "one item per distinct point" | Multi-feature sentences are sometimes one item |
| Multi-message input | Any pasted text works | Speakers and timestamps are not kept |
| Migrations | create_all + one ALTER | No Alembic yet |

## D. Missing
Conditional decision engine · dependency links · conflict records · risk warnings · 3 readiness dimensions ·
brief versions, approval, change requests · PDF export · WhatsApp export import · 40-case scorecard (12 today) ·
teams (FR-22, moved to Round 3) · **deployment** (not online yet).

## E. Critical risks
1. **Not deployed.** The Round 2 window closed Tue 8 Dec 10:00 IST; the owner must confirm the status with the organisers.
2. **AI budget:** 25 calls a minute shared by all models; a review costs 3. New intelligence should be **code rules
   first** (free, testable, deterministic) and AI only where wording really needs it.
3. **Data contract:** `schemas.py` ⇄ `types.ts` ⇄ saved project JSON. New fields must be optional with defaults so
   old saved projects still open.
4. **Client link accepts at most 12 questions.** Showing every open question must not break it: the link sends the shortlist.
5. **Eval honesty:** inferred follow-up decisions must never count as "client stated" or as false Missing.
6. **Accuracy first:** every inferred item must say it is inferred and why (with the client's words), never Confirmed.

## F–H. Planned changes (first milestone in bold)
- **Schema:** `Item.because` (the client's words that made a follow-up relevant), `Item.decision` (follow-up id),
  `Question.priority` (essential / important / refinement). Later: `Review.conflicts`, `Review.risks`;
  brief versions / approvals / change requests as tables (with Alembic).
- **Backend:** **`followups.py`: conditional decision engine (code)**; **questions for every open decision, ranked by
  priority, none dropped**; later `conflicts.py` (AI proposes a pair, code checks both quotes), `risks.py` (rules).
- **Frontend:** **Missing shows "Follow-up decisions" with the reason**; **Questions tab: shortlist of 8 + "Other
  decisions to clarify"**; **client link and Copy use the shortlist**; **brief gets "Open decisions"**.

## I. Testing plan
Unit tests for every rule (triggers, negation, already-answered, de-duplication), pipeline tests with the fake
provider, gold-set eval after any extraction change, browser checks for each screen change, CI on every push.

## J. Milestones (in order; each ends green and committed)
1. ✅ **M1a Follow-up decisions + no silent question truncation** (FR-28, FR-29), rule-based, works in partial mode too. Done 8 Dec.
2. ✅ **M1b Atomic extraction** (FR-30) · ✅ **M1c Conflict records** (FR-31). Done 8 Dec; eval 12:20 and 12:25.
3. ✅ **M2 Client answers**: reject / clarification / ask again, history, versioned links, recalculated questions (FR-32). Done 8 Dec.
4. M3 Brief: open decisions, exclusions, assumptions, PDF · M4 Readiness dimensions + risks.
5. M5–M7 Round 3: Hinglish + WhatsApp import + Contradiction Catcher · 40-case scorecard · approved briefs + change requests.
6. Deploy as soon as the owner's Neon and Render accounts exist (docs/09-deploy.md).

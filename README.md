# ALIGNORA

**From Vision to Clarity. From Clarity to Creation.**

ALIGNORA turns a vague client request into a verified project brief. Requirements are labelled
**Confirmed / Unclear / Missing**, each with the client's exact words, and the brief comes with a
deliverables checklist and ranked questions for the client. Everything is editable and copyable.

Built for **CodeAstra India 2026** (problem statement: *BriefReady – Project Brief Review*), final round.

**Round 3 adds:** screenshots, photos and WhatsApp chats as input · a client chat in English, Hindi, Telugu or
Hinglish · a client Project Scope Document and a developer SRS · a priced proposal the client accepts and locks,
with change requests · a Plan tab · Google sign-in, teams, emails · a public accuracy scorecard · plans in Razorpay
test mode. Full list: [docs/11-round3-submission.md](docs/11-round3-submission.md).

**Live:** https://www.alignora.cv (no sign-up needed for a review) ·
**Project PDF:** [docs/submission/ALIGNORA-Round3-Final-Build.pdf](docs/submission/ALIGNORA-Round3-Final-Build.pdf)

## Screenshots
A review: every point quotes the client's words, a contradiction is shown instead of guessed, and the first question
to ask is on top.

![A review of a clothing-store request](docs/images/review.png)

| Client Project Scope Document | A new message checked against the accepted scope | The client answers in Hindi |
|---|---|---|
| ![Client document](docs/images/client-document.png) | ![Scope check](docs/images/scope-check.png) | ![Client chat in Hindi](docs/images/client-chat-hindi.png) |

All screenshots come from the browser tests; the requests in them are made up.

## Hackathon Demo Guide
New to ALIGNORA, or judging it? Open **[/guide](https://www.alignora.cv/guide)**
(also linked from the home page banner, the top bar and the footer). It walks you through the real app:
- **Quick demo (5 minutes)** or a **full walkthrough (14 steps, about 48 minutes)**: the problem, starting a review,
  extraction, the readiness percentage, client questions, conflicts, screenshots and WhatsApp chats, the brief, the
  client document and SRS, the priced proposal, the delivery plan, the client's form or chat, Scope Lock, and one
  project end to end. Steps 1–11 need no account.
- **Picture samples:** on `/new`, under “Or try a picture sample” (and “Screenshots & photos” in Browse all), six
  made-up screenshots and photos marked Low / Medium / High detail, like the text samples.
- **Demo files:** a made-up chat screenshot, a website to copy and a WhatsApp export, one click away on `/new`
  (“Demo chat screenshot”, “Demo website to copy”, “Try a made-up WhatsApp chat”) or downloadable from the guide.
- Every step says what to click (the real button names), what to look for and why it matters, with a sample request
  you can open in one click or copy. AI wording varies a little between runs, so the guide never promises exact output.
- **Explore yourself:** five scenarios (very vague, detailed, client changes their mind, client clarification,
  other project types), each naming the ability it tests.
- A **feature reference** marked Available / Partially available, and a short **How it is built** section.
- Progress ticks are saved in your browser only. Only the client-link steps need a free account.

## How it works
```
paste → mask phones/emails → numbered sentences S1..Sn
      → Model A (Gemma) proposes items with exact quotes
      → Code Referee: a quote not found in the request is rejected
      → vague-word rules + gap checker (code)
      → Model B (DeepSeek) checks every Confirmed item ‖ Model A writes questions
      → code ranks questions; brief built from Confirmed items only
```
**The AI suggests, code verifies.** Nothing is marked Confirmed unless the client's exact words exist in the request,
and a second model from a different lab agrees it is stated, not assumed.

## Run locally
Backend (Python 3.13):
```bash
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env   # then put your Adaption API key in .env
.venv/bin/uvicorn app.main:app --reload --port 8000
.venv/bin/pytest       # 396 tests, no API key needed (fake model, in-memory database)
.venv/bin/python -m tests.eval   # accuracy on the 40-case gold set (real AI, needs the key)
```
Frontend (Node 22):
```bash
cd frontend && npm install
VITE_API_URL=/ npm run dev   # "/" = same address, Vite forwards /api to :8000 (login works)
npm run dev                  # without VITE_API_URL: offline demo data, no accounts
npm test
```
Deploy: see [docs/09-deploy.md](docs/09-deploy.md).

## Tech
React 19 + Vite + TypeScript + Tailwind CSS · FastAPI + Pydantic v2 + SQLAlchemy · PostgreSQL (Neon) ·
Adaption API (Gemma, DeepSeek, GLM) · Tesseract.js · Google OAuth · Resend · Razorpay (test mode) ·
Vitest + pytest + Playwright · GitHub Actions CI · Vercel + Render.

**Tests (12–13 Dec):** 396 backend, 181 frontend unit, 23 browser suites (735 checks); gold set of 40 requests
(13 Dec): quotes 100%, invented Confirmed 0, labels 98.2%, missing caught 99.2%, 6 of 7 targets met (see
[/accuracy](https://www.alignora.cv/accuracy)). Error states (server asleep or unreachable, AI down,
rate limit, empty or too-long input): 21 browser checks. Details: [docs/04-test-plan.md](docs/04-test-plan.md).

## Roadmap
Each phase starts from a limit we state openly and has a target we can measure. The AI suggests and code verifies, in
every phase.

| When | Phase | What we build | Target |
|---|---|---|---|
| **Now** (14 Dec 2026) | Shipped | Everything above, live at www.alignora.cv | 0 invented facts on 40 requests |
| **Jan–Feb 2027** | 1 · Prove it with real users | Tests with 10 freelancers and 3 agencies; 100 real, consented, anonymised messages labelled by two people on `/accuracy`; a higher AI limit, a visible queue and an always-on server | Labels ≥ 90% on real messages; 95% of reviews under 20 s with 20 people at once |
| **Mar–May 2027** | 2 · Fit how freelancers work | Long chats in parts; voice notes and PDFs; answers inside WhatsApp Business; live payments and invoices | Half of requests start from a chat, screenshot or voice note |
| **Jun–Dec 2027** | 3 · Grow | Rate hints from past accepted proposals; payment milestones; Tamil, Kannada, Marathi, Bengali; an Android app | 500 freelancers a month; Pro pays for the AI and servers |

Free keeps every feature above; Pro (₹499 a month) adds branding, live payments and invoices. Never built: live
co-editing, task assignment, or training our own model on clients' messages. Full version: `docs/11-round3-submission.md` §7.

## Project docs
- [Project plan](docs/00-project-plan.md): process, milestones, quality gates, risks
- [Requirements](docs/02-requirements.md) · [Design](docs/03-design.md) · [Test plan](docs/04-test-plan.md)
- [Traceability: deck → requirements → tests](docs/08-traceability.md)
- [Decisions](docs/06-decisions.md) · [Changes from the Round 1 plan](docs/07-changes-from-plan.md) · [Deploy guide](docs/09-deploy.md)
- [Round 3 submission](docs/11-round3-submission.md): improvements, technical details, testing notes, contributions

## AI-use disclosure
AI coding assistants were used during the build; all AI-generated code is reviewed, tested and explained by the author.

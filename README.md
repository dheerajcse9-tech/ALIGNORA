<div align="center">

# ALIGNORA

### From Vision to Clarity. From Clarity to Creation.

**Turn a vague client message into a verified brief, a client document, an SRS and a priced scope the client accepts,
without one invented fact.**

[![Live site](https://img.shields.io/badge/live-www.alignora.cv-3d40d4)](https://www.alignora.cv)
[![No sign-up](https://img.shields.io/badge/try%20it-no%20sign--up-167a3a)](https://www.alignora.cv/new)
[![Demo guide](https://img.shields.io/badge/demo%20guide-5%20minutes-6b3fc4)](https://www.alignora.cv/guide)
[![Accuracy](https://img.shields.io/badge/invented%20facts-0%20on%2040%20requests-167a3a)](https://www.alignora.cv/accuracy)
[![CI](https://github.com/dheerajcse9-tech/ALIGNORA/actions/workflows/ci.yml/badge.svg)](https://github.com/dheerajcse9-tech/ALIGNORA/actions/workflows/ci.yml)

**[Open the app](https://www.alignora.cv)** · **[Demo guide](https://www.alignora.cv/guide)** ·
**[Accuracy scorecard](https://www.alignora.cv/accuracy)** ·
**[Project PDF](docs/submission/ALIGNORA-Round3-Final-Build.pdf)** ·
**[Round 3 submission](docs/11-round3-submission.md)**

Built for **CodeAstra India 2026**, problem statement *BriefReady – Project Brief Review* · Final round (Round 3)

![ALIGNORA home page](docs/images/landing.png)

</div>

---

## The problem
A client writes *“Need a modern website for my café, quickly pls, not too costly.”*
The freelancer has to guess what “modern”, “quickly” and “not too costly” mean, quotes a price on those guesses,
and the project ends in rework and arguments about scope.

## What ALIGNORA does
1. **Reads the message in any form:** pasted text, screenshots, photos of notes, a website the client wants to copy,
   or a WhatsApp chat export. English, Hinglish or a mix.
2. **Sorts every point** into **Confirmed** (with the client's exact words), **Unclear** (vague, like “modern”) or
   **Missing** (never said, but needed). Click a point and its words light up in the original message.
3. **Asks the right questions**, most important first, each with a “Why I'm asking” line. The client answers on a
   no-login link, as a form or a short **chat in English, Hindi, Telugu or Hinglish**.
4. **Hands over documents**: a plain-words **Project Scope Document** for the client and a numbered **SRS** for the
   developer, both built by code from the same verified records.
5. **Prices and locks the scope**: a **proposal** priced from the freelancer's rate card. The client clicks
   “I accept this scope” and that version is locked. A later message is checked against it, and any change gets its
   own price and time.

> **The AI suggests, code verifies.** Nothing is Confirmed unless the client's exact words exist in the message, and a
> second AI from a different lab agrees. The AI never writes a fact, a document or a price on its own.

## Try it in 60 seconds (no sign-up)
1. Open **[www.alignora.cv/new](https://www.alignora.cv/new)**.
2. Pick a sample. There are 21: 15 typed messages and 6 screenshots and photos, each marked Low, Medium or High detail.
3. Press **Review request**. After about 10 seconds you get labels, quotes and questions.
4. Open the **Documents**, **Proposal** (“Use example rates”) and **Plan** tabs.

For the full tour, the **[Hackathon Demo Guide](https://www.alignora.cv/guide)** has a 5-minute quick demo and 14
steps with the real button names. Steps 1–11 need no account.

## Screenshots
A review: every point quotes the client's words, a contradiction is shown instead of guessed, and the first question
to ask is on top.

![A review of a clothing-store request](docs/images/review.png)

| Client Project Scope Document | A new message checked against the accepted scope | The client answers in Hindi |
|---|---|---|
| ![Client document](docs/images/client-document.png) | ![Scope check](docs/images/scope-check.png) | ![Client chat in Hindi](docs/images/client-chat-hindi.png) |

Picture samples in the Sample Library: chats, an email, a photo of notes and a website “like this”, from low to high
detail.

![Picture samples](docs/images/picture-samples.png)

All screenshots come from the browser tests; every name and request in them is made up.

## Features
### The three Round 3 improvements (promised in Round 2, all delivered)
| Improvement | What you get |
|---|---|
| **1. Smart Intake + Clarify Chat** | Up to 5 screenshots or photos, read by a vision AI and checked by you before any review; each sentence remembers its image (“Image 2 · S4”). A website screenshot is understood as a design example, never as the client's words. WhatsApp exports are read on your device; only the client's messages are used. The client answers in a short chat in 4 languages, with one follow-up when a reply is vague. |
| **2. Dual Documents** | A client Project Scope Document and a developer SRS (FR-001…, acceptance criteria, sources, traceability table), built by code. Saved versions (v1, v2…), PDF export and a no-login share link. |
| **3. Instant Proposal + Scope Lock** | Priced by code from your rate card, one line per agreed point with its quote. Open points are “priced once decided”, never guessed. The client accepts by name and the version is locked. A later message is sorted into *included*, *change* or *conflict*, and a change is priced (“+₹6,000, +5 days”). |

### Also in the product
| Area | Features |
|---|---|
| **Core review** | Evidence Lock · two-model check (“Verified by 2 models”) · Code Referee · Meaning Picker for vague words · Readiness score with “don't quote yet” · conflict records · follow-up decisions for features (payments, login, delivery…) · one point per feature · editable brief, checklist and questions · copy as Markdown |
| **Client side** | No-login form or chat · accept, reject, ask for clarification or ask again · every answer kept with its history · nothing Confirmed until you accept it |
| **Planning** | Plan tab: fixed phases, Agile sprints or a design loop, chosen by code rules that quote the review's own numbers · date reader with warnings when content comes too late |
| **Language help** | Hinglish mode · questions copied in Hinglish, Hindi or Telugu · spelling help (“webiste → website”) that never changes the client's words |
| **Accounts** | Guest mode for everything core · email or Google sign-in · My work dashboard · teams with shared projects · real emails (verify, reset, invites, “your client answered”) |
| **Business** | Free and Pro plans; Pro adds branding on documents. Razorpay **test mode** only, and every feature stays free |
| **Trust** | Phones and emails masked before any language model reads the text · prompt-injection check in code · public accuracy scorecard |

## How it works
```mermaid
flowchart LR
  A[Message, screenshots<br/>or WhatsApp chat] --> B[Mask phones and emails<br/>number sentences S1..Sn]
  B --> C[AI 1 · Gemma<br/>proposes points with quotes]
  C --> D{Code Referee<br/>is the quote in the message?}
  D -- no --> X[Rejected or Unclear]
  D -- yes --> E[Rules in code<br/>vague words · gaps · conflicts · follow-ups]
  E --> F[AI 2 · DeepSeek<br/>checks every Confirmed point]
  F --> G[Code ranks questions<br/>builds brief, documents, proposal]
  G --> H[Client answers<br/>form or chat]
  H --> I[Freelancer accepts]
  I --> G
```
If an AI fails, the app retries, switches to a backup model, and finally shows a rule-based partial result with a
clear banner. It never shows a blank screen.

## Accuracy (public at [/accuracy](https://www.alignora.cv/accuracy))
Latest run: 13 Dec 2026, 40 requests (12 written in Round 2, 28 made up and marked as made up), answer keys
written before any run.

| Metric | Result | Target |
|---|---|---|
| Quotes found in the message | **100%** | 100% |
| Invented Confirmed points | **0** | 0 |
| Vague words marked Confirmed | **0** | 0 |
| Labels right | **98.2%** | ≥ 85% |
| Missing decisions caught | **99.2%** | ≥ 90% |
| Conflicts found / false conflicts | **5 of 5 / 0** | all / 0 |
| Stated facts marked Missing | 2 | 0 (missed, shown openly) |
| Median time per review | 11.4 s | < 20 s |

6 of 7 targets met. The miss is shown on the scorecard as a miss; it was not patched for the test.

## Tech
| Layer | Built with |
|---|---|
| Frontend | React 19, Vite, TypeScript (strict), Tailwind CSS v4, Tesseract.js (device image reader) |
| Backend | Python 3.13, FastAPI, Pydantic v2, SQLAlchemy |
| AI | Adaption API: Gemma 4 (extracts, reads images), DeepSeek V4 Flash (verifies), GLM 5.3 Flash (backup) |
| Data | Neon PostgreSQL (SQLite for local work and tests) |
| Services | Google OAuth, Resend (email), Razorpay (test mode) |
| Hosting | Vercel (frontend) + Render (backend), domain `alignora.cv` |
| Quality | pytest, Vitest, Playwright, ruff, oxlint, GitHub Actions CI |

**Tests:** 396 backend tests, 185 frontend unit tests and more than 25 browser suites (800+ checks, desktop and phone width),
plus the 40-request accuracy run. Unit tests use a fake AI, so they need no key.

## Run locally
**Backend** (Python 3.13):
```bash
cd backend && python -m venv .venv && .venv/bin/pip install -r requirements-dev.txt
cp .env.example .env   # then put your Adaption API key in .env
.venv/bin/uvicorn app.main:app --reload --port 8000
.venv/bin/pytest                  # no API key needed (fake model, in-memory database)
.venv/bin/python -m tests.eval    # accuracy on the 40-request gold set (real AI, needs the key)
```
**Frontend** (Node 22):
```bash
cd frontend && npm install
VITE_API_URL=/ npm run dev   # "/" = same address; Vite forwards /api to :8000, so login works
npm test
```
Without `VITE_API_URL`, `npm run dev` shows offline demo data with no accounts.
Deploying it yourself: [docs/09-deploy.md](docs/09-deploy.md).

```
backend/   FastAPI app: pipeline, agents, referee, rules, accounts, links, documents, proposals, payments
           tests/ (pytest + the 40-request gold set and its results)
frontend/  React app: pages, components, lib/ (brief, documents, proposal, plan, dates… all built by code)
           public/samples, public/demo (made-up picture samples and demo files)
docs/      plan, requirements, design, tests, decisions, changes, traceability, deploy, submission, PDF
```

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
co-editing, task assignment, or training our own model on clients' messages. Full version:
[docs/11-round3-submission.md](docs/11-round3-submission.md) §7.

## Honest limits
- No tests with real freelancers yet (phase 1 of the roadmap).
- 28 of the 40 accuracy requests are made up (marked); real client messages could not be published.
- AI answers vary a little between runs; the code checks hold on every run.
- The free server can sleep; the first review may then take up to a minute (the page says “Waking up the server…”).
- Payments are Razorpay test mode only.

## Project docs
| Document | What it holds |
|---|---|
| [Project plan](docs/00-project-plan.md) | Process, milestones, quality gates, risks |
| [Requirements](docs/02-requirements.md) · [Design](docs/03-design.md) | What it must do (FR / NFR) and how it is built |
| [Test plan](docs/04-test-plan.md) · [Accuracy runs](backend/tests/results/README.md) | How accuracy is measured, every run |
| [Decisions](docs/06-decisions.md) · [Changes from plan](docs/07-changes-from-plan.md) | Every real choice and why |
| [Traceability](docs/08-traceability.md) | Round 1 deck → requirement → task → test |
| [Round 3 submission](docs/11-round3-submission.md) · [PDF](docs/submission/ALIGNORA-Round3-Final-Build.pdf) | Improvements, technical details, testing notes, contributions |
| [Feature list](docs/12-feature-list.md) · [Technical summary](docs/13-technical-summary.md) · [Testing details](docs/14-testing-details.md) · [Three improvements](docs/15-three-improvements.md) · [Roadmap](docs/16-roadmap.md) | Every working feature, one per line; architecture, data flow, models, infrastructure, hardest problem; how it was tested, what was fixed, what is still imperfect; each Round 2 promise against what was delivered; roadmap with who, order and cost |

## Team
Solo build by **M. Dheeraj**, B.Tech CSE (3rd year), NIT Andhra Pradesh.

**AI-use disclosure:** AI coding assistants were used during the build, as the rules allow. All AI-generated code was
reviewed, tested and explained by the author, and every decision is logged in [docs/06-decisions.md](docs/06-decisions.md).

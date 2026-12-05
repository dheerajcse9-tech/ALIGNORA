# ALIGNORA

**From Vision to Clarity. From Clarity to Creation.**

ALIGNORA turns a vague client request into a verified project brief. Requirements are labelled
**Confirmed / Unclear / Missing**, each with the client's exact words, and the brief comes with a
deliverables checklist and ranked questions for the client. Everything is editable and copyable.

Built for **CodeAstra India 2026, Round 2** (problem statement: *BriefReady – Project Brief Review*).

> 🚧 Round 2 build in progress (5–8 Dec 2026). Live link, screenshots and accuracy results are coming soon.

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
.venv/bin/pytest       # 70 tests, no API key needed (fake model, in-memory database)
.venv/bin/python -m tests.eval   # accuracy on the 12-case gold set (real AI, needs the key)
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
React 19 + Vite + TypeScript + Tailwind CSS · FastAPI + Pydantic v2 · Adaption API (Gemma, DeepSeek, GLM) ·
Vitest + pytest + Playwright · GitHub Actions CI · Vercel + Render.

## Project docs
- [Project plan](docs/00-project-plan.md): process, milestones, quality gates, risks
- [Requirements](docs/02-requirements.md) · [Design](docs/03-design.md) · [Test plan](docs/04-test-plan.md)
- [Traceability: deck → requirements → tests](docs/08-traceability.md)
- [Decisions](docs/06-decisions.md) · [Changes from the Round 1 plan](docs/07-changes-from-plan.md) · [Deploy guide](docs/09-deploy.md)

## AI-use disclosure
AI coding assistants were used during the build; all AI-generated code is reviewed, tested and explained by the author.

# 05 — Tasks (tick as you finish; one task = one or more commits)

## Day 0 — setup (5 Dec morning) → milestone M0, then M1
- [x] Create GitHub repo `alignora` (public), clone, add these docs + CLAUDE.md
- [x] Project plan (00) + deck traceability audit (08)
- [x] `.gitignore` (node_modules, .venv, .env, __pycache__)
- [ ] Owner approves the open decisions in 08-traceability.md, then update 02-requirements.md
- [x] Get the AI API key (Adaption, hackathon credits) and choose models by spike (see docs/spikes/)
- [ ] Read Adaption's terms of service on training with customer data (owner)
- [ ] Backend skeleton: FastAPI + `/api/health` + first pytest, `.env.example`, runs locally
- [ ] Frontend skeleton: Vite + React + TS + Tailwind, calls `/api/health`
- [ ] CI: GitHub Actions runs pytest + ruff + frontend build on every push
- [ ] **M1 walking skeleton live:** backend on Render, frontend on Vercel, "API: ok" shows in incognito

## Day 1 — core runs end to end (5 Dec)
- [ ] `schemas.py`: the data contract (FR-3, FR-4)
- [ ] `preprocess.py` + unit tests (FR-2, NFR-4)
- [ ] `llm/provider.py`: provider A with JSON output, retry (NFR-3)
- [ ] `agents/extractor.py` (FR-3, FR-4)
- [ ] `referee.py` + unit tests (FR-4, NFR-1)
- [ ] `POST /api/review` returns sentences + items
- [ ] Gold set: first 10 requests written by hand
- [ ] Frontend: Home (paste box + samples) and Review (numbered original | labelled items) (FR-1, FR-2, FR-11)
- [ ] Deploy: backend to Render, frontend to Vercel, CORS set, live link works in incognito

## Day 2 — every required capability (6 Dec)
- [ ] `agents/gaps.py` + vague words (FR-5, FR-14 rules part)
- [ ] `agents/questions.py`: ranking (FR-7)
- [ ] `agents/brief.py`: brief + deliverables (FR-6, FR-8)
- [ ] Frontend tabs: Review | Brief | Checklist | Questions
- [ ] Inline editing (FR-9) + copy as Markdown (FR-10)
- [ ] Evidence Lock highlight (FR-12)
- [ ] Provider B verifier + fallback (FR-13)
- [ ] Eval script + first results file (04-test-plan.md)
- [ ] Optional sign-in + Neon projects (FR-16), only after everything above works

## Day 3 — reliable and usable (7 Dec)
- [ ] Meaning Picker (FR-14) + Readiness Score (FR-15)
- [ ] Loading, error and cold-start states (NFR-2, NFR-3)
- [ ] Mobile layout check (NFR-5)
- [ ] Improve prompts until the gold-set targets are met; save results
- [ ] 3–5 user tests, fix the top issues
- [ ] README: what, live link, screenshots, run locally, architecture, accuracy results, AI-use disclosure

## Submission (7 Dec night / 8 Dec before 10:00)
- [ ] Update the project PDF (screenshots of the real app, changes, Round 3 plan)
- [ ] Write: completed features, tech details, changes from plan, 3 improvements
- [ ] Test every link in incognito, then submit

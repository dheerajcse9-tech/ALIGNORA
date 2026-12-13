# 05 — Tasks (tick as you finish; one task = one or more commits)

## Day 0 — setup (5 Dec morning) → milestone M0, then M1
- [x] Create GitHub repo `alignora` (public), clone, add these docs + CLAUDE.md
- [x] Project plan (00) + deck traceability audit (08)
- [x] `.gitignore` (node_modules, .venv, .env, __pycache__)
- [x] Owner approves the open decisions in 08-traceability.md, then update 02-requirements.md
- [x] Get the AI API key (Adaption, hackathon credits) and choose models by spike (see docs/spikes/)
- [ ] Read Adaption's terms of service on training with customer data (owner)
- [x] Backend skeleton: FastAPI + `/api/health` + first pytest, `.env.example`, runs locally
- [x] Frontend skeleton: Vite + React + TS (strict) + Tailwind v4 + Vitest
- [x] Frontend calls `/api/health` (warm-up ping) and `/api/review`; slow-server message after 15 s
- [x] CI: frontend lint + tests + build on every push
- [x] CI: add backend pytest + ruff
- [x] **M1 walking skeleton live:** backend on Render, frontend on Vercel, "API: ok" shows in incognito

## Day 1 — core runs end to end (5 Dec)
- [x] **Main interface on demo data (contract-first)**: Home (paste box, 3 samples, project type, limits, privacy note) and Review
      (numbered masked original | tabs Review · Brief · Checklist · Questions), readiness bar with blocking warning, Evidence Lock both ways,
      Meaning Picker, two-model badges, relabel, inline editing everywhere, Freelancer assumption tags + undo, copy brief/questions as Markdown,
      edits kept on refresh, phone layout. 18 unit tests + 21 browser checks pass (FR-1, 2, 6–12, 14, 15, 20, 21 UI; NFR-5, NFR-9)
- [x] `schemas.py`: the data contract (FR-3, FR-4)
- [x] `preprocess.py` + unit tests (FR-2, NFR-4)
- [x] `llm/provider.py`: provider A with JSON output, retry (NFR-3)
- [x] `agents/extractor.py` (FR-3, FR-4)
- [x] `referee.py` + unit tests (FR-4, NFR-1)
- [x] `POST /api/review` returns sentences + items
- [x] Gold set: 12 requests written by hand
- [x] Frontend: Home (paste box + samples) and Review (numbered original | labelled items) (FR-1, FR-2, FR-11)
- [x] **Live AI pipeline end to end locally** (Gemma → referee → rules → gaps → DeepSeek verify ‖ Gemma questions): 5–11 s, 4 parallel requests OK, injection ignored. 38 backend tests
- [x] Deploy: backend to Render, frontend to Vercel, CORS set, live link works in incognito (re-checked 12 Dec, step 9)

## Day 2 — every required capability (6 Dec)
- [x] `agents/gaps.py` + vague words (FR-5, FR-14 rules part)
- [x] `agents/questions.py`: ranking (FR-7)
- [x] `agents/brief.py`: brief + deliverables (FR-6, FR-8)
- [x] Frontend tabs: Review | Brief | Checklist | Questions
- [x] Inline editing (FR-9) + copy as Markdown (FR-10)
- [x] Evidence Lock highlight (FR-12)
- [x] Provider B verifier + fallback (FR-13)
- [x] Eval script + results files (04-test-plan.md)

## Owner's additions (approved 5 Dec), in this order; the core review must keep working with no login
- [x] 1. Gold set (12 requests) + `python -m tests.eval` + results history: all NFR-1 targets met (tests/results/README.md)
- [x] 2. Real website structure: landing `/`, `/new` (with `?sample=`), `/review`, 404, simple view with "Show evidence" (FR-23). 35 browser checks pass
- [x] 3. Email sign-in, "My work" dashboard, saved projects with autosave and status, delete (FR-16, NFR-10). 70 backend tests, 22 + 35 browser checks. Vercel `/api` rewrite is written in docs/09-deploy.md (added at deploy)
- [x] 4. Client question form `/c/:token`; answers flow into the brief (FR-17). 77 backend tests, 21 unit tests, 22 + 35 browser checks (client on a phone, accept/undo, cancelled link)
- [x] 5. Teams: invite link + email match, shared projects (FR-22); cut in Round 2, built in Round 3 (step 8c)
- [ ] 6. Deploy: Neon + Render + Vercel, checked in incognito
- [x] 7. Live “AI agents at work” view from real step reports (FR-26). 96 backend tests, browser check of the live panel
- [x] 8. Review screen redesign: overview tiles, “Ask this first”, grouped lists, “How this review was made” (FR-23). 35 demo + 22 + 22 browser checks
- [x] 9. Welcome questions after sign-up shape the dashboard: greeting, tips, samples, default project type, share-button order (FR-27). 101 backend tests, 26 unit tests, 27 browser checks
- [x] 11. Follow-up decisions for requested features + a question for every open decision, shortlist of 8 (FR-28, FR-29). 112 backend tests, 31 unit tests, 18 new browser checks + 35 demo + 22 + 22 + 27
- [x] 12. M1b atomic extraction: one point per feature, exact quotes kept, `part_of` (FR-30). 9 tests in `test_atomic.py`; eval 12:20 (labels 97% → 100%)
- [x] 13. M1c conflict records with both quotes, explanation, question, status and history; nothing picks a winner (FR-31). 9 tests in `test_conflicts.py`, 5 unit tests, 18 browser checks; eval 12:25 (conflicts 2/2, false 0)
- [x] 14. M2 complete client clarification: answer statuses and history, reject, clarification, ask again, versioned links, stale pages refused, recalculated follow-ups (FR-32). 141 backend tests, 45 unit tests, 35 new browser checks + all earlier suites
- [x] 15. Traceable client questions: kind, basis, evidence and "why I'm asking" on every question; store decisions only while open and in scope; no uninvited tools; AI rewording guarded by code (FR-33). 159 backend tests (16 in `test_question_quality.py`), 45 unit tests, browser suites (demo 35, followups 22, conflicts 18, clarify 35, client 23, accounts 22, welcome 27)
- [x] 16. Hackathon Demo Guide at `/guide` (FR-34): 9 steps, quick demo, 5 scenarios, feature reference, stack; progress saved in the browser. 9 new unit tests (54 in all), 61 browser checks at desktop and phone width, all earlier suites re-run. Also fixed a false deadline conflict found while checking the guide's samples (160 backend tests)
- [x] 17. Sample Library on `/new` (FR-11): 15 realistic requests in 5 categories (3 originals kept), project type and detail level, “What this sample tests”, browse-all dialog with filters; picking fills text + type, never submits. 7 new unit tests (61 in all), 70 new browser checks at desktop and phone width, earlier suites re-run
- [x] 10. Calmer review screen + plainer words after owner feedback (FR-23, FR-15 wording). 35 demo + 22 + 22 + 27 browser checks, 26 unit tests

## Day 3 — reliable and usable (7 Dec)
- [x] Meaning Picker (FR-14) + Readiness Score (FR-15) (built with the main interface on Day 1)
- [ ] Loading, error and cold-start states (NFR-2, NFR-3)
- [x] Mobile layout check (NFR-5) (phone width in every browser suite and on the live site)
- [x] Improve prompts until the gold-set targets are met; save results (6 runs)
- [ ] 3–5 user tests, fix the top issues
- [ ] README: what, live link, screenshots, run locally, architecture, accuracy results, AI-use disclosure

## Submission (7 Dec night / 8 Dec before 10:00)
- [ ] Update the project PDF (screenshots of the real app, changes, Round 3 plan)
- [ ] Write: completed features, tech details, changes from plan, 3 improvements
- [ ] Test every link in incognito, then submit

## Round 3 — final build (11 Dec 23:59 → 14 Dec 23:59 IST)
Order agreed with the owner on 11 Dec. Promised improvements are R3-M; the owner's additions are R3-S. What to cut is decided later, by time.
- [x] 0. Requirements and plans for Round 3: FR-35 to FR-43, NFR-11, NFR-12, tasks, decisions, changes, trace, demo guide's “Coming later” list
- [x] 1. Google sign-in (FR-35) + better email checks at sign-up (FR-36). 230 backend tests (20 in `test_google_auth.py`, 50 in `test_email_check.py`, fake Google, fake DNS), 61 unit tests, 26 browser checks against a local fake Google (new and returning user, guest review saved through Google, cancel, Google-only password login, joining an existing account, typo hints, throwaway inbox, phone width, keyboard), accounts 22, welcome 27, client 23, clarify 35 re-run
- [x] 2. Fix the false conflicts found in Round 2 (two different money amounts or dates read as two budgets or two deadlines), and the guest-checkout question asked although answered. 4 new tests in `test_conflicts.py` (14 cases both ways: shop money and customer rules are not clashes; real budget and deadline clashes still caught; AI suggestions resting on a shop rule dropped) + 1 in `test_followups.py`; 235 backend tests; all 27 samples and gold requests re-checked; gold eval 2026-12-11 19:17 all targets met; the clothing sample live: 0 conflicts, budget and deadline Confirmed
- [x] 3. Dual Documents: client Project Scope Document + developer SRS, versions, PDF, share links (FR-40). Documents tab; built by code in `lib/documents.ts`; 18 unit tests in `documents.test.ts` (79 in all), 7 backend tests in `test_documents.py` (242 in all), 51 browser checks (guest preview, quotes all real, SRS table and traceability, copy, print to PDF, brief edits marked as the freelancer's, save v1/v2, older version unchanged, no-login link on a phone shows only that document, cancel, keyboard, phone width); accounts 22, client 23, clarify 35, welcome 27 re-run
- [x] 4. Instant Proposal + Scope Lock: rate card, priced proposal, accept and lock, change requests, versions (FR-41). Proposal tab; priced by code in `lib/proposal.ts`; client page `/q/:token`; 21 unit tests in `proposal.test.ts` (100 in all), 9 backend tests in `test_proposals.py` (251 in all), 59 browser checks (guest example rates and priced lines with real quotes, open points unpriced, edit/remove/put back/add by days, copy, PDF, preview, rates and edits kept through sign-up, send v1, client accepts on a phone with no account, locked, a new message checked by the real pipeline, change request v2 accepted, v1 still readable, wrong link, phone width); documents 48, accounts 22, client 23, clarify 35, welcome 27, guide 61 re-run
- [x] 5. Plan tab: suggested way of working + editable delivery plan (FR-42). Built by code in `lib/plan.ts` (method rules, phases and milestones, deadline reading, sprints, late phases), `PlanTab.tsx`, optional SRS section 8; 20 unit tests in `plan.test.ts` (120 in all), 35 browser checks (reasons with real numbers, every quoted source real, method switch, rename/days/reorder/remove/restore/add phases and tasks, readiness unchanged, copy, SRS section only when added and never in the client document, kept on refresh and saved on the server, undo all, design loop for a design job, sprints keep their week before a close deadline, phone width); documents, proposal, accounts, client, clarify, welcome, guide re-run
- [x] 6. Smart Intake: screenshots and photos as input (FR-37) + spelling help (FR-38)
  - [x] 6a. Smart Intake (FR-37): up to 5 images on `/new` (pick, drop or paste), read in the browser by Tesseract.js served from our own site, text checked and corrected before any review, “Read again with AI” only after a note, `Image 2 · S4` sources in the client's message. 10 backend tests in `test_intake.py` (261 in all), 6 unit tests in `intake.test.ts` (126 in all), 37 browser checks (`e2e-intake`: read on the device with no other host contacted, GIF and 6 MB refused, blank image message, paste, waits while reading, AI re-read after the note and Cancel sends nothing, 5-image limit, renumbering, keyboard, nothing stored, parts and corrections sent, sources shown, phone masked, every quote real, phone width); samples 70 and guide re-run
  - [x] 6b. Spelling help (FR-38): `spelling.py` (fixed lists of short forms, Hinglish words and well-known misspellings + `pyspellchecker` for typing slips only; names, brands, capitals, numbers, contacts and British spellings left alone), hints beside the message on `/new` (switchable) and after the review, given to the extractor as a reading aid outside the client's text. 15 tests in `test_spelling.py` (276 in all), 18 browser checks (`e2e-spelling`); no false hint on the 12 gold requests or the 15 samples; gold eval 2026-12-12 09:51: all NFR-1 targets met, no drop from 2026-12-11
  - [x] 6c. Better image reading (owner's feedback, 12 Dec): photo clean-up only for photos, chat layout rules (wrapped bubbles on one line; message times, ticks, status bar and app labels left out; emoji marks; “|” → “I”), money-amount warning. Benchmark of 11 images (`frontend/scripts/ocr-bench/`): words 91.8% → 97.7%, junk 18.2% → 6.4%, whole messages 29% → 76%. 10 unit tests in `ocrLayout.test.ts` (136 in all); `e2e-intake` 39 checks re-run
  - [x] 6e. Images go to the AI automatically (owner's choice, 12 Dec, replaces option c): no extra click or note; the page says the AI sees the whole image before one is added; the device reader is the backup when the AI fails and says why; “Understand with AI” only to try again. `e2e-intake` rewritten (39 checks: AI reads with “₹” and emoji, smaller JPEG sent, AI down → device with a reason, try again) and `e2e-design` (40) pass with the real AI; 146 unit tests
  - [x] 6d. Design examples (owner's request, 12 Dec): a website or app screenshot the client shares (“make it like this”) is understood by the AI on request (what it is, sections, look, features), shown as ALIGNORA's description, sent to the review as a reference (never the client's words), “like this” stays Unclear, and code asks which parts the client wants; images are shrunk before the AI (big ones were refused). 24 tests in `test_references.py` (323 in all), 5 new unit tests (146 in all), 40 browser checks (`e2e-design`, real AI, desktop and phone); `e2e-intake` 39 re-run
- [x] 7. Clarify Chat on the client link (FR-39): the same link opens as a chat (client chooses, or “Opens as: Chat” gives `?chat=1`); English, Hindi, Telugu or Hinglish; questions translated once by the AI and checked by code (same questions and options, the client's quoted words kept), English always shown under them; one follow-up by code rules for a vague reply or no decision; every reply saved word for word as a normal answer with its turns; an AI line per answer only as a suggestion (dropped if it names a number the client never wrote); masked before any AI call; AI down → the form. 23 tests in `test_chat.py` (299 in all), 5 unit tests in `chat.test.ts` (141 in all), 33 browser checks (`e2e-chat`: Hindi chat on a phone with no account and the real AI, follow-ups, Enter sends, nothing Confirmed until Accept, the brief uses the exact words, AI down → form, English chat, phone width); client 23, clarify and guide re-run
- [x] 8. Plans and payments in Razorpay test mode (FR-43): `/pricing` with Free and Pro (₹499 for 30 days, test mode said plainly, test UPI id and card shown), server-made order, Razorpay's own checkout window, HMAC-SHA256 signature checked by the server before Pro turns on, cancel/fail/forged signature change nothing, live keys refused, every feature stays on Free; Pro adds a business name and logo on documents and proposals (app, share links, PDF). 10 tests in `test_payments.py` (393 backend in all), 3 unit tests in `billing.test.ts` (172 in all), 36 browser checks (`e2e-payments`, against a local stand-in for Razorpay: guest, cancel, fail, forged, pay, extend, SVG logo refused, branding in the app and on a client's phone, Free user has none, another user's order refused, keyboard, phone width) + live key switched off; documents and proposal suites re-run. Owner: Razorpay test keys in Render
- [x] 8a. WhatsApp chat import (FR-18): `lib/whatsapp.ts` reads Android and iPhone exports (and the iPhone `.zip`, with the browser's own unzip), drops WhatsApp's notices and media lines, the user picks the client, only the client's messages are used (one per line, never names), a long chat keeps its newest days that fit and an earlier day can be picked; a “WhatsApp chat” part with `WhatsApp chat · S…` sources. 3 tests in `test_whatsapp.py` (326 in all), 10 unit tests (`whatsapp.test.ts` 8, `intake.test.ts` 2; 156 in all), 28 browser checks (`e2e-whatsapp`, real AI: nothing sent while opening, no names sent or saved, every quote real, long chat, zip, keyboard, phone width)
- [x] 8a-2. Hinglish mode (FR-18): more Hinglish vague words (longest phrase first) and feature words for follow-ups, “nahi chahiye” after a feature rules it out; “Client’s language” on the Questions tab: “Copy in Hinglish / हिन्दी / తెలుగు” (AI translation checked by code, English shown under each), the client link opens in that language (`lang=`), the client form reads it and its fixed words in four languages, a chat link starts in it; answers are saved in the freelancer’s own option words; translation down → English. 7 tests in `test_hinglish.py` (333 in all), 4 unit tests (160 in all), 26 browser checks (`e2e-hinglish`, real AI); client 23 and chat re-run
- [ ] 8b. Accuracy Scorecard on 40 requests + `/accuracy` page (FR-19)
  - [x] 28 new made-up requests (g13–g40) with keys written before any run, `group` on all 40, `summary()` → `accuracy.json`; `test_eval.py` 45 tests
  - [x] `/accuracy` page (no login) from the saved file only, pending state, linked from the landing page, footer and guide; 6 unit tests in `accuracy.test.ts` (166 in all), 13 browser checks (`e2e-accuracy`: pending shows no numbers, a full run's layout, 40 rows, 28 marked made up, targets missed in words, phone width)
  - [ ] Owner checks the 28 keys (`backend/tests/gold/REVIEW-g13-g40.md`), then the first 40-request run with the real AI
- [x] 8c. Teams (FR-22): create a team, invite by email (link + matching account), shared projects with “Edited by”, roles (owner removes, member leaves), move a project into a team, a teammate's newer save refused with their name (409, never overwritten), outsiders 404. 8 tests in `test_teams.py` (370 backend in all), 4 unit tests in `teams.test.ts` (169 in all), 31 browser checks (`e2e-teams`: two browsers, join on a phone by sign-up, filter, refused stale save + reload, outsider, used / wrong-account / cancelled invites, removal); accounts 22, client 23, documents, clarify re-run
- [x] 8d. Real emails with Resend (FR-24): verify link at sign-up (24 h), forgot / reset password (1 h, once, ends other sessions, same answer for any address), team invites emailed, “your client answered” at most once an hour per link, no request text in any email, everything works without the key. 11 tests in `test_emails.py` + 2 in `test_google_auth.py` (383 backend in all), 26 browser checks (`e2e-emails`, against a local stand-in for Resend: confirm, resend refused within a minute, invite emailed, client alert once an hour with no request text, forgot/reset, other browser signed out, then with no email set up); accounts 22, teams 31 re-run. Owner: Resend account + domain DNS, then `RESEND_API_KEY` and `EMAIL_FROM` in Render
- [x] 8e. Date reader (FR-44): `lib/dates.ts` reads a client-confirmed deadline (“by 20 January”, “20/01/2027”, “in 6 weeks”) into its calendar date, shown on the point; warnings when it has passed or the client sends content on, after or fewer than 10 working days before it; vague dates never read; no label, item or Readiness changes. The Plan tab uses the same reader (now with years). 7 unit tests in `dates.test.ts` (179 in all), 11 browser checks (`e2e-dates`, real AI: date and “3 working days” warning, still Confirmed, Plan tab agrees, past date warned, “before Diwali” untouched, phone width)
Cut line (owner, 12 Dec): whatever is not finished by 14 Dec 12:00 IST is left out; then step 9 starts. Order: 8a, 8b, 8c, 8d, 8, 8e.
- [ ] 9. Full test run (pytest, unit, every browser suite, gold-set eval), deploy, check every link in incognito
  - [x] Full test run, 12 Dec 16:00: ruff clean; pytest 393 passed; vitest 179, `tsc`, lint and build OK; every browser suite passes (samples 70, guide 61, accuracy 13, welcome 27, accounts 22, client 23, clarify 35, followups 22, conflicts 18, documents 48, proposal 59, plan 35, dates 11, intake 36, design 37, spelling 17, whatsapp 25, hinglish 25, chat 32, teams 31, emails 26, payments 36 + live key switched off, google 26); gold eval 2026-12-12 16:03 (12 cases) all NFR-1 targets met. Two test scripts fixed, not the app: the guide check still expected a “Coming later” feature (all are built now), and the email check typed before the lazily loaded forgot page showed
  - [x] Live site (Vercel + Render) runs the latest code; judge check in a fresh browser with no login, 21 checks: landing, sample review in 11 s (full, not partial), the three labels, “Verified by 2 models”, Copy brief / Copy questions, every tab, `/guide`, `/accuracy`, `/pricing`, `/login`, 404, phone width with no sideways scroll, no page errors. Live settings: Google on, Razorpay test key on, email off
  - [ ] Owner: on the live site, create an account and sign in with Google once (no test accounts made on production by the builder); add Resend (`RESEND_API_KEY`, `EMAIL_FROM`) when the domain is ready
- [x] 9b. Proposal fix (owner, 13 Dec): shop rules (shipping fee, return or refund window, where refunds go) and payment options are listed as “set up with the work above, at no extra cost” instead of priced lines (FR-41). 2 new unit tests (181 in all), `e2e-proposal` 59 re-run, the detailed clothing sample checked with the real AI (4 rule points moved out of the price, total ₹72,000 with example rates)
- [ ] 10. Updated PDF, completed-improvements list, technical details, testing notes, contributions; submit before 14 Dec 23:59 IST
  - [x] Submission text: `docs/11-round3-submission.md` (link, repo, improvements, technical details, testing notes, changes, contributions) + README updated
  - [x] Updated project PDF: `docs/submission/ALIGNORA-Round3-Final-Build.pdf` (16 pages, real screenshots from the browser tests, numbers from the step 9 run), every page checked
  - [ ] Owner: read the PDF and the submission text, re-check the links in incognito, submit

Owner to do: create the Google OAuth client (step 1), Razorpay test keys (step 8) and a Resend account with the domain's DNS records (step 8d); put the secrets only in Render's environment.


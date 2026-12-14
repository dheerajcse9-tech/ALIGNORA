# 08 — Traceability: Round 1 deck → requirements → tasks → tests

Purpose: prove that what we promised in the Round 1 deck is what we build, and that nothing was quietly dropped.
Status key: ✅ covered in `02-requirements.md` · ⚠️ partly covered (gap) · ❌ not covered · 🔀 conflict between deck and docs · R3 = Round 3 on purpose.

Audit done on 2026-12-05 against the deck (31 slides) and docs 01–07.

## A. The problem statement's own requirements (slide 6). Judges score these.
| Deck promise | Req | Status | Note |
|---|---|---|---|
| Take one pasted request, shown beside the review | FR-1, FR-2 | ✅ | |
| Extract deliverables, features, **constraints**, dates, **responsibilities** | FR-3, FR-5 | ⚠️ | Gap-checker categories have no "constraints" category, and "responsibilities" only appears as "content owner". **Proposed:** add `constraints` and widen `content owner` → `responsibilities (who provides what)`. |
| Label each point and quote the original phrase | FR-3, FR-4 | ✅ | |
| Flag vague terms and unsettled decisions | FR-5, FR-14 | ✅ | |
| Brief and checklist from confirmed details only | FR-6, FR-8 | ✅ | |
| Short, prioritised list of client questions | FR-7 | ✅ | |
| Let the user edit and copy **everything** | FR-9, FR-10 | ⚠️ | Slide 24: "every **label**, field and question can be edited". FR-9 doesn't mention changing an item's label. **Proposed:** add it to FR-9. |
| Never present an assumption as a fact | NFR-1 | ⚠️ | Slides 8 and 12: user edits are marked **"Freelancer assumption"**, never shown as client-confirmed. Not in any requirement. **Proposed: FR-20.** |

## B. Features we promised for Round 2 (slides 11, 17, 18, 25)
| Deck promise | Req | Status | Note |
|---|---|---|---|
| Evidence Lock: click item → quote lights up | FR-12 | 🔀 | Deck slide 25: "The core flow and the Evidence Lock **never move**." Docs mark FR-12 as **S**. **Proposed:** FR-12 → **M**. |
| Two-model check, with a "Verified by 2 models" badge | FR-13 | 🔀⚠️ | Deck lists it in the "Round 2 core" box; docs mark it **S**. The badge is shown on *agreement* (slide 11), not only on disagreement. **Proposed:** FR-13 → **M**, and show both badges. |
| Code Referee | FR-4 | ✅ | |
| Meaning Picker | FR-14 | ✅ | S. Cut line: may move to R3 (deck says so) |
| Readiness Score with "N blocking decisions missing · don't quote yet" | FR-15 | ⚠️ | Acceptance criteria lack the blocking list and the warning. **Proposed:** add them. |
| Privacy masking | FR-2, NFR-4 | ✅ | |
| Google + email sign-in, saved projects | FR-16 | ✅ | Became optional; already recorded in 07 |
| Delete a project and all its data (slides 17, 24) | FR-16 | ⚠️ | **Proposed:** add "delete" to FR-16's acceptance criteria. |
| Project type: Auto-detect ▾ (slide 12) and a **project-type checklist** in the Gap Checker (slide 21) | FR-5 | ❌ | Docs use one fixed checklist for every project. **Proposed: FR-21:** detect the project type (website / app / design / other), and the gap checklist adapts. |
| Top question card on the Review tab; "✓ Copied" message | FR-7, FR-10 | ⚠️ | UI details only; added to the UI tasks. |

## C. Pipeline (slides 20, 21)
| Deck promise | Where | Status | Note |
|---|---|---|---|
| Pre-processor: mask, number sentences, parse dates, flag vague words | preprocess.py, vague_words.py | ✅ | |
| Extractor (Model A), JSON, sentence IDs, exact quotes, temperature 0 | agents/extractor.py | ✅ | Temperature 0 added to design notes |
| Code Referee | referee.py | ✅ | |
| Verifier (Model B) checks **only Confirmed** items, **in parallel** | agents/verifier.py | ⚠️ | Not written in the design. Added to design notes (speed). |
| Gap Checker (code, project-type checklist) | agents/gaps.py | ⚠️ | See FR-21 |
| **Clarifier (AI agent)** writes plain questions + meaning options; **code ranks** them | agents/questions.py | ⚠️ | The design doesn't say whether questions come from AI or templates. **Proposed:** AI writes the wording, code ranks; template questions if the AI fails. |
| Brief Builder is **code** (template), never AI | agents/brief.py | ✅ | Stated explicitly now |
| If both providers fail → **rule-based partial analysis** (slide 21) | pipeline.py | 🔀 | NFR-3 says "friendly error". The deck promises a partial result. **Proposed:** NFR-3 → rule-based partial result (masked sentences + vague words + all categories Missing + template questions) with a clear "partial analysis" banner. |
| Identical requests cached (slide 27) | pipeline.py | ❌ | **Proposed: NFR-7** cache by text hash. Protects the free tier during judging. |

## D. Edge cases (slide 8)
| Deck promise | Status | Note |
|---|---|---|
| Hinglish vague words ("simple sa", "jaldi") become Unclear | ⚠️ | The full Hinglish mode is R3, but a few Hinglish words in `vague_words.py` cost almost nothing. **Proposed:** include them in R2. |
| Contradictions shown side by side | R3 | FR-18 |
| **5,000-word** email thread, analysed in parts | 🔀 | FR-1 caps input at **5,000 characters** (≈ 800 words). **Decision needed**, see the list at the end. |
| Almost empty request → readiness ≈ 0%, full question list | ✅ | Gold-set case "need app" |
| **Prompt injection** treated as data | ✅ | NFR-8: data tags in every prompt + `injection.py` code check (warning, nothing Confirmed) + gold case g06 + `test_injection.py` |
| Client never replies → fields stay "To be confirmed"; freelancer's choices labelled "Freelancer assumption" | ⚠️ | Covered by FR-8 + proposed FR-20 |

## E. Responsible design (slide 24)
| Deck promise | Status | Note |
|---|---|---|
| API keys only on the server | ✅ | NFR-4 |
| Rate limits and input-size caps | ⚠️ | The size cap exists (FR-1); there is no rate limit. **Proposed:** add to NFR-8 (per-IP rate limit). |
| AI output schema-validated, shown as plain text, never HTML | ⚠️ | React escapes text by default; we must never use `dangerouslySetInnerHTML`. Added to NFR-8. |
| **AI providers whose terms exclude training on submitted data** | 🔀 | **Problem found:** the Gemini API *free tier* lets Google use prompts to improve products, and human reviewers may read them. Groq says it does not train on API data. **Decision needed**, see the list at the end. |
| Labels use words + icons, not colour alone; keyboard navigation; readable contrast | ❌ | **Proposed: NFR-9** (accessibility). |
| AI use disclosed | ✅ | README task, Day 3 |
| Known limits reported | ✅ | README + eval results |

## F. Accuracy (slide 22) vs test plan
| Deck target | Test plan | Status |
|---|---|---|
| 0 invented facts in Confirmed | Invented confirmations = 0 | ✅ |
| 100% quotes exist (enforced by code) | Quote validity 100% | ✅ |
| 80%+ missing decisions caught | Missing recall ≥ 90% | ✅ (docs are stricter) |
| < 60 s paste → questions | NFR-2 < 20 s | ✅ (docs are stricter) |
| Extraction precision and recall, published | Not listed | ⚠️ **Proposed:** add P/R to the eval table |
| Adversarial: injection, empty, long, Hinglish, contradictions | Gold set has some | ⚠️ **Proposed:** add an injection case + a contradiction case (expected: both kept as Unclear) |

## G. Round 3 promises (kept out of Round 2 on purpose)
~~Clarify Link (FR-17)~~ moved into Round 2 on 2026-12-05 (owner's idea, see 07). Round 3 is now: WhatsApp export + Hinglish mode + Contradiction Catcher (FR-18),
Accuracy Scorecard on 40 requests (FR-19), **Signed brief + change requests (FR-25)**, plus real emails (FR-24) and embeddings for duplicates.
The first three are the "three major improvements" we name in the submission.

## H. Owner's additions on 2026-12-05 (accounts, teams, client form, real-website look)
| Owner's idea | Req | Note |
|---|---|---|
| Email sign-in; freelancer, small team and client each keep their work | FR-16 | One login; personal and team workspaces; clients use a link, never an account |
| Teams add members and share work | FR-22 | Invite link + email match (no emails in Round 2) |
| "Make a Google Form" from the questions, easy for the client | FR-17 | Our own phone-friendly form; answers flow back into the brief |
| Look like a real website, hide unnecessary details | FR-23 | Landing, dashboard, project pages; "Show evidence" toggle |
| Real emails later | FR-24 (R3) | Verification, reset, invites, alerts |
| Show the AI models working, moving from agent to agent | FR-26 | Live “AI agents at work” panel fed by the server's real step reports (`/api/review/stream`); “How this review was made” strip on the finished review. Tests: `test_steps.py`, browser checks |
| Ask questions after sign-up so each person gets their own dashboard | FR-27 | `/welcome`: who you are, what you build, where requests come from (one per screen, skippable). Tests: `test_profile.py`, `profile.test.ts`, 27 browser checks |

---

## I. Round 3 (11 Dec): the promised trio and the owner's additions
| Promise / idea | Req | Status | Note |
|---|---|---|---|
| Improvement 1: Smart Intake (screenshots and photos) | FR-37 | ✅ Built (step 6a, 6d, 6e) | Read and understood by the AI as soon as added (owner, 12 Dec); device reader as backup |
| Improvement 1: Clarify Chat on the client link | FR-39 | ✅ Built (step 7) | Reuses FR-17/FR-32 answers and statuses |
| Improvement 2: Dual Documents (client doc + SRS) | FR-40, NFR-12 | ✅ Built (step 3) | Built by code from the review's records; versions + no-login share links |
| Improvement 3: Instant Proposal + Scope Lock | FR-41, NFR-12 | ✅ Built (step 4) | Absorbs the deck's FR-25 (signed brief + change requests) |
| Google sign-in | FR-35, NFR-11 | ✅ Built (step 1) | Owner creates the Google OAuth client (docs/09-deploy.md §4c) |
| Email checks at sign-up | FR-36 | ✅ Built (step 1) | |
| Spelling help | FR-38 | ✅ Built (step 6b) | Never changes the client's words; a reading aid for the extractor |
| Plan tab (method + delivery plan) | FR-42 | ✅ Built (step 5) | Code rules; optional SRS section 8 |
| Free/Pro plans, Razorpay test mode | FR-43, NFR-11 | ✅ Built (step 8) | Owner creates Razorpay test keys; live keys are refused |
| WhatsApp chat import (owner, 12 Dec: Round 1 promise brought back) | FR-18 | ✅ Built (step 8a) | Newest days that fit instead of “analyse in parts” (07) |
| Hinglish mode | FR-18 | ✅ Built (step 8a-2) | Questions, form and chat in the client's language; the brief stays English |
| 40-request Accuracy Scorecard + `/accuracy` | FR-19 | ✅ Built (step 8b); keys checked by the owner, run 13 Dec (6 of 7 targets met) | 28 of 40 made up and marked (07) |
| Teams | FR-22 | ✅ Built (step 8c) | Invite link + matching email; stale saves refused |
| Real emails (Resend) | FR-24 | ✅ Built (step 8d) | Live since 14 Dec from `hello@alignora.cv` (domain verified in Resend); still works without the key |
| Date reader | FR-44 | ✅ Built (step 8e) | Code rules, no `dateparser` (07) |
| Round 2 bug: two money amounts / dates read as a conflict | FR-31 | ✅ Fixed (step 2) | Reported in the Round 2 submission; also the guest-checkout question asked although answered (FR-33) |

**Decided 2026-12-11 for FR-37: option (c).**  NFR-4 says phones and emails are masked before any language model sees the text, but an image
can't be masked before it is read. Options: (a) read the image in the browser (Tesseract.js; nothing leaves the device until
the text is masked; weaker on handwriting), (b) send the image to a vision model (better reading; the image, contacts
included, reaches the AI provider, which does not store it), (c) both: browser first, vision model only if the user asks.
The owner chose (c): the image is read in the browser; “Read again with AI” (renamed “Understand with AI” on 12 Dec) sends it to a vision model only on request,
with a note that the AI then sees the whole image. **Changed 2026-12-12 (owner):** every image now goes to the AI as soon as
it is added; `/new` says before an image is picked that the AI sees it whole; the browser reader is the backup (06, 07).

## Decisions needed from the owner (blocking 02-requirements update)
1. **Approve the proposed changes** above: FR-12 and FR-13 → M, FR-9 label edit, FR-15 warning, FR-16 delete, new FR-20 (Freelancer assumption), FR-21 (project type), NFR-3 partial result, NFR-7 cache, NFR-8 security, NFR-9 accessibility, the categories `constraints` + `responsibilities`.
2. ~~Input size~~ **Resolved 2026-12-05:** 15,000 characters (about 2,500 words), recorded in 07. Date reader (`dateparser`) not built, recorded in 07.
3. ~~AI providers vs the "no training" promise~~ **Resolved 2026-12-05:** Adaption API (hackathon credits), Gemma extracts + GLM verifies. Responses are not stored by default. Still to do: read Adaption's terms of service on training (the site was not reachable from the build sandbox).

## Trace: requirement → task → test (filled in as we build)
| Req | Task (05-tasks.md) | Test |
|---|---|---|
| FR-1 | Frontend Home; `POST /api/review` validation | `test_api.py::test_empty_and_too_long` |
| FR-2 | `preprocess.py` | `test_preprocess.py` |
| FR-3, FR-4 | `extractor.py`, `referee.py` | `test_referee.py`, gold-set eval |
| FR-5 | `gaps.py` | `test_gaps.py` |
| FR-6, FR-8 | `brief.py` | `test_brief.py` |
| FR-7 | `questions.py` | `test_questions.py` |
| FR-9, FR-10 | Frontend editing + copy | E2E checklist |
| FR-11 | Home samples; Sample Library (`lib/samples.ts` `LIBRARY`, `components/SampleLibrary.tsx`; picture samples `lib/pictureSamples.ts`, `public/samples/`) | `samples.test.ts` (7 tests: 15 samples, originals kept word for word, unique ids, valid project types, coverage of categories and detail levels, featured order, word count) + 70 browser checks at desktop and phone width (every sample fills its exact text and type, selected state, edit, counter, replace, filters, nothing sent, Review request still works) + `pictureSamples.test.ts` (4) + 44 browser checks (`e2e-pictures`, real AI) |
| FR-12 | Evidence Lock | E2E checklist |
| FR-13 | `verifier.py` | `test_verifier.py` (fake provider) |
| NFR-1 | referee + verifier | gold-set eval |
| NFR-3, NFR-2 | `llm/provider.py`, pipeline fallback, error and waking-up states (`lib/api.ts`, `AgentPipeline.tsx`) | `test_provider.py` + 21 browser checks (`e2e-errors`, 13 Dec: unreachable, 502, 429, slow start, AI down → partial, input limits, phone) |
| NFR-4 | `preprocess.py`, logging | `test_preprocess.py`, code review |
| FR-16, NFR-10 | Accounts + dashboard | `test_auth.py`, `test_projects.py` (planned) |
| FR-17 | Client form | `test_client_links.py` (7 tests: privacy, expiry, cancel, only offered options, status) + `logic.test.ts` (accept/undo) + 22 browser checks at phone width |
| FR-22 | Teams (`teams.py`, `_own` in `projects.py`, `Teams.tsx`, `JoinTeam.tsx`, `ProjectPage.tsx` save queue) | `test_teams.py` (8: link + matching email, shared projects private from outsiders incl. links/documents/proposals, stale save 409 naming who, roles, move, delete keeps projects, invites cancel/expire/check, no login, old database columns) + `teams.test.ts` (4) + 31 browser checks (`e2e-teams`) |
| FR-28 | Follow-up decisions (`followups.py`) | `test_followups.py` (11 tests: triggers, already answered, ruled out / maybe, false alarms, de-duplication, injection sentences, partial mode, eval) + `logic.test.ts` (readiness, brief, accept/undo) + 18 browser checks |
| FR-29 | Questions for every open decision, shortlist | `test_questions.py`, `test_followups.py`, `logic.test.ts` (shortlist, move, copy) + browser checks (8 + others, copy sends 8) |
| FR-30 | Atomic requirements (`atomic.py`) | `test_atomic.py` (9 tests: compound, nested, “or”, shared object, fixed pairs, negation “but no…”, hedges, duplicates, quotes/sentence ids) + gold eval 12:20 |
| FR-31 | Conflict records (`conflicts.py`) | `test_conflicts.py` (17 tests; 13 Dec: a change of plan takes the scope points written with it, the first statement keeps its other points, an ordinary scope clash still links both sides; 11 Dec: shop money and customer rules are not clashes, real ones still caught, AI suggestions on shop rules dropped; budget, deadline, platform, feature, change of plan, exceptions and optional wording not flagged, AI pair with a fake quote dropped, points stay Unclear) + `logic.test.ts` (resolve, dismiss, reopen, client answer) + 18 browser checks + gold g07 |
| FR-32 | Client clarification (`client_links.py`, `AnswerThread.tsx`, `answers.ts`) | `test_clarification.py` (10 tests: reject keeps answer + private reason, clarification, ask again, stale 409, closed questions, superseded/accepted locked, cross-user 404, no login 401, expired 410, recalculation masked, delete cascade, legacy link migration, old database columns) + `test_projects.py` (old saved project opens) + `clarify.test.ts` (10) + 35 browser checks |
| FR-33 | Traceable questions (`agents/questions.py`, `followups.py` scope rules, `QuestionsTab.tsx`) | `test_question_quality.py` (16 tests: clothing store, delivery already described, cash on delivery only, pickup only, fully answered store, portfolio, logo, dashboard ×2, coaching app, Hinglish store, partial mode, AI wording with tools / repeats / dropped words rejected) + `test_questions.py`, `test_conflicts.py` + `logic.test.ts` + browser suites |
| FR-34 | Demo guide (`pages/Guide.tsx`, `lib/guide.ts`, `GUIDE_SAMPLES` in `lib/samples.ts`; since 14 Dec 14 steps and demo files `lib/demoFiles.ts`, `public/demo/`) | `guide.test.ts` (9 tests: progress parsing/toggling/percent, hash views, step numbering, account flags, every sample and link valid, every quoted button exists in the app's code, planned work never marked Available) + 61 browser checks (entry points, steps, prev/next, focus, copy, samples, all internal links, scenarios, persistence, reset, completion, phone width signed out and in, a live review of the conflict sample, no console errors) + 45 browser checks (`e2e-demo`, 14 Dec: landing, guide downloads, Round 3 steps, no stale Round 2 text, demo buttons on `/new` with the real AI, WhatsApp demo, desktop and phone) |
| NFR-8 | Orders-to-the-AI check | `test_injection.py` (13 tests: attacks caught, normal words not flagged, nothing Confirmed) + gold g06 |
| FR-35, NFR-11 | Google sign-in (`google_auth.py`, `Login.tsx`) | `test_google_auth.py` (20 tests: PKCE + state + private short cookie, new/returning user, welcome flag, no password for Google accounts, joining an existing account ends its sessions, six bad-token cases, forged/missing state, cancel, Google down, email owned by another Google account, open-redirect guard) + 26 browser checks against a local fake Google |
| FR-36 | Email checks (`email_check.py`, hint in `Login.tsx`) | `test_email_check.py` (50 tests: formats, typos and their fixes, real lookalikes untouched, keep, throwaway, DNS with a fake resolver incl. null MX and a broken resolver, API) + browser checks |
| FR-37, NFR-4 | Smart Intake (`lib/intake.ts`, `lib/ocr.ts`, `lib/useImageIntake.ts`, `components/ImageIntake.tsx`, `scripts/copy-ocr.mjs`, `backend/app/intake.py`, `preprocess_parts`) | `test_intake.py` (10: parts numbered on with their image, no sentence across two images, review with parts masks and checks quotes, image reviews cached apart, bad labels / too many parts / over the limit refused, AI read with no login and nothing logged, wrong type / renamed / broken / too big refused before any AI call, JPEG and WebP, empty image and fallback model, rate limit) + `intake.test.ts` (6) + `ocrLayout.test.ts` (10: wrapped bubbles joined, small message times dropped but the client's own times kept, status bar and app labels, “|”, hyphen, bullets, emoji marks never a real last word, photo-misread times, plain notes unchanged, money doubt) + 39 browser checks + image-reading benchmark (`frontend/scripts/ocr-bench/`). Design examples (`backend/app/references.py`): `test_references.py` (24: design JSON read with limits, plain text and NO_TEXT still a message, endpoint kind, description given to the extractor outside the client's text and masked, nothing quoted or Confirmed from it, “like this” Unclear, the question with options, evidence and rank, no change without an example, cache key, partial result, bad examples refused, pointer words both ways) + `intake.test.ts` (10) + `logic.test.ts` (copied brief) + 40 browser checks (`e2e-design`, real AI) |
| FR-38 | Spelling help (`backend/app/spelling.py`, `/api/spelling`, `components/SpellingHelp.tsx`) | `test_spelling.py` (15: typing slips found, short forms and Hinglish, names / brands / capitals / numbers / contacts / correct English / British spellings left alone, once per word with its sentences, switched-off words dropped, slip rules, the extractor gets the aid outside the client's text while quotes stay original and a “corrected” quote is dropped, switched-off aids not given and cached apart, the endpoint is code only and masks first, partial results keep the aids) + 18 browser checks + gold eval 2026-12-12 09:51 |
| FR-39, NFR-12 | Clarify Chat (`backend/app/chat.py`, `lib/chat.ts`, `pages/ClientChat.tsx`, chat turns in `AnswerThread.tsx`, “Opens as” in `ClientLinkPanel.tsx`) | `test_chat.py` (23: English needs no AI and keeps the order, a Hindi chat translated once, checked and masked, a translation that drops the client's quoted words not used, AI down → 503 and the form still opens, one follow-up for a vague reply and both replies kept word for word, 12 follow-up rule cases, an empty reply gets the question's options, the summary masked, a suggestion only and dropped with an invented number, stale / unknown / accepted / cancelled, AI limit per visitor, every fixed text in every language, old database columns) + `chat.test.ts` (5) + 33 browser checks |
| FR-40, NFR-12 | Dual Documents (`lib/documents.ts`, `DocumentsTab.tsx`, `DocumentView.tsx`, `PrintDoc.tsx`, `pages/SharedDocument.tsx`, `backend/app/documents.py`) | `documents.test.ts` (18: sections, only client words agreed, every cited quote real, accepted answer with its date, relabels and brief edits marked as the freelancer's, FR-001 numbering, sources trace, open issues, same records in both, no private notes, Markdown, pipes in tables, overview) + `test_documents.py` (7: numbered versions never edited, server sets the version, link shows one document without login, SRS link only SRS, cancel/replace/expire/unknown, owner only 404/401, shape and size checked, contacts masked, unknown fields dropped, delete cascades) + 51 browser checks |
| FR-41, NFR-12 | Proposal + Scope Lock (`lib/proposal.ts`, `lib/proposalApi.ts`, `ProposalTab.tsx`, `pages/ProposalAccept.tsx`, `backend/app/proposals.py`) | `proposal.test.ts` (23: shop rules and payment options not priced twice, real features around them still priced; rate card, rupee format, priced per unit, every line quotes the client, open points never priced, relabel = assumption, no rates → nothing priced, edits/removal/add, locked scope, document, units, included/change/conflict, budget and deadline conflicts, duplicates priced once, change request totals, removal) + `test_proposals.py` (9: rate card, send + public page shows only the proposal, accept locks (name needed, twice 409, cancel and new proposal refused, readable after expiry), a new version replaces the waiting one, cancel/expiry/unknown, change-request rules, owner only 404/401, shape and masking, delete cascades) + 59 browser checks |
| FR-42 | Plan tab (`lib/plan.ts`, `PlanTab.tsx`, SRS section in `lib/documents.ts`) | `plan.test.ts` (20: fixed / agile / design rules both ways incl. the size rule, reasons quote the numbers, phase order and milestones, open points only in Clarify, ruled-out points never built, durations, sprint packing, deadline reading (clear vs vague), fits / tight / sprints marked late, every edit, method choice marked, Readiness and items unchanged, older saves, Markdown, SRS section only when added) + 35 browser checks |
| FR-18 | WhatsApp chat import (`lib/whatsapp.ts`, `WhatsAppImport.tsx`, “WhatsApp chat” part) | `test_whatsapp.py` (3: label and masking, a review with a chat part keeps real quotes, other labels refused) + `whatsapp.test.ts` (8: Android and iPhone formats, notices and placeholders, multi-line, month-first, words unchanged, newest days that fit, packed and stored zips, broken zips) + `intake.test.ts` (2) + 28 browser checks (`e2e-whatsapp`) |
| FR-18 | Hinglish mode (`vague_words.py`, `followups.py`, `chat.py` translate routes, `ClientLanguageCopy.tsx`, `ClientForm.tsx`, `clientUrl`) | `test_hinglish.py` (7: vague words longest first, clear Hinglish not vague, feature words, “nahi chahiye” after, form translation checked + masked + shared cache, translation down 503, copy without login cached and checked) + `chat.test.ts` (4: copied Markdown, language in the state, link `lang=`, fixed words in every language) + 26 browser checks (`e2e-hinglish`) |
| FR-19 | Accuracy Scorecard (`tests/eval.py` `summary`, gold g13–g40, `lib/accuracy.ts`, `pages/Accuracy.tsx`) | `test_eval.py` (45: 40 cases in 5 groups, every key quote in its request, summary shape) + `accuracy.test.ts` (6: reads a run, refuses broken files, the shipped file is a placeholder or a valid run, targets, rounding down) + 13 browser checks (`e2e-accuracy`) | Runs: 2026-12-13 04:38 (first), 05:09 (after two code fixes; 6 of 7 targets met)
| FR-24 | Real emails (`mailer.py`, `emails.py`, hooks in `auth.py`, `teams.py`, `client_links.py`, `chat.py`; `EmailPages.tsx`) | `test_emails.py` (11: verify once, resend limit and older link cancelled, 24 h expiry, forgot same answer for any address, reset once + other sessions end + old password refused, 1 h expiry, invite emailed, client alert once an hour with no request text, everything without email, Resend request shape + escaping + never raises, old database columns) + `test_google_auth.py` (2) + 26 browser checks (`e2e-emails`) |
| FR-44 | Date reader (`lib/dates.ts`, `DateLine` in `ReviewTab.tsx`, `readDeadline` in `lib/plan.ts`) | `dates.test.ts` (7: clear dates with and without a year, dd/mm/yyyy, periods; vague, impossible and ambiguous dates never read; only a client-confirmed deadline; a past date warned without a label change; content after or too close, English and Hinglish; only the client handing something over counts; an accepted answer's date, Readiness and items unchanged) + `plan.test.ts` (20) + 11 browser checks (`e2e-dates`) |
| FR-43, NFR-11 | Payments in test mode (`payments.py`, `lib/billing.ts`, `pages/Pricing.tsx`, business bar in `DocumentView.tsx`) | `test_payments.py` (10: plans for guests and Free users, order made by the server with its price and key, good signature turns Pro on once and a second purchase extends it, forged / other secret / other payment id / unknown order change nothing, another user's order refused, Razorpay down and attempt limit, live or missing keys switch payments off while reviews still work, branding Pro only with SVG / fake type / too big / bad data refused, branding on shared documents and proposals only while Pro, old database columns) + `billing.test.ts` (3) + 36 browser checks (`e2e-payments`) |

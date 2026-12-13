# 03 — Design (architecture, data contract, pipeline)

**Tagline:** From Vision to Clarity. From Clarity to Creation.
**Event:** CodeAstra India 2026, Round 2 (The Build). Closes **Tue 8 Dec 2026, 10:00 IST**. Solo builder: M. Dheeraj.

## What we are building
A web app. A freelancer pastes a vague client request, and the app returns a draft project brief with:
1. The original request, split into numbered sentences (S1, S2, ...) and always visible.
2. Requirements labelled **Confirmed**, **Unclear** or **Missing**. Confirmed and Unclear items quote the client's exact words, with their sentence number.
3. A deliverables checklist.
4. Ranked clarifying questions for the client.
5. Everything **editable**, with **Copy brief** and **Copy questions** buttons that copy clean Markdown.

This central flow is what judges score. **A judge must be able to open the link and use it with NO login and NO walkthrough.**
So: the review works in **guest mode**. Sign-in is optional and only adds "save my projects".

## Rules
- The AI suggests, and code verifies. Every quote must be checked in code against the original text. Drop or downgrade any item whose quote is not found.
- Never invent facts. If something isn't stated, it is Missing, never Confirmed.
- Never commit secrets. Keys go in `.env`, with `.env.example` committed. Add `.env` to `.gitignore` before the first commit.
- Mask phone numbers and emails before any text goes to an LLM.
- Keep it simple: one FastAPI app, one React app. No microservices.
- Commit after every working step, with small clear messages.
- If an LLM call fails or returns invalid JSON: retry once with the validation error, then fall back to the other provider, then show a friendly error. The UI never crashes.

## Stack
- **Frontend:** React + Vite + TypeScript + Tailwind CSS. Deployed on Vercel.
- **Backend:** Python 3.11+, FastAPI, Pydantic v2. Deployed on Render.
- **AI:** the **Adaption API** (hackathon credits), one small interface (`llm/provider.py`). Model A = `gemma-4-31b-it` (Google) extracts and writes questions; Model B = `deepseek-v4-flash` (DeepSeek) verifies and is the extraction backup; Model C = `glm-5.3-flash` (Zhipu) is the backup verifier. The verifier is never Model A. Model names come from env vars (`MODEL_A`, `MODEL_B`, `MODEL_C`). HTTP 429/5xx is retried twice with a short wait. The Responses API has no JSON mode: ask for JSON in the prompt, validate with Pydantic, retry once with the error. Always `temperature=0`, `agentic_memory=False`, and never `store=True` (client text is not kept). See `docs/spikes/`.
- **Rules tools:** a vague-word list (modern, quickly, simple, professional, ASAP, cheap, common Hinglish, etc.) and an "orders to the AI" check (`injection.py`). `dateparser` was planned but not built (see 07).
- **Database (Day 2):** Neon PostgreSQL + SQLAlchemy 2 + Alembic.
- **Auth (Day 2):** Google sign-in (OAuth 2.0) + email/password (bcrypt), with secure httpOnly session cookies. Each user sees only their own projects.

## Folder layout
```
alignora/
  backend/
    app/
      main.py            # FastAPI app, CORS, routes
      schemas.py         # Pydantic models (the contract)
      preprocess.py      # split sentences, mask contacts
      pipeline.py        # runs the agents in order
      agents/
        extractor.py     # Model A
        verifier.py      # Model B
        gaps.py          # checklist of key decisions -> Missing
        questions.py     # rank questions
        brief.py         # build brief + deliverables
      referee.py         # code checks: quote exists, sentence ids valid
      llm/provider.py    # provider A/B, retry, fallback
      vague_words.py
      db.py, models.py, auth.py   # Day 2
    tests/               # pytest, includes 5 sample requests
    requirements.txt
    .env.example
  frontend/
    src/
      pages/Home.tsx      # paste box + 3 sample requests
      pages/Review.tsx    # split screen: original | tabs
      components/...      # ItemCard, Brief, Checklist, Questions, Readiness
      lib/api.ts
  README.md
```

## Data contract (schemas.py ⇄ frontend/src/types.ts)
The backend returns this shape; the frontend mirrors it in `types.ts`. Change both together.
```
Sentence     { id: "S1", text }                      # text already masked
Item         { id, label: "confirmed"|"unclear"|"missing", category, title,
               quote: str|null, sentence_ids: [str], note: str|null,
               verification: "agreed"|"disagreed"|"not_checked",
               options: [str], selected_options: [str],
               source: "client"|"freelancer",         # freelancer = user's own edit (FR-20)
               decision: str|null,                    # FR-28: id of a follow-up decision (inferred by code)
               because: { quote, sentence_ids, question_id, feature }|null, # FR-28; question_id (M2): from a client answer; feature (FR-33): what was asked for
               part_of: str|null }                    # FR-30: the whole phrase this point was split from
Question     { id, rank, text, why_it_matters, options: [str], blocks: [category], item_id: str|null,
               priority: "essential"|"important"|"refinement",    # FR-29
               conflict_id: str|null,                             # FR-31: this question settles a conflict
               kind: functional|technical|content|planning|null,  # FR-33
               basis: client_words|conflict|feature|project|freelancer|null,
               evidence: [{ quote, sentence_id }], trace: str }   # FR-33: the client's words + "why I'm asking"
Conflict     { id, type: functional|scope|platform|budget|timeline|quality|stakeholder|scope_change,
               status: open|resolved|dismissed, certainty: verified|potential, found_by: code|ai,
               item_ids, evidence: [{ quote, sentence_id }] (both statements), explanation, question, options,
               resolution, resolved_by: client|freelancer|null, resolved_at,
               history: [{ at, action: found|resolved|dismissed|reopened, by: code|ai|freelancer|client, note }] }
ChecklistItem{ id, text, done: bool, source }
Review       { project_type: "website"|"app"|"design"|"other", project_name, summary,
               sentences, items, questions, deliverables: [ChecklistItem], conflicts: [Conflict],
               mode: "full"|"partial", warnings: [str] }
```
Every new field has a default, so a project saved by an older version still opens (tested).
- **Categories (14):** deliverable, platform, pages (pages or screens), features, content, responsibilities (who provides what),
  style, deadline, budget, payment (payment terms), users (users or scale), hosting, constraints, done (definition of done).
- **Key decisions for Readiness (10):** deliverable, platform, pages, features, responsibilities, style, deadline, budget, users, done.
  **Blocking:** deadline, pages, features, platform, budget. Only `confirmed` items with `source: client` count as settled.
- **The brief is a view of the items** (deck slide 30: "the brief, SRS and task list are views of the same records").
  Each brief section is built by code from the items of its categories: confirmed → the value with its quote;
  unclear → "To be confirmed (client said "…")"; nothing → "To be confirmed". A user's edit overrides the section and is
  marked "Freelancer assumption". So a Meaning Picker choice or a relabel updates the brief immediately.

| Brief section | Categories |
|---|---|
| Scope | deliverable, pages |
| Features | features |
| Content and responsibilities | content, responsibilities |
| Platform and hosting | platform, hosting |
| Users | users |
| Style | style |
| Timeline | deadline |
| Budget and payment | budget, payment |
| Constraints | constraints |
| Definition of done | done |

## API
- `POST /api/review` `{ text }` → `Review` (guest, no login needed)
- `GET /api/health`
- Day 2: `POST /api/auth/*`, `GET/POST /api/projects`, `GET/PUT /api/projects/{id}`
- Client links (FR-17, owner only): `POST/GET /api/projects/{id}/links`, `DELETE …/links/{link}`
- M2 (owner only; another user gets 404, no login 401):
  - `POST …/links/{link}/responses/{response}` `{ action: accept|reject|reopen, reason }`: changes one answer only.
    Allowed: accept from received / rejected / clarification requested (an older accepted answer to the same question
    becomes superseded); reject from received / accepted / clarification requested; reopen from accepted / rejected.
    Anything else is 409.
  - `POST …/links/{link}/questions` `{ parent_id, kind: clarification|ask_again, text, options }`: adds a question
    `<root>~<n>` linked to its parent, closes the parent for the client, bumps the link version, keeps the old set in
    `history`. Cancelled or expired link: 410. At most 24 questions per link.
  - `POST /api/projects/{id}/followups` `{ question_id, text, existing }`: the follow-up decisions an answer brings
    (code rules, answer masked first), minus those the review already has.
- Public (no login): `GET /api/c/{token}` → only open questions, the project name, the freelancer's first name, the
  client's own earlier answer above a follow-up, the version. `POST /api/c/{token}/answers` `{ version, answers }`:
  a different version → 409 “reload”; closed or already-accepted questions are ignored.

## Pipeline
1. **preprocess:** mask contacts, split into numbered sentences. `injection.py` flags sentences that give orders to the AI.
2. **extractor (Model A):** returns items as JSON, with quotes.
3. **referee (code):** each quote must appear in its sentence (case- and space-insensitive). If not, drop the quote and turn the item into Unclear or drop it, and add a warning.
3b. **atomic split (code, `atomic.py`, FR-30):** a Features point whose quote is a list of actions becomes one point per
   action, each with its exact words (found by the referee's matcher), sentence id, label and `part_of`.
4. **verifier (Model B):** "Is this item stated in the text, yes or no?" Disagreement turns Confirmed into Unclear.
5. **rules:** a vague word inside a Confirmed quote makes it Unclear, with tick-box options. If any sentence gives orders to the AI, points quoting it are dropped and every other Confirmed point becomes Unclear (before the gaps step, so nothing is invented).
6. **gaps:** any category with no item becomes Missing.
5b. **conflicts (code, `conflicts.py`, FR-31):** code rules find pairs that can't both be true (two budgets, two
   deadlines, “only Android” vs “iPhone”, a feature asked for and ruled out); the AI may suggest more, kept only when
   both quotes are found (“possible”). Exceptions (“except”, “for now”, “optional”) are not conflicts; a later
   “actually / instead” is a change of plan. Confirmed points in an open conflict become Unclear with a note.
6b. **follow-ups (code, `followups.py`, FR-28):** a requested feature (payments, login, delivery, tracking, store, notifications,
   booking, mobile app, logo, videos, dashboard) adds its own open decisions as Missing items with `decision` and `because`
   (the client's words). Skipped when the message already answers it ("UPI"), rules the feature out ("no online payment"),
   only hopes for it ("maybe later"), or when the sentence gives orders to the AI. Never Confirmed; never counted in Readiness.
7. **questions:** one question per open decision, none dropped, each with a priority (essential / important / refinement);
   deadline, scope, platform and budget come first. The first 8 are the shortlist (copied and sent in the client link);
   the rest show as "Other decisions to clarify" (FR-29).
   FR-33: each question gets a kind, a basis, the client's words as evidence and a "why I'm asking" line, all by code.
   Order inside a priority: conflicts, then deadline / deliverable / pages / platform / budget, then functional and
   technical decisions, then content, then planning; the client's own words before a generic gap. A generic
   "who are the users" question is a refinement unless the request has a store, accounts or an app. Vague words on one
   topic are merged into one question (and the same words filed under two topics are asked once). Follow-up decisions
   know their scope: `ruled_out` (cash on delivery only, pickup only) skips them, `covers` lets a broader one replace a
   narrower one (shipping covers the courier, returns covers refunds). Only questions about the client's own words go
   to the AI for rewording; code rejects AI wording that brings up tools the client never named (`_unraised`), repeats
   another question (`_repeats`) or drops one of the words a merged question asks about. Design jobs get design wording
   ("Where will the design be used?", "How many designs or versions?") instead of pages and platforms.
8. **brief:** fill the sections from Confirmed items; anything else reads "To be confirmed". Build the deliverables list.
9. **readiness:** settled key decisions out of the total.

## Accounts, teams and client form (FR-16, FR-17, FR-22, FR-23; built after the gold set)
- **Pages (React Router):** `/` landing · `/new` paste a request · `/dashboard` My work · `/p/:id` a project · `/c/:token` client form (no login) · `/d/:token` shared document (no login, FR-40) · `/q/:token` proposal to accept (no login, FR-41) · `/login`. `/guide` Hackathon Demo Guide (FR-34, no login): content in `lib/guide.ts`, progress in `localStorage`; its samples open `/new?sample=<id>`.
- **Tables (SQLAlchemy; SQLite locally, Neon Postgres online):** `users` (email, name, password hash) · `sessions` · `teams` · `team_members` (role) ·
  `invites` (team, email, token) · `projects` (owner *or* team, status, the Review JSON + the user's edits JSON, updated_by) ·
  `client_links` (project, token, expires, revoked, questions, **version**, **history** of question sets) ·
  `client_responses` (M2: link, question id, question version, choices, other, not sure, submitted at, status, private
  reason, events). Answers are never overwritten: a newer one marks the older one superseded. Older databases get the
  new columns at start-up (`_add_missing_columns`, safe to run twice); answers of a link made before M2 are copied into
  rows once.
- **Google sign-in (FR-35, `google_auth.py`):** `GET /api/auth/google/start?next=` → Google (code flow, `state`, PKCE S256,
  `nonce`, scopes `openid email profile`; the three secrets live in a 10-minute httpOnly cookie on `/api/auth/google`) →
  `GET /api/auth/google/callback` swaps the code for an ID token server to server, checks issuer, audience, expiry,
  nonce and `email_verified`, finds the user by Google's `sub` (new column `users.google_sub`) or by email, and starts
  our normal session. It always sends the browser back to `/login?google=ok|cancelled|failed|unavailable[&new=1][&next=]`,
  and the login page finishes the job (saving a guest's review, welcome questions). A password account with the same
  email is joined and its password switched off (`password_hash = ""`). `GET /api/auth/providers` → `{google}`.
- **Dual Documents (FR-40, `lib/documents.ts` + `documents.py`):** the browser builds both documents by code from the
  ReviewState as plain data `{kind, title, projectName, meta, blocks: heading | paragraph | list (lines with status
  agreed / assumption / open and a source) | table | note}`; one renderer (`DocumentView.tsx`) for the tab, the share
  page and printing. Tables `document_versions` (project, number, client JSON, srs JSON) and `document_links`
  (version, kind, token, expires 30 days, revoked). Owner only: `POST/GET /api/projects/{id}/documents`,
  `GET …/documents/{v}`, `POST …/documents/{v}/links {kind}`, `DELETE …/links/{l}`. Public: `GET /api/d/{token}` →
  `{document, version, saved_at, expires_at}` (404 unknown, 410 cancelled or expired). Page `/d/:token`.
- **Instant Proposal + Scope Lock (FR-41, `lib/proposal.ts` + `proposals.py`):** the rate card `{base, page, feature,
  integration: {price, days}, dayRate}` lives in `users.rate_card` (JSON) or, for guests, in localStorage. The browser
  builds the proposal by code (`buildProposal`): base line, one line per agreed page/feature with its quote, open points
  “priced once decided”, shop rules and payment options set up with priced work listed at no extra cost (`isStoreRule`, `included`), the freelancer's edits in `ReviewState.proposal` (`lines`, `removed`, `extra`). A snapshot
  `{kind: proposal|change, lines, open, excluded, included, scope, total, days, basedOn}` is sent and shown with the
  document renderer (`proposalToDoc`). Table `proposals` (project, number, kind, snapshot, token, expires 30 days, revoked,
  accepted_at, accepted_name). Owner only: `GET/PUT /api/rate-card`, `GET/POST /api/projects/{id}/proposals`,
  `DELETE …/proposals/{v}` (not an accepted one). Public: `GET /api/q/{token}`, `POST /api/q/{token}/accept {name}`
  (locks; 409 twice). Scope check: the new message goes through `/api/review/stream`, then `compareToLocked` marks each
  point included / change / conflict against the latest accepted scope, and `buildChangeRequest` prices the changes.
  Page `/q/:token`.
- **Plan tab (FR-42, `lib/plan.ts`, `PlanTab.tsx`):** code rules pick the method from the review's numbers (open
  decisions, must-know decisions, conflicts, pages + features, project type) and build phases with milestones:
  Clarify (open decisions and conflicts) → Design → Build (or 1-week sprints) → Test → Launch, or Brief → First draft →
  Feedback → Final → Hand-over for design jobs. Days per point: page 1, feature 2, integration 3. A client-confirmed
  deadline that code can read sets the available working days (fixed phases are shortened to fit; sprints keep their
  week and later ones are marked late); anything else is an estimate. The freelancer's changes are `ReviewState.plan`
  (method, phase and task edits, removed, order, added, `inSrs`); the plan never touches the items or Readiness.
  `inSrs` adds “8. Delivery plan (ALIGNORA suggestion)” to the SRS. No server change.
- **Smart Intake (FR-37, `lib/intake.ts`, `lib/ocr.ts`, `ImageIntake.tsx`, `intake.py`):** up to 5 images on `/new`,
  held in the page's memory only. Each is read in the browser by Tesseract.js (files in `public/ocr/`, copied at build by
  `scripts/copy-ocr.mjs`; small images are drawn bigger first), and the user checks its text. Since 12 Dec (owner)
  every added image goes to the AI first (`useImageIntake.understand`); Tesseract.js reads it only when the AI call
  fails (busy, down, the per-visitor limit, or the preview without a server), with a note saying why. `ReviewRequest.parts`
  `[{label: "Image N" | null, text}]` (max 6) rebuilds `text`; `preprocess_parts` masks and splits each part on its own
  and sets `Sentence.origin`; the client's message shows headings like “Image 2 · S4–S6”. “Understand with AI”:
  `POST /api/intake/read {image: base64}` (no login, 10 a minute, type from the first bytes, ≤ 5 MB) → a model that
  can see images (`MODEL_A`, then `MODEL_C`) → `{text, model, kind, design}`; nothing stored or logged. The browser
  first shrinks the image (JPEG, longest side ≤ 1600 px): Adaption refuses big images with a “rate limit” answer.
  Design examples (12 Dec, `references.py`): the AI answers JSON `{kind: message|design, text, design: {what,
  sections, style, elements}}` (plain text still works as a message). A design card is not a request part; it is sent
  as `ReviewRequest.references [{label, what, sections, style, elements, words}]` (max 5, masked, in the cache key),
  given to the extractor in a `<design_reference>` block after the client's text (“not the client's words, never
  quote”), returned as `Review.references`. Code then makes a Confirmed point quoting a pointer (“like this”, “similar
  to this”, “isi tarah”) Unclear and adds one question per example (basis `reference`, after the essential ones:
  the look, the layout, up to 4 of its features, or everything). `looksLikeDesign` (mostly Capitalised labels and
  prices, no “I / need / pls”) shows a hint to use “Understand with AI” on the device's read.
  Reading quality (12 Dec, `lib/ocrLayout.ts`): a photo (few pixels share one grey, `flatShare` < 0.25) is flattened
  (each pixel divided by its local background, dark parts turned around) and contrast-stretched; screenshots are only
  drawn bigger. `tidyLines` uses each line's and word's box: a wrapped bubble goes back on one line (small gap, same
  left edge), a message time printed smaller than the words (with am/pm and ticks) is dropped and ends the bubble,
  the status bar and lone app labels ("online", "Today", "Message") are left out, tall emoji marks after a finished
  sentence are dropped, a lone "|" is read as "I". `moneyDoubt` warns when an amount may have lost its "₹".
  Benchmark: `frontend/scripts/ocr-bench/`.
- **Clarify Chat (FR-39, `chat.py`, `lib/chat.ts`, `ClientChat.tsx`):** the client link opens as a chat when the
  client picks “Answer in a chat instead” or the link ends in `?chat=1`. No login, on the same token. Public:
  `POST /api/c/{token}/chat/start {language: en|hi|te|hinglish}` → the open questions in the link's order, each with
  `text` (translated), `original` and `options [{value, label}]`; non-English questions are translated once by the AI
  (`MODEL_A`, then `MODEL_C`; masked; cached per link version and language) and checked by code (same ids, as many
  options, quoted words kept; a failing question stays in English); AI down → 503 and the page shows the form.
  `POST …/chat/reply {version, question_id, reply, choices, not_sure, follow_up, language}` saves the reply through
  the form's own rules (`store_answer`: new row, older waiting answer superseded, accepted never changed, stale
  version 409) with `channel: "chat"`, `language` and `turns [{asked, reply, choices, follow_up?}]`, and returns a
  follow-up when code finds a vague word (vague_words + Hindi/Telugu-script words) or no decision (“ok”, “aap dekh
  lo”, “మీ ఇష్టం”); a follow-up's reply is added to the same row (`other` = first words — follow-up words), never a
  second follow-up. `POST …/chat/finish` asks the AI for one English line per chat answer (masked) and saves it as
  `suggestion` only if every number in it is one the client wrote. Fixed chat words are in code in four languages.
- **WhatsApp chat import (FR-18, `lib/whatsapp.ts`, `WhatsAppImport.tsx`):** the export (`.txt`, or the iPhone `.zip`,
  opened with a small zip reader and the browser's `DecompressionStream`, no library) is read on the page only.
  `parseChat` reads both line formats (`12/12/26, 10:30 am - Name: …` and `[12/12/26, 10:30:15 AM] Name: …`), joins
  lines without a date to their message, works out day-first or month-first from the file, and drops WhatsApp's
  notices (no “name: ”) and placeholders (media omitted, deleted, missed calls, “<This message was edited>”). The
  user picks the client (the sender who wrote most is picked first); `senderText` gives only their messages, one per
  line, so the review splits one message per sentence; `fitFrom` keeps the newest days that fit the limit and an
  earlier first day can be picked. The text is a request part labelled “WhatsApp chat” (`RequestPart.label` allows it;
  at most 7 parts: typed + chat + 5 images), so sentences show “WhatsApp chat · S2–S7”. Sender names never leave the page.
- **Hinglish mode (FR-18, `vague_words.py`, `followups.py`, `chat.py` `form_router` + `copy_router`,
  `ClientLanguageCopy.tsx`):** more Hinglish vague words (each pattern lists the longest phrase first, so “jaldi se
  jaldi” is one hit) and Hinglish feature words for follow-ups; `NEGATION_AFTER` reads a “nahi chahiye / mat rakho”
  right after a feature as ruling it out. `ReviewState.clientLanguage` (absent = English) is set on the Questions tab.
  `POST /api/translate/questions {language, questions}` (no login, 6 AI calls a minute per visitor, cached by the
  questions' hash) and `POST /api/c/{token}/translate {language}` (the link's open questions, cached per link version
  and shared with the chat) use the chat's `_translate` and `check_translation`; each question comes back with
  `original` and `translated`. `questionsToMarkdownIn` copies them with fixed lines from the chat's word list. The
  link gets `lang=` (`clientUrl`); the form translates question, options and fixed words, shows the English under
  each, and still sends the freelancer's own option words; `?chat=1&lang=…` starts the chat in that language.
- **Real emails (FR-24, `mailer.py`, `emails.py`, `pages/EmailPages.tsx`):** `make_mailer` gives a `ResendMailer`
  (POST `RESEND_URL` with `Authorization: Bearer RESEND_API_KEY`, `from: EMAIL_FROM`; 10 s timeout; failures logged
  without address or body, never raised) when both settings are set, otherwise `NoMailer` (`available = False`).
  `app.state.mailer`, `deps.get_mailer`; tests put a fake one there. `compose` builds a short text + HTML email with
  one button; every value is escaped. Emails go out as FastAPI background tasks, after the answer. Table
  `email_tokens` (SHA-256 of the token, user, kind verify|reset, expires, used); `users.email_verified_at`,
  `client_links.notified_at`. Sign-up sends a verify link (24 h); `POST /api/auth/verify {token}` (no login) and
  `/verify/send` (login, one a minute; 503 without email). `POST /api/auth/forgot {email}` answers the same for any
  address (503 without email); `POST /api/auth/reset {token, password}`: single use, 1 h, ends every session of the
  account, signs this browser in, marks the address verified. A new token of a kind cancels the older ones. Team
  invites are emailed when email is on (`InviteOut.emailed`). After client answers (form or chat), `answered_alert`
  emails the project's owner “Your client answered N questions on <project>” at most once an hour per link
  (N = questions whose latest answer waits). Emails hold names and links only, never request text or answers.
  Google sign-in marks the address verified; a Google sign-in on an account whose address our email already
  confirmed keeps its password and sessions. `GET /api/auth/providers` → `{google, email}`.
  Pages: `/forgot`, `/reset?token=`, `/verify?token=`; “Forgot password?” on `/login`; a “Confirm your email” note on
  My work with “Send the link again”.
- **Teams (FR-22, `teams.py`, `pages/Teams.tsx`, `pages/JoinTeam.tsx`):** tables `teams` (name, owner) ·
  `team_members` (team, user, role owner|member) · `team_invites` (team, email, 24-byte token, 7 days, used,
  revoked); `projects` gains `team_id` (NULL = personal), `updated_by` and `version` (added to old databases at
  start-up). Every project endpoint (client links, documents, proposals, chat answers) goes through `_own`, which now
  lets in the owner or a member of the project's team; anyone else gets 404. `GET/POST /api/teams`,
  `PATCH/DELETE /api/teams/{id}` (owner; deleting keeps the projects, personal again), `POST/DELETE …/invites`
  (owner; one live link per address), `DELETE …/members/{user}` (owner removes, a member leaves, the owner can't),
  `PUT /api/projects/{id}/team {team_id|null}` (the project's owner). Public `GET /api/invites/{token}` → team, who
  invited, `s•••@example.com`, status; `POST …/accept` needs login and the invited email (403 otherwise, 410 used,
  cancelled or expired). Stale saves: the page sends the `version` it opened with; a different one on the server →
  409 “Sana changed this project after you opened it” (“You … in another tab”), and the page stops autosaving and
  offers Reload. Saves go one after another (a promise queue), so a page never clashes with itself. A status change
  carries no state and never clashes. Delete: the project's owner or the team's owner; members edit only.
- **Date reader (FR-44, `lib/dates.ts`, `DateLine` in `ReviewTab.tsx`):** `readDate` reads “20 January”, “January 20th,
  2027”, “20/01/2027” (day first, four-digit year only), “in 6 weeks”, “within a month”; without a year a day already
  gone means next year; impossible dates (31 February) and vague ones (“before Diwali”, “ASAP”, “next week”) give
  null. `checkDeadline(review)` takes the same point as the Plan tab (Confirmed, the client's, not a follow-up; an
  accepted answer's words first) and returns its date and warnings: the date has passed; or a sentence where the
  client hands something over (“I will send / share / provide…”, “bhej dunga”) has a readable date on or after the
  deadline, or fewer than 10 working days before it (`CLOSE_DAYS`). The Review tab shows “Wed, 20 Jan 2027 · read by
  code” and the warnings on that point; nothing changes a label, an item or Readiness. The Plan tab's `readDeadline`
  now uses `readDate`, so it reads years too. No server change.
- **Plans and payments (FR-43, `payments.py`, `lib/billing.ts`, `pages/Pricing.tsx`):** `make_gateway` gives a
  `RazorpayGateway` only when `RAZORPAY_KEY_ID` starts with `rzp_test_` and `RAZORPAY_KEY_SECRET` is set; a live key
  or none gives `NoGateway` (`available = False` with a reason), so nothing can be charged. `app.state.payments`;
  tests put one with a fake transport. `GET /api/billing` (no login) → `{available, reason, test_mode, price 49900
  paise, days 30, key_id (public), plan free|pro|null, pro_until, branding}`. `POST /api/billing/order` (login; 5 per
  10 minutes) asks Razorpay's Orders API for an order (Basic auth with the key pair, price set by the server) and keeps
  a `payments` row (order, amount, status created|paid). The page loads `checkout.js` only on “Buy”, and Razorpay's
  window returns order id, payment id and signature. `POST /api/billing/verify` recomputes HMAC-SHA256 of
  “order|payment” with the secret (`compare_digest`); only for the user's own unpaid order does it set
  `users.pro_until` = max(now, pro_until) + 30 days. Paid twice → unchanged; wrong signature → 400; someone else's
  order → 404. `POST /api/billing/branding {name, logo}` (Pro only, 403 otherwise): logo a data URL, PNG/JPEG/WebP
  checked by its first bytes, ≤ 150 KB (the page shrinks it to 320 px first); stored in `users.branding`.
  `branding_of(owner)` adds it to `GET /api/d/{token}` and `/api/q/{token}` while Pro is on. In the app,
  `BrandingContext` feeds `DocumentView`'s business bar (the tabs, share pages and print use the same component);
  `safeLogo` lets only such data images into an `<img>`. Card and UPI details go to Razorpay only.
- **Accuracy Scorecard (FR-19, `tests/eval.py` `summary`, `lib/accuracy.ts`, `pages/Accuracy.tsx`):** 40 gold
  requests (g01–g12 + 28 made up, `made_up: true`), each with a `group` (Websites & shops, Apps & software, Design &
  video, Hinglish & mixed languages, Tricky messages). A full run writes `<date>.md`, `<date>.json` and
  `frontend/src/data/accuracy.json` (overall metrics, per group, per case; case ids only, never request text). The
  public page `/accuracy` (no login) imports that file at build time; `parseScorecard` checks its shape and the page
  shows “No full run published yet” for the placeholder or a broken file. Percents round down, so 99.5% never shows
  as 100%. Targets met or missed are shown in words and icons.
- **Spelling help (FR-38, `spelling.py`, `SpellingHelp.tsx`):** `find_aids(sentences, off)` on the masked sentences →
  `ReadingAid {word, suggestion, kind: spelling|short|hinglish, sentence_ids}`. Short forms, Hinglish words and known
  misspellings come from fixed lists; other typos only when `pyspellchecker` finds a word one typing slip away
  (swap, missing letter, doubled letter). The review adds `aid_block(aids)` after `</client_request>` and returns
  `Review.reading_aids`; `ReviewRequest.aids_off` drops hints the user switched off (part of the cache key).
  `POST /api/spelling {text, parts}` → `{aids}` for the chips on `/new`.
- **Email checks (FR-36, `email_check.py`):** format, typo of a big provider (known list + edit distance, never on real
  lookalike domains), throwaway domains, and a DNS lookup (MX, else A/AAAA; null MX = no mail). A resolver that fails or
  denies even gmail.com is “unknown” and never blocks. `POST /api/auth/check-email` gives the instant hint (no DNS);
  sign-up runs everything and accepts `keep_email` after “No, mine is right”.
- **Auth:** bcrypt password hash; a random session id in an httpOnly, Secure, SameSite=Lax cookie. The frontend calls `/api/...` on its own
  domain and Vercel forwards it to Render, so the cookie is first-party and works in incognito.
- **Guest mode stays:** `/api/review` needs no login. "Save to my work" asks for sign-in and then saves the review the user already has.
- **Client answers:** each answer is stored separately; when the freelancer accepts it, the item becomes Confirmed with the evidence
  "Client answer, <date>" (not a quote from the request, so it is shown as a separate source).
- **No emails in Round 2** (FR-24 is Round 3): team invites are links; joining needs the link and an account with the invited email.

# 11 — Round 3 submission (ready to paste)

CodeAstra India 2026 · Round 3 (final build, 11 Dec 23:59 → 14 Dec 23:59 IST) · Team ALIGNORA (solo: M. Dheeraj)
Each section below is one submission field. Numbers come from the step 9 test run (12 Dec) and the fix after it
(13 Dec); nothing here is typed from memory. Owner: confirm the live database is the Neon one before submitting. Re-check the links in an incognito window just before submitting.

---

## 1. Final working link
**https://www.alignora.cv** (typing `alignora.cv` also works; the earlier address
https://alignora-frontend.vercel.app runs the same app)
- No sign-up needed: open it, pick a sample (or paste your own client message) and press **Review request**.
- **Hackathon Demo Guide:** https://www.alignora.cv/guide (5-minute quick demo + step-by-step tour).
- Accuracy scorecard: https://www.alignora.cv/accuracy · Plans (test mode): https://www.alignora.cv/pricing

## 2. Source-code repository
**https://github.com/dheerajcse9-tech/ALIGNORA** (public; branch `claude/awesome-albattani-1ecwe3` is the deployed one)

## Updated project PDF
`docs/submission/ALIGNORA-Round3-Final-Build.pdf` (27 pages), in six chapters: the problem and the three-round
journey; every Round 1 promise and where it stands (all 20 features live, 3 in a changed form); what Round 2 built;
what Round 2 left and what happened to each item (all 12 closed); Round 2's promise for Round 3, point by point
(14 of 14); an end-to-end flow diagram; the three improvements with real screenshots; extras beyond the promise;
architecture, security, testing and an accuracy chart; changes from the plan, honest limits, the roadmap and
contributions.

---

## 3. Completed improvements

### The three improvements promised in the Round 2 submission
**1. Smart Intake + Clarify Chat** (FR-37, FR-39)
- **Screenshots and photos as input:** add up to 5 images (pick, drop or paste) on `/new`. A vision AI reads each one
  as soon as it is added (it keeps “₹” and emoji). The text is shown image by image so the user can check and fix
  it **before** any review. Each sentence remembers its image (“Image 2 · S4”). The browser's own reader
  (Tesseract.js, served from our site) is the backup when the AI is busy or down.
- **Design examples:** a screenshot of a website or app the client likes (“make it like this”) is understood as a
  design example: what it is, its sections, its look and its features. It is shown as ALIGNORA's description, never
  as the client's words. Nothing is quoted from it or Confirmed by it. “Like this” stays Unclear, and code asks the
  client which parts they want.
- **Picture samples to try it at once:** six made-up screenshots and photos in the Sample Library on `/new`, from low to
  high detail like the text samples (a vague chat, a bakery chat, a detailed email, a photo of Hinglish call notes, a
  website “like this”, two screenshots of one chat). One click adds them; the AI reads them as usual.
- **WhatsApp chat import:** the file WhatsApp makes with *Export chat* (`.txt` or the iPhone `.zip`) is read in the
  browser only. The user picks which sender is the client, and only the client's messages are reviewed. Sender names
  never leave the page.
- **Clarify Chat:** the client link can open as a short chat instead of a form, in English, Hindi, Telugu or
  Hinglish. It asks the most important questions one at a time, and asks one follow-up when a reply is vague
  (“jaldi”, “aap dekh lo”). Every reply is saved word for word. An AI summary is only a suggestion beside the exact
  reply. Nothing becomes Confirmed until the freelancer accepts it. If the AI fails, the normal form takes over.
- **Hinglish mode:** more Hinglish vague words and feature words. The client's questions can be copied and sent in
  Hinglish, Hindi or Telugu (translated by the AI, checked by code, English shown under each).

**2. Dual Documents** (FR-40)
- A **client Project Scope Document** (plain words) and a **developer SRS** (numbered requirements FR-001…, each
  with priority, source quote, acceptance criteria and status, open issues, and a traceability table).
- Both are **built by code** from the same records. Only the client's own words are written as agreed.
  Freelancer assumptions are marked as such, and everything else reads “To be confirmed”.
- Saved versions (v1, v2…) that never change, PDF export, and a no-login share link to one document of one version
  (random token, cancellable, 30 days).

**3. Instant Proposal + Scope Lock** (FR-41)
- The freelancer saves a rate card once. **Code** prices the confirmed scope: one line per agreed page or feature,
  each with the client's quote. Open points are listed as “priced once decided”, never guessed, and the AI never
  sets a price.
- The client opens the proposal on a no-login link, types their name and clicks **I accept this scope**. That
  version is then **locked** (snapshot, time, name).
- A later client message goes through the same review pipeline and is compared with the locked scope. Each point is
  shown as already included, a change, or a conflict. Changes are priced into a **change request**
  (for example “+₹2,500, +1 day” in our browser test); once accepted, it becomes version 2. Every version stays readable.

### Round 2 bugs fixed
- **False conflicts:** shop money and customer rules (“free shipping above ₹1,499”, “return within 7 days”) were read
  as a second budget or deadline. That made the real budget and launch date Unclear. Fixed by code rules, tested
  both ways.
- **A guest-checkout question was asked although the client had answered it.** Fixed.
- **Found in the final test run and fixed on 13 Dec:** the proposal priced those same shop rules, and the payment
  methods, as extra lines. They are now listed as set up with work that is already priced.

### Added in Round 3 (the owner's additions and Round 1 promises brought back)
- **Google sign-in** (OAuth code flow with state, PKCE and nonce; works in incognito) and **better email checks** at
  sign-up (typo hints such as “gmial.com → gmail.com”, throwaway domains refused, a DNS mail check).
- **Spelling help:** code spots misspelt, short and Hinglish words (“webiste → website”, “jaldi → quickly”). It
  gives them to the AI as a reading aid and never changes the client's words.
- **Plan tab:** code suggests a way of working (fixed phases, 1-week sprints or a design loop), with the reason in
  the review's own numbers, and builds an editable delivery plan. It can be added to the SRS.
- **Date reader:** a clear client deadline shows its calendar date. It warns when the date has passed or when the
  client's content arrives too close to it. Vague dates (“before Diwali”) are never turned into a date.
- **Teams:** invite by email link, shared projects with “Edited by”, roles. A teammate's newer save is never
  silently overwritten.
- **Real emails** (Resend): verify the address, reset a password, emailed team invites, and “your client answered”
  alerts, live from `hello@alignora.cv` (domain verified in Resend, 14 Dec). Everything still works without the
  email key.
- **Accuracy Scorecard:** the gold set grew from 12 to 40 requests, plus a public `/accuracy` page that shows only
  numbers from the saved test file (latest run: 6 of 7 targets met, 0 invented facts, labels 98.2%).
- **Free and Pro plans, Razorpay in test mode:** the server makes the order and checks Razorpay's HMAC signature
  before Pro turns on. Pro adds only a business name and logo on documents. Every feature stays free, so judges are
  never blocked.

---

## 4. Technical details
**Stack:** React 19 + Vite + TypeScript (strict) + Tailwind CSS v4 on **Vercel** · FastAPI + Pydantic v2 +
SQLAlchemy 2 on **Render** · **Neon** PostgreSQL (SQLite locally) · AI through the **Adaption API**: Gemma
(extracts, reads images, writes and translates questions), DeepSeek (independent second check), GLM (backup) ·
Tesseract.js in the browser · Google OAuth · Resend · Razorpay (test mode) · GitHub Actions CI.

**Architecture.** One React app and one FastAPI app. The page calls `/api` on its own address and Vercel forwards
it to Render, so the login cookie is first-party and works in incognito.

**Core rule: the AI suggests, code verifies.**
1. Phones and emails are masked, and the text is split into numbered sentences S1…Sn. A code check flags messages
   that give orders to the AI.
2. The extractor AI proposes points with exact quotes.
3. The **Code Referee** drops any quote that is not in the client's text.
4. Code splits feature lists into one point each, applies the vague-word rules, finds missing decisions, lists the
   follow-up decisions a feature needs (payments → methods, provider, refunds) and finds conflicts.
5. A second AI from a different lab checks every Confirmed point. If it disagrees, the point drops to Unclear.
6. Code ranks the questions and writes the brief, the documents, the proposal and the plan.

**How the Round 3 work fits that rule**
- Images and WhatsApp chats become *text parts* before the review, so the same masking and quote checks apply.
  Design examples are a separate block that is never quoted.
- Documents, proposals and plans are pure functions in the browser, from the review's records (unit-tested). The
  server stores numbered, never-edited versions and serves share links that show one document only.
- Translations (chat, form, copy) are checked by code: the same questions and number of options, and the client's
  quoted words kept. A question that fails the check stays in English.
- Payments: the price lives on the server, the order is made server to server, and Pro turns on only after an
  HMAC-SHA256 signature check. Card and UPI details go to Razorpay only, and live keys are refused.
- Security: bcrypt passwords; session tokens and email tokens stored only as SHA-256; httpOnly SameSite cookies;
  random 24-byte link tokens; outsiders get 404; per-visitor rate limits; AI output shown as plain text only.

**Size:** about 33 backend modules, 396 backend tests, 185 frontend unit tests, more than 25 browser test suites; more than 60 commits.

---

## 5. Testing notes
| Layer | What | Result (12–13 Dec) |
|---|---|---|
| Backend unit + API | `pytest` with a fake AI (no key, no network) | **396 passed**; `ruff` clean |
| Frontend unit | Vitest: brief, documents, proposal, plan, dates, chat, WhatsApp parser, image layout… | **185 passed**; `tsc` strict, lint and build OK |
| Browser | More than 25 Playwright suites, desktop **and phone width**, most with the real AI; local stand-ins for Google, Razorpay and Resend | **800+ checks, all pass** |
| Accuracy | Gold set of **40 requests**, real AI, `python -m tests.eval` (13 Dec, 05:09; shown on `/accuracy`) | **6 of 7 targets met:** quotes found 100%, invented Confirmed 0, vague words marked Confirmed 0, labels right 98.2%, missing decisions caught 99.2%, conflicts 5/5 with 0 false, precision 96.9%, recall 96.1%, median 11.4 s. **Missed:** false missing 2 (the AI left a stated platform and a stated responsibility out). The 12 original cases meet every target |
| Image reading | Benchmark of 11 made-up images (`frontend/scripts/ocr-bench/`) | Words read 91.8% → 97.7%; junk 18.2% → 6.4%; whole messages 29% → 76% |
| Error states | Browser, 13 Dec: server unreachable or asleep, a 502, the rate limit, AI down, empty or too-long input | **21 checks pass:** readable messages, the text kept, “Waking up the server…” after 6 s, a “Partial analysis” result when the AI is down |
| Live site | Fresh browser, no login, on the deployed link | 21 checks pass: sample review in 11 s (full, not partial), labels, “Verified by 2 models”, copy, every tab, guide, accuracy, pricing, login, 404, phone width, no page errors |

**What the browser suites cover:** guest review; Evidence Lock; editing and copying; the client form and chat on a
phone (Hindi with the real AI); accept / reject / ask again; documents and versions; proposal accepted, locked and
changed; Plan tab; images, design examples and WhatsApp import; Hinglish; teams with two browsers (a stale save is
refused); emails (verify, reset, invite, alert); payments (cancel, fail, forged signature, success, branding);
Google sign-in. Each suite also checks the phone layout and keyboard use.

**Honest limits**
- The 28 new gold requests are made up by the builder and marked as made up; the owner checked every key before
  the first run.
- The first 40-request run (13 Dec, 04:38) missed two targets. Two code gaps it found were fixed (a change of
  plan now takes the points written with it; “web-based” settles the platform) and all 40 were run again (05:09).
  One target is still missed: in 2 requests the AI left a stated fact out (“YouTube” as the platform, “Developer
  is already hired”). They are left as they are, because a rule for one request's words would only fit the test.
- AI answers vary a little between runs, so one run is a sample. The code checks hold on every run.
- Payments are Razorpay **test mode** only. The browser tests used a local stand-in for Razorpay; the live site has
  test keys.

---

## 6. Changes from the plan (Round 3)
Full table with reasons: `docs/07-changes-from-plan.md`. In short:
- Images are read by the AI as soon as they are added (owner's choice), with a note before an image is picked. The
  plan was the browser reader first. The AI sees the whole image and does not store it.
- WhatsApp chats keep the newest days that fit the 15,000-character limit, instead of “analysed in parts”.
- The date reader is built from code rules, not `dateparser`, so vague dates are never guessed.
- The scorecard has 40 requests, 28 of them made up (marked), not 40 real ones.
- The owner brought back the features moved to later (teams, emails, WhatsApp + Hinglish, scorecard, date reader),
  with a cut line at 14 Dec 12:00 IST. All of them were finished before it.
- Payments in test mode only, and nothing behind a paywall.

---

## 7. Roadmap
Each phase starts from a limit we state openly (section 5 and the PDF's “Honest limits”) and has a target we can
measure. The rule never changes: the AI suggests, code verifies, and nothing is Confirmed without the client's own words.

| When | Phase | What we build | How we will know it worked |
|---|---|---|---|
| **Now** (14 Dec 2026) | Shipped | Verified review with no login; screenshots, photos, WhatsApp and Hinglish; Clarify Chat in 4 languages; client document + SRS; priced proposal + Scope Lock; Plan tab, teams, emails, Pro in test mode | Live at www.alignora.cv; 0 invented facts on the 40-request scorecard |
| **Jan–Feb 2027** (0–2 months) | 1 · Prove it with real users | Tests with 10 freelancers and 3 small agencies, then fix the top issues · 100 real, consented, anonymised client messages labelled by two people, published on `/accuracy` · many users at once: a higher AI limit, a visible queue, an always-on server | 0 invented facts and labels ≥ 90% on real messages; 95% of reviews under 20 s with 20 people at once; a first-time user copies a brief with no help |
| **Mar–May 2027** (3–5 months) | 2 · Fit how freelancers work | Long chats read in parts (no 15,000-character limit) · voice notes and PDFs as input · WhatsApp Business: the client answers the questions inside WhatsApp · live payments once registered as a business, and invoices from the accepted scope | Half of all requests start from a chat, a screenshot or a voice note |
| **Jun–Dec 2027** (6–12 months) | 3 · Grow | Rate hints from the freelancer's own accepted proposals (never an AI guess) · payment milestones tracked against the locked scope · Tamil, Kannada, Marathi and Bengali for clients · an Android app for freelancers (the client side stays a link) | 500 freelancers using it every month; Pro pays for the AI and the servers |

**Business model:** Free keeps the whole review, client links, documents and proposals. Pro (₹499 a month) adds
branding, live payments and invoices. **Never built:** live co-editing, task assignment, or training our own model on
clients' messages.

---

## 8. Team-member contributions
Solo team. **M. Dheeraj** (B.Tech CSE, 3rd year, NIT Andhra Pradesh) did every role: product decisions and
requirements, the AI pipeline and prompts, backend, frontend, testing and the gold-set answer keys, deployment
(Vercel, Render, Neon, Google, Razorpay), documentation and the submission.
**AI-use disclosure:** AI coding assistants were used during the build, as the rules allow. All AI-generated code
was reviewed, tested and explained by the author. Every decision is logged in `docs/06-decisions.md`.

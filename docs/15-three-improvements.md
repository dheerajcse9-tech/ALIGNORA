# 15 — The three improvements committed to in Round 2: promise vs delivery

The promises below are quoted from our Round 2 submission (the three “improvements for Round 3”).
All three were delivered. Where the delivery differs from the wording of the promise, we say so.

## Improvement 1 — Smart Intake + Clarify Chat

**What we committed to (Round 2):** “Get the full request in any format, then let ALIGNORA interview the client.”
- Upload up to 5 screenshots or photos (WhatsApp chats, handwritten notes, reference designs).
- A vision model reads the text, and the freelancer can fix misread words before analysis.
- Every quote is still checked by code and points to its image (“Image 2 · S4”).
- The client link becomes a short AI chat in English, Hindi, Telugu or Hinglish. It asks the open decisions in priority order and asks one follow-up when an answer is vague.
- Every recorded fact must quote the client's reply, and nothing is Confirmed until the freelancer accepts it.

**What we delivered: all of it, live on www.alignora.cv.**
- **Images:**
  - On `/new`, add up to 5 screenshots or photos (PNG, JPEG or WebP, up to 5 MB each) by picking, dropping or pasting. No account is needed.
  - A vision AI (Gemma, with GLM as backup) reads each image as soon as it is added, including “₹” and emoji.
  - The text is shown image by image, so the user can check and correct it before anything is reviewed.
  - In the review, each sentence shows its source (“Image 2 · S4”). The Code Referee checks every quote against that text, and phones and emails are masked before the review's models read it.
  - Images are never stored or logged.
- **Reference designs:**
  - A screenshot of a site the client likes (“make it like this”) is understood as a design example: what it is, its sections, its look and its features.
  - The description is shown as ALIGNORA's, never as the client's words. Nothing is quoted from it or Confirmed by it.
  - “Like this” stays Unclear, and code asks the client which parts they want.
- **Clarify Chat:**
  - The client link can open as a chat instead of a form, in English, Hindi, Telugu or Hinglish. It works on a phone with no account.
  - It asks the shortlisted questions one at a time, most important first.
  - It asks at most one follow-up when a reply is vague (“jaldi”) or makes no decision (“aap dekh lo”).
  - Every reply is saved word for word with its question.
  - An AI summary in English is shown only as a suggestion beside the exact reply, and it is dropped if it names a number the client never wrote.
  - Nothing becomes Confirmed until the freelancer clicks Accept, and the brief then uses the client's exact words.
  - If the AI is down, the chat falls back to the normal form, so the client can always answer.
- **Added beyond the promise:**
  - **WhatsApp chat import:** the `.txt` or `.zip` export is read in the browser only, the user picks the client, and only the client's messages are used. Sender names never leave the page.
  - **Picture samples and demo files:** made-up screenshots and photos that judges can try in one click.
  - **The client form and copied questions in the client's language:** Hinglish, Hindi or Telugu, checked by code, with the English shown beside each.

**Where it differs from the promise (said plainly):**
- **The chat's follow-ups are decided by code rules, not by a free-talking AI.** The AI translates the questions (checked by code: same questions, same options, the client's quoted words kept) and writes the optional summary. The follow-up questions themselves come from fixed templates. We chose this on purpose, so the chat can never put words in the client's mouth.
- **Handwritten notes are read by the vision AI, but we have not measured that.** Our 11-image benchmark has no real handwriting. The backup reader in the browser (used only when the AI is busy or down) is weak on handwriting, on “₹” and on tilted photos, and it warns the user to check money amounts.
- **The AI sees each image whole, phone numbers included, before anything can be masked.** In Round 2 we masked everything before any AI call. Images can't be masked before they are read, so the owner chose automatic AI reading. The provider doesn't store the image, and `/new` says this before an image is added.
- **One review is still limited to 15,000 characters.** A long WhatsApp chat keeps its newest days that fit, and the user can pick an earlier first day.
- **The Hindi and Telugu fixed lines of the chat were written by us** and still need a native speaker's proofreading.

**How to see it:**
- `/new` → “Or try a picture sample”, or “Demo chat screenshot” → check the text → Review request.
- Clarify Chat: sign in → a project's Questions tab → create a client link (Opens as: Chat) → open it on a phone.

**Tests:**
- backend: `test_intake.py` 10, `test_references.py` 24, `test_chat.py` 23, `test_whatsapp.py` 3;
- browser suites, with the real AI: images 39, design examples 40, chat 33, WhatsApp 28, picture samples 44.

## Improvement 2 — Dual Documents

**What we committed to (Round 2):** “One verified project, two professional documents.”
- From the same verified records, generate a plain-language **Project Scope Document** for the client: what will be built, deliverables, what is out of scope, what the client must provide, and what is still undecided.
- Also generate a **developer SRS**: numbered requirements (FR-001…) with acceptance criteria, each traced to the client's exact words, answer or decision.
- Both are built by code, so they never contradict each other, and nothing unconfirmed is shown as agreed.
- Branded, versioned PDFs, plus secure, revocable, no-login share links. Private notes never reach the client.

**What we delivered: all of it, live, in the project's Documents tab.**
- **Same records for both:** client-confirmed points with quotes, accepted client answers, conflict decisions, freelancer assumptions and open questions. Both documents are built by code in the browser, never by the AI.
- **Client document:** overview, what will be built, deliverables, not included, what the client provides, timeline and budget (agreed or “To be confirmed”), and still to decide.
- **SRS:**
  - purpose and scope, users, platform and constraints;
  - numbered requirements FR-001…, each with priority, source (the quote with its sentence id, “Client answer, <date>” or “Freelancer assumption”), acceptance criteria and status;
  - open issues (unclear, missing, conflicts);
  - a traceability table.
- **Only the client's own words are written as agreed.** A freelancer's relabel or edit says “Our suggestion” (client document) or “Freelancer assumption” (SRS). Everything else reads “To be confirmed”. Private rejection reasons never appear.
- **Versions, PDF and sharing:**
  - Guests see a preview.
  - Signed-in users save numbered versions (v1, v2…) that never change.
  - Download as PDF.
  - Share one document of one version on a no-login link (random token, 30 days, cancellable). The client link shows only the client document, never the SRS, notes or other versions.
- **Branding:** with Pro, documents show the business name and logo.

**Where it differs from the promise (said plainly):**
- **“PDF” is the browser's Print → Save as PDF, not a generated PDF file.** It needs no new library and keeps the text selectable, but the user picks “Save as PDF” in the print window.
- **Branding needs the Pro plan.** Pro is bought in Razorpay test mode, with test payment details shown on the page and no real money, so anyone can try it. A Free user's documents carry no logo.
- **The acceptance criteria are written by code from templates for each kind of point**, for example “A tester can use ‘…’ end to end, exactly as described in the source”. They are a correct starting point, not criteria tailored by an expert; the developer can edit them. Open points read “To be written once the client confirms this point.”

**Tests:** `documents.test.ts` 18 (for example: every quote a document cites is really in the message; nothing open is written as agreed), `test_documents.py` 7, browser suite 51.

## Improvement 3 — Instant Proposal + Scope Lock

**What we committed to (Round 2):** “Turn the verified scope into a priced proposal, then guard it against scope creep.”
- A rate card set once, and a proposal priced by code. The AI never sets prices, and undecided items are listed as “priced once decided”.
- A no-login link where the client clicks “I accept this scope”, which locks that version with its acceptance time.
- A later request (“add a blog”) is checked against the locked scope and each point is marked included, a change or a conflict.
- Each change gets a price and time from the rate card (“+₹6,000, +5 days”), with the client's words as evidence.
- Once accepted, the change becomes version 2 with full history.

**What we delivered: all of it, live, in the project's Proposal tab.**
- **Rate card:** base fee, per page or screen, per feature, per integration, per day (₹).
  - Saved on the account, or in the browser for a guest.
  - “Use example rates” lets a judge try pricing with no account.
- **Proposal priced by code:**
  - one line per agreed page or feature, each with the client's quote;
  - features that connect to an outside service (payments, shipping, maps, SMS, OTP, an API) priced as integrations;
  - open points listed as “priced once decided”, never guessed.
  - Shop rules and payment options are listed as set up with work already priced, so the client never pays twice (a bug we found and fixed on 13 Dec).
  - Lines can be edited, removed, restored or added, and are then marked as the freelancer's.
- **Scope Lock:**
  - Sent on a no-login link (random token, 30 days).
  - The client types their name and clicks **I accept this scope**. That version is locked on the server, with a snapshot, the time and the name, and can never be edited or cancelled.
- **Scope check:** the freelancer pastes the client's next message into the Proposal tab. It goes through the same review pipeline (masking, quote checks, second model), and code marks each point as already included, a change, or a conflict, with the client's words.
- **Change request:** the changes are priced from the rate card (in our browser test, “+₹2,500, +1 day”), sent on a new link and accepted as **version 2**. Version 1 stays readable.

**Where it differs from the promise (said plainly):**
- **The client accepts by typing their name, not with a legal e-signature.** That is enough to record who agreed and when for a freelance job.
- **The scope check compares the client's words with the locked points by code (word overlap), not by meaning.** A change written in completely different words may be marked as a change rather than included. The freelancer sees every point with its quote before sending anything.
- **The price is only as good as the freelancer's rate card**, and an integration is priced at one flat rate.
- **Sending a proposal and locking it need a free account,** because the server must keep the accepted version. Pricing and preview work as a guest.

**Tests:** `proposal.test.ts` 23 (for example: open points are never priced; every line quotes the client; a budget or deadline change is a conflict), `test_proposals.py` 9 (for example: a locked version can't be edited, cancelled or replaced), browser suite 59 (the client accepts on a phone with no account, then a change request becomes v2).

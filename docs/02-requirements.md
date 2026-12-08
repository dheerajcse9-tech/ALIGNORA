# 02 — Requirements

Priority: **M** = must (Round 2 scoring), **S** = should (Round 2 if time), **R3** = Round 3.

## Functional requirements
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-1 | Paste a request (up to 15,000 chars, about 2,500 words) and start a review, with no login | M | Works logged out in incognito; empty or too-long input shows a clear message |
| FR-2 | Show the original request split into numbered sentences S1..Sn | M | Every sentence is shown once, in order; contacts are masked |
| FR-3 | Label requirements Confirmed / Unclear / Missing | M | Every item has exactly one label and a category |
| FR-4 | Confirmed and Unclear items quote the client's exact words, with sentence id | M | 100% of quotes are found in the source sentence (checked in code) |
| FR-5 | Missing decisions come from a fixed checklist of key categories | M | Any category with no item appears as Missing |
| FR-6 | Deliverables checklist | M | At least one deliverable when the request names any; items can be ticked/edited |
| FR-7 | Ranked clarifying questions | M | One question per Unclear/Missing key item; deadline, scope, platform and budget rank highest; 5–8 shown |
| FR-8 | Draft brief with sections | M | Unconfirmed sections read "To be confirmed", never invented values |
| FR-9 | Edit the brief, items (including their label) and questions inline | M | Edits persist for the session, and in the saved project when signed in |
| FR-10 | Copy brief and copy questions as clean Markdown | M | Pasting into Notes/WhatsApp keeps a readable structure |
| FR-11 | Sample requests on the home page | M | One click fills the box, so judges can try it instantly |
| FR-12 | Evidence Lock: clicking an item highlights its quote in the original | M | Highlight matches the quote's exact text |
| FR-13 | Second-model verification | M | Confirmed items the second model agrees with show "Verified by 2 models"; items it disagrees with drop to Unclear and show the reason |
| FR-14 | Meaning Picker: vague words get tick-box options | S | "modern", "quickly", etc. show 3–4 options; a pick updates the brief |
| FR-15 | Readiness Score | S | Shows settled/total key decisions, a percent, and "N blocking decisions missing · don't quote yet" naming them. Only the client's own words settle a decision |
| FR-16 | Optional email + password sign-in, a "My work" dashboard and saved projects | S | Guest review still works with no account. Signed-in users see only their own and their teams' projects, each with readiness and a status (Draft → Questions sent → Client answered → Ready to quote), and can delete a project with all its data. Login works in incognito (first-party cookie). Round 2 sends no emails: addresses are not verified yet (FR-24) |
| FR-17 | Client question form (Clarify Link): the client answers on a no-login link, and the answers update the brief | S | The freelancer creates a link from the Questions tab and shares it (e.g. WhatsApp). The client sees only the questions, one per card, in plain words, with tick options plus "Other" and "Not sure yet", and a progress bar; works on a phone. Each answer comes back as evidence "Client answer, <date>"; after the freelancer accepts it, it counts as client-confirmed in Readiness. Links expire after 14 days and can be cancelled |
| FR-18 | WhatsApp export + Hinglish + Contradiction Catcher | R3 | — |
| FR-19 | Accuracy Scorecard on 40 real requests | R3 | — |
| FR-20 | Freelancer assumption: anything the user writes, picks or relabels is marked as theirs | M | Shown with a "Freelancer assumption" tag, never as client-confirmed, and not counted as settled in Readiness |
| FR-21 | Project type (auto-detect, user can change) adapts the gap checklist | S | Website / app / design / other; e.g. "pages" vs "screens" |
| FR-22 | Teams: create a team, add members, share the team's projects | S (cut line: R3) | The owner adds a member's email and gets an invite link to share; joining needs the link **and** an account with that email. Members see and edit all team projects, with "Edited by <name>". Roles: owner, member. Personal projects stay private. Not building: live co-editing, task assignment, comments |
| FR-23 | Looks like a real website: landing page, clear pages, simple view | S | Pages: landing `/`, new review `/new`, dashboard `/dashboard`, project `/p/:id`, client form `/c/:token`, sign-in `/login`. Simple view by default; sentence numbers, model badges and relabel sit behind one "Show evidence" toggle |
| FR-24 | Real emails: verify the address, reset a password, send team invites and "your client answered" alerts | R3 | — |
| FR-25 | Signed brief + change requests: the client approves a locked brief version; later changes show their effect on price and time | R3 | — |
| FR-26 | Agents at work: while a review runs, the screen shows each real step (privacy shield, extractor AI, code referee, gap checker, checker AI, question AI, brief builder) as it happens, with its real result | S | Steps come from the server as they finish (not a timer); each shows a real number (e.g. "0 fake quotes rejected", "4 of 4 agreed"); the same steps stay visible on the finished review as "How this review was made"; works with reduced motion |
| FR-27 | Welcome questions after sign-up shape the dashboard | S | One question per screen, each skippable: who you are (freelancer / small team / student / agency), what you build, where requests come from. The dashboard greets by role, shows matching samples and tips, sets the default project type, and orders the client-link share buttons. Answers can be changed later. Guests are never asked |
| FR-28 | Follow-up decisions: a requested feature brings its own open decisions | S | When the client asks for online payments, login, delivery/order tracking, an online store, notifications, booking, a mobile app, a logo/branding, videos or a dashboard, the review lists the decisions that feature still needs (e.g. payments → payment methods, payment provider, refunds) as Missing “follow-up” points. Each shows the client's words that made it relevant and is never Confirmed. A decision the message already answers (e.g. “UPI” → payment methods) is not listed; a feature the client rules out (“no online payment”) adds nothing. Works by code, also in a partial result |
| FR-29 | No open decision is dropped: questions for all, with a priority and a shortlist | S | Every open decision gets a question with a priority (essential / important / refinement). The first 8 by priority are the shortlist (copied and sent in the client link, which stays under its 12-question limit); the rest are under “Other decisions to clarify”, still editable and movable to the shortlist. Deadline, scope, platform and budget still rank first |
| FR-30 | Atomic requirements: one point per independently testable feature (M1b) | S | “Students should log in, view attendance, download assignments and receive notifications” → 4 points. Each keeps the client's exact words, its sentence id, its label and `part_of` (the whole phrase). Options of one decision (“UPI, card or cash”), shared objects (“add, edit and delete products”) and fixed pairs (“terms and conditions”) are not split; a ruled-out part (“but no chat”) becomes “Not included: chat”; no duplicates, no fragments |
| FR-31 | Conflict records: statements that can't both be true are kept as a separate record (M1c) | S | Types: feature, scope, platform, budget, deadline, quality, who decides, change of plan. Each record keeps BOTH exact quotes with sentence ids, an explanation, a question, a status (open / resolved / dismissed) and its history (who, when). “Verified” = found by code from the words; “Possible” = suggested by the AI, kept only if both quotes are found. An exception (“except Sundays”, “for now”) is not a conflict; a later “actually…” is a change of plan. Nothing picks a winner: points in an open conflict stay Unclear; only the client's accepted answer settles it as the client's; the freelancer's own decision is marked as a freelancer assumption |
| FR-32 | Complete client clarification (M2) | S | Every answer is kept with its question version and a status: Awaiting response, Answer received, Accepted, Rejected, Clarification requested, Superseded. The freelancer can accept, reject (private reason, the decision stays open), ask for clarification or ask again (a new question linked to the original; the earlier answers stay and the client sees them as context). Answered questions leave the shortlist; accepting recalculates follow-up decisions (no duplicates; unrelated questions untouched; nothing confirmed). A page showing an older question set can't send answers (it asks to reload); an accepted question can't be overwritten |

## Non-functional requirements
| ID | Requirement | Target |
|---|---|---|
| NFR-1 | Accuracy | 0 invented Confirmed items on the gold set; label accuracy ≥ 85% (see 04-test-plan.md) |
| NFR-2 | Speed | Review in under 20 s (warm server); loading state shown |
| NFR-3 | Reliability | Invalid LLM JSON → retry → other model → rule-based partial result with a clear "partial analysis" banner; the UI never shows a blank screen |
| NFR-4 | Privacy | Contacts masked before LLM; no request text in logs; secrets only in env vars |
| NFR-5 | Usability | A first-time user finishes the flow with no help; works on phone width |
| NFR-6 | Maintainability | Typed schemas, small modules, README, tests run with one command |
| NFR-7 | Cost and resilience | Identical requests are served from a cache (keyed by a hash of the masked text) |
| NFR-8 | Security | Request text is treated as data in every prompt; per-IP rate limit; AI output is rendered as plain text only (no raw HTML). A message that gives orders to the AI ("ignore your rules…") shows a warning; the order sentence is never evidence and nothing in that message can be Confirmed (checked by code) |
| NFR-9 | Accessibility | Labels use words and icons, not colour alone; everything works by keyboard; readable contrast |
| NFR-10 | Account security | Passwords hashed (bcrypt); session in an httpOnly, Secure, SameSite cookie; every project/team/link endpoint checks who is asking; client and invite tokens are random and unguessable; only masked request text is stored |

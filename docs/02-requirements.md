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
| FR-9 | Edit the brief, items (including their label) and questions inline | M | Edits persist for the session (and in saved projects if logged in) |
| FR-10 | Copy brief and copy questions as clean Markdown | M | Pasting into Notes/WhatsApp keeps a readable structure |
| FR-11 | Sample requests on the home page | M | One click fills the box, so judges can try it instantly |
| FR-12 | Evidence Lock: clicking an item highlights its quote in the original | M | Highlight matches the quote's exact text |
| FR-13 | Second-model verification | M | Confirmed items the second model agrees with show "Verified by 2 models"; items it disagrees with drop to Unclear and show the reason |
| FR-14 | Meaning Picker: vague words get tick-box options | S | "modern", "quickly", etc. show 3–4 options; a pick updates the brief |
| FR-15 | Readiness Score | S | Shows settled/total key decisions, a percent, and "N blocking decisions missing · don't quote yet" naming them. Only the client's own words settle a decision |
| FR-16 | Optional sign-in (Google + email) and saved projects | S | Logged-in users see only their own projects and can delete a project with all its data |
| FR-17 | Clarify Link, client answers update the brief | R3 | — |
| FR-18 | WhatsApp export + Hinglish + Contradiction Catcher | R3 | — |
| FR-19 | Accuracy Scorecard on 40 real requests | R3 | — |
| FR-20 | Freelancer assumption: anything the user writes, picks or relabels is marked as theirs | M | Shown with a "Freelancer assumption" tag, never as client-confirmed, and not counted as settled in Readiness |
| FR-21 | Project type (auto-detect, user can change) adapts the gap checklist | S | Website / app / design / other; e.g. "pages" vs "screens" |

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
| NFR-8 | Security | Request text is treated as data in every prompt; per-IP rate limit; AI output is rendered as plain text only (no raw HTML) |
| NFR-9 | Accessibility | Labels use words and icons, not colour alone; everything works by keyboard; readable contrast |

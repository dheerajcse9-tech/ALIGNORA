# 02 — Requirements

Priority: **M** = must (Round 2 scoring), **S** = should (Round 2 if time), **R3** = Round 3.

## Functional requirements
| ID | Requirement | Priority | Acceptance criteria |
|---|---|---|---|
| FR-1 | Paste a request (up to 5,000 chars) and start a review, with no login | M | Works logged out in incognito; empty or too-long input shows a clear message |
| FR-2 | Show the original request split into numbered sentences S1..Sn | M | Every sentence is shown once, in order; contacts are masked |
| FR-3 | Label requirements Confirmed / Unclear / Missing | M | Every item has exactly one label and a category |
| FR-4 | Confirmed and Unclear items quote the client's exact words, with sentence id | M | 100% of quotes are found in the source sentence (checked in code) |
| FR-5 | Missing decisions come from a fixed checklist of key categories | M | Any category with no item appears as Missing |
| FR-6 | Deliverables checklist | M | At least one deliverable when the request names any; items can be ticked/edited |
| FR-7 | Ranked clarifying questions | M | One question per Unclear/Missing key item; deadline, scope, platform and budget rank highest; 5–8 shown |
| FR-8 | Draft brief with sections | M | Unconfirmed sections read "To be confirmed", never invented values |
| FR-9 | Edit the brief, items and questions inline | M | Edits persist for the session (and in saved projects if logged in) |
| FR-10 | Copy brief and copy questions as clean Markdown | M | Pasting into Notes/WhatsApp keeps a readable structure |
| FR-11 | Sample requests on the home page | M | One click fills the box, so judges can try it instantly |
| FR-12 | Evidence Lock: clicking an item highlights its quote in the original | S | Highlight matches the quote's exact text |
| FR-13 | Second-model verification | S | Items the second model disagrees with drop from Confirmed to Unclear and show a badge |
| FR-14 | Meaning Picker: vague words get tick-box options | S | "modern", "quickly", etc. show 3–4 options; a pick updates the brief |
| FR-15 | Readiness Score | S | Shows settled/total key decisions and a percent |
| FR-16 | Optional sign-in (Google + email) and saved projects | S | Logged-in users see only their own projects |
| FR-17 | Clarify Link, client answers update the brief | R3 | — |
| FR-18 | WhatsApp export + Hinglish + Contradiction Catcher | R3 | — |
| FR-19 | Accuracy Scorecard on 40 real requests | R3 | — |

## Non-functional requirements
| ID | Requirement | Target |
|---|---|---|
| NFR-1 | Accuracy | 0 invented Confirmed items on the gold set; label accuracy ≥ 85% (see 04-test-plan.md) |
| NFR-2 | Speed | Review in under 20 s (warm server); loading state shown |
| NFR-3 | Reliability | Invalid LLM JSON → retry → other provider → friendly error; the UI never shows a blank screen |
| NFR-4 | Privacy | Contacts masked before LLM; no request text in logs; secrets only in env vars |
| NFR-5 | Usability | A first-time user finishes the flow with no help; works on phone width |
| NFR-6 | Maintainability | Typed schemas, small modules, README, tests run with one command |

# 12 — Complete feature list (Round 3 submission)

Every feature working on https://www.alignora.cv, one per line.

```
Guest mode: the full review works with no sign-up or login
Paste a client request of up to 15,000 characters (about 2,500 words), with clear messages for empty or too-long input
Sample Library: 15 realistic text requests in 5 categories, each with project type, detail level (low / medium / high) and “What this sample tests”
Picture samples: 6 made-up screenshots and photos (chats, an email, notes, a website “like this”, two screenshots of one chat), low to high detail
One-click demo files on /new: a chat screenshot, a website to copy and a WhatsApp export
Project type: auto-detect or choose website / app / design / other, and the checklist adapts
Smart Intake: add up to 5 screenshots or photos (pick, drop or paste), read by a vision AI as soon as they are added
Check and correct the text read from each image before anything is reviewed
Device image reader as a backup when the AI is busy, with a note saying why, and a warning to check money amounts
Each sentence remembers its source (“Image 2 · S4”, “WhatsApp chat · S3”)
Design examples: a website or app screenshot is described as ALIGNORA’s description, never quoted as the client’s words, and the client is asked which parts they want
WhatsApp chat import: the Android or iPhone export (.txt or .zip) is read in the browser only; only the client’s messages are used and names never leave the page
Long WhatsApp chats keep the newest days that fit, and an earlier first day can be picked
Spelling help: misspellings, short forms and Hinglish words shown as hints (“webiste → website”) without changing the client’s words; each hint can be switched off
Privacy shield: phone numbers and emails are masked before any language model reads the text
The original request shown as numbered sentences S1, S2, … beside the review
Live “AI agents at work” view showing each real step and its result while the review runs
“How this review was made” summary on the finished review
Every point labelled Confirmed, Unclear or Missing, with a category
Confirmed and Unclear points quote the client’s exact words with the sentence number
Code Referee: any quote not found in the message is rejected
Two-model check: a second AI from another lab checks every Confirmed point (“Verified by 2 models”); disagreement turns it Unclear with the reason
Evidence Lock: click a point and its exact words light up in the original message, and the other way round
Vague words (“modern”, “quickly”, “jaldi”, …) become Unclear, with a Meaning Picker of tick-box options
Missing decisions from a fixed checklist of key categories
Follow-up decisions: a requested feature (payments, login, delivery, store, booking, notifications, app, logo, videos, dashboard) lists the decisions it still needs
Atomic points: a sentence listing several features becomes one point per feature, with the client’s exact words
Conflict records: two statements that can’t both be true are kept side by side with both quotes, an explanation, a question, a status and a history
Change of plan (“actually…”) detected; nothing picks a winner until the client answers
Prompt-injection check: a message that gives orders to the AI shows a warning and nothing in it can be Confirmed
Readiness score: settled key decisions, a percent, and “Don’t quote yet” naming the must-know decisions still missing
Summary card with the first question to ask the client
Ranked client questions, every open decision included, with a shortlist of 8 and “Other decisions to clarify”
Each question has a priority, a kind and a “Why I’m asking” line with the client’s words
Draft brief with sections; anything not confirmed reads “To be confirmed”
Deliverables checklist that can be ticked and edited
Edit everything inline: brief, points, labels and questions
Freelancer assumption tag on anything the user writes, picks or relabels; it never counts as client-confirmed
Copy brief and Copy questions as clean Markdown
Copy questions in Hinglish, Hindi or Telugu (translated once, checked by code, English kept beside it)
Show evidence toggle for sentence numbers and “How we know” lines
Date reader: a clear client deadline shows its calendar date, with warnings when it has passed or the content comes too late
Plan tab: suggested way of working (fixed phases, Agile sprints or a design loop) with the reason in the review’s own numbers
Editable delivery plan: rename, change days, reorder, remove, restore and add phases and tasks; copy as Markdown; optional SRS section
Documents tab: a client Project Scope Document in plain words, built by code
Documents tab: a developer SRS with numbered requirements, priority, source, acceptance criteria, status, open issues and a traceability table
Save documents as numbered versions (v1, v2, …) that never change
Download a document as PDF
No-login share link for one document version, cancellable, 30 days
Proposal tab: a rate card (base fee, per page, per feature, per integration, per day), with example rates for guests
Priced proposal built by code: one line per agreed point with its quote; open points “priced once decided”; shop rules set up at no extra cost
Edit, remove, restore or add proposal lines, marked as the freelancer’s
Send a proposal on a no-login link; the client accepts by typing their name and that version is locked
Scope check: a new client message is sorted into included, change or conflict against the accepted scope
Change requests priced from the rate card (“+₹6,000, +5 days”), accepted as version 2; every version stays readable
Client link: the client answers the questions on a no-login page on their phone, with tick options, “Other” and “Not sure yet”
Clarify Chat: the same link opens as a short chat in English, Hindi, Telugu or Hinglish, with one follow-up when a reply is vague
The client form and chat open in the client’s language, with the English under each question
Every client answer saved word for word, with an AI summary shown only as a suggestion
Accept, reject (private reason), ask for clarification or ask again; answer history and statuses kept
Accepted answers update the brief and Readiness as “Client answer, <date>”
Links are versioned, expire after 14 days and can be cancelled
Email + password sign-up with email checks (typo hints like “gmial.com”, throwaway and non-receiving domains refused)
Continue with Google sign-in
Email verification, forgot password and reset password emails
Welcome questions after sign-up that shape the dashboard
My work dashboard with saved projects, autosave, status (Draft → Questions sent → Client answered → Ready to quote) and delete
A guest’s review is kept through sign-up
“Your client answered” email alerts
Teams: create a team, invite by link and email, shared projects with “Edited by”, roles, leave or remove members
A teammate’s newer save is never overwritten (“<name> changed this, reload”)
Free and Pro plans on /pricing; Pro bought with Razorpay in test mode, verified by the server
Pro branding: business name and logo on documents and proposals
Hackathon Demo Guide at /guide: 5-minute quick demo, 14 steps with real button names, scenarios, feature reference and progress ticks
Public Accuracy Scorecard at /accuracy from the saved 40-request run
Rule-based partial result with a clear banner when the AI is down, and a “Waking up the server…” message
Works on phone width and by keyboard; labels use words and icons, not colour alone
Own domain www.alignora.cv with real emails from hello@alignora.cv
```

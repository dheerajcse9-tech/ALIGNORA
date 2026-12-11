# 01 — Context

## The event
- CodeAstra India 2026 by We Code Coders (on Unstop). Event page: https://wecodecoders.in/events/codeastra-india
- Problem statement: **BriefReady – Project Brief Review**.
- Team ALIGNORA: solo, M. Dheeraj (team leader), NIT Andhra Pradesh, B.Tech CSE 3rd year.
- Tagline: "From Vision to Clarity. From Clarity to Creation."
- Round 1 (idea deck): selected, one of 300 teams out of 1,000+.
- **Round 2 (build): 5 Dec 10:00 IST → 8 Dec 10:00 IST. Strict deadline.**
- Round 2: selected for the final, one of 50 teams out of 1,000+.
- **Round 3 (final build): 11 Dec 23:59 IST → 14 Dec 23:59 IST (72 hours), online.**
- Prizes for the top 3: share of a ₹50,000 pool, paid internship / PPO from Inkloom AI, a free domain, incubation, a QR-verified certificate with rank.

## What Round 3 judges expect (from the official email, 11 Dec)
Improve and complete the Round 2 project. The main focus is the **three improvements promised in the Round 2 submission**:
(1) Smart Intake + Clarify Chat, (2) Dual Documents (client Project Scope Document + developer SRS), (3) Instant Proposal + Scope Lock.
The product must work end to end with all three, keep a reliable core workflow, show stronger technical work, be more usable and
practical, fix important Round 2 bugs and explain every change to the plan.
Submission: final working link, source-code repository, updated project PDF, completed-improvements list, technical details,
testing notes and team-member contributions (format shared later). Rules: the updated event page.

## What Round 2 judges score (from the official email)
- A judge must **open the link and use the core product without help or a walkthrough**.
- Scored flow: paste a vague request → draft brief with
  - confirmed requirements, separate from unclear wording and missing decisions
  - the original request quoted
  - a deliverables checklist
  - questions to put to the client
  - **user can edit the result and copy it**
- A login screen, settings page or empty dashboard alone does **not** count.
- It doesn't need to be polished or complete, but the main workflow must work end to end.

## Round 2 submission (team leader only, link posted in the official group)
1. Working project link
2. Source-code repository link (public)
3. Updated project PDF
4. List of completed features
5. Technology and implementation details
6. Explanation of changes made to the original plan (keep 07-changes-from-plan.md up to date)
7. Three major improvements for Round 3 (meaningful, not cosmetic)

**Test every link in an incognito window. Teams lost their place in Round 1 because links needed sign-in.**

## Round 1 plan (summary of the deck)
- Users: freelancers, students and small agencies who get vague client requests, plus their clients.
- Problem: vague requests lead to guessing, wrong quotes, rework and scope fights.
- Solution: paste → numbered original → agent pipeline → labelled items with quotes → editable brief + checklist + ranked questions → copy.
- Key ideas promised: Evidence Lock (click an item to highlight its words), two-model check, Code Referee, Meaning Picker (vague word → options), Readiness Score.
- Stack: React/Vite/TS/Tailwind, FastAPI/Pydantic, two LLM providers, Neon PostgreSQL + SQLAlchemy + Alembic, Google + email sign-in, Vercel + Render.
- Round 3 improvements promised in Round 1: (1) Clarify Link + reply update, (2) WhatsApp + Hinglish mode with Contradiction Catcher, (3) Accuracy Scorecard on 40 real requests. The Clarify Link and conflict records were built in Round 2, so the Round 2 submission promised a new trio (see above and 07).
- Not building: full SRS, task assignment, teams/collaboration, Gmail/WhatsApp/Notion integrations, training our own model.

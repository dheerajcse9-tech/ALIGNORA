# ALIGNORA — read this first, every session

ALIGNORA turns a vague client request into a verified project brief: Confirmed / Unclear / Missing with exact quotes, a deliverables checklist, ranked client questions, and everything editable and copyable.
Solo builder: M. Dheeraj, a 3rd-year CSE student who is learning while building. CodeAstra India 2026, Round 2 closes **Tue 8 Dec 2026, 10:00 IST**.

## Project memory (read the ones the task needs)
- @docs/00-project-plan.md: HOW we work: process, milestones (M0–M5), Definition of Done, git workflow, risks
- @docs/01-context.md: the event, the judges' rules, the Round 1 plan, what must be submitted
- @docs/02-requirements.md: what the product must do (FR / NFR + acceptance criteria)
- @docs/03-design.md: architecture, folder layout, data contract, pipeline
- @docs/04-test-plan.md: how we prove accuracy (gold set, metrics, tests)
- @docs/05-tasks.md: the backlog and today's tasks; tick them off as they finish
- @docs/06-decisions.md: decision log (why we chose X); add an entry for every real choice
- @docs/07-changes-from-plan.md: every change from the Round 1 plan (needed for the submission)
- @docs/09-deploy.md: how to deploy (Render + Vercel) and check like a judge
- @docs/08-traceability.md: every deck promise → requirement → task → test; open gaps and decisions

## How we work (follow this for EVERY task)
1. **Understand:** restate the task in 2–3 lines and name the requirement IDs it covers (FR-x).
2. **Plan:** list the files you will touch and the approach. Wait for my "go" before writing code.
3. **Build:** small steps. Explain each new concept in simple words, because I am learning.
4. **Test:** write or run tests (pytest / the gold set) and show me the result. Don't say "done" without proof.
5. **Review:** check the result against the acceptance criteria in 02-requirements.md.
6. **Record:** tick the task in 05-tasks.md. Add an entry to 06-decisions.md or 07-changes-from-plan.md if anything changed.
7. **Commit:** one clear commit message per working step, e.g. `feat(referee): reject quotes not found in source`.

## Non-negotiable rules
- **Accuracy first:** the AI suggests, and code verifies. Never mark Confirmed without a quote that exists in the original text.
- **Guest mode:** the core review must work with no login (judges won't sign in).
- No secrets in git: use `.env`, and commit only `.env.example`.
- Mask phone numbers and emails before any LLM call.
- Don't add features that aren't in 02-requirements.md without asking me.
- If you are unsure, ask me. Don't guess.

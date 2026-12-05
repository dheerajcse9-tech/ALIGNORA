# 07 — Changes from the Round 1 plan

This feeds the submission field "Explanation of changes made to the original plan". Add each change when it happens: what changed, why, and its effect on users.

| Date | Change | Why | Effect |
|---|---|---|---|
| 2026-12-05 | Review works without login (guest mode); sign-in only saves projects | Round 2 rules: judges must use it without sign-in | Anyone can try the full flow instantly |
| 2026-12-05 | AI: **three model families from different labs** on the Adaption platform (Google Gemma extracts, DeepSeek verifies, Zhipu GLM is the backup verifier), instead of two separate providers | Hackathon gave Adaption credits: no free-tier limits during judging, and fits the deck's "no training on submitted data" promise better than the Gemini free tier | Same independent two-model check; faster and more reliable. If the platform is down, a rule-based partial result is shown |
| 2026-12-05 | One review screen with tabs (Review · Brief · Checklist · Questions) instead of four separate pages (/new, /review, /brief, /questions on deck slide 12) | Matches the deck's own slide 11 mockup; fewer clicks; nothing to get lost in for a judge | The original request stays visible on every tab |
| 2026-12-05 | Readiness counts only decisions the client confirmed; the user's own choices are labelled "Freelancer assumption" and shown separately | Applies the deck's rule "never present an assumption as a fact" to the score too | The score can't be inflated by guessing |
| 2026-12-05 | The project summary is written by code from confirmed points, not by the AI | An AI summary could contain an invented fact | The summary can never claim something the client didn't say |

# 04 — Test plan: proving accuracy

Accuracy is our main selling point, so we measure it instead of claiming it.

## 1. Gold set (build on Day 1, grow over time)
- `backend/tests/gold/` holds 40 requests (since 12 Dec: 12 original + 28 made up, in 5 groups, keys written before any run and checked by the owner in `REVIEW-g13-g40.md`). The first 12 were (website, app, design, other; Hinglish, injection, contradiction, almost empty, long with contacts, clear budget and date). Each is one JSON file:
  ```json
  {"text": "...", "expected": {
     "confirmed": [{"category": "deliverable", "quote": "website for my café"}],
     "unclear":   [{"category": "style", "quote": "modern"}],
     "missing":   ["budget", "pages", "platform"]}}
  ```
- Mix: café website, tech-fest app, e-commerce store, portfolio, Hinglish message, very short ("need app"), long and messy, one with a clear deadline and budget (to test we DON'T mark those as missing).
- Write the expected answers by hand **before** running the model, so the model can't influence them.
- Use real public posts (paraphrased, no names) or requests we make up and label as made up.

## 2. Metrics (`python -m tests.eval` prints a table)
| Metric | How | Target |
|---|---|---|
| Quote validity | quotes found in source ÷ all quotes | 100% (enforced by referee) |
| Invented confirmations | Confirmed items with no matching expected item | 0 |
| Label accuracy | matched items with the right label ÷ matched items | ≥ 85% |
| Missing recall | expected missing categories found ÷ expected | ≥ 90% |
| False missing | categories marked missing that were actually stated | 0 |

Save each run to `tests/results/YYYY-MM-DD-HHMM.md` and `.json` (the script does it; a full run also writes `frontend/src/data/accuracy.json` for the public `/accuracy` page, FR-19), so we can show improvement and use it for the Round 3 Accuracy Scorecard.
The run history and honest limits are in `backend/tests/results/README.md`; the key's format and every change to it are in `backend/tests/gold/README.md`.

How the script decides (pure code, unit-tested in `test_eval.py`):
- An AI item **matches** a key item when the category is the same (or one the key allows in `also`) and the quotes overlap.
- **Invented confirmation:** a Confirmed item whose words match nothing in the key (a person then checks it: if it is a true point the key missed, it is added as `optional`, with the reason logged).
- **Missing caught:** a decision the key says is missing is left open (Missing or Unclear), so it becomes a question.
- **False missing:** the review says Missing, but the client said it and the review did not capture it anywhere.

**Latest result (2026-12-13 05:09, all 40 cases, after two code fixes the first run found):** quotes 100% · invented 0 · vague marked Confirmed 0 · labels 98.2% · missing caught 99.2% · conflicts found 5/5 · false conflicts 0 · precision 96.9% · recall 96.1% · median 11.4 s · 0 partial. **One target missed:** false missing 2 (g27, g28: the AI left a stated responsibility and platform out; left as they are, since a rule for one request's words would only fit the test). The 12 original cases meet every target. Fixed between the runs: a change of plan now takes the scope points written with it (g35), and “web-based” settles the platform (g20).
Before it, **2026-12-13 04:38, first run of all 40 cases:** quotes 100% · invented 0 · labels 96.8% · missing caught 99.2% · conflicts found 5/5 · false conflicts 0 · precision 96.6% · recall 96.1% · median 10.9 s · 0 partial. **Two targets missed:** vague words marked Confirmed 6 (all in g35, a change of plan in the page count) and false missing 3 (g20, g27, g28: the AI left a stated platform or responsibility out). The 12 original cases still meet every target. Details: backend/tests/results/README.md.
Before it, **2026-12-12 16:03, step 9 full test run, 12 cases:** all targets met, the same numbers as 09:51 below, median 10.0 s, 0 partial results.
Before it, **2026-12-12 09:51, 12 cases, with FR-38 spelling help on:** quotes 100% · invented 0 · vague marked Confirmed 0 · label accuracy 100% · missing caught 100% · false missing 0 · conflicts found 100% (2/2) · false conflicts 0 · precision 99% · recall 99% · median 9.3 s. No drop from the run before spelling help (2026-12-11 19:17, the same numbers, median 9.9 s); the first run with it (09:49) had labels 99% and two wrong hints, fixed before 09:51.
Before it (2026-12-08 12:25, after atomic extraction and conflict records): the same numbers, median 7.6 s.
Before M1b (11:58): the same, with label accuracy 97% and no conflict metrics. A later run (13:10, after widening two conflict rules) missed one target: false missing 1 (g12: the AI filed the fest date “on 20 February” as content, not deadline; AI variation, see the results README). M2 changes no extraction, so it needs no new run. All runs: backend/tests/results/README.md.

**Image reading (FR-37), `frontend/scripts/ocr-bench/`:** 11 made-up images with known text (WhatsApp light and dark,
Instagram-style, small desktop crop, email, notes, a forwarded compressed screenshot, four photos of screens or paper).
Before (12 Dec): words read 91.8% · junk in the text 18.2% · messages kept whole 29% (hard photo 59%, dark-mode photo 79%).
After the photo clean-up and the layout rules: words 97.7% · junk 6.4% · whole 76% (hard photo 90%, dark-mode photo 98%).
Still weak: “₹” (the reader has no such sign: a warning asks to check amounts) and strongly tilted photos.

## 3. Unit tests (pytest, no LLM calls, fast)
- preprocess: sentence splitting, contact masking (phones, emails), emoji, Hinglish.
- referee: rejects a fake quote, accepts case/space differences, rejects a wrong sentence id.
- vague words: "modern website" → Unclear with options.
- gaps: categories with no item → Missing.
- brief: unconfirmed section → "To be confirmed".
- LLM layer: mocked provider returns bad JSON → retry → fallback → clean error.

## 4. End-to-end checks (manual, before each deploy)
- [ ] Incognito, logged out: sample request → review → edit → copy brief → paste in Notes looks right
- [ ] Phone width (Chrome dev tools + real phone)
- [ ] Empty input, 5,000+ chars, emoji-only, non-English
- [ ] Cold Render server: friendly "waking up" message

## 5. User tests (Day 3)
- 3–5 people (classmates who freelance, seniors). Give them only the link: "You got this client message, use the app."
- Note where they get stuck, fix the top 3 issues, and record them in 07-changes-from-plan.md.

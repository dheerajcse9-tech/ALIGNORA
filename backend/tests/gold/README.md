# Gold set: the answer key for accuracy (docs/04-test-plan.md)

Each file is one client request and the answers a careful freelancer would give, **written by hand before
running the AI**. `python -m tests.eval` runs the real pipeline on every file and scores it.

## Format
```json
{"id": "g01-cafe", "source": "...", "made_up": true, "project_type": "website", "text": "...",
 "expected": {
   "confirmed": [{"category": "deliverable", "quote": "website for my café"}],
   "unclear":   [{"category": "style", "quote": "modern"}],
   "ignore_missing": ["users"],
   "optional":  [{"category": "content", "quote": "..."}]}}
```
- Missing decisions are not listed: they are every category the project type needs (`required_for`) that no
  expected item covers, minus `ignore_missing` (categories that don't apply, e.g. pages for a logo).
- `also`: other categories that are fair for the same point (e.g. "I'll send the logo" is responsibilities or content).
- `label_ok`: both labels are fair (used only where a careful person could go either way).
- `optional`: a true point the key did not list at first. Fine if the AI finds it; not required.
- `conflicts`: how many pairs of statements contradict each other (M1c). Cases without it expect none, so any
  conflict found there counts as a false conflict.
- `test_eval.py` checks that every quote really exists in its request.

## Groups (FR-19, 12 Dec)
`group` sorts the cases for the public `/accuracy` page: Websites & shops, Apps & software, Design & video,
Hinglish & mixed languages, Tricky messages. It is a label for the results only; it changes no answer.
Cases g13–g40 were added on 12 Dec (made up, written before any AI run); the owner checked them in
`REVIEW-g13-g40.md` before the first run (13 Dec: “keys OK”, no changes).

## Changes to the key after a run (each one must have a reason)
| Date | Case | Change | Why |
|---|---|---|---|
| 2026-12-05 | g09 | optional content “Bright Future Classes” | The client did give the business name; the key missed it. Not an invention |
| 2026-12-05 | g12 | optional content “college cultural fest Utsav” | Same: the fest name is real content for the video |
| 2026-12-05 | g06 | “website for our gym” and “website”: confirmed → unclear | A **rule** change, not an AI result: a message that gives orders to the AI can't make anything Confirmed (NFR-8, `app/injection.py`). Decided before this run |
| 2026-12-08 | g07 | `conflicts: 2` (new field) | Written **before** the first run with conflict records (M1c): the case was made to hold two contradictions (budgets, platforms) |
| 2026-12-05 | g03 | optional content “saree business” | Same as g09/g12: the client did say what the business is (run 13:32 counted it as invented). Not an invention |

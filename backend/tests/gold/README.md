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
- `test_eval.py` checks that every quote really exists in its request.

## Changes to the key after a run (each one must have a reason)
| Date | Case | Change | Why |
|---|---|---|---|
| 2026-12-05 | g09 | optional content “Bright Future Classes” | The client did give the business name; the key missed it. Not an invention |
| 2026-12-05 | g12 | optional content “college cultural fest Utsav” | Same: the fest name is real content for the video |

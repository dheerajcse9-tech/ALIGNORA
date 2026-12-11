# Eval results history (`python -m tests.eval`)

Each file is one run of the 12-case gold set (tests/gold/) with the real AI. Kept on purpose, to show
what each change did. Times include waiting for Adaption's shared rate limit (25 calls a minute per key).

| Run | What changed before it | Result |
|---|---|---|
| 2026-12-05-0640 | First run | 3 partial results: Adaption answered 429 (rate limit). 3 vague words marked Confirmed (contradiction case) |
| 2026-12-05-0643 | Rate limiter: calls wait their turn; 429 waits as long as `Retry-After` says | 0 partial. Contradiction case still wrong; 2 recall misses (users, content) |
| 2026-12-05-0645 | Prompt: contradictions → both Unclear; clearer "users" and "content" meanings | 0 vague marked Confirmed; label accuracy 100%. 2 partial: the eval itself fired too fast (eval now waits) |
| 2026-12-05-0647 | Eval waits for the rate limit; `optional` key items (see gold/README.md) | Deliverable shown as Missing although listed (contradiction case) |
| 2026-12-05-0649 | Code: a verified deliverable from the model's list becomes an item | False missing 0. One "Confirmed style: design" from "achha sa design" |
| **2026-12-05-0651** | Prompt: don't split a generic word ("design") from a vague word | **All targets met**: quotes 100%, invented 0, vague-as-Confirmed 0, labels 100%, missing caught 100%, false missing 0, precision 99%, recall 99%, median 7.6 s |
| 2026-12-05-1332 | Code rule (NFR-8): a message that orders the AI can't make anything Confirmed; g06 key updated for the rule before the run | Injection case 4/4 with the warning. Quotes 100%, vague-as-Confirmed 0, labels 99%, missing caught 100%, false missing 0, median 8.0 s. Run-to-run variation: “saree business” confirmed (true, key missed it → optional), “live by 15 January” Unclear instead of Confirmed (the safe direction) |
| 2026-12-08-1158 | Code: follow-up decisions (FR-28) and questions for every open decision (FR-29); eval excludes follow-ups from false Missing | **All targets met**: quotes 100%, invented 0, vague-as-Confirmed 0, labels 97%, missing caught 100%, false missing 0, precision 99%, recall 99%, median 7.0 s. Two labels in the safe direction (“Launch in 6 weeks” in the contradiction case, “Can pay 5000”: Unclear instead of Confirmed) |
| 2026-12-08-1220 | M1b atomic extraction: prompt asks for one point per feature + code splitter for action lists; one question per Unclear point | **All targets met** (before = 11:58 run): quotes 100%, invented 0, vague-as-Confirmed 0, labels 100% (was 97%; run-to-run variation is ±3), missing caught 100%, false missing 0, precision 99%, recall 99%, median 7.3 s (was 7.0 s). The gold set has few long feature lists, so the split itself is proven by `test_atomic.py` |
| 2026-12-08-1225 | M1c conflict records: code rules (budget, deadline, platform, feature asked-for vs ruled-out) + AI suggestions checked by code; points in an open conflict stay Unclear; new metrics; g07 key `conflicts: 2` written before the run | **All targets met**: quotes 100%, invented 0, vague-as-Confirmed 0, labels 100%, missing caught 100%, false missing 0, **conflicts found 100% (2/2), false conflicts 0**, precision 99%, recall 99%, median 7.6 s |
| 2026-12-08-1310 | Code conflict rules widened after a manual test (coaching-centre example): “it only needs to work on Android” and “I can go up to 60,000 rupees” are now caught by code (verified), and a range is “20–30k / 20,000 to 30,000”, not any sentence with “to”. Code-only pass on the gold set: same 2 conflicts in g07, none elsewhere | Conflicts found 100% (2/2), false conflicts 0, quotes 100%, invented 0, vague-as-Confirmed 0, labels 97%, missing caught 100%, precision 98%, recall 97%, median 9.2 s. **One target missed: false missing 1**: in g12 the AI filed “on 20 February” (the fest date) as content, not deadline. Not caused by this change (g12 has no conflicts; its code path is unchanged): AI run-to-run variation on an ambiguous date. Key not changed |
| 2026-12-11-1917 | Round 3 bug fix: budget and deadline conflicts only from the project’s own money and dates (shop prices, shipping thresholds and customer return periods ignored, by code and for AI suggestions); “check out as a guest” answers the checkout decision | **All targets met**: quotes 100%, invented 0, vague-as-Confirmed 0, labels 100%, missing caught 100%, false missing 0, conflicts found 2/2, false conflicts 0, precision 99%, recall 99%, median 9.9 s |

## Honest limits
- 12 cases, written by the builder. Good for catching mistakes, too small to prove general accuracy.
  The Round 3 Accuracy Scorecard (FR-19) grows this to 40 real requests labelled by other people.
- The AI's answers vary a little between runs even at temperature 0, so one run is a sample, not a guarantee.
  The code checks (quotes exist, contacts masked, Missing never invented) hold on every run.
- Known disagreement: in “simple sa online store” the AI files “simple sa” under Style; the key says Features (scope).

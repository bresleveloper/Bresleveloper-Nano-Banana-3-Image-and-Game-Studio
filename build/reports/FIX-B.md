# FIX-B report (Sonnet, 15 Dec 2026): fixes B1, B3, B4, B8
D2R gate: n/a (Linux). Lock taken (after waiting for QA-A's groups) and released; static server pid 31714 stopped; no leftover process. logs/calls.jsonl = 14 lines. No git, no .env, no paid call.
B2 confirmed closed: `splitRetry` (main.js:499), `bringBack` (205, 569), `caps.previous` (192), `baseIds` (227-234) exist. B5-B7, B9 no change. B9: L3's retry proof uses the S5 fake, not an alpha-ignoring stub; the S3 retry proof (stub, alpha mode) asks 1 call.

## 1. Files changed
- app/js/nb3/pipeline.js: `splitPicture` returns `failedIdx` (next to `failed`); `quoteName` + `promptSheet` print names quoted, cleaned, cut to 60, empties skipped.
- app/js/main.js: `split` and `splitRetry` resolve `failedIdx`; `STOPPED_SPLIT_TOAST` used by both when the user stops.
- app/js/ui/dialog-split.js: `settle` marks rows from `failedIdx` (falls back to names only if a result has no `failedIdx`); header comment.
- app/js/ui/size.js: comment 0.045 -> 0.05.
- app/dev/io-test.js: stub knob `failDesc`; new B1 and B3 checks; old name assertions now expect quoted names. app/dev/ui-test.js: mock `split`/`splitRetry` return `failedIdx`.
- build/checks/S2-behaviour.mjs (M16b-d), S5-run.mjs (section 22; 10.16d and 21.15 expect quoted names).
- docs/NB3.md (prices line 179, failedIdx, quoted names, Stop sentence), docs/MAIN.md, docs/DESIGN.md (Stop toast words), docs/questions.md (question 8 for Ariel).

## 2. Proofs (fail before, pass after; same checks, run first against the unfixed code)
- B1 S3 test 19 (`B1 two parts named alike...`, `B1 failedIdx is an empty array...`): before FAIL (test 19 "11 checks", 2 failed), after pass. `B1 the retry by index asks for exactly one piece` passes before and after (`only` already took indexes).
- B1 S2 M16b/M16c/M16d (two rows with the same name, 2nd fails): before `Failed,Failed,Done,...`, price "2 calls, about $0.10", "Cutting out 0 of 2…"; after `Done,Failed,Done,Done,Done,Done`, "1 call, about $0.05", "Cutting out 0 of 1…".
- B3 S3 test 11 (6 B3 checks + the two old C/K line checks, which now expect `"Gull", "Boat"` etc.): before 7 failed checks; after test 11 passes (19 checks). Covers `"Moved 15%"`, `"Boat, 10% right"`, a name with a line break/tab, inner quotes, an 80-char name cut to 60, empty names (no `: .`, no `""`, no line when none is left), and the plan's regexes on the prompt with every quoted name removed.
- B4 S5 22.2 (22.1, 22.3, 22.4 pass before and after): before FAIL (toast was the old sentence); after pass. 22.1 rejects `Stopped.` no status after one part done; 22.3 no layers added, busy null; 22.4 spend grew.
- B8: docs/NB3.md line 179 and size.js line 3 now 0.05 / 0.07 / 0.135 (no check; text only).

## 3. Checks run (after the fixes) against L3.md
- syntax-check: 54 files, 0 failures. MATCH
- S3-run: 19 of 19 (19). MATCH
- S2-behaviour: all 330 passed (327 + 3 new, M16b-d). MATCH
- S2-real: 8 of 8 (8). MATCH. K1-key: 26 passed, 0 failed (26). MATCH. S5-sizes: 109 passed, 0 failed (109). MATCH
- S2-strings: exit 0; NOT FOUND list 14 (was 13): the new Stop sentence is in main.js, outside the ui folder the check reads, same as the old Stop sentence already listed. Nothing loosened.
- S5-run (full, last, after the final code change): 376 passed, 0 failed (371 + section 22). MATCH
- S6-run: not run (as told).

## 4. Figures updated
- io-test: C and K line assertions (names now quoted); S5 10.16d and 21.15 regexes (names now quoted). No count changed.

## 5. Rulings
- Ruling: the new Stop toast is also used by `splitRetry` (its Stop also drops what that run made) — same function, one wording — if wrong, one constant in main.js.
- Ruling: `failedIdx` indexes `parts` after the empty-name filter, as `only.parts` already did; the dialog's rows line up because it sends only named rows.
- Ruling: B3 cut is applied before the final trim, so a name never ends in a space inside its quotes.

## 6. Needs from the owner of ...
- docs/CONTRACT.md (not mine): lines 215-216, 244, 312: add `failedIdx: number[]` next to `failed: string[]` in the `split`/`splitRetry`/`splitPicture` result shapes.
- docs/PLAN.md untouched (not mine).

## 7. Failed / not done
Nothing failed in the final runs.

# FIX-B — fixes from the phase B review (Sonnet; one owner for every file below; runs after L3, nobody else is working)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, `build/jobs/PHASE-B.md`, the review `build/reports/B-review.md`, and the report
`build/reports/L3.md` (what L3 built on top of the reviewed commit). Fix B1, B3, B4, B8 as below. **Each fix gets a check that fails
before the fix and passes after** (write the check first, run it, see it fail, then fix); say for each which check and its line before
and after. B2 is closed by L3 (confirm from L3.md that `splitRetry`, `bringBack`, `caps.previous` and `baseIds` exist in `main.js`; if
not, report it and stop). B5, B6, B7, B9: no change (B9: if L3's retry proof does not use a stub that answers with alpha, say so).

## Files that are yours
`app/js/nb3/pipeline.js`, `app/js/main.js`, `app/js/ui/dialog-split.js`, `app/js/ui/size.js` (the comment only), `app/dev/io-test.js`,
`app/dev/ui-test.js`, `build/checks/S3-run.mjs`, `build/checks/S5-run.mjs`, `build/checks/S5-lib.mjs`, `build/checks/S2-behaviour.mjs`,
`build/checks/S2-strings.mjs` (only if it needs the new sentence), `docs/NB3.md`, `docs/MAIN.md`, `docs/DESIGN.md`, `docs/questions.md`.

## The fixes (decided by the orchestrator)
- **B1** Failed parts travel by index, not by name. `splitPicture` adds `failedIdx: number[]` (the indexes of `list` not made) next to
  `failed` (names, kept for the toast and the docs). `actions.split` and `actions.splitRetry` resolve `failedIdx` too. `dialog-split.js`
  `settle` marks rows Failed and builds `retryable` from `failedIdx` (or from each row's own last progress state), never by name.
  Proof (S2 with the mock, and S3 with the stub): two parts typed with the same name, one fails → exactly one row Failed, the retry
  asks for exactly one piece.
- **B3** In `promptSheet`, every layer name is printed in double quotes, with line breaks and tabs turned into spaces, inner double
  quotes turned into single quotes, trimmed, and cut to 60 characters; a layer whose name is empty after that is left out of the
  line (and a line with no names left is not written). S3 proof: a document whose moved layer is named `Moved 15%` and whose hidden
  layer is named `Boat, 10% right` and one more layer named with a line break: the prompt holds `"Moved 15%"` and `"Boat, 10% right"`
  in their lines, no line break inside a name, and the plan's old assertions (`/\d\s*%/`, direction words) hold on the prompt with every
  quoted name removed. An empty-named changed layer gives no `: .` and no empty quotes.
- **B4** The user's Stop during Split keeps the plan's rule (finished parts are discarded), but says so. The toast for a stopped split
  is: `Stopped. Parts already made were not kept, and the call that was running may still be charged.` Generate and Rebuild keep their
  own Stop toast. S5 proof through the fake (start a split, Stop after one part is done: that toast, no layers added, spend counted).
  Add to `docs/questions.md` a question for Ariel: "When you press Stop during a split, should the parts already made (and paid for)
  be kept? Default now: not kept." Update `docs/MAIN.md`/`DESIGN.md` where they list the toast words, and `S2-strings` if it needs them.
- **B8** `docs/NB3.md` (about line 179) and the comment in `app/js/ui/size.js` (line 3): the prices become 0.05 / 0.07 / 0.135.

## Checks (take the lock for runs; release when done)
`node build/tools/syntax-check.mjs`; then `S3-run`, `S2-behaviour`, `S2-strings`, `S2-real`, `K1-key`, `S5-sizes`, and `S5-run` (in the
background, once at the end; once more if you change code after it). Every number at or above `build/reports/L3.md`'s, 0 failures, plus
your new proofs. Do not run `S6-run` (the regression after you does). Report in COMMON's format; for each fix: file, check, line before
and after.

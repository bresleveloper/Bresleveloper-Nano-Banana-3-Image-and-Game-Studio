# REG-B — the full regression after phase B and FIX-B/C/D (Haiku: run exactly this; change no file except your outputs)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, `build/jobs/REG.md`. Do what REG.md says with job name `REG-B`
(lock `REG-B`, outputs `build/reports/REG-B-out/<script>.txt`, report `build/reports/REG-B.md`), running the same scripts the same way
as `build/reports/REG-A.md` did (start the static server on 4578 first, as LINUX.md says; stop it by its PID at the end).
The expected column is this table, not REG-A's:

| script | expected |
|---|---|
| F0-store.test.mjs | 15 passed |
| S5-store.test.mjs | 2 of 2 |
| H1-check.mjs | 145 passed, 0 failed |
| S3-run.mjs | 20 of 20 |
| S1-assert.mjs, S1-real.mjs, S1-edgeon.mjs | FAILURES 0 (each) |
| S2-behaviour.mjs | 347 passed |
| S2-real.mjs | 8 of 8 |
| S2-strings.mjs, S2-classes.mjs, S2-contrast.mjs, S2-yellow.mjs | exit 0 (each; S2-strings prints NOT FOUND 13: write the number) |
| S6-app.mjs | FAILURES 0 |
| P1-import.mjs | 13 passed |
| S5-sizes.mjs | 109 passed, 0 failed |
| K1-key.mjs | 26 passed, 0 failed |
| K2-subpath.mjs | 19 passed, 0 failed |
| SA-samples.mjs | 37 passed, 0 failed |
| S5-run.mjs (background) | 376 passed, 0 failed |
| S6-run.mjs (background, after S5-run; it takes about 18 minutes) | FAILURES 0 |

A row is MATCH when the output is at or above the expected number with 0 failures. A row that did not finish is "not run", never
MATCH. If a row is NO MATCH, run that one script once more and write both results; do nothing else about it.
Also: `node build/tools/syntax-check.mjs` (failures 0); `logs/calls.jsonl` line count (must be 14) and the number of files in
`exports/` (must be 0); `node build/tools/lock.mjs status` (FREE at the end); `ps` shows no chromium, static.mjs or server.js of yours.
Report facts only.

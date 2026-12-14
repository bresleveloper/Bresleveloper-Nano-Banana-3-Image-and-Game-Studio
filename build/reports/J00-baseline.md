# J00 — snapshot, helper tools, green baseline (14 Dec 2026)

Written by a Haiku (job `build/jobs/J00-baseline.md`); saved here by the main session because the worker's rules stop it from writing report files.
All 18 scripts of `docs/PLAN.md` section 2 MATCH their baseline, none failed, no retry was needed. NO MATCH: none.

Gate: `tasklist | findstr /i D2R` printed nothing, re-checked before each script (explorer.exe does show in tasklist, so the empty result is real).

| Script | Baseline | Last lines, trimmed | Exit | Sec | Result |
|---|---|---|---|---|---|
| F0-store.test.mjs | 12 passed | ok a new edit clears redo… / ok busy / spend / caps / 12 passed | 0 | 0.2 | MATCH |
| S5-store.test.mjs | 2 of 2 | ok a committed updateLayer… / ok a live gesture… / 2 of 2 passed | 0 | 0.3 | MATCH |
| H1-check.mjs | 101 passed, 0 failed | ok exports/ ends as it was found… / ok logs/calls.jsonl… / 101 passed, 0 failed | 0 | 6.5 | MATCH |
| S3-run.mjs | 18 of 18 | 3 screenshot paths (S3-keying/split/bleed); 18 of 18 pass | 0 | 12.9 | MATCH |
| S1-assert.mjs | FAILURES 0 | OK front-0.8-13layers… / OK front-1.0-13layers… / FAILURES: 0 | 0 | 63.5 | MATCH |
| S1-real.mjs | FAILURES 0 | got: none / want: no console.error… / FAILURES: 0 | 0 | 85.7 | MATCH |
| S1-edgeon.mjs | FAILURES 0 | got: none / want: none / FAILURES: 0 | 0 | 11.0 | MATCH |
| S2-behaviour.mjs | 217 of 217 | PASS J7b… / PASS Z… [0 errors] / all 217 checks passed | 0 | 106.9 | MATCH |
| S2-real.mjs | 8 of 8 | PASS R6… [14 -> 14] / server stopped, port 4584 free / all 8 checks passed | 0 | 13.3 | MATCH |
| S2-strings.mjs | exit 0 | "Rename " / "s quaternion for view angles, in the app" / "Turn the view around " | 0 | 0.2 | MATCH |
| S2-classes.mjs | exit 0 | code hygiene: clean / non-ASCII list (printed, not a fault) / required files missing: none | 0 | 0.2 | MATCH |
| S2-contrast.mjs | exit 0 | 4.88 AA text… / 15.30 AAA… / 5.61 AA text… | 0 | 0.2 | MATCH |
| S2-yellow.mjs | exit 0 | div.slider__thumb… / keyboard focus ring (Tab, Tab) / button.btn.btn--ghost outline… | 0 | 21.8 | MATCH |
| S6-run.mjs | FAILURES 0 | run took 1 s / exports/ none of mine… / FAILURES: 0; findings: server 0, stage 0 | 0 | 217.5 | MATCH |
| S6-app.mjs | FAILURES 0 | PASS zero console errors: 0 / exports/ files left… none / FAILURES: 0 | 0 | 11.1 | MATCH |
| P1-import.mjs | 13 passed | ok the title… 1.10:1 before, 12.03:1 now / ok every layer… / 13 passed, 0 failed | 0 | 3.6 | MATCH |
| S5-run.mjs | 308 passed, 0 failed | got: [] / want: [] / RESULT: 308 passed, 0 failed | 0 | 201.4 | MATCH |
| S5-sizes.mjs | 109 passed, 0 failed | got: 14 lines / want: 14 lines / RESULT (sizes): 109 passed, 0 failed | 0 | 53 | MATCH |

The differences are wording only, with equal counts ("FAILURES: 0" with a colon, "all 217 checks passed", "RESULT (sizes): 109 passed").
S5-run and S6-run ran in the background; their seconds are wall-clock from the wrapper.

## The two tools (`build/tools/`)
- `syntax-check.mjs`: `files checked: 49, failures: 0`, exit 0; no leftover `nb3-syntax-*` folder.
- `lock.mjs`: take T1 = LOCK TAKEN (0); take T2 --no-wait = LOCK HELD by T1 (3); status = HELD by T1 (0); release T2 = NOT YOURS (4);
  release T1 = LOCK RELEASED (0); status = FREE (0). The stale branch was not exercised. `release` and `beat` compare the whole owner
  name (so `J0` cannot release `J00`).

## Snapshot `build/baseline-14dec/` (MANIFEST.txt)
129 files, 3,624,972 bytes (the manifest itself not counted). `app` 64 files / 2,721,941 bytes and `docs` 8 files / 171,336 bytes match the
source. robocopy exit 1 on all four copies (files copied, success).

## Environment
node v24.18.0; Microsoft Windows 11 Pro build 26300. No script printed a Chrome version (the only browser string was WebGL "OpenGL ES 3.0 Chromium").

## After
`stop-all.ps1` exit 0: `files checked: 49, failures: 0`; `logs\calls.jsonl`: 14 lines, total $0.5878 (no paid call); `exports\`: 0 files;
static test server gone; lock released, `status` = FREE. No product file changed, no `.env` opened.
Outputs: `build/reports/J00-out/<script name>.txt`. The check scripts also wrote their own screenshots and transcripts into `build/checks`, as designed.

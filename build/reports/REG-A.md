# REG-A regression report (Linux container, 15 Dec 2026)

D2R gate: n/a (Linux). Static server on 4578: 200, pid 9696, stopped after the runs.

| script | expected | last line(s), trimmed | exit | seconds | match |
|---|---|---|---|---|---|
| F0-store.test.mjs | 13 passed | 13 passed | 0 | 0.038 | MATCH |
| S5-store.test.mjs | 2 of 2 | 2 of 2 passed | 0 | 0.045 | MATCH |
| H1-check.mjs | 145 passed, 0 failed | 145 passed, 0 failed | 0 | 4.248 | MATCH |
| S3-run.mjs | 18 of 18 | 18 of 18 pass (13 of 13 required) | 0 | 11.313 | MATCH |
| S1-assert.mjs | FAILURES 0 | FAILURES: 0 | 0 | 47.841 | MATCH |
| S1-real.mjs | FAILURES 0 | FAILURES: 0 | 0 | 98.881 | MATCH |
| S1-edgeon.mjs | FAILURES 0 | FAILURES: 0 | 0 | 45.263 | MATCH |
| S2-behaviour.mjs | 265 of 265 | all 265 checks passed | 0 | 115.305 | MATCH |
| S2-real.mjs | 8 of 8 | all 8 checks passed | 0 | 13.641 | MATCH |
| S2-strings.mjs | exit 0 | (no count printed; exit only) | 0 | 0.051 | MATCH |
| S2-classes.mjs | exit 0 | code hygiene: clean; required files missing: none | 0 | 0.062 | MATCH |
| S2-contrast.mjs | exit 0 | (no count printed; exit only) | 0 | 0.038 | MATCH |
| S2-yellow.mjs | exit 0 | keyboard focus ring line (no count printed) | 0 | 17.428 | MATCH |
| S6-app.mjs | FAILURES 0 | FAILURES: 0 | 0 | 21.938 | MATCH |
| P1-import.mjs | 13 passed | 13 passed, 0 failed | 0 | 3.017 | MATCH |
| S5-sizes.mjs | 109 passed, 0 failed | RESULT (sizes): 109 passed, 0 failed | 0 | 55.040 | MATCH |
| K1-key.mjs | 26 passed, 0 failed | RESULT: 26 passed, 0 failed | 0 | 8.902 | MATCH |
| K2-subpath.mjs | 14 passed, 0 failed | RESULT: 14 passed, 0 failed | 0 | 12.439 | MATCH |
| SA-samples.mjs | 37 passed, 0 failed | RESULT: 37 passed, 0 failed | 0 | 41.233 | MATCH |
| S5-run.mjs (background) | 329 passed, 0 failed | RESULT: 329 passed, 0 failed | 0 | 284.923 | MATCH |
| S6-run.mjs (background) | FAILURES 0 | FAILURES: 0; findings: server 0, stage 0 | 0 | 1077.939 | MATCH |

NO MATCH: none.

Notes:
- Timings are from the `time` output in each file. The Linux container is slower than the Windows baseline, which the job says is not a NO MATCH.
- During S3-run the agent proxy logged one refused connection to redirector.gvt1.com:443 (HTTP 403). The check still exited 0 with 18 of 18.

Step 1 (app/dev/io-test.js): both Edit replacements applied exactly once each.
syntax-check last line: `files checked: 54, failures: 0`

calls.jsonl lines: 14 (expected 14).
exports count: 0 (no files in exports/ after cleanup; no exports/s6-*.mp4 found to delete).
Lock: released; `node build/tools/lock.mjs status` prints FREE.
Leftover processes: none matching server.js, static.mjs or chrome after the static server was killed.

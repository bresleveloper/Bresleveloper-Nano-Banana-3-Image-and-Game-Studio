# REG-B regression report (Linux container, 15 Dec 2026)

D2R gate: n/a (Linux). Node v22.23.5. Static server on 4578: 200, pid 17943, killed after the runs. Lock REG-B taken and released; `lock.mjs status` prints FREE.
NB3_BROWSER not set; no "no Chrome or Edge found" message.

| script | expected | last line(s), trimmed | exit | seconds | match |
|---|---|---|---|---|---|
| F0-store.test.mjs | 15 passed | 15 passed | 0 | 0.053 | MATCH |
| S5-store.test.mjs | 2 of 2 | 2 of 2 passed | 0 | 0.063 | MATCH |
| H1-check.mjs | 145 passed, 0 failed | 145 passed, 0 failed | 0 | 3.980 | MATCH |
| S3-run.mjs | 20 of 20 | 20 of 20 pass (13 of 13 required) | 0 | 16.143 | MATCH |
| S1-assert.mjs | FAILURES 0 | FAILURES: 0 | 0 | 56.755 | MATCH |
| S1-real.mjs | FAILURES 0 | FAILURES: 0 | 0 | 103.231 | MATCH |
| S1-edgeon.mjs | FAILURES 0 | FAILURES: 0 | 0 | 52.077 | MATCH |
| S2-behaviour.mjs | 347 passed | all 347 checks passed | 0 | 188.001 | MATCH |
| S2-real.mjs | 8 of 8 | all 8 checks passed | 0 | 13.303 | MATCH |
| S2-strings.mjs | exit 0 (write NOT FOUND count) | NOT FOUND (13): 13 | 0 | 0.048 | MATCH |
| S2-classes.mjs | exit 0 | required files missing: none | 0 | 0.065 | MATCH |
| S2-contrast.mjs | exit 0 | (no count printed; last line is a contrast row) | 0 | 0.043 | MATCH |
| S2-yellow.mjs | exit 0 | keyboard focus ring line (no count printed) | 0 | 17.268 | MATCH |
| S6-app.mjs | FAILURES 0 | FAILURES: 0 | 0 | 21.005 | MATCH |
| P1-import.mjs | 13 passed | 13 passed, 0 failed | 0 | 3.464 | MATCH |
| S5-sizes.mjs | 109 passed, 0 failed | RESULT (sizes): 109 passed, 0 failed | 0 | 58.284 | MATCH |
| K1-key.mjs | 26 passed, 0 failed | RESULT: 26 passed, 0 failed | 0 | 9.276 | MATCH |
| K2-subpath.mjs | 19 passed, 0 failed | RESULT: 19 passed, 0 failed | 0 | 22.356 | MATCH |
| SA-samples.mjs | 37 passed, 0 failed | RESULT: 37 passed, 0 failed | 0 | 47.185 | MATCH |
| S5-run.mjs (background) | 376 passed, 0 failed | RESULT: 376 passed, 0 failed | 0 | 370 | MATCH |
| S6-run.mjs (background, after S5-run) | FAILURES 0 | FAILURES: 0; findings: server 0, stage 0 | 0 | 1132 | MATCH |

NO MATCH: none.

Other checks:
- `node build/tools/syntax-check.mjs`: `files checked: 54, failures: 0` (exit 0).
- `logs/calls.jsonl`: 14 lines (no paid call). Not printed: the sum of `cost` (not computed by this job).
- `exports/`: 0 files.
- `lock.mjs status`: FREE.
- Leftover processes: none (no server.js, static.mjs or chrome in `ps` after the static server was killed; S5-run and S6-run had finished).

Screenshots (last write time, Linux container clock):
- build/checks/S2-dlg-split*.png: 15 Dec 08:50 (7 files, newest S2-dlg-split.png 08:50)
- build/checks/S2-dlg-rebuild*.png: 15 Dec 08:50 (newest S2-dlg-rebuild-result.png 08:50)
- build/checks/S2-doc*.png: 15 Dec 08:50 (S2-doc.png, S2-doc-1280.png)
- build/checks/S1-front-1.0-13layers.png: 14 Dec 21:13 (not rewritten by this run)
- build/checks/S1-threeQuarter-0.6.png: 14 Dec 21:13 (not rewritten by this run)

Notes:
- During S2-behaviour the agent proxy logged 20 refused connections to redirector.gvt1.com:443 (HTTP 403). The check still exited 0 with 347 passed.
- Check scripts write screenshots into build/checks/ as they run; this is their normal behaviour, not an edit by this worker.
- Outputs: build/reports/REG-B-out/<script>.txt, S5-run.exit, S6-run.exit, syntax-check.txt.

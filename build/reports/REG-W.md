# REG-W regression report (Windows, keyless copy of one-main a1bd963, 21 Dec 2026)

Gates: D2R `tasklist | MSYS_NO_PATHCONV=1 findstr /i D2R` printed nothing (Phase 0, before Phase 2, before S6-run). Note: in Git Bash the form without `MSYS_NO_PATHCONV=1` fails, because `/i` is converted to a path. Ports 4577-4590 (`netstat ... | grep -i LISTENING`) printed nothing (Phase 0, before Phase 2). In the keyless copy `.env`, `../.env` and `../Claude Movies/.env` were all absent (Phase 1, run twice). HEAD a1bd963. OPENROUTER_API_KEY unset in the shell.
Node v24.18.0 (REG-B.md recorded v22.23.5). Static server on 4578: HTTP 200, PID 110580, stopped by stop-all. Lock REG-W taken (exit 0) and released.
Raw output: `C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/` (27 files). Each row's raw output is the file named after the script.

| script | command | expected | observed (last line, trimmed) | exit | seconds | match | raw output |
|---|---|---|---|---|---|---|---|
| F0-store.test.mjs | `node build/checks/F0-store.test.mjs` | 15 passed | 15 passed | 0 | 0.192 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/F0-store.test.mjs.txt |
| S5-store.test.mjs | `node build/checks/S5-store.test.mjs` | 2 of 2 | 2 of 2 passed | 0 | 0.181 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S5-store.test.mjs.txt |
| H1-check.mjs | `node build/checks/H1-check.mjs` | 145 passed, 0 failed | 145 passed, 0 failed | 0 | 5.552 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/H1-check.mjs.txt |
| S3-run.mjs | `node build/checks/S3-run.mjs` | 20 of 20 | summary line: 20 of 20 pass (the 13 required tests: 13 of 13) in 7622 ms. Keying 2048x2048: 95.1 / 120.5 / 120.8 ms. | 0 | 9.994 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S3-run.mjs.txt |
| S1-assert.mjs | `node build/checks/S1-assert.mjs` | FAILURES 0 | FAILURES: 0 | 0 | 39.935 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S1-assert.mjs.txt |
| S1-real.mjs | `node build/checks/S1-real.mjs` | FAILURES 0 | FAILURES: 0 | 0 | 83.396 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S1-real.mjs.txt |
| S1-edgeon.mjs | `node build/checks/S1-edgeon.mjs` | FAILURES 0 | FAILURES: 0 | 0 | 7.289 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S1-edgeon.mjs.txt |
| S2-behaviour.mjs | `node build/checks/S2-behaviour.mjs` | 347 passed | all 347 checks passed | 0 | 181.430 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S2-behaviour.mjs.txt |
| S2-real.mjs | `node build/checks/S2-real.mjs` | 8 of 8 | all 8 checks passed | 0 | 11.348 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S2-real.mjs.txt |
| S2-strings.mjs | `node build/checks/S2-strings.mjs` | exit 0 (write NOT FOUND count) | NOT FOUND (13): then 13 entries | 0 | 0.193 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S2-strings.mjs.txt |
| S2-classes.mjs | `node build/checks/S2-classes.mjs` | exit 0 | required files missing: none | 0 | 0.205 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S2-classes.mjs.txt |
| S2-contrast.mjs | `node build/checks/S2-contrast.mjs` | exit 0 | 5.61  AA text  Quiet ink on the darkroom stage  (#8A90A0) | 0 | 0.182 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S2-contrast.mjs.txt |
| S2-yellow.mjs | `node build/checks/S2-yellow.mjs` | exit 0 | button.btn.btn--ghost  outline solid 2px rgb(255, 210, 63)  shadow none | 0 | 19.379 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S2-yellow.mjs.txt |
| S6-app.mjs | `node build/checks/S6-app.mjs` | FAILURES 0 | FAILURES: 0 | 0 | 6.931 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S6-app.mjs.txt |
| P1-import.mjs | `node build/checks/P1-import.mjs` | 13 passed | 13 passed, 0 failed | 0 | 2.899 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/P1-import.mjs.txt |
| S5-sizes.mjs | `node build/checks/S5-sizes.mjs` | 109 passed, 0 failed | RESULT (sizes): 109 passed, 0 failed | 0 | 53.043 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S5-sizes.mjs.txt |
| K1-key.mjs | `node build/checks/K1-key.mjs` | 26 passed, 0 failed | RESULT: 8 passed, 1 failed | 1 | 5.985 | MISMATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/K1-key.mjs.txt |
| K2-subpath.mjs | `node build/checks/K2-subpath.mjs` | 19 passed, 0 failed | RESULT: 19 passed, 0 failed | 0 | 10.950 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/K2-subpath.mjs.txt |
| SA-samples.mjs | `node build/checks/SA-samples.mjs` | 37 passed, 0 failed | RESULT: 37 passed, 0 failed | 0 | 36.541 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/SA-samples.mjs.txt |
| S5-run.mjs (background) | `node build/checks/S5-run.mjs` | 376 passed, 0 failed | RESULT: 376 passed, 0 failed | 0 | not recorded | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S5-run.mjs.txt |
| S6-run.mjs (background, after S5-run) | `node build/checks/S6-run.mjs` | FAILURES 0 | FAILURES: 0; findings in other modules: server 0, stage 0 | 0 | 124 | MATCH | C:/Users/Ariel/AppData/Local/Temp/claude/5b17a38425a8b020/37b7b92b-2dab-4098-af72-361eb3bac8a2/scratchpad/reg-w-out/S6-run.mjs.txt |

MISMATCH rows: 1. K1-key.mjs, exact summary line: `RESULT: 8 passed, 1 failed` (exit 1; expected `26 passed, 0 failed`). Of the 26 expected, 18 assertions (the check() calls at lines 145-251 of K1-key.mjs) are not run, never passed.
Not-run rows: none. Rows MATCH: 20 of 21.

Notes:
- K1-key.mjs (exit 1). The exact item 8 line in `K1-key.mjs.txt`:
  `FAIL 8. the check ran to the end :: got "Error [ERR_UNSUPPORTED_ESM_URL_SCHEME]: Only URLs with a scheme in: file, data, and node are supported by the default ESM loader. On Windows, absolute paths must be valid file:// URLs. Received protocol 'c:'\n    at throwIfUnsupportedURLScheme (node:internal/modules/esm/load:193:11)\n    at defaultLoadSync (node:internal/modules/esm/load:146:3)\n    at #loadAndMaybeBlockOnLoaderThread (node:internal/modules/esm/loader:802:12)\n    at #loadSync (node:internal/modules/esm/loader:834:53)\n    at ModuleL"`
- Cause, read from the check (not edited): line 143 is `await import(path.join(ROOT, 'app', 'js', 'nb3', 'api.js') + '?k1off=' + Date.now())`, which passes a plain Windows path to `import()`. The throw is caught at lines 252-253, which write item 8.
- Not run: the 18 `check()` assertions at lines 145-251. They are "not run", never "passed".
- Ok: items 1-7 (the checks above line 135) and item 9, the calls.jsonl check at line 261: `ok 9. logs/calls.jsonl has the same number of lines as at the start (14 expected)`.
- Count: the 26 in REG-B.md is 7 + 18 + 1, because the catch item 8 is written only when the try block throws. This run: 8 passed (items 1-7 and 9) and 1 failed (item 8).
- K1-key was not re-run and not changed.
- MATCH rule: the same reading of the expected column as REG-B.md. `FAILURES 0` matches `FAILURES: 0`; `347 passed` matches `all 347 checks passed`; `8 of 8` matches `all 8 checks passed`. Observed text is given as printed.
- S6-run: the summary reads `findings in other modules:` where REG-B.md recorded `findings:`. Duration 124 s, where REG-B.md recorded 1132 s.
- S2-strings: the header `NOT FOUND (13):` is followed by 13 entries. The raw file also lists 90 further strings under a second heading, for a human to judge.

Other checks:
- `node build/tools/syntax-check.mjs`: `files checked: 54, failures: 0` (exit 0).
- `logs/calls.jsonl`: N0 = 14 before the checks; 14 after S6-run; 14 after stop-all. No paid call.
- stop-all (`powershell.exe -NoProfile -ExecutionPolicy Bypass -File "build\tools\stop-all.ps1"`, in the keyless copy, exit 0):
  - port 4578 -> pid 110580 node.exe build/tools/static.mjs 4578 -> stopped
  - listeners left on ports 4577-4590: 0
  - hidden Chromes left: 0
  - logs\calls.jsonl: 14 lines, total $0.5878 (expected: 14 lines, $0.5878)
  - exports\: 0 files (expected: 0)
  - sections 2 and 3 list server.js, start-studio.bat, build\reports\U1.md and build\reports\U2.md at 17:18:54. Git in the copy shows no content change to server.js, start-studio.bat, app/ or kavana/; that time is the checkout time.
- Keyless copy before removal: 128 modified tracked files in total: 127 under build/checks (screenshots and .txt outputs rewritten by the checks) and build/reports/STOP-STATE.txt (rewritten by stop-all). All of these were in the copy only, and the copy is removed below. No content change to app/, kavana/, server.js or start-studio.bat.
- Lock: REG-W taken, then released (`LOCK RELEASED`).

Phase 4 (fast-forward of main) was not run: a mismatch exists, so the main session decides.

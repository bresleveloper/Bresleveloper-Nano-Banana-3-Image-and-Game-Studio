# KEY-S report (15 Dec 2026, Sonnet)
D2R gate: n/a (Linux). Lock taken for every run, released at the end. Started processes (server, static, Chrome, fake upstream) all stopped; none left.

## 1. Files changed
- server.js: pickKey (exported), keysFor, scrubKeys covers page + .env key, scrubDeep (call-log response is scrubbed too), 400/503/401 sentences,
  /api/status +openrouterEnv +keyHeader, GET /api/key (in API table, not logged), test hooks NB3_OPENROUTER_BASE / NB3_LOG_FILE; exports { upstreamFailure, pickKey }.
- app/js/nb3/key.js (new, §3 exports), app/js/nb3/direct.js (new, §4; each copied piece names its server.js original), app/js/nb3/api.js
  (header, signal + 'Stopped.', getStatus mode decision, checkKey, mode(), direct routing, requestLog -> directLog).
- index.html (root, meta refresh to app/), .nojekyll (empty).
- build/checks/H1-check.mjs (+42 checks), build/checks/K1-key.mjs (new, 21 checks), build/tools/cdp.mjs (added `b.on(cdpEvent, fn)` helper only).
- docs/NB3.md (status row, /api/key row, new sentences, test-only env section), README.md (key paragraph). docs/KEY.md not changed.

## 2. Checks
- syntax-check: 54 files, failures 0 (count grew by my new files) MATCH
- H1-check: 143 passed, 0 failed (baseline 101 + 42 new) MATCH
- K1-key: RESULT 21 passed, 0 failed (new; includes calls.jsonl still 14 lines)
- S2-real: 8 of 8 passed, call log 14 -> 14 (baseline 8 of 8) MATCH
- S6-app: FAILURES 0, zero console errors 0 (baseline) MATCH
- S6-run: FAILURES 0, findings server 0 stage 0 (baseline) MATCH. First run hit my own 15 min background limit and was killed (not a failure); its
  leftover exports/s6-*.mp4 were deleted and it was rerun whole with a longer limit; the rerun is the figure above (about 17 min on 4 CPUs here vs 217 s on Windows).
- Not run (by the job): S5-run, S3-run, S2-behaviour.
- logs/calls.jsonl: 14 lines before and after every run. No request reached openrouter.ai (fake upstream on 127.0.0.1; CDP Fetch in the browser).

## 3. Updated expectations (old -> new)
- H1 SENTENCE.key401: `...Check OPENROUTER_API_KEY in Claude Movies\.env.` -> `OpenRouter refused the key (401). Check it with the Key button.`
- H1 require test: exports `upstreamFailure` -> `upstreamFailure,pickKey`.
- NB3.md no-key 503: `...Add OPENROUTER_API_KEY to Claude Movies\.env, then try again.` -> `No OpenRouter key. Add yours with the Key button in the top bar.`
- S5-lib.mjs still holds the old 401 sentence (line 276, S5 checks are not mine): needs update by its owner.

## 4. Rulings
- Ruling: NB3_OPENROUTER_BASE accepts only http://127.0.0.1 or http://localhost addresses (else ignored) — a stray variable can never send a key to another host — a test against a non-loopback fake would need the rule relaxed.
- Ruling: pickKey returns { key, source } (source 'page'|'env'|null) and throws the 400 itself — one place decides source for /api/key — none.
- Ruling: the call-log response is scrubbed of keys (scrubDeep) — KEY.md says the key is never written to calls.jsonl and an upstream message can echo it — log lines are unchanged otherwise.
- Ruling: /api/key upstream non-401/403 failures answer 502 `OpenRouter did not answer (N).`; an unreadable answer 502 `OpenRouter sent an answer the studio cannot read. Try again.` — KEY.md names only 401/502/504 — sentences may be reworded.
- Ruling: getStatus is sticky: no-server mode stays; server mode that later stops answering throws the server-down sentence (status 0) — avoids flipping to direct calls mid-session — a restarted server is seen again only on the next getStatus that answers.
- Ruling: direct-mode "could not reach" and "Stopped." rules: unreachable error has status 0 (the pipeline's isFatal stops a job on 0), no-key has 503; direct validation errors copy the server's 400 sentences.

## 5. Needs from the owner of ...
- build/checks/S5-lib.mjs (L1/S5 owner): line 276 expected 401 sentence is now `OpenRouter refused the key (401). Check it with the Key button.`; S5-run's fake /api/status may add openrouterEnv.
- docs/DESIGN.md line 177 (tip "No OpenRouter key in .env") is stale; KEY-UI's tip is in KEY.md section 1.

## 6. Exact sentence in no-server mode when OpenRouter cannot be reached
`The browser could not reach OpenRouter. Run the studio with node server.js and open http://localhost:4577.` (Error.status 0).
Env variables added: NB3_OPENROUTER_BASE, NB3_LOG_FILE (both test-only, read once at start, documented in docs/NB3.md). CORS from a page to openrouter.ai is unverified (container cannot reach it).
Failures: none. S2-real / S6-app did not fail in KEY-UI files, so no "blocked by KEY-UI".

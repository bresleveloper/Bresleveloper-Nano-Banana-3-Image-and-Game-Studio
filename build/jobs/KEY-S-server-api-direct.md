# KEY-S — the key in the page: server, api.js, key.js, no-server mode, static hosting (Sonnet, builds and proves)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, then **`docs/KEY.md` sections 2, 3, 4 and 7 (the law for this job)**, then
`docs/NB3.md` (the server spec) and `docs/PLAN.md` sections 0, 1 and feature F (only its `api.js` sentence).
Read `server.js` whole before you edit it, and `build/checks/H1-check.mjs` to see how the server is tested.

## Files that are yours (edit or create only these)
`server.js`, `app/js/nb3/api.js`, `app/js/nb3/key.js` (new), `app/js/nb3/direct.js` (new), `index.html` at the repository root (new),
`.nojekyll` at the root (new, empty), `build/checks/H1-check.mjs`, `build/checks/K1-key.mjs` (new), `docs/NB3.md`, `docs/KEY.md`
(only to correct a line that turned out wrong; say so), `README.md` (the key paragraph only).
NOT `app/js/main.js`, `app/js/store.js`, `app/js/nb3/pipeline.js`, `app/js/ui/*`, `app/css/*`, `app/dev/*`, the S2/S3/S5 checks:
other workers own them and are editing some of them right now (L1: store.js, pipeline.js, S3/S5 checks; U1: ui, css, S2 checks).
`main.js` will call your exports later (job L4): build exactly the exports `docs/KEY.md` §3 names.

## Do
1. **Server** (`docs/KEY.md` §2): `pickKey`, the 400 for a malformed header, the new 503 and 401 sentences, `scrubKeys` covering the
   page key, `/api/status` fields, `GET /api/key` (add it to the `API` table). Test hooks, read once at start, documented in
   `docs/NB3.md` as test-only: `NB3_OPENROUTER_BASE` (default `https://openrouter.ai/api/v1`; the images, chat and key URLs are built
   from it) and `NB3_LOG_FILE` (default `logs/calls.jsonl`). Keep every existing sentence that a check expects unless KEY.md
   replaces it; update those checks' expected strings and list each old → new.
2. **`app/js/nb3/key.js`** exactly as §3. **`api.js`**: the header, `signal` + `Stopped.` (feature F's api half: job L2 will rely on
   it and no longer owns api.js), `getStatus` with the mode decision, `checkKey`, `mode()`. Keep every existing export and its shape.
3. **`app/js/nb3/direct.js`** as §4. Copy the server's payload and prompt code; name the server function each piece mirrors.
4. **Root `index.html` and `.nojekyll`** as §7.
5. **Proofs.** No test may reach openrouter.ai, post to the real paid routes with a real upstream, or change `logs/calls.jsonl`
   (it must stay 14 lines): use a fake upstream on 127.0.0.1 (a tiny `http.createServer` inside the check) with
   `NB3_OPENROUTER_BASE`, and `NB3_LOG_FILE` pointing at a temp file.
   - `H1-check.mjs`, in its own style: status fields; a malformed header → 400 with the sentence; no key at all → 503 with the
     sentence and no upstream request; a header key reaches the fake upstream as `Authorization: Bearer <key>` for `/api/image`,
     `/api/detect` and `/api/key`; with `.env` absent the header key is used (you cannot create a `.env`: never do; test the
     precedence only through `pickKey` if you export it for tests, the way `upstreamFailure` is exported); a fake upstream 401 →
     401 with the sentence and the key nowhere in the answer; the temp log file never contains the key; `/api/key` maps
     `data` to the §2 shape and is not written to the log; Origin and Host guard still refuse `/api/key`.
   - `build/checks/K1-key.mjs` (new, hidden Chrome through `build/tools/cdp.mjs`, numbered checks, prints `RESULT: n passed, m failed`,
     exit 1 on any failure):
     server mode (real `server.js` on its own port with the two test hooks, fake upstream) — `getStatus().direct === false`;
     with a stored key, `requestImage` sends `X-OpenRouter-Key` and the fake upstream sees `Bearer <key>`; `checkKey()` answers the
     §2 shape; an already-aborted signal and an abort during a slow fake answer both reject `Stopped.` with no `status`;
     no-server mode (`node build/tools/static.mjs` on its own port, page `app/index.html?nointro=1`) — `getStatus().direct === true`
     and no error toast is shown; with no key, `requestImage` rejects with the no-key sentence and the browser makes NO request to
     openrouter.ai (count them with CDP `Network` or `Fetch` events); with a stored key, intercept every `https://openrouter.ai/*`
     request with CDP `Fetch.enable` + `Fetch.fulfillRequest` BEFORE the call: the request carries `Authorization: Bearer <key>`,
     its body has the server's payload fields, the answer comes back in the server's shape, and one entry lands in
     `localStorage['nb3.directLog']`; `requestLog()` reads it; a request failed with `Fetch.failRequest` → the "could not reach"
     sentence. Import the modules in the page with `import('./js/nb3/api.js')` through `Runtime.evaluate` (awaitPromise).
     Read how `cdp.mjs` exposes raw CDP commands before writing; if it has no way to send one, add a small exported helper there
     (`build/tools/cdp.mjs` is then yours too, for that helper only: list it).

## Checks (take the lock for runs; release it when done)
`node build/tools/syntax-check.mjs` (failures 0; the count grows by your new files), `H1-check` (baseline 101 passed + yours, 0 failed),
`K1-key` (all pass), `S2-real` and `S6-app` (they load the real app: their baseline numbers, 0 failures), `S6-run` (FAILURES 0).
Do NOT run S5-run, S3-run, S2-behaviour: other workers are changing their files. Report in COMMON's format, plus: the exact
sentence the page shows in no-server mode when OpenRouter cannot be reached, and every env variable you added.

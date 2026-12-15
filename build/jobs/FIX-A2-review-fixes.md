# FIX-A2 — fixes from the phase A review (Sonnet; one owner for every file below, nobody else is working)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, `docs/KEY.md`, `docs/SAMPLES.md`, and the review `build/reports/A-review.md`.
Fix A1, A2, A3, A4, A5, A6, A8, A9, A11 as below. A7 and A10: no change. **Each fix gets a check that fails before the fix and passes
after** (write the check first, run it, see it fail, then fix): say for each which check and its before/after line.

## Files that are yours
`app/js/nb3/api.js`, `app/js/nb3/direct.js`, `app/js/nb3/key.js`, `server.js`, `app/js/main.js`, `app/js/ui/dialog-key.js`,
`app/js/ui/dialog-samples.js`, `app/js/ui/topbar.js`, `app/js/ui/overlays.js`, `app/dev/ui-test.js`, `build/checks/H1-check.mjs`,
`build/checks/K1-key.mjs`, `build/checks/K2-subpath.mjs` (new), `build/checks/SA-samples.mjs`, `build/checks/S2-*.mjs`,
`build/checks/S5-run.mjs`, `build/checks/S5-lib.mjs`, `docs/KEY.md`, `docs/SAMPLES.md`, `docs/DESIGN.md`.

## The fixes (decided by the orchestrator)
- **A1** `getStatus` probes the studio server with a URL relative to the page (`new URL('api/status', document.baseURI)` or
  `'./api/status'`), so a copy under `https://user.github.io/Repo/app/` asks `/Repo/app/api/status`. Leave every other `/api/*` call as
  it is (server mode serves the app at `/`, and the S5 fakes match those URLs). Read `S5-lib.mjs` first: if its fake of `/api/status`
  matches the exact string, make it match both forms. New check `K2-subpath.mjs` (hidden Chrome; a tiny static server inside the check
  that serves the repository root under `/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/` and answers every other path with an HTML
  404 page, like GitHub Pages; port of your choice): opening `/<repo>/` follows the root `index.html` to `app/`, the studio boots
  (`document.body.dataset.ready === '1'`), `caps.direct === true`, the Samples dialog opens and every sample opens with its layer count,
  and there is no console error other than that host's 404 for the status probe. Also: a fake server at the host root that answers
  `/api/status` with `{ "version": 2 }` must NOT flip the sub-path page to server mode (proves A1).
- **A2** The no-server line of the key dialog becomes: `For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.`
  Update `docs/KEY.md` §6, `DESIGN.md` if it lists the words, `S2-strings`, the mock and the S2 proof.
- **A3** Mode decision: when the page's host is `localhost` or `127.0.0.1` and the first probe fails, probe once more after 800 ms
  before choosing no-server mode. Off localhost, one probe. Prove it in K1 (a server that fails the first status request).
- **A4** `server.js`: scrub before slicing in the call-log response. **A5** scrub the logged `request` payload too (a key typed into a
  prompt must not reach `calls.jsonl`). H1 proofs with the fake upstream and the temp log (`NB3_LOG_FILE`).
- **A6** `direct.js`: the fetch gets a controller that aborts when the caller's `signal` aborts (no `AbortSignal.any` needed); a
  stopped call rejects `Stopped.` (no status) and writes a log entry with `ok: false`. K1 proof: abort during a slow intercepted answer
  → `Stopped.`, the CDP-intercepted request is cancelled, one `ok:false` log entry.
- **A8** While `store.state.busy` is set: `actions.openSample` does nothing but toast `Wait for the running job to finish.` (kind info),
  the Samples cards and the empty-state `Open a sample` button are disabled, and the top bar's `Samples…` item is disabled.
  S2 proof (mock busy) and S5 proof (real app: start a slow faked Generate, try to open a sample: the document is unchanged).
- **A9** `main.js`: `browserKey = looksLikeKey(getKey())` everywhere it is computed. S5 proof: a malformed value written straight into
  `localStorage['nb3.openrouterKey']` before boot leaves Generate disabled.
- **A11** `SA-samples.mjs`: anchor its console-error filter to the status probe the way `S5-run.mjs` does.

## Checks (take the lock for runs, release when done)
`node build/tools/syntax-check.mjs`; then `H1-check`, `K1-key`, `K2-subpath`, `SA-samples`, `S2-behaviour`, `S2-strings`, `S2-real`,
`S5-run` (in the background, once at the end; once more if you change code after it). Every number at or above `build/reports/KEY-S.md`,
`KEY-UI.md`, `SAMPLES.md` (H1 143, K1 21, SA 37, S2-behaviour 258, S5-run 325), 0 failures, plus your new proofs.
Report in COMMON's format; for each fix: file, the check, its line before and after.

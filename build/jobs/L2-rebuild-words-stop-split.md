# L2 — the Rebuild words, Stop in Generate and Rebuild, a split that keeps paid work (Sonnet, logic side)

First read `build/jobs/COMMON.md` (rules, the lock, the report format), then `docs/PLAN.md` section 3: features **C** (parts C1
and C2 only), **F** (the logic half: `api.js`, `pipeline.js`, `main.js`) and **H** (parts H1 and H2 only). Also `docs/NB3.md`
§3.2 items 9–13 and the block "Amendment, 14 Dec, after the real test" in §3.3, and `docs/MAIN.md` §2 and the rows `generate`,
`split`, `rebuild` in §3. The plan holds the code for C1 and H1: use it, but read the real functions first, because line
numbers in the plan are a little off (search by function name). The interface half of C, F and H is built by another worker
(U2) in parallel: do not touch `app/js/ui/*`, `app/css/*`, `app/dev/*` or any `S2-*` check.

## Files that are yours (edit only these)
`app/js/nb3/pipeline.js`, `app/js/main.js`, `app/js/store.js` (only if you need a new store function),
`build/checks/S3-run.mjs`, `build/checks/S5-run.mjs`, `build/checks/S5-lib.mjs`, `build/checks/S5-sizes.mjs`,
`docs/NB3.md`, `docs/MAIN.md`, `docs/CONTRACT.md`.
15 Dec: `app/js/nb3/api.js` is no longer yours: job KEY-S already made `requestImage` take `signal` and reject `Stopped.` (no `status`) — read it, use it; anything missing goes to "Needs from the owner of api.js". `api.js` also adds the `X-OpenRouter-Key` header (`docs/KEY.md`).
Earlier work already in the files (do not undo it): the lens is 16, `PRICE` is `{ '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 }`,
`nameFromPrompt` and `tidyPartNames` exist, the store's default `caps` holds `previous: null`, the Rebuild dialog (U1) already calls
`actions.rebuild({ extra, size, signal })` and reads `actions.changeSheet()` as an array of `{ id, name, what }`.

## The contract with the interface worker (U2); build exactly this
- `actions.generate({ prompt, aspect, size, signal })` and `actions.rebuild({ extra, size, signal })` take an `AbortSignal`.
  When the user stops, the promise rejects with an `Error` whose message is exactly `Stopped.` and which has no `status`.
  `main.js` then shows the toast `Stopped. The call that was running may still be charged.` (not a red error toast) and
  re-throws the error so the dialog can go back to its form. A stopped Generate or Rebuild changes nothing in the document.
- `actions.split({ parts, size, cutout, onProgress, signal })` resolves `{ layers: n, cost, failed, plateFailed, stopped }`:
  `failed` = array of the names of the parts that were not made, `plateFailed` = boolean, `stopped` = the sentence of a fatal
  stop (for example the 402 sentence) or `null`. The toast: `Split into {n} layers · {cost}` plus ` · {k} failed` when
  `k = failed.length + (plateFailed ? 1 : 0)` is above 0. The user's own Stop still rejects with `Stopped.` and discards.
- `onProgress` events: `{ part: <index>|'background', state: 'waiting'|'working'|'done'|'failed'|'stopped', error? }` and
  `{ spent }` (the same events as feature H1 emits; `stopped` is the new state).

## Do
0. (15 Dec) `S5-run.mjs` check 10.12 still reads the old `#modalRoot textarea` of the Rebuild dialog; U1 replaced it with the read-only list `<ul class="changes">` (rows `.changes__row` with `.changes__name` and `.changes__what`). Rewrite 10.12 and anything after it in section 10 for the list (that section stopped at 10.12 in L1's run, so the rest of it has not run since: expect more to fix there). L1 left `S5-run` at 319 passed, 1 failed (`build/reports/L1.md`).
1. **C1 + C2** as the plan says. Keep `SCALE_TOLERANCE`, `pct`, `layerChanges`. `rebuildPicture({ doc, extra = '', size = '1K', signal })`.
2. **F, logic half** as the plan says (api.js `requestImage` takes `signal`; `generateDoc`, `rebuildPicture`, and `splitPicture`'s `ask`
   pass it on; main.js toast and re-throw).
3. **H1 + H2** as the plan says. Where the plan writes "…the sentence that is there now…" keep the failure sentence the code has today.
4. Tests, in the style of the file each belongs to (read how the existing ones stub the server first):
   - `S3-run.mjs`: test 11 rewritten for the array; the new `rebuildPrompt` test of feature C (exact assertions are in the plan);
     the H tests, counting the requests the stub receives (all six cases in the plan); a `Stopped.` test for `generateDoc` and
     `rebuildPicture` with an already-aborted signal and with an abort during a slow stub answer.
   - `S5-run.mjs`: through its fake, the body posted to `/api/image` by Rebuild carries the new prompt (starts with `Edit this
     picture.`, no `%`, no direction words); Stop during Generate and during Rebuild with a slow fake answer rejects with
     `Stopped.`, the busy state clears, the toast appears, the document is unchanged (call the actions directly with an
     `AbortController` if the dialog's Stop button is not there yet: U2 builds the button); section 16 (server failures) is
     updated as the plan says (after a mid-job 402 the two layers are in the document and the spend is counted).
   - Update any figure that changed only because of the new behaviour (old → new in the report). `S5-sizes` stays green.
5. Fix the doc lines in `NB3.md`, `MAIN.md`, `CONTRACT.md` that now differ from what you built (short edits, no rewriting).

## Checks (take the lock first, release it when done)
`node build/tools/syntax-check.mjs`; then one at a time: `S3-run`, `F0-store`, `S5-store`, `H1-check`, `S1-assert`, `S6-run`,
`P1-import`, `S5-sizes`, and **`S5-run` once at the end** (about 6 minutes, in the background). The interface worker is changing
dialogs while you run: if `S5-run` fails inside a dialog file you do not own (`ui/dialogs.js`, `ui/dialog-rebuild.js`,
`ui/dialog-split.js`, `ui/topbar.js`), run it once more after 10 minutes; if it still fails there, report the exact line as
"blocked by U2" and do not touch that file. A failure anywhere else is yours to fix. Every number is at or above its baseline
(`build/reports/J00-baseline.md` and `build/reports/L1.md`), with 0 failures, except the ones you added.

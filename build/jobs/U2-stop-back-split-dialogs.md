# U2 — Stop buttons, the way back to the last picture, the Split dialog when something fails or stops (Sonnet, interface side)

First read `build/jobs/COMMON.md` (rules, the lock, the report format), then `docs/PLAN.md` section 3: features **F** (the
interface half: `ui/dialogs.js`, `ui/dialog-rebuild.js`), **G** (the interface half: `ui/topbar.js`, `ui/icons.js`), **H** (part
H3 only) and **I** (the interface half: `ui/dialog-split.js`). Also `docs/DESIGN.md` section 6 (the Split part "When something
fails") and the block "After the real test (14 Dec amendments)" in section 8, and `docs/MAIN.md` section 2 and the rows
`generate`, `bringBack`, `split`, `splitRetry`, `rebuild` in section 3. You build and you look at your own screenshots.
The logic side (`app/js/main.js`, `app/js/nb3/*`, `app/js/store.js`, the `S3`/`S5` checks) is built by another worker in
parallel: do not touch it, and do not run `S5-run`, `S3-run`, `S1-*` or `S6-*`.

## Files that are yours (edit only these)
`app/js/ui/dialogs.js`, `app/js/ui/dialog-rebuild.js`, `app/js/ui/dialog-split.js`, `app/js/ui/topbar.js`, `app/js/ui/icons.js`,
`app/js/ui/toast.js` (only if a toast needs it), `app/css/app.css`, `app/css/tokens.css`, `app/dev/ui-test.js` and the other
`app/dev/*` pages the `S2-*` checks drive, every `build/checks/S2-*.mjs`, `docs/DESIGN.md`.
Earlier work already in the files: the Rebuild dialog shows the read-only "What changed" list and calls
`actions.rebuild({ extra, size, signal })`; the store's default `caps` holds `previous: null`; `PRICE` is
`{ '1K': 0.05, '2K': 0.07, '4K': 0.135 }` in the mock too.

## The contract with the logic worker (L2 and later L3); build to exactly this
- `actions.generate({ prompt, aspect, size, signal })`, `actions.rebuild({ extra, size, signal })`: an `AbortSignal`. When the user presses
  Stop the promise rejects with an `Error` whose message is `Stopped.` (no `status`). The logic side shows the toast; the dialog
  shows **no error banner** for `Stopped.` and returns to its form with everything the user typed.
- `actions.split({ parts, size, cutout, onProgress, signal })` resolves `{ layers: n, cost, failed, plateFailed, stopped }`
  (`failed`: array of part names not made; `plateFailed`: boolean; `stopped`: a sentence or `null`). It rejects only when nothing
  at all was made, or on the user's Stop (`Stopped.`). `onProgress` events: `{ part: <index>|'background', state:
  'waiting'|'working'|'done'|'failed'|'stopped', error? }` and `{ spent }`.
- `actions.splitRetry({ onProgress, signal })` resolves the same shape as `split`, rejects `Nothing to try again.` when there is nothing to retry.
- `actions.bringBack()` brings back the last saved picture. `store.state.caps.previous` is a non-empty string (the saved picture's
  name) while there is one to bring back, else `null`; read it through the store's `caps` event like the other caps.
The mock actions in `app/dev/ui-test.js` implement all of this (with delays you can abort) so that every state can be shown.

## Do
1. **F, interface half.** Generate dialog (`ui/dialogs.js`) and Rebuild dialog: while the call runs the dialog shows `Stop` instead
   of being locked; `Stop` aborts the signal; the dialog goes back to the form, nothing typed is lost, no error banner.
2. **G, interface half.** The small icon button after the document title (a picture frame with a counter-clockwise arrow),
   tip `Bring back the last picture`, calls `actions.bringBack()`; visible while `caps.previous` is a non-empty string; it also shows in
   the empty state. Add the icon to `ui/icons.js` in the style of the others.
3. **H3 + I, the Split dialog.** The fifth row state `Stopped` (grey). After `actions.split` resolves with `failed.length`, `plateFailed`
   or `stopped`: the list stays; when a part failed, the note `Failed parts are missing from the layers until they are cut out.`; when
   `stopped` is set, a banner with that sentence followed by `The finished parts were kept.`; button `Close`. In the partial-result
   state the primary button is `Try the failed parts again`, with the price line `{n} calls, about {cost}.` for exactly the pieces
   that will be asked again (pieces × `PRICE[size]`); it calls `actions.splitRetry`, shows progress on those rows and `Stop`, and can be
   pressed again; when nothing is left to retry the dialog closes. When `actions.split` rejects, the banner with `Close` and
   `Try again` stays as it is now.
4. Add to `S2-behaviour.mjs` (mock actions) the proofs the plan names: the typed prompt is still there after Stop (Generate and
   Rebuild); the way-back button appears and hides with `caps.previous` (also in the empty state); each new Split dialog state is
   shown (partial with a failed part, stopped by a fatal error, retry running, retry done and the dialog closes). `S2-strings` knows
   every new sentence. Look at screenshots of: Generate while running (with Stop), the Split dialog partial and stopped, the top
   bar with the way-back button at 1440×900 and 1280×720 (`build/checks/U2-*.png`) and say what you saw in the report.

## Checks (take the lock first, release it when done)
`node build/tools/syntax-check.mjs`, then one at a time: `S2-behaviour`, `S2-real`, `S2-strings`, `S2-classes`, `S2-contrast`,
`S2-yellow`. Every number is at or above its baseline (`build/reports/J00-baseline.md`, `build/reports/U1.md`) with 0 failures,
except the proofs you added. `S2-real` uses the real app: if it fails only because the logic side is still being built, say so
with the exact line.

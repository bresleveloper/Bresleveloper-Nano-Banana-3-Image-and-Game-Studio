# L3 — the way back, retry of failed parts, "added" layers, and the integration proofs (Sonnet, logic side, runs after L2 and U2)

First read `build/jobs/COMMON.md` (rules, the lock, the report format), then `docs/PLAN.md` section 3: features **G** (the logic half:
`main.js`), **I** (the logic half: `main.js`) and **K**; also `docs/MAIN.md` section 2 and the rows `bringBack`, `split`,
`splitRetry` in section 3. Then the reports of the earlier workers: `build/reports/L1.md`, `U1.md`, `L2.md`, `U2.md`
(what exists now, what they left for you under "Needs from the owner of ..."). The interface half already exists:
`ui/topbar.js` shows the way-back button from `state.caps.previous` and calls `actions.bringBack()`; `ui/dialog-split.js` shows the
partial-result state with the button `Try the failed parts again` and calls `actions.splitRetry({ onProgress, signal })`.
The real `actions` must now match what the interface calls. You are the integrator: you may read any file, and you may also edit
the interface files for a one-line mismatch with the contract below (list each such edit in the report); anything bigger goes to
"Needs from the owner of ...".

## Files that are yours (edit only these, besides the mismatch rule above)
`app/js/main.js`, `app/js/store.js`, `app/js/nb3/pipeline.js`, `app/js/io/persist.js` (only for K), `build/checks/S5-run.mjs`,
`build/checks/S5-lib.mjs`, `build/checks/S3-run.mjs`, `docs/MAIN.md`, `docs/CONTRACT.md`.

## Contract (the interface was built to exactly this)
- `actions.bringBack()`: brings back the last saved picture; the document in front becomes the saved one (so the button toggles).
  `store.state.caps.previous` = the saved picture's name while the `'previous'` slot is filled (set at start as well), else `null`;
  set it with `store.setCaps({ previous })`.
- `actions.splitRetry({ onProgress, signal })` resolves the same shape as `actions.split` (`{ layers, cost, failed, plateFailed,
  stopped }`) and rejects `Nothing to try again.` when there is no `lastSplit`, nothing failed, or none of its layer ids is still in the document.

## Do
1. **G, logic half** exactly as the plan says (`actions.bringBack` exported in `actions`, `caps.previous` kept up to date).
2. **I, logic half** exactly as the plan says (`lastSplit`, `actions.splitRetry`, the one-undo-step layer placement with
   `store.replaceLayers(array, { label: 'Add the missing parts' })`).
3. **K** exactly as the plan says: `doc.meta.baseIds`, set when a document takes the table (`replaceDocument`) and after a split replaces
   the layers; `splitRetry` adds its new ids; check that `baseIds` survives a saved session and a project export and import.
   Feature J (key colours) is NOT built: leave `keying.js` alone.
4. Proofs in `S5-run.mjs` (read its helpers first, in `S5-lib.mjs`):
   - G: Rebuild → Open the result → wait 6 s → the way-back button is there → click → the layered picture is back with its layers
     and moves → click again → the rebuilt one is back; the button hides when `caps.previous` is null.
   - I: 3 parts, the middle one fails → retry sends exactly 1 call and the new layer sits between the other two in the Layers panel;
     one undo removes it; a failed plate → retry sends 1 call and the background picture changes; retry after the document was
     replaced → `Nothing to try again.`
   - K: a layer added after the split is listed as `added` in the Rebuild list and in the prompt; `baseIds` survive reload.
   - Anything of features C, F, H that L2 left as "needs the dialog" and that the interface now makes possible (Stop button in
     Generate and Rebuild, the Split dialog's failed and stopped states): drive the dialogs, not only the actions.
5. Update the doc lines in `MAIN.md` and `CONTRACT.md` that now differ from the code.

## Checks (take the lock first, release it when done)
`node build/tools/syntax-check.mjs`; then one at a time the whole regression of `docs/PLAN.md` section 2, in the table's order, each
at or above its baseline (the new totals of L1, U1, L2, U2 are in their reports) with 0 failures; **`S5-run` at the end, and once more
if you changed anything after it**. If a check fails: find the cause; if it is a mismatch between the two halves, fix it in the logic
side (yours) or with the one-line rule above; if it is anything bigger, report the exact failing line and stop that item.

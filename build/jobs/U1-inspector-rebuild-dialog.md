# U1 — whole numbers in the inspector, the read-only "What changed" list, the new prices in the mock (Sonnet)

First read `build/jobs/COMMON.md` (rules, the lock, the report format), then `docs/PLAN.md` section 3, features **B** and **C3**
(only the interface half of C; the logic half is another worker's), and `docs/DESIGN.md` section 6 (the Rebuild bullet) and the
block "After the real test (14 Dec amendments)" in section 8. You build and you look at your own screenshots.

## Files that are yours (edit only these)
`app/js/ui/inspector.js`, `app/js/ui/dialog-rebuild.js`, `app/css/app.css`, `app/css/tokens.css`, `app/index.html` (only if a
new element needs it), `app/dev/ui-test.js` and the other `app/dev/*` pages the `S2-*` checks drive, every `build/checks/S2-*.mjs`,
`docs/DESIGN.md`. NOT `app/js/main.js`, `app/js/nb3/*`, `app/js/store.js` and NOT the `S3`/`S5` checks: other workers own them
(two of them are working in parallel with you: one changes `pipeline.js`, `store.js` and prices; later one builds `main.js`).

## Do
1. **B — the inspector** exactly as feature B says (Position X and Y two half-width fields; Depth its own row; Rotation fits `-180°`;
   below 1040 px each row's label sits above its fields). Add the new section to `S2-behaviour.mjs` that the plan names (worst
   case in every field at 1440×900, 1280×720, 1040×700: `scrollWidth <= clientWidth` for each field and the unit's box does not
   overlap the number's box). Look at one screenshot of the inspector with the worst case filled in (1440×900) and one at
   1040×700, save them as `build/checks/U1-inspector-1440.png` and `-1040.png`, and say what you saw.
2. **C3 — the Rebuild dialog** exactly as feature C3 says: the read-only list instead of the text field; the empty sentence;
   the grey line under the list; first focus on "Anything else?"; the Rebuild button calls `actions.rebuild({ extra, size, signal })`
   with no `sheet`. The contract with the logic worker, which builds the other half in parallel:
   - `actions.changeSheet()` returns an **array** of `{ id, name, what }` (empty array = nothing moved). Build to this shape only.
   - `actions.rebuild` receives `{ extra, size, signal }`. `signal` is an `AbortSignal` (feature F adds the Stop button later;
     do not build Stop now, but create the `AbortController` and pass its signal so that later work only adds the button).
   - The mock actions in `app/dev/ui-test.js` return the new array shape and record what `rebuild` received.
   Add to `S2-behaviour.mjs` the proofs that feature C names: 3 entries → 3 rows; 9 entries → the list scrolls and nothing leaves
   the dialog at 1280×720; a Hebrew name sits right to left; nothing in the list can be focused or typed into; the mock
   `rebuild` receives no `sheet`. `S2-strings` knows the two new sentences. Look at the dialog with 3 rows and with 9 rows
   (`build/checks/U1-rebuild-3.png`, `U1-rebuild-9.png`) and say what you saw.
3. **D, the interface half.** In `app/dev/ui-test.js` the mock `PRICE` becomes `{ '1K': 0.05, '2K': 0.07, '4K': 0.135 }`
   (the real `PRICE` in `pipeline.js` changes in parallel: do not edit it). Update every price an `S2-*` script expects
   (a 3-part split at 1K now reads `$0.20`). List each old → new.
4. **A, the mock half.** If the mock page's default lens (`fov: num('fov', 30)` in `app/dev/ui-test.js`) is shown or asserted by
   an `S2-*` check as the app's default, make it 16 like the real app; leave `fov` values that a check sets itself.

## Checks (take the lock first, release it when done)
`node build/tools/syntax-check.mjs`, then one at a time against the baseline in `build/reports/J00-baseline.md`:
`S2-behaviour`, `S2-real`, `S2-strings`, `S2-classes`, `S2-contrast`, `S2-yellow`. Do NOT run `S5-run`, `S3-run` or the
`S1`/`S6` scripts: the logic side is changing underneath you and an integration run comes later.
If `S2-real` fails only because the real app still gives the Rebuild dialog the old `changeSheet()` value (a string), that is
expected until the logic worker is done: say so in the report with the exact line, and do not work around it in the dialog.
Every `S2-behaviour` number is at or above 217 plus your new proofs, with 0 failures.

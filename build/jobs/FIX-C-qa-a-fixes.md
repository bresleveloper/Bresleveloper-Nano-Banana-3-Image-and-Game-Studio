# FIX-C — fixes from QA-A (Sonnet; starts after FIX-B is committed; one owner for every file below)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, `build/jobs/PHASE-B.md`, the report `build/reports/QA-A.md` (findings 1, 2, 3, 4,
11, 12), and `build/reports/FIX-B.md`. **Each fix gets a check that fails before the fix and passes after** (write the check, run it,
see it fail, fix, see it pass); say for each which check and its line before and after. QA-A's own scripts may serve as the "before"
proof (`QA-A-rot3` R8, `QA-A-edit` E3, `QA-A-files2` "hostile transforms", `QA-A-keys2` K9), but the lasting proof goes into the
regular checks named below, so the regression after you keeps it.

## Files that are yours
`app/js/ui/scrub.js`, `app/js/io/import.js`, `app/js/stage/labels.js`, `app/js/stage/stage.js` (the wheel guard only), `app/css/app.css`
(the name tag rule only), `app/dev/io-test.js`, `app/dev/ui-test.js`, `build/checks/S2-behaviour.mjs`, `build/checks/S3-run.mjs`,
`docs/DESIGN.md`, `docs/MAIN.md` (only where they describe what you change). Nothing else. QA-A's scripts: run them, do not edit them.

## The fixes (decided by the orchestrator)
- **C1 (QA-A 1 and 2)** `scrub.js` `parse()`: a typed number that is not finite (`Number('9'.repeat(400))` is `Infinity`) is refused
  like text with no number: the field goes back to the value it had and nothing is written to the store. Proof in S2 (group N):
  View X, View Y, View Z and Inspector Position X each get `9` x 400 + Enter; the field shows its old value, `store` holds the same
  number as before (finite), and the undo stack did not grow. Typed `1e3` style text is not part of this fix (the regex already reads
  only the digits before `e`); do not change that.
- **C2 (QA-A 3)** `import.js` `docFromProjectObject`: `t` is cleaned field by field from `T0` (in `model.js`): a field that is not a
  finite number takes T0's value; unknown keys are dropped; `opacity` is clamped to 0..1; `sx` and `sy` to the same range the
  inspector allows (find it in `inspector.js`/`store.js` and use those numbers, say which); `x`, `y`, `z` and the rotations are kept
  when finite (clamp them only if the store itself has a range for them; say what you found). The same function is used by the saved
  session (`persist.js`), so a hostile session is cleaned too: confirm by reading, and say so. Proof in S3 (io-test, a new test):
  project TEXT given to `docFromProjectText`, whose layer carries `"t": {"x": 1e999, "y": "abc", "z": 1e300, "opacity": 5, "sx": 0,
  "sy": -1, "rz": "9", "junk": 1}` (`JSON.parse` turns `1e999` into `Infinity`), opens, and the resulting `t` is exactly what the rule
  above gives (write the expected object in the test).
- **C3 (QA-A 4)** A very long layer name: the stage name tag (`.sheet-tag`, made in `labels.js`) shows at most one line and no wider than 240 px, cut with an ellipsis
  (CSS `max-width`, `overflow: hidden`, `text-overflow: ellipsis`, `white-space: nowrap`), and its `title` holds the full name. The
  stored name is not changed. Proof in S2: rename a layer to 100000 characters; its tag's `getBoundingClientRect().width` is at most
  240 and its height at most the height of a one-word tag + 1.
- **C4 (QA-A 11)** First try to reproduce: run `QA-A-keys2` and read K9's sequence. Both the Generate button and the action call the
  same `actions.showGenerate()`, and the modal has a full backdrop, so a wheel "on the canvas" means the backdrop was not there yet
  or not on top. If K9 reproduces: in `stage.js` the wheel handler (and only it) returns without doing anything while
  `document.body.classList.contains('has-modal')`; S2 proof: open Generate through the action, dispatch a wheel at the stage centre
  within the same frame and after 50 ms; zoom unchanged both times. If K9 does not reproduce in three runs: change nothing, write
  what you saw.
- **C5 (QA-A 12)** Run it to ground by reading only: in `QA-A-keys` K5, what was the selection, and was the layer locked, at the
  moment the key was sent? If the product did the right thing for that state, say so in one line; if it is a product fault, report
  it with a repeat recipe and do not fix it.

## Not fixed (orchestrator's ruling; do not touch)
QA-A 5 (SVG layers not bit-exact after a round trip, mean 0.2/255), 6 (layered SVG bakes a move into the box), 7 (a cut PNG opens
silently), 8 (an edit less than 800 ms before a reload is lost; `flushSave` already runs on `pagehide`), 9, 10.

## Checks (take the lock for runs; release when done)
`node build/tools/syntax-check.mjs`; then `S3-run`, `S2-behaviour`, `S2-strings`, `S2-classes`, `S2-contrast`, `S2-real`, `K1-key`,
`SA-samples`, `S6-app`, and `S5-run` (in the background, once at the end). Every number at or above `build/reports/FIX-B.md`'s,
0 failures, plus your new proofs. Do not run `S6-run` (REG-B does). Report in COMMON's format to `build/reports/FIX-C.md`.

# NB3 Studio v2 — the plan: everything that is left, in order

Written 14 Dec 2026 by the planning session, for whoever continues with a smaller model.
`..\HANDOFF.md` says where the build stands. This file is the work, step by step.

## How to use this file

- Do the steps in order. A step is finished only when its **Done when** list is true.
- The other files in `docs/` are the law for every detail: `CONTRACT.md` (shared shapes),
  `ENGINE.md` (the 3D stage), `DESIGN.md` (look, layout, words), `MAIN.md` (actions, video),
  `NB3.md` (server and model calls), `DEMO-ART.md`. A paragraph marked **14 Dec amendment**
  is decided but NOT built yet; step 2 builds them.
- Where this file and a 14 Dec amendment differ, **this file wins** (it was written last).
  Fix the doc line when you build the feature.
- Priorities: **P1** must be done. **P2** should be done. **P3** may be left out; if you
  leave one out, say so in the delivery note and in `docs/questions.md`.
- Change only the files a feature names. Never edit `_v1\`, `reference\`, the vendored
  three.js and font files, or `logs\calls.jsonl` by hand.

## 0. Rules that bind every worker

1. Never open, print or copy any `.env` file. The server reads the key by itself.
2. **No paid call without Ariel's word in his own message.** Paid = a POST to `/api/image`,
   `/api/detect` or `/api/svg-layers` on the real server. Every check uses the fakes that
   the check scripts already have. Step 8 is the only paid step.
3. Hidden processes only: the browser is `build/tools/cdp.mjs` (hidden Chrome), child
   processes are spawned with `windowsHide: true`. No visible browser, never Claude in
   Chrome, no Explorer windows. One command-heavy job at a time. Stop what you start:
   `powershell -NoProfile -ExecutionPolicy Bypass -File build\tools\stop-all.ps1` stops
   every studio server and hidden Chrome safely.
4. No graphics-heavy job while the game runs: `tasklist | findstr /i D2R` must print nothing.
5. Report facts and numbers. A check that could not run is "not run", never "passed".
6. The rules of `Claude Movies\CLAUDE.md` still apply; since the move of 14 Dec they are written in `CLAUDE.md` in this
   folder: the main session plans and chooses, a Haiku
   runs exact commands, a Sonnet does work that needs judgment (reading code, building a
   feature, looking at screenshots). Each feature below is one worker's job.
7. Keep the app loadable after every save. Save each file in one write.

## 1. The studio in one page

Start: `start-studio.bat`, or `node server.js` → http://localhost:4577.

| Path | What it is |
|---|---|
| `server.js` | Node built-ins only, CommonJS, 127.0.0.1:4577 (`NB3_PORT` changes it). Serves `app/`, the model routes, the video export, the call log. Reads the key itself. Refuses other Hosts and Origins. |
| `app/index.html`, `app/css/{tokens,app}.css`, `app/js/ui/*` | The interface. |
| `app/js/stage/*` | The 3D stage on three.js: `rig.js` (camera fit, view presets), `stage.js`, `sheets.js` (glass sheets, outline shader), `gizmo.js`, `navcube.js`, `labels.js`. |
| `app/js/main.js` | Boot, every action the interface calls, keyboard, session restore, debug URL words. |
| `app/js/store.js`, `app/js/model.js` | State with undo; the document and layer model. |
| `app/js/nb3/api.js`, `keying.js`, `pipeline.js` | Calls to the server; key-colour cut-out; generate, find parts, split, rebuild. |
| `app/js/io/*` | Import, export, saved session, raster helpers. |
| `app/js/video.js` | Records a camera move; the server makes the MP4 in `exports\`. |
| `app/demo/paper-theatre.svg` | The demo. Made by `build/checks/S4-gen.mjs`; never edit it by hand. |
| `app/dev/*` | Test pages the checks drive. |
| `build/tools/` | `cdp.mjs` hidden-Chrome driver, `static.mjs` static test server, `stop-all.ps1`. |
| `build/checks/`, `build/reports/` | Check scripts and screenshots; each builder's report. |

Facts a builder needs:
- No build step, no npm. Plain ES modules with an import map. `node --check` on a `.js`
  file of `app/` needs a copy named `.mjs` (see `stop-all.ps1`, part 4).
- The app is ready when `document.body.dataset.ready === '1'`.
- Debug URL words set a state at once, with no animation and no autosave:
  `?demo=1&stretch=0.6&rot=-14,-38,0&fov=16&zoom=1&select=2&tool=move&theme=dark&dialog=rebuild&menu=layer`.
- `doc.layers` is back to front: index 0 is the background, the last one is nearest.
- The slider: 0 to 60% pulls the sheets apart in depth, 60 to 100% slides every sheet to
  its own place on a wall (`ENGINE.md`). Rotation is a free trackball, nothing is clamped.

## 2. Step 1 — start the test tools and confirm the green baseline

The code is exactly as it was at the last full regression (`build\reports\STOP-STATE.txt`:
no product file was written after it). Confirm it before changing anything.

1. Start the static test server, hidden, and leave it running while you check:
   `node build/tools/static.mjs 4578` (it serves `app/` on http://127.0.0.1:4578).
2. Run these one at a time. The totals are the baseline of 14 Dec:

| Command | Baseline |
|---|---|
| `node build/checks/F0-store.test.mjs` | 12 passed |
| `node build/checks/S5-store.test.mjs` | 2 of 2 |
| `node build/checks/H1-check.mjs` | 101 passed, 0 failed |
| `node build/checks/S3-run.mjs` | 18 of 18 |
| `node build/checks/S1-assert.mjs` | FAILURES 0 |
| `node build/checks/S1-real.mjs` | FAILURES 0 |
| `node build/checks/S1-edgeon.mjs` | FAILURES 0 |
| `node build/checks/S2-behaviour.mjs` | 217 of 217 |
| `node build/checks/S2-real.mjs` | 8 of 8 |
| `node build/checks/S2-strings.mjs`, `S2-classes.mjs`, `S2-contrast.mjs`, `S2-yellow.mjs` | exit 0 |
| `node build/checks/S6-run.mjs` | FAILURES 0 |
| `node build/checks/S6-app.mjs` | FAILURES 0 |
| `node build/checks/P1-import.mjs` | 13 passed |
| `node build/checks/S5-run.mjs` (about 6 minutes) | 308 passed, 0 failed |
| `node build/checks/S5-sizes.mjs` | 109 passed, 0 failed |

Each script's first lines say what it needs. The reports in `build/reports/` say how each
check works (`S5.md` lines 160–170 for the S5 ones).

**Done when:** every row matches its baseline. If one does not, stop and find out why
before building anything: nothing should have changed.

## 3. Step 2 — build the 14 Dec amendments, one feature at a time

After each feature: run the checks it names, then `S5-run` and `S2-behaviour` once.
A number in a check that changed only because of the feature is updated, and listed in the
report. A check is never deleted or loosened to make it pass.

### A. The lens is 16°, not 30° (P1)

Why: at 30° the back sheets of an opened deck shrink to a fraction of the front ones. At
16° they stay close in size, like the reference picture (`build/checks/Q1-lens-grid.png`).

- `app/js/store.js` line 37: `fov: 30` → `fov: 16`.
- Search `app/js` for any other place that treats 30 as the lens default (a reset in
  `ui/dock.js`, a fallback in `main.js`) and make it 16. A saved session keeps its own lens.

**Done when:** a fresh start with no saved session shows 16 on the Lens slider (dock,
options button); `S1-*`, `S5-run`, `S5-sizes`, `S6-run` are green; one screenshot of the
demo as it opens is looked at and every sheet is inside the stage.

### B. The inspector shows whole numbers (P1)

Why: at 1440×900, Position X = 170 reads `17(px` — the unit covers the third digit
(`build/checks/SMOKE-shots/SMOKE-07b-rebuild-dialog-form.png`, bottom right). Real pictures
are 1000 to 4000 px wide.

- `app/js/ui/inspector.js`, `app/css/app.css`.
- Position row = X and Y only, two half-width fields (like Scale's W and H). `Depth` gets a
  row of its own with one field. Widen or stack the Rotation row if `-180°` does not fit.
- Below 1040 px window width, stack each row's label above its fields.

**Done when:** a new section of `S2-behaviour.mjs` fills every field with its worst case
(X and Y `-9999`, Depth `-9999`, each Rotation `-180`, Scale `1000`, Opacity `100`) at
1440×900, 1280×720 and 1040×700 and proves for each field that `scrollWidth <= clientWidth`
and that the unit's box does not overlap the number's box; one screenshot is looked at.

### C. Rebuild sends the right words, and "What changed" is read-only (P1)

Why: this is the one real fault of the paid test. The old words listed each move ("moved
15% to the right") and the model applied the move a second time: the boat came back 8.8%
of the width further right. The picture is the truth; the words must contain nothing that
can be applied. Full text: `NB3.md` §3.3, "Amendment, 14 Dec, after the real test".

**C1. `app/js/nb3/pipeline.js`** — replace `rebuildPrompt` and `changeSheet` (lines 108–178;
keep `SCALE_TOLERANCE`, `pct` and `layerChanges` as they are) with:

```js
function changedLayers(doc) {
  const base = doc.meta && Array.isArray(doc.meta.baseIds) ? doc.meta.baseIds : null;   // feature K
  const out = [];
  for (const layer of [...doc.layers].reverse()) {             // front layer first, like the Layers panel
    const added = !!base && !base.includes(layer.id);
    if (!layer.visible) { if (!added) out.push({ layer, kind: 'hidden', bits: [] }); continue; }
    const bits = layerChanges(layer, doc.frame);
    if (added) out.push({ layer, kind: 'added', bits });
    else if (bits.length) out.push({ layer, kind: 'changed', bits });
  }
  return out;
}

/** For the user's eyes only (the Rebuild dialog). Never sent to the model. */
export function changeSheet(doc) {
  return changedLayers(doc).map(({ layer, kind, bits }) => ({
    id: layer.id,
    name: layer.name,
    what: kind === 'hidden' ? 'hidden' : kind === 'added' ? 'added' : bits.join('; '),
  }));
}

/** For the model: names only. No directions, no amounts. */
export function promptSheet(doc) {
  const all = changedLayers(doc);
  const isFade = (b) => b.startsWith('faded to');
  const pick = (test) => all.filter(test).map((c) => c.layer.name).join(', ');
  const placed = pick((c) => c.kind === 'changed' && c.bits.some((b) => !isFade(b)));
  const added = pick((c) => c.kind === 'added');
  const gone = pick((c) => c.kind === 'hidden');
  const faded = pick((c) => c.kind !== 'hidden' && c.bits.some(isFade));
  const lines = [];
  if (placed) lines.push(`Parts placed by hand — they are already at their final place, size and angle; leave them exactly there and only blend them in: ${placed}.`);
  if (added) lines.push(`Parts added by hand — they belong in the picture exactly where they are; blend them in: ${added}.`);
  if (gone) lines.push(`Parts taken out — they are already gone; do not bring them back: ${gone}.`);
  if (faded) lines.push(`Parts made partly see-through on purpose — keep them see-through: ${faded}.`);
  return lines.join('\n');
}

export function rebuildPrompt(doc, extra) {
  const lines = [
    'Edit this picture. It is a finished composition: keep every part exactly where it is now, at the same size and angle, in the same colours and style. Do not move, resize, turn, add or remove anything.',
    'Some parts were placed by hand, so they can look cut out or pasted on, and the places they came from can look patched. Fix only that: blend their edges into the scene, give them the shadows and light of the scene, and repaint patched areas so the background continues naturally.',
  ];
  const sheet = doc ? promptSheet(doc) : '';
  if (sheet) lines.push(sheet);
  if (tidy(extra)) lines.push('Also: ' + tidy(extra));
  return lines.join('\n');
}
```

In `rebuildPicture` (line 479): the options become `{ doc, extra = '', size = '1K', signal }`
and the call becomes `prompt: rebuildPrompt(doc, extra), …, purpose: 'rebuild', signal`.

**C2. `app/js/main.js`** — the `rebuild` action takes `{ extra, size, signal }` and calls
`rebuildPicture(flat, { doc: store.state.doc, extra, size, signal })`. `actions.changeSheet()`
keeps returning `pipeline.changeSheet(store.state.doc)`, which is now an array.

**C3. `app/js/ui/dialog-rebuild.js`, `app/css/app.css`** — "What changed" is no longer a
text field (`DESIGN.md` §6, the Rebuild bullet):
- One row per entry of `actions.changeSheet()`: the name (`--c-text`, `dir="auto"`, one
  line, ellipsis) and `what` (`--c-text-2`, wraps). Plain text: no field border, no focus
  ring, no caret, not in the tab order. More than five rows scroll inside 168 px.
- Empty array → `Nothing has moved yet. Rebuild will only redraw the picture.`
- Under the list, in `--c-text-3`: `Nano Banana 3 gets this picture and is told to keep every part where it is.`
- First focus goes to "Anything else?". The Rebuild button calls
  `actions.rebuild({ extra, size, signal })` — no `sheet`.
- The mock actions of `app/dev/ui-test.js` return the new array shape.

**Done when:**
- `S3-run.mjs` test 11 is rewritten for the array, and a new test builds a document with
  one moved, one rotated, one hidden and one faded layer (names without the words below)
  and proves that `rebuildPrompt(doc, '')`: starts with `Edit this picture.`; does not
  contain `Redraw`; matches neither `/\d\s*%/` nor
  `/\b(moved|rotated|scaled|right|left|up|down)\b/`; names each changed layer in the right
  line and no unchanged layer; and for an unchanged document has exactly two lines.
- `S5-run` proves through its fake that the body posted to `/api/image` by Rebuild carries
  that prompt.
- `S2-behaviour` proves: 3 entries → 3 rows; 9 entries → the list scrolls and nothing
  leaves the dialog at 1280×720; a Hebrew name sits right to left; nothing in the list can
  be focused or typed into; the mock `rebuild` receives no `sheet`.
- `S2-strings` knows the new sentence. The dialog with 3 rows and with 9 rows is looked at.

### D. Prices match the real bill (P1)

- `app/js/nb3/pipeline.js` line 15:
  `export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };`
- Update every price a check expects (a 3-part split at 1K now reads `$0.20`).

**Done when:** `S2-behaviour`, `S5-run`, `S5-sizes` are green with the new figures.

### E. Tidy names (P1)

Why: a generated picture was named `A flat paper-cut illustration: a`, and found parts came
back in lower case (`red sailboat`) next to the demo's `Title`, `Birds`.

`app/js/nb3/pipeline.js`:

```js
const JOINING = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'at', 'with', 'and', 'to', 'for', 'by', 'under', 'over', 'from']);

export function nameFromPrompt(prompt) {
  const text = tidy(prompt);
  if (!text) return 'Picture';
  let words = text.split(/[.:;,!?—\n]/)[0].trim().split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 6) words = text.replace(/[.:;,!?—]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 5);
  while (words.length > 1 && JOINING.has(words[words.length - 1].toLowerCase())) words.pop();
  let name = words.join(' ');
  if (name.length > 40) { name = name.slice(0, 40); const cut = name.lastIndexOf(' '); if (cut > 0) name = name.slice(0, cut); }
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Picture';
}
```

- `generateDoc` names the document with `nameFromPrompt(prompt)`.
- `detectParts` tidies each name it returns: trim, single spaces, first letter upper case
  when it is a lower-case Latin letter, at most 40 characters cut at a word, and unique
  inside the list (`Cloud`, `Cloud 2`).

**Done when:** a new `S3-run` test passes this table —
`A flat paper-cut illustration: a lighthouse` → `A flat paper-cut illustration` ·
`red boat` → `Red boat` · `A cat, sitting on the` → `A cat` · `Sun.` → `Sun` ·
empty → `Picture` · `סירה אדומה בים` → unchanged — and a detect answer of
`red sailboat`, `cloud`, `cloud` gives `Red sailboat`, `Cloud`, `Cloud 2`.

### F. Stop works in Generate and Rebuild (P2)

Why: a slow call locks the dialog for minutes; only Split had Stop.

- `app/js/nb3/api.js`: `requestImage` takes `signal` and gives it to `fetch`. When the
  fetch fails and `signal.aborted` is true, throw `new Error('Stopped.')` with no `status`.
- `pipeline.js`: `generateDoc({ prompt, aspect, size, signal })` and `rebuildPicture` pass
  it on; inside `splitPicture`, `ask` passes the run's `signal` too.
- `main.js`: `generate` and `rebuild` take `signal`. A `Stopped.` error is not shown as a
  red error: the toast is `Stopped. The call that was running may still be charged.` The
  error is still re-thrown so the dialog can go back to its form.
- `ui/dialogs.js` (Generate) and `ui/dialog-rebuild.js`: while the call runs the dialog
  shows `Stop` instead of being locked. `Stop` aborts the signal; the dialog returns to the
  form with everything the user typed, and shows no error banner.

**Done when:** `S5-run` proves through its fake (a slow answer): Stop during Generate and
during Rebuild rejects with `Stopped.`, the busy state clears, the toast appears, the
document is unchanged; `S2-behaviour` proves the typed prompt is still there after Stop.

### G. A permanent way back to the last picture (P2)

Why: after "Open the result" the layered picture is saved, but the only way back was a
toast that disappears after 4 seconds.

- `main.js`: `actions.bringBack()` does what the toast's `Bring back the last picture`
  action does (`MAIN.md` §2, `replaceDocument`). Keep `store.state.caps.previous` = the
  saved picture's name whenever the `'previous'` slot is filled (also at start), else
  `null`. Use the store's existing way of setting `caps`; add `previous: null` to its
  default.
- `ui/topbar.js`, `ui/icons.js`: while `caps.previous` is a non-empty string, a small icon
  button right after the document title (a picture frame with a counter-clockwise arrow),
  tip `Bring back the last picture` → `actions.bringBack()`. It also shows in the empty
  state.

**Done when:** `S5-run` proves: Rebuild → Open the result → wait 6 s → the button is there
→ click → the layered picture is back with its layers and moves; click again → the rebuilt
one is back. `S2-behaviour` proves it appears and hides with `caps.previous`.

### H. A split never throws away paid work (P2)

Why: three parts in flight each wasted a call when transparency was ignored, and a 402 in
the middle discarded cut-outs that were already paid for. Rules: `NB3.md` §3.2 items 9–13.

**H1. `app/js/nb3/pipeline.js`, `splitPicture`** (line 317):

1. Options gain `only`. After `list` is built:
```js
  const wantParts = only
    ? [...new Set((only.parts || []).filter((i) => Number.isInteger(i) && i >= 0 && i < list.length))]
    : list.map((_, i) => i);
  const wantPlate = only ? !!only.plate : true;
  if (only && !wantParts.length && !wantPlate) throw new Error('Nothing to try again.');
```
2. In `ask`, add `signal` to the `requestImage` arguments.
3. In `runPart` and in `runPlate`: in the `catch`, put `if (signal && signal.aborted) break;`
   before the `isFatal` line. Replace what follows the loop with:
```js
    if (stopped()) { emit({ part: i, state: 'stopped' }); return null; }        // runPlate: part: 'background'
    emit({ part: i, state: 'failed', error: (last && last.message) || '…the sentence that is there now…' });
    return null;
```
   `runPlate` no longer returns `originalAsBackground()` itself. Declare
   `let plateReal = false;` above it and set `plateReal = true;` just before its
   `emit({ part: 'background', state: 'done' })`.
4. Replace everything from `list.forEach((_, i) => emit(…'waiting'…` to the end of the
   function with:
```js
  wantParts.forEach((i) => emit({ part: i, state: 'waiting' }));
  if (wantPlate) emit({ part: 'background', state: 'waiting' });

  const results = new Array(list.length).fill(null);
  const queue = wantParts.slice();
  const plateRun = wantPlate ? runPlate() : Promise.resolve(null);
  // One probe before the crowd: in alpha mode the first part settles `mode` alone, so a model
  // that ignores transparency wastes one call, not one per parallel part.
  if (mode === 'alpha' && queue.length > 1) {
    const first = queue.shift();
    results[first] = await runPart(first);
  }
  const worker = async () => {
    while (!stopped() && queue.length) {
      const i = queue.shift();
      results[i] = await runPart(i);
    }
  };
  await Promise.all([plateRun, ...Array.from({ length: Math.min(PARALLEL, queue.length) }, worker)]);
  const plate = await plateRun;
  queue.forEach((i) => emit({ part: i, state: 'stopped' }));      // never started

  const spent = round6(cost);
  if (signal && signal.aborted) { emit({ spent }); throw new Error('Stopped.'); }
  const made = wantParts.filter((i) => results[i]).length;
  const failed = wantParts.filter((i) => !results[i]).map((i) => list[i].name);
  const plateLayer = plateReal ? plate : null;
  if (fatal && made === 0 && !(only && plateLayer)) { emit({ spent }); throw fatal; }
  if (!only && made === 0) {
    emit({ spent });
    throw new Error('Nano Banana 3 could not cut the parts out. Try again, or describe them differently.');
  }
  const cuts = results.filter(Boolean).reverse();                 // farthest first, nearest last
  const layers = only ? cuts : [plateLayer || await originalAsBackground(), ...cuts];
  return {
    layers,
    pieces: { plate: plateLayer, cuts: results },                 // cuts: one slot per part, null = not made
    cost: spent,
    failed,
    plateFailed: wantPlate && !plateReal,
    mode,
    stopped: fatal ? (fatal.message || 'Nano Banana 3 stopped answering.') : null,
  };
```
   The user's own Stop still rejects with `Stopped.` and discards: they asked for that.

**H2. `app/js/main.js`, the `split` action:** it now gets a result also after a fatal stop.
Add the layers as before. Toast: `Split into {n} layers · {cost}`, plus ` · {k} failed`
when `k = failed.length + (plateFailed ? 1 : 0)` is above 0. Resolve
`{ layers: n, cost, failed, plateFailed, stopped }`.

**H3. `app/js/ui/dialog-split.js`** (`DESIGN.md` §6, "When something fails"): a fifth row
state `Stopped` (grey). When `actions.split` resolves with `failed.length`, `plateFailed`
or `stopped`: the list stays; when a part failed, the note
`Failed parts are missing from the layers until they are cut out.`; when `stopped` is set,
a banner with that sentence followed by `The finished parts were kept.`; button `Close`.
(The second button comes with feature I.) When `actions.split` rejects, the banner with
`Close` and `Try again` stays as it is now.

**Done when:** `S3-run` proves, counting the requests its stub receives:
- transparency ignored, 3 parts → 5 calls (it was 7);
- a 402 after two finished cut-outs → resolves; `layers` has a background and 2 cut-outs;
  `stopped` holds the 402 sentence; the unfinished part's last event is `stopped`;
- a 402 on the very first call → rejects, as before;
- a 429 on one part twice → that part `failed`, the others in `layers`;
- the plate fails twice → `plateFailed` true and the background is the original picture;
- every part fails → rejects with the old sentence; the user's Stop → rejects `Stopped.`
`S5-run` section 16 (server failures) is updated: after a mid-job 402 the two layers are in
the document and the spend is counted. `S2-behaviour` shows each new dialog state.

### I. Try only the failed parts again (P3)

Leave this out if time is short: the studio works without it; a failed part then needs a
new split.

- `main.js`: after a split keep
  `lastSplit = { picture: <a copy of the canvas that was sent>, frame, parts: <the cleaned list>, size, cutout: <what the user chose>, cutIds: res.pieces.cuts.map((l) => (l ? l.id : null)), plateId: res.layers[0].id, plateFailed: res.plateFailed }`.
  Drop it when a new document takes the table or a new split starts.
- `actions.splitRetry({ onProgress, signal })`: throw `Nothing to try again.` when there is
  no `lastSplit`, nothing failed, or none of its layer ids is in the document any more.
  Otherwise call `splitPicture(lastSplit.picture, lastSplit.frame, { parts, size, cutout, only: { parts: <indexes whose cutId is null>, plate: plateFailed }, onProgress, signal })`
  and add the spend. Then build the new layer array from the current `doc.layers` (back to
  front) and hand it over in ONE undo step, `store.replaceLayers(array, { label: 'Add the missing parts' })`:
  - go through the new cut-outs from the farthest (largest index) to the nearest;
  - a new cut-out of part `i` goes right after (in front of) the existing layer of the
    first part `j > i` whose `cutIds[j]` is still in the array; if there is none, right
    after the layer `plateId`; if that is gone too, at index 0; then set `cutIds[i]`;
  - a new plate replaces the layer `plateId` at the same index; set `plateId` to the new
    layer's id and `plateFailed = false`.
  Resolve the same shape as `split`.
- `ui/dialog-split.js`: in the partial-result state the primary button is
  `Try the failed parts again`, with the price line `{n} calls, about {cost}.` for exactly
  the pieces that will be asked again (pieces × `PRICE[size]`); it calls
  `actions.splitRetry`, shows progress on those rows and `Stop`, and can be pressed again.
  When nothing is left to retry, the dialog closes.

**Done when:** `S5-run` proves: 3 parts, the middle one fails → retry sends exactly 1 call
and the new layer sits between the other two in the Layers panel; one undo removes it; a
failed plate → retry sends 1 call and the background picture changes; retry after the
document was replaced → `Nothing to try again.`

### J. Key-colour cut-outs (P3 — default: leave as they are)

Real transparency worked 4 of 4, so the key colour is only the fallback. The real test saw
a coloured line on light edges at `pull` 0.35 and suggests `pull` 0.1 with the ramp 45–110
(`build/reports/SMOKE.md`, recommendation 3; real key-colour answers are saved in
`build/checks/SMOKE-pics/`). Change `keying.js` only if `S3-run` stays fully green,
its thin-line test included, AND the edge colour error on those saved answers drops.

### K. "Added" layers in the Rebuild words (P3)

`changedLayers` (feature C) already reads `doc.meta.baseIds`. To switch it on:
`main.js` sets `doc.meta.baseIds = doc.layers.map((l) => l.id)` whenever a document takes
the table (`replaceDocument`) and right after a split replaces the layers; `splitRetry`
adds its new ids. A layer added later (file, paste, duplicate) is then listed as `added`.
Check that `baseIds` survives a saved session and a project export.

## 4. Step 3 — the full regression

Run the whole table of step 1 again, one command at a time. Every row must be at or above
its baseline, with 0 failures. Then look at four screenshots yourself (take them with
`build/tools/cdp.mjs` at 1440×900): the demo just after it opens; the slider at 100% from
the front; the Split dialog with three parts; the Rebuild dialog with two changed layers.

**Done when:** all rows are green and the four screenshots show no cut, overlapped or
misplaced element.

## 5. Step 4 — a robustness pass (one Sonnet; it changes no product file)

It uses its own server on its own port (`NB3_PORT=4586`), puts a guard in the page that
fails any POST to `/api/image`, `/api/detect` or `/api/svg-layers`, and writes scripts
named `build/checks/QA-A-*.mjs` (some exist already, unreviewed: `QA-A-geom*`, `QA-A-rot*`,
`QA-A-keys*`). It reports findings with steps to repeat; it does not fix.

1. **Every part is seen whole.** Layer counts 1, 2, 3, 5, 8, 13, 20, 40 (`app/dev/stage-test.html?layers=N`);
   frames 1:1, 16:9, 9:16, 21:9, 1:4; windows 1920×1080, 1536×730, 1440×900, 1280×720,
   1024×700. At 100% from the front: all four corners of every sheet are inside the free
   part of the stage (not under the dock, the tool rail or the panel) and no two sheets
   overlap. At 60% in the three-quarter view: all corners inside.
2. **Full rotation.** A 3000 px horizontal drag passes ±180° and goes on; a vertical drag
   passes the poles; Shift+drag rolls through 360°; typing X 270, Y −450, Z 1080 is
   accepted and the view matches; keys 1–5; after ten random drags, reset gives exactly
   0, 0, 0; the turntable makes two full turns with no jump.
3. **Layer edits and undo.** Move, rotate, scale by gizmo and by the inspector; reorder,
   hide, lock, rename (also in Hebrew), duplicate, delete. Thirty random edits then thirty
   undos give the first document back exactly; thirty redos give the last one.
4. **Files in and out.** Open PNG, JPG, WebP, flat SVG, layered SVG, `.nb3.json`. Bad
   files (0 bytes, text named `.png`, a very large image, an SVG with a script) give a
   sentence and no crash. Every export opens again and equals what was saved.
5. **Staying alive.** 200 slider sweeps and 200 view changes: memory after a forced
   collection stays under 1.5× the start; a lost WebGL context comes back; a reload
   restores the session.
6. **The server.** Path tricks (`/..%2f.env`, `/%2e%2e/`), other Origins and Hosts, bodies
   over the limit, wrong methods, broken JSON: each gets its refusal, and no answer or log
   line ever holds the key.

**Done when:** `build/reports/QA-A.md` lists every test with pass or fail and numbers.

## 6. Step 5 — the real machine (one Sonnet; needs `D2R.exe` not running)

Everything so far ran on software rendering in hidden Chrome. Ariel's browser uses the
graphics card. Copy `build/tools/cdp.mjs` to `build/checks/QA-B1-cdp.mjs` and change the
Chrome flags there (remove `--enable-unsafe-swiftshader` and `--disable-gpu` if present,
add `--use-angle=d3d11`). Stay hidden; if hidden Chrome cannot get the card, report
"not testable hidden" and stop this step.

1. Report `UNMASKED_RENDERER_WEBGL`. On the card, shoot: demo opened, 60% three-quarter,
   100% front, a selected layer with the gizmo, an edge-on view (rot 0,90,0), the dark
   stage. Compare each with the same shot on software rendering; list visible differences.
2. Screen scaling: the same six shots at device pixel ratio 1, 1.25, 1.5 and 2. Lines stay
   sharp, the cube tile is not doubled, and a click on a part still selects that part.
3. Speed: 13 and 40 layers, a 5-second slider sweep and a 5-second turn; report the median
   and the worst frame time.
4. Report Ariel's default browser (read
   `HKCU\Software\Microsoft\Windows\Shell\Associations\UrlAssociations\http\UserChoice`,
   value `ProgId`). Chrome or Edge is the tested engine; anything else is a finding.

**Done when:** `build/reports/QA-B1.md` holds the renderer name, the comparison, the
frame times and the browser.

## 7. Step 6 — fresh eyes (one Sonnet; it looks, it does not fix)

1. A first-time user's storyboard at 1920×1080 and 1440×900, one screenshot per moment:
   start → the demo opens → slider to 100% → drag to turn on each axis → type angles →
   select and move a part → Generate, Split and Rebuild dialogs (opened, not sent) →
   Export. Note every moment where it is unclear what to do next.
2. Motion as frame strips at 12 fps: the opening; the slider 0 → 100% (look hard at the
   60% hand-over from depth to wall); each view preset.
3. Hebrew: Hebrew layer names in the panel and on the stage tags, a Hebrew prompt, mixed
   Hebrew and English.
4. White parts on the white stage (the demo's clouds, a white part cut from a real
   picture): can they be seen? Measure the contrast against the sheet behind them.
5. Every sentence of the interface: sentence case, plain words, the same verb for the same
   action everywhere.
6. Side by side with `reference\nb3-layers-featured.jpg` at a matching pose: an honest
   list of what still differs.

**Done when:** `build/reports/QA-B2.md` holds the screenshots' paths and a list of
findings, each marked blocker, should fix, or taste.

## 8. Step 7 — the one paid check of Rebuild (ONLY with Ariel's word)

Feature C is proven only against a fake. One real call shows whether the model now keeps a
moved part in place. Cost: about $0.05; never more than two calls. Ask Ariel first.

1. `node server.js` hidden (port 4577). Hidden Chrome opens the studio with the demo.
2. Select one mid-size layer that is not the background (the boat). In the inspector type
   Position X = 15% of the frame width, in px. Hide one other small layer.
3. Open Rebuild, size 1K, press Rebuild. Count the POSTs to `/api/image`: exactly 1.
4. Save the dialog's Before and After pictures. With Python and numpy, find the boat's
   place in After by sliding its Before crop ±12% of the width and height (normalised
   cross-correlation). Also check the hidden layer did not come back.
5. **Pass:** the boat is within 1.5% of the width and of the height of where it was put.
   Report the offsets in px and the cost from the new line of `logs\calls.jsonl`.
6. **Fail:** stop and report. A second call needs a changed wording and stays inside the
   two-call cap.

## 9. Step 8 — fix, check again, deliver

1. Fix every blocker and should-fix from steps 4–7, each by the owner of its file, each
   with a check that fails before the fix and passes after.
2. Run the full regression of step 1 once more. All green.
3. Housekeeping: run `build\tools\stop-all.ps1`; `exports\` is empty; no studio process is
   left; `logs\calls.jsonl` has 14 lines plus one per paid call of step 7.
4. Update `docs/questions.md` (question 2: the final spend) and `README.md` if a feature
   changed how the studio is used.
5. Reply to Ariel: the path `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio`, how
   to start it, what changed since the handoff, what was left out, the money spent, and
   the open questions. No Explorer window.
6. Memory: update `project-nb3-studio.md` with the delivery and Ariel's verdict when he
   gives one. No work journal.

## 10. Known limits and accepted items

- Never tested: touch screens, the real file-picker window, the real clipboard.
- `/api/svg-layers` (layered SVG straight from Google) is built on the server but switched
  off: it needs `GEMINI_API_KEY`, which is not in `.env` (`questions.md` 1).
- The model invents the hidden part of a cut-out differently on every run. That is the
  model, not a fault of the studio.
- The demo's Sky tag is faint when the deck is fanned (accepted).
- Only Chromium was tested. Firefox and Safari were never opened.

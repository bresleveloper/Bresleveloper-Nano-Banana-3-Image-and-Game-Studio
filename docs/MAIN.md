# MAIN — wiring the studio together (S5) and the video recorder (S6)

Read `CONTRACT.md` first (all of it), then this. S5 owns `nano-banana-studio/image-studio/js/main.js`; S6 owned
`nano-banana-studio/image-studio/js/video.js`, which V0.1 removed with the video item of Export (§6). Everything else is
built: read the other modules' code to see exactly what they export before calling them, and report any export that
differs from the contract instead of working around it silently.

## 1. Boot order (`main.js`)

```js
const store = createStore();
const actions = {};                                    // filled in §3; the shell keeps this same object
const ctx = { store, actions, stage: null };
const shell = mountShell(ctx);                         // → { stageMount, navCanvas, labelsEl, dialogs, toast }
const stage = new Stage({ container: shell.stageMount, store, navCanvas: shell.navCanvas, labelsEl: shell.labelsEl });
ctx.stage = stage;
window.__nb3 = { store, stage, actions };
```

Then, in this order:

1. `const P = new URLSearchParams(location.search)`; `debug` = any CONTRACT §9 key is present.
   `debug` → `stage.setInstant(true)`.
2. Status, not awaited: `getStatus()` → `store.setCaps({ envKey: openrouterEnv, browserKey: !!getKey(), direct, openrouter: openrouterEnv || browserKey, gemini, ffmpeg })`
   (docs/KEY.md §5); on a throw → `actions.toast(error.message, { kind: 'error' })` (the studio still works for
   everything local). No-server mode (`direct`) is a mode, not a fault: no toast.
3. The document:
   - `demo=1` → the demo. Else, unless `fresh=1`, `await loadSession()`; a session →
     `store.setDoc(doc)` then `store.setView(view, { source: 'restore' })`; no session → the demo.
   - The demo: `fetch('./demo/paper-theatre.svg')` → `docFromSvgText(text, 'Paper theatre')` →
     `doc.meta.source = 'demo'` → `store.setDoc(doc)`; view = defaults. If the file cannot be
     loaded or read: no document (the empty state shows) and an error toast.
   - Intro: only for the demo, only when not `debug`, no `nointro`, and
     `matchMedia('(prefers-reduced-motion: reduce)')` is false: wait 350 ms after the first
     frame, then `stage.playOpen({ stretch: openStretch(n) })`. With reduced motion: set
     `stretch = openStretch(n)` and the `threeQuarter` preset at once (instant mode on for
     that one change).
   - `openStretch(n) = 0.6 · clamp(pow((1.7 / max(1, n - 1)) / 0.55, 1 / 1.7), 0.3, 1)` — the
     opened deck is a fan about 1.7 pictures deep whatever the layer count (n = visible
     layers; 0.6 and 0.55 are ENGINE §4's `FAN_END` and `GAP_FAN`). 13 layers → 0.27,
     4 layers and fewer → 0.6.
4. Debug params (§5), then keyboard (§4), autosave, drag-and-drop, `beforeunload` save.
5. Ready marker: when `debug` — after everything above, `stage.renderNow()`, then in a
   `setTimeout(…, 0)`: `document.body.dataset.ready = '1'` and
   `document.body.dataset.debug = JSON.stringify(stage.debugState())`. Animation frames must
   not be needed to get there (the headless clock may give only one). Also install
   `window.onerror` / `unhandledrejection` hooks that write `document.body.dataset.error`.

Safe insets: right after the stage is made, and on every window resize, measure the floats
against `#stage` and tell the stage what they cover:
`left = toolRail.right - stage.left + 12`, `bottom = stage.bottom - dock.top + 12`, `top = 16`,
`right = 16` → `stage.setSafeInsets({ top, right, bottom, left })`. Nothing else floats over
the stage: the orientation cube lives in the side panel (14 Dec amendment — as a corner
chip it covered sheets), and a check asserts that no pane lies under any interface element.

Autosave: on `doc`, `layers`, `layer` (when `live` is false), `view` → debounce 800 ms →
`saveSession(store.state.doc, store.state.view)`; with no document → `clearSession()`.
Never autosave when `debug` is on (checks must not overwrite Ariel's session), and never
throw from it.

Drag-and-drop: the shell shows the veil and calls `actions.openFiles(files)` /
`actions.addLayerFiles(files)`; `main.js` only has to make sure the browser never navigates
away to a dropped file (`dragover` + `drop` `preventDefault` on `window`).

## 2. Helpers

- `run(label, fn)` — wraps every action that takes time: `store.setBusy({ label })` → `await fn()`
  → `finally store.setBusy(null)`; a throw becomes `actions.toast(e.message, { kind: 'error' })`
  and is re-thrown only for actions whose dialog shows the error itself (generate, split,
  rebuild, exportVideo, detectParts).
- `pictureCanvas()` — what Nano Banana 3 should see of the current document:
  `stage.captureFlat({ maxSide: 2048, background: '#FFFFFF' })` (layers as moved, hidden
  ones left out).
- `replaceDocument(doc, message)` — the one way a new picture takes the table (open, generate,
  the demo, a rebuild result): if a document is there and it is worth keeping (2 or more
  layers, or any layer moved or hidden), first `saveSession(old, view, 'previous')`; then
  `store.setDoc(doc)` + the flat front view; then the toast `message` — with the action
  `{ label: 'Bring back the last picture', run }` when something was stashed, where `run`
  loads `'previous'` and puts it back the same way (which stashes the current one in turn).
  Nobody loses layered work to one click.
  **14 Dec amendment (found in the real test: after the 4-second toast nothing in the
  interface could reach the stashed picture):** whenever a `'previous'` slot exists (also
  right after start, if one was saved in an earlier sitting) `store.setCaps({ previous:
  '<its name>' })`, else `previous: null`. The top bar shows a small icon button right after
  the document title while `caps.previous` is set — tip `Bring back "<previous name>"` (the name changes after each press) — and
  it calls `actions.bringBack()`, which does what the toast's action does, but its own toast reads `Brought back "<name>".` with the action `Undo` (it presses the way back again). Because
  bringing back stashes the current picture in turn, the button swaps the two pictures.
- `stamp()` → `yyyymmdd-hhmmss`; file names: `slug(doc.name) + '-' + stamp() + ext`.
- Money text is the shell's job; actions return numbers.

## 3. Actions (exact behaviour)

| action | does |
|---|---|
| `openFilePicker()` | a hidden `<input type="file" multiple accept=".svg,.png,.jpg,.jpeg,.webp,.json,image/*">` → `openFiles` |
| `openFiles(files)` | `run('Opening…')`: `docFromFiles(files)` → `replaceDocument(doc, 'Opened {name}')` (view: stretch 0, rot 0, zoom 1, pan 0; keep theme, fov, switches). A document with ≥ 2 layers then opens up: `stage.playOpen({ stretch: openStretch(n) })`. |
| `addLayerFiles(files)` | no document → `openFiles`. Else `layersFromFiles(files, frame)` → `store.addLayers(layers)` → toast `{n} layers added` (`1 layer added`). |
| `loadDemo()` | the demo of §1.3 through `replaceDocument(doc, 'Opened Paper theatre')`, with the intro. |
| `newFromDataURL(dataURL, name)` | `docFromImageDataURL` → `replaceDocument(doc, 'Opened {name}')`. |
| `showGenerate/Split/Rebuild/Video/Shortcuts()` | `shell.dialogs.<name>.open()` |
| `showKey()` | `shell.dialogs.key.open()` (docs/KEY.md §6) |
| `keyInfo()` | sync `{ stored: maskKey(getKey()), envKey, direct }` |
| `saveKey(key)` | `looksLikeKey` else rejects `That OpenRouter key does not look right. Paste it again.`; `setKey`; `syncKeyCaps()` (`browserKey`, `openrouter = envKey \|\| browserKey`); toast `Key saved in this browser.` (ok); resolves `{ stored: mask }` |
| `forgetKey()` | `clearKey()`; `syncKeyCaps()`; toast `Key removed from this browser.` |
| `checkKey(key?)` | `api.checkKey(key)`; stores nothing, no toast |
| `showSamples()` / `listSamples()` | `shell.dialogs.samples.open()` / `SAMPLES` (docs/SAMPLES.md §2) |
| `openSample(id)` | `run('Opening the sample…')`: `fetchSample(id)` → `docFromFiles([file])` → `showDocument(doc, 'Opened {name}')` (what `openFiles` does) |
| `generate({ prompt, aspect, size, signal })` | `run('Generating the picture…')`: `generateDoc` → `store.addSpend(cost)` → `replaceDocument(doc, 'Picture ready · {cost}')`. Rethrows. `signal` (14 Dec): the dialog's `Stop`; a stopped call rejects with `Stopped.` and the action toasts `Stopped. The call that was running may still be charged.` The same holds for `rebuild`. `split` / `splitRetry` toast `Stopped. Parts already made were not kept, and the call that was running may still be charged.` (a user Stop discards the parts already made; FIX-B, B4). |
| `bringBack()` | the `replaceDocument` swap with the `'previous'` slot (see §2); the picture in front is always stashed in turn (even a one-layer one), so the button toggles; no slot → toast `The last picture is no longer saved.` and `caps.previous = null`. |
| `detectParts()` | `run('Looking for the parts…')`: `pipeline.detectParts(pictureCanvas())` → `addSpend` → returns `parts`. Rethrows. |
| `split({ parts, size, cutout, onProgress, signal })` | `store.setBusy({ label: 'Cutting out…', done: 0, total: parts.length + 1 })`, updated from the progress events (count `done` + `failed`); `splitPicture(pictureCanvas(), frame, {...})`; `addSpend(cost)` (also what was spent when it throws — the pipeline reports `{ spent }` through `onProgress` before rejecting); `store.replaceLayers(layers, { label: 'Split into layers' })`; then `stage.playOpen({ stretch: openStretch(n) })`; toast `Split into {n} layers · {cost}`; resolves `{ layers: n, cost, failed }`. Rethrows. **14 Dec amendment:** resolves `{ layers: n, cost, failed: [names], failedIdx: [indexes of `parts`], plateFailed, stopped }` (the dialog marks rows from `failedIdx`, never from names) (NB3.md §3.2 items 11–12; toast `… · {k} failed` when some did) and keeps `lastSplit = { picture, frame, parts, size, cutout: what the user chose, cutIds: [layer id or null per part], plateId, plateFailed }` until a new document takes the table or a new split starts (`PLAN.md` features H and I have the code and the exact steps). |
| `splitRetry({ onProgress, signal })` | Only while `lastSplit` has failed pieces and its layers are still in the document; otherwise throws `Nothing to try again.` Busy as in `split`; `splitPicture(lastSplit.picture, lastSplit.frame, { parts, size, cutout, only: { parts: <failed indexes>, plate: plateFailed }, onProgress, signal })`; `addSpend`; then ONE undo step `Add the missing parts`: each new cut-out goes just in front of the nearest existing layer behind it in the part order (the first existing `cutIds[j]`, j > i; else the Background; else the very back), and a new plate replaces the Background layer's picture; update `lastSplit`. Resolves the same shape as `split` (with `failedIdx`), but `layers` is the number of layers added (cut-outs plus a new plate). It raises no success toast (the Split dialog raises `Added {n} layer(s) · {cost}`); a Stop toasts like `split` does. The new ids are added to `doc.meta.baseIds` (feature K). `lastSplit` is also dropped when a document takes the table. |
| `changeSheet()` | `pipeline.changeSheet(store.state.doc)` |
| `flatPreview(maxSide = 640)` | `stage.captureFlat({ maxSide, background: '#FFFFFF' })` → data URL (JPEG 0.9) |
| `rebuild({ extra, size, signal })` | (14 Dec: the words for the model are built by the pipeline from the document — `rebuildPicture(flat, { doc, extra, size, signal })`, NB3.md §3.3 amendment; the dialog's "What changed" list stays `changeSheet()` and is never sent.) `run('Rebuilding the picture…')`: `flat = pictureCanvas()`; `rebuildPicture(flat, { doc: store.state.doc, extra, size, signal })`; `addSpend`; resolves `{ before: flat as data URL, after: image, cost }`. Rethrows. Does not touch the document — the dialog offers `Open the result`. |
| `exportView({ scale = 2, transparent = false })` | `stage.captureView({ scale, background: transparent ? 'transparent' : 'stage' })` → PNG → `download` → toast `Saved {file}` |
| `exportFlat()` | `stage.captureFlat({ maxSide: max(frame.w, frame.h), background: 'transparent' })` → PNG → download → toast |
| `exportSvg()` / `exportProject()` | `layeredSvgText(doc)` → `.svg` / `projectText(doc)` → `.nb3.json` → download → toast |
| `exportLayer(id)` | `layerPngBlob(layer)` → `{slug(layer.name)}.png` |
| `saveDataURL(dataURL, filename)` | `download(dataURL, filename)` → toast |
| `exportVideo(opts)` | `recordVideo({ stage, store, ...opts })` from `video.js` (§6); busy label `Recording…` with `done/total` frames; resolves `{ url, file }`. Rethrows. |
| `callLog()` | `requestLog(30)` |
| `estimate(kind, o)` | `pipeline.estimate(kind, o)` |
| `undo()` `redo()` | the store's; when nothing happened no toast |
| `frame()` `setViewPreset(n)` `playOpen()` `animateStretch(to)` | the stage's (`playOpen()` passes `openStretch(n)`) |
| `toggleSpin()` | `store.setView({ spin: !view.spin })` |
| `renameDoc(name)` | trimmed, ≤ 60 chars, not empty → `store.state.doc.name = name`, then schedule the autosave (the one sanctioned direct write; the top bar already shows the new name) |
| `toast(message, opts)` | `shell.toast(message, opts)` |

Every action that needs a document returns quietly when there is none.

## 4. Keyboard (window `keydown`; ignored while focus is in `input`, `textarea`, `select`, `[contenteditable]`, or a dialog is open — except Esc)

`O M R S` tools · `F` frame · `1…5` presets front, threeQuarter, right, top, back · `T` spin ·
`,` `.` stretch −/+ 0.05 (`setView`, source `'key'`) · `[` `]` reorder the selected layer −1/+1 ·
`H` toggle its `visible` · `L` toggle its `locked` · `Delete`/`Backspace` remove it ·
`Ctrl+D` duplicate · arrows nudge `t.x`/`t.y` by 1 (Shift 10) for an unlocked selected layer
(one undo entry per key press) · `Ctrl+Z` undo · `Ctrl+Shift+Z` and `Ctrl+Y` redo · `Ctrl+O`
open · `Ctrl+S` project file · `Ctrl+E` view as PNG · `?` shortcuts · `Esc` clear the selection
(the shell closes its own menus and dialogs on Esc first). `preventDefault` for every key
the studio handles. Space belongs to the stage (pan).

## 5. Debug params (CONTRACT §9)

Applied after the document is in, with instant mode on: `stretch`, `arr`, `rot=x,y,z`, `zoom`,
`fov`, `theme`, `sheets`, `labels` → one `store.setView(patch, { source: 'debug' })`;
`select=<index from the back>` → `store.select(id)`; `tool` → `store.setTool`;
`dialog=<name>` → `shell.dialogs[name].open()`; `menu=<name>` → `shell.openMenu?.(name)` if the
shell offers it. Extra, for checks only: `t=<x,y,z,rx,ry,rz,sx,sy>` → the selected layer's `t`;
`spin=1`.

## 6. `js/video.js` (S6)

```js
export async function recordVideo({ stage, store, move, seconds, size, fps = 30, onProgress, signal })   // → { url, file }
```

1. `total = seconds · fps`. `POST /api/video/start { fps, width: size.w, height: size.h, frames: total, name: slug(doc.name) }` → `id`.
2. Take the live state once: `q0 = stage.getQuat()`, `s0 = view.stretch`, arrangement, zoom,
   pan, fov, `showSheets`; `background: 'stage'`. If `s0 < 0.05` for a move that opens up, use
   `s0 = openStretch(n)` (same formula as MAIN §1.3 — copy it).
3. Per frame `i = 0 … total-1`, `u = i / total` (so a turntable loops cleanly):
   - `turntable`: `quat = q0 · qY(2π·u)` (post-multiply: about the deck's own vertical axis),
     `stretch = s0`, `fit: 'turn'`.
   - `open`: `e = easeInOutCubic(min(1, u / 0.85))` (the last 15% holds); `stretch = s0·e`;
     `quat = slerp(front, q0, e)`; fit distance eased so nothing jumps:
     `fitD = lerp(stage.fitDistance({front, stretch 0}), stage.fitDistance({q0, s0}), e)`.
   - `openTurn`: first 40% = `open` (to `q0`, `s0`, no hold), then 60% = one full turn from
     there. As built (S6, measured): the WHOLE move is drawn with `fit: 'turn'` — the stage
     centres the picture per fit mode, so switching modes at the join made the deck jump
     7.7% sideways — and the distance eases from the flat fit to `dTurn =
     fitDistance({q0, s0, fit: 'turn'})` across the whole opening.
   - `open` / `openTurn` from a live view within 5° of straight-on open to the three-quarter
     preset instead (a head-on opening only shows a tunnel of outlines). The eased distance
     is never smaller than the exact fit of the frame being drawn. Recordings use zoom 1,
     pan 0 whatever the live view has.
   - `canvas = stage.renderStill({ width, height, stretch, arrangement, quat, zoom: 1, pan: {x:0,y:0}, fov, background: 'stage', showSheets, fit, fitD })`
     → `canvas.toBlob('image/png')` → `POST /api/video/frame?id=…&n=i+1` (`Content-Type: image/png`).
   - `onProgress({ frame: i + 1, total })`; every 4th frame `await` a `setTimeout(0)` so the
     page stays alive; `signal.aborted` → `POST /api/video/cancel`, throw `Error('Stopped.')`.
   - Quaternion helpers are small enough to write here (`mul`, `slerp`, `fromAxisAngle`) —
     arrays `[x, y, z, w]`, the same order `getQuat()` gives. Do not import three.js.
4. `POST /api/video/finish { id }` → `{ file, url }`. Any server error → cancel the job, then
   throw `Error(<the server's sentence>)`.
5. The live stage must look untouched afterwards (`renderStill` restores state itself; call
   `stage.renderNow()` at the end).

## 7. Checks

S5, with the real server (start it yourself on port 4577 with a hidden window, and stop it
when you finish — `build/tools/serve-app.mjs`-style helpers are yours to write under
`build/checks/S5-*`): screenshots through `build/tools/shot.mjs` of
`http://127.0.0.1:4577/?fresh=1&demo=1&…` for: flat (`stretch=0`), the opened deck
(`stretch=0.25&rot=-14,-38,0`), all the way (`stretch=1&rot=-14,-38,0`), grid at 1, a side
view, an arbitrary `rot=25,200,40`, a selected layer with each tool, the dark stage, each
dialog and menu. Read `data-debug`, `data-error` from the DOM dump. **No paid call**: never
press Generate / Split / Rebuild / Find the parts in a check; the paid test is a later job.
S6: one real 2-second 640×360 recording of each move through a small harness page
(`dev/video-test.html`, yours) — then `ffprobe` the three files (frame count 60, 30 fps,
`yuv420p`, `bt709`), make a contact sheet of 6 frames each with ffmpeg, and LOOK at it:
the turn must be even, the opening must not jump, nothing clipped.

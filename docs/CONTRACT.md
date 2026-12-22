# NB3 Studio v2 — build contract

Planner: the main session. Every value and behaviour here is decided; workers build to it and
report facts. If something here is impossible or contradictory, say so in your report with the
exact reason and build the closest thing — do not silently invent a different design.

Companion files (read the ones your job names): `ENGINE.md` (3D stage), `DESIGN.md` (look,
layout, copy), `NB3.md` (server + Nano Banana 3 pipeline).

## 1. What Ariel asked for (14 Dec 2026)

"the image i should be able to stretch all the way so see all parts, then rotate xyz full,
make it top level studio, redo everything." The first studio (now in `_v1/`) faked 3D with a
2D shear: the stretch stopped while the sheets still overlapped and the turn was clamped.

The studio must do this, in this order of importance:

1. A layered picture stands in **real 3D** as a deck of glass sheets, one sheet per layer.
2. **Stretch** pulls the deck apart — all the way, until every sheet is seen whole.
3. **Rotate** turns the deck fully around X, Y and Z. No clamps, any angle, any number of turns.
4. Each layer can be selected, moved, turned (X, Y, Z), scaled, faded, hidden, reordered.
5. The Nano Banana 3 loop: generate a picture → split it into layers → edit → rebuild.
6. It feels like a professional tool: smooth, exact, complete, good-looking.

Failures, even if "it works": fake 3D (shear/skew), any clamped angle, sheets that still
overlap at full stretch, jerky motion, a generic dashboard look, a broken first screen.

## 2. Tech pins

- Browser app, plain ES modules, **no build step, no npm install, no CDN at runtime**.
- 3D: **three.js r160**, vendored at `nano-banana-studio/image-studio/vendor/three/three.module.js` and
  `nano-banana-studio/image-studio/vendor/three/addons/controls/TransformControls.js`. Import map in `index.html`:
  `{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/three/addons/"}}`.
- Font: `nano-banana-studio/image-studio/fonts/Archivo-Variable.ttf` (variable: weight 100–900, width 62–125).
- Server: `server.js`, Node built-ins only, port **4577**, bound to 127.0.0.1.
- Target: current Chrome / Edge on Windows 11, window 1280×720 and up.
- `nano-banana-studio/image-studio/package.json` is `{"type":"module"}` so `node --check nano-banana-studio/image-studio/js/x.js` parses ES modules.
- Code style: 2 spaces, semicolons, single quotes, `const`/`let`, no frameworks, small
  functions, JSDoc on every export. No `alert/confirm/prompt`. No `console.log` noise
  (errors only). Every user-facing string comes from `DESIGN.md` §8 or is written in the
  same voice (plain verbs, sentence case, no jargon, says what to do next).

## 3. Folders and owners

One owner per file. Never edit a file you do not own; report what you need instead.

```
nb3-studio/
  server.js, start-studio.bat, README.md        H1
  logs/calls.jsonl                               server appends (v1 lines already copied in)
  exports/                                       server writes videos here
  docs/                                          planner only
  build/tools/{static.mjs,shot.mjs}              P0 (done) — shared tools, read-only
  build/checks/, build/reports/                  each worker: files prefixed with its id
  app/                                           redirect pages: old links to the new address
  nano-banana-studio/image-studio/
    index.html                                   S2
    package.json                                 P0 (done)
    css/tokens.css, css/app.css                  S2
    js/model.js, js/store.js                     F0
    js/main.js                                   S5 (integrator)
    js/stage/*.js                                S1   (stage.js rig.js sheets.js gizmo.js navcube.js labels.js)
    js/ui/*.js                                   S2
    js/io/*.js                                   S3   (raster.js import.js export.js persist.js)
    js/nb3/*.js                                  S3   (api.js keying.js pipeline.js)
    js/video.js                                  S6   (removed in V0.1)
    demo/paper-theatre.svg                       S4
    dev/stage-test.html, dev/stage-test.js       S1   (engine harness)
    dev/ui-test.html, dev/ui-test.js             S2   (shell harness)
    dev/io-test.html, dev/io-test.js             S3   (import/keying harness)
    vendor/, fonts/                              P0 (done)
  reference/                                     the look reference (read-only)
  _v1/                                           the old studio (read-only)
```

## 4. Data shapes

Artwork space: pixels, origin top-left, **x right, y down**. `frame` is the picture's size.

```js
Doc = {
  id, name,
  frame: { w, h },                 // px
  layers: Layer[],                 // index 0 = BACK … last = FRONT
  meta: { createdAt, source: 'demo'|'svg'|'image'|'project'|'nb3', prompt? }
}
Layer = {
  id, name,
  kind: 'background'|'picture'|'cutout'|'vector'|'text',
  visible: true, locked: false,
  box: { x, y, w, h },             // frame px: where the content sits untransformed
  src: { type:'bitmap', dataURL }                                  // persistent source
     | { type:'svg', markup, shared, viewBox:[x,y,w,h] },
  t: { x, y, z, rx, ry, rz, sx, sy, opacity },                     // the user's edits
  // runtime only — never serialized:
  bitmap: HTMLCanvasElement,       // the content pixels (any resolution; maps onto box)
  alphaMask: { w, h, data: Uint8Array },   // for picking; row 0 = top
  thumb: HTMLCanvasElement         // ≤ 96 px
}
```

`t` (identity = `T0 = {x:0,y:0,z:0,rx:0,ry:0,rz:0,sx:1,sy:1,opacity:1}`):

- `x, y` — move in frame px (right, down). `z` — depth in frame px, **toward the viewer**.
- `rx, ry, rz` — degrees, CSS convention seen from the front: `rz` + = clockwise; `rx` + =
  top edge tips away; `ry` + = right edge swings away. Pivot = centre of `box`.
- `sx, sy` — scale about the box centre. `opacity` — 0…1.

The same angle convention is used for the deck's view rotation `view.rot = {x,y,z}`.

## 5. `js/model.js` (F0)

```js
export const T0                       // frozen identity transform
export function uid(prefix = 'L')     // prefix + 8 random base36 chars
export function makeLayer(p = {})     // fills id, name 'Layer', kind 'picture', visible true, locked false,
                                      // box {x:0,y:0,w:0,h:0,...p.box}, src null, t {...T0,...p.t},
                                      // bitmap/alphaMask/thumb from p or null
export function makeDoc({ name = 'Untitled', frame, layers = [], meta = {} })
                                      // → { id: uid('D'), name, frame:{w,h}, layers, meta:{createdAt:Date.now(), ...meta} }
export function isIdentity(t)         // true when t equals T0 (tolerance 1e-6)
export function serializeDoc(doc)     // → { app:'nb3-studio', version:2, name, frame, meta,
                                      //     layers:[{id,name,kind,visible,locked,box,src,t}] }  (no runtime fields)
export function slug(name)            // 'Cactus pot' → 'cactus-pot'; empty → 'layer'
```

## 6. `js/store.js` (F0) — the only shared state

`export function createStore()` returns:

```js
store.state = {
  doc: null, selection: null /* layer id */, hover: null, tool: 'orbit' /* 'orbit'|'move'|'rotate'|'scale' */,
  view: { stretch: 0, arrangement: 'depth' /* |'grid' */, rot: {x:0,y:0,z:0}, zoom: 1, pan: {x:0,y:0},
          fov: 16 /* 14 Dec: was 30. A lens quick look (build/checks/Q1-lens-grid.png) showed that
                     at 30 the back sheets of an opened fan shrink to a fraction of the front ones;
                     at 16 they stay close in size, as in the owner's reference picture. */, spin: false, showSheets: true, showLabels: true, stageTheme: 'light' /* |'dark' */ },
  busy: null /* | { label, done?, total? } */, spend: 0 /* $ this session */,
  caps: { openrouter: false, gemini: false, ffmpeg: false,
          envKey: false, browserKey: false, direct: false /* 15 Dec, docs/KEY.md §5: openrouter = envKey || browserKey */ }
}
```

| call | effect | events (payload) |
|---|---|---|
| `on(event, fn)` | subscribe; returns `off()`. A throwing listener is caught and `console.error`ed. | |
| `setDoc(doc)` | replaces the document (or `null`); clears selection, hover, undo, redo | `doc`(doc) `selection`(null) `history` |
| `replaceLayers(layers, {label='Change layers', select=null})` | undoable swap of the whole layer list | `layers`({reason:'replace'}) `selection` `history` |
| `select(id\|null)`, `setHover(id\|null)`, `setTool(tool)` | no-op when unchanged | `selection`(id) / `hover`(id) / `tool`(tool) |
| `setView(patch, {source='ui'})` | shallow-merge into `state.view`; `rot`, `pan` replaced whole; clamps stretch 0–1, zoom 0.2–20, fov 8–80 | `view`({patch, source}) |
| `updateLayer(id, patch, {live=false, label='Edit layer'})` | `patch.t` merges into `layer.t`; `name, visible, locked, kind` assign. `live:true` = mid-gesture, no undo entry; the next `live:false` call (or a lone one) commits ONE undo entry holding the state from before the gesture. Unknown id → `false`. | `layer`({id, keys, live}) when `t` changed; `layers`({reason:'props', id}) when another key changed; `history` on commit |
| `addLayers(layers, index=end, {label='Add layer'})` | undoable; selects the last one added | `layers`({reason:'add'}) `selection` `history` |
| `removeLayer(id)` | undoable ('Delete layer'); clears selection if it was selected | `layers`({reason:'remove'}) `selection` `history` |
| `reorderLayer(id, toIndex)` | undoable ('Reorder layer'); `toIndex` = final index, 0 = back; clamps; no-op if same | `layers`({reason:'reorder'}) `history` |
| `duplicateLayer(id)` | undoable; copy gets a new id, name + ' copy', same `src/bitmap/alphaMask/thumb/box`, `t` copied with x+24, y+24; placed just in front; selected; returns the new id | `layers`({reason:'add'}) `selection` `history` |
| `soloLayer(id)` | undoable ('Solo layer'): if every other layer is hidden → show all; else hide all others and show `id` | `layers`({reason:'visibility'}) `history` |
| `undo()`, `redo()` | restore; return boolean. An uncommitted live gesture is committed first. | `layers`({reason:'undo'}) `selection` `history` |
| `canUndo()`, `canRedo()` | booleans | |
| `layer(id)`, `layers()`, `indexOf(id)` | read helpers (`layers()` is the live array, back→front; do not mutate) | |
| `setBusy(busy\|null)`, `addSpend(n)`, `setCaps(patch)` | | `busy`(busy) / `spend`(total) / `caps`(caps) |

`history` payload: `{ canUndo, canRedo, undoLabel, redoLabel }`. Undo depth 100.
Snapshot = layer order (object refs) + a copy of each layer's `name, visible, locked, kind, t`
+ the selection. View changes are never undoable.

Rule for everyone: **read from `store.state`, change only through these calls.** A module
that both reads and writes the same thing (the stage and the X/Y/Z fields both set
`view.rot`) passes its own `source` and ignores `view` events carrying that source.

## 7. Module map — exact exports

### 7.1 Stage (S1) — `ENGINE.md` has the behaviour

```js
// js/stage/stage.js
export class Stage {
  constructor({ container, store, navCanvas, labelsEl })   // appends its own <canvas> to container
  frame()                                   // animate pan → 0,0 and zoom → 1
  setViewPreset(name)                       // 'front'|'back'|'left'|'right'|'top'|'bottom'|'threeQuarter'
  playOpen({ stretch = 0.4, preset = 'threeQuarter', ms = 1400 } = {})   // the "open up" move
  animateStretch(to, ms = 600)              // eased; cancelled by user input
  captureView({ scale = 2, background = 'stage' } = {})   // → HTMLCanvasElement ('stage'|'transparent'|'#rrggbb')
  captureFlat({ maxSide = 2048, background = 'transparent' } = {})   // assembled, straight on, exact frame
  renderStill(spec)                         // deterministic frame for video — ENGINE.md §11
  debugState()                              // plain numbers for checks — ENGINE.md §12
  setInstant(on)                            // true = no smoothing: every value jumps to its target (checks, video)
  renderNow()                               // draw one frame synchronously, without waiting for an animation frame
  setSafeInsets({ top, right, bottom, left })   // px of the stage covered by floating controls — ENGINE.md §5
  getQuat()                                 // → [x, y, z, w] of the deck's current orientation — ENGINE.md §11
  fitDistance({ stretch, arrangement, quat, fov, width, height, fit })   // → the camera fit distance for that state (pure)
  dispose()
}
```

### 7.2 UI (S2) — `DESIGN.md` has the look and behaviour

```js
// js/ui/shell.js
export function mountShell(ctx)     // builds every panel into index.html's containers; returns
                                    // { stageMount, navCanvas, labelsEl, dialogs, toast }
```

`ctx = { store, actions, stage }` — `stage` is `null` while the shell mounts and is set by
`main.js` right after; UI code must use `ctx.actions`, never the stage or io/nb3 modules.

`ctx.actions` (implemented by S5 in `main.js`; S2 mocks them in its harness):

```js
openFilePicker()                    openFiles(files)                 addLayerFiles(files)
loadDemo()                          newFromDataURL(dataURL, name)
showGenerate() showSplit() showRebuild() showVideo() showShortcuts()
showKey()  keyInfo() → { stored, envKey, direct }  saveKey(key) → Promise<{ stored }>  forgetKey()  checkKey(key?) → Promise<{ ok, source, label, limit, limitRemaining, usage, isFreeTier }>   // docs/KEY.md §5
showSamples()  listSamples() → [{ id, name, note, file, thumb }]  openSample(id) → Promise<void>   // docs/SAMPLES.md §2
generate({ prompt, aspect, size, signal })            → Promise<void>          // opens the result as the document; `signal` (14 Dec) = the dialog's Stop, as in split
detectParts()                                         → Promise<[{name, description}]>
split({ parts, size, cutout, onProgress, signal })    → Promise<{ layers: number, cost: number, failed: string[], failedIdx: number[], plateFailed: boolean, stopped: string | null }>
splitRetry({ onProgress, signal })                    → same shape; asks again only for the pieces that failed (MAIN.md §3, NB3.md §3.2 items 9–13)
changeSheet()                                         → [{ id, name, what }]   // 14 Dec: was a string; shown read-only, never sent (NB3.md §3.3 amendment)
bringBack()                                           → Promise<void>          // swaps in the stashed 'previous' picture (MAIN.md §2)
// doc.meta.baseIds (feature K): ids of the layers a document started with; set by replaceDocument / session restore when absent, extended (union) by split and splitRetry; saved with the session and the project file.
flatPreview(maxSide = 640)                            → Promise<dataURL>
rebuild({ extra, size, signal })                      → Promise<{ before: dataURL, after: dataURL, cost: number }>   // 14 Dec: no `sheet` — the pipeline builds the words from the document
  // size '1K' | '2K' | '4K', as in generate and split. The three dialogs share ONE remembered
  // size: default '1K', kept in localStorage 'nb3.size' (14 Dec amendment).
exportView({ scale, transparent })  exportFlat()  exportSvg()  exportProject()  exportLayer(id)
exportVideo({ move, seconds, size, onProgress, signal }) → Promise<{ url, file }>
callLog()                                             → Promise<{ entries, total }>
estimate(kind, { size, parts })                       → number ($)            // kind: 'generate'|'detect'|'split'|'rebuild'
undo() redo() frame() setViewPreset(name) toggleSpin() playOpen() animateStretch(to)
toast(message, { kind = 'info', action } = {})        // kind 'info'|'ok'|'error'; action { label, run }
renameDoc(name)                                       // the document's name (trimmed; empty → unchanged)
saveDataURL(dataURL, filename)                        // downloads a picture the UI holds (the rebuild result)
```

`onProgress` events for `split`: `{ part: index|'background', state: 'waiting'|'working'|'done'|'failed', error? }`.

`exportVideo`: `move` = `'turntable'|'open'|'openTurn'`, `seconds` = 4|6|8|12, `size` = `{ w, h }`,
`onProgress({ frame, total })`. `url` plays in a `<video>`; `file` is the path on disk.

Dialogs: `mountShell` returns `dialogs = { generate, split, rebuild, video, shortcuts, log, key, samples }`,
each `{ open(), close() }`. The top bar never opens a dialog itself: it calls
`actions.showGenerate()` etc., and `main.js` implements those as `dialogs.generate.open()`.

Split results: the pipeline retries a failed part once by itself. `actions.split` resolves when
at least one part was cut out (`{ layers, cost, failed: [names], failedIdx: [indexes into the named parts] }`; rows and retries go by `failedIdx`, FIX-B) — the dialog then closes,
or, when `failed` is not empty, stays on its progress list with a `Close` button so the
failures can be read. It rejects (an `Error` with a sentence) when nothing could be cut out or
the run was stopped — the dialog shows the sentence and `Try again`, which returns to the
form with the parts list kept.

### 7.3 Data and IO (S3)

```js
// js/io/raster.js
export const TEX_MAX = 2048
export function newCanvas(w, h)
export async function loadImage(src)                     // rejects Error('This picture could not be read.')
export async function canvasFromDataURL(dataURL, maxSide = 4096)   // decodes; downscales if larger
export function alphaBox(canvas, threshold = 8)          // {x,y,w,h} of visible pixels, or null
export function cropCanvas(canvas, box)
export function isOpaque(canvas)                         // ≥ 99.5% of sampled pixels have alpha ≥ 250
export function makeAlphaMask(canvas, maxSide = 256)
export function makeThumb(canvas, size = 96)
export function bleedEdges(canvas, px = 4)               // spreads edge colour into transparent pixels (no rim when filtered)
export async function rasterizeSvg(svgText, w, h)        // whole SVG → canvas w×h
export async function hydrateLayer(layer, frame)         // ensures bitmap, alphaMask, thumb from src; idempotent
export async function hydrateDoc(doc)

// js/io/import.js   — every function throws Error(<a sentence for the user>)
export async function fileToDataURL(file)
export async function docFromFiles(files)                // .svg | images | .nb3.json  → hydrated Doc
export async function docFromSvgText(text, name)
export async function docFromImageDataURL(dataURL, name)
export async function docFromProjectText(text)
export async function layersFromFiles(files, frame)      // images → hydrated Layer[] for "add layer"

// js/io/export.js
export function download(blobOrDataURL, filename)
export function canvasToBlob(canvas, type = 'image/png', quality)   // Promise<Blob>
export function layeredSvgText(doc)
export function projectText(doc)
export async function layerPngBlob(layer)

// js/io/persist.js   (IndexedDB 'nb3-studio' / store 'kv' / key = the slot)
export async function saveSession(doc, view, slot = 'session')     // 'previous' holds the picture that was replaced
export async function loadSession(slot = 'session')                // → { doc (hydrated), view } | null — never throws
export async function clearSession(slot = 'session')

// js/nb3/api.js      — NB3.md §2 (server routes)
export async function getStatus()                        // {openrouter, gemini, ffmpeg, imageModel, detectModel}
export async function requestImage({ prompt, aspect, size, images, background, purpose })   // {image, mediaType, cost, usage, ms}
export async function requestDetect({ image, max })      // {parts, background, cost}
export async function requestSvgLayers({ prompt, image, aspect, size })            // {svg, preview, cost}
export async function requestLog(tail = 30)              // {entries:[{ts, what, model, ms, cost, ok}], total}
// every function throws Error(<the server's "error" sentence>) on a non-2xx answer, and
// Error('The studio server is not answering. Start it with start-studio.bat.') when fetch itself fails

// js/nb3/keying.js   — NB3.md §4
export function pickKey(canvas)                          // {name, hex, rgb}
export function hasRealAlpha(canvas)
export function keyOut(canvas, key, opts)                // → RGBA canvas

// js/nb3/pipeline.js — NB3.md §3 (works on canvases that main.js hands it, never on the stage)
export const ASPECTS, PRICE
export function closestAspect(w, h)
export function estimate(kind, { size, parts })                                     // $ for 'generate'|'detect'|'split'|'rebuild'
export function changeSheet(doc)                                                    // → [{ id, name, what }] (user's eyes only)
export function promptSheet(doc)                                                    // → names-only lines for the model
export function rebuildPrompt(doc, extra)
export async function generateDoc({ prompt, aspect, size, signal })                 // → {doc, cost}
export async function detectParts(pictureCanvas)                                    // → {parts, background, cost}
export async function splitPicture(pictureCanvas, frame, { parts, size, cutout, onProgress, signal, only })
                                                                                    // → {layers: Layer[], pieces: {plate, cuts}, cost, failed: [names], failedIdx: number[], plateFailed, mode: 'alpha'|'key', stopped: sentence|null}
export async function rebuildPicture(flatCanvas, { doc, extra, size, signal })     // → {image: dataURL, cost}
```

### 7.4 `js/main.js` (S5)

Boots the app: store → `getStatus()` → shell → stage → session restore or demo → URL debug
params (§9) → keyboard → autosave → drag and drop. Implements `ctx.actions`. Exposes
`window.__nb3 = { store, stage, actions }` for checks.

## 8. First run and sessions

- Saved session exists → restore it (document + view), no animation.
- No session → load `demo/paper-theatre.svg`, flat and straight on, then `stage.playOpen()`:
  the one orchestrated moment of the app.
- `prefers-reduced-motion` → no open animation; jump to the end state.
- Autosave 800 ms after any `doc`/`layers`/`layer`(non-live)/`view` change.

## 9. URL debug params (S5 implements; every harness accepts the same names where they apply)

`?fresh=1` ignore the saved session · `demo=1` load the demo · `nointro=1` no open animation ·
`stretch=0..1` · `arr=depth|grid` · `rot=x,y,z` (degrees) · `zoom=n` · `fov=n` ·
`select=<layer index from the back>` · `tool=orbit|move|rotate|scale` · `theme=light|dark` ·
`sheets=0|1` · `labels=0|1` · `dialog=generate|split|rebuild|video|shortcuts` · `menu=export|views|options|log`.
With any of them present the app applies the state instantly (no smoothing lag) and sets
`document.body.dataset.ready = '1'` once the first full frame is drawn — the screenshot tool
and the checks wait on that.

## 10. Checks every code worker runs before reporting

1. `node --check <each js file you own>` — all pass.
2. Your harness page loads over `http://127.0.0.1:4578/` (the dev static server is already
   running; it serves `nano-banana-studio/image-studio/`) with **zero console errors**. Prove it with
   `node build/tools/shot.mjs dom <url> 6000` (look for your ready marker) and screenshots:
   `node build/tools/shot.mjs png <url> build/checks/<ID>-<name>.png 1440 900 6000`.
3. Open your own screenshots with the Read tool and fix what looks wrong before reporting.
4. Shell hygiene: batch commands; never open a visible browser or terminal window; no
   Playwright; no `npm`; no downloads.

## 11. Report (in your final reply; also save it as `build/reports/<ID>.md`)

Facts only: files written (path, lines) · checks run with their real output · the
screenshots you made (paths) and one sentence each on what they show · every deviation from
this contract with its reason · anything left unfinished. No praise, no plans.

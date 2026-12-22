# DESIGN — look, layout, behaviour, words (S2)

Files: `nano-banana-studio/image-studio/index.html`, `nano-banana-studio/image-studio/css/{tokens,app}.css`, `nano-banana-studio/image-studio/js/ui/*.js`, harness
`nano-banana-studio/image-studio/dev/ui-test.html` + `.js`. Read `CONTRACT.md` first (store §6, shell + actions §7.2,
URL params §9, checks §10).

## 1. The idea

**A light table in a dim studio.** Animators stack painted glass sheets on a lit table —
that is exactly what this tool does to a picture. So: the stage is the one bright surface,
a sheet of lit glass; everything around it is graphite, like the metal of an animation
stand; controls that sit on the table are dark instruments resting on the glass.

One accent: **banana yellow** (the engine is Nano Banana). It marks only four things: the
primary action, the active tool, the stretch slider, and what is selected. Nothing else is
yellow. No gradients as decoration, no glow, no cards-in-cards, no all-caps labels, no
monospace, no emoji, no "→" on buttons. Sentence case everywhere.

The one bold element is the **Stretch** control: wide, central, physical. Keep the rest quiet.

## 2. Tokens — `css/tokens.css` (exact)

```css
@font-face { font-family: "Archivo"; src: url("../fonts/Archivo-Variable.ttf") format("truetype");
  font-weight: 100 900; font-stretch: 62% 125%; font-display: swap; }
:root {
  --c-bg: #16171A;  --c-panel: #1E2024;  --c-raise: #282B31;  --c-raise-2: #343840;
  --c-line: #2F3238;  --c-line-strong: #454A54;
  --c-text: #ECEDEF;  --c-text-2: #A8ADB7;  --c-text-3: #8A909C;  /* was #6F7582: 3.5:1 on a panel, below AA */
  --c-accent: #FFD23F;  --c-accent-press: #E9BC25;  --c-on-accent: #1C1700;  --c-accent-soft: rgba(255,210,63,.14);
  --c-x: #F2555A;  --c-y: #6FCF5A;  --c-z: #4C8DF6;
  --c-danger: #FF6B5E;  --c-ok: #5BD68A;
  --stage-light: radial-gradient(120% 90% at 50% 40%, #FFFFFF 0%, #FBFBFC 55%, #ECEEF2 100%);
  --stage-dark:  radial-gradient(120% 90% at 50% 40%, #1A1C21 0%, #121317 60%, #0C0D10 100%);
  --ink-on-light: #1D1F23;  --ink-on-light-2: #6B7180;  --ink-on-dark: #ECEDEF;  --ink-on-dark-2: #8A90A0;
  --float: rgba(30,32,36,.92);  --float-line: rgba(255,255,255,.08);
  --font: "Archivo", "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif;
  --r-ctl: 6px;  --r-row: 8px;  --r-pop: 10px;  --r-float: 12px;  --r-dock: 16px;  --r-stage: 14px;
  --ease: cubic-bezier(.2,.7,.2,1);  --t-fast: 120ms;  --t-med: 200ms;
  --shadow-pop: 0 12px 32px rgba(0,0,0,.45), 0 0 0 1px rgba(255,255,255,.06);
  --shadow-float: 0 8px 28px rgba(0,0,0,.28);
}
```

Type (one family; use `font-weight` and `font-stretch`, never faux bold):

| role | size / line | weight | width |
|---|---|---|---|
| brand "NB3 Studio" | 15 / 1 | 780 | 112% |
| dialog title | 16 / 1.25 | 700 | 100% |
| panel title | 13 / 1.2 | 640 | 96% |
| body, inputs | 13 / 1.45 | 430 | 100% |
| small, hints | 12 / 1.4 | 430 | 100% |
| buttons | 12.5 / 1 | 600 | 98% |
| numbers in fields | 12.5 / 1 | 520 | 100%, `tabular-nums` |
| stretch end words | 12 / 1 | 600 | 88% |

Spacing on a 4 px grid. `body { background: var(--c-bg); color: var(--c-text); font: 430 13px/1.45 var(--font); }`
`-webkit-font-smoothing: antialiased`. Scrollbars: thin, `--c-raise-2` thumb.

## 3. Layout

```
┌────────────────────────────────────────────────────────────────────────────────────────────┐
│ ▣ NB3 Studio   Paper theatre        Open  Generate  Split into layers  Rebuild  Export ▾  ↶ ↷  $0.00  ? │ 48
├───────────────────────────────────────────────────────────────────────────┬────────────────┤
│ ╭───────────────────────────────────────────────────────────────────────╮ │ Layers       + │
│ │                                                        ╭────────────╮ │ │ ◉ ▢ Title      │
│ │ ╭──╮                                                   │   (cube)   │ │ │ ◉ ▢ Birds      │
│ │ │◎ │                                                   │ X  Y  Z  ⟲ │ │ │ ◉ ▢ Palm     … │
│ │ │✥ │            T H E   L I G H T   T A B L E          ╰────────────╯ │ │ …              │
│ │ │⟳ │                                                                  │ ├────────────────┤
│ │ │⤢ │                                                                  │ │ Layer          │
│ │ ╰──╯                                                                  │ │ Position X Y D │
│ │      ╭──────────────────────────────────────────────────────────╮    │ │ Rotation X Y Z │
│ │      │ Depth|Grid  Flat ━━━━━●━━━━━━━━ All the way  40%  ▾ ⟳ ⛶ ⚙ │    │ │ Scale  W H     │
│ │      ╰──────────────────────────────────────────────────────────╯    │ │ Opacity        │
│ ╰───────────────────────────────────────────────────────────────────────╯ │ Reset  Centre  │
└───────────────────────────────────────────────────────────────────────────┴────────────────┘
```

- `body`: grid rows `48px 1fr`, `height: 100vh`, `overflow: hidden`.
- `#main`: grid columns `1fr 304px` (≥ 1500 px wide: `320px`).
- `#stageArea`: padding `10px 10px 10px 10px`. `#stage`: `position: relative`, fills it,
  `border-radius: var(--r-stage)`, `overflow: hidden`, background `--stage-light` /
  `--stage-dark` by `data-theme`, `box-shadow: 0 0 0 1px #0E0F11`.
- `#stageMount`, `#labels`: absolute, inset 0 (labels: `pointer-events: none`; tags re-enable).
- Floats inside `#stage` (all `background: var(--float)`, `backdrop-filter: blur(14px)`,
  `border: 1px solid var(--float-line)`, `box-shadow: var(--shadow-float)`):
  `#toolRail` left 12 px, vertically centred, radius 12, padding 4, column, gap 2 ·
  (`#orient` is no longer a float: see Orientation below) ·
  `#dock` bottom 14 px, centred, radius 16, height 56, padding `0 14px`, gap 12,
  `width: min(940px, calc(100% - 96px))`.
- `#side`: `background: var(--c-panel)`, left hairline; column: `#layersPanel` (flex 1,
  scrolls) above `#inspector` (auto height, top hairline).
- Under 1180 px wide the dock's Views / Spin / Fit / Options collapse into one "More" button
  menu; under 1040 px the side panel narrows to 264 px. Nothing may overlap or clip at
  1280×720.

`index.html` body (ids are contract — S1, S5 rely on them):

```html
<header id="topbar"></header>
<main id="main">
  <section id="stageArea"><div id="stage" data-theme="light">
    <div id="stageMount"></div><div id="labels"></div>
    <div id="toolRail"></div><div id="dock"></div>   <!-- #orient now lives inside #viewPanel -->
    <div id="empty"></div><div id="busy"></div><div id="toasts"></div><div id="dropVeil"></div>
  </div></section>
  <aside id="side"><section id="viewPanel"></section><section id="layersPanel"></section><section id="inspector"></section></aside>
</main>
<div id="modalRoot"></div><div id="popRoot"></div>
<script type="module" src="./js/main.js"></script>
```

plus the import map from CONTRACT §2, `<title>NB3 Studio</title>`, both stylesheets, and an
inline SVG favicon (the logo mark).

## 4. Components

- **Button** `.btn`: h 30, padding `0 12px`, radius 6, `--c-raise` → hover `--c-raise-2`,
  pressed `translateY(.5px)`, disabled 45% opacity. `.btn--primary`: `--c-accent` /
  `--c-on-accent`, hover `--c-accent-press`. `.btn--ghost`: transparent → hover `--c-raise`.
- **Icon button** `.iconbtn`: 30×30 (tool rail 36×36), radius 8. Active tool:
  `--c-accent` background, `--c-on-accent` icon.
- **Segmented** `.seg`: track `rgba(0,0,0,.28)`, radius 8, padding 2; items h 26, radius 6;
  selected `--c-raise-2` + `--c-text`, others `--c-text-2`.
- **Scrub field** `.scrub` (`ui/scrub.js`): h 28, radius 6, `rgba(255,255,255,.06)`; a short
  label on the left (`--c-text-3`, or the axis colour for X/Y/Z), the value right-aligned
  with tabular numbers, the unit in `--c-text-3`. Drag anywhere on it sideways to scrub
  (`ew-resize`, 4 px threshold, then 1 step per px; Shift ×10, Alt ×0.1); click to type;
  Enter commits, Esc cancels; ↑ ↓ step; double-click the label resets to its default. Typed text that has no
  number, or whose number is not finite (400 digits read as Infinity), is refused like Esc: the field keeps its value.
  API: `createScrub({ label, unit, value, min, max, step, decimals, wrap, color, reset, onInput, onChange })`
  → `{ el, set(value), setDisabled(bool) }`. `onInput` fires live, `onChange` once at the end.
- **Stretch slider** `.stretch` (`role="slider"`, `aria-valuemin 0`, `max 100`, keyboard ← →
  = 1%, Shift = 10%, Home/End): track h 6, radius 3, `rgba(255,255,255,.14)`; fill
  `--c-accent`; eleven tick marks (1×5 px, `rgba(255,255,255,.28)`) 4 px under the track;
  thumb 20 px disc `#FFFFFF` with a 2 px `--c-accent` ring and `0 2px 6px rgba(0,0,0,.35)`,
  1.08× while dragged; hit area h 32; click on the track jumps there. Live `onInput`.
- **Switch** 30×18, on = `--c-accent`.
- **Menu / popover** (`ui/menus.js`): `--c-panel`, radius 10, `--shadow-pop`, padding 6; items
  h 30, radius 6, hover `--c-raise`, shortcut text right in `--c-text-3`; closes on outside
  click, Esc, or choose; arrow keys move; placed so it never leaves the window.
- **Modal** (`ui/dialogs.js`): backdrop `rgba(10,11,13,.55)`; sheet 540 px (split 660, rebuild
  720), `--c-panel`, radius 12, padding 20, gap 14; footer right-aligned, gap 8. Opens with
  opacity + 6 px rise, 160 ms. Esc and backdrop click close (not while a paid call runs —
  then the footer shows Stop). Focus is trapped; the first field takes focus.
- **Toast** (`ui/toast.js`): a float pill at top centre of the stage, a dot coloured by kind
  (`--c-text-2` / `--c-ok` / `--c-danger`), optional action as accent text; 4 s (errors 8 s
  with a close button); stack max 3.
- **Tooltip** (`ui/tips.js`): any `[data-tip]`; 400 ms delay; `#0E0F11`, 12 px, radius 6,
  padding `4px 8px`; below by default, `data-tip-side="right"` on the tool rail.
- **Sheet tag** `.sheet-tag` (the stage's layer names; S1 creates the elements, you style):
  11.5 px, weight 600, width 92%, padding `2px 7px`, radius 5, nowrap, max 160 px with
  ellipsis; its `title` holds the full name. Light stage: `rgba(255,255,255,.85)`, text `#3A3E47`, border `#D5D7DD`. Dark:
  `rgba(22,23,26,.85)`, `#C9CDD6`, `#3A3E46`. `.is-hover`: border one step stronger.
  `.is-selected`: `--c-accent` / `--c-on-accent`, no border.
- **Focus**: `:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 2px; }`.
- **Motion**: only as an answer to an action (menus, modals, rows) and ≤ 200 ms.
  `@media (prefers-reduced-motion: reduce)` → none.

Icons (`ui/icons.js`, `export const icon = (name) => svgString`): 18×18 viewBox,
`stroke="currentColor"`, width 1.6, round caps and joins, no fill. Names: `orbit move rotate
scale undo redo eye eyeOff lock unlock more plus close check chevronDown spin frame options
help link unlink reset grip download warning sheets`. Draw them as one family — same
weight, same corner feel. Logo mark (22×22): three rounded rectangles stepping up-right,
back two stroked `#6F7582`, the front one filled `--c-accent`.

## 5. Panels

**Top bar** (`ui/topbar.js`): logo + brand · document name (click → inline rename; it shrinks with an ellipsis when the bar is full) ·
the way-back icon button (15 Dec: right after the name, 28 px, hidden unless `caps.previous` is a non-empty string, also shown in the empty state,
tip `Bring back "{previous name}"` → `actions.bringBack()`) · spacer · `Open` (split control with a chevron) · `Generate` · `Split into layers` ·
`Rebuild` · `Export ▾` · undo, redo · `Key` · spend (`$0.00`, ghost, opens the call log) · `?`.
At 1280×720 nothing overflows with all of them present, with or without a key, with a long document name (check U2-bar in S2-behaviour).
- Which is primary: exactly 1 layer → Split; ≥ 2 layers and any layer moved (`!isIdentity(t)`)
  or hidden → Rebuild; otherwise none.
- Generate / Split / Rebuild are disabled while `state.busy`, and when `!caps.openrouter`
  (tip "Add your OpenRouter key first: the Key button in the top bar."). Split / Rebuild / Export also need a document.
- Export menu → §8 words; items call `actions.exportView({scale:2,transparent:false})`,
  `exportView({scale:2,transparent:true})`, `exportFlat()`, `exportSvg()`, `exportProject()`,
  `showVideo()` (disabled without `caps.ffmpeg`, tip from §8).

**Tool rail** (`ui/toolrail.js`): Orbit, Move, Rotate, Scale ↔ `store.setTool` / `tool`.

**Orientation** (`ui/orient.js`) — amended twice on 14 Dec; this is the rule now:
**nothing floats over the stage except the tool rail and the dock.** Even the 100×100 cube
chip covered a pane's corner in the integrated studio (the top-right sheet at "all the
way", the back sheets of the fan at 1280×720). `#orient` is therefore a plain block inside
`#viewPanel`: `<canvas id="navCanvas" width="84" height="84">` on a `--c-raise` tile
(radius 10, padding 6 → 96×96), no float style, no shadow.

**View** (`#viewPanel`, the first section of the side panel): a header row — title `View`,
and at the right the reset icon button → `actions.setViewPreset('front')` — then a two-column
row: at the left the cube tile, at the right the three angle fields stacked X, Y, Z, each a
full-width scrub (axis letter in its axis colour, unit `°`, step 1, `wrap` to −180…180, no
min/max), 28 px high with 6 px between them (96 px, the tile's height), bound to `view.rot`
with source `'orient'`. No `Angle` label: the cube beside the fields says what they are.
The deck's full X / Y / Z rotation is always on screen, exact, and never over the picture.
In the empty state the whole block is dimmed and inert.

**Dock** (`ui/dock.js`): `Flat` · stretch slider (flex 1, 260–560 px) · `All the way` ·
scrub `%` (64 px, 0–100) · hairline · `Views ▾` · Spin toggle · Fit · Options.
(Amended 14 Dec: no `Depth | Grid` switch. The one slider pulls the deck apart in depth up
to 60%, then lays every sheet out side by side — ENGINE.md §4.)
- Slider ↔ `view.stretch` with source `'dock'`. Its tick at 60% is taller and brighter
  (8 px, `rgba(255,255,255,.55)`): where pulling apart ends and laying out begins.
- `Flat` → `actions.animateStretch(0)`; `All the way` → `actions.animateStretch(1)`.
- Views menu → `actions.setViewPreset`: Front, Three-quarter, Side (`right`), Top, Back.
- Options popover: `Lens` slider (fov 8–80, ends "Flat" / "Wide"), `Stage` segmented, `Sheets`
  and `Names` switches → `store.setView`.
- Fewer than 2 visible layers → the stretch group is disabled with the §8 tip.

**Layers** (`ui/layers.js`): header "Layers" + count + add button. Rows, **front layer on
top**, h 44: eye · thumbnail 32×32 (radius 5, checkerboard `#3A3D44/#2E3137` 6 px, picture
contained) · name · lock · more.
- Selected: `--c-raise-2` + `inset 2px 0 0 var(--c-accent)`. Hover: `--c-raise` and
  `store.setHover(id)` (leave → `null`); the row whose id is `state.hover` shows the same hover.
- Click selects. Double-click the name (or F2) renames. Eye: `updateLayer(id,{visible})`,
  Alt+click = `soloLayer`. Lock: `updateLayer(id,{locked})`; shown when locked or on hover.
- Drag a row (pointer events, 4 px threshold) to reorder; a 2 px accent line shows the drop
  place; on drop `store.reorderLayer(id, toIndex)` (list row `i` ↔ layer index `n-1-i`).
- More / right-click menu → Rename · Duplicate · Reset position · Save as PNG · Delete.
- Hidden layer: eyeOff icon, name `--c-text-3`.
- Files dropped on the panel → `actions.addLayerFiles(files)`; the add button opens a picker
  (`image/*`, multiple).
- Keyboard in the list: ↑ ↓ select, Delete removes.

**Inspector** (`ui/inspector.js`), with a layer selected — title = "Layer", then rows
(label column 64 px; below 1040 px window width the label sits above its fields): Position `X` `Y` px (two half-width fields) ·
`Depth` px on a row of its own (step 1; 14 Dec amendment: three fields in one row clipped `170` to `17(px`) ·
Rotation `X` `Y` `Z` ° (axis colours, step 1, wrap −180…180) · Scale `W` `H` % (1–1000, a
link toggle between them, linked by default) · Opacity % (0–100) · buttons `Reset`, `Centre`.
Scrubbing = `updateLayer(id,{t},{live:true})`; end = `{live:false,label:'Edit layer'}`.
`Reset` → `t = T0`. `Centre` → `t.x = frame.w/2 - (box.x + box.w/2)`, same for y. A locked
layer: fields disabled + the §8 note. Nothing selected — title "Picture": Size, Layers, and
the §8 "On the stage" hints.

**Empty state** (`#empty`, no document): centred on the table — the mark drawn large (120×96,
outline sheets `#C8C8CE`, front sheet `--c-accent`), the §8 headline in `--ink-on-light`
20 px / 700, the sub line `--ink-on-light-2`, then `Open a file` (primary), `Load the demo`,
`Generate a picture`. Dark stage → the `on-dark` inks.

**Busy** (`#busy`): when `state.busy` — a float chip top centre: a 14 px spinning ring in
accent, the label, `done of total` when present, and a 2 px progress line under it. The
stage stays usable.

**Drop veil** (`#dropVeil`): while files are dragged over the window — an accent dashed
outline inset 10 px, radius 12, words "Drop to open". Drop → `actions.openFiles(files)`.

## 6. Dialogs (`ui/dialogs.js`) — `createDialogs(ctx)` → `{ generate, split, rebuild, video, shortcuts, log, key, samples }`

- **Key** (`ui/dialog-key.js`, 15 Dec; law: docs/KEY.md §6): 520 px modal. Intro line, the saved key (masked) with `Forget the key`,
  the `.env` note (server mode only), the password field `Paste a key` with `Show`/`Hide`, `Check the key` with its free note under it,
  one result line (error banner or a green `Key works · …` line), the link to openrouter.ai/keys; footer `Cancel` / primary `Save`.
  Enter in the field saves. `actions.saveKey` rejecting keeps the dialog open with its sentence. The top bar's `Key` button is primary
  while `caps.openrouter` is false. The top bar's `Open` is a split control: the chevron opens a menu `Open a file…` / `Samples…`.
- **Samples** (`ui/dialog-samples.js`, owner SAMPLES): grid of cards, a card calls `actions.openSample(id)`.

- **Generate**: textarea (5 rows) · Shape segmented · Size segmented · cost note
  (`actions.estimate('generate', {size})`) · Cancel / Generate → `actions.generate(...)`,
  close on success, show the error inline on failure.
- **Split**: intro · list "Parts, nearest first" (rows: grip, name input, description input,
  remove; rows reorder by the grip; `dir="auto"`) · `Find the parts for me` →
  `actions.detectParts()` fills the list · `Add a part` · Size · Cut-out · estimate
  (`actions.estimate('split', {size, parts: n})`) · Cancel / `Split into {n} layers`.
  Running: the form becomes a progress list (each part + a last row "Background", states
  from `onProgress`) with `Stop` (aborts the `signal`). Success closes the dialog.
  **When something fails (14 Dec amendment; pipeline rules in NB3.md §3.2 items 9–13):**
  - Row states: `Waiting` · working (spinner) · `Done` · `Failed` (red, its reason on the
    row) · `Stopped` (grey: the piece never ran, or was cut short because the run stopped).
  - Some pieces failed and the rest are in the picture (`actions.split` resolved with
    `failed` / `plateFailed` / `stopped`): the list stays. Under it, when a part failed, the
    note `Failed parts are missing from the layers until they are cut out.`; when the service
    stopped the run, a banner with its sentence followed by `The finished parts were kept.`
    Buttons: `Close` and the primary `Try the failed parts again` with the price line
    `{n} calls, about {cost}.` for exactly the pieces that will be asked again →
    `actions.splitRetry({ onProgress, signal })`, progress on those rows, `Stop` while it
    runs; it can be pressed again after another partial result. All done → the dialog closes.
  - Nothing was made (`actions.split` rejected): banner + `Close` + `Try again` (the whole
    split), as before.
- **Rebuild**: two columns — left the flat preview (`actions.flatPreview()`, caption) · right
  "What changed" and "Anything else?" input · cost note · Cancel / Rebuild.
  **"What changed" is a read-only list (14 Dec amendment — it was an editable textarea whose
  text was sent to the model; that text made the model apply the moves a second time, so it
  is no longer sent, and a field that looks editable but changes nothing would be a lie).**
  `actions.changeSheet()` now returns `[{ id, name, what }]`. One row per entry: the layer's
  small thumbnail if the list component has it cheaply, the name (`--c-text`, `dir="auto"`,
  one line, ellipsis) and `what` under or beside it (`--c-text-2`, wraps). It is plain text:
  no border of a field, no focus ring, no caret, not in the tab order; more than five rows
  scroll inside 168 px. Empty array → the one sentence
  `Nothing has moved yet. Rebuild will only redraw the picture.` Under the list, one quiet
  line (`--c-text-3`): `Nano Banana 3 gets this picture and is told to keep every part where it is.`
  The only words the user can add are in "Anything else?".
  Result view: Before | After side by side, then
  `Open the result` (primary → `actions.newFromDataURL(after, name + ' rebuilt')`),
  `Save PNG`, `Close`.
- **Video**: Move (3 radio rows) · Length · Size · note · Cancel / Record → progress
  ("Frame i of n", bar, Stop) → done: inline `<video controls loop>` of the result, the file
  path, `Copy path`, `Close`.
- **Shortcuts**: two-column list from §8.
- **Log** (a popover from the spend button, not a modal): last 20 calls as a table + footer.

## 7. Harness — `dev/ui-test.html`

Mounts the real shell with the real store (`../js/store.js`; wait for it like S1 does), a
mock document (8 layers with generated thumbnails and plausible names), mock `actions`
(resolve after short timeouts; `split` emits progress; `flatPreview` returns a generated
image) and, in `#stageMount`, a static inline SVG of a fanned deck so screenshots look like
the app. Params: `state=empty|doc` · `dialog=generate|split|rebuild|video|shortcuts` ·
`phase=progress|result|done` · `menu=export|views|options|log|layer` · `select=<index>` ·
`theme=dark` · `busy=1` · `toast=1` · `w1=1` (one layer). Ready marker from a `setTimeout`
(CONTRACT §9 — animation frames may not run headless).

Screenshots to make and LOOK at, at 1440×900 and the first two also at 1280×720: doc ·
empty · doc with a selected layer · dark theme · each dialog, plus split progress, rebuild
result, video done · export menu · views menu · options popover · log · layer menu · busy ·
toast · one-layer state. Save as `build/checks/S2-*.png`. Check: alignment on the 4 px
grid, even gaps, no clipped text, no overlap at 1280×720, readable contrast, the font is
Archivo (not a fallback), yellow only where §1 allows.

## 8. Words (exact)

**Top bar** — `NB3 Studio` · `Open` · `Generate` · `Split into layers` · `Rebuild` · `Export` · `Key` ·
tips: `Bring back "{previous name}"` · `OpenRouter key` · `Open a file or a sample` · `Undo (Ctrl+Z)` · `Redo (Ctrl+Shift+Z)` · `Spent on Nano Banana 3 this session. Click for the calls.` ·
`Shortcuts (?)` · `Add your OpenRouter key first: the Key button in the top bar.`
**Open menu** (the chevron beside `Open`) — `Open a file…` (Ctrl+O) · `Samples…`.
**Export menu** — `View as PNG` (Ctrl+E) · `View as PNG, no background` · `Flat picture as PNG` ·
`Layered SVG` · `Project file` (Ctrl+S) · `Video of a move…` · tip without ffmpeg: `ffmpeg was not found on this PC, so video is off.` (no-server mode: `Video needs the studio running on your computer (node server.js).`)
**Tools** — `Turn the view (O)` · `Move a layer (M). Drag a part or an arrow to move it. Drag empty space to turn the picture.` · `Rotate a layer (R)` · `Scale a layer (S)`.
**Orientation** — tip on the cube: `Drag to turn. Click an axis to look down it.`
**View** — `View` · `X` `Y` `Z` · reset tip: `Straight on (1)`. (No `Angle` label.)
The dock's percent always shows a whole number (`27%`, never `27.0%`).
**Dock** — `Flat` · `All the way` · `Views` · `Front` (1) · `Three-quarter` (2) ·
`Side` (3) · `Top` (4) · `Back` (5) · tips: `Spin (T)` · `Fit to the stage (F)` · `View options` ·
options: `Lens` · `Flat` · `Wide` · `Stage` · `Light table` · `Darkroom` · `Sheets` · `Names` ·
disabled tip: `One layer so far. Split the picture to pull it apart.`
**Layers** — `Layers` · tips: `Add pictures as layers` · `Hide` · `Show` · `Lock` · `Unlock` · menu:
`Rename` · `Duplicate` · `Reset position` · `Save as PNG` · `Delete` · empty: `No layers yet.` ·
drop: `Drop pictures here to add them as layers`.
**Inspector** — `Layer` · `Position` · `X` `Y` `Depth` · `Rotation` · `X` `Y` `Z` · `Scale` · `W` `H` ·
tip `Keep proportions` · `Opacity` · `Reset` · `Centre` · `Locked. Unlock it in the layers list to edit.` ·
none selected: `Picture` · `Size` · `{w} × {h} px` · `Layers` · `On the stage` · `Drag: turn the deck` ·
`Shift + drag: roll it` · `Right-drag: slide the view` · `Scroll: zoom` · `Click a part: select its layer`.
**Empty** — `Drop a picture or a layered SVG` · `PNG, JPG, WebP, SVG or a saved project.` ·
`Open a file` · `Load the demo` · `Open a sample` · `Generate a picture` · `Add your OpenRouter key` (only while no key is usable) · veil: `Drop to open`.
**Generate** — `Generate a picture` · placeholder `Describe the picture. Separate things at different distances split best.` ·
`Shape`: `Square` `Portrait` `Landscape` `Wide` `Tall` (1:1, 3:4, 4:3, 16:9, 9:16) · `Size`: `1K` `2K` `4K` ·
`One Nano Banana 3 call, about {cost}.` · `Cancel` · `Generate` · busy `Generating the picture…`.
**Split** — `Split into layers` · `Nano Banana 3 cuts each part out and repaints the background behind it.` ·
`Parts, nearest first` · placeholders `Name` / `What it looks like and where it is` ·
`Find the parts for me` · `Add a part` · `Size` · `Cut-out`: `Automatic` `Green screen` `Magenta screen` `Blue screen` ·
`{n} calls, about {cost}.` · `Cancel` · `Split into {n} layers` · states `Waiting` `Cutting out…` `Done` `Failed` ·
`Try again` · `Stopped` · `Try the failed parts again` · toast after a retry `Added {n} layers · {cost}` (plus ` · {k} failed`) · · `The finished parts were kept.` ·
`Failed parts are missing from the layers until they are cut out.` ·
toast after a partial result `Split into {n} layers · {cost} · {k} failed` ·
`Background` · `Stop` · `Add at least one part.` · busy `Looking for the parts…` /
`Cutting out {done} of {total}…` · toast `Split into {n} layers · {cost}`.
**Rebuild** — `Rebuild with Nano Banana 3` · `What it will see` · `What changed` · `Anything else?` ·
placeholder `Optional. For example: make it evening.` · `Size`: `1K` `2K` `4K` ·
`1 call, about {cost}. The result opens as a new picture.` (As built, 14 Dec: Generate,
Split and Rebuild share ONE remembered size — default `1K`, stored in `localStorage`
`nb3.size` when picked — and each price line is computed from the size that is sent.) ·
`Nothing has moved yet. Rebuild will only redraw the picture.` · `Nano Banana 3 gets this picture and is told to keep every part where it is.` · `Cancel` · `Rebuild` · busy `Rebuilding the picture…` ·
result: `Rebuilt` · `Before` · `After` · `Open the result` · `Save PNG` · `Close`.
**After the real test (14 Dec amendments)** —
- Top bar: while `caps.previous` is set, a small icon button sits right after the document
  title (icon: a counter-clockwise arrow around a small picture frame, or the nearest in
  `icons.js` style), tip `Bring back "{previous name}"` → `actions.bringBack()`. It is the
  permanent home of what used to live only in a 4-second toast.
- Generate and Rebuild while running: the dialog shows `Stop` (as Split does) instead of
  being locked; `Stop` aborts the action's `signal` and returns to the form with the prompt
  kept. Toast after a Stop in Generate or Rebuild: `Stopped. The call that was running may still be charged.`
  Toast after a Stop in Split (the parts already made are not kept): `Stopped. Parts already made were not kept, and the call that was running may still be charged.`
- The Rebuild dialog's "What changed" list also shows `added` layers (NB3.md §3.3).
**Key** (docs/KEY.md §6) — `OpenRouter key` · `For testing. The key stays in this browser and goes only to the studio server on this computer.` ·
`For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.` · `Saved key: {masked}` · `Forget the key` ·
`The studio server also has a key in .env. The key saved here is used first.` · `Paste a key` · `Show` · `Hide` · `Check the key` ·
`Free: it asks OpenRouter about the key, it makes no picture.` · `Checking the key…` · `Key works · {label} · {$0.00} left` (or `no limit`) ·
`Save` · `Cancel` · `Get a key at openrouter.ai/keys`.
**Samples** (docs/SAMPLES.md) — `Samples` · `Free: samples open on this computer, no call to Nano Banana 3.` · busy label (main.js): Opening the sample…
**Video** — `Record a move` · `Move` · `Turntable: one full turn as it stands` ·
`Open up: from flat to the view you have now` · `Open up, then turn` · `Length`: `4 s` `6 s` `8 s` `12 s` ·
`Size`: `1280 × 720` `1920 × 1080` `1080 × 1920` `1080 × 1080` ·
`30 frames a second, MP4. Saved in Nano Banana 3 Studio\exports.` · `Cancel` · `Record` · `Frame {i} of {n}` · `Stop` ·
`Saved {file}` · `Copy path` · `Close`.
**Log** — `Nano Banana 3 calls` · `When` `What` `Seconds` `Cost` · `No calls yet.` ·
`All time {total}. Full records: logs/calls.jsonl in the studio folder.` (no-server mode: `Calls made from this page are kept in this browser (the last 200).`).
**Shortcuts** — `Shortcuts` · O M R S tools · F fit · 1 front · 2 three-quarter · 3 side · 4 top ·
5 back · T spin · `,` `.` stretch less / more · `[` `]` send back / bring forward · H hide or show ·
L lock · Delete remove · Ctrl+D duplicate · arrows nudge 1 px (Shift 10) · Ctrl+Z undo ·
Ctrl+Shift+Z redo · Ctrl+O open · Ctrl+S project file · Ctrl+E view as PNG · Esc clear selection.
**Toasts** — `Saved {file}` · `Opened {name}` · `{n} layers added` · errors show the thrown sentence.
Money is always `$0.00` (two decimals); under one cent: `under $0.01`.

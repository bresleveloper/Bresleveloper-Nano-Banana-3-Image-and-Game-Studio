# NB3 Studio v0.2: the design

For the builders. It decides look, behaviour, words, sounds and art. Where it gives a number, use that number first, then
look at a screenshot; tune by eye only inside the range given. Background reading: `Research/`. Where this file and a
research file differ, this file wins.

Everything is English on screen, sentence case, no emoji. Animals, nature and objects only.

## 0. The idea in five lines

1. The entry page is two big toys on a dark table: a **picture box** whose paper layers float apart, and a **block of
   trail tiles** with a squirrel on top. Touch one and it does what its studio does.
2. The Game Studio is the Image Studio's family: same tokens, same top bar, same buttons. The game itself is warm and wooden.
3. Sample 01 is called **Nuts for Michael**. Painted blocks lie in a forest clearing; every turn clicks, every gain lights
   the trail in gold and plays the next note of a scale; the win is a bell, a run and a shower of nuts.
4. Three moods carry eight levels: **morning meadow** (1 to 3), **golden autumn** (4 to 6), **moonlit night** (7 and 8).
5. The straight and corner tiles for the meadow are already painted and paid for. All other art is 9 calls, about $0.55.

### Names used below

- `NBS` = `nano-banana-studio/`, `GS` = `NBS/game-studio/`, `S1` = `GS/samples/sample-01/` (a page of its own, shown in
  an iframe). If the build plan names folders differently, only the folder changes, not the file names.
- **unit** = one tile pitch. **px** = CSS pixels.
- three.js and Archivo come from the copies that `image-studio/` already ships.

---

## 1. The chooser (`NBS/index.html`)

CSS 3D only: no WebGL, no three.js, nothing animating at rest.

### 1.1 Page

| Part | Value |
|---|---|
| Background | `#101116`, with two still pools of light on it: left `radial-gradient(38vw 46vh at 29% 56%, rgba(96,170,214,.30), transparent 70%)`, right `radial-gradient(38vw 46vh at 71% 56%, rgba(132,186,84,.28), transparent 70%)`. The pools are the one place in the product with coloured light |
| Table | a band from 72% of the height down: `linear-gradient(#14161B, #0C0D10)` with a 1 px `rgba(255,255,255,.05)` top line |
| Top left | the studio mark and `NB3 Studio`, 15 px, weight 600, `--c-text`, 24 px from the edges |
| Title | `What would you like to make?` Archivo 700, `font-stretch: 112%`, `clamp(26px, 3.4vw, 48px)`, centred, top at 7vh |
| Footer line | `Samples are free. A key, if you add one, stays in this browser.` 13 px, `--c-text-3`, 24 px from the bottom. Hidden under 700 px height |

Two cards, centred, gap `clamp(40px, 9vw, 150px)`. Each card is one real `<a>` (`href="image-studio/"`,
`href="game-studio/"`), radius 28 px, padding `clamp(14px, .1E + 10px, 50px) clamp(10px, 2.5vw, 36px) 6px`, holding cube, pad, name, line. The cube is `aria-hidden`.
The focus ring stays 4 px or more from the title and from the footer line.

- Cube edge `E = clamp(150px, min(27vw, 36vh, (89vh - 218px) / 1.75), 440px)` (under 700 px height: 186 for 218): 324 px at 1440x900, about 420 px on screen with its top and side.
  Big is the point: this is the largest size at which title, tree, names and footer fit. Do not shrink it further.
- Cube room: height `1.65 * E` in both cards on wide screens, so that both cubes and names stand on one line; the cube sits
  at the bottom of its room, the tree uses the space above.
- Pad: a flat ellipse `1.25E x 0.26E` under the cube, `radial-gradient(rgba(0,0,0,.62), transparent 68%)`.
- Name: Archivo 750, `font-stretch: 112%`, `clamp(24px, 2.4vw, 36px)`. Line: 16 px, `--c-text-2`, max 300 px.

| Card | Name | Line |
|---|---|---|
| Left | `Image Studio` | `Split a picture into layers and move them in 3D.` |
| Right | `Game Studio` | `Play a painted puzzle. Your own games come next.` (the line breaks after its first sentence) |
| Left, width under 700 px, extra line at 13 px | | `Made for a computer screen.` |

### 1.2 Cube mechanics (both)

- Stage: `perspective: 1600px` on the cube's direct parent. Cube: `transform-style: preserve-3d`,
  `transform: translateY(var(--lift)) rotateX(calc(-16deg + var(--rx))) rotateY(calc(var(--base) + var(--ry)))`.
- `--base` is `-28deg` for the left cube (its right side shows), `28deg` for the right cube (its left side shows).
- Faces: `translateZ(E/2)` after the face's own rotation. Shade: a flat `rgba(8,10,14,a)` layer on top of each face:
  front a = 0, top a = .06, side a = .30.
- Never put `opacity`, `filter`, `overflow:hidden`, `clip-path` or `mask` on an element with `preserve-3d`: it flattens.

### 1.3 The picture box (Image Studio)

An open shadow box. You look into it and see a paper sea with real depth. The pictures are the layers that Nano Banana split
for the studio's own Lighthouse sample, so the cube shows a true result. No paid call.

| Piece | Place in the front square (left, top, width) | Depth at rest | Depth on hover |
|---|---|---|---|
| `box-back.webp` (sky, sun, sea, hills) | 0, 0, 100% | `-0.50E` | same |
| `box-lighthouse.webp` | 77%, 21%, 13% | `-0.38E` | `-0.26E` |
| `box-clouds.webp` | 2%, 11%, 78% | `-0.20E` | `0.02E` |
| `box-boat.webp` | 9%, 44%, 30% | `0.02E` | `0.58E`, scale 1.18 (it sails out, in front of the frame) |
| Front frame: four bars, 5% of E, `#F6F2E8`, inner radius 6 px | edges | `0.50E` | same |

- Inner left wall `#A9CBDB`, inner floor `#2F86AE`, inner right wall and ceiling `#C5DDE8` (mostly unseen).
- Outer top and outer right side: `#F6F2E8`, with 6 stripes running parallel to the front edge, each `0.03E`, gap `0.10E`: `#5DB4CE`,
  `#2F86AE`, `#6FA05A`, `#F2C14E`, `#D8413C`, `#FFFFFF`. They read as the edges of stacked sheets: "layers".
- Each floating piece carries a soft shadow piece behind it: same image, `brightness(0)`, opacity .18, offset 6 px 8 px,
  `0.02E` further back. `filter` is safe here because an `<img>` is a leaf. No shadow piece for the lighthouse.
- Hover also draws a 1.5 px `rgba(255,255,255,.85)` rectangle, radius 4 px, around lighthouse and boat: the
  "selected layer" look. They fade in over 160 ms.

### 1.4 The trail block (Game Studio)

A solid block of rounded tiles, like a toy cube, with the squirrel and his tree on its roof.

- Body colour between tiles `#20301A`. Front and left side: 3x3 tiles each, tile `0.315E`, gap `0.014E`, radius `0.03E`.
- Top: one `cube-ground.webp` picture, radius `0.03E`.
- On the roof, upright planes parallel to the front, bottom edge on the roof: tree at 74% of the width, height `0.48E`,
  depth `-0.16E`; squirrel at 24%, height `0.36E`, depth `0.12E`. Under each a flat dark ellipse on the roof, .3.
- Front solution, tile by tile (column,row; opening sides): (0,1) W-S, (0,2) N-E, (1,2) W-N, (1,1) S-N, (1,0) S-E,
  (2,0) W-N. (0,0), (2,1), (2,2) are ground tiles. Left side: middle row three straights, the rest ground.
- At rest three front tiles are wrong: (0,2) by +90, (1,1) by +90, (1,0) by +180.

Gold line: one SVG over the front (`viewBox 0 0 300 300`), 2 px above the tiles, stroke `#FFD23F`, width 26, opacity .75,
round caps, revealed with `stroke-dashoffset`:

`M0 150 A50 50 0 0 1 50 200 A50 50 0 0 0 100 250 A50 50 0 0 0 150 200 L150 100 A50 50 0 0 1 200 50 A50 50 0 0 0 250 0`

### 1.5 Behaviour

| State | What happens |
|---|---|
| Load | Cards rise 24 px and fade in over 420 ms, the right one 90 ms later (fade the card wrapper, not the cube). Then each preview plays once, left first, and goes back to rest: under 5 s in all. Then stillness |
| Hover or focus | `--lift: -12px`, pad shrinks to 92%, 220 ms, `--ease`. Image cube: pieces move to hover depth in 420 ms, 50 ms apart, back to front. Game cube: the three wrong tiles turn right, 240 ms each, 150 ms apart; the gold line draws in 520 ms; the squirrel makes 3 hops (0.07E high, 170 ms each) toward the tree, `0.10E` in all |
| Pointer moves over the card | `--ry` up to 9 degrees, `--rx` up to 6 degrees, toward the pointer; smoothed by a 120 ms transition. Only under `(hover: hover) and (pointer: fine)` |
| Leave or blur | After 250 ms everything returns the same way in 320 ms |
| Name on hover | turns `--c-accent`, 120 ms |
| Focus ring | on the card: `outline: 3px solid #FFD23F; outline-offset: 4px` |
| Click or tap | cube turns square on (`rotateX(0) rotateY(0)`) and scales to 1.12 in 200 ms, then the page goes. Ctrl, Cmd, Shift and middle click stay plain links. A second click while the card is leaving goes through as a plain link. On `pageshow` reset to rest |
| Touch | no hover state; a tap goes straight in |
| Reduced motion | no rise, no tilt, no turning, no zoom. Both cubes stand still in their hover state (layers apart; trail whole and gold) |

### 1.6 Phone and low screens

| Screen | Layout |
|---|---|
| Portrait, width under 700 px | Cards stacked. `E = clamp(130px, min(50vw, 20dvh), 260px)` (169 px at 390x844). Cube room `1.35E` for the Image cube, `1.65E` for the Game cube. Title 24 px at 56 px from the top. Card padding 6 px 16 px, gap 4 px, footer line hidden. Both cards must fit 390x844 without scrolling; smaller screens may scroll |
| Landscape phone, height under 480 px | Side by side, `E = 36vh` (min 120). Title 22 px beside the mark. Lines under the names hidden, names kept |

---

## 2. The Game Studio (`GS/index.html`)

Tokens, buttons, `.seg` tabs, fields, modal and toast are the Image Studio's. Yellow only for: primary button, focus,
selected phone tab, the Key button while no key is saved.

Routes: `#/` projects, `#/p/<id>` a user project, `#/p/sample-01`. Unknown id goes to `#/`. Browser title:
`Projects - Game Studio`, `<name> - Game Studio`.

### 2.1 Top bar (48 px, `--c-panel`, bottom line `--c-line`)

- Left: mark + `NB3 Studio` (link to the chooser, tooltip `Back to the start`), a hairline, `Game Studio` (link to `#/`).
- In a project: a `Projects` button with a left chevron, then the project name (15 px, 600). A user project's name is an
  edit-in-place field, max 60 characters, saved on Enter or blur; empty becomes `Untitled game`.
- Right: `Key`. Yellow while no key; afterwards a plain button with a green dot (`--c-ok`), label `Key saved`.
- Under 700 px: chevron, title, Key icon button 44 px. Nothing else.

### 2.2 Projects

Max width 1080 px, centred, 40 px top padding, 24 px side padding. `Projects`, 28 px, weight 700. Grid
`repeat(auto-fill, minmax(300px, 1fr))`, gap 20 px.

**The idea box** stands above `Projects`: at most 720 px wide, centred, 48 px of space under it.

- Title `What do you want to play?`, centred, 32 px on a 38 px line, weight 700 (on a phone 26 on 32).
- A text box of three lines (two under 700 px): 16 px type on a 24 px line, `dir="auto"`, label and placeholder
  `Describe your game idea...`, at most 10,000 characters, not resizable.
- The three idea chips of 2.3, centred. A chip fills the box, wakes the button and gives the box the focus. Under 700 px they
  stand in one row that slides sideways to the screen's edges, the last visible chip cut and faded. A chip that gets the
  keyboard's focus slides wholly into view, clear of the fade.
- A large plain button `Start project` (not yellow: `Play` stays the first thing to press). It sleeps while the trimmed box
  is empty. Enter in the box makes a new line. The button makes a new project with the text as its first note and opens it,
  with the focus in the chat box.
- Under it, always shown, 13 px, `--c-text-2`: `Building from chat is not ready yet. Your idea is saved in this browser.`

A change in another tab repaints the grid only, so that what is being written stays.

| Card | Look | Words |
|---|---|---|
| Sample 01 (first: it is the one thing to play) | 16:10 picture `card-sample-01.webp`, radius 14; under it name, tag `Sample`, line, and a yellow `Play` button. Where the grid is 620 px wide or more, the card takes two columns: the picture at the left (three parts of five), the words at the right with `Play` at the bottom | `Sample 01` / `Nuts for Michael: turn the tiles, open the trail.` / `Free: no key, no calls.` |
| New project | one column, dashed `--c-line-strong` border, a 5x3 grid of empty rounded squares as drawing, a 40 px plus | `New project` / `Start with an empty game.` |
| Own project | the same empty 5x3 drawing in the card's own hue (from the id), name, date | `Today`, `Yesterday` or `12 Dec`; a `Remove` button |

- The Sample card is the only one with life: on hover its picture scales to 1.03 in 200 ms (clip on the picture box).
- Under the grid, when there are no own projects: `Your projects` (16 px, 600) and
  `None yet. Projects you start are kept in this browser.`
- New project creates it at once (`Untitled game`, `Untitled game 2`...), opens it, focus in the chat box.
- Remove asks in the modal: title `Remove this project?`, text `Its notes are deleted from this browser.`, buttons `Cancel`,
  `Remove` (danger).
- Storage: `nb3.game.projects` = `{ v: 1, items: [{ id, name, created, notes: [{ t, text }] }] }`. Storage blocked: keep in
  memory, toast `This browser does not keep data. The project lasts until you close the page.`

### 2.3 A project: the split

Chat column 360 px (min 320, max 420, fixed is fine), `--c-panel`, right hairline. The rest is the right pane: 44 px bar with
tabs `Preview` and `Assets`, then the stage, margin 12 px, radius `--r-stage`.

**Chat column**

- Header 44 px: `Chat`, and at the right a tag `Not built yet` (`--c-text-2`, border `--c-line-strong`).
- Messages: from `NB3 Studio` on the left, `--c-raise`, radius 12, padding 12 px 14 px, 14 px text; own notes on the right,
  `--c-accent-soft`. `role="log"`.
- Composer at the bottom: textarea 3 lines, grows to 6, `dir="auto"`, label and placeholder `Describe your game idea...`,
  button `Send` (plain, disabled while empty). Enter sends, Shift+Enter breaks. Under it, 12 px: `Nothing is sent or charged.`
- After Send the note appears, and the first time in a project the studio answers: `Saved to this project. Nothing was sent or charged.`
  Later notes get a small `Saved` under them.

| Project | First message | Under it |
|---|---|---|
| Own | `Building games from chat is not ready yet. Write your idea here and it stays with this project, in this browser. Or play Sample 01 to see where this is going.` | Three idea chips that fill the box: `A frog crosses a pond on lily pads`, `Find the owl hidden in the forest`, `Sort apples and pears into baskets`. A link button `Play Sample 01` |
| Sample 01 | `Michael the squirrel wants the nuts on his tree. Turn the tiles until the trail is whole.` | second message: `Nano Banana 3 painted the tiles, Michael, the tree and the forest. The game is HTML, CSS, JavaScript and Three.js.` |

Sample 01 notes are kept too, under the id `sample-01`.

**Preview tab**

- Own project: `--stage-dark`, in the middle a faint 5x3 grid of rounded squares (72 px, line `rgba(255,255,255,.08)`),
  over it `No game yet` (22 px, 600), `Building from chat is not ready yet. Sample 01 shows a finished game.` (15 px,
  `--ink-on-dark-2`, max 360 px) and a yellow `Play Sample 01`.
- Sample 01: the iframe fills the stage edge to edge, `title="Nuts for Michael, the game"`, `allow="fullscreen; autoplay"`.
  The pane bar gets two icon buttons at the right: `Start again` (reloads the frame), `Full screen` (only when
  `document.fullscreenEnabled`).
- Loading: stage `#24361B`, a paw print breathing, `Opening the forest...`. The game posts `{ type: 'nb3-game', state: 'ready' }`
  or `'failed'`. After 20 s with no answer, or on failed: `The game could not start.` and a `Try again` button.
- Changing tabs hides the frame, it does not reload it; the game pauses when hidden (sound too).

**Assets tab**

- Own project: `No assets yet.` and `Pictures made for this game will be listed here.`
- Sample 01: dark pane, groups with 13 px headings `Michael`, `Things`, `Forest`, `Tiles`. Cards
  `minmax(150px, 1fr)`, square picture area on a checkerboard of `#23262B` and `#1C1E22`, name 13 px, `512 x 512` 12 px.
  In a group 312 px wide or more, a `Forest` card takes two columns and its picture area is 3:2.
- Show single pieces and the painted sheets, never a solved level. (The sheets are safe: no level uses their trail.)
- Click opens the modal: picture up to 70vh, name, size, `Painted by Nano Banana 3` and, under `Prompt`, the exact words
  (from `S1/art/manifest.json`). Code-drawn pieces say `Drawn in code`.

### 2.4 Key dialog

The existing dialog and storage key `nb3.openrouterKey`. Two added lines, everything else as it is:
`The Game Studio makes no paid calls yet. The Image Studio uses this same key.` and
`Tip: give the key a spending limit on openrouter.ai.` Nothing asks for a key by itself. Full screen under 700 px.

### 2.5 Phone (under 900 px wide)

- One pane at a time; bottom tab bar 56 px plus `env(safe-area-inset-bottom)`: `Chat`, `Preview`, `Assets`, icon over label,
  selected in yellow with a 3 px bar above. No swiping between panes.
- Own project opens on Chat, Sample 01 on Preview. No pane bar in Preview; `Full screen` sits in the top bar when allowed.
- Landscape with height under 480 px: the tab bar becomes a 56 px column at the left, the top bar 40 px.
- `viewport-fit=cover, interactive-widget=resizes-content`, height `100dvh`, inputs 16 px, targets 44 px or more.

---

## 3. Sample 01: Nuts for Michael

### 3.1 Scene

Layers from back to front: backdrop picture (DOM), three.js canvas (transparent), drifting specks (DOM), tile buttons (DOM,
invisible), HUD (DOM).

**Camera.** Orthographic, tilted 30 degrees from straight down: position = target + `(0, cos30, sin30) * 20`. A tile is a
rectangle 1 wide and 0.866 high on screen; things standing on it are drawn upright as sprites.

**Places** (board on XZ, tile tops at y = 0): column c at x = c - 2, row r at z = r - 1. Start pad at column -1 in the start
row, goal pad at column 5 in the end row.

**Tile block.** `ExtrudeGeometry`, rounded square, outer size 0.94 (so a 0.06 gap), corner radius 0.09, height 0.24, bevel
0.02. One shared geometry; materials `[top, side]`, both `MeshBasicMaterial`. No lights, no shadow maps.

- Top: the 512 px tile picture. Unlit `color #DADADA`, lit `#FFFFFF` (200 ms); ground tiles are always `#FAFAFA`. Trail light
  must be visible in this alone.
- Side: vertex colours. The upper 25% is the theme's grass lip, below it soil; multiply by 1.0 for the wall facing the
  camera, 0.80 for left and right, 0.66 for the back.

**Tray.** One rounded slab under the 5x3 board, 5.24 x 3.24, height 0.10, top at y = -0.22, theme tray colour. The dark gaps
between tiles come from it. Under it one soft shadow plane (canvas-drawn blurred rectangle), 6.0 x 4.0, black .35.

**Pads.** The same block at 0.19 height, top at y = -0.03, radius 0.16, straight tile picture, always lit, no bevel, own soft
shadow. Lower and rounder, so they do not look turnable.

| Theme | Levels | Grass lip | Soil | Tray | Sprite tint | Backdrop | Specks |
|---|---|---|---|---|---|---|---|
| Morning | 1-3 | `#7FA648` | `#6B4A2E` | `#2B3A1C` | `#FFFFFF` | `bg-meadow` | 6 pale seeds `#FFF8DC` |
| Autumn | 4-6 | `#C98A3A` | `#6A4128` | `#3E2817` | `#FFF4E2` | `bg-autumn` | 6 falling leaves `#D9772B`, `#E8B23C` |
| Night | 7-8 | `#3F6B78` | `#2C3350` | `#141C33` | `#C4CFF2` | `bg-night` | 8 fireflies `#FFE27A` |

Specks: small DOM elements with a CSS transform and opacity animation, 9 to 16 s each. They fly only in the top 22% of the
screen and the outer 8% at each side, never over the middle of the board. A seed is 6 to 9 px with a glow of `0 0 10px 3px`,
a firefly 5 to 7 px with `0 0 10px 6px`, both at alpha .8. No specks
under reduced motion, at `?anim=0` or at low quality; they stand still while the game is paused. Theme change: backdrops
cross-fade over 700 ms.

**Backdrop.** A clearing seen from straight above, tree crowns round the edge. It covers the stage. To keep the crowns in
view, stretch it up to 12% on one axis before cropping. In the tall layout it is turned a quarter, like the board. A radial
gradient on top darkens the corners by .22 (night .40). At night a soft pool of moonlight lies at the top of the clearing, over
that darkening (`radial-gradient(60% 55% at 50% 18%, rgba(190,215,255,.24), transparent)`); it is still light, so it stays
under reduced motion.

### 3.2 Fit, and the phone decision

**Decision: turn the whole view a quarter on tall screens.** The level data, tile angles and art stay the same: the art is
seen from straight above, so it has no "up". Two sizes are worked out, the larger tile wins (needs 5% more to switch back):

| | Wide | Tall |
|---|---|---|
| Content box, units | 7.9 x 4.7 | 3.5 x 7.6 |
| Turn of the board group about Y | 0 | +90 degrees (counter-clockwise from above): start at the bottom, tree at the top |
| Tile (c, r) on screen | column c, row r | column r, row 4 - c counted from the top |
| Tree height | 2.4 | 2.0 |
| Michael's height | 1.25 | 1.15 |

Computed tiles: 1440x900 studio about 137 px; phone 390x844 in the studio about 79 px (49 px if not turned), full screen
about 93 px; landscape phone 844x390 about 70 px. Michael climbs up to his tree, which feels right.

Space kept for the HUD: wide, 72 px on top; tall, 64 px on top and 76 px at the bottom; height under 480 px, nothing on top,
72 px at the left and right. The board stays put between levels: always fit the full content box, whatever the rows.

### 3.3 Sprites

`THREE.Sprite`, `center (0.5, 0)`, `alphaTest 16/255`, no depth test, drawn in this order: tray, tiles, gold line, soft
shadows, rings and roots, acorns, bridge deck, Michael, tree, falling nuts, leaves.
Mirror by a second texture with `repeat.x = -1, offset.x = 1`. Each stands on a soft oval shadow, 0.7 of its width, black .28.

**Michael** has 5 pictures: `sit`, `run-a`, `run-b`, `cheer` (a hazelnut in his paws), `eager` (standing tall, looking up).

| Moment | What he does |
|---|---|
| Waiting | every 3 to 6 s, at random, one of: a breath (scale y 1.03, 500 ms), a tail-side sway (turn 3 degrees and back, 420 ms), a look at the tree (hop 0.06, 220 ms). In between: still, no frames drawn |
| A tile is turned | leans 4 degrees toward it for 250 ms |
| Trail grows | one hop, 0.12 high, 240 ms. From half of the shortest solution on he uses `eager` and hops 0.22 high, 320 ms |
| Trail breaks | back to `sit`, squash 0.94 for 300 ms. Never sadder than that |
| Tapped | hop 0.25, 320 ms, and the short chatter. Each third tap: a full flip (360 degrees, 450 ms) |
| Run | one hop a tile, `0.16 * abs(cos(PI * d))` high, `d` being the place on the path in tiles (0 at the near edge of the first tile), so that he lands in the middle of each tile; `run-a` from a landing to the top of the hop, then `run-b`; leans 8 degrees into corners; faces the screen direction he moves in, keeps the last one when moving straight up or down |

**Tree.** Sways 1 degree at every win and every hint. Tapped: shakes 3 degrees for 300 ms and one nut drops: a toy. In autumn
(levels 4 to 6) the green parts of the picture are recoloured amber, once, on a copy, so that the painted shading stays: per
pixel `k = clamp((g - r + 6) / 22, 0, 1)`, mixed by `k` toward `(min(255, 1.22 g), 0.86 r, 0.55 b)`, alpha kept. Levels 1 to 3, 7,
8 and the title keep the painted tree; so does any level when the copy cannot be made.

### 3.4 Tiles: angles, trace, win

Quarter turns clockwise. Angle 0: straight = left-right, corner = top-right. Side bits: top 1, right 2, bottom 4, left 8;
a clockwise turn shifts the bits left. Tile pictures are stored at angle 0.

The trace starts at the start pad, enters by the left side of (0, start row), leaves by the joined side, goes on; the bridge
passes straight through; a tile without that opening stops it. **Won = it leaves by the right side of (4, end row).** Never
compare angles with a stored answer. The stored solution serves hints, best turns and tests only.

**Turning.** The state changes at the tap; the picture follows.

| Step | Value |
|---|---|
| Pointer down | tile sinks 0.05 and shrinks to 97%, 60 ms |
| Turn | 90 degrees in 190 ms, ease-out-back with about 6 degrees of overshoot, lift `0.34 * sin(pi*k)` so its corners pass over its neighbours |
| More taps during a turn | add 90 degrees to the target; move from where it is now, 150 ms each. Never drop a tap |
| Landing | 5 blades and leaves puff out, 300 ms |
| Fit | after a tap or the second hint press that does not win, when all of its turns have ended: a spark on each seam where a turned tile now meets a neighbouring tile that opens toward it and is not on the trail, and one soft tick (3.10) however many seams. Pads do not count; rooted tiles and the bridge do. Spark: 0.22, `#FFF6E0`, on the seam, 250 ms, opacity `sin(PI * k)`, scale .7 to 1; under reduced motion it only fades. `Start again`, the wind and the rising of a new board make none |

**Gold line.** A strip along the middle of the trail, 0.01 above the tile, built in travel order so that `setDrawRange`
reveals it. Core width 0.20, soft edges to 0.32 (vertex alpha), colour `#FFC928`, opacity .62 (night `#FFE27A`, .75).

- Seams: within 0.035 of every seam between two tiles, and over the whole gap to each pad, the line is almost solid (alpha
  .95, `#F5C94B`, night `#F0D882`), with the same soft side edges, so that the path reads as one ribbon across the gaps.
- Ends: it fades in over its first 0.3 of a tile (less where the start pad is nearer). Once won it also fades out over its last
  0.3; an open head is not faded, the paw mark stands there.
- A thin light line runs along its middle: 0.05 wide, `#FFF1B8`, opacity .35, edge about 0.01.
- Grows 60 ms per tile, with a small star at its head. Growth waits until the tiles on it have stopped turning.
- Breaks: the lost part fades in 180 ms. No red, no shake.
- At rest: still. At its head stays a small paw mark (0.22), so progress does not rest on colour alone.

**Special tiles**

| Tile | Look | Tapped |
|---|---|---|
| Ground (levels 1, 2) | `ground` picture, block 0.10 high | a puff of leaves, soft rustle. Not a turn |
| Rooted (level 6) | two clumps of roots and stones (`roots.webp`, 0.30 each, centres 0.31 from the middle, tint `#A88058`, the second turned 180 degrees) on opposite corners, never over the path: a corner tile takes the two corners its arc does not touch, a straight either pair; bark-brown lip `#7A5A3C`; block 0.06 lower | wobble 3 degrees twice in 220 ms, dull knock. Not a turn |
| Bridge (level 7) | a straight tile top to bottom, with `bridge.webp` (1.0 x 0.40) lying across it from left to right | same as rooted |
| Linked pair (level 8) | both carry the same thin inset ring, 0.025 wide, white at .85 before its tint, and one small corner badge (0.15 to 0.18) with a dark outline `#1C3347`: pair A blue `#7CC4F5` with a circle, pair B coral `#FF9E7A` with a diamond | both turn together, second one 40 ms later; counts as 1 turn; rings flash white 150 ms |

On the bridge Michael goes under first (deck drawn over him), then across the top (he is drawn over the deck).

**Acorns.** `acorn.webp`, 0.42 high, at the tile's centre, standing upright, does not turn with the tile. Off the trail:
tint `#B8B8B8`. Joined: full colour, pops to 1.25 and back in 220 ms, chime. Left again: dims, no sound.

### 3.5 The levels

The boards are the tested ones from `Research/game-design.md`; all eight were solved again by exhaustive search for this file
and the solution counts and best turns agree. `I` straight, `L` corner, `X` bridge, `.` ground. Positions are (column,row).

| # | Name | Theme | Rows: start, end | Tiles | Starting angles | Acorns | Extra | Best | 3 stars up to | 2 stars up to |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | First steps | Morning | 1, 1 | `..... IIIII .....` | `00000 00110 00000` | | | 2 | 6 | 8 |
| 2 | Over the hill | Morning | 1, 1 | `.LIL. IL.LI .....` | `00110 10011 00000` | | | 11 | 15 | 26 |
| 3 | Lost in the leaves | Morning | 0, 2 | `ILLLI LILLL LLLLI` | `13301 30232 22031` | (1,2) (2,1) (3,2) | | 18 | 22 | 40 |
| 4 | The acorn detour | Autumn | 0, 0 | `IILLI ILLLL LLIIL` | `11301 12110 12110` | (1,2) (3,2) (4,1) | | 24 with acorns, 12 without | 28 and all acorns | 52 |
| 5 | The long way home | Autumn | 0, 2 | `IIIIL LIIIL LIIII` | `11110 21111 21111` | (4,0) (2,1) (0,2) | | 20 | 24 | 44 |
| 6 | Old roots | Autumn | 2, 0 | `LILLI ILIIL LILLL` | `31331 00101 01123` | (0,0) (2,2) (3,0) | rooted (1,1) (2,1) (4,1) | 18 | 22 | 40 |
| 7 | The bridge | Night | 0, 0 | `IILIL LIXLI LILLL` | `11113 21030 21122` | (2,2) (0,1) (4,2) | bridge (2,1) | 21 | 25 | 46 |
| 8 | Twin tiles | Night | 0, 2 | `LLLLL IIIII LLLLL` | `30330 00000 12111` | (0,2) (2,0) (3,2) | linked (1,0)+(1,2), (3,0)+(3,2) | 25 | 29 | 54 |

Solutions, for hints and tests:

```text
1  01 11 21 31 41
2  01 11 10 20 30 31 41
3  00 10 11 12 22 21 31 32 42
4  00 10 20 21 11 12 22 32 42 41 31 30 40   (long, all acorns)
   00 10 20 21 31 30 40                     (short, no acorns)
5  00 10 20 30 40 41 31 21 11 01 02 12 22 32 42
6  02 01 00 10 20 21 22 32 31 30 40
7  00 10 20 21 22 12 02 01 11 21 31 32 42 41 40
8  00 01 02 12 11 10 20 21 22 32 31 30 40 41 42
```

**Changes from the research, and why**

- Acorns first appear in level 3, where the only trail collects them all: the player learns what they are before they are a
  choice. Levels 5 to 8 have them too, so that every later run has something to grab.
- Level 4: the acorns moved so that all three lie on the long way only. The short way now gets none: the choice is plain.
- Three stars at best + 4, not + 2. One tap too many costs four turns; one slip should not cost a star.
- "Holding hands" became "Twin tiles", "The long snake" became "The long way home".
- All levels are open from the start. Nobody is locked out, and level 5 can be shown to a friend in one tap.

**Scrambles.** First visit: the angles in the table. `Again` on the win card: random angles from a seeded generator
(`?seed=` fixes it; never `Math.random` in the rules). Rooted tiles and bridges keep theirs; a linked pair starts from its
solved angles and is turned as a pair. Throw a scramble away if it is solved, if its trail already covers more than a third
of the solution, or if its best is under 60% of the table's. Best is worked out: for each valid solution, add the clockwise
turns every tile or pair needs; take the smallest (level 4: the solution with all acorns). Level 1 never changes.

**Picking pictures.** Give each board tile a picture of its type from the theme's pool, seeded by level, no repeat until the
pool is used up; add nothing else. Two equal pictures may not touch.

### 3.6 Title, HUD, map

The game's own look: cream paper pills on the forest. Paper `#FFF6E0`, ink `#4A2F1B`, edge `0 3px 0 #C9A56B` under each pill
(the pill sinks 3 px when pressed), soft shadow `0 6px 16px rgba(20,14,6,.35)`. Main button: `#FFC928`, ink `#3A2405`, edge
`#C98F12`. Archivo, weight 700, `font-stretch: 112%`. Focus: 3 px `#FFFFFF` inside 3 px `#2A1A0C`.

**Title screen.** Level 1's scene behind it, trail whole. `Nuts for Michael`, 800, `font-stretch: 125%`,
`clamp(34px, 7vw, 84px)`, cream `#FFF6E0` with a 0 4px 0 `#4A2F1B` shadow, in the upper third; three hazelnut pictures as
decoration round it. Main button `Play` (72 px high, 180 px wide) below the board. That click also starts the sound. If there
is progress, `Play` goes to the first level without a star and a second pill says `Levels`.

**HUD**

| Place | Wide | Tall |
|---|---|---|
| Top left | pill: `Level 3` and the name; tapping it opens the map | same, name hidden under 420 px |
| Top centre / right | acorn picture with `0/3` (levels with acorns), then `Turns 0`, and from 900 px wide and 480 px high, smaller, the best for this board: `Turns 3 / best 11` | right, without the best |
| Buttons | top right, 52 px round, gap 10: hint, start again, sound, music | bottom row, 52 px, centred |
| Height under 480 px | level pill top left; turns under it; buttons in a column at the right, 48 px | |

Button names (label and tooltip): `Hint`, `Start again`, `Sound on` / `Sound off`, `Music on` / `Music off`. Icons are line
drawings in ink, 24 px: bulb, round arrow, speaker, note; off = a slash through it.

**Map.** A sheet over the dimmed scene (`rgba(16,20,10,.55)`), `Levels` as title, 8 round-cornered cards, 4 x 2 (tall 2 x 4),
each a small crop of its theme's backdrop, the big number, the name, three small stars, the current one with a gold ring.
Under them `12 of 24 stars`, and a quiet text button `Clear my stars` (asks: `Clear all stars?` `Keep them` / `Clear`).

**Storage.** `nb3.game.sample-01` = `{ v: 1, stars: [8 numbers], last, sfx, music }`. A result never goes down. Any storage
error is ignored.

### 3.7 Stars, hint, start again

- One star for arriving; two and three by the table (level 4 also needs all acorns for three). Turns count taps that turned
  something. `Start again` returns to the starting angles and to 0 turns: tiles spin back together in 300 ms.
- **Hint**, two steps. Take the solution that shares the longest beginning with the current trail (tie: the one with more
  acorns). First press: the first wrong tile on it glows white twice (700 ms) and Michael leans to it. Second press while
  that tile is still wrong: it turns itself right; those turns are counted. No price, no message. A rooted tile is never
  hinted; for a pair, both glow and turn.
- After 40 s without progress the hint button breathes once (scale 1.12, 500 ms), and again only after another 40 s.

### 3.8 Learning without text

1. **The wind** (first time in level 1). The trail is whole and gold. Michael takes one hop. 500 ms later a gust passes from
   left to right: leaves fly, tiles (2,1) and (3,1) spin out of place, the gold goes out behind them, he hops back and looks
   at them. 1.8 s in all; any tap skips it. The goal is now clear without a word.
2. **The paw.** 2 s without a tap in level 1: a cream paw print taps tile (2,1), sinks with it, and lifts, every 1.6 s.
   It goes for ever at the first turn.
3. Every other level: tiles rise from below, 0.5 up, 40 ms apart by column, 260 ms each, with quiet clicks. Input works at once.
4. Level 3: at the start the acorns hop one after the other. Level 4: they do it twice, and Michael leans to each.
5. Level 6: at the start the three rooted tiles shrug. Level 8: each pair blinks its ring in turn.

### 3.9 The win (about 4 s with a long trail)

| Time | Picture | Sound |
|---|---|---|
| 0 | last tile lands. Input stops. The last piece of gold runs to the tree | scale notes end |
| +150 ms | quiet | silence |
| +0 (call it T) | **Ding.** A white band runs along the whole gold line, start to tree, 350 ms; tiles on the trail bob 0.06 in a wave; view zooms to 104% over 400 ms | bell |
| T + 350 | he crouches (scale y 0.85, 120 ms), then runs along the player's own trail through the tile middles, one hop a tile, 2700 ms shared by the tiles but never under 180 ms or over 260 ms a tile. Where he lands: a small puff, and the tile dips 0.04 for 120 ms (reduced motion: neither). Acorns he passes fly to the acorn counter in 350 ms | at each landing feet, and the tile's note of the trail scale (the note no more than once in 90 ms on a slow machine); chatter, one note per acorn |
| arrival | he jumps onto the goal pad (0.5 high, 300 ms), the tree shakes 4 degrees and 18 leaves (9 at low quality) burst from its crown, fall turning and fade, 900 ms, in the colour of the theme's lip (autumn `#D9772B` and `#E8B23C`; reduced motion: none); 9 hazelnuts (sizes .30, .22, .26, .20, .28, .24, .21, .27, .23) fall, bounce once and roll, three of them out onto the grass; he shows `cheer` and hops 3 times | grab, chatter, chord; the nuts knock 400 ms after the arrival (reduced motion: at once), also when a tap skips on before that |
| + 900 | the win card comes, 260 ms. Stars land one by one, 180 ms apart, from 1.6 to 1.0 | one note per star |

A tap anywhere from T + 350 on skips to the win card. The scene stays in view: the card is 360 px wide (tall: width minus 24 px),
never over Michael and the tree. In the wide layout, on a window 480 px high or more with room between the top buttons and the
first row of tiles for the card and 12 px to spare, it drops in from above and stands in the middle of that room, centred. Else
it slides up and sits at the bottom centre, 16 px from the edge.

Win card: big line by stars: three `Perfect trail!`, two `Lovely trail!`, one `He made it!`. Under it `22 turns. Best: 18.`
When level 4 was won the short way: `He made it, but the acorns are still out there.` Buttons: main `Next level`, pill
`Again`. Keys: Enter or N = next. The card's main button takes the focus.

**After level 8:** main button `The end`. The tree is hung with 24 places; one hazelnut flies up for every star won, 60 ms
apart, up the scale. Title `The tree is full of nuts!` when 24 of 24, else `Michael is home.` and `18 of 24 stars`.
Buttons `Levels`, `Play again`.

### 3.10 Sound

All made with Web Audio. Chain: voice, then `sfx` bus (0.8) or `music` bus (0.16), then master 0.7, then a
`DynamicsCompressor`. Start on `Play`. Resume on later clicks if not running; suspend when hidden. Every envelope: 4 ms attack,
exponential fall to 0.0001. Sound and music are both on after `Play`, muted separately, remembered.

**The trail scale** (step 0 to 14): `G3 A3 C4 D4 E4 G4 A4 C5 D5 E5 G5 A5 C6 D6 E6`
(196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5 Hz).

| Sound | Recipe |
|---|---|
| Turn | triangle from 420 to 260 Hz in 60 ms, gain .25, plus 18 ms of noise through a band-pass at 2.2 kHz, gain .15. Pitch varies by up to 4% |
| Trail grows | the note of the new length: triangle + sine one octave up at .3, 220 ms, gain .22. When several tiles join at once: only the last three notes, 60 ms apart |
| Trail breaks | sine 196 to 165 Hz, 180 ms, gain .10 |
| Fit (a turned tile meets a neighbour off the trail) | triangle 480 Hz, no glide, 45 ms, gain .10 |
| Passed tile (Michael lands on it) | the note of its step: triangle, gain .11, + sine one octave up at .3, 220 ms |
| Knock (rooted) | sine 140 to 90 Hz, 90 ms, gain .35 |
| Rustle (ground, gust) | noise, band-pass 900 Hz to 2.5 kHz, 180 ms, gain .10; the gust 900 ms, swelling |
| Acorn joined | sine E6 then G6 (1568), 70 ms apart, 160 ms each, gain .14 |
| **Ding** | bell on C6 (1046.5): sines at 1, 2.0, 2.76 and 5.4 times, gains .5 .2 .22 .08, falls 1.6, 1.1, .7, .25 s; 90 ms later the same on G6 at 60% |
| Chatter ("k-k-k-k") | 9 square pulses, 28 ms each, 52 ms apart, each falling from 1900 to 1250 Hz, band-pass 1.7 kHz (Q 3), gain .12, pitch varies 8%. Short form: 3 pulses |
| Feet | noise tick 12 ms, high-pass 3 kHz, gain .05, every 70 ms |
| Acorn picked up | next of C6 E6 G6, triangle, 140 ms, gain .2 |
| Nuts fall | 9 short knocks, sine 500 to 900 Hz at random, 40 ms, gain .12, at each bounce |
| Win chord | C4 G4 C5 E5 G5, triangle, 35 ms apart, 1.4 s, gain .12 each |
| Star | G5, C6, E6 for first, second, third, with a bell partial at 2.76, 500 ms, gain .2 |
| Button | sine 660 Hz, 40 ms, gain .10 |

**Music.** 8 bars, 4/4, 96 bpm, looped. One character = one eighth note, `-` = rest. Scheduled 100 ms ahead from a 25 ms timer.

```text
melody  1  E5 -  G5 -  A5 G5 E5 -      5  E5 -  G5 -  C6 A5 G5 -
        2  C5 -  E5 -  G5 E5 C5 -      6  A5 -  G5 -  E5 D5 C5 -
        3  A4 -  C5 -  D5 C5 A4 -      7  A4 -  C5 -  E5 D5 C5 -
        4  D5 -  -  E5 D5 -  -  -      8  D5 -  B4 -  C5 -  -  -
bass (beats 1 and 3)  C3 G3 | A2 E3 | F2 C3 | G2 D3 | C3 G3 | A2 E3 | F2 C3 | G2 C3
```

Melody voice: marimba = sine + sine at 4 times the pitch (gain .25, 60 ms), fall 350 ms. Bass: sine, 500 ms, gain .8.
Shaker: noise tick 25 ms, high-pass 6 kHz, gain .06, on every second eighth. Every second time round the melody rests in bars
1 to 4 so the ear gets a break. Night: 80 bpm, low-pass 1.8 kHz, no shaker. On a win the music dips to 30% and stays there
until the win card comes (or another level opens), then returns with a time constant of 0.2 s.

### 3.11 Keyboard, screen reader, reduced motion

- Tile buttons lie exactly over the projected tiles, whole cell, no gaps, `touch-action: manipulation`. One tab stop; arrows
  move by what is seen on screen (also in the tall layout). Enter or Space turns. R start again, H hint, M sound, N next, L or Esc map.
- Focused tile: a cream ring 0.05 wide with a dark edge, on the tile top.
- Labels: `Row 2, column 3, straight trail, left to right`; `corner, top to right`; `rooted, cannot turn`; `bridge`; `grass`;
  add `, on the trail` and `, acorn`. Live line, polite: `The trail reaches 5 tiles.`; at the win: `The trail is whole. Michael reached his nuts. Three stars.`
- Reduced motion: tiles turn in 80 ms with no lift or overshoot; no puffs, specks, zoom, waves, gust or idle moves; Michael
  slides along the trail without hops, 100 ms per tile; nuts appear on the pad; the card fades. All sounds stay. The wind intro
  becomes: whole trail for 700 ms, then the scrambled board.
- One soft flash at the win at most. No timer, no lives, no way to lose.

### 3.12 Drawing only when needed

- A frame is drawn only while something moves. Idle = no frames. Pixel ratio at most 2; if frames take over 40 ms ten times in
  a row: ratio 1, half the puffs, no idle moves.
- Animations read the clock, never add up frame steps, so slow machines jump instead of crawl.
- Load the current theme only; fetch the next one after a win on the level before it.
- WebGL missing or lost: the backdrop, Michael and `This game needs WebGL, and this browser cannot start it.`; the studio gets `failed`.
- Test helpers: `?level=5`, `?seed=7`, `?anim=0`, `?mute=1`, and the read-only `window.__game.state()` from `Research/web-tech.md`.

---

## 4. The art

### 4.1 Free: from what is already paid for

Sources are the spike's `level-v3`, `level-v2` and `squirrel-alpha`, and the Lighthouse sample's layers.
Cut tiles by fractions of the frame: cell (c, r) of a 2720x1530 sheet starts at `(160 + 480c, 45 + 480r)`, 480 px. Turn each cut
clockwise by the number in the table (lossless), so that it lies at angle 0, then scale to 512 and save WebP, quality 84.

| Files in `S1/art/` | From (sheet cell: clockwise quarter turns) |
|---|---|
| `meadow-i1..i7.webp` | v3: 01:1, 11:1, 22:0, 32:0, 31:0, 30:0, 40:0 |
| `meadow-l1..l8.webp` | v3: 02:1, 00:3, 10:2, 12:0, 42:1, 41:2, 21:0, 20:3 |
| `meadow-l9..l11.webp` | v2: 00:3, 12:0, 42:1 |
| `sheet-meadow.webp` | v3 whole, 1360x765, quality 80: Assets tab only |
| `michael-sit.webp` | `squirrel-alpha`: drop blobs under 0.1%, trim, 512 px high |

Check after cutting: put 9 random tiles at angle 0 and at 180 next to each other and look. If a step at the openings shows,
run the spike's opening snap (variant B, free) on the sheets first.

For the chooser, in `NBS/art/`:

| File | Size | From |
|---|---|---|
| `box-back.webp` | 864x864 | Lighthouse background, crop x 200 to 1064, full height |
| `box-clouds.webp`, `box-lighthouse.webp`, `box-boat.webp` | as they are | the three cut-out layers |
| `cube-i1.webp`, `cube-i2.webp`, `cube-l1.webp`, `cube-l2.webp`, `cube-l3.webp` | 256x256 | `meadow-i1, i3, l1, l4, l7` |
| `cube-ground-a.webp`, `cube-ground.webp` | 256 and 512 | `meadow-g1`, `meadow-g2` (call 4) |
| `cube-squirrel.webp`, `cube-tree.webp` | 360 and 520 high | `michael-sit`, `tree` (call 2) |

`GS/art/card-sample-01.webp`, 960x600: a screenshot of level 3 at its start (gold on two or three tiles, Michael and the tree in
view, HUD hidden), taken in the test browser when the game is done.

Drawn in code (canvas or SVG): shadows, gold line, star, leaf and grass puffs, paw, rings and badges, icons, specks.

### 4.2 The paid calls, in this order

Only through the team's paid-call script, which logs and guards the budget. Prompts exactly as written. `REF` in order.
Look at each answer before the next call. After any call: one retry at most, except calls 5 and 7 (two).

| # | Label and output | Size, aspect, background | References | Est. |
|---|---|---|---|---|
| 1 | `michael-poses` -> `michael-run-a, -run-b, -cheer, -eager.webp`, up to 512 high (`eager` stands taller: up to 560) | 1K, 4:1, transparent | `squirrel-alpha.png`; guide A | $0.046 |
| 2 | `tree` -> `tree.webp`, 768 high | 1K, 3:4, transparent | `squirrel-alpha.png` | $0.044 |
| 3 | `props` -> `acorn, hazelnut, roots.webp` (256), `bridge.webp` (512x205) | 1K, 1:1, transparent | `squirrel-alpha.png`; guide B | $0.046 |
| 4 | `ground` -> `meadow-g1..g4.webp`, 512x512 (four quarters) | 1K, 1:1, opaque | `level-v3.jpg` | $0.042 |
| 5 | `bg-meadow` -> `bg-meadow.webp`, 2048 wide, quality 78 | 2K, 3:2, opaque | `level-v3.jpg` | $0.072 |
| 6 | `autumn-tiles` -> `autumn-i1..i7, -l1..l8`, `sheet-autumn` | 2K, 16:9, opaque | `level-v3.jpg` | $0.073 |
| 7 | `night-tiles` -> `night-i1..i7, -l1..l8`, `sheet-night` | 2K, 16:9, opaque | `level-v3.jpg` | $0.073 |
| 8 | `bg-autumn` -> `bg-autumn.webp` | 2K, 3:2, opaque | answer of 5 | $0.073 |
| 9 | `bg-night` -> `bg-night.webp` | 2K, 3:2, opaque | answer of 5 | $0.073 |

**Sum $0.54.** With up to five retries about $0.85. **Stop at $0.95 for this list**, whatever is missing.
Calls 1 to 5 ($0.25) are the "must" art. If 6 to 9 are cut, the themes are made by tint (4.4).

Guide A (PNG, 2048x512, white): four boxes of 512, 3 px grey `#9AA0A8` outlines, a grey line across all at y = 470.
Guide B (PNG, 1024x1024, white): 2 x 2 boxes, same outlines.

#### Prompt 1: michael-poses

```text
Image 1 is the character: this exact squirrel, with the same face, the same reddish-brown fur, the same cream belly, the same ear tufts, the same big fluffy tail, the same soft outline and hand-painted storybook style. Image 2 is only a layout guide: four equal boxes in one row, with a floor line.

Draw this same squirrel four times, once in the middle of each box, always the same size and proportions, seen from the side and facing right. The whole body and the whole tail stay inside the box with a clear margin on every side.

Box 1: running fast, stretched out in the air, front legs reaching forward, back legs reaching back, tail streaming behind.
Box 2: running fast, body gathered, all four legs tucked together under the belly, tail curved up behind.
Box 3: sitting up very happy, eyes shut with joy, hugging one large round hazelnut to its chest with both front paws.
Box 4: standing tall on its back legs, stretched up, looking up and to the right with wide hopeful eyes, front paws held together.

The feet in boxes 2, 3 and 4 stand on the floor line. Do not draw the boxes or the floor line. The four squirrels are the only things in the picture: no ground, no grass, no shadow, no glow, no text. Fully transparent background.
```

#### Prompt 2: tree

```text
Image 1 only shows the drawing style: hand-painted storybook, soft clean outline, warm colours, gentle even shading. Do not draw the squirrel.

Draw one whole hazel tree for a gentle children's game, seen from the front and slightly above. It is short and sturdy: a thick friendly brown trunk with a few roots at its foot, and one big round crown of fresh green leaves. The crown is full of ripe nuts: about fifteen large round golden-brown hazelnuts in little green husks, much bigger than real ones, spread evenly over the whole crown and easy to see even when the picture is small.

The whole tree is visible with a clear margin, the foot of the trunk at the bottom centre. The tree is the only thing in the picture: no ground, no grass, no shadow, no glow, no animals, no text. Fully transparent background.
```

#### Prompt 3: props

```text
Image 1 only shows the drawing style: hand-painted storybook, soft clean outline, warm colours, gentle even shading. Do not draw the squirrel. Image 2 is only a layout guide: four equal boxes, two by two.

Draw one object in the middle of each box, with a clear margin on every side:
Top left: one large acorn standing upright, shiny golden-brown nut, darker textured cap with a short stem on top, seen from the side.
Top right: one large round hazelnut, warm brown and shiny with a paler flat end, seen from the side, without leaves.
Bottom left: a small tight clump of twisted brown tree roots with two mossy grey stones between them, seen from straight above.
Bottom right: a short straight wooden footbridge seen from exactly straight above, lying from left to right and almost as wide as its box: about nine warm brown planks side by side across it and one long rope rail along its upper and one along its lower edge. It is a plain long rectangle, two and a half times as long as it is high.

Do not draw the boxes. The four objects are the only things in the picture: no ground, no grass, no water, no shadow, no glow, no text. Fully transparent background.
```

#### Prompt 4: ground

```text
Image 1 shows the style and the ground to match: the same hand-painted storybook grass, the same greens, the same small leaves and flowers, the same scale.

Paint only this grassy ground, filling the whole picture, seen from exactly straight above: soft moss, short grass, a few fallen leaves, tiny pebbles, little twigs and small flat blossoms, all small, lying flat and spread evenly. There is no trail, no sand and no bare earth anywhere.

Completely flat, even light with the same brightness in every part of the picture, so that it looks right when turned in any direction. No cast shadows, no light direction, no darker corners. No lines, no borders, no text, no people, no animals, no buildings.
```

#### Prompt 5: bg-meadow

```text
Image 1 only shows the style to match: hand-painted storybook game art, the same greens and the same warm, calm mood. Do not copy its trail.

Paint a quiet clearing in a forest, seen from exactly straight above, like a map: the background on which a board game will lie. All around the edge of the picture stands a ring of round, leafy tree crowns and bushes, seen from above, in several rich greens, thick in the four corners and reaching in about one seventh of the picture from every side, with a loose, natural inner edge. Everything inside the ring is open, calm grass in one soft green, slightly darker and softer than in image 1, with only very faint, small details. The large middle stays plain and empty.

A strict top-down view: no perspective, no horizon, no trunks seen from the side. Soft, even light with no direction, so that the picture also looks right when turned a quarter. No trail, no path, no water, no rocks in the middle, no people, no animals, no buildings, no text, no frame.
```

#### Prompt 6: autumn-tiles

```text
Edit this picture: change only the season, from summer to golden autumn. Keep the layout exactly.

The sandy trail stays exactly where it is now, with the same centre line, the same width, the same curves and the same smooth pale sand, clearly lighter than everything around it. It meets the left and right edges of the picture at the same heights as now. Add no trail and remove none.

The ground around it becomes an autumn forest floor: short grass turned olive and golden, with many small fallen leaves in amber, orange and rusty red, a few tiny twigs and pebbles, all lying flat, small and spread evenly. No leaves lie on the trail.

Seen from exactly straight above, with completely flat, even light: no cast shadows, no light direction, no darker corners, nothing standing up, because the picture will be cut into squares that get turned. The same hand-painted storybook style. No lines, no borders, no text, no people, no animals.
```

#### Prompt 7: night-tiles

```text
Edit this picture: change only the time of day, from day to a clear moonlit night. Keep the layout exactly.

The sandy trail stays exactly where it is now, with the same centre line, the same width and the same curves. In the moonlight it is pale silvery cream, much lighter than everything around it and easy to see. It meets the left and right edges of the picture at the same heights as now. Add no trail and remove none.

The ground around it becomes night grass in deep teal and blue-green, rich and friendly and not black, with the same small leaves and tiny flowers in soft pale blue and lilac, all lying flat, small and spread evenly.

Seen from exactly straight above, with completely flat, even moonlight: no cast shadows, no light direction, no darker corners, no glowing spots, nothing standing up, because the picture will be cut into squares that get turned. The same hand-painted storybook style. No lines, no borders, no text, no people, no animals.
```

#### Prompt 8: bg-autumn

```text
Edit this picture: change only the season, from summer to golden autumn. The tree crowns around the edge turn amber, orange, rusty red and gold, a few stay olive green. The open grass in the middle turns soft olive gold, calm and plain, with a few very faint small fallen leaves. Every tree crown keeps its place, shape and size, and the open middle stays as large and as empty as it is now. The same strict view from straight above, the same soft light without direction, the same hand-painted storybook style. Change nothing else. No trail, no people, no animals, no text.
```

#### Prompt 9: bg-night

```text
Edit this picture: change only the time of day, from day to a clear moonlit night. The tree crowns around the edge become deep blue and dark teal with soft silvery moonlight on their leaves. The open grass in the middle becomes calm, plain deep teal, a little lighter than the trees, friendly and not black. Every tree crown keeps its place, shape and size, and the open middle stays as large and as empty as it is now. The same strict view from straight above, the same soft light without direction, no moon, no glowing spots, the same hand-painted storybook style. Change nothing else. No trail, no people, no animals, no text.
```

### 4.3 Accept or paint again

| Call | Must hold |
|---|---|
| 1 | real alpha (corners 0); four squirrels, one per box, none touching the next; clearly the same animal as `michael-sit`; correct number of legs; facing right. One bad pose of four: keep the other three, use `sit` for it, no retry |
| 2, 3 | real alpha; nuts readable at 200 px height; bridge straight and seen from above. If only the bridge fails: draw 9 planks in code |
| 4 | brightness of the four quarters within 5%; no sand |
| 5 | middle 70% x 66% calm; crowns on all four sides; no horizon |
| 6, 7 | the spike's `measure.py` against its template `t3n`: 60 of 60 sides right, no opening more than 3% off. Then cut with the v3 row of 4.1 |
| 8, 9 | same ring of trees; readable next to the tiles of its theme |

Sprites: drop blobs under 0.1%, treat alpha under 16 as empty, trim, and scale all Michael poses by **one** factor so that his
head is as large as in `michael-sit`. Anchor bottom centre. All of `S1/art/` together under 4 MB.
`S1/art/manifest.json` lists every file: name to show, group, width, height, how made, prompt. No cost, no paths of the machine.

### 4.4 If the money or the time runs out

- No autumn or night tiles: multiply the meadow tile tops by `#FFD9A0` (autumn), `#7F96D6` (night), and the backdrop with a
  `mix-blend-mode: multiply` layer of the same colour. Good enough to ship; sides and tray keep the theme colours.
- No `bg-meadow`: `#5E8A3C` with the ground tile repeated at 50% opacity and a dark green edge gradient.
- No poses: `sit` alone, hopping, tilted 12 degrees forward while running.

---

## 5. What to build first

**Must** (stop here and it is already a real product)

1. Chooser with both cubes, hover, focus, tap, phone, reduced motion.
2. Game Studio: projects, new project with saved notes, Sample 01 page, Preview and Assets tabs, key dialog, phone tabs.
3. Game: blocks, tray, backdrop, tap to turn with queue, trace, gold line, tint of lit tiles, wide and tall fit.
4. Levels 1 to 5 as data, checked by a solver; title screen, HUD, map, start again, saved progress.
5. Michael: sit, hop, run along the real trail, cheer. Tree, falling nuts. The full win sequence.
6. Turn, scale, ding, chatter, win chord; sound button. Keyboard, labels, reduced motion, WebGL message.
7. Art calls 1 to 5; autumn by tint.

**Should** (the target for tonight, in this order)

1. The wind and the paw in level 1. 2. Levels 6, 7, 8 (roots, bridge, pairs). 3. Acorns, stars, win card words.
4. Art calls 6 and 7, then 8 and 9. 5. Hint in two steps. 6. Music. 7. Idle moves, tapping Michael and the tree, puffs.
8. Tiles rising at the start; specks. 9. Prompts in the Assets view. 10. New scrambles on `Again`.

**Could**

- The ending after level 8 with nuts for stars. Before it exists, level 8's main button says `Levels`.
- The board tilting 1.5 degrees with the pointer. A dusk tint for level 6. The chooser remembering the last choice.

**Not in v0.2:** building from chat, undo, timer, lives, shop, online scores, T junctions, level editor.

If something must give way: fewer levels before a weaker win; fewer effects before slow taps; tinted themes before a late
night of retries.

### The five looks that decide it

Take these screenshots and look at them; each must make a stranger want to click.

1. Chooser 1440x900, at rest and with the Game cube hovered.
2. Chooser 390x844: both cubes whole on one screen.
3. Sample 01 in the studio, 1440x900, level 3 half solved.
4. Level 4 won, nuts falling, card up; Michael and the tree not covered.
5. Phone 390x844, level 5, tall layout: tiles about 79 px, nothing cut off.

### Not proven yet

- Nobody has played this; difficulty order is a judgement. If level 3 feels harder than 6, swap their places.
- Calls 6 and 7 restyle a painted sheet; the spike only restyled flat templates. Hence the measurement and two retries.
- One sheet with four matching poses was not tried. Hence the "three of four is enough" rule.

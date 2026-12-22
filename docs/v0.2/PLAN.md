# NB3 Studio v0.2: the build plan

`ACCEPTANCE.md` says what is right (ids like PLAY 3). `DESIGN.md` says how it looks, sounds and behaves; numbers and words are
there and are not repeated here. This file says who builds what, in which order, and how the parts fit together.
Where this file and `DESIGN.md` differ, this file wins; the differences are all in section 1.

Short names: `NBS` = `nano-banana-studio/`, `IS` = `NBS/image-studio/`, `GS` = `NBS/game-studio/`,
`S1` = `GS/samples/sample-01/`, `HELD` = the team's folder for checks that wait (outside the repository),
`TS` = the Playwright test space.

## 1. Decisions

1. **Title screen.** Behind the title stands a solved board of its own, not one of the levels: all 15 tiles joined, gold trail
   lit, Michael at the start (top left), the tree at the end (bottom right). `Play` loads level 1. It is drawn in the
   **morning** mood, so that only one theme loads before the first play and the change to level 1 needs no cross-fade. One
   constant holds this: `TITLE = { theme: 'morning', start: 0, end: 2, trail: '00 01 02 12 11 10 20 30 40 41 31 21 22 32 42' }`.
   The title and `Play` may not cover a tile: while the title shows, the board fit keeps this space free: wide 150 px on top
   and 110 px below; tall 130 and 110; height under 480 px 56 and 64, with title 34 px and `Play` 52 px high.
2. **Shared code.** The Game Studio imports the Image Studio's own modules and styles by relative path (section 3.2). No copy, and no
   edit in `IS`. The two added key-dialog lines are put in by the Game Studio after the dialog opens.
3. **One key.** Both studios use `nb3.openrouterKey`. Forget in one forgets in both.
4. **Hidden frame.** A frame hidden by its page does not know it. The studio therefore tells the game `pause` and `resume`.
5. **`Play` with progress** goes to the first level without a star; when all have one, to the level played last.
   `?level=N` skips the title and the wind.
6. **The Image Studio gets no link to the chooser.** It stays exactly as it was; the browser's Back does it.
7. **Fallback art** is a decision in one table (`js/art.js`), not a search for files at run time. The builder looks at which files
   exist and writes the table; missing autumn or night art means the tint of DESIGN 4.4.
8. **The Sample 01 card picture** is taken when the game is finished. Until then that one missing file is reported `NOT RUN`.
9. **Scope.** All of "Must" and "Should" in DESIGN 5 is built. Of "Could", only the ending after level 8. If time runs out, cut
   from the end of job GAME-2, in the reverse order of its list, and say so in `ACCEPTANCE.md`; never cut silently.

## 2. The tree

`MOVE` is the job of Kavana round A (folder move, old-address pages, sample removal, `server.js`, `build/tools/`, starter file).
Its file list is its own approved plan. Everything below assumes it is done.

```text
index.html                         MOVE      leads to nano-banana-studio/
app/index.html, tutorial.html      MOVE      old links
server.js, build/tools/*           MOVE
nano-banana-studio/
  index.html                       CHOOSER
  css/chooser.css                  CHOOSER
  js/chooser.js                    CHOOSER
  art/*.webp                       ART       (being made)
  image-studio/                    MOVE      nobody else edits it
  game-studio/
    package.json                   RULES     { "name": "nb3-game-studio", "private": true, "type": "module" }
    index.html                     STUDIO
    css/studio.css                 STUDIO
    js/main.js                     STUDIO    start, routes, top bar, wiring
    js/projects.js                 STUDIO    the stored projects: pure data, no DOM
    js/screens.js                  STUDIO    projects page, project page, tabs
    js/chat.js                     STUDIO
    js/preview.js                  STUDIO    frame, loading, failure, messages
    js/assets.js                   STUDIO
    js/key.js                      STUDIO    the shared key dialog, with the two lines
    art/card-sample-01.webp        FINISH
    samples/sample-01/
      index.html                   GAME-1
      css/game.css                 GAME-1, GAME-2
      js/levels.js                 RULES     the eight levels as data
      js/rules.js                  RULES     trace, solve, turn, stars, hint, scramble, pictures
      js/progress.js               RULES     stars and choices in the browser
      js/audio.js                  RULES     all sounds and the music
      js/art.js                    GAME-1    theme -> files, tints
      js/clock.js                  GAME-1    tweens, draw on demand
      js/view.js                   GAME-1    camera, board, tray, pads, trail, fit
      js/actors.js                 GAME-1    Michael, tree, acorns, nuts, puffs
      js/hud.js                    GAME-1    title, HUD, map, cards, tile buttons, live line
      js/main.js                   GAME-1    the flow, messages, test hook
      js/feel.js                   GAME-2    wind, paw, hint show, idle moves, specks, ending
      art/*.webp, manifest.json    ART
build/checks/v02-lib.mjs, V02-*.mjs   TESTS-A, TESTS-B   (wait in HELD first)
kavana/src/*.kav                   KAV-B
README.md, docs/*.md               FINISH
```

GAME-2 may edit every GAME-1 file: it is the same builder, later. Nobody else does.

## 3. Contracts

Names here are fixed. A builder who needs a change asks the lead; the lead changes it here, and in the check, first.

### 3.1 Site and addresses

- All links are relative and end in a slash for folders: `image-studio/`, `game-studio/`, from the Game Studio `../`.
- The sample loads three.js through an import map: `"three": "../../../image-studio/vendor/three/three.module.js"`; the font through
  `../../../image-studio/css/tokens.css`.
- Local addresses: `static.mjs <port> nano-banana-studio` serves the chooser at `/`. `server.js` keeps the Image Studio at `/` and
  serves all at `/nano-banana-studio/`.

### 3.2 What the Game Studio takes from the Image Studio

| From `../../image-studio/` | Used |
|---|---|
| `css/tokens.css`, `css/app.css` | both linked before `css/studio.css` |
| `js/ui/dom.js` | `h`, `replace`, `onPress`, `setDisabled`, `focusables`, `reducedMotion`, `sentence` |
| `js/ui/kit.js`, `icons.js`, `modal.js`, `tips.js`, `toast.js` | `button`, `field`, `icon`, `logoMark`, `showModal`, `initTips`, `createToast` |
| `js/ui/dialog-key.js` | `createKey({ ctx: { store: {}, actions } })` |
| `js/nb3/key.js` | `getKey`, `setKey`, `clearKey`, `looksLikeKey`, `maskKey`, `KEY_STORE` |
| `js/nb3/api.js` | `checkKey` only |

- `actions` for the dialog: `keyInfo()` gives `{ stored: maskKey(getKey()) }`; `saveKey(k)` throws
  `That OpenRouter key does not look right. Paste it again.` when `looksLikeKey` is false, else stores and toasts
  `Key saved in this browser.`; `forgetKey()` clears and toasts `Key removed from this browser.`; `checkKey`. The top bar repaints
  after each, and on the window's `storage` event.
- `app.css` styles these ids, so the Game Studio does not use them: `topbar main stageArea stage side dock toolRail empty busy
  dropVeil inspector orient labels`. It does need `modalRoot`, `popRoot` and `toasts`. It resets the body grid in `studio.css`.
- The tabs use `.seg` and `.seg__item` with `role="tab"` and `aria-selected`; `studio.css` styles the selected one.

### 3.3 Chooser: hooks for checks

```text
body[data-ready="1"]                       set when the script has run
a.card[data-studio="image" | "game"]       data-state="rest" | "awake" | "leaving"
.cube (aria-hidden) .cube__room .card__name .card__line
#title  #footerLine
game cube: .cell[data-c][data-r][data-turn="0..3"]   quarter turns away from right; awake = all 0
           #goldLine                                 its stroke-dashoffset is 0 when whole
image cube: .piece[data-piece="back|lighthouse|clouds|boat"]
body[data-preview="on" | "done"]           the one play at load
```

### 3.4 Game Studio: storage, routes, hooks

```js
// localStorage "nb3.game.projects"; the sample's notes are kept as an item with id "sample-01", never shown as a project
{ v: 1, items: [{ id, name, created, notes: [{ t, text }] }] }     // id: 'p' + 8 characters a-z0-9; times in ms

// projects.js
export const SAMPLE_ID = 'sample-01';
export function list()              // own projects, newest first
export function get(id)             // project or null
export function create()            // new project, named 'Untitled game', 'Untitled game 2'...
export function rename(id, name)    // trims, 60 characters at most, '' -> 'Untitled game'
export function remove(id)
export function addNote(id, text)   // creates the sample's item when needed
export function kept()              // false when the browser does not store; the page then works from memory
```

Hash routes: `#/`, `#/p/<id>`. Notes and names are always put in as text, never as HTML.

```text
body[data-ready="1"][data-screen="projects" | "project"]
#gsTop  #gsHome (to the chooser)  #gsTitle (to #/)  #gsBack (Projects)  #gsName (name, or its input)
#keyBtn[data-state="none" | "saved"]
.pcard[data-id="sample-01" | "new" | <id>]   .pcard__open  .pcard__remove   #noneYet
#ideaBox  #ideaStart  #ideaNote   (the idea box of the projects screen; its chips are .chip)
#chat  #chatLog[role=log]  .msg-row[data-from="studio" | "me"]  .chip  #chatBox  #chatSend
#tabPreview #tabAssets (wide)    #barChat #barPreview #barAssets (phone)
#paneChat #panePreview #paneAssets (hidden when not shown)
#gameFrame (iframe)  #gameLoading  #gameFailed  #gameRetry  #gameRestart  #gameFull
.asset[data-file]   .assets__group[data-group]
[data-note="games"]   the two added lines in the key dialog
```

The frame's address is `./samples/sample-01/index.html`, with nothing added. It is made on the first showing of Preview and
stays until the project is left.

### 3.5 Messages between studio and game

`postMessage` with the page's own origin as target. The studio believes a message only when `event.source` is its frame and
`event.origin` is its own; the game only when the source is `window.parent` and the origin its own.

| From | Message | When |
|---|---|---|
| game | `{ type: 'nb3-game', state: 'ready' }` | first picture drawn |
| game | `{ type: 'nb3-game', state: 'failed', why: 'webgl' \| 'art' }` | cannot run |
| studio | `{ type: 'nb3-studio', do: 'pause' \| 'resume' }` | pane hidden or shown |

Paused = no frames, no timers of the game running, sound suspended. `visibilitychange` does the same by itself.

### 3.6 The rules (`S1/js/levels.js`, `rules.js`)

No DOM, no three.js, no `Math.random`, no clock. A tile's index is `row * 5 + column`. Sides: top 1, right 2, bottom 4, left 8.

```js
// levels.js
export const COLS = 5, ROWS = 3;
export const LEVELS = [ // 8 frozen entries, index 0 is level 1
  { n: 1, name: 'First steps', theme: 'morning', start: 1, end: 1,        // rows
    tiles: '..... IIIII .....', angles: '00000 00110 00000',
    acorns: [], rooted: [], linked: [],   // [[c, r]], [[c, r]], [[[c, r], [c, r]]]; the bridge is the X in tiles
    best: 2, three: 6, two: 8, needAllAcorns: false,
    solutions: ['01 11 21 31 41'] } /* ... */ ];

// rules.js
export function makeBoard(level)        // { n, start, end, kinds: string[15], angles: number[15], acorns: number[],
                                        //   rooted: boolean[15], partner: number[15] (-1 = none), pair: (null|'A'|'B')[15] }
export function openings(kind, angle)   // side bits; '.' = 0, 'X' = 15
export function canTurn(board, i)       // false for ground, bridge, rooted
export function turn(board, angles, i)  // { angles: new array (0..3), turned: number[] }; turned is [] when it cannot
export function trace(board, angles)    // { steps: [{ i, from, to }], won: boolean }   from, to = side bits
export function solve(board)            // [{ steps, acorns: number }] every different trail that can be reached, by exhaustive search
export function turnsTo(board, angles, solution)   // fewest clockwise turns, a pair counted once
export function best(board, angles, needAllAcorns)  // smallest turnsTo; with needAllAcorns only trails with all acorns
export function acornsOn(board, steps)  // indices of acorns on these steps
export function starsFor(limits, turns, allAcorns)   // limits { three, two, needAllAcorns } -> 1 | 2 | 3
export function hintTile(board, angles) // index or -1 (already won)
export function scramble(board, level, seed)   // angles; DESIGN 3.5 "Scrambles"
export function pictures(level, pool)   // pool { I: 7, L: 11, G: 4 } -> number[15], picture number from 1 (X uses I)
```

- A linked pair keeps the difference between its two angles for ever. `solve` counts only trails that can be reached.
- Limits after a scramble: three = its best + 4; two = the table's `two` moved by the same difference as its best.
- `hintTile`: the solution that shares the longest beginning with the trail (tie: more acorns), then its first tile whose
  openings are not right.
- `trace` stops when a tile is entered a second time by the same axis.

```js
// progress.js      localStorage "nb3.game.sample-01": { v: 1, stars: [8 numbers], last, sfx, music, wind: boolean }
export function load()          // always a complete object; broken or blocked storage gives the defaults (stars 0, last 1, sound on)
export function save(p)         // never throws
export function record(p, n, stars)   // never lowers
```

### 3.7 Sound (`S1/js/audio.js`)

```js
export const SCALE                       // the 15 pitches of DESIGN 3.10
export const VOICES                      // { turn, grow, break, knock, rustle, gust, acorn, ding, chatter, chatterShort, feet,
                                         //   pickup, nuts, chord, star, button }: (ctx, out, t, opts) => length in seconds
export function renderMusic(ctx, out, t, { night, melodyRest })   // one round of 8 bars -> length in seconds
export function createAudio({ mute, sfx, music })   // nothing is created in here before unlock()
//  -> { unlock(), play(name, opts), setSfx(on), setMusic(on), mood(theme), dip(), pause(), resume(),
//       state() -> { context: 'none'|'suspended'|'running'|'closed', sfx, music, log: string[] } }
```

- `opts`: `grow { step, count }`, `star { n }`, `pickup { n }`; randomness may come in as `opts.rnd` (0 to 1).
- `log` holds the last 200 names asked for, also when muted or without a sound system. Checks read it; no other use.
- Voices take any audio context, so that the check can render them offline. `?mute=1`: no context is ever made.

### 3.8 The game page: parameters, hooks, state

Parameters: `level=1..8`, `seed=N` (scramble by `N` at once), `anim=0` (every tween ends at once, no idle, no puffs, no
wind), `mute=1`. Unknown ones are ignored.

```text
#game[data-phase][data-layout][data-theme]    #backdrop  #scene (canvas)  #specks  #live (aria-live=polite)  #noWebgl
#tiles[role=grid] with 15 button.tile[data-c][data-r]     laid out always; inert in every phase but play
#title  #btnPlay  #btnLevels
#hud  #levelPill  #acornCount  #turnCount  #btnHint  #btnRestart  #btnSound  #btnMusic
#map  .map__card[data-level]  .star.is-on  #starSum  #btnClear  #btnClearYes  #btnClearNo
#card  #cardLine  #cardTurns  .star.is-on  #btnNext  #btnAgain
#end  #endLine  #btnEndLevels  #btnEndAgain
```

```js
window.__game.state()   // a fresh copy each time; nothing in it changes the game
{ v: 1, phase: 'loading'|'title'|'intro'|'play'|'win'|'card'|'map'|'end'|'failed',
  level, theme, layout: 'wide'|'tall', tilePx, seed, turns,
  angles: [15],                       // 0..3, the state, not the picture
  trail: { tiles: [i...], won }, lit: n,           // lit = tiles the gold line shows now
  acorns: { got, total }, stars: [8], hint: i | -1,
  busy, paused, frames, motion: 'full'|'reduced'|'off', quality: 'high'|'low',
  tileRects: [[x, y, w, h] x 15],     // from the camera, not from the buttons
  boxes: { michael: [x, y, w, h], tree: [x, y, w, h] },   // CSS px in this page
  michael: { pose, at: 'start' | i | 'goal', visited: [i...] },   // visited: tiles whose middle he passed in the last run
  marks: { landed, ding, run, arrive, card },      // performance.now() of the last win, else null
  audio }                             // audio.state()
```

`busy` is true while a turn, trail growth, win or level change runs; idle moves do not count. The hook and `phase` exist from the
first line of `main.js`.

### 3.9 Art

File names as in DESIGN 4. `manifest.json`, read by the Assets tab:

```js
{ v: 1, items: [{ file: 'meadow-i1.webp', name: 'Meadow, straight 1', group: 'Tiles'|'Michael'|'Things'|'Forest',
                  width, height, made: 'nano-banana-3' | 'code', prompt: '...' | null }] }
```

Every picture in the folder is listed once. If the art job delivers another shape, the art job changes the file; the page does not
learn two shapes.

### 3.10 The checks' own library (`v02-lib.mjs`)

```js
export const ROOT            // process.env.NB3_ROOT, else two folders up. Everything of the repository is loaded through it,
                             // so that a check also runs from HELD
export function suite(name)  // { ok(id, text, pass, got), notRun(id, text, why), finish() }   exit code: FAIL 1, NOT RUN 2, else 0
export async function serveSite()    // free port, prefix /repo/, only index.html, app/, nano-banana-studio/ -> { url, hits, close }
export async function openPage({ width, height, touch, reduced, noWebgl, before })   // build/tools/cdp.mjs plus:
     // b.requests; b.outside() = requests outside the site; every openrouter.ai call is caught and answered by b.router(fn) or refused
export async function tap(b, selector)
export function stageSite(dir)       // copies the three published paths into a new folder
```

`noWebgl` makes `getContext('webgl*')` answer null before the page's code runs (frames too). Free ports: no other checkout can be
tested by mistake. Pictures go to `NB3_SHOTS` or the system's temporary folder, never into the repository.

## 4. How a job runs

1. **Kavana first** (project rule). MOVE is round A. All product files of this plan are round B (section 7): source, review, then an
   Opus approval that holds this plan against the source. No product code before that approval. Checks and docs may start earlier.
2. **Checks first.** The checks of a job are written, and seen to fail for the right reason, before its builder starts.
3. **The builder** builds until its gate passes, looks at its own pictures, and reports. It does not edit checks. If it believes a check
   is wrong it says so; the check's author decides from `DESIGN.md` and section 3.
4. **The checker** (a fresh Sonnet, never the builder) runs the gate and opens the pictures, then writes `VALID` or `INVALID` with the
   failing ids and what was seen. `INVALID` goes back to the same builder. Work that depends on a job starts only at `VALID`.
5. One browser job at a time for the whole team, under the shared lock. Writing code in parallel is fine; running browsers is not.
   This machine draws WebGL in software at a few frames a second: use `?anim=0` for playing, wait for states and never for
   fixed times, and judge smoothness from the clock logic, not from the frame rate.
6. Checks run from `HELD` with `NB3_ROOT` set until the lead opens `build/checks/`; CHECKS-IN then moves them.
7. The lead commits after each `VALID`.

Model: Kavana's rule names Haiku for writing approved code. This plan uses Haiku where the contract leaves nothing to judge, and
Sonnet where the eye or the feel decides (chooser, studio, game). The lead confirms that with the approval.

## 5. The jobs

| Id | Model | Makes | Depends on | Gate |
|---|---|---|---|---|
| MOVE | Haiku | round A, by its own plan | round A approval | its own checks, then `V02-site` |
| ART | (running) | pictures, manifest | - | its own; `V02-files` ART |
| KAV-B | the Kavana author, then the reviewer and the Opus approval | section 7 | round A closed | Kavana check, review passed, approval |
| TESTS-A | Sonnet | library, `V02-site`, `-chooser`, `-studio`, `-files`, `-shots` | - | section 5.1 |
| TESTS-B | Sonnet | `V02-rules.test`, `-audio`, `-play`, `-feel` | the library of TESTS-A | section 5.1 |
| CHOOSER | Sonnet | chooser | KAV-B, MOVE, TESTS-A, ART (chooser files) | `V02-chooser`, LOOK 1 to 3 |
| RULES | Sonnet | levels, rules, progress, audio, `package.json` | KAV-B, TESTS-B (rules, audio) | `V02-rules.test`, `V02-audio` |
| STUDIO | Sonnet | Game Studio pages | KAV-B, MOVE, TESTS-A | `V02-studio --stub-game`, LOOK 11 |
| GAME-1 | Sonnet | the game, complete and playable | RULES, MOVE, TESTS-B, ART calls 1 to 5 | `V02-play`, LOOK 4 to 10 |
| GAME-2 | the same Sonnet | the feel | GAME-1 | `V02-feel`, `V02-play` again, LOOK 4 to 10 |
| CHECKS-IN | Sonnet | old checks renewed, new ones moved in | MOVE, the lead opens `build/checks/` | the old suite against V0.1's results |
| FINISH | Haiku | card picture, README, docs, code map | GAME-2, STUDIO, CHOOSER | `V02-files` |
| FINAL | Sonnet, new | nothing: the last verdict | all | every `auto` point, every LOOK |

**In parallel:** now: ART, KAV-B, TESTS-A (then TESTS-B as soon as the library is there). After the approval: CHOOSER, RULES and STUDIO
write at the same time. GAME-1 starts after RULES. CHECKS-IN whenever the lead opens the folder; its long browser runs fill
the gaps between gates.

**The longest chain:** KAV-B, RULES, GAME-1, GAME-2, FINISH, FINAL. RULES goes first when the lock is contested.

### 5.1 TESTS-A and TESTS-B

Files wait in `HELD`. Read `ACCEPTANCE.md`, section 3 here, `build/tools/cdp.mjs`, and `K1-key.mjs` for how openrouter.ai is caught.

- Write the library first and hand it over before the rest.
- One line per point id; each `auto` point of your files is there, either tested or `NOT RUN` with the reason.
- Real input only: mouse, keys and touch through the browser; `state()` is for reading.
- Expected words come from `DESIGN.md`, typed into the check. Never import the expected values from the product.
- `V02-site`: IMG 1 compares with commit `027d1f9` (`git ls-tree` and hashes). SRV starts `server.js` on a free port with `NB3_PORT`, with
  an empty environment for keys, and calls no paid route.
- `V02-studio`: `--stub-game` answers `samples/sample-01/index.html` with a small page that posts `ready`, `failed` or nothing, as the
  test needs. Without the flag the real game runs. The 20 s wait is tested in real time, once.
- `V02-files`: images are read with their own header parser (WebP size and alpha flag); for transparent corners use a page canvas
  or `NOT RUN`. DOC 7 needs `KAVANA_TOOL`, else `NOT RUN`.
- `V02-shots`: needs `NB3_PW` (path of the test space's module). It stages the site, deploys it, takes the named pictures
  (`node V02-shots.mjs LOOK4 LOOK5`), and prints their paths and any console error. Game states are reached through
  `?level=`, `?anim=0` and clicks. LOOK 7 needs animation: wait for `marks.arrive`.
- `V02-rules.test`: its own solver, written from DESIGN 3.4, without looking at `rules.js`. Prove it first against the
  table (RUL 2, RUL 3) before any product code exists: these numbers were computed twice already and agree.
- `V02-audio`: renders each voice with `OfflineAudioContext` in a page and measures peak, length and strongest pitch.
- `V02-play`: works out the needed turns with its own solver from `state().angles`. `--only=PLAY3,WIN` runs a part.
- `V02-feel`: FEEL 6 waits 40 real seconds, once.

**Gate:** the lead's checker runs every file once before the product exists. Points fail because the page is missing, not because the
check is broken; `V02-rules.test` passes its self-test; syntax is clean; every `auto` id of `ACCEPTANCE.md` is found in a file.

### 5.2 CHOOSER

`DESIGN.md` section 1, all of it; hooks in 3.3.

1. Build the still page first: both cubes at rest, wide. Take LOOK 1 and compare with 1.2 to 1.4 before any motion.
2. Then awake states as CSS on `data-state="awake"`; the script only sets states, pointer tilt, the load preview and the leaving.
3. Then phone, low, reduced motion, `pageshow`.
4. Mind the flattening rule of 1.2. Inspect each face at 200% in a screenshot for gaps and mirrored pictures.
5. The links work with the script missing.

### 5.3 RULES

Contracts 3.6 and 3.7; data from DESIGN 3.5 (table and solutions), sounds from 3.10, copied exactly. Four small modules, no other
design freedom. Order: levels, rules, progress, audio; run `V02-rules.test` after each. JSDoc on each export.

### 5.4 STUDIO

DESIGN section 2; contracts 3.2 to 3.5 and 3.9.

1. `projects.js` first, then routes and top bar, projects page, project page with chat, preview, assets, key, then phone.
2. Words exactly as in the design.
3. Preview: write it against the messages of 3.5. The stub of the check is enough; do not wait for the game.
4. `key.js`: after `dialog.open()` add one element with `data-note="games"` holding the two lines above `.keylink`, once per opening.
5. On changing the tab: hide the pane, send `pause` or `resume`, never touch the frame's address.
6. After GAME-1 is `VALID`, the checker runs `V02-studio` again without the stub. A failure there goes to the side that broke 3.5.

### 5.5 GAME-1: the whole game

DESIGN 3.1 to 3.7, 3.9, 3.11, 3.12; decisions 1, 5, 7; contracts 3.5 to 3.9. Everything needed to play and win all eight levels, with
art, sound calls and the full win. Left for GAME-2: only what 5.6 lists.

1. `clock.js`, `art.js`, `view.js`: one level standing still, wide. Look at it. Depth, crispness and light must please before
   anything moves. Then the fit for tall and low, and `tileRects`.
2. `hud.js` tile buttons and `main.js` flow: tap, turn with queue, trace, gold line, lit tiles, turns. Test hook from the start.
3. Special tiles: ground, rooted, bridge (over and under), linked pairs, acorns.
4. Title (decision 1), HUD, map, start again, `Again`, progress, keyboard, labels, live line.
5. The win of 3.9 with Michael's run along the player's own steps: straight through a straight tile, a quarter circle through
   a corner. Skip, card, next level.
6. Reduced motion, WebGL missing and lost, pause, quality step-down, messages.

Rules: state changes at the tap, pictures follow the clock's time. No frame when nothing moves. One geometry shared. Dispose what a level
change replaces. No text drawn into the canvas. Each step is looked at in a screenshot before the next.

### 5.6 GAME-2: the feel

Continue the same agent. In this order (the last is the first to be cut):

1. Sound in full: every moment of DESIGN asks for its sound; music and moods. 2. The wind and the paw (3.8). 3. Hint in two steps
(3.7). 4. Michael's waiting moves, watching the turned tile, hopping at gains, eager past half (3.3). 5. Taps on Michael, tree,
rooted, ground. 6. Puffs and falling nuts that bounce. 7. Tiles rising at the start, acorn and root introductions (3.8). 8. The
ending after level 8 (3.9). 9. Specks. 10. The breathing hint button.

Then play all eight levels once, slowly, looking at pictures of each step of a turn and of a win, and write down what still feels
dull or unclear. Fix what the design allows; report the rest.

### 5.7 CHECKS-IN

Starts when the lead says that the fixes from the other branch are merged and the folder is open. Instructions: the move survey's lists
(paths; behaviour changes; the removed sample). Change only what is named there, no assertion otherwise. Move the `V02-*` files and the
library in. Then run the old suite one by one and compare each failing point with the V0.1 baseline of the same machine. The paid
smoke check is not run. **Gate:** a second agent reads the diff of `build/checks/` for weakened assertions; IMG 5 holds.

### 5.8 FINISH

1. **Card:** `S1` at `?level=3`, 1440x900 in `TS`; reach gold on two or three tiles, Michael and tree in view, hide `#hud` from
   outside, crop to 16:10, scale to 960x600, save as WebP to `GS/art/card-sample-01.webp`.
2. **README:** title `NB3 Studio V0.2`; three buttons: open the studio (chooser), play Sample 01, tutorial; two short parts on
   the Image Studio and the Game Studio, saying plainly that building games from chat is not ready; the Kavana parts stay;
   links to `Research/` and `docs/v0.2/`. Roadmap, replacing the old three lines:
   1. Image Studio: done. 2. Game Studio: this version, 0.2, in progress. 3. A server and a login, so the studio remembers you;
   it will not live on GitHub. 4. A paid service (SaaS), in a separate private repository based on this one.
3. **Docs** that describe today: paths and "six samples" in `docs/NB3.md`, `KEY.md`, `SAMPLES.md`, `CONTRACT.md`, `DEMO-ART.md`,
   `DESIGN.md`, `ENGINE.md`, `MAIN.md`. In `docs/DESIGN.md` add nothing after its section 8. History stays: `docs/PLAN.md`,
   hand-offs, logs, reports.
4. **Kavana:** `kavana/README.md` and `kavana/CODE-MAP.md`: new paths, and rows for the new units.
5. `CLAUDE.md` names old paths: the lead or the owner changes it, not this job.

### 5.9 FINAL

An agent that built nothing. All `V02-*` from `build/checks/`, `V02-studio` without the stub, the server check, syntax; then every LOOK
picture, opened. It answers each id of `ACCEPTANCE.md` in one table. Then the lead: staged site on HTTPS for the owner, the list of
what to try, and only after the owner's yes: V0.1 branch, push, merge, publish.

## 6. Risks

| Risk | What we do |
|---|---|
| Software drawing is so slow that timing checks lie | states and marks instead of times; minimum times only; real speed is judged on the owner's own computer |
| The fun is not proven by any check | the LOOK pictures, GAME-2's own play-through, and the owner's test |
| GAME-1 is large for one agent | it reports after each of its six steps; the lead can stop and hand over there, along the module lines of section 2 |
| Autumn or night sheets fail their measurement | tint table, decision 7 |
| The title board gives a level's answer away | it has a trail of its own that no level uses |
| The two studios share one browser storage | separate names; no shared database; the Game Studio stores no pictures |
| The key is readable by other pages on a shared address | as in V0.1: the dialog says so |
| Old checks look green while testing nothing after the move | the survey's list of such checks; the diff review of CHECKS-IN |

---

## 7. Kavana, round B

For one author. Style as in the present source: a webpart per piece of a page, `human` line in plain words with the exact words on
screen, `agent` lines for details. Values in `{...}` refer to data. Numbers and words: from the named DESIGN section. The project stays
`@html @static @css`. Round A's units are not changed, except where noted.

### Site (`site.kav`)

| Page | Address | Holds |
|---|---|---|
| `FrontDoor` | `/` | `ForwardToChooser` : the root address leads to the chooser |
| `Chooser`, title `NB3 Studio` | `/nano-banana-studio/` | `ChooserTitle`, `StudioCard` twice, `ChooserFooter` |
| `GameStudio`, title `Projects - Game Studio` or `<name> - Game Studio` | `/nano-banana-studio/game-studio/` | `GameTopBar`, `ProjectsScreen`, `ProjectScreen`, `GameKeyDialog`, `RemoveProjectDialog`, `AssetDialog`, `GameToasts` |
| `Sample01`, title `Nuts for Michael` | `/nano-banana-studio/game-studio/samples/sample-01/` | the units of `sample-01.kav` |

If round A already describes the root address, keep that one unit and leave `FrontDoor` out.

### `chooser.kav` (DESIGN 1)

| Unit | Says |
|---|---|
| `data StudioChoice` and `var studios` | name, line, phone line, target page: two entries |
| `ChooserTitle`, `ChooserFooter` | words, mark, when the footer hides |
| `StudioCard(choice)` | one link with cube, name, line; rest, awake, leaving; focus ring; plain link for modified clicks; touch; reduced motion |
| `PictureBoxCube` | the open box, its four layers, depth at rest and awake, outlines (1.3) |
| `TrailBlockCube` | tiles, three wrong ones, gold line, squirrel's hops, tree (1.4) |
| `ChooserPreview` | each cube plays once after the load, then stillness (1.5) |

### `game-studio.kav` (DESIGN 2)

| Unit | Says |
|---|---|
| `data GameProject`, `data ProjectNote` | the stored shape of 3.4 here |
| `data GameAsset` | the manifest entry of 3.9 |
| `var ideaChips`, `var sampleProject` | the three ideas; the sample's id, name, line |
| `interface I_GameFrame` | `ready()`, `failed(why)` from the game; `pause()`, `resume()`, `restart()` to it: section 3.5 |
| `GameTopBar` | links, back button, editable name, Key button and its two states, phone form (2.1) |
| `ProjectsScreen` | the grid, `None yet.` line (2.2) |
| `SampleCard`, `NewProjectCard`, `OwnProjectCard` | look, words, what a press does |
| `ProjectScreen` | the split, tabs, phone tab bar and which pane opens first (2.3, 2.5) |
| `ChatColumn` | header tag, first messages by project, chips, box, send, answers, right to left; nothing is sent (2.3) |
| `EmptyPreview` | own project's Preview |
| `GamePreview(frame: I_GameFrame)` | frame, loading, 20 s, failure, start again, full screen, pause when hidden |
| `AssetsPane`, `AssetDialog` | groups, cards, empty words, picture, prompt |
| `GameKeyDialog` | the Image Studio's `KeyDialog` with two more lines; the same saved key; no paid call anywhere |
| `RemoveProjectDialog`, `GameToasts` | words; when |
| `ProjectKeeper` | storage name, blocked storage, rename rules, routes and unknown ids |

### `sample-01.kav` (DESIGN 3)

| Unit | Says |
|---|---|
| `data GameLevel` and `var levels` | eight entries: the table of 3.5 with limits and solutions |
| `data GameTheme` and `var themes` | morning, autumn, night: colours, backdrop, specks (3.1), tint fallback (4.4) |
| `data GameProgress` | the stored shape of 3.6 here |
| `interface I_Board` | `turn(tile)`, `trailChanged(length)`, `won(turns, acorns)`, `startAgain()`, `hint()`, `open(level)` |
| `TrailRules` | angles, trace, win by reaching the end and not by angles, turns, pairs, stars, best, scramble, hint choice (3.4, 3.5, 3.7) |
| `BoardScene` | camera, blocks, tray, pads, backdrop, wide and tall, order of drawing (3.1 to 3.3) |
| `TrailTile`, `SpecialTiles` | press, turn, queue; ground, rooted, bridge, pairs |
| `GoldTrail`, `Acorns` | growing, breaking, paw mark; lit and dim |
| `Michael`, `NutTree` | poses, moments, taps, the run |
| `TitleScreen` | the solved 15-tile board behind the title, what `Play` does (decision 1 and 5) |
| `GameHud`, `LevelMap` | places, buttons, stars, clearing |
| `LevelOpenings` | wind, paw, rising tiles, introductions (3.8) |
| `WinShow`, `WinCard`, `TheEnd` | the time table, words, skip, ending (3.9) |
| `GameSounds`, `GameMusic` | names and moments, separate mutes, start on the first click (3.10) |
| `GameKeysAndVoice` | keyboard, labels, live line, reduced motion (3.11) |
| `GameKeeper` | draw only when needed, pause, no WebGL, no network, page parameters, read-only test hook (3.12, 3.8 here) |

**Changed units of round A:** none in the Image Studio. `LocalServer` and the old addresses stay.
**Gate:** check with 0 errors, `map` and `units` run, every new unit reviewed and passed, then the Opus approval against this plan.

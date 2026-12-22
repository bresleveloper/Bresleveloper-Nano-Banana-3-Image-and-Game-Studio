# Studio UI research: the entry chooser and the Game Studio (v0.2)

Web research and a proposal for the new screens, 22 Dec 2026. Wireframes are sketches, not pixel specs.

## Short answer

1. Build the two cubes with **CSS 3D transforms**, not Three.js: no WebGL on the first screen, nothing moving while idle.
2. Each cube previews its own studio on hover or focus: the Image cube's sheets pull apart, the Game cube's tiles turn until a
   path connects. Art comes from the paper theatre demo and from Sample 01, so the chooser needs no paid calls of its own.
3. The Game Studio opens on **Projects** (New project, Sample 01). A project is chat on the left, **Preview** and **Assets**
   on the right. On phones: three bottom tabs, one pane at a time.
4. The chat says once, plainly, that building is not ready. No fake AI replies, no dead buttons.
5. **One OpenRouter key** for both studios: reuse the existing dialog and `nb3.openrouterKey`.
6. Same family as the Image Studio: existing tokens, graphite shell, lit stage, yellow only for primary, selected and focus.
7. Decide early: the Image Studio does not fit a phone; how the game preview is isolated; what Sample 01 does without WebGL.

## 1. How AI builders lay this out

| Tool | Desktop | Phone | Worth taking |
|---|---|---|---|
| [Base44](https://docs.base44.com/Getting-Started/app-editor-overview) | Chat left, app right; device switch in the preview | A "Chat to Edit" button opens the chat | Preview first on a phone |
| [Lovable](https://docs.lovable.dev/features/projects/editor) | Chat left (can hide), preview right; tabs Preview, Files, Code, More | Its app shows the same areas as swipeable views | Clear [preview states](https://docs.lovable.dev/features/projects/preview): starting, could not start, Try again |
| [Bolt](https://support.bolt.new/building/intro-bolt) | Chat and preview; code behind a toggle | Code view is desktop only; [release notes](https://support.bolt.new/release-notes) mention a preview card in the chat | Let the phone do less, and say so |
| [Replit](https://docs.replit.com/platforms/mobile-app) (mobile app) | - | Home is a prompt box and recent projects; swipe between Agent, Tools, Tasks | Home screen = new + recent |
| [Rosebud](https://rosebud.ai/tutorial) (games) | Chat beside a live game preview; Preview and Code tabs; History | Not described | Game-first preview. Older guides also showed an Assets tab (not re-verified) |
| Websim ([third-party guide](https://better-design.com/guides/websim-ai)) | Game on the left, tools in a left sidebar, a "What would you change or make next?" box | No app; the website in the phone browser | Ask for one change at a time |
| [GDevelop](https://wiki.gdevelop.io/gdevelop5/interface/ai/) | An "Ask AI" panel inside the editor with an "Auto edit" switch (off = asks before each change) | Not checked | Always say when a message will change the project |

Usual pattern: talk on one side (mostly the left), the result on the other, more views as tabs over the result, and projects
listed next to a way to start a new one. For us on phones: tabs, not swipes, so a finger on the game never changes the pane.

## 2. Facts that shape the design

- **Chrome no longer promises WebGL without a GPU.** Without a usable GPU, creating a WebGL context can simply fail
  ([Chrome notice](https://developer.chrome.com/blog/chrome-138-beta)). A [third-party guide](https://browsergaming.com/guides/webgl-not-working/)
  puts it at Chrome 141+, on Mac and Linux, with Windows keeping a slow fallback. So the chooser must not depend on WebGL.
  Older headless test browsers still fall back: test the no-WebGL case on purpose (`--disable-3d-apis`).
- **CSS 3D cubes flatten** if the element with `preserve-3d` gets `opacity < 1`, `filter`, `overflow: hidden`, `clip-path`,
  `mask`, `mix-blend-mode`, `isolation` or `contain: paint` ([MDN](https://developer.mozilla.org/en-US/docs/Web/CSS/transform-style)).
  `overflow: clip` is safe.
- **Motion** started by the user should be removable ([WCAG 2.3.3](https://www.w3.org/WAI/WCAG22/Understanding/animation-from-interactions),
  [technique C39](https://www.w3.org/WAI/WCAG22/Techniques/css/C39)); motion that starts by itself and runs over 5 s needs a
  pause control (2.2.2). The cheapest way to meet both: no idle spin.
- **Key storage.** OpenRouter's [PKCE guide](https://openrouter.ai/docs/guides/overview/auth/oauth) says never to persist a
  key in `localStorage`. The Image Studio does exactly that, by choice, for testing (`docs/KEY.md`). Keep it for v0.2 with the
  honest line, add a spending-limit tip, revisit with login. PKCE ("Connect OpenRouter", with a preset limit) is an option then.
- **Phone, seen in a 390x844 screenshot of the current build:** the Image Studio's top bar is cut off and its stage is about
  100 px wide.
- **Phone keyboards and inputs:** `dvh` alone does not react to the keyboard; Chrome on Android needs
  [`interactive-widget=resizes-content`](https://developer.chrome.com/blog/viewport-resize-behavior) (check iOS separately).
  iOS zooms into inputs [under 16 px](https://css-tricks.com/16px-or-larger-text-prevents-ios-form-zoom/).
- **Yellow focus rings vanish on white** (`#FFD23F` on white is about 1.4:1). Put the chooser on the dark stage (about 12:1
  on graphite).

## 3. Recommendation

### 3.1 Screens

```
chooser (site root)
  |-- Image Studio    the current app; the one change is that its logo links back to the chooser
  '-- Game Studio     #/              Projects
                      #/p/new         empty project
                      #/p/sample-01   Sample 01
                      Key dialog over any of them
```

Relative links and hash routes work on static hosting and keep the Back button. Old `app/` links should keep working.

### 3.2 Chooser, 1440x900

```
+--------------------------------------------------------------------------------------------------+
| [m] NB3 Studio                                                                                   |
|                                                                                                  |
|                                   What would you like to make?                                   |
|                                                                                                  |
|                                                                                                  |
|                        +------------+                      +------------+                        |
|                       /            /|                      |\            \                       |
|                      /            / |                      | \            \                      |
|                     +------------+  |                      |  +------------+                     |
|                     | sun  clouds|  |                      |  |  [/][-][\] |                     |
|                     | hills  boat|  +                      +  |  [|][\][-] |                     |
|                     | town  palms| /                        \ |  [-][/][|] |                     |
|                     | wall    cat|/                          \|  squirrel  |                     |
|                     +------------+                            +------------+                     |
|                  ====== lit pad ======                    ====== lit pad ======                  |
|                                                                                                  |
|                      Image Studio                              Game Studio                       |
|               Split a picture into layers              Chat, preview and a puzzle.               |
|                  and move them in 3D.                Building from chat comes later.             |
|                                                                                                  |
|                                                                                                  |
|                  Samples are free. A key, if you add one, stays in this browser.                 |
+--------------------------------------------------------------------------------------------------+
```

### 3.3 Chooser, 390x844

```
+------------------------------------+
| [m] NB3 Studio                     |
|                                    |
|    What would you like to make?    |
|                                    |
|             +------------+         |
|            /            /|         |
|           /            / |         |
|          +------------+  |         |
|          | sun  clouds|  |         |
|          | hills  boat|  +         |
|          | town  palms| /          |
|          | wall    cat|/           |
|          +------------+            |
|        ====== lit pad ======       |
|            Image Studio            |
|     Layers you can move in 3D.     |
|     Made for a computer screen.    |
|                                    |
|        +------------+              |
|        |\            \             |
|        | \            \            |
|        |  +------------+           |
|        |  |  [/][-][\] |           |
|        +  |  [|][\][-] |           |
|         \ |  [-][/][|] |           |
|          \|  squirrel  |           |
|           +------------+           |
|        ====== lit pad ======       |
|             Game Studio            |
|      Chat, preview, a puzzle.      |
|                                    |
+------------------------------------+
```

**The cube.** Edge `clamp(170px, 21vw, 300px)`. Four faces are enough (front, top, two sides). Resting angle: X -16 degrees,
Y -28 (left cube) and +28 (right cube), so both open toward the middle. `perspective: 1100px` on the direct parent.

| State | Image cube | Game cube |
|---|---|---|
| Rest | Paper theatre closed into one picture | 3x3 tiles, one or two turned wrong |
| Hover or focus | Lifts 8 px; 4 sheets step forward in Z with thin frames, like the app's layers | Lifts 8 px; tiles turn into place one by one, the path turns yellow, a squirrel mark hops along |
| Pointer move | Tilts toward the pointer, at most 10 degrees | same |
| Activate | Turns face on, grows, then navigates (200 ms) | same |

- Sheets: the SVG groups of `app/demo/paper-theatre.svg`, gathered into 4 (sky, sea, town, wall).
- Each card is one real `<a>` around the cube and its caption; the cube is `aria-hidden`. The flat card is the hit area
  (hit testing on rotated faces differs between browsers). The focus ring goes on the card, not on a 3D face.
- Names are flat HTML under the cube, never on a rotated face (stays sharp, readable by screen readers).
- Tilt only under `(hover: hover) and (pointer: fine)`. Reduced motion, or the existing `html[data-motion="off"]`: no tilt, no
  turning, no zoom; both cubes show their finished state.
- Touch has no hover: play each preview once after load (under 5 s), then rest. A tap goes straight in.
- Ctrl, Cmd and middle click stay ordinary link clicks.
- No GPU: animate only `transform` and `opacity` (opacity on a wrapper, never on the cube), no `filter` or `backdrop-filter`,
  no animation loop at rest, art as inline SVG or small WebP. Contact shadows are separate flat elements.

### 3.4 Game Studio: projects (the picker), 1440x900

```
+--------------------------------------------------------------------------------------------------+
| [m] NB3 Studio  |  Game Studio                                                             [Key] |
+--------------------------------------------------------------------------------------------------+
|                                                                                                  |
| Projects                                                                                         |
|                                                                                                  |
| +----------------------------+    +----------------------------+                                 |
| |                            |    | [ board  squirrel  tree ]  |                                 |
| |             +              |    |                            |                                 |
| |        New project         |    | Sample 01           Sample |                                 |
| |                            |    | Squirrel path puzzle.      |                                 |
| | Start with an empty game.  |    | Free: no key, no calls.    |                                 |
| |                            |    |                            |                                 |
| +----------------------------+    +----------------------------+                                 |
|                                                                                                  |
| Your projects                                                                                    |
| None yet. Projects you start are kept in this browser.                                           |
|                                                                                                  |
|                                                                                                  |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

### 3.5 Empty project, 1440x900

```
+--------------------------------------------------------------------------------------------------+
| [m] NB3 Studio | Game Studio    < Projects    Untitled game                                [Key] |
+---------------------------------+----------------------------------------------------------------+
| Chat              Not built yet | [Preview]  Assets                                              |
|                                 | +-----------------------------------------------------------+  |
| NB3 Studio                      | |                                                           |  |
| Building games from chat is     | |                                                           |  |
| not ready yet. Today you can    | |                                                           |  |
| play Sample 01, or write your   | |                         ( mark )                          |  |
| idea: it stays with this        | |                        No game yet                        |  |
| project, in this browser.       | |           Building from chat is not ready yet.            |  |
|                                 | |             Sample 01 shows a finished game.              |  |
| [Play Sample 01]                | |                                                           |  |
|                                 | |                    [ Play Sample 01 ]                     |  |
|                                 | |                                                           |  |
| +-----------------------------+ | |                                                           |  |
| | Describe your game idea...  | | |                                                           |  |
| |                      [Send] | | |                                                           |  |
| +-----------------------------+ | |                                                           |  |
| Nothing is sent or charged.     | |                                                           |  |
|                                 | +-----------------------------------------------------------+  |
+---------------------------------+----------------------------------------------------------------+
```

Chat 360 px (320 to 420), preview takes the rest, on the same lit stage as the Image Studio. The yellow primary here is
"Play Sample 01" on the stage; the chip in the chat is a plain button.

### 3.6 Sample 01 open, 1440x900

```
+--------------------------------------------------------------------------------------------------+
| [m] NB3 Studio | Game Studio    < Projects    Sample 01                                    [Key] |
+---------------------------------+----------------------------------------------------------------+
| Chat              Not built yet | [Preview]  Assets                     [Reload]  [Full screen]  |
|                                 | +-----------------------------------------------------------+  |
| About Sample 01                 | | Level 1 of 8   Turns 0           [Hint] [Restart] [Sound] |  |
| The squirrel wants the nuts.    | |                                                           |  |
| Tap a tile to turn it. When     | |                                                           |  |
| the trail is whole, it runs     | |            +----+----+----+----+----+                     |  |
| to the tree.                    | |            | -. | -- | .- | |  | -- |                     |  |
|                                 | |            +----+----+----+----+----+                     |  |
| Pictures: Nano Banana 3.        | |  squirrel> | |  | '- | -- | -' | .- |  nut tree           |  |
| Game: HTML, CSS, JavaScript.    | |            +----+----+----+----+----+                     |  |
|                                 | |            | '- | -- | |  | .- | -' |                     |  |
|                                 | |            +----+----+----+----+----+                     |  |
| +-----------------------------+ | |                                                           |  |
| | Describe your game idea...  | | |   (the win plays here: the trail lights, then the run)    |  |
| |                      [Send] | | |                                                           |  |
| +-----------------------------+ | |                                                           |  |
| Nothing is sent or charged.     | |                                                           |  |
|                                 | +-----------------------------------------------------------+  |
+---------------------------------+----------------------------------------------------------------+
```

Assets tab (right pane):

```
+----------------------------------------------------------------+
| Preview  [Assets]                                              |
+----------------------------------------------------------------+
| [straight trail]  [corner trail]  [bridge]  [meadow]           |
|                                                                |
| [squirrel]  [squirrel running]  [nut tree]  [background]       |
|                                                                |
| Click a card: large view, name, size in pixels.                |
| Single pieces only, never a solved board.                      |
+----------------------------------------------------------------+
```

### 3.7 Key dialog, 1440x900

```
+--------------------------------------------------------------------------------------------------+
| (the current screen, dimmed)                                                                     |
|                                                                                                  |
|                    +--------------------------------------------------------+                    |
|                    | OpenRouter key                                     [x] |                    |
|                    |                                                        |                    |
|                    | For testing. The key stays in this browser and goes    |                    |
|                    | straight to openrouter.ai. On a shared address like    |                    |
|                    | github.io, other pages of the same site can read it.   |                    |
|                    | Game Studio makes no paid calls yet. Image Studio      |                    |
|                    | uses this same key.                                    |                    |
|                    |                                                        |                    |
|                    | Saved key: sk-or-v1-...a1b2          [Forget the key]  |                    |
|                    | (that line only when a key is saved)                   |                    |
|                    |                                                        |                    |
|                    | Paste a key                                            |                    |
|                    | [****************************************]   Show      |                    |
|                    | [Check the key]  Free: it makes no picture.            |                    |
|                    | Tip: give the key a spending limit on openrouter.ai.   |                    |
|                    | Get a key at openrouter.ai/keys                        |                    |
|                    |                                                        |                    |
|                    |                                       [Cancel]  [Save] |                    |
|                    +--------------------------------------------------------+                    |
|                                                                                                  |
+--------------------------------------------------------------------------------------------------+
```

Reuse `app/js/ui/dialog-key.js` and `app/js/nb3/key.js`: the dialog asks its host only for `keyInfo`, `saveKey`, `checkKey`
and `forgetKey`. The additions are the two lines about Game Studio and the spending limit.

### 3.8 Phone, 390x844: projects and empty project

```
+------------------------------------+    +------------------------------------+
| [<] Game Studio              [Key] |    | [<] Untitled game            [Key] |
+------------------------------------+    +------------------------------------+
| Projects                           |    | Chat                 Not built yet |
|                                    |    |                                    |
| +--------------------------------+ |    | NB3 Studio                         |
| | +  New project                 | |    | Building from chat is not ready.   |
| | Start with an empty game.      | |    | Play Sample 01, or write your      |
| +--------------------------------+ |    | idea: it stays in this project.    |
|                                    |    |                                    |
| +--------------------------------+ |    | [Play Sample 01]                   |
| | [ board  squirrel  tree ]      | |    |                                    |
| | Sample 01               Sample | |    |                                    |
| | Squirrel path. Free, no key.   | |    |                                    |
| +--------------------------------+ |    |                                    |
|                                    |    |                                    |
| Your projects: none yet.           |    |                                    |
|                                    |    |                                    |
|                                    |    |                                    |
|                                    |    |                                    |
|                                    |    |                                    |
|                                    |    |                                    |
|                                    |    | +--------------------------------+ |
|                                    |    | | Describe your game idea [Send] | |
|                                    |    | +--------------------------------+ |
|                                    |    | Nothing is sent or charged.        |
|                                    |    +------------------------------------+
|                                    |    |    [Chat]     Preview     Assets   |
+------------------------------------+    +------------------------------------+
```

### 3.9 Phone, 390x844: Sample 01 (Preview tab) and key dialog (full screen)

```
+------------------------------------+    +------------------------------------+
| [<] Sample 01                [Key] |    | OpenRouter key                 [x] |
+------------------------------------+    +------------------------------------+
| Preview                   [Reload] |    |                                    |
|                                    |    | For testing. The key stays in      |
| Level 1 of 8               Turns 0 |    | this browser and goes straight     |
|                                    |    | to openrouter.ai. On a shared      |
|  (squirrel)                        |    | address like github.io, other      |
|  +-----+-----+-----+-----+-----+   |    | pages of the same site can read    |
|  | -.  | --  | .-  | |   | --  |   |    | it.                                |
|  +-----+-----+-----+-----+-----+   |    |                                    |
|  | |   | '-  | --  | -'  | .-  |   |    | Game Studio makes no paid calls    |
|  +-----+-----+-----+-----+-----+   |    | yet.                               |
|  | '-  | --  | |   | .-  | -'  |   |    |                                    |
|  +-----+-----+-----+-----+-----+   |    | Paste a key                        |
|                        (nut tree)  |    | +--------------------------------+ |
|                                    |    | | ********************           | |
|     [Hint]  [Restart]  [Sound]     |    | +--------------------------------+ |
|                                    |    | [Show]             [Check the key] |
|                                    |    | Free: it makes no picture.         |
|                                    |    |                                    |
|                                    |    | Get a key at openrouter.ai/keys    |
+------------------------------------+    +------------------------------------+
|    Chat     [Preview]    Assets    |    | [Cancel]                    [Save] |
+------------------------------------+    +------------------------------------+
```

Portrait follows `Research/game-design.md`: 5 by 3 across the full width (about 70 px a tile), squirrel above the start side,
tree by the end side, board never turned. Hint, restart, sound and the level count belong **inside the game**; the studio's
preview bar holds only Reload and Full screen, so the sample stays a game that runs on its own.

### 3.10 New words on screen

| Where | Text |
|---|---|
| Chat header tag | Not built yet |
| First chat message, from "NB3 Studio" (not "AI") | Building games from chat is not ready yet. Today you can play Sample 01, or write your idea here. It stays with this project, in this browser. |
| After Send | Saved to this project. Nothing was sent or charged. |
| Empty preview | No game yet. Building from chat is not ready yet. Sample 01 shows a finished game. |
| Empty assets | No assets yet. |
| Projects, no own projects | None yet. Projects you start are kept in this browser. |
| Preview loading / failed | Opening Sample 01... / The game could not start. [Try again] |
| No WebGL (only if the game needs it) | This game needs WebGL, and this browser cannot start it. |
| Chooser, under Image Studio, narrow screens | Made for a computer screen. |
| Key dialog opened from Game Studio | Game Studio makes no paid calls yet. Image Studio uses this same key. |
| Key dialog tip | Tip: give the key a spending limit on openrouter.ai. |

Rule: every control on screen does something today. Leave out Publish, Code, Share and History until they exist; if one must
be shown disabled, [say why next to it](https://design.basis.com/patterns/disabled-buttons).

## 4. Interaction and accessibility

- Tabs (Preview/Assets; Chat/Preview/Assets on phones): `role="tablist"`, arrow keys, selected state not by colour alone.
- Chat: the list is `role="log"`; the box has a label and `dir="auto"` (right-to-left ideas type correctly); Enter sends,
  Shift+Enter breaks the line, Enter is ignored while an input method is composing.
- Puzzle: every tile is a button (or a hidden button grid over a canvas); arrows move, Enter or Space turns; each tile names
  itself ("Row 1, column 2, path from left to bottom"); the win is announced in a live region; sound has a mute.
- Dialog: keep the existing modal behaviour (focus trap, Esc, focus back to the Key button). Key button yellow while no key.
- On the lit stage and on game art, the focus ring is two-tone (dark outside, yellow inside); yellow alone disappears there.
- Targets: 44 px on touch as our own goal ([24 px is the WCAG minimum](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
- Phone: `viewport-fit=cover, interactive-widget=resizes-content`, height `100dvh`, tab bar padded by
  `env(safe-area-inset-bottom)`, inputs 16 px. Show "Full screen" only where `document.fullscreenEnabled` is true.
- Assets never show a solved board.

**Preview isolation.** Put the game in an `<iframe>`; it tells the studio "ready" or "failed" by `postMessage`. Once chat
writes games, that frame should be `sandbox="allow-scripts"` without `allow-same-origin`, so game code cannot read the saved
key. Two consequences: such a game cannot use `localStorage` (the studio would have to save its progress), and its ES modules
or WebGL textures need CORS headers (GitHub Pages sends `Access-Control-Allow-Origin: *`; `server.js` sends none today). The
hand-written sample may stay same-origin for now.

## 5. Visual direction

- `app/css/tokens.css` unchanged: graphite, one accent (banana yellow), Archivo, same radii, easing and timings.
- Chooser: a dim room (`--stage-dark`) with two paper-faced cubes, each on its own small lit pad (`--stage-light`): the light
  table, twice. Volume comes from a flat darker layer on the side faces and a soft contact shadow. No glow.
- Game Studio: the Image Studio's shell. 48 px top bar with the same mark, chat as a `--c-panel` column with a hairline,
  preview on the lit stage, `.seg` tabs, the same buttons, fields, modal and toast.
- Yellow only for: the primary button, the selected bottom tab on phones, focus, the Key button while no key, the completed
  path. Desktop tabs keep the existing `.seg` look.
- Sentence case, no emoji. Icons extend `ui/icons.js` (18 px, 1.6 stroke). Transitions stay within 200 ms; only the tile
  sequence runs longer (about 0.6 s).
- Art: animals, nature and objects only.

## 6. For the planner to decide

1. Image Studio on phones: the one-line note on the chooser (cheap), or a separate responsive job.
2. Sandbox the sample now (classic scripts or a CORS header, and progress saved by the studio), or when generated games
   arrive.
3. Sample 01 board in DOM/CSS (runs without WebGL) or in Three.js with the fallback message. The Image Studio stage is WebGL
   too; what it shows without WebGL was not checked.
4. Whether idea notes and new projects are saved (proposed: yes, small entries in `localStorage`, with a way to remove one).

## Limits of this research

Layouts come from public docs and guides, not from using the tools signed in. Bolt, Websim and Rosebud details are partly
from release notes, community or older guides. No design here was built or tried on a device.

Other references: [cheap animations](https://web.dev/articles/animations-guide),
[Chromium on SwiftShader](https://chromium.googlesource.com/chromium/src/+/main/docs/gpu/swiftshader.md).

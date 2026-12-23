# NB3 Studio v0.2: what "right" looks like

Written before the build plan (`PLAN.md`). It says how the finished project is recognised, point by point, and how each
point is proven. `DESIGN.md` holds the exact look, words and numbers; this file does not repeat them all, it points there.

## How to read it

- Every point has an id. A check prints that id with `ok`, `FAIL` or `NOT RUN`.
- **How** names the proof:
  - **auto**: the named file in `build/checks/` decides.
  - **look**: a person or a checker opens the named screenshot and answers the question. A picture nobody opened proves nothing.
  - **lead**: the team lead does it by hand, because it touches git, the network or the owner.
- `NOT RUN` is never a pass. A check with a `NOT RUN` point ends with exit code 2, with a `FAIL` with 1, else 0.
- A check is never loosened to make it pass. If a check is wrong, its author corrects it and says why.
- Sizes: **wide** 1440x900, **phone** 390x844, **low** 844x390.

| File | Kind | Covers |
|---|---|---|
| `V02-site.mjs` | node and browser | SITE, IMG, SRV |
| `V02-chooser.mjs` | browser | CH |
| `V02-studio.mjs` | browser | GS, KEY, CHAT, PRJ, AST |
| `V02-rules.test.mjs` | node | RUL |
| `V02-audio.mjs` | browser, sound rendered offline | SND 1 to 5 |
| `V02-play.mjs` | browser, real clicks | PLAY, WIN, PRG, ACC, SAFE |
| `V02-feel.mjs` | browser | FEEL, SND 6 to 8 |
| `V02-files.mjs` | node | ART, DOC, SAFE 7 |
| `V02-shots.mjs` | takes pictures in the Playwright test space | LOOK |

## The owner's brief, and where each wish is proven

| Wish | Points |
|---|---|
| V0.1 is kept as a branch of its own that can always be returned to | REL 1 |
| A first page with two big, attractive cubes: Image Studio, Game Studio | CH, LOOK 1 to 3 |
| The Image Studio gives exactly what there is now | IMG |
| Game Studio: own OpenRouter key, in the browser only | KEY |
| Chat on one side, preview and assets on the other; no real building yet | GS, CHAT, AST |
| Open a project: only New project and Sample 01 at first | PRJ |
| Sample 01 opens the real game | GS 6, PLAY 1 |
| Painted 5x3 path in 15 cubes, scrambled, turned back by the player | PLAY, ART, LOOK 4 to 9 |
| The program knows the right directions; when right: ding, and the squirrel runs and takes the nuts | RUL, WIN, SND |
| Each level harder | RUL 2, RUL 7 |
| It must be fun | FEEL, WIN, LOOK, REL 4 |
| Pure HTML, CSS, JavaScript, Three.js | SITE 8 |
| Folders: a studio folder with an Image Studio and a Game Studio inside | SITE 1 |
| Research folder in English | DOC 5 |
| Roadmap in the README; work only on phase two; the version stays 0.2 | DOC 1 to 4 |
| Modest content: no people, nothing suggestive | ART 9 |

---

## SITE: folders, addresses, old links

| Id | Must be true | How |
|---|---|---|
| SITE 1 | `nano-banana-studio/` holds `index.html`, `image-studio/index.html` and `game-studio/index.html`. `app/` holds two files only: `index.html` and `tutorial.html` | auto |
| SITE 2 | The root `index.html` leads to `nano-banana-studio/` | auto |
| SITE 3 | `app/?a=1#b`, `app/index.html?a=1#b` and `app/tutorial.html?a=1#b` land in `nano-banana-studio/image-studio/` (the tutorial on its page) with query and hash unchanged, and Back does not trap the visitor | auto |
| SITE 4 | Everything works under a sub-path, as on GitHub Pages: the whole site is served under `/repo/` for all browser checks, and no request goes outside that prefix | auto |
| SITE 5 | From the chooser one click reaches each studio, and each studio's page boots without a console error | auto |
| SITE 6 | The publish script publishes `index.html`, `app/` and `nano-banana-studio/`, nothing else, and refuses a build without the three pages. The staged test copy holds exactly the same paths: no `.env`, no server file | auto |
| SITE 7 | `publish-ghpages.sh --dry-run --working-tree` ends without an error and lists the three pages | lead |
| SITE 8 | No build step and no new library: the new pages load only files of this repository; `vendor/` and `fonts/` are byte-identical to V0.1 | auto |
| SITE 9 | `syntax-check.mjs` covers the Image Studio, chooser, Game Studio, sample and `server.js`; 0 failures | auto |

## IMG: the Image Studio, moved and otherwise unchanged

| Id | Must be true | How |
|---|---|---|
| IMG 1 | Every file of V0.1's `app/` exists in `image-studio/` with the same bytes, except: `js/io/samples.js` (one entry less) and the two removed `lighthouse-flat` pictures | auto (against the V0.1 commit) |
| IMG 2 | It boots, shows the Paper theatre on a first visit, and `document.body.dataset.ready` is `1` | auto |
| IMG 3 | The Samples dialog shows six cards in this order: `paper-theatre`, `lighthouse-layers`, `night-city`, `under-the-sea`, `desert-caravan`, `example-2`; each opens with 13, 4, 11, 11, 11, 1 layers | auto |
| IMG 4 | Work and key saved in V0.1 (same browser, same site) are still there: with a stored key the Key button shows it; the databases and storage keys keep their names | auto |
| IMG 5 | The existing checks, with their paths renewed, give the V0.1 results. A failure is accepted only if the same point fails on V0.1 on the same machine | auto (the old suite), compared by the checker |
| IMG 6 | The picture is the same as V0.1's: first screen, a sample open, the Samples dialog, wide | look: LOOK 12 |

## SRV: the local server and the test server

| Id | Must be true | How |
|---|---|---|
| SRV 1 | `node server.js`: `/` is still the Image Studio; `/nano-banana-studio/` is the chooser; both studios answer below it | auto |
| SRV 2 | A folder address without its slash answers 301, query kept | auto |
| SRV 3 | Tries to leave the folder (`..`, `%2e%2e`, `%5c`, a second slash) answer 404 and never a file outside `nano-banana-studio/` | auto |
| SRV 4 | `/api/*` behaves as before (the old server check passes) | auto (H1) |
| SRV 5 | `static.mjs <port>` serves the Image Studio at `/`; `static.mjs <port> nano-banana-studio` serves the chooser at `/` | auto |
| SRV 6 | The server prints the chooser's address, and the Windows starter opens it | auto (text) |

---

## CH: the chooser

| Id | Must be true | How |
|---|---|---|
| CH 1 | Two real links, `image-studio/` and `game-studio/`, in this order, with the names and lines of DESIGN 1.1. Title text exact | auto |
| CH 2 | Wide: cube edge 324 px within 2; both cubes stand on one line; title, cubes, names and footer all inside the window; no scroll bar; the awake tree clears the title and stays inside the focus ring | auto |
| CH 3 | Phone: cards stacked, both whole inside 390x844, no scrolling in either direction. Low: side by side, names shown, lines hidden | auto |
| CH 4 | Hover and keyboard focus wake a card; leaving brings it back to rest. The other card does not move | auto |
| CH 5 | The Game cube awake: three wrong tiles turned right and the gold line whole. The Image cube awake: the layers stand apart | auto, LOOK 2 |
| CH 6 | Click, Enter and tap open the studio. Ctrl, Cmd, Shift and middle click stay plain links; a second click while the card is leaving is not lost. Coming Back shows both cubes at rest | auto |
| CH 7 | Keyboard only: Tab reaches exactly the two cards, the focus ring is seen and touches neither the title nor the footer line | auto, LOOK 2 |
| CH 8 | Reduced motion: no animation runs, both cubes stand still in their awake state | auto |
| CH 9 | At rest nothing animates (no running animation 6 s after the load) | auto |
| CH 10 | No WebGL, no three.js, no request outside the site, no console error | auto |
| CH 11 | The first look is attractive: large, clean, deep, no broken face, seam or flattened cube | LOOK 1 to 3 |

---

## GS: the Game Studio's screens

| Id | Must be true | How |
|---|---|---|
| GS 1 | Routes `#/`, `#/p/<id>`, `#/p/sample-01` work by link, reload, Back and Forward; an unknown id goes to `#/`; browser titles as in DESIGN 2 | auto |
| GS 2 | Top bar: mark and `NB3 Studio` lead to the chooser, `Game Studio` to the projects, in a project a `Projects` button and the name; `Key` at the right | auto |
| GS 3 | Project page, wide: chat column 320 to 420 px at the left; the rest is Preview and Assets | auto |
| GS 4 | Own project, Preview: `No game yet`, its line, and `Play Sample 01`, which opens the sample | auto |
| GS 5 | No control pretends: nothing builds, spends or sends; the chat says `Not built yet` and `Nothing is sent or charged.` | auto |
| GS 6 | Sample 01: the game runs in the frame. The loading words leave when the game reports `ready` | auto |
| GS 7 | A game that reports `failed`, or says nothing for 20 s, gives `The game could not start.` and `Try again`, and `Try again` works | auto |
| GS 8 | Changing to Assets and back does not reload the game: level and turns are the same, and the game was paused meanwhile, sound included | auto |
| GS 9 | `Start again` reloads the frame. `Full screen` is there only where the browser allows it | auto |
| GS 10 | Under 900 px: one pane at a time, tab bar `Chat`, `Preview`, `Assets`; own projects open on Chat, the sample on Preview; targets 44 px or more; no sideways scrolling | auto, LOOK 11 |
| GS 11 | Keyboard: everything reachable, tabs by arrows, focus ring seen, the dialog holds the focus and gives it back | auto |
| GS 12 | No console error on any screen; no request outside the site | auto |

## KEY: the OpenRouter key

| Id | Must be true | How |
|---|---|---|
| KEY 1 | No key: the `Key` button is yellow. Nothing asks for a key by itself | auto |
| KEY 2 | The Image Studio's dialog opens, with the two added lines of DESIGN 2.4 | auto |
| KEY 3 | Save, reload: `Key saved` with a green dot. The Image Studio shows the same key as saved, and the other way round | auto |
| KEY 4 | Forget removes it in both. The dialog shows a saved key only shortened | auto |
| KEY 5 | `Check the key` makes one free `GET` to `/api/v1/key` (answered by the check, never sent out), and shows its answer or its error as a sentence | auto |
| KEY 6 | Opening, saving, chatting and playing make no call to openrouter.ai | auto |
| KEY 7 | The key is never in the address, in a project, in a message to the game, or in the console | auto |

## CHAT and PRJ: chat and projects

| Id | Must be true | How |
|---|---|---|
| CHAT 1 | First messages, idea chips and labels word for word as in DESIGN 2.3; a chip fills the box and does not send | auto |
| CHAT 2 | Enter sends, Shift+Enter breaks a line, Send sleeps while empty; the first note is answered, later ones get `Saved` | auto |
| CHAT 3 | Notes stay with their project after a reload, for Sample 01 too, and show as plain text (a note holding `<b>` or a script shows as typed) | auto |
| CHAT 4 | A Hebrew note runs right to left | auto |
| PRJ 1 | First visit: exactly two cards, Sample 01 first, then New project; `None yet.` line under them | auto |
| PRJ 2 | New project opens at once as `Untitled game` with the focus in the chat box; the next is `Untitled game 2` | auto |
| PRJ 3 | Renaming saves on Enter and on leaving, at most 60 characters; empty becomes `Untitled game` | auto |
| PRJ 4 | Remove asks first; Cancel keeps; Remove deletes only that project. Sample 01 has no Remove | auto |
| PRJ 5 | Storage blocked, or broken data in it: the page still works, and says the sentence of DESIGN 2.2 when blocked | auto |
| PRJ 6 | The idea box of DESIGN 2.2 with its words; `Start project` sleeps while the box is empty; a chip fills the box and does not start; `Start project` opens `Untitled game` with the text as its first note, which is answered; `New project` has no note; the Sample 01 card is two columns wide at 1440, one at 390; at 390x844 the chips stand in one row that slides sideways and the sample's `Play` is whole on the first screen; each chip reached with Tab stands wholly in view | auto |

## AST: assets

| Id | Must be true | How |
|---|---|---|
| AST 1 | Own project: the two lines of DESIGN 2.3 | auto |
| AST 2 | Sample 01: every item of the manifest once, in the groups Michael, Things, Forest, Tiles, in this order, and every picture loads; a `Forest` card is two `Tiles` cards wide, the gap between them included | auto |
| AST 3 | A click opens name, size, `Painted by Nano Banana 3` and the prompt; code-made pieces say `Drawn in code` | auto |

---

## RUL: the rules of Sample 01 (no browser)

The check holds its own small solver, written apart from the game's. Both must agree.

| Id | Must be true | How |
|---|---|---|
| RUL 1 | The eight levels equal the table in DESIGN 3.5: rows, tiles, angles, acorns, rooted, linked, limits | auto |
| RUL 2 | Every level can be solved. Number of different trails: 1, 1, 1, 2, 1, 1, 1, 1. Best turns: 2, 11, 18, 24 (short way 12), 20, 18, 21, 25 | auto |
| RUL 3 | No level starts won. The trail at the start is 2, 0, 0, 0, 0, 0, 0, 1 tiles long | auto |
| RUL 4 | Won means the trace leaves by the right side of the end row, never a comparison of angles: a straight tile turned by 180 degrees still wins | auto |
| RUL 5 | Ground, rooted and bridge tiles never turn and cost nothing; a linked pair turns together and costs 1 | auto |
| RUL 6 | The bridge is passed twice, straight on each time; the trace always ends | auto |
| RUL 7 | Levels bring in new ideas in the order of the design: turn, corners, decoys and acorns, a choice, all 15, rooted, bridge, linked | auto |
| RUL 8 | Following hints alone from the start wins every level, from the table and from 20 seeded scrambles each | auto |
| RUL 9 | Scrambles for seeds 1 to 200, each level: same seed same board, solvable, not won, trail at most a third of the solution, best at least 60% of the table's; level 1 never changes; no `Math.random` in the rules | auto |
| RUL 10 | Stars at, one below and one above each limit; level 4 needs all acorns for three | auto |
| RUL 11 | Pictures: each tile gets one of its own kind, two equal pictures never touch, same level same choice | auto |

## PLAY: playing by clicking

Played in a real browser through the real tile buttons with mouse clicks, at `?anim=0`, wide; then again on the phone with taps.

| Id | Must be true | How |
|---|---|---|
| PLAY 1 | The first view is the title over the **whole board of 15 joined tiles** (a solved board of its own, PLAN section 1), its gold trail lit from start to tree. Neither the title nor `Play` covers any of the 15 tiles (wide and phone) | auto, LOOK 4 |
| PLAY 2 | `Play` opens level 1 | auto |
| PLAY 3 | All eight levels are won one after the other with clicks only, each in its best number of turns, through `Next level`; one click before the end the level is not won; the turns pill holds that best, shown on a wide screen only | auto |
| PLAY 4 | The turn count equals the clicks that turned something. Clicks on ground, rooted and bridge tiles change nothing | auto |
| PLAY 5 | Fast clicking loses nothing: 9 clicks on a corner as fast as possible, animations on, end at one quarter turn, `Turns 9` | auto |
| PLAY 6 | The tile buttons lie exactly over the drawn tiles (1 px), without gaps, wide, phone and low, and after a resize | auto |
| PLAY 7 | Wide: start left, tree right. Phone: start at the bottom, tree on top. Tiles about 137 px in the studio at 1440x900 and 79 px on the phone (10% either way). At 900x600 the pills and buttons at the top do not touch | auto, LOOK 5, 9 |
| PLAY 8 | `Start again` brings the starting angles and 0 turns | auto |
| PLAY 9 | The map opens every level; the current one is marked; stars and their sum are right | auto |
| PLAY 10 | Level 4 the short way: won, no acorns, fewer than three stars, its own sentence | auto |
| PLAY 11 | After level 8 with 24 of 24: `The tree is full of nuts!`, then `Levels` and `Play again` work | auto |
| PLAY 12 | `Again` gives a new scramble that can be won (not in level 1), and the turns pill holds the scramble's own best | auto |

## WIN: the win

One run of level 2 with animations on, at its own speed.

| Id | Must be true | How |
|---|---|---|
| WIN 1 | Order: last tile lands, quiet, ding, run, arrival, card. Ding no earlier than 150 ms after the landing; run no earlier than 350 ms after the ding; the arrival no earlier than 2.3 s after the run starts (level 2); the card no earlier than 900 ms after the arrival | auto |
| WIN 2 | Michael passes the middle of every tile of the player's own trail, in order, and ends at the tree | auto |
| WIN 3 | During the run he shows running pictures, at the tree the happy one with a nut; nuts fall; chatter is heard | auto, LOOK 7 |
| WIN 4 | The card shows the right words, turns, best and stars. It covers neither Michael nor the tree (wide, phone, low). Wide (level 2) it stands above the board and under the buttons at the top; phone and low, 16 px from the bottom | auto, LOOK 7, 10 |
| WIN 5 | A tap after the ding goes straight to the card, with the same result | auto |
| WIN 6 | Tile clicks after the last tile change nothing | auto |
| WIN 7 | `Next level` has the focus; Enter goes on | auto |

## PRG: progress

| Id | Must be true | How |
|---|---|---|
| PRG 1 | Stars, last level, sound and music choices survive a reload | auto |
| PRG 2 | A worse result never lowers the stars | auto |
| PRG 3 | With progress, the title's `Play` goes to the first level without a star and `Levels` is offered | auto |
| PRG 4 | `Clear my stars` asks first, then clears | auto |
| PRG 5 | Storage blocked or broken: the game plays on, without an error | auto |

## SND: sound

| Id | Must be true | How |
|---|---|---|
| SND 1 | Every sound of DESIGN 3.10 exists and, rendered offline, is neither silent nor clipped (peak 0.01 to 1.0) and ends | auto |
| SND 2 | The ding's strongest pitch is C6 (1046 Hz, 2% either way) and it rings for more than a second | auto |
| SND 3 | The trail notes rise over 15 steps with the listed pitches | auto |
| SND 4 | The chatter is a row of nine separate ticks | auto |
| SND 5 | One round of the music renders, lasts 8 bars, and is quieter than the ding | auto |
| SND 6 | No sound system before the first click; it runs after `Play` | auto |
| SND 7 | `Sound` and `Music` switch apart from each other, at once, and are remembered | auto |
| SND 8 | Hidden or paused: suspended. Back: running again | auto |

## FEEL: the parts that make it fun

| Id | Must be true | How |
|---|---|---|
| FEEL 1 | Level 1, first time: the wind. The trail is whole, then tiles (2,1) and (3,1) are out of place. A tap skips it; the second visit does not repeat it | auto |
| FEEL 2 | Level 1: after 2 s without a tap the paw shows tile (2,1); the first turn removes it for good | auto |
| FEEL 3 | Each gain lights the trail and plays the note of its new length; each loss plays the low note only | auto |
| FEEL 4 | Joined acorns are lit and counted; leaving dims them | auto |
| FEEL 5 | Hint: first press shows a tile, second turns it and counts; never a rooted one; pairs together | auto |
| FEEL 6 | After 40 s without progress the hint button breathes once | auto |
| FEEL 7 | Michael and the tree answer a tap; every third tap on Michael is a flip | auto |
| FEEL 8 | Rooted and bridge tiles wobble with a knock; ground rustles | auto |
| FEEL 9 | Three moods: levels 1 to 3, 4 to 6, 7 and 8 have different backdrop and tile pictures (or the tints of DESIGN 4.4) | auto, LOOK 5 to 8 |
| FEEL 10 | A tap after which the turned tile fits a neighbour that is not on the trail plays the fit tick exactly once; a tap that fits none, or only the trail, plays none | auto |

## ACC: keyboard, screen reader, reduced motion

| Id | Must be true | How |
|---|---|---|
| ACC 1 | Level 2 is won with the keyboard alone: arrows, Enter, then Enter for the next level. On the phone layout arrows follow what is seen | auto |
| ACC 2 | R, H, M, N, L and Esc work; the focused tile has its ring | auto |
| ACC 3 | Tile labels say place, kind, openings, trail and acorn, and change after a turn. The live line speaks the trail length and the win | auto |
| ACC 4 | Reduced motion: no idle moves, zoom, specks, puffs, wind or hops; level 2 can be won; Michael still arrives; all sounds still asked for | auto |
| ACC 5 | Buttons have names; game buttons are at least 48 px, tiles at least 44 px on the phone | auto |

## SAFE: robust and quiet

| Id | Must be true | How |
|---|---|---|
| SAFE 1 | No WebGL: the message of DESIGN 3.12, not an empty page; the studio gets `failed` | auto |
| SAFE 2 | WebGL lost during play: the same message, no error storm | auto |
| SAFE 3 | Idle draws nothing: at `?anim=0` the frame count stands still for 3 s | auto |
| SAFE 4 | No request outside the site in the whole run, and none to openrouter.ai | auto |
| SAFE 5 | No console error or uncaught exception in the whole run | auto |
| SAFE 6 | The test hook `window.__game` can be read but not used to change the game | auto |
| SAFE 7 | No key, private path, mail address or machine name in any file changed in v0.2 | auto |
| SAFE 8 | The game listens only to messages of its own parent on the same origin, and the studio only to its own frame | auto |

---

## ART: the pictures

| Id | Must be true | How |
|---|---|---|
| ART 1 | Every file DESIGN 4 names exists at its size, or its fallback of 4.4 is in force and written in the manifest or the art table | auto |
| ART 2 | `manifest.json` has the agreed shape, lists every picture of its folder, and sizes match the files | auto |
| ART 3 | All of the sample's `art/` is under 4 MB; tiles are 512x512 | auto |
| ART 4 | Sprites have real transparency: all four corners clear | auto |
| ART 5 | Painted trail sheets keep the exact path: 60 of 60 sides right, none more than 3% off | the art job's measurement, seen by the checker |
| ART 6 | Turned at random, the openings of neighbouring tiles meet and the set looks like one picture | LOOK 5, 6 |
| ART 7 | Michael is the same animal in all poses, and reads as a squirrel at phone size | LOOK 5, 9 |
| ART 8 | The nuts on the tree are seen at phone size | LOOK 9 |
| ART 9 | No people, nothing suggestive, no text in any picture | LOOK, every sheet and backdrop opened once |
| ART 10 | The Sample 01 card is a real picture of the finished game | auto (exists, 960x600), LOOK 10 |

## DOC: words around the product

| Id | Must be true | How |
|---|---|---|
| DOC 1 | README: titled V0.2; links to the chooser, the Image Studio's tutorial and Sample 01; every relative link leads to a file | auto |
| DOC 2 | README roadmap, four phases in order: 1 Image Studio, done; 2 Game Studio, now; 3 a server with login, not hosted on GitHub; 4 a paid service (SaaS), in a separate private repository based on this one | auto |
| DOC 3 | It says honestly what the Game Studio does not do yet | auto |
| DOC 4 | The version is 0.2 everywhere it is named as current; no 0.2.1, no 0.3 | auto |
| DOC 5 | `Research/` is there, in English: game design, layer-model games, Nano Banana, studio screens, web technique, art spike, spend log | auto |
| DOC 6 | Docs that name `app/` as the studio's folder are renewed, history files left alone | auto (list in PLAN) |
| DOC 7 | Kavana: the check says 0 errors, the review passed for every new unit, and the source was changed before the code | auto when the tool is given, else lead |

## LOOK: pictures to open and judge

Taken with `V02-shots.mjs` in the Playwright test space from the staged site. For each: is it right, and would a stranger want to click?

| Id | Picture | Look for |
|---|---|---|
| LOOK 1 | Chooser, wide, at rest | two big solid toys, straight edges, pools of light, nothing cut |
| LOOK 2 | Chooser, wide, Game cube hovered; then Image cube focused | gold line whole, squirrel near the tree; boat sails out of the box; focus ring |
| LOOK 3 | Chooser, phone and low | both cubes whole on one screen, names readable |
| LOOK 4 | Sample 01 title, wide in the studio, and phone | all 15 painted tiles joined and lit gold, Michael at the start, tree with nuts at the end, title and Play clear of the tiles |
| LOOK 5 | Level 3 half solved, wide, in the studio | depth of the blocks, crisp art, lit and unlit clearly different, HUD calm |
| LOOK 6 | Level 5 at its start, wide | scrambled but one family; autumn mood |
| LOOK 7 | Level 4 won, nuts falling, card up, wide | Michael and tree uncovered, joy |
| LOOK 8 | Levels 6, 7 and 8 at their start, wide | rooted, bridge and pairs understood at a glance; night readable |
| LOOK 9 | Level 5, phone, in the studio | tall layout, tile about 79 px, nothing cut off |
| LOOK 10 | Win card on phone and low; map, wide and phone; ending | nothing covered or cut |
| LOOK 11 | Projects, own project, sample project, Assets, key dialog: wide and phone | same family as the Image Studio, aligned, nothing cut |
| LOOK 12 | Image Studio: first screen, sample, Samples dialog, wide, beside V0.1 | no difference except six cards |

## REL: release

| Id | Must be true | How |
|---|---|---|
| REL 1 | A branch for V0.1 exists on GitHub and holds the V0.1 state | lead |
| REL 2 | All `auto` points passed in one full run on the final files, by a checker who built none of them | lead |
| REL 3 | The staged site is served over HTTPS for the owner's own test, with a short list of what to try | lead |
| REL 4 | The owner has played it and approved. Only then: push, merge to `main`, publish | owner |

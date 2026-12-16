# QA-B2 — Step 6, fresh eyes (PLAN.md §7)

14 Dec 2026, Linux container. Headless Chrome via `build/tools/cdp.mjs`, SwiftShader (software)
rendering. Own server `NB3_PORT=4588 node server.js`, no key. The paid routes were answered inside the page by S5-lib's fake
(`installHooks`, `statusKey: true`); dialog edge states also through `app/dev/ui-test.html`. `logs/calls.jsonl` had 14 lines
before and after every script, so nothing reached the server's paid routes. No product file was changed.

Scripts (rerunnable, `NB3_BROWSER=…/chrome-wrap.sh node build/checks/<name>`): `QA-B2-lib.mjs` (shared), `QA-B2-story.mjs`
(item 1), `QA-B2-motion.mjs` (item 2), `QA-B2-look.mjs` (items 3, 4, 6), `QA-B2-dec.mjs` (14 Dec amendments),
`QA-B2-harness.mjs` (dialog edge states), `QA-B2-probe.mjs` (probes behind two findings). Raw numbers: `build/reports/QA-B2-out/run-log.txt`.

## Screenshots (`build/reports/QA-B2-out/`, 70 PNG, 22 MB)

**Item 1, storyboard** (`S-<size>-NN-*.png`, at 1920x1080 and 1440x900): 01-start, 02-demo-opened, 03-slider-100 (+ 03b front,
1920 only), 04-turn-y, 05-turn-x, 06-roll-z, 07-typed-angles, 08-selected, 09-moved, 10-generate, 11-split-open,
11b-split-found, 12-rebuild, 13-export.
**Item 2, motion** (contact sheets): `M-01-opening-12fps`, `M-02-flat-to-all-the-way-12fps`, `M-03-view-presets-12fps`,
`M-04-slider-sweep-0-100`, `M-05-slider-50-70-handover`.
**Item 3, Hebrew**: `H-01` names in the panel and on the tags, mixed document title · `H-02` selected · `H-03` Hebrew prompt ·
`H-04` document named from a Hebrew prompt · `H-05` Hebrew part in Split; also `X-05` (Rebuild list).
**Item 4, white parts**: `W-all-the-way-front`, `W-fan-three-quarter`, `W-fan-three-quarter-darkroom`.
**Item 6, reference**: `R-01-reference-vs-opened`, `R-02-reference-vs-fan60`.
**14 Dec amendments**: `D-01`/`D-02` Generate running / stopped · `D-03` Rebuild read-only list · `D-04`/`D-05` Rebuild
running / stopped · `D-06` result · `D-07` way-back button · `D-08` its tip · `D-09` brought back · `D-10a`, `D-10` partial split
(429) · `D-11a`, `D-11` after "Try the failed parts again" · `D-12` 402 mid-run · `D-13-inspector-worst-*` (1440x900,
1280x720, 1040x700) · harness `X-01` partial, `X-02` stopped (402), `X-03` plate failed, `X-04` 9 rows at 1280x720, `X-05` Hebrew
row, `X-06` nothing moved, `X-07` empty state with the way-back button, `X-08` 1040x700 selected, `X-09` real empty state.

Caveat on two shots: in `W-all-the-way-front` and `R-02` the dock reads 0 % / 27 % while the stage is at 100 % / 60 %. That is
my script's doing (it set the stretch through the store with `source: 'dock'`, which the dock does not echo), not a finding.

## What works (checked, not findings)

- Stop in Generate and Rebuild: the dialog shows only `Stop` while running; after Stop the form returns with the typed prompt
  (Hebrew included) or "Anything else?" kept, focus back in the field, no error line, toast
  `Stopped. The call that was running may still be charged.`; the document is unchanged.
- Rebuild "What changed" is plain text: 0 list elements in the tab order; Tab goes Anything else? → 1K → Cancel → Rebuild →
  Close. First focus is "Anything else?". Hebrew row is right to left (`X-05`). The prompt sent (fake) has no amounts or
  directions: "Parts placed by hand … Boat. / Parts taken out … Clouds. / … see-through: Sun. / Also: make it evening".
- Way-back button: appears after "Open the result"; tip `Bring back the last picture`; one click restores the 13 layers with the
  boat's move (x 160, rz 8); a second press would swap back (`caps.previous` = "Paper theatre rebuilt").
- Partial split (House 429 twice): list stays, House "Failed" with its sentence, note, `1 call, about $0.05.`; retry sends one
  cut-out and puts House between Sun and Tree. 402 mid-run: banner with the sentence + `The finished parts were kept.`
- Inspector worst case (-9999 / 180 / 1000 % / 100 %) fits at 1440x900, 1280x720 and 1040x700: no value over its unit, no
  label over its value, nothing scrolls.
- The 60 % hand-over is continuous: sheet z at 59/60/61 % = ±3.211 / ±3.304 / ±3.271, x,y only start to move after 60 %
  (`M-05` shows no jump).

## Findings

No blockers.

### Should fix

1. **Move tool: dragging a small part grabs the gizmo instead and pushes the part in depth.** Select the Boat (click it at
   three-quarter, 50 %), press M, drag the boat from its middle 120 px right. The gizmo's centre handle sits exactly over the
   part, so the gizmo owns the drag: t became x 593.3, y −183.2, **depth −475.4** at 1440x900 (x 136.3, **z −786.1** at
   1920x1080), and the boat is now hidden under the gizmo. Rebuild then reads "moved 37 % … and 18 % up" for a 124 px drag.
   See `S-1440x900-08-selected` → `S-1440x900-09-moved`, `S-1440x900-12-rebuild`. (ENGINE.md §9: "gizmo has a handle under the
   pointer → the gizmo owns the drag"; for parts smaller than the gizmo this means the in-plane drag can never start.)
2. **Inspector is not whole numbers after a drag.** Same steps: Position shows `593.3px`, `−183.2px`, Depth `−475.4px`
   (`S-1440x900-09-moved`). The scrub shows one decimal whenever the value is not whole (`scrub.js` render), the stage writes
   tenths (`stage/sheets.js`: "rounded on write: positions 0.1 px"). PLAN.md B promised whole numbers; the View angles do the same (`23.7°`).
3. **A white part is invisible on the light table.** A white cut-out (pure white, soft edge) added as a layer: contrast
   against the sheet behind it, median **1.04**, 90th percentile 1.12, **89 %** of its pixels below 1.1 (all the way, front);
   fan three-quarter: 1.03 / 1.12 / 84 %. In the Darkroom: 16.5. On screen the part shows only as the selection outline
   (`W-all-the-way-front`, first sheet). The demo's sun: median 1.12 (light table); the demo's clouds are pink, 1.6 — fine.
4. **First start flashes the empty state.** `?fresh=1` (a first visit): from 0.25 s to about 0.95 s the stage shows "Drop a
   picture or a layered SVG" with its three buttons, then the demo replaces it (`M-01`, rows 1–2). Software rendering on a
   loaded 4-core machine; on the real PC it will be shorter, but it is the very first thing a user sees.
5. **Split on a layered picture replaces every layer without saying so.** On the 13-layer demo (with a moved boat) the Split
   dialog offers `Split into 4 layers` with only "Nano Banana 3 cuts each part out and repaints the background behind it."
   (`S-1440x900-11b-split-found`); `split` calls `store.replaceLayers` with the new layers, so the 13 layers and the move go
   (undo brings them back). The dialog should say that the picture is flattened first and its layers replaced.
6. **Hebrew layer names float away from their thumbnail.** `.lrow__name` is `dir="auto"`, so a Hebrew name aligns to the
   right end of the row, next to the lock and More buttons, ~100 px from its thumbnail (`D-03`, `H-01`: "סירה",
   "דקלים ליד הים בערב"). Latin names sit left. The tags on the stage and the Rebuild list are fine.
7. **One state, three words after a 402.** The unfinished part's row reads `Stopped` (grey), the note under it says
   `Failed parts are missing from the layers until they are cut out.`, the toast says `… · 1 failed`, with a green (ok) dot
   (`D-12`, `X-02`: five rows "Stopped" and no row "Failed").
8. **Selected layer row hidden at 1040x700.** Harness `?select=3` at 1040x700: the selected row ("Stage floor") is cut off at
   the bottom of the Layers list, only its yellow edge shows (`X-08`). The list gets about 170 px once the inspector opens;
   the row is not scrolled into the space that is left.
9. **Same action, two names.** The View panel's reset is `Straight on (1)`; the Views menu calls the same preset `Front` (1)
   (`viewpanel.js`, `dock.js`).
10. **Generate: a Stop after the answer arrived loses the spend** (code reading, not run): `main.js` `generate` throws
    `Stopped.` before `store.addSpend(cost)`; `rebuild` adds the spend first. The picture was paid for but the top bar does
    not count it.

### Taste (16)

1. Depth row reads "Depth [Depth … px]": the row label and the field label repeat (`D-13-*`); Opacity's field has no label.
2. The way-back button is an unlabelled icon; its tip does not name the picture it brings back ("Paper theatre") (`D-07`, `D-08`).
3. Price lines: Generate `One Nano Banana 3 call, about $0.05.` vs Rebuild `1 call, about $0.05.` vs Split `4 calls, …`.
4. Saving: `Save PNG` (Rebuild result) vs `Save as PNG` (layer menu); `Reset` (inspector) vs `Reset position` (layer menu).
5. `Flat` names both the slider's left end and the Lens slider's left end (a different thing) in the same dock.
6. "Turn the view (O)" (tool) vs "Drag: turn the deck" (hints) for the same gesture.
7. The spend button changes width ($0.00 → `under $0.01`), shifting all top-bar buttons ~34 px left (`S-1440x900-11b`).
8. Toasts sit under the modal backdrop (dimmed, `D-02`) and over the sheet tags at the top of the stage (`D-11a`).
9. A sideways drag changes X and Z in the View fields too (−14,−38,0 → −12, 23.7, 13.6, `S-*-04`): a free trackball; a 200 px
   flick adds ~125° of inertia (probe), easy to lose the picture on a first drag.
10. At 100 % in the three-quarter view the wall itself is tilted −38° and the tags touch the sheet above (`S-*-03`); front
    view is clean (`S-1920x1080-03b`).
11. Empty state: Layers header `0` + "No layers yet." while the Picture section shows `–` / `–` (`X-09`).
12. Rebuilding a rebuilt picture names it "… rebuilt rebuilt".
13. The document name button has no `dir="auto"` (its rename input has): a Hebrew-first mixed title keeps LTR order
    (`H-01`). Mixed "Town עיר 2" shows as "Town 2 עיר" (plain bidi).
14. A view-preset key waits ~170–250 ms (2–3 identical 12 fps frames) before the motion starts (`M-03`; software rendering,
    may be the environment).
15. The partial-split toast uses the ok kind (green dot) although a part failed (`D-10`).
16. The Rebuild list (9 rows, `X-04`) has no overflow cue other than the scrollbar; cdp.mjs hides scrollbars, so whether the
    real scrollbar is enough was not judged.

### Item 5, every sentence (read from `app/js/ui/*.js`, `main.js`, `pipeline.js`, `io/*`, DESIGN.md §8)

Sentence case and plain words hold everywhere in the interface; every DESIGN §8 string is present as written. Beyond the
should-fix 9 and taste 3–6, notes: `Video recording is not installed yet.` and `Unknown move "x". Use turntable, open or
openTurn.` are developer wording (hardly reachable); `Choose at least one part to cut out.` (pipeline) and `Add at least one
part.` (dialog) say the same thing two ways; `No OpenRouter key in .env` is technical but deliberate.

### Item 6, side by side with `reference/nb3-layers-featured.jpg` (`R-01`, `R-02`)

The pose matches well (three-quarter −14, −38, front sheet lower left, deck rising to the upper right, thin grey rounded
outlines, white ground). What still differs:
- Spacing (by eye, not measured): as it opens (27 %) the studio's 13 sheets look packed closer than the reference's 11;
  at 60 % they spread into a long thin diagonal with small sheets (`R-02`). No stretch gives the
  reference's look of large sheets with clear, even gaps.
- Framing: the reference has generous white margins; the opened studio deck runs nearly edge to edge, its back sheets and
  tags against the top of the stage.
- Perspective: the studio's back sheets are still visibly smaller (16° lens); the reference looks near-orthographic.
- The reference has no name tags; the studio shows them by default, a row of chips along the top edge.
- Taste of the art: the reference's parts are big and fill their sheets; several demo sheets (Title, Birds, Cat) are almost
  empty cards in front of the deck.

## Not run

- Real GPU, device-pixel-ratio 1.25/1.5/2, Windows fonts and Ariel's browser: Linux container, SwiftShader only (QA-B1's job).
- Frame timing judged only roughly: SwiftShader on a shared 4-core machine (screencast gaps median 17–50 ms, worst 667 ms
  during the opening's load).
- Scrollbars: cdp.mjs launches with `--hide-scrollbars`, so no scrollbar appears in any shot.
- Export downloads, the video dialog's recording, the OS file picker, drag-and-drop: Export was only opened as a menu.
- Rename of the Sun row to Hebrew in `QA-B2-look` did not happen (the double-click landed while the list scrolled); the
  other four renames did. Not counted as a finding.

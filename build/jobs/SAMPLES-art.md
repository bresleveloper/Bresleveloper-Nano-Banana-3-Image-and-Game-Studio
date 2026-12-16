# SAMPLES — free pictures to play with (Sonnet: builds, draws, looks)

Read `build/jobs/LINUX.md`, `build/jobs/COMMON.md`, then **`docs/SAMPLES.md` (the law for this job)**, `docs/DEMO-ART.md` (the demo's
style and how its SVG is built), `docs/DESIGN.md` (dialogs, cards, words), and `app/js/io/import.js` (what the importer reads: a
layered SVG, pictures, a `.nb3.json` project) and `app/js/io/export.js` (how a project file is written).

## Files that are yours
`app/samples/*` (new), `app/js/io/samples.js`, `app/js/ui/dialog-samples.js` (both are stubs with the final export names: keep the
names), `build/checks/SA-samples.mjs` (new), `build/tools/make-samples.mjs` (new, if you build the files with a script).
You may append a block of CSS for the dialog to `build/reports/SAMPLES-css.txt`: you do NOT own `app/css/app.css` (KEY-UI does);
name every class `samples__*` and say in the report that KEY-UI or the next UI job must paste it. Until then the dialog must still look
acceptable with the existing classes (`btn`, `note`, the kit).
NOT `main.js`, `dialogs.js`, `overlays.js`, `topbar.js`, `app/css/*`: KEY-UI wires your two files into the studio at the same time.

## Do
1. **The real split** (`lighthouse-layers`): from `build/checks/SMOKE-pics/` (read-only for you; copy, never edit), make a sample that
   opens with the repainted background at the back and the three transparent cut-outs (sailboat, lighthouse, clouds) in front, each
   exactly where it sits in `01-generate.jpg`. Crop each cut-out to its content and keep its offset in whatever way the chosen format
   keeps it. Prove the placement: flatten the opened document in the page and compare with `01-generate.jpg` (mean absolute difference
   per channel, report the number; under 12 out of 255 is the target, the repainted background differs from the original where the
   parts were cut, so report also the figure outside the cut-out boxes).
2. **The flat picture** (`lighthouse-flat`): `01-generate.jpg` (1152×864), as it is.
3. **Two or three new layered scenes**, drawn by you as layered SVG in the demo's flat paper-cut style (DEMO-ART.md), 6–12 layers
   each, clear depth from back to front, at 1600×1000 or 1000×1000, a name per layer that the importer turns into the layer name
   (read how the demo names its layers). Ideas you may use or replace: a night city with moon and three rows of buildings; under the
   sea with rays of light, rocks, seaweed and fish; a desert with dunes, a camel caravan and a big sun. Make them pleasant to look at
   when the deck is fanned out: parts that read as objects on their own.
4. **Thumbnails** and `SAMPLES` entries for every sample (the demo stays first). Total `app/samples/` under 4 MB.
5. **The dialog** (`dialog-samples.js`): the grid of cards of `docs/SAMPLES.md` §2, keyboard reachable, one column under 520 px.
6. **Proof** `build/checks/SA-samples.mjs` (hidden Chrome through `build/tools/cdp.mjs`, static server, numbered checks, prints
   `RESULT: n passed, m failed`, exit 1 on any failure): for every entry, `fetchSample(id)` gives a File, and the importer
   (`docFromFiles([file])` in the page) builds a document with the expected layer count and frame size and every layer has a
   picture; the real split's placement figure of step 1; the total size of `app/samples/`.
7. Look at each scene with its deck fanned (the studio's debug words, e.g. `?stretch=0.6&rot=-14,-38,0`, after opening it through the
   page) and at 100% stretch, and fix what looks wrong. Save `build/checks/SA-<id>-fan.png` per sample and say in one sentence each
   what you saw.

## Checks (take the lock for runs; release it when done)
`node build/tools/syntax-check.mjs`, `SA-samples` (all pass), `P1-import` (13 passed, unchanged: you must not have changed the importer).
Report in COMMON's format plus: the list of samples (id, file, bytes, layer count), and the CSS block's path.

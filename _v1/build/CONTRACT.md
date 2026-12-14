# CONTRACT — nb3-studio build (v2, 11 Dec 2026)

Planner = main session. Workers own exactly one file each. Workers report facts, never
decide quality. No judgment calls — every value/behaviour is pinned here.

## Files and owners
- `nb3-studio/server.js` — W1 only
- `nb3-studio/index.html`, `nb3-studio/style.css`, `nb3-studio/app.js`, `nb3-studio/sample/scene.svg` — W2 only
- `nb3-studio/build/reports/W1.md`, `W2.md` — each worker's report
- Checks (W3/W4) may not edit source files; they write `nb3-studio/build/checks/*.md` and report in their reply.
- Existing `PLAN.md`, `README.md`, `questions.md` — read-only for workers.

## Prohibitions (all workers)
- No npm installs, no package.json, no CDN libraries, no external scripts/fonts — Node
  built-ins and vanilla JS only.
- Never print, copy or serve any API key. Keys are read from `.env`, never hardcoded.
- No edits outside your owned files. No agents of your own. No reformatting of read-only
  files.
- Run commands only from your job file. Console output in reports = short excerpts.

## server.js — W1 (port 4577)
Node built-ins only (`http`, `https`, `fs`, `path`; global `fetch` for upstream calls).
Serve `index.html` (`text/html`), `/app.js` (`text/javascript`), `/style.css` (`text/css`),
`/sample/scene.svg` (`image/svg+xml`).

`.env` reading: exactly `fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8")`,
parsed with regex `^\s*([A-Z_]+)\s*=\s*(.*)\s*$` per line (`OPENROUTER_API_KEY`,
`GEMINI_API_KEY`). Missing file/keys → routes return 503 `{"error":"no OPENROUTER_API_KEY
in .env"}` / `"no GEMINI_API_KEY in .env"`. Server itself still starts.

Routes (JSON in/out; any error → res 5xx/4xx `{"error":"..."}`, never HTML):
1. `POST /api/svg-make` body `{prompt:string, size:"2K"|"1K", aspect:"1:1"|"3:4"|"4:3"|"16:9",
   image:DataURL|null}` → Gemini interactions call:
   - URL `https://generativelanguage.googleapis.com/v1beta/interactions`
   - headers `x-goog-api-key: <GEMINI_API_KEY>`, `Content-Type: application/json`,
     `Api-Revision: 2026-05-20`; AbortController timeout 330 000 ms.
   - body:
     `{"model":"gemini-nano-banana-3",`
      `"input":[<imageObj?>, {"type":"text","text":prompt}],`
      `"response_modalities":["text","image"],`
      `"generation_config":{"image_config":{"task":"svg_layering"},"thinking_level":"medium"},`
      `"response_format":{"type":"image","aspect_ratio":aspect,"image_size":size}}`
   - `<imageObj>` (only when `image` != null, FIRST in `input`):
     `{"type":"image","mime_type":"image/png","data":"<base64 part only, no data: prefix>"}`
   - response parse: `steps[]` → steps with `.type == "model_output"` → each
     `content[]` item with `type == "image"`; the item whose `mime_type` contains `svg` →
     the layered SVG, the `image/png` item → preview. Respond
     `{"svg":svgText|null, "preview":"data:image/png;base64,…"|null, "cost":usage?.cost|}`.
   - SVG part missing (PNG-only fallback): respond `{"svg":null, "preview":…}` + HTTP 200 —
     the client shows the fallback message.
2. `POST /api/rebuild` — identical to svg-make; client is required to send its composed
   snapshot in `image`; server treats them the same (thin wrapper, same core function).
3. `POST /api/quick` body `{prompt, aspect, imageDataURL|null}` → OpenRouter:
   - URL `https://openrouter.ai/api/v1/images`, Authorization `Bearer <OPENROUTER_API_KEY>`.
   - body `{"model":"google/gemini-nano-banana-3","prompt":prompt,
     "resolution":"1K","aspect_ratio":aspect}
     ` + `"input_references":[{"type":"image_url","image_url":{"url":dataURL}}]` when image.
   - respond `{"png":"data:<upstream data[0].media_type, fallback image/png>;base64,…",
     "mediaType":media_type, "cost":usage.cost|null, "usage":usage|null}` — NB3 upstream
     may return JPEG bytes labelled PNG (W4 fact, 11 Dec): the dataURL prefix must come
     from the upstream `media_type`, never hard-coded.
- No logging of bodies or keys to stdout; one start line `NB3 studio on http://localhost:4577`.
- `node --check server.js` must pass. Then start the server, `curl -s -o /dev/null -w "%{http_code}"`
  `http://localhost:4577/` (expect 200), POST svg-make with a stub body and missing key → expect
  JSON 503, kill the server. Report: HTTP codes + exact response bodies (short).

## app.js/index.html/style.css — W2
Single page, no libs, dark studio look, Hebrew-free (English labels). Layout:
- Left panel: prompt textarea; `MAKE` button (POST /api/svg-make, no image, aspect select);
  `QUICK` button (POST /api/quick); `DEV: LOAD SAMPLE` button (parse `sample/scene.svg`
  locally — no API); item list (name, kind, show flag, per-item reset); status line.
- Top bar: `SPREAD` range 0–3 step 0.01 default 1 (label shows value); `SNAP PNG`
  (local free raster of stage → downloads + keeps preview); `SAVE SVG` (local baked SVG
  download); `REBUILD` (snapshot → POST /api/rebuild → next round).
- Center: `<canvas>` stage sized to the SVG's viewBox aspect, fit the viewport.
- Bottom: history strip (each round: index, cost, load, download SVG).
- Busy state: `REBUILD` shows "NB3 is rebuilding (1–4 minutes)…" and disables buttons.

State (only this shape): `rounds[] = {items:[Item], svgText, viewBox, cost|null}`;
`Item = {name, kind:"group"|"text"|"image"|"bg", z, orig:{cxPct, cyPct, rotZ, scale},
manual:{dx, dy, rotZ, tilt, scale}, hidden, markup}`. `name` = node `id`/`data-name` or
`Layer n`.

SVG parse (DOMParser): items = element children of the root. `<text*` → text;
`<image` → image; element `<g` → group; a group OR image whose bounding box ≥ 85% of
viewBox → kind `bg` (pinned hidden-by-default checkbox "move background"). Rasterization
per item: rebuild an isolated SVG doc = same root attrs + viewBox, containing ONLY that
item's markup → Blob URL → `Image` → offscreen canvas at 2× display size (data-URI images
inside SVG work; external fonts fall back — acceptable).

Render math (per item, stage px): displayed position =
`pos = anchor + (origCenter − anchor) × spread + manual.xy`, where `anchor` = canvas center
and `spread` is the range's value (0 piles everything onto the anchor, 1 = original).
Then draw with `translate → rotate(manual.rotZ) → skewY(tilt·π/180) +
scaleY(cos(tilt·π/180)) → scale(orig.scale × manual.scale)` and origin at item center.
Hidden items skip. BG item ignores spread by default (checkbox un-pins it).

Snapshot: draw the stage canvas at up to 2048 px max side → `canvas.toDataURL("image/png")`.

Change sheet (exact format, only changed items listed; unchanged items "stay"):
`- item "<name>": pos <cx>%,<cy>% -> <cx>%,<cy>% (frame %), rot <d> -> <d>deg, scale <s> ->
  <s>, z <n> -> <n>, hidden <0/1>`
REBUILD prompt template (client-side, exact):
`Rebuild this scene as a self-contained editable layered SVG. Same items, same style.
Apply exactly these proportional changes; everything else stays identical. Re-render
shadows and lighting to match the new placement. Separate the image into an inpainted
background layer, movable foreground object layers (up to 16), and live editable text.
Changes (frame % = percent of the picture):` + change sheet.
MAKE prompt (user's text only, sent as-is plus one line):
`Separate the image into an inpainted background layer, movable foreground object layers
(up to 16), and live editable text.`

Errors: JSON error → red status line with the server's plain message; 503 missing-key →
"no GEMINI_API_KEY in .env — SVG step needs the AI Studio key (OpenRouter quick preview
still works)".

`node --check app.js` must pass. Report facts only: files, checks, any deviation from this
contract (should be none — deviations must be asked back, not decided).

## sample/scene.svg — W2
A 1024×1024 poster: full-size `<rect>`/`<image>` background (kind bg), three `<g>` object
groups (a red circle, a blue rounded square, a yellow triangle — simple flat fills, no
external images needed: plain shapes are fine), and one `<text>` line. Root
`viewBox="0 0 1024 1024"`, distinct `id`s (`bg-plate`, `sun`, `card`, `arrow`, `title`).

## Phase 3c — SPREAD becomes the 3D depth fan (Ariel, 11 Dec; reference nb3-layers-featured.jpg)

Reference spec (measured from nb3-layers-featured.jpg + crops\): 12 transparent glass
sheets, 9 portrait + 3 strips; one fan opening upper-right; per depth step ≈ 64 px right
/ 20 px up at 1200×720 (≈ 5.33% width / 2.78% height); every sheet sheared on X
(top/bottom edges slope ~7° down-right, side edges vertical); deeper sheets marginally
WIDER (360 vs 324 px); outline thin uniform #C8C8CE, rounded corners ~8%; empty glass
stays fully transparent; deeper outlines show through full strength; NO shadows, NO
opacity falloff, NO blur; white background; the MAIN SCENE is one pane, sky is deepest.

Pin for app.js (OpenRouter + SVG mode both):
1. Slider: rename label to `DEPTH (3D fan)`; range unchanged 0–3, default 1. s=0 =
   assembled (no fan offsets, no lean — plain composition). Fan engages from s>0.
2. Depth rank k per item: cutouts/text above the background rank from the front
   (k=0 = nearest), composite/background gets the largest k (deepest). Re-rank on
   item add/hide so ranks stay dense.
3. Fan offset per item: `(+5.33% × k × s × frameW, −2.78% × k × s × frameH)` added to
   the displayed position on top of existing manual/orig math. Manual edits compose.
4. Sheet lean: `skewY(7° × min(1, s))` around each sheet's center (constant 7° at s≥1).
5. Pane shape: every item's raster drawn on a rounded pane = bbox + 4% frame padding,
   corner radius 7% of pane height, outline #C8C8CE 1.8 px; the composite pane spans the
   full frame. Cutout glass stays transparent elsewhere.
6. Deeper-sheet width: scale pane width `× (1 + 0.015 × k)`, height unchanged, centered.
7. Draw deepest → nearest; no shadows/blur/opacity falloff; stage canvas bg #FFFFFF.
8. REBUILD / SNAP: REBUILD first sets the slider to 0 (assembled), snapshots, sends
   (status shows "fan collapsed to 0 for rebuild"); SNAP keeps the current fan view.
9. The change sheet continues to use assembled+manual positions (post-collapse), so NB3
   receives true frame %.

## Phase 3d — full 3D turn + moving through space (Ariel, 11 Dec)

"Up to the point the image items are 90 deg to my eyes" + drag to move anywhere. Pin:

1. **Drag = free move** (already): x/y anywhere in the frame, while the fan is engaged,
   on panes (hit-test = pane bbox incl. the fan offset). No change in behaviour — just
   make sure no gesture blocks it.
2. **alt+drag = 3D turn** (upgrades tilt-only): horizontal mouse = `manual.rotY`
   (degrees), vertical mouse = `manual.rotX`; both 0.5°/px, clamped to ±89.9 (never a
   true zero-width line — floor scaleX/scaleY at 0.03 so the pane stays grabbable).
3. **3D rendering (canvas 2D, zero libs)** per item, applied after the existing
   fan/lean stack:
   - rotY: `scaleX = max(0.03, cos(rotY))` + shear along Y `= 0.25 × sin(rotY)`
     (the near edge slides — keeps the card-from-angle feel);
   - rotX: `scaleY = max(0.03, cos(rotX))` + the existing skewY behaviour now driven by
     rotX (replaces the separate tilt field; migrate `manual.tilt` → `manual.rotX` =
     same degrees, keep the field name `rotX`, one-line status text);
   - rotZ stays wheel-spin, unbounded, applied last (flat spin on top of the turn).
4. **shift+wheel = depth nudge**: `manual.depth` (float, step 0.25/notch, clamp ±3,
   default 0) added to the item's fan rank: `k_eff = rank + manual.depth`; the pane then
   uses k_eff for offsets AND the width growth — the item visibly slides along the fan
   and changes size with depth. Status: `Moving "sax" into depth 1.25 — …`.
5. **Orbit the whole fan**: drag on empty stage (no item grabbed) = `orbit` (degrees,
   0.5°/px, clamp ±45, default 0): each pane gets extra horizontal shear
   `= 0.35 × orbit × (1 − k_eff/(maxK+1))` — deeper panes move less, the deck turns
   toward the eye. Double-click empty stage resets orbit to 0. Status shows
   `Orbiting 12deg — release to set`.
6. **Change sheet**: after `rot` (Z), add `turn Y <rotY>deg X <rotX>deg` on the emitted
   line only when (> 2° total) — NB3 may use it; positions stay assembled frame %.
7. **REBUILD** auto-collapse: fan slider AND orbit → 0; per-item 3D turns stay (they are
   part of the picture: the snapshot shows them squashed, as rendered).
8. Panel help line (one row): `drag = move · alt+drag = turn 3D (↔ = Y, ↕ = X) ·
   wheel = spin · shift+wheel = depth · ctrl+wheel = scale · right/empty-drag = orbit`.
9. Everything else unchanged. All constants stay named (TURN_DEG_PER_PX, SHEAR_FACTOR,
   DEPTH_STEP, ORBIT_MAX…) for later tuning.

## Report format (both workers)
Write `nb3-studio/build/reports/Wn.md` AND return in your reply: files created, commands
run + results (node --check, HTTP codes), deviations (none hopefully), anything blocked.
Facts, no opinions.

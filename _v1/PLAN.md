# NB3 Studio — plan

Ariel's ask: a browser studio for Nano Banana 3. It returns an SVG with layers; the studio
lets him stretch the items apart, move and turn each one, then send the changed layout back
to NB3 to rebuild. New folder made: `nb3-studio/`.

## Facts from web research (11 Dec 2026)

- NB3 = `google/gemini-nano-banana-3`, released 8 Dec 2026. On OpenRouter for raster images:
  `/api/v1/images`, params `resolution` 1K/2K/4K, `aspect_ratio`, `background`,
  `input_references` up to 14, `n` fixed 1. Its provider records list **no passthrough
  params** — so the layer feature cannot be reached through OpenRouter.
- **Layered SVG = Gemini API only** (`imageConfig.task: "SVG_LAYERING"`). Confirmed by two
  independent reviews (10 Dec): via OpenRouter you only get a JPEG/PNG back. Via the Gemini
  API the response is parts in strict order `[image/svg+xml, image/png]`: a self-contained
  layered SVG (named `<g>` layers, live `<text>`, embedded base64 raster images) + a
  flattened PNG preview.
- Layer count is prompt-driven; no 16 cap in the docs. We ask for up to 16 and parse whatever
  comes back. Raster layer decomposition (separate feature, 3–6 layers) is also not on
  OpenRouter.
- Prices (same both routes): raster ≈ $0.034/1K image + thinking ≈ $0.04–0.08 per image;
  one layered-SVG call bills its embedded raster layers — expect ≈ $0.10–0.30 at 2K. SVG
  text tokens bill as text. Failed generations are not billed (OpenRouter); the PNG preview
  itself is free.
- SVG layering is single-turn, takes **several minutes** (build with 300 s+ timeouts),
  default 2K, embedded rasters cap at 2K, PNG/JPEG/WebP inputs only, all outputs carry
  SynthID watermarks.

## The one decision

**The layered SVG needs a Gemini (AI Studio) API key.** OpenRouter does everything raster
with Ariel's existing key. Default (already decided unless Ariel says otherwise): server
supports both routes — OpenRouter for raster gen/edits, Gemini API for the SVG layering
step. Ariel makes one key at aistudio.google.com (free to create, paid per image like
OpenRouter); server reads `GEMINI_API_KEY` from the same root `.env` it reads
`OPENROUTER_API_KEY` from. Until the key is added the studio runs but the SVG step shows a
clear error. OpenRouter-only mode (no key) = raster rounds only, no layers — kept as a
visible fallback.

## What we build

Folder `nb3-studio/`, plain JS, no build step, no npm installs. Run: `node server.js` →
http://localhost:4577

### server.js (tiny Node proxy, zero deps)
- Serves `index.html / app.js / style.css` + JSON routes:
  - `POST /api/svg-make` — `{prompt, size, image?}` → Gemini API `SVG_LAYERING` (text-to-SVG,
    or image-to-SVG when a start image is sent). Returns `{svg, previewPng}`. 420 s timeout.
  - `POST /api/rebuild` — `{snapshotPng, prompt}` → exactly the documented input: ONE raster
    image (the local snapshot) as an input object `{"type":"image","mime_type":"image/png",
    "data":BASE64}` **before** the text part, plus the prompt text carrying the proportional
    change sheet. Returns the new layered SVG.
  - `POST /api/quick` — `{prompt, image?}` → OpenRouter `/api/v1/images` (fast raster
    preview without layers, 13–20 s).
- Keys read from path: root `.env` (`OPENROUTER_API_KEY` now, `GEMINI_API_KEY` when added).
  Keys never reach the browser.

### The studio page (one screen)
- **Make:** prompt box (optional start image) → layered SVG comes back → the page splits it
  into items: each named `<g>` layer, each `<text>`, and the background. Background stays
  pinned by default (unpin checkbox).
- **Item list (left):** every item with show/hide, reset, and its numbers.
- **Stage (center):** each item is a live piece you can
  - drag = move (x/y),
  - wheel or shift-drag = spin flat (rotate Z any direction),
  - alt-drag = tilt (rotate X fake — vertical squash like a card leaning),
  - corners = scale.
- **The range input (top):** `SPREAD` 0–3. Each item's distance from the stage's anchor
  point is multiplied live, so items stretch apart from each other — slider back to 1
  restores the original layout. (0 = pile together, 1 = original, 3 = far apart.)
- **Two services (Ariel, 11 Dec):**
  - **Service 1 — LOCAL, free:** the old SVG's layers stay live and editable on the stage.
    "SNAP PNG" rasterizes the stage locally — a free export/preview, zero API calls (plus a
    local baked-SVG download).
  - **Service 2 — REBUILD (NB3, paid), exactly per the docs:** the API's documented input
    for the SVG task is **ONE raster image** (PNG/JPEG/WebP) placed before the text part
    (image-to-SVG, I2SVG). Nothing else is documented to go in — not a second image, not the
    previous SVG, and multi-turn is explicitly NOT supported for svg_layering. So: the
    local snapshot (the old SVG + your changes, flattened the way you placed it) goes in
    that one image slot, and the old scene's data + your changes ride in the prompt text as
    a proportional change sheet (each item: original position, new position as % of frame,
    rotation delta, scale factor, z-order, hidden): "Rebuild this scene as a layered SVG.
    Same items, same style. Apply exactly these proportional changes; everything else stays
    identical. Re-render shadows and lighting to match the new placement." New SVG comes
    back → loaded as the next round. Loop until Ariel likes it.
- **History strip (bottom):** every round with its cost; download any round as SVG or PNG.

## Phase 3 (Ariel, 11 Dec): OpenRouter mode is the default

Ariel: "I said to use openrouter." — so the studio runs on OpenRouter FIRST, no second key:

- **MAKE** = OpenRouter `/api/quick` (text → NB3 raster). Server unchanged — same route.
- **SPLIT** (new) = per item, one OpenRouter *edit* call with the composite as
  `input_references`: "Isolate exactly this element, everything else plain #FF00FF
  magenta, nothing else changes." The client chroma-keys the magenta locally (tolerance +
  basic despill, key color configurable), turning each answer into a transparent cutout
  with a real bbox — the same Item state as SVG mode, so drag/spread/spin/tilt/scale all
  work unchanged. The composite becomes the pinned background.
- **REBUILD** (OpenRouter mode) = OpenRouter edit: local snapshot + the same proportional
  change sheet → clean composite raster back. His edited layers stay live; SNAP/SAVE stay
  free; SVG download only in SVG mode.
- Mode toggle in the UI, default **OpenRouter**. SVG mode stays for when/if the
  `GEMINI_API_KEY` lands (true NB3 layered SVGs, exact documented shapes). No server
  change — every OpenRouter call already logs tokens + cost to `calls.jsonl`.
- Cost per round, shown live from the log: make ≈ $0.045; split ≈ $0.05 per item;
  rebuild ≈ $0.05.

## Documented call shapes (AI Studio key route — build strictly to these)

As the docs show them (interactions endpoint, Gemini API):

- Endpoint: `POST https://generativelanguage.googleapis.com/v1beta/interactions`
- Headers: `x-goog-api-key: $GEMINI_API_KEY`, `Content-Type: application/json`,
  `Api-Revision: 2026-05-20`. Client timeout ≥ 300 s (docs use 300 s).
- Make (T2SVG) body:
  `{"model":"gemini-nano-banana-3",`
   `"input":[{"type":"text","text":"…"}],`
   `"response_modalities":["text","image"],`
   `"generation_config":{"image_config":{"task":"svg_layering"},"thinking_level":"medium"},`
   `"response_format":{"type":"image","aspect_ratio":"3:4","image_size":"2K"}}`
  — no mime_type in response_format; the SVG is told apart by the returned `mime_type`.
- Rebuild (I2SVG): the `input` array starts with exactly ONE image object
  `{"type":"image","mime_type":"image/png","data":"BASE64…"}` BEFORE the text part
  (the documented editing-input shape); everything else as above.
- Response: `steps[]` → items with `type == "model_output"` → `content[]` items
  `{"type":"image","mime_type":…,"data":BASE64}`; the item whose mime_type contains "svg"
  = the layered SVG, the other `image/png` = flattened preview (free). If the SVG part
  fails to materialize, only the preview comes back — handle it.
- Doc rules (quoted): "Multi-turn chaining (`previous_interaction_id`) is not supported"
  for svg_layering; "Tools (such as Google Search, Image Search, and code execution) are
  not supported during SVG layering"; "Configure a client timeout of 300 seconds or
  higher"; "Layered SVG outputs share the standard text and image output token rates".

### Known risks / notes
- Google-Font `<text>` inside the SVG rasterizes with a fallback font in the browser
  (SVG-as-image blocks external fonts). NB3 re-renders text on each rebuild, so fidelity is
  restored next round; we try inlining a Heebo data-URL if it looks bad.
- Layer count is prompt-driven (no 16 cap documented) — the template asks for up to 16
  separated items and the parser accepts whatever comes back.

## Build order (after Ariel says go)

Per the standing rule — plan here, Haiku workers execute:
1. **W1 (Haiku):** `server.js` + root `.env` wiring check + README.
2. **W2 (Haiku):** `index.html / style.css / app.js` — the studio per this plan.
3. **W3 (Haiku):** checks — server starts, page loads, sliders/moves work on a sample SVG.
4. **W4 (Sonnet):** the smoke test that spends money — first real SVG_LAYERING call
   (~$0.10–0.30), first rebuild round (I2SVG: one image + change-sheet text), measured costs
   and timings reported back.
5. I read the reports and contact sheets, then deliver.

## Phase 2 (Ariel, 11 Dec): every call fully documented

Ariel wants the studio to log tokens and price counting from day one:
- The server passes the full upstream `usage` (prompt/completion/total tokens, cost)
  through in EVERY response, not only its cost.
- The server appends one JSONL line per upstream call to `nb3-studio/build/logs/calls.jsonl`:
  ts, route, provider, model, http status, wall ms, usage, cost, and the FULL request and
  response JSON — with key values removed and base64 blobs replaced by `<base64, N chars>`.
- The studio's History panel shows tokens + cost per round; the raw JSONL is the doc
  source. This starts now (same v1 server, small amendment), not after phase 2, so W4's
  tests already document with it.

# SAMPLES report (Sonnet builder)
D2R gate: n/a (Linux). Lock taken for runs and released. Static server started by me (pid 1889 died on its own, restarted, then killed by pid); no leftovers of mine.

## 1. Files
- app/js/io/samples.js: SAMPLES (6 entries, demo first, thumbs set), fetchSample unchanged in shape.
- app/js/ui/dialog-samples.js: createSamples({ctx}) -> {open, close}; grid of card buttons (thumb, name, note), 3/2/1 columns (1 under 520 px), keyboard reachable (native buttons, first card focused, :focus-visible ring), free-line under the grid. It injects its own `<style id="samples-css">` until KEY-UI pastes the block.
- app/samples/: night-city.svg, under-the-sea.svg, desert-caravan.svg, lighthouse-layers.nb3.json, lighthouse-flat.jpg, thumbs/*.webp (6, 320 px wide).
- build/tools/make-samples.mjs (draws the 3 SVGs, builds the project file; python3 -I + PIL), build/checks/SA-samples.mjs, build/reports/SAMPLES-css.txt.
- Pictures: build/checks/SA-<id>-flat.png (3 scenes flat), SA-<id>-fan.png and SA-<id>-flat3d.png (6 samples), SA-dialog-wide.png / SA-dialog-narrow.png.

## 2. Samples (id, file, bytes, layers)
- paper-theatre, ../demo/paper-theatre.svg, 56463, 13 (existing)
- lighthouse-layers, lighthouse-layers.nb3.json, 1193119, 4 (Background locked, Clouds, Lighthouse, Sailboat; cut-outs cropped to alpha>=8 box +1 px, box = offset in the 1152x864 frame)
- lighthouse-flat, lighthouse-flat.jpg, 600074 (byte copy of 01-generate.jpg), 1
- night-city, night-city.svg, 35478, 11 (Sky, Stars, Moon, Clouds, Far city, Blimp, Mid city, Near city, Street, Lamps, Bats)
- under-the-sea, under-the-sea.svg, 30684, 11 (Water, Light rays, Far reef, Whale, Fish, Coral, Seaweed, Jellyfish, Sand, Foreground rocks, Bubbles)
- desert-caravan, desert-caravan.svg, 14999, 11 (Sky, Sun, Clouds, Pyramids, Far dunes, Mid dunes, Caravan, Near dune, Cacti, Birds, Rocks)
app/samples total 1921158 bytes (limit 4 MB).

## 3. Checks
- syntax-check: failures: 0 (54 files) - MATCH.
- SA-samples: RESULT: 37 passed, 0 failed (new check, no baseline).
- P1-import: 13 passed, 0 failed - MATCH (importer untouched).
- Placement of the real split (opened by docFromFiles, flattened in the page, vs 01-generate.jpg): mean abs diff per channel 4.28/255 whole frame; 3.16/255 outside the three cut-out boxes (+2 px margin; 73% of the frame). Target under 12: met.
- No figure of an existing check was changed.

## 4. What I saw (each sample, fan -14/-38/0 at 60%, and 100% stretch)
- paper-theatre: not redrawn; opens as 13 sheets (dialog and studio open it).
- lighthouse-layers: the sailboat, lighthouse and clouds sit on their own sheets in front of the repainted plate; the boat, tower and sun/cloud line up with the flat original.
- lighthouse-flat: one sheet, as the picture.
- night-city: at fan, skylines read as three separate rows, blimp, lamps, bats and street each stand alone; stars are dim alone on white (outlined to carry).
- under-the-sea: whale, fish school, coral mounds, seaweed, jellyfish each read as objects; light rays and bubbles are faint alone on white by nature (tinted to stay visible).
- desert-caravan: pyramids, two dune bands, the five-camel caravan and cacti separate cleanly; clouds are pale blue so they show on white.
Fixed after looking: whale fin that floated off the body, a stray blob on the rocks, grey lamp halos, a sky gap behind the far dunes at the right, cream/white parts (stars, moon, sun, clouds, rays, bubbles) that vanished on the white stage.

## 5. Rulings
- Ruling: the real split ships as a .nb3.json project (not an SVG with embedded images) - the importer places each layer by box exactly, bytes are smaller than base64 SVG - if wrong: none, proven by the placement figure.
- Ruling: lighthouse-layers and lighthouse-flat share one thumbnail (the flat picture) - both look the same flat - a different badge on the split card would need CSS.
- Ruling: SA-samples ignores the console 404 for /api/status (the static server has no API) and favicon; every other console error fails it.
- Ruling: dialog injects its own CSS (id samples-css) because app.css is not mine - when the block is pasted into app/css/app.css, delete SAMPLES_CSS and ensureCss() in dialog-samples.js.
- Ruling: SA-samples boots index.html (needs KEY-UI's main.js wiring: window.__nb3.actions.openSample, showSamples, store.setView) for the fan shots; it passed with their current main.js.

## 6. Needs from the owner of ...
- app/css/app.css (KEY-UI): paste build/reports/SAMPLES-css.txt (classes samples__card, samples__thumb, samples__name, samples__note, samples__free, .samples). Optional; the dialog works without.
- Nothing else. Not run / failed: nothing.

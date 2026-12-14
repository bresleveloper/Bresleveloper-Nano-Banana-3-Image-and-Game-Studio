# SMOKE: the one real, paid smoke test of NB3 Studio v2 (14 Dec 2026)

Picture report with every figure embedded: `nb3-studio/build/checks/SMOKE-report.html` (6.9 MB, one self-contained page).
No product file was changed (`app/`, `server.js`, `docs/` untouched; `exports/` never used by my runner).

## 1. Money (exact)

**Spent: $0.4182928 over 10 paid calls.** Hard stop was $1.00, plan ceiling $0.50, expected about $0.36.
Ledger = `logs/calls.jsonl` lines 5 to 14 (lines 1 to 4 are older v1 calls of 11 Dec, $0.1695435, not mine; file total $0.5878363, which the studio's call log shows as "All time $0.59").

| # | What | How | Answer | HTTP | Cost | Time |
|---|---|---|---|---|---|---|
| 1 | Generate, Landscape 1K | Generate dialog | jpeg 1152x864 | 200 | $0.040881 | 10.1 s |
| 2 | Find the parts | Split dialog | JSON, 6 parts | 200 | $0.0009208 | 2.1 s |
| 3 | Probe: transparent cut-out "red sailboat" | in the page, exactly splitPicture's alpha call | png RGBA 1152x864 | 200 | $0.045762 | 23.2 s |
| 4 | Split: background plate | Split dialog | jpeg 1152x864 | 200 | $0.0410535 | 12.1 s |
| 5 | Split: cut-out red sailboat | Split dialog, Automatic | png RGBA | 200 | $0.0687195 | 43.2 s |
| 6 | Split: cut-out white lighthouse | Split dialog | png RGBA | 200 | $0.0432945 | 14.6 s |
| 7 | Split: cut-out white clouds | Split dialog | png RGBA | 200 | $0.04293 | 13.1 s |
| 8 | Compare: magenta-key cut-out "red sailboat" | in the page, splitPicture key mode, then keyOut | jpeg 1152x864 | 200 | $0.0439365 | 13.7 s |
| 9 | Rebuild | Rebuild dialog | jpeg 1152x864 | 200 | $0.0457545 | 14.0 s |
| 10 | Extra: green-key cut-out "red sailboat" | in the page, same as 8 | jpeg 1152x864 | 200 | $0.0450405 | 14.1 s |

Rows 4 to 7 (the four Split calls) left together and ran in parallel; the ledger file lists them in the order they finished (plate, clouds, lighthouse, boat). Calls 3 to 8 and 10 were sent the identical picture (same hash, 2048 x 1536 RGBA PNG, 4,651,233 bytes). Tokens (prompt / completion / reasoning): an edit call is about 1,210 to 1,243 / 1,870 to 2,500 / 750 to 1,380; the boat cut-out in call 5 had 5,560 / 3,676 reasoning, which is why it took 43 s and cost $0.0687 (reasoning is billed as output). The studio's own meter ended at $0.28 (it counts only dialog actions: 0.0409 + 0.0009 + 0.1960 + 0.0458 = $0.2836); the probe, compare and extra ($0.1347) are in the ledger only, by design.

## 2. Probe outcome: REAL TRANSPARENCY

Call 3 (`background: "transparent"`, `alphaPrompt`, `prepareForModel`): HTTP 200, `image/png`, 1152 x 864, PNG colour type 6 (RGBA) with a `caBX` content-credentials chunk (dropped by the studio's canvas re-encode). The server did not refuse (no 422) and did not ignore the setting.
Numbers `hasRealAlpha` and `usableAlpha` work from: alpha = 0 on 97.81% of pixels, alpha < 128 on 98.01%, alpha = 255 on 1.85%, partial alpha on 0.34%; the 256-px sample grid has 98.12% of samples under alpha 250 (limit 1%) so hasRealAlpha = true; clear share 98.0% (limit 5%), solid share 1.89% (limit 0.02%) so usableAlpha = true. Box (alpha >= 16): x 170, y 482, 190 x 245.
Following Split with Automatic: 3 of 3 cut-outs also came back as real RGBA PNG, no fallback to key mode, no retry. Alpha success: 4 of 4.

## 3. What the studio did, step by step (all through the real dialogs unless marked)

1. **Generate** (Landscape 4:3, 1K): dialog price line "One Nano Banana 3 call, about $0.05."; picture 1152 x 864 exactly (frame = answer, no margins, no resize); doc name "A flat paper-cut illustration: a"; toast "Picture ready · $0.04 [Bring back the last picture]"; meter $0.04.
2. **Find the parts**: "Looking for the parts..."; six parts, nearest first: red sailboat, white lighthouse, green hills, blue waves, yellow sun, white clouds (each with an accurate description); backdrop "plain light blue paper backdrop"; button "Split into 7 layers", "7 calls, about $0.32.". I removed rows 3 to 5 (price lines "6 calls, about $0.27.", "5 calls, about $0.23.", "4 calls, about $0.18.") and kept sailboat, lighthouse, clouds.
3. **Probe** (page): above.
4. **Split, Automatic**: chip "Cutting out... 0 of 4" to "3 of 4", rows "Cutting out..." to "Done", Stop button; wall 43.6 s (the boat call); toast "Split into 4 layers · $0.20" (real $0.1960); meter $0.24. Layers: Background 1152 x 864 (locked), clouds 745 x 248 at (111, 119), lighthouse 86 x 233 at (881, 245), boat 190 x 265 at (170, 482).
5. **Compare** (page): pickKey chose magenta; screen painted at (255, 2, 253); keyOut 45 ms.
6. **Rearrange and Rebuild**: 17 x Shift+Right on "red sailboat" = 170 px = 14.8% of the width; eye on "white lighthouse". Rebuild dialog sheet: "The picture shows the new layout. Changes made by hand: - white lighthouse: hidden (remove it and fill in what was behind). - red sailboat: moved 15% of the picture width to the right. Unchanged parts stay exactly as they are."; price line "1 call, about $0.05. The result opens as a new picture."; result dialog "Rebuilt" with Before | After and buttons Close / Save PNG / Open the result. "Open the result" opened "A flat paper-cut illustration: a rebuilt" with toast button "Bring back the last picture"; the button restored the 4-layer doc (boat still +170, lighthouse still hidden), toast "Brought back A flat paper-cut illustration: a"; the deck opens fanned (60%, -14 and -38 deg) by design.

## 4. Measurements (all free, offline, on the saved pictures)

**Formats.** Every image answer is 1152 x 864 (asked 1K, 4:3). Opaque answers are JPEG (247 KB to 600 KB); transparent answers are PNG RGBA (1.11 MB to 1.58 MB). The studio sends a 2048 x 1536 PNG each time (the 1152 x 864 frame upscaled 1.78x, 6.2 MB as a data URL); prompt cost does not change. Frame = answer size, so every layer maps 1:1; the aspect-margin path was not exercised.

**Registration** (best shift and scale that match the cut-out's solid interior to the original; error = mean abs colour difference, 0 to 255, capped at 60; 1 px = 0.087% of the width):

| Cut-out | Box (alpha >= 128) x, y, w x h | Shift (px) | % of width | Scale | Error |
|---|---|---|---|---|---|
| boat, probe (alpha) | 170, 483, 189 x 244 | 0, 0 | 0.00 | 1.005 | 2.3 |
| boat, Split (alpha), sails, mast, flag | 170, 483, 189 x 264 | 0, 0 | 0.00 | 1.000 | 3.0 (whole boat 11.6: invented hull) |
| lighthouse (alpha) | 882, 246, 85 x 232 | 0, 0 | 0.00 | 1.000 | 2.6 |
| cloud right (alpha) | 630, 120, 226 x 122 | -0.5, -0.5 | 0.04 | 1.000 | 2.6 |
| cloud left (alpha) | 112, 220, 263 x 147 | -0.5, +0.5 | 0.04 | 1.000 | 2.4 |
| boat, magenta key, sails, mast, flag | 171, 484, 187 x 245 | 0, 0 | 0.00 | 1.000 | 2.6 |

Drawn on the original, every outline follows the object to the pixel. The key boat's box is 2 px narrower than the alpha boat (keyOut's pull-in).

**Hidden parts are invented, and differently each time.** The hull is partly hidden by a wave in the original. Same input and wording: probe = hull cut by the wave (faithful); Split = round bowl (20 px lower); magenta call = flat keel; green call = bowl-like. In the deck the bowl lies in front of the wave.

**Recomposition** (studio `captureFlat` of the untouched 4 layers, 1152 x 864, against the original): mean abs difference 4.27 of 255; 2.00% of pixels differ by more than 24; 1.30% by more than 48; PSNR 27.0 dB. By window (mean, pixels over 24): boat 13.8 (10,624), lighthouse 10.4 (4,250), left cloud 7.2 (3,765), right cloud 4.7 (1,257), sun area 4.0 (857), everything else 2.95 (29 of 764,203). Causes: the soft drop shadows are gone (cut-outs and plate carry none), the invented hull, and the plate's re-render. My offline alpha composite equals the studio capture within 0.25 mean (the stage adds no colour change); with the faithful probe boat the recomposition improves to 3.87 / 1.68% / 29.1 dB; with the magenta boat 4.06 / 1.91% / 28.1 dB. Same picture to the eye at a glance, flatter on a second look.

**Edges.** Alpha cut-outs: no halo, no fringe on white, dark or checkerboard; soft width about 1.2 to 1.5 px; thin parts kept (lantern-room windows and balcony openings are see-through holes; boom, mast, flag intact; cloud edges crisp with paper grain). Faint alpha dust: 1,115 to 7,430 px per answer with alpha 1 to 15 (max 15, invisible, just under the studio's alphaBox threshold 16). Key-colour cut-out at the studio default is visibly worse:

| Cut-out | Edge colour deviation | Edge luma shift | Magenta cast | Solid px |
|---|---|---|---|---|
| alpha (4 parts) | 16.0 to 29.9 | +2.2 to +8.9 | -0.7 to +1.0 | |
| magenta, pull 0.6 | 68.6 | -33.4 | +14.2 | 20,365 |
| magenta, pull 0.5 | 66.8 | -32.3 | +13.9 | 20,253 |
| **magenta, pull 0.35 (default)** | **62.6** | **-30.0** | **+13.3** | 20,072 |
| magenta, pull 0.2 | 56.1 | -26.4 | +12.3 | 19,879 |
| magenta, pull 0.1 | 48.4 | -22.1 | +11.1 | 19,724 |
| magenta, pull 0 | 22.5 | -6.6 | +5.4 | 19,519 |
| magenta, ramp 45 to 110, pull 0.35 / 0.2 / 0.1 | 39.2 / 35.2 / 30.0 | -16.5 / -14.2 / -11.2 | +8.6 / +7.9 / +7.1 | 19,291 / 19,050 / 18,827 |
| green, pull 0.35 (default) | 103.7 | -21.8 | n/a (despilled) | 21,768 |
| green, pull 0 | 52.5 | -2.0 | n/a | 21,339 |
| green, ramp 45 to 110, pull 0.1 | 63.9 | -4.9 | n/a | 20,942 |

(Edge colour deviation = RGB distance of the outer band to the nearest interior colour; luma shift negative = dark outline.) Visible result: magenta default = lilac/dark line along the white sail edges; green = olive outline on the red hull, flag and mast and a grey-green line on the white sails (worse); alpha = clean. Pull is a 4-neighbour minimum plus the pull level: at 0 an edge moves in about 1 px and a line under about 3 px would vanish (not tested on hairlines; this boat's thinnest part is about 6 px).

**Background plate** (call 4): boat, lighthouse and clouds gone, no ghost or smear; 0 red pixels left (7,344 before), 0 white pixels in the lighthouse window (7,209 before); sun restored to a full disc (30,844 to 34,305 yellow px); waves and hill continued with their own contours. Outside the removed parts (dilated 14 px): mean difference 3.0, 0.12% of pixels over 24, 0.008% over 48; signed mean shift R -1.8, G +0.7, B +1.1; paper grain a bit smoother (1.44 against 1.81). The plate is a re-render, not the original with holes.

**Rebuild** (call 9): the Before had the boat at +170 px; the answer has it at **+271 px: 101 px (8.8% of the width) further right and 3 px up** (template match of sails, mast and flag; error 1.5 in the Before, 3.7 in the answer). Lighthouse stays gone (0 near-white px in its window). The rest is kept: mean difference 3.02 and 1.19% of pixels over 24 outside the boat and lighthouse windows (the plate's own noise level). One clean picture: the boat is re-seated in the water (the front wave covers the lower hull again, no pasted bowl, edges blend). Only the placement is wrong.

## 5. Recommendations for the studio defaults (with evidence)

1. **KEEP: Automatic tries real transparency first** (`AUTO_TRIES_ALPHA = true`). 4 of 4 real and usable (98% clear, 1.9% solid), registered to 0 px, clean edges, same price and time as a key call. The key route is the worse one (fringe, 1 px shrink, one more step).
2. **KEEP `pickKey` for the fallback; do not switch to green.** It picked magenta (the picture's least-used colour), the model painted a clean (255, 2, 253) screen, and magenta beat green at every setting (deviation 62.6 against 103.7 at the default). Evidence is thin: one part, one run per colour; blue not tried.
3. **CHANGE: lower key-mode `pull`.** Default 0.35 gives deviation 62.6, luma -30.0, cast +13.3; pull 0 gives 22.5, -6.6, +5.4 (alpha is 16 to 30, +2 to +9, about 0); ramp 45 to 110 with pull 0.1 gives 30.0, -11.2, +7.1. Raising pull (0.5, 0.6) only worsens it. Trade-off: shape 2.8% smaller at pull 0 (6.2% with the wide ramp), thin lines lost; test hairlines before changing the default. Candidate default: `{ low: 45, high: 110, pull: 0.1 }`, or `pull: 0`.
4. **DECIDE: the alpha prompt sentence "paint in any piece of it that other things were hiding"** gave a different hull bottom in each of 3 runs, and the invented bottom changes the flat picture. The rest of the prompt worked as written. If a faithful flat recomposition matters more than a ready-made hidden part, soften it ("keep a part cut off exactly as shown unless a missing piece is needed to complete its shape"); if the 3D deck matters more, keep it. One call per wording cannot rank them.
5. **CHANGE and retest: the Rebuild sheet wording.** The model moved a placed part by 101 px. Hypothesis (not tested: extras were limited to cut-out calls and a succeeded step is never repeated): "Changes made by hand:" plus "moved 15% ... to the right" reads as a to-do list, so the move was applied again partly. Try "Already done in the picture, do not repeat or undo: ..." One more Rebuild (about $0.046) would show whether the drift repeats and whether the wording cures it.
6. **Budget:** an edit call is $0.041 to $0.046 normally and up to $0.069 when the model thinks long (reasoning is billed as output); the price lines use about $0.045 per call, so a Split of N parts is about 0.045 x (N + 1) and ran 8% over here. Generate $0.041, Find the parts $0.0009.

## 6. Hypothesis written before the extra call, and its result

**H1:** a pure green screen leaves a smaller fringe than magenta on this part (green cast under 7 and luma above -15 at the defaults, because green's despill clamp is exact and spares the red hull). **Rejected:** green default deviation 103.7 against magenta 62.6; luma -21.8 against -30.0 (smaller luma loss, much bigger colour deviation: olive outline on the red, grey-green on the white); green stayed worse at every pull and ramp tried. One extra spent (call 10, $0.0450405); blue not tried.

## 7. Studio defects and observations (exact steps)

No crash, no console error (0 errors and 0 warnings logged), no failed call, no wrong price, no stuck busy chip. What I saw:

1. **Rebuild does not keep a placed part where it is** (model plus studio prompt). Steps: Generate with the prompt "A flat paper-cut illustration: a small white lighthouse on a green hill at the right, a red sailboat on the sea at the left, a big yellow sun in the sky, two white clouds. Simple shapes with clear gaps between them, soft blue sky." (Landscape, 1K); Split into layers, Find the parts for me, keep red sailboat + white lighthouse + white clouds, Automatic, Split; flat view; select "red sailboat" in Layers; Shift+Right 17 times; hide "white lighthouse"; Rebuild (1K, no extra wish). The boat in the answer is 101 px right of the Before picture.
2. **The only way back after a replacing action is a 4-second toast.** "Bring back the last picture" is offered only as the toast button after an action that replaces a document worth keeping (2 or more layers, or a moved or hidden layer): Generate over the 13-layer demo the studio starts with, Open a file or the demo, Open the result, Bring back. In the code `bringBack` is referenced only as that toast action and `loadSession('previous')` is called only from it. After the toast ends (4 s; errors 8 s; paused while hovered) the 4-layer arrangement is still stored but nothing in the UI reaches it. Steps: Split, move the boat, Rebuild, "Open the result", wait 5 s without hovering.
3. **By design but worth knowing:** while a Generate or Rebuild call runs, the dialog cannot be closed (`canClose` false: Esc, x, backdrop do nothing; footer "Cancel (off) | Rebuild (off)"), so a slow call (43 s seen on a Split cut-out, 23 s on the probe) locks the user in; only Split has Stop.
4. **Cosmetic:** the picture name is the first five words of the prompt and ends mid-phrase: "A flat paper-cut illustration: a" (and "... a rebuilt").
5. Note, not a defect: "Bring back" opens the deck fanned (60%, -14 and -38 deg) instead of the view it was left in (`showDocument` plays the open animation).
6. Note: Split's price line ran 8% under the bill because of one slow call ($0.18 shown, $0.196 billed); every other price line, toast and the meter matched the ledger.

## 8. Not done or not covered

- The 422 fallback (server refuses `background`) and the unusable-alpha fallback were not exercised (never refused, every alpha answer usable); the automatic second try per part never triggered.
- Only one style (paper-cut), 4:3, 1K; no margins path, no 2K/4K, no Wide/Tall; Rebuild's "Anything else?" not used; Export not part of this run.
- One sample per variant: run-to-run variance is visible (the hidden hull bottom came out wave-cut, round bowl, flat keel and bowl-like in four runs) but not measured. Blue key, hairline parts and a second Rebuild were not tried.

## 9. Files

`nb3-studio/build/checks/SMOKE-report.html` (the report), `SMOKE-run.mjs` / `SMOKE-lib.mjs` / `SMOKE-cmd.mjs` / `SMOKE-hook.js` (runner), `SMOKE-analyze*.py`, `SMOKE-sheet.py`, `SMOKE-view.py`, `SMOKE-build-report.py` (offline analysis and report builder, run with `python -I`), `SMOKE-pics/` (every model answer and derived cut-out), `SMOKE-shots/` (screenshots), `SMOKE-work/` (working images and `analysis-*.json`), `SMOKE-calls.json`, `SMOKE-ui-log.json`, `SMOKE-console-errors.json`, `SMOKE-state.json`.

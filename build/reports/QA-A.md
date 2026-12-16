# QA-A: robustness pass (PLAN §5)

Run on 2026-12-14, after the full regression finished (`REGRESSION_DONE` was present). Machine: a Linux container with 4 cores, not the owner's Windows PC.

- **Browser:** headless Chrome for Testing 159, driven through `build/tools/cdp.mjs` with `NB3_BROWSER=/home/claude/tools/chrome-wrap.sh`. Software rendering (SwiftShader) at device scale 1.
- **Server:** the studio's own `server.js` on port 4586, started and stopped by `QA-A-lib` (`ensureServer` / `stopIfStarted`). No QA-A server or Chrome process was left running.
- **Paid calls:** none. There is no OpenRouter key here (`/api/status`: `openrouter:false`). The in-page guard stayed on in every browser run. The guard tally was 0 in every run: seen, sentinel, paused by CDP, paid requests on the network, let through.
- **Call log:** `logs/calls.jsonl` had 14 lines before and 14 after. I only counted it.

Results per area (one counted test per row in the tables below):

| Area | Pass | Fail | Not run |
|---|---|---|---|
| 1. Every part seen whole | 2 (400 of 400 states) | 0 | 1 |
| 2. Full rotation | 13 | 2 | 1 |
| 3. Layer edits and undo | 28 | 2 | 0 |
| 4. Files in and out | 25 | 1 | 2 |
| 5. Staying alive | 7 | 1 (taste) | 2 |
| 6. The server | 10 | 1 | 2 |

No blockers were found. Five findings are rated should fix (F1 to F4 and F9). The rest are taste.

---

## 1. Every part is seen whole: `QA-A-geom3.mjs`

**The matrix is exactly PLAN's:**
- layer counts 1, 2, 3, 5, 8, 13, 20, 40;
- frames 1:1, 16:9, 9:16, 21:9, 1:4;
- windows 1920×1080, 1536×730, 1440×900, 1280×720, 1024×700.

That makes 200 states per case.

**Deviation from PLAN:** PLAN names `app/dev/stage-test.html?layers=N`, but that page only builds up to 13 layers. So the main app was used, with built documents of N layers, at `/?fresh=1&zoom=1`.

**What each state checks:**
- every visible sheet is drawn;
- all four corners are inside the canvas (a corner more than 0.5 px outside fails);
- no corner and no part of a sheet's area is under the tool rail or the dock (the panel is outside the canvas box at every window size);
- the element 1 px inside each corner is the canvas or the name-tag layer;
- in the front case, no two sheets overlap by more than 1 px².

| Test | Result | Numbers |
|---|---|---|
| 100% (stretch 1) from the front: corners inside, nothing under the dock or rail, no overlap | PASS | 200 of 200 states. 0 corners out, 0 under a float, 0 covered, 0 overlapping pairs. Smallest corner-to-edge gap 31.1 px. |
| 60% in the three-quarter view (−14, −38, 0): corners inside | PASS | 200 of 200 states. 0 corners out, 0 under a float, 0 covered. Smallest gap 31.1 px. |
| The same at screen scaling 125% / 150% on a real display | NOT RUN | Headless, device scale 1 only. Screen scaling needs the owner's Windows PC. |

## 2. Full rotation: `QA-A-rot3.mjs`, plus part F of `QA-A-rot.mjs`

| Test | Result | Numbers |
|---|---|---|
| a. A 3000 px horizontal drag passes ±180° and goes on | PASS | Turned 945.4° of the expected 945.4°. The readout crossed ±180 three times. Fields vs drawing at most 0.05°. 0 NaN. (67 of 121 pointer moves were outside the window; Chrome delivered them.) |
| b. A vertical drag passes the poles | PASS | 548.3° in one 1740 px drag. Largest step 6.3° per frame. |
| b2. Two vertical strokes inside the window pass both poles | PASS | 409.7°. Largest step 4.1°. |
| c. Shift+drag rolls through 360° | PASS | Rolled 360.0° in total. End vs start 0°. |
| d. Typing X 270, Y −450, Z 1080 is accepted and the view matches | PASS | 0° between the drawing and the typed orientation. The fields show the equivalent −90, −90, 0. |
| e. Keys 1–5 land exactly on their presets (store, fields, drawing) | PASS | 5 of 5 exact, starting from (33, −71, 120). |
| f. Ten random drags, then reset with the Straight on button → exactly 0, 0, 0 | PASS | Store 0/0/0, fields "0", drawing 0.00e+0° from identity. |
| f. Ten random drags, then reset with key 1 → exactly 0, 0, 0 | PASS | Same. |
| g. Turntable, 37 s from (−14, −38, 0): two full turns, no jump | PASS | 740.3°. Steps per frame max 0.67° vs median 0.33° (limit 1.49). Frames median 16.7 ms. The deck stayed inside the canvas. |
| g. Turntable, 37 s from (−30, 20, 40) | PASS | 739.9°. Max step 0.67° vs median 0.33°. |
| h. X ← 400 nines: the field and the store stay numbers | **FAIL** | Store `rot.x = null` (NaN), field shows "NaN". See F1. |
| h. X ← "1" followed by 309 zeros | **FAIL** | Same as the row above. |
| h. X ← "1e9" | PASS | Read as 1 (the exponent is ignored, see F12). |
| h. Reload after a NaN view: the session comes back with numbers | PASS | Fields 0, 0, 0. The other two axes (20, 30) were dropped too (F1). |
| Orientation cube: each axis end lands on its view with exact numbers (`QA-A-rot` F, re-run) | PASS | 29 of 29. One end was skipped because a nearer end hid it. |
| Real-GPU frame pacing of the turntable | NOT RUN | Software rendering only. |

## 3. Layer edits and undo: `QA-A-edit.mjs`

Every edit in part 1 is done through the interface. Each is checked twice:
- the document changed as asked;
- exactly one undo step was added: undo gives the state before, redo the state after.

| Test | Result | Numbers |
|---|---|---|
| Gizmo move (X arrow) / gizmo rotate (a ring) / gizmo scale (a handle) | PASS ×3 | One undo step each. |
| Move by dragging the layer itself (Move tool) | PASS | |
| Inspector Position X = 123 / Rotation Z = 45 / Scale W = 150 (linked) / Depth = −40 | PASS ×4 | sx = sy = 1.5. |
| Reorder with `]`, with `[`, and by dragging a row two places in the list | PASS ×3 | |
| Hide and show with the eye button; lock and unlock with the lock button | PASS ×4 | |
| Rename by double-click (Latin); rename with F2 (Hebrew "שמיים כחולים 2") | PASS ×2 | |
| The Hebrew name shows in the row (dir rtl), the inspector and the name tag | PASS | |
| Duplicate with Ctrl+D and from the row menu; delete with the Delete key and from the row menu | PASS ×4 | |
| Thirty random edits each changed the document | PASS | 30 of 30, mixing interface and store operations (gizmo, inspector, keys, list buttons, rename, delete, duplicate, reorder). |
| Thirty undos walk back to the first document exactly | PASS | 30 of 30 steps matched the recorded trail. First document exact. |
| Thirty redos give the last document exactly | PASS | 30 of 30. Last document exact. |
| The list on screen and the stage sheets match the store after the redos | PASS ×2 | |
| Inspector Position X ← 400 nines keeps a finite number | **FAIL** | `t.x = Infinity` (null in JSON), field shows "Infinity". See F2. |
| Inspector Rotation Z ← 400 nines | **FAIL** | `t.rz = NaN`, field shows "NaN". |
| Inspector Scale W ← 400 nines | PASS | Clamped to 10 (1000%). |

## 4. Files in and out: `QA-A-files.mjs`

The test files are in `build/checks/QA-A-assets/files/`. The exports from the round trip are in `files/out/`.

| Test | Result | Numbers |
|---|---|---|
| Open PNG (photo 640×400; cutout with alpha) | PASS ×2 | |
| Open JPG and WebP (made by the browser's own encoder) | PASS ×2 | 720×480. |
| Open a flat SVG | PASS | 800×500. It opens as 3 layers (each top-level shape becomes a layer, F13). |
| Open a layered SVG (groups Sky, Sun, בית, Tree) | PASS | 4 named layers, Hebrew included. |
| The project file (`.nb3.json`) opens again with every layer exactly as saved (id, name, visible, locked, kind, t, box, picture digest) | PASS | Flat picture vs the reference: max pixel difference 0. |
| The layered SVG export opens again: frame, count, names (Hebrew), hidden layer | PASS ×3 | |
| The layered SVG export draws the same picture | PASS | Mean difference 0.09, max 12, 0% of pixels over the limit. |
| The flat PNG export opens again with the same pixels | PASS | Max difference 0. |
| The view PNG (×2) opens again at its saved size | PASS | 2232×1664. |
| The layer PNG opens again as one layer | PASS | |
| Bad: 0 bytes named `.png` | PASS | "This picture could not be read." Picture kept, no uncaught error. |
| Bad: text named `.png` | PASS | Same sentence. |
| Bad: project file cut short | PASS | "This project file could not be read." |
| Bad: JSON from another app | PASS | "This is not an NB3 Studio project." |
| Bad: project with a broken layer picture | PASS | "This project file is damaged: a layer picture cannot be read." |
| Bad: project from a newer version | PASS | "This project was saved by a newer NB3 Studio. Update the studio to open it." |
| A large picture, 8000×6000 | PASS | Opens reduced to 4096×3072 in 1.0 s. JS heap 5 MB. |
| A very large picture, 20000×20000 | PASS | Opens reduced to 4096×4096 in 3.2 s. |
| An SVG with a script: opens or gives a sentence, and nothing in it runs | PASS | Refused: "This SVG could not be drawn." None of the six planted hooks ran (script, onload, onmouseover, circle onload, javascript: link, foreignObject iframe). |
| The SVG with a script fetches nothing from outside | PASS | 0 requests to example.invalid. |
| The SVG exported from that picture carries no script | NOT RUN | That SVG was refused, so there was nothing of it to export. |
| A project whose layer transform holds `null` and `"abc"` opens with numbers or gives a sentence | **FAIL** | It opens with `t.x = null`, `rz = "abc"`, `sx = null` kept in the document. See F3. |
| The MP4 export opens again | NOT RUN | The studio does not open videos. |

## 5. Staying alive: `QA-A-alive.mjs`

| Test | Result | Numbers |
|---|---|---|
| 200 slider sweeps + 200 view changes: heap after forced collection under 1.5× the start | PASS | 4.75 MB → 5.32 MB → 5.45 MB (×1.147). |
| three.js geometries and textures do not pile up | PASS | Geometries 14→14, textures 13→13, DOM nodes 670→670, listeners 253→253. |
| Ten pictures opened in a row | PASS | Heap 4.75 → 5.67 MB. Textures back to 13. |
| A lost WebGL context comes back and draws the same picture | PASS | Mean pixel difference 0 (contrast sd 72 before and after). |
| After the restore, a drag still turns and redraws the deck | PASS | Mean change 57.6. |
| While the context is lost, the studio tells the user something | FAIL (taste) | No toast. The stage is simply blank until the restore (F10). |
| A reload restores the document (name, frame, layers, order, transforms, Hebrew name) | PASS | Identical. |
| A reload restores the view (stretch, turn, zoom, lens, theme, labels) | PASS | Identical. |
| Memory on a real GPU driver; context loss caused by a real driver reset | NOT RUN ×2 | Software rendering. The loss was made with `WEBGL_lose_context`. |

## 6. The server: `QA-A-server.mjs` (raw `node:http`)

Every POST sent to a paid route was one the server refuses before it reads the keys or calls upstream:
- a foreign Host or Origin;
- a wrong method;
- an oversize body;
- broken JSON or a wrong body type;
- `{}`, which is refused for a missing prompt or picture.

| Test | Result | Numbers |
|---|---|---|
| Path tricks refused, nothing from outside `app/` shown | PASS | 28 of 28 → 404, for example `/..%2f.env`, `/%2e%2e/`, `/%2e%2e%2f%2e%2e%2f.env`, `/..%5c.env`, `/%252e%252e/server.js`, `/%00`, `/index.html%00.png`, `/exports/..%2f.env`, `/%c0%ae%c0%ae/server.js`, `/vendor/../../logs/calls.jsonl`. |
| Control: `/index.html` served | PASS | 200. |
| `/api/status` with other Hosts and Origins | PASS | 12 of 12. A foreign Host, the Host without its port, another port, `Origin: null`, `localhost:4586.evil.example`, https, and another port all get 403. A missing Host gets 400 from Node itself. `localhost` and `127.0.0.1` get 200. |
| Paid and video routes refuse a foreign Host or Origin | PASS | 10 of 10 → 403. |
| Static files and `/exports/` refuse a foreign Host | **FAIL** | `/index.html` with `Host: evil.example:4586` → 200. `/exports/<name>` → 404 (not 403), so the guard never ran. See F4. |
| JSON bodies over 64 MiB → 413 with a sentence | PASS | 3 of 3 (image, detect, svg-layers), each in about 80 ms. "That is too large to send. Try a smaller picture." |
| A 49 MiB video frame for an unknown job is refused at once | PASS | 400 "Unknown video job." |
| Wrong methods | PASS | 13 of 13. PUT, DELETE, PATCH, OPTIONS, TRACE, GET on a POST route, POST on a GET route, and POST/PUT/DELETE on static files all get 405. HEAD /api/status gets 200. An unknown /api route gets 404. |
| Broken JSON, not an object, wrong content type, `{}` | PASS | 14 of 14, each with a sentence. Broken JSON gets 400; `[]`, `"text"` and `null` get 400 "must be a JSON object"; text/plain and xml get 415; `{}` gets 400 "Write a prompt first." / "Send a picture first."; a leading BOM gets 400. |
| A body cut off half-way, then 50 requests at once | PASS | 50 of 50 got 200. The server stayed up. |
| No answer, no server output and no call-log line holds a key; refusals wrote no call-log line | PASS | 136 answers, 0 key-like strings. Stdout and stderr 0. Call log 14 → 14 lines, 0 key-like. `/api/status` gives booleans only. |
| With a real key present: an upstream answer that echoes the key is scrubbed | NOT RUN | No key on this machine, and paid calls are forbidden. |
| Windows-only items (stop-all.ps1, tasklist, the D2R process check) | NOT RUN | Linux container. |

## Extra re-checks

| Test | Result | Numbers |
|---|---|---|
| `QA-A-keys` (after its fixes): shortcuts on a Hebrew keyboard layout | PASS | 20 of 20. K1–K4 found no stray changes while typing, with a dialog open, or with a menu open. |
| `QA-A-dialogwheel` (new): the wheel over the stage behind the Generate dialog, opened by its button or by `actions.showGenerate` | PASS ×2 | 0 of 15 points zoomed the stage. The backdrop covers everything. The zoom seen in the earlier keys2 K9 was a script artifact: its drag started on the backdrop, which closed the dialog, so the wheel then reached the bare canvas. |

---

## Findings

Severity: **blocker** = data loss or a crash in normal use; **should fix** = wrong result a user can reach; **taste** = works, but could be nicer.

### F1. A typed number that overflows turns the view field into "NaN" (should fix)
- **File:** `app/js/ui/scrub.js`. `parse()` returns `Infinity` for a long digit string. `norm()` then turns it into `NaN` on wrapping fields (`Infinity % span`).
- **Repeat:**
  1. Open the View panel.
  2. Click the X field and paste 400 nines, then press Enter.
- **Result:**
  - The field shows "NaN" and the store holds `rot.x = NaN` (null in JSON).
  - The NaN stays while you type into Y and Z (seen in `QA-A-rot` E).
  - The drawing treats it as 0.
  - After a reload, `cleanView` drops the whole turn, so Y and Z are lost as well.
- **Same with:** "1" followed by 309 zeros.
- **Suggested fix:** in `parse`, return null when the number is not finite.
- **Check:** `QA-A-rot3` h. Screenshot: `shots/QA-A-rot3-after-nan-reload.png`.

### F2. The same overflow in the inspector stores Infinity or NaN in the layer (should fix)
- **File:** `app/js/ui/scrub.js`, through `app/js/ui/inspector.js`.
- **Repeat:** select a layer, then paste 400 nines into Position X, or into Rotation Z.
- **Result:**
  - Position X: `t.x = Infinity` and the field reads "Infinity".
  - Rotation Z: `t.rz = NaN` and the field reads "NaN".
  - A project saved now writes `null` for these, and the importer takes that back unchecked (F3).
- **Scale** is clamped to 10 and is fine.
- **Check:** `QA-A-edit` part 3. Screenshot: `shots/QA-A-edit-after-overflow.png`.

### F3. The project importer does not validate layer transform values (should fix)
- **File:** `app/js/io/import.js` (project reading).
- **Repeat:** open `build/checks/QA-A-assets/files/nan-t.nb3.json`. Its first layer has `t.x: null, t.rz: "abc", t.sx: null`.
- **Result:**
  - The project opens, with those values kept in the document. The sheet is still drawn because the stage falls back to defaults.
  - The inspector and any later export carry the bad values on.
- **Expected:** replace them with defaults, or refuse the file with a sentence, as is already done for a broken layer picture.
- **Check:** `QA-A-files` b.

### F4. Static files and `/exports/` skip the Host/Origin guard (should fix)
- **File:** `server.js`, `handle()`. `checkGuard(req)` runs only inside `if (rawPath.startsWith('/api/'))`.
- **Repeat:** with the server running, send `GET /index.html` and `GET /exports/<an existing file>` with the header `Host: evil.example:4586`.
- **Result:**
  - `/index.html` → 200.
  - `/exports/…` → served, or 404 for a missing name, never 403.
- **Risk:** a page on another site that uses DNS rebinding can read the user's exported videos and pictures from `exports/`. The paid API stays protected.
- **Suggested fix:** run the Host check (Origin is optional) for every request.
- **Check:** `QA-A-server` b.

### F5. Dragging on a locked sheet moves the layer under it (taste)
- **Repeat:** use the Move tool at stretch 1, lock the selected layer, then drag on the middle of its sheet.
- **Result:** the locked layer stays put. The press passes through: the background layer gets selected and moved.
- This matches the "locked = click-through" habit of design tools, but it can surprise. The earlier keys3 saw that with the Orbit-like fallback, the deck orbits instead.
- **Check:** `QA-A-keys2` K7.

### F6. Ctrl+Z pressed in the middle of a drag is undone by the drag (taste)
- **Repeat:** start a gizmo drag; halfway, press Ctrl+Z; then release.
- **Result:**
  - The layer snaps back to the start, then the drag carries on and ends where it would have ended anyway (0 → 120 → 0 → 240).
  - One more Ctrl+Z then gives the start.
  - In the earlier keys3 run, Ctrl+Y mid-drag made two undo entries.
- **Check:** `QA-A-keys2` K11, `QA-A-keys3`.

### F7. Name tags overlap at fanned views (taste)
- From the earlier `QA-A-shots1` run (Windows; not re-run here): 61 of 135 states had overlapping name tags.
- No tag was outside the stage or under a float.

### F8. A preset pressed while the turntable spins does not land exactly (taste)
- From the earlier `QA-A-rot2` run (not re-run here).
- The spin keeps going after the preset's glide, so the numbers are not the preset's.

### F9. A reload after a NaN turn drops the whole turn (should fix, part of F1)
- **File:** `app/js/main.js`, `cleanView`.
- The NaN axis makes the whole `rot` get discarded, so the good axes are lost too.
- This disappears once F1 is fixed.

### F10. No word to the user while the WebGL context is lost (taste)
- **Files:** there are no `webglcontextlost` / `webglcontextrestored` handlers in `app/js`.
- **What happens:** three.js restores the context by itself, and the picture comes back identical.
- **Suggestion:** a short sentence while the stage is blank would help on a real driver reset, which can take seconds.
- **Check:** `QA-A-alive` b.

### F11. An SVG that contains a script is refused whole (taste)
- **Result:** "This SVG could not be drawn." Safe, and nothing ran.
- **Downside:** the user gets nothing of the picture.
- I did not isolate which part of `script.svg` made the image decoder refuse it: the script, the foreignObject or the external href.
- **Check:** `QA-A-files` b.

### F12. A typed number with an exponent is cut at the "e" (taste)
- **File:** `app/js/ui/scrub.js` `parse`. "1e9" → 1 and "1e3" → 1.
- Arabic-Indic and full-width digits are ignored, so the field keeps its old value. "12abc" → 12.

### F13. A flat SVG opens as several layers (taste)
- `flat.svg` (three shapes, no groups) opened as "Layer 1–3".
- That may be intended.

---

## Review of the earlier QA-A scripts

These scripts came from an earlier run on Windows. For each one: does it test what its name claims, and is any check weak, wrong or vacuous?

**`QA-A-lib.mjs`**
- **Weak:** the guard tally's `letThrough` was the constant 0, so it could never report a leak.
  - Fixed: it now counts paid-path requests seen on the network minus those paused by the CDP backstop.
- **Wrong:**
  - The server was never stopped by any script.
  - A stale `server.pid` (19816, from Windows) was trusted.
  - Fixed:
    - `ensureServer` removes a stale pid file and can send the server's output to a log file.
    - `stopServer` kills only a pid that this run started, or one whose `/proc` command line is `server.js`.
    - The new `stopIfStarted()` is called at the end of the scripts I touched.

**`QA-A-geom.mjs`** (013 and 2 runs, 11 200 states)
- Measures well: 0 corners behind or NaN, outside, under the rail or dock, or lagging.
- **Weak:**
  - It prints numbers but no pass/fail verdict.
  - Its matrix misses PLAN's 40 layers (it stops at 30), the 1:4 frame (it has 3:2 instead), and the 1536×730 and 1024×700 windows (it has 1040×700).
- **Superseded** by `QA-A-geom3`, which uses PLAN's exact matrix and gives verdicts.

**`QA-A-geom2.mjs`** (exploration)
- No verdicts.
- Its `visiblePct` is meaningless once corners go behind the camera (z = 1e6 reports 100% with area 0).
- Useful only as notes.

**`QA-A-rot.mjs`**
- A/B/C (10 turns each way back to identity) and E (typed values) are sound. E found F1.
- **Wrong:**
  - The "jumps" metric samples on pointermove while the quaternion moves per frame, so it is unreliable: 79 jumps in one run, 0 for the same seed in rot-D.
  - Replaced in `QA-A-rot3` by a per-frame rAF recorder.
- **Wrong:**
  - Part F (cube) counted a miss on an axis end that was hidden under a nearer end.
  - Fixed: such ends are skipped and counted. The re-run gives 29 of 29.

**`QA-A-rot2.mjs`**
- Poles and resize are fine.
- **Weak:** the turntable ran 12 s, less than PLAN's two full turns.
  - `QA-A-rot3` g runs 37 s (740°) from two starting orientations.

**`QA-A-keys.mjs`**
- **Wrong:** the "H fails" result was state left over from the previous probe (the layer was already hidden or locked).
  - Fixed: `reselect()` now shows and unlocks every layer.
- **Vacuous:**
  - The "kaf → frame" probe passed on "no error".
    - Fixed: it now sets zoom 2.5 and a pan, and expects zoom ≈ 1 after F.
  - The "digits" probe ended in `|| true`.
    - Fixed: it expects (0, −90, 0) within 1° after the glide.
- Re-run: 20 of 20.

**`QA-A-keys2.mjs`**
- **Wrong:** K7 reported "LAYER MOVED" because it compared all layers, not the locked one.
  - Fixed: it lists which layers moved and whether the selection changed.
  - The re-run shows F5. K7's inspector read-out then looks at the newly selected layer, so it says nothing about the locked note; keys3 covers that properly.
- **Vacuous:** K11 pressed on a transparent part of the pane, so it orbited instead of starting a gizmo drag.
  - Fixed: it presses the layer box centre, using keys3's mapping.
- **Weak:**
  - K6's "F (frame): zoom 1 → 1" starts at zoom 1, so it proves nothing.
  - K6's "3 (Right view)" is read mid-glide (−89.4).
  - Left as they are: both are descriptive lines, not checks.
- **Wrong:** K9's wheel "zooms behind the dialog" was an artifact (see `QA-A-dialogwheel`): its drag on the backdrop closed the dialog first.
- **Weak:** the script prints observations without pass/fail verdicts.

**`QA-A-keys3.mjs`**
- Sound: K7b (locked layer per tool), K9b (wheel behind the dialog via its button), and focus restored to the opener.
- **Weak:** it prints observations, not verdicts. Not re-run.

**`QA-A-dbg1.mjs`**
- A debug dump with no assertions. It tests nothing by itself.

**`QA-A-shots1.mjs`**
- Checks name tags against the stage edges and floats (0 failures).
- Counts tag overlaps (61 of 135) but does not judge them (F7).

**`QA-A-smoke.mjs`**
- A harness check only.
- Its saved output shows `openrouter:true`, so a real key existed on the PC where it ran.
- No later script there stopped the server.

**`guard-tally.jsonl`**
- The earlier lines all read 0, but with `letThrough` hard-coded (see `QA-A-lib` above).
- The lines from this run come from the real count.

**Checks I wrote and then corrected while running (no check was loosened or deleted):**
- **`QA-A-server`:** "no Host header" expected 403, but Node's parser answers 400 before the studio sees the request. Either refusal now counts.
- **`QA-A-files`:**
  - The toast recorder re-logged toasts still on screen from the previous file, so sentences were credited to the wrong file. It now logs each toast element once and uses the newest sentence.
  - The script-SVG check first required the file to open. PLAN §5.4 lists "an SVG with a script" among the bad files that "give a sentence and no crash", so a refusal with a sentence now counts too. "Nothing in it runs" is still required either way.
  - The follow-up "export carries no script" is marked not run when there is nothing to export, so it cannot pass vacuously.

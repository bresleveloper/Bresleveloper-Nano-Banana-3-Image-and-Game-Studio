# FIX-D — fixes from QA-B2 and FIX-C §6 (15 Dec 2026, Linux container)
D2R gate: n/a (Linux). Lock FIX-D taken and released. Started: static server pid 12630 (killed); Chrome instances were started and closed by the check scripts; `ps` shows no leftover. No paid call; logs/calls.jsonl 14 lines.

## 1. Files changed (line before -> after)
- app/js/nb3/direct.js:21 (D1): `The browser could not reach OpenRouter. Run the studio with node server.js and open http://localhost:4577.` -> `The browser could not reach openrouter.ai. Check your connection. If it keeps failing, OpenRouter may not accept calls from a web page: run the studio on your computer with node server.js.` Same in docs/KEY.md:67, build/checks/K1-key.mjs:21. S2-strings/K2 did not quote it.
- app/js/ui/topbar.js (D2, D4): no-server video tip `ffmpeg was not found on this PC, so video is off.` -> `Video needs the studio running on your computer (node server.js).` (server mode keeps the old sentence); way-back button tip/aria-label `Bring back the last picture` -> `Bring back "<previous name>"`, set in refresh(). docs/DESIGN.md §5/§8 and docs/MAIN.md updated.
- app/js/ui/dialogs.js:180 (D3): footer `Full records: Nano Banana 3 Studio\logs\calls.jsonl` -> server `Full records: logs/calls.jsonl in the studio folder.`; no-server `Calls made from this page are kept in this browser (the last 200).` Found in direct.js: addLog writes to localStorage `nb3.directLog`, LOG_KEEP = 200, so "until you close it" would be false. DESIGN.md §8 Log line updated.
- app/js/main.js (D4): bringBack toast `Brought back <name>` (action `Bring back the last picture`) -> `Brought back "<name>".` with action `Undo` (replaceDocument got an `actionLabel` option; other toasts keep `Bring back the last picture`).
- app/dev/ui-test.js: harness mock toast made the same.
- app/js/stage/labels.js (D5): tag gets `dir = 'auto'`.
- app/css/app.css (D6): `.toast` max-width min(640px, calc(100vw - 32px)); `.toast__msg { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }`.
- app/js/ui/toolrail.js (D7): Move tip `Move a layer (M)` -> `Move a layer (M). Drag a part or an arrow to move it. Drag empty space to turn the picture.` DESIGN.md §8 tools line the same.
- build/checks: S2-behaviour.mjs (new group O, 10 checks; M6 expected tip changed), K1-key.mjs (D1 sentence), K2-subpath.mjs (+5 checks: D2, D3, D4 x3).

## 2. Checks (proof: before the fix -> after)
- D1 K1 #20: before FAIL (got old sentence), after pass. K1 26/26 (baseline 26) MATCH.
- D2 S2-behaviour O1, O1b (no-server tip, no "this PC"/ffmpeg/path), O2 (server tip unchanged): O1, O1b FAIL before, pass after; O2 pass both. K2 #12 real page: pass.
- D3 O3, O4, O4b: FAIL before (`Nano Banana 3 Studio\logs\calls.jsonl` in both modes), pass after. K2 #13 real page: pass.
- D4 K2 #14, #15, #16 (two samples, press, tip + toast, Undo, first picture back): FAIL before (tip `Bring back the last picture`, Undo missing), pass after (3 runs). S2-behaviour M6 updated.
- D5 O7 (200-char Hebrew, dir="auto", first letter at the tag's right edge by Range measure): FAIL before (dir null, first letter at x 1314 outside the 158-318 tag), pass after.
- D6 O6 (100000 chars): FAIL before (toast 1,206,449 px wide), pass after (<= 640 and <= window).
- D7 O5 tip text: FAIL before, pass after. O8 real drag with Move tool on an opaque pixel moves the layer, rot unchanged: pass (behaviour was already so; kept as a lasting check).
- Final runs after the last edit: syntax-check 54 files, failures 0; S3-run 20/20 (20) MATCH; S2-behaviour 347 passed (337 + 10) MATCH; S2-real 8/8 (8); K1 26/26; K2 19/19 (14 + 5); SA-samples 37/37; S6-app FAILURES 0; S2-classes missing none; S2-contrast exit 0; S2-strings NOT FOUND 13 (baseline 14, better: the Full records line is now matched; the rest are the old unmatched items); S5-run 376 passed, 0 failed (376) MATCH. S6-run not run (as told).

## 3. Figures updated
S2-behaviour 337 -> 347; K2 14 -> 19; S2-strings NOT FOUND 14 -> 13. Expected sentences changed to the decided ones: K1 #20 (D1 sentence); S2-behaviour M6 tip -> `Bring back "Paper theatre before"`.

## 4. Rulings
- D7: DESIGN.md says nothing on dragging with the Move tool (line 185 only lists the tools). ENGINE.md §9 (law for details) says: tool move + pick is a layer -> in-plane drag. Real drag test O8 confirms the body moves the part; QA-B2's turn happened when the drag started on a transparent pixel (click-through). So neither of the two cases in the job; no behaviour change, and the orchestrator's sentence ("Drag an arrow to move the part. Drag anywhere else to turn the picture.") would be false, so the tip says what happens: part or arrow moves, empty space turns. Costs if wrong: reword the tip in toolrail.js (O5 expected string). No status/hint line changes: inspector HINTS ("Drag: turn the deck") is static and untouched.
- D2: only the video tip shows in no-server mode. Other B2-18 sentences are server mode only: `The studio server is not answering. Start it with start-studio.bat.` (api.js, video.js; thrown only after server mode answered) and `Video recording is not installed yet.` (main.js; only if the video module fails to load, item is disabled in no-server mode) — unchanged, server-mode wording stays. `Layered SVG straight from Google needs the studio server.` is not reachable from the UI; unchanged.
- D6: also in the real page the existing `#toasts` max-width was not enough (the flex child grew); fixed in `.toast`/`.toast__msg` as told.

## 5. Needs from owners
None.

## 6. Failed / not done
Nothing failed in the final runs. A first K2 run of the new Undo check failed from a fixed sleep (900 ms); the check now waits for the picture name, 3 of 3 runs then pass.

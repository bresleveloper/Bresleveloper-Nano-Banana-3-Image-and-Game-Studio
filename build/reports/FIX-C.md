# FIX-C report (Sonnet, 15 Dec 2026): fixes C1-C5 from QA-A
D2R gate: n/a (Linux). Lock taken and released. No git, no .env, no paid call; logs/calls.jsonl = 14 lines before and after.
Stopped by pid: static.mjs 3170; QA-lib servers 5031 and 5743 (started by QA-A-keys2 / my probe); my headless Chromium windows were closed by each script. `ps` shows no server.js / static.mjs / chrome left.

## 1. Files changed
- app/js/ui/scrub.js: `parse()` returns null when the number is not finite (C1).
- app/js/io/import.js: `cleanTransform` (new) used by `docFromProjectObject`; imports T0 (C2).
- app/js/stage/labels.js: the tag gets `title` = full name (C3). app/css/app.css: NOT changed (see Rulings).
- app/dev/io-test.js: new test 20. build/checks/S2-behaviour.mjs: new group N (N1x, N1y, N1z, N1p, N3, N3b, N4).
- docs/DESIGN.md: scrub field refuses non-finite typed numbers; sheet tag has a title. stage.js, S3-run.mjs, MAIN.md: unchanged.

## 2. Proofs (before = same check on the unfixed code)
- C1 S2 N1x/N1y/N1z: before FAIL `field -10 -> NaN`, `28 -> NaN`, `0 -> NaN` (store null); after PASS `-10 -> -10`, `28 -> 28`, `0 -> 0`.
  N1p (Inspector Position X): before FAIL `field 36 -> Infinity, canUndo false -> true`; after PASS `36 -> 36, canUndo false -> false`.
- C2 S3 test 20 (6 checks): before FAIL 3 of 6 (hostile `t`, finite check, clamp check); after 20 of 20 pass. Expected object in the test:
  `{x:0, y:0, z:1e300, rx:0, ry:0, rz:0, sx:0.01, sy:0.01, opacity:1}` (1e999 -> Infinity -> 0; "abc", "9" (a string) -> T0; junk dropped; 0 and -1 -> 0.01; 5 -> 1).
  Ranges used: scale 0.01..10, because the inspector's Scale fields are 1..1000 % (`scaleDef` in inspector.js; `scalePatch` also clamps the linked axis to 0.01..10); opacity 0..1 (inspector 0..100 %). x, y, z, rx, ry, rz: no range in the store (grep of store.js: none) and none in the inspector (rotation only wraps for display), so kept when finite.
  Same function serves the saved session: persist.js line 76 calls `docFromProjectObject(rec.doc, { keepMeta: true })`, so a hostile session is cleaned too (by reading).
- C3 S2 N3: before FAIL `w 160, h 22 (one-word 22), title length 0`; after PASS `title length 100000`, w 160, h 22. N3b the stored name stays 100000 chars: PASS.
- C4 S2 N4: PASS before and after (no code change, see Rulings).
- C5: by reading only, see Rulings.

## 3. Checks run (baseline = FIX-B.md / task)
- syntax-check: 54 files, 0 failures. MATCH
- S3-run: 20 of 20 (19 + new test 20). MATCH
- S2-behaviour: all 337 passed (330 + 7 new). MATCH
- S2-real 8 of 8 (8) MATCH; K1-key 26 passed, 0 failed (26) MATCH; SA-samples 37 passed, 0 failed MATCH; S6-app FAILURES: 0 MATCH
- S2-strings: exit 0, NOT FOUND (14) (14) MATCH. S2-classes: clean, required files missing none. S2-contrast: exit 0.
- S5-run (last, after the final code change): 376 passed, 0 failed (376). MATCH. S6-run: not run (as told).

## 4. Figures updated
S3 test count 19 -> 20; S2-behaviour 330 -> 337. No other figure changed.

## 5. Rulings
- Ruling: C3 CSS untouched — `.sheet-tag` already has `max-width: 160px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap` (160 is under 240; changing it would widen the design) — if wrong, raise max-width to 240 in app.css line 266.
- Ruling: QA-A 4's picture is NOT a name tag. In the real app, opening a project whose name is 100000 chars gives a toast "Opened xxxx..." 673505 px wide (`.toast`, `.toast__msg`, measured on the real index page); the tag is 160 px. That is the fault QA-A saw.
- Ruling: C4 no guard added. K9 "reproduces" its number (zoom 1 -> 2.4596, 3 of 3 runs) but its cause is the test itself: K9 drags on the stage first, a press and release on the dimmed backdrop closes the dialog (by design), so the wheel arrives with has-modal false (probe: after the drag `has-modal false`, element under the pointer CANVAS). With the dialog open, a wheel in the same frame and 50 ms later leaves zoom at 1 (N4; QA-A-keys3 K9b too). N4 kept as a lasting check.
- Ruling: C5 K5 yod FAIL: not a product fault. K2 (earlier in the same script) presses H on layer 2 and `reselect()` does not unhide it, so at K5 layer 2 was already hidden; H toggles, so it became visible and the probe expected hidden. Same key on a fresh document works (keys2 K10).

## 6. Needs from the owner of ...
- app/js/ui/toast.js / app/css/app.css (`.toast__msg`, not in my list): the toast must not grow with its text: `.toast__msg { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }` (the `.toast` flex row also needs `max-width: 100%`), or cut the message in main.js where it builds `'Opened ' + doc.name` (lines 337, 349, 411) and `'Brought back ' + previous.doc.name` (214). Check: toast width <= 640 for a 100000-char name.

## 7. Failed / not done
Nothing failed in the final runs. Not touched: QA-A 5-10 (orchestrator's ruling).

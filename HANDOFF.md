# NB3 Studio v2 — where the build stands (14 Dec 2026, late evening, after the cloud run)

## 0. Latest: steps 1, 2, 3, 4, 6 and most of 8 are done (cloud run, 14 Dec, evening)

Ariel asked to finish the job from this handoff. The work ran in a Linux cloud machine (Chrome for Testing 159, headless,
software rendering), on a git branch, not on his PC. Nothing paid was called: there is no key there, and
`logs/calls.jsonl` is unchanged at 14 lines.

- **Step 1, baseline:** 18 of 18 rows green on the untouched code (same counts as PLAN step 1).
- **Step 2, every amendment is built** except J (key colours, left out by default, as PLAN says): A lens 16°, B inspector
  (Position X/Y, own Depth row, stacked below 1040 px, whole pixels), C Rebuild words and read-only "What changed" list,
  D prices (1K $0.05, 2K $0.07, 4K $0.135), E names, F Stop in Generate and Rebuild, G the way-back button, H a split keeps
  paid work, I "Try the failed parts again", K "added" layers.
- **Step 3, regression:** all green; the new checks are `S2-behaviour` group K, `S5-run` section 17, `S3-run` tests 19 and 20,
  `F0` one test, `H1` three guard checks. Counts are in `build/jobs/LEDGER.md`.
- **Step 4 (QA-A)** and **step 6 (QA-B2):** done, reports in `build/reports/QA-A.md` and `QA-B2.md`. No blockers.
- **Step 8, fixed with a check each:** a typed number too long for a number stored NaN/Infinity (QA-A F1, F2, F9); project
  import kept non-numbers in transforms (F3); pages and `/exports/` skipped the Host check (F4, DNS rebinding); a Stop that
  lands after a paid answer did not count its cost (QA-B2 10); the inspector showed tenths of a pixel (QA-B2 2).
- **Rulings made here** (not confirmed by Ariel): the split toast stays while the dialog is open; "Bring back" always swaps
  the two pictures; the base list for "added" is the union of every split and retry; the retry toast reuses `{n} layers added`
  (`1 layer added` for one); the price line says `1 call` for one; Rotation keeps three fields (they fit).

**Left for Ariel's own machine:**
1. Step 5 (QA-B1): the real graphics card, screen scaling 1–2×, frame times, his default browser. Never run.
2. Step 7: the one paid Rebuild call (about $0.05, two at most). Needs his word.
3. Windows-only checks: `build\tools\stop-all.ps1`, `tasklist` for stray processes, the Windows paths in the video and
   log sentences. Not run here.
4. Should-fix items still open (no code change made): QA-B2 1 (the move gizmo grabs small parts and pushes them in depth),
   3 (a white part is invisible on the light table), 4 (the empty state flashes for 0.7 s before the demo), 5 (Split on a
   layered picture replaces its layers without a warning), 6 (Hebrew names sit far from their thumbnail), 7 (the same part reads
   Stopped, Failed and "1 failed"), 8 (at 1040×700 the selected row hides under the inspector), 9 ("Straight on (1)" vs
   "Front (1)", both as DESIGN says). The rest of both reports is taste.

The sections below are the 16:27 handoff, kept as history. Where they disagree with section 0, section 0 is current.

---


Ariel stopped the planning session on 14 Dec: "done with over fable limit. stop everything
and make handoff where we stand and i will continue with a smaller model … write the entire
plan so small model can implement YOUR plan".

- **This file:** where things stand.
- **`docs/PLAN.md`:** everything that is left, step by step, with code for the hard parts.
- **`docs/*.md`:** the specs the studio was built to. They are the law for details.

**Moved on 14 Dec 2026** (Ariel: "move everything of the studio here C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio").
This folder used to be `Claude Movies\nb3-studio`; every path in this file and in `docs/` is relative to this folder.
- The key file is still `Claude Movies\.env` (shared with other work; nobody opens or copies it). `server.js` uses the first
  `.env` it finds in this folder, one folder up, or in `..\Claude Movies\`; `GET /api/status` says `openrouter` true or false.
- `Claude Movies\CLAUDE.md` no longer applies here, so the rules that came from it are written in `CLAUDE.md` in this folder.
- Six small path edits in five files, made that day, show in every diff against `build/baseline-14dec/` and are not feature
  work: `server.js` (`envFilePath`), `app/dev/ui-test.js`, `build/checks/S4-gen.mjs`, and the two sentences that name the
  folder in `app/js/ui/dialog-video.js` and `dialogs.js`.
- Since this file was written: the baseline was re-run and is green (`build/reports/J00-baseline.md`), and the build was
  paused on Ariel's word ("when j00 reports, pause"). `build/jobs/LEDGER.md` is the current state of the orchestration.

## 1. What Ariel asked for

"find nano banana 3 studio, the other agent did shit job, the image i should be able to
strach all the way so see all parts, then rotate xyz full, make it top level studio, redo
everything" (14 Dec). He has said nothing else about the studio since, and has not seen v2.

How the planner read it (Ariel has not confirmed any of this):
1. Stretch the layered picture apart all the way, so every part is seen whole.
2. Turn it freely around X, Y and Z, with no stops.
3. A professional studio, not a demo page.
4. Start over. The first studio is parked untouched in `_v1\`.

The purpose is unchanged from v1: pull the parts apart, move and turn each one, send the
new layout back to Nano Banana 3 to rebuild the picture.

## 2. What exists and works

Start it: `start-studio.bat`, or `node server.js` → http://localhost:4577.

- A real 3D stage (three.js, vendored; no build step, no npm, nothing from the internet).
- One slider: 0–60% pulls the sheets apart in depth, 60–100% lays every sheet out on a
  wall, each one whole. Free rotation on all three axes: drag, Shift+drag to roll, typed
  angles, an orientation cube, five view presets.
- Layers: select, move, turn, scale, fade, hide, lock, rename, reorder, undo and redo.
- Nano Banana 3 through OpenRouter: Generate, Find the parts, Split into layers, Rebuild.
- Open and save: pictures, layered SVG, project file, PNG of the view, MP4 of a camera move.
- A demo picture with 13 layers that opens on first start.

**Checked:** the last full regression, all green, is the table in `docs/PLAN.md` step 1
(F0 12 · S5-store 2 · H1 101 · S3 18 · S1 three scripts 0 failures · S2-behaviour 217 ·
S2-real 8 · S6 two scripts 0 failures · P1-import 13 · S5-run 308 · S5-sizes 109).
The code has not changed since: `build\reports\STOP-STATE.txt` shows no product file written
after it, and 49 files pass the syntax check.

**The one real test** (`build\reports\SMOKE.md`, pictures in `build\checks\SMOKE-report.html`):
10 paid calls, **$0.4183**. The planner started it on its own call; Ariel had not approved
it. `logs\calls.jsonl` holds 14 lines, $0.5878 in all (4 lines, $0.1695, are from v1).
- Real transparency works through OpenRouter (4 of 4). Cut-outs land at 0 px offset.
- The repainted background is clean.
- **One real fault:** Rebuild pushed a hand-moved part a further 8.8% of the width.
  The fix is designed (`docs/PLAN.md` feature C) and NOT built.

## 3. What the stop interrupted

Three workers were stopped at 16:26. None had written a product file yet (they were still
reading the specs), so nothing is half-built.

| Worker | Was doing | Left behind |
|---|---|---|
| Logic builder | the 14 Dec amendments in `pipeline.js`, `main.js`, `store.js` | nothing |
| Interface builder | the same amendments in the dialogs, top bar, inspector | nothing |
| Robustness tester | its first pass | unreviewed scripts `build\checks\QA-A-*.mjs`, no report |

Two hidden servers they left (ports 4578 and 4586) were stopped. Nothing of the studio is
running. `exports\` is empty.

**The specs are ahead of the code.** These paragraphs are decided and not built:
- `docs/NB3.md` §3.2 items 9–13 (a split keeps paid work, retry of failed parts) and the
  block "Amendment, 14 Dec, after the real test" in §3.3 (Rebuild words, Stop, prices, names).
- `docs/MAIN.md` §2 (the permanent way back) and the rows `generate`, `bringBack`, `split`,
  `splitRetry`, `rebuild` in §3.
- `docs/DESIGN.md` §6 (Split "When something fails", the Rebuild bullet) and the block
  "After the real test (14 Dec amendments)" in §8.
- `docs/CONTRACT.md`: the default lens 16°, and the action lines `generate`, `split`,
  `splitRetry`, `changeSheet`, `bringBack`, `rebuild`.

## 4. What is left (all of it is in `docs/PLAN.md`)

| Step | What | State |
|---|---|---|
| 1 | Confirm the green baseline | not run since the stop |
| 2 | Build the amendments: lens 16°, inspector numbers, Rebuild words and read-only list, prices, names (P1); Stop buttons, permanent way back, split keeps paid work (P2); retry failed parts, key colour, "added" layers (P3) | not started |
| 3 | Full regression | — |
| 4 | Robustness pass | stopped mid-way, no result |
| 5 | The real graphics card, screen scaling, speed, default browser | never done: every check so far ran on software rendering |
| 6 | Fresh-eyes look at the whole studio | never done |
| 7 | One paid Rebuild call to prove the fix, about $0.05 | **needs Ariel's word** |
| 8 | Fix, regress, clean up, deliver | — |

## 5. Calls the planner made for Ariel (none confirmed by him)

1. Real 3D with vendored three.js; the old studio parked in `_v1\`, not deleted.
2. "Stretch all the way" = depth first, then every sheet laid out on a wall.
3. OpenRouter only: there is no `GEMINI_API_KEY`, so no layered SVG straight from Google.
4. The paid test of $0.42 (above).
5. Default call size 1K; English interface, Hebrew allowed in names and prompts.
6. The orientation cube sits in the side panel; nothing floats over the stage except the
   tool rail and the slider dock.
7. Default lens 16° (decided, not built yet).

The same items, as questions with defaults, are in `docs/questions.md`.

## 6. Rules for whoever continues

They are `docs/PLAN.md` section 0. The three that matter most: never read `.env`; no paid
call without Ariel's word; hidden processes only, and stop them afterwards
(`build\tools\stop-all.ps1`).

## 7. Where things are

| Path | What |
|---|---|
| `docs\PLAN.md` | the work that is left |
| `docs\questions.md` | open questions for Ariel, each with a default |
| `build\reports\` | each builder's report, `SMOKE.md`, `STOP-STATE.txt` |
| `build\checks\` | check scripts, screenshots, `SMOKE-report.html`, `Q1-lens-grid.png` |
| `build\tools\stop-all.ps1` | stops every studio server and hidden browser safely |
| `reference\nb3-layers-featured.jpg` | the look Ariel wants |
| `_v1\` | the first studio, untouched |

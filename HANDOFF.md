# NB3 Studio v2 — where the build stands

> **Current state (22 Dec 2026): read `HANDOFF-V0.1.md` first.** This file is the v2 handoff of 14–15 Dec. It is older, and partly out of date.

## 00. Latest: 15 Dec 2026 (Opus orchestrator, Linux container): delivered, waiting for Ariel

- **Everything in `docs/PLAN.md` that can run here is done and green.** Phase A (key in the page, no-server mode, six samples) and
  phase B (features A-I and K; J left as is by ruling R3), the phase B review (`build/reports/B-review.md`) fixed by FIX-B, the
  robustness pass QA-A fixed by FIX-C, the fresh-eyes pass QA-B2 fixed by FIX-D. Final regression `build/reports/REG-B.md`: 21 of 21
  scripts MATCH, 0 failures (F0 15, H1 145, S3 20, S1 x3 0, S2-behaviour 347, S2-real 8, S6-app 0, P1 13, S5-sizes 109, K1 26,
  K2-subpath 19, SA 37, S5-run 376, S6-run 0). `logs/calls.jsonl` 14 lines: **no money spent on 15 Dec**, $0.5878 in all.
- **Rebuild fault (moved part moved again):** fixed in the words (feature C: changed parts named in quotes, no direction, no amount),
  proven against a fake only. The one real check is PLAN step 7 (about $0.05): **waits for Ariel's word** (questions.md 2).
- **GitHub Pages:** branch `gh-pages` = `77d52ac`, published from `bf928e1` by `build/tools/publish-ghpages.sh`. Ariel switches Pages
  on once (Settings → Pages → Deploy from a branch → `gh-pages` / root): https://bresleveloper.github.io/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/
  Whether openrouter.ai answers a web page (CORS) is **not verified** (blocked here; questions.md 9). If not, `node server.js`.
- **Ariel's key is in no file** (R12): the repo and Pages are public; the Key button keeps it in the browser (questions.md 11).
- **Not testable here:** PLAN step 5 / QA-B1 (real graphics card, Windows scaling, default browser).
- **Known, not fixed** (LEDGER R16, questions.md 10): white parts faint on the Light table; layer/part/sheet naming; greyed buttons
  explain only on hover; SVG layers 0.2/255 off after a round trip; an edit < 800 ms before a reload can be lost; a cut PNG opens
  silently; tags overlap at 30 layers. Stop during a split discards finished parts and says so (questions.md 8).
- One PR, `claude/vigilant-babbage-1kkqak` → `main` (Ariel: "Don't do multiple prs, just 1 when u done").


## 0. Earlier: 14 Dec 2026 evening, Linux cloud container (Opus orchestrator). Stopped on Ariel's word: "Stop. Write little handoff and commit"

Ariel asked: "finish the job … serve me the thing, enable me for testing phase in the HTML itself to put the openrouter api key …
when it will work we will do login and everything", then "use sonnet and haiku subagents … u orchestrate", then "Don't do multiple
prs, just 1 when u done". The work runs on branch `claude/vigilant-babbage-1kkqak`. No PR has been opened.

**Done (planning only; no product file changed):**
- `docs/KEY.md`: the contract for the key typed in the page. The page key wins over `.env`. A free `Check the key` uses
  OpenRouter's `GET /api/v1/key`. A no-server mode lets a copy of `app/` on GitHub Pages call openrouter.ai straight from the browser.
- `build/jobs/LINUX.md` replaces the Windows-only rules of COMMON.md for this container. New jobs: `J01-linux-baseline.md`,
  `KEY-S-server-api-direct.md`, `U3-key-dialog.md`, `L4-key-actions.md`. L1 and L2 ownership moved: `api.js` and `H1-check.mjs` go to KEY-S.
- `build/jobs/LEDGER.md`: rulings R7–R11 and the new rows.
- `build/tools/cdp.mjs` and `shot.mjs` now find `/opt/pw-browsers/chromium` and add `--no-sandbox` on Linux (J01 step 1).

**Not done:** J01's baseline was stopped with no result: `build/reports/J01-out/` stayed empty. Likely cause (proved in the code, not
by a run): `build/.checklock/owner.txt` ("REG-MV", left over from the Windows session) is in git. `lock.mjs` (line 79) judges
staleness by the file's mtime, and the clone gave it a fresh mtime, so `take` waits for 45 minutes. **First step next time:**
`node build/tools/lock.mjs status`. If it shows REG-MV, delete `build/.checklock/` (nobody holds it), then run J01 again.
Then follow the ledger: L1 + U1 + KEY-S → L2 + U2 → L3 + U3 → L4 → review, regression, QA → one PR.

**Facts found:**
- The repo is public, and the token has admin rights. But the container's proxy refuses the GitHub Pages API, so Pages must be
  switched on by hand (Settings → Pages). The root `index.html` and `.nojekyll` that it needs are in job KEY-S, which has not run.
- Artifacts cannot host a working studio: their content policy blocks `fetch` to openrouter.ai.
- OpenRouter's CORS for browser calls is NOT verified: openrouter.ai is blocked from this container.
- Step 5 (the real graphics card, Windows screen scaling, Ariel's default browser) cannot run here. Step 7 (a paid call) still needs
  his word.

---

# 14 Dec 2026, 16:27 — the Fable planner's handoff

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

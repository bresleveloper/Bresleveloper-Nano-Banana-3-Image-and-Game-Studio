# NB3 Studio — orchestration ledger (14 Dec 2026, started by the Sonnet session that took over from the Fable planner)

> **Current state (22 Dec 2026):** v0.2 (Game Studio, branch `v0.2-game-studio`) is in the section right below. For V0.1 read
> `HANDOFF-V0.1.md`; its plan is `kavana/REVERSE-MAP-LOG.md`, section 8.12. The older v2 orchestration (14–15 Dec) follows the v0.2 section.

## v0.2 — Game Studio (roadmap phase 2)

The owner asked (voice brief, 22 Dec): turn the studio into a game studio beside the image studio. The entry page offers two
big cubes, Image Studio or Game Studio. The image studio is the V0.1 app, moved as it is. The game studio is client side only:
the user's own OpenRouter key, a chat panel and a preview, projects ("New project" and "Sample 01"); the chat builds nothing
yet. Sample 01 is a path puzzle: a squirrel must reach his nut tree over a 5x3 grid of rotated path tiles painted by Nano
Banana 3; each level is harder; it must be fun. Checks first, then a careful plan, then builders; a checker says VALID or
INVALID. Research is kept in `Research/`. Version stays 0.2 until the game studio is finished. No women or people in any art.

Team: a lead agent orders the work and gates it; Opus plans, designs and reviews; Sonnet and Haiku build and check.

Rulings of the lead (v0.2):
- G1. Paid art calls only through one guarded script outside the repo (budget $1.90 in all, every call in
  `Research/spend-log.md`). — Keeps the key out of prompts, logs and files. — If wrong: a call is refused, nothing is lost.
- G2. New check files wait outside `build/checks/` until the V0.1 check fixes are merged. — One owner per folder at a time.
- G3. The title screen of Sample 01 shows a solved board of its own, not one of the levels. — The first view gives nothing
  away. — If wrong: one constant in the game.
- G4. The image studio gets no link back to the chooser; the browser's Back does it. — The brief wants it exactly as it was.
- G5. Sonnet, not Haiku, builds the chooser, the game studio and the game; Haiku keeps the exact jobs. — Those parts are
  judged by eye and feel. — If wrong: nothing but cost.
- G6. `server.js` now prints its address with `/nano-banana-studio/`, so the two expected lines of the H1 check change with
  it (still exact equality). — A changed requirement, not a loosened check.
- G7. Michael's five pictures share one pixel scale; `eager` may stand up to 560 px high (DESIGN 4 also said "up to 512",
  which contradicts its own one-scale rule). ART 1 is corrected to say so. — If wrong: one line and one picture.

| Job | Who | What | State |
|---|---|---|---|
| R-game | Opus | research: puzzle design, fun, levels, other layer-model games (`Research/game-design.md`, `layer-model-games.md`) | done |
| R-tech | Sonnet | research: Nano Banana 3 API and prompting, Three.js, sound (`Research/nano-banana.md`, `web-tech.md`) | done |
| R-ui | Sonnet | research: chooser and studio screens (`Research/studio-ui.md`) | done |
| A-spike | Sonnet | Nano Banana 3 repaints a code-drawn 5x3 template: all 60 tile sides right on 3 of 3 sheets, openings within 2.3%; real transparency for sprites (`Research/art-spike.md`) | done, $0.25 |
| S-move | Sonnet | survey of everything the folder move touches (trap found: the publish script would ship only the redirects) | done |
| D-design | Opus | `docs/v0.2/DESIGN.md`: chooser, studio screens, Sample 01, art list | done |
| PLAN | Opus | `docs/v0.2/ACCEPTANCE.md` (checks first, ids), then `docs/v0.2/PLAN.md` (contracts, jobs) | done |
| K-A | Sonnet, Opus review, Opus approval | Kavana round A: the move, old addresses, sample removal, `server.js` | approved, committed |
| MOVE | Haiku, Sonnet checker | part 1: folder move (R100) and the edits outside `build/checks/` | VALID, committed |
| V0.1 merge | lead | v0.1 (4727d8b, released) merged; `build/checks/` open | done |
| MOVE-2 | Haiku | part 2: the 29 check edits of the approval | applied; verified by CHECKS-IN |
| ART | Sonnet | 68 sample pictures + manifest, 13 chooser pictures | done, committed, $0.52 |
| TESTS-A, TESTS-B | Sonnet | the v0.2 checks, written before the product | done; now in `build/checks/` |
| KAV-B | Sonnet, Opus review, Opus approval | Kavana round B: chooser, game studio, Sample 01 | approved, committed |
| RULES | Sonnet, Haiku checker | levels, rules, progress, sound | VALID |
| CHOOSER | Sonnet, independent checker | the two-cube entry page | INVALID once (boat, focus ring), fixed, VALID |
| STUDIO | Sonnet, independent checker | projects, chat, preview, assets, key | VALID; small fixes after |
| GAME-1, GAME-2 | one Sonnet | the playable game, eight levels, its feel and sounds, the polish rounds | built; FINAL is its independent checker |
| DESIGN-CRITIQUE | Opus, twice | ranked design findings from screenshots | done, built |
| KAV-C (rounds C to C10) | lead, Opus review, Opus approval | every later change went to Kavana first | approved, committed |
| CHECKS-C | Sonnet | check and design lines for the polish rounds (none looser) | done |
| CHECKS-IN | Sonnet, auditor Sonnet | old checks after the move all pass; new checks moved into `build/checks/`; audit CLEAN | done, committed |
| FINISH | Sonnet | README with roadmap and pictures, card picture, docs, code map | done |
| SND-7 | Sonnet | one sound point failing on some runs: the check listened too coarsely, the sound was right; same thresholds | fixed, 5 of 5, committed |
| FINAL | Sonnet, built nothing | every acceptance id, all checks, the V0.1 checks again, screenshots | MOVE, CHOOSER, STUDIO, GAME, FINISH: VALID |

- G8. Round C changes the order of the sample's assets (Michael, Things, Forest, Tiles) and adds points to the checks; the
  changed lines say exactly the new design and nothing is looser. — A design change, recorded here as PLAN requires.
- G9. GAME is checked once, by FINAL, not by a separate checker too. — The browser is the bottleneck (one job at a time on a
  shared, capped machine) and FINAL built nothing. — If wrong: a game fault is found later, by the same checks.
- G10. The chooser's awake boat comes out in front of the frame (depth 0.58 E, was 0.26 E) and the title sits at 7% (was 11%);
  CH 5's one expected number changed with the design, same tolerance. — At 0.26 E nothing visibly happened.
- G11. Three tracked process-id files left by earlier check runs are removed and ignored. — One check stops the process such a
  file names, and a reused id could belong to another service of the same user.

**End state (23 Dec 2026).** Everything is committed on `v0.2-game-studio`; nothing is pushed or merged. Not met or not done:

- WIN 5, one of its two cases (a tap within 400 ms of the squirrel's arrival): **not run**, on a machine without a graphics
  card the tap reaches the page too late. The checker's own click right after arrival did bring the card.
- REL 3 (the owner's test of the final page on the test port) is not run: that port still serves V0.1. REL 4 is the owner's.
- Old checks: as on V0.1. `S1-real` has the same five speed failures and `S1-assert` the same one; `S5-run` 1.8 (ready
  within 9 s) fails on both when run back to back.
- Known small things: on a phone, with keyboard focus, the tree crown crosses the focus ring by 3 px; the root clumps look like pine cones at
  phone size; nuts are faint on the autumn tree at phone size; the README's game picture
  predates the best-turns number.
- Before games built by the chat run in the preview frame, it needs a sandbox.
- Spent $0.8004 of the $1.90 allowed (`Research/spend-log.md`).

---

## v2 orchestration (14–15 Dec 2026)

How the rest of `docs/PLAN.md` is being run. The main session plans and dispatches; a Haiku runs commands and checks;
a Sonnet builds features and does anything that needs judgment. All job files are in `build/jobs/`, all reports in `build/reports/`.
If this session is lost: read this file, then the newest reports, then continue from the first line that is not `done`.

Rulings of the orchestrator (what it costs if wrong):
- R1. Two builder chains run in parallel with one owner per file (L = logic and its checks, U = interface and `S2-*`), and all check runs are
  serialised by `build/tools/lock.mjs`. — Saves hours. — A mismatch between the halves shows up in the integration run (L3); costs one fix round.
- R2. `S5-run` (6 min) runs at the end of each chain's last package, not after every feature. — PLAN says "after each feature". — A regression is
  found later and is harder to pin to one feature; the diff files in `build/reviews/` narrow it.
- R3. Feature J (key colours) is NOT built (PLAN: default "leave as they are"). — Real transparency worked 4 of 4. — Key-colour fallback keeps its pale edge line.
- R4. Step 7 (the one paid Rebuild call, about $0.05) is NOT run: it needs Ariel's word in his own message. "continue" is not that word.
- R5. No git here: the untouched snapshot `build/baseline-14dec/` plus `diff -ru` replaces commits for reviews.
- R6. 14 Dec, Ariel: "move everything of the studio here C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio". The folder is renamed whole
  (jobs MV2-MV6; byte-checked by SHA-256, 840 files) after six path edits in five files (job MV1): `server.js` looks for `.env` in the studio folder, one up, then
  `..\Claude Movies\`; `app/dev/ui-test.js` FILE_DIR; `build/checks/S4-gen.mjs` OUT; the two sentences that name the folder in
  `app/js/ui/dialog-video.js` and `dialogs.js` (with `docs/DESIGN.md`, which `S2-strings` reads). They show in every diff against
  `build/baseline-14dec/` and are not feature work: reviewers skip them. — The server read its key from one folder above itself, and the
  UI named the old folder. — If wrong: paid calls answer 503 "No OpenRouter key" and `GET /api/status` says `openrouter` false.
  The first rename failed (MV2): a folder cannot be renamed while any process has it as its working folder, and every PowerShell tool
  call runs inside a `cmd.exe` that has the session's folder as its working folder. The main session `cd`-ed to `Claude Movies` first; MV6 then worked.

15 Dec 2026 — an Opus orchestrator continues in a Linux cloud container (fresh clone of the GitHub repo), on Ariel's message of 14 Dec:
"finish the job … finish everything, serve me the thing, enable me for testing phase in the HTML itself to put the openrouter api key
… when it will work we will do login and everything … use sonnet and haiku subagents to work, sonnets to checks". That lifts the pause
of L1/U1. It is NOT the word for Step 7 (a paid call): R4 stands.
- R7. Linux container: `build/jobs/LINUX.md` replaces the Windows-only lines of COMMON.md. — The work moved. — If wrong, a check that
  depends on Windows shows NO MATCH in J01 and is listed.
- R8. The key typed in the page: `docs/KEY.md` (new feature, three jobs KEY-S, U3, L4). The page key wins over `.env`. A no-server
  mode lets a copy of `app/` on GitHub Pages call openrouter.ai straight from the browser. — Ariel asked for the key in the HTML and to be
  served. — OpenRouter's CORS was NOT verified (openrouter.ai is blocked here); if it refuses browser calls, Pages shows the sentence
  that sends him to `node server.js`, and server mode still works.
- R9. `app/js/nb3/api.js` and `build/checks/H1-check.mjs` move from L2/L1 to KEY-S (one owner per file).
- R10. Step 5 (the real graphics card, screen scaling on Windows, Ariel's default browser) cannot run in a Linux container: "not run".
- R11. Git exists here: the orchestrator commits on branch `claude/vigilant-babbage-1kkqak` after each phase; `build/baseline-14dec/`
  stays the review base.

15 Dec, Ariel: "push to git so i can see it … use github pages so i can test it, and put my key on the html for testing but also you
have some initial images for me to play with"; earlier "Stop" (honoured: J01 stopped) and "Don't do multiple prs, just 1 when u done".
- R12. The key is NOT written into any file: the repo and Pages are public, and a key in the HTML is readable by anyone. The page's
  Key dialog (`docs/KEY.md`) keeps it in his browser. — Ariel asked for "my key on the html". — If wrong, he pastes it once per browser.
- R13. Phase A first (what he needs to test): KEY-S, KEY-UI (joins U3 + L4, plus the samples wiring) and SAMPLES (`docs/SAMPLES.md`),
  in parallel. Features A–K follow as phase B (L1+U1 → L2+U2 → L3), all files being free again. — He wants to test soon. — Rebuild
  keeps its known fault (pushes a moved part again) until phase B's feature C lands; the delivery note must say so.
- R14. GitHub Pages: the proxy refuses the Pages API, so Ariel switches it on (Settings → Pages → branch `gh-pages`, folder root).
  The orchestrator pushes a `gh-pages` branch holding only `app/` + `.nojekyll`, updated only at green milestones, so Pages never shows
  a half-built studio. The one PR stays `claude/vigilant-babbage-1kkqak` → `main`.
- R15. J01 is not re-run before phase A: the untouched code is commit `cbe6e4a`. A later NO MATCH is run once on a worktree of
  `cbe6e4a` to tell a Linux difference from a regression. The stale `build/.checklock` (from Windows) was deleted.
- R16. QA-A findings 5-10 are not fixed (orchestrator): SVG layers 0.2/255 off after a round trip, layered-SVG bakes a move into
  the box, a cut PNG opens silently, an edit < 800 ms before a reload is lost (`flushSave` already runs on `pagehide`, but its
  IndexedDB write is async and a page that is unloading is not guaranteed to let it finish), Generate open with no key answers with the no-key sentence, tags overlap at 30 layers. They go
  into HANDOFF as known limits. 1-4 and 11 go to FIX-C; 12 is read to ground only.
- R17. FIX-B's Stop toast for Split keeps the plan's rule (finished parts are not kept) and says so; whether to keep them is
  question 8 for Ariel. The same toast for `splitRetry`.
- R18. QA-B2 storyboards the gh-pages layout first (static, sub-path, no server), since that is where Ariel tests first.

| Package | Who | What | State |
|---|---|---|---|
| J00 | Haiku | snapshot, `syntax-check.mjs`, `lock.mjs`, baseline of PLAN §2 | done: 18 of 18 rows MATCH (`reports/J00-baseline.md`) |
| MV1 | Haiku | the six path edits of R6, checks at the old place | done: edits applied; 6 scripts (F0, H1, P1, S2-strings, S2-classes, S2-contrast) and the key probe match (P1 needed the static server on 4578 first) |
| MV2-MV6 | Haiku | rename the folder whole, hash-compare every file, key probe at the new place | done (MV6, third try): IDENTICAL, 840 files, key found (`openrouter` true), syntax 49/0; MV2 failed on the wrapper's working folder, MV3/MV5 found why |
| REG-MV | Haiku | full table of PLAN §2 at the new place (`REG.md`) | superseded by REG-A on Linux (R15) |
| J01 | Haiku | Linux Chromium in cdp/shot, baseline on Linux | step 1 done; baseline not re-run (R15) |
| KEY-S | Sonnet | phase A: server key header, /api/key, api.js (+F signal), key.js, direct.js, root index.html | done |
| KEY-UI | Sonnet | phase A: U3 + L4 + samples wiring | done |
| SAMPLES | Sonnet | phase A: real split + flat + 2-3 drawn scenes, samples.js, dialog-samples.js | done (6 samples) |
| A-review, FIX-A1/A2, REG-A | Sonnet, Sonnet, Haiku | phase A review, fixes, regression | done: REG-A 21 of 21 MATCH; gh-pages `fe96bd4` |
| L1 | Haiku | A lens 16, D prices, E names, G0 store default | done |
| U1 | Sonnet | B inspector numbers, C3 Rebuild list, D/A mock | done |
| DIFF P1 + R1 | Haiku + Sonnet | review of L1+U1 | folded into B-review (one review of phase B) |
| L2 | Sonnet | C1/C2 Rebuild words, F logic (Stop), H1/H2 split keeps paid work | done |
| U2 | Sonnet | F/G/H3/I interface | done |
| DIFF P2 + R2 | Haiku + Sonnet | review of L2+U2 | done as B-review (`reports/B-review.md`); fixed by FIX-B (B1, B3, B4, B8) |
| L3 | Sonnet | G/I/K logic, S5-run proofs, whole regression | done (S5-run 371/0) |
| REG | Haiku | Step 3 full regression | done as REG-A (phase A) and REG-B (final) |
| QA-A, QA-B1, QA-B2 | Sonnet x3 | Steps 4, 5, 6 | QA-A done → FIX-C; QA-B1 not testable here (R10); QA-B2 done → FIX-D |
| R3 | Sonnet | final whole-diff review | not run: B-review covered phase B, QA-A/QA-B2 the whole studio, REG-B green (Ariel: save tokens) |
| FIX | Sonnet(s) | Step 8 fixes from R1–R3 and QA | FIX-B, FIX-C, FIX-D done |
| FINAL | Haiku | regression, stop-all, `exports` empty, calls.jsonl unchanged | done as REG-B: 21 of 21 MATCH; gh-pages `77d52ac` |
| Deliver | main | HANDOFF/questions/README update, memory, reply to Ariel (Step 7 asked, not run) | — |

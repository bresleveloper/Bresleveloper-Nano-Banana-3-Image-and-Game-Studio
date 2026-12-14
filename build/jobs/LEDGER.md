# NB3 Studio — orchestration ledger (14 Dec 2026, started by the Sonnet session that took over from the Fable planner)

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

| Package | Who | What | State |
|---|---|---|---|
| J00 | Haiku | snapshot, `syntax-check.mjs`, `lock.mjs`, baseline of PLAN §2 | done: 18 of 18 rows MATCH (`reports/J00-baseline.md`) |
| MV1 | Haiku | the six path edits of R6, checks at the old place | done: edits applied; 6 scripts (F0, H1, P1, S2-strings, S2-classes, S2-contrast) and the key probe match (P1 needed the static server on 4578 first) |
| MV2-MV6 | Haiku | rename the folder whole, hash-compare every file, key probe at the new place | done (MV6, third try): IDENTICAL, 840 files, key found (`openrouter` true), syntax 49/0; MV2 failed on the wrapper's working folder, MV3/MV5 found why |
| REG-MV | Haiku | full table of PLAN §2 at the new place (`REG.md`) | next: only the syntax check and the key probe have run since the move |
| J01 | Haiku | Linux Chromium in cdp/shot, baseline on Linux | step 1 done (tools find Chromium); baseline STOPPED by Ariel with no result, probably waiting on the stale committed lock (HANDOFF §0): rerun first |
| L1 | Haiku | A lens 16, D prices, E names, G0 store default | after J01 (pause lifted 15 Dec) |
| U1 | Sonnet | B inspector numbers, C3 Rebuild list, D/A mock | after J01, with L1 |
| KEY-S | Sonnet | server key header, /api/key, api.js (+F signal), key.js, direct.js, root index.html | after J01, with L1 and U1 |
| DIFF P1 + R1 | Haiku + Sonnet | review of L1+U1 | — |
| L2 | Sonnet | C1/C2 Rebuild words, F logic (Stop), H1/H2 split keeps paid work | — |
| U2 | Sonnet | F/G/H3/I interface | — |
| DIFF P2 + R2 | Haiku + Sonnet | review of L2+U2 | — |
| L3 | Sonnet | G/I/K logic, S5-run proofs, whole regression | — |
| U3 | Sonnet | Key button and key dialog | after U2, with L3 |
| L4 | Sonnet | key actions and caps in main.js, S5 proofs | after L3 |
| REG | Haiku | Step 3 full regression | — |
| QA-A, QA-B1, QA-B2 | Sonnet x3 | Steps 4, 5, 6 | — |
| R3 | Sonnet | final whole-diff review | — |
| FIX | Sonnet(s) | Step 8 fixes from R1–R3 and QA | — |
| FINAL | Haiku | regression, stop-all, `exports` empty, calls.jsonl unchanged | — |
| Deliver | main | HANDOFF/questions/README update, memory, reply to Ariel (Step 7 asked, not run) | — |

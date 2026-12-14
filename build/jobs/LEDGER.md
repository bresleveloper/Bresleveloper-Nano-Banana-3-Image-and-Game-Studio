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

## 14 Dec, evening: cloud run (Duet task, Linux, git branch)
Ariel asked to finish the job from `HANDOFF.md`. One session did L1–L3, U1–U2, REG, QA-A, QA-B2 and FIX in a Linux cloud machine
(headless Chrome for Testing 159, software rendering), with git in place of `build/baseline-14dec/` diffs (R5 no longer applies there).
The pauses on L1/U1 were lifted by that request. QA-B1 (step 5), step 7 and the Windows-only checks are left for Ariel's PC.
Counts below are from the final regression on that machine; `HANDOFF.md` section 0 has the summary and the open items.

| Package | Who | What | State |
|---|---|---|---|
| J00 | Haiku | snapshot, `syntax-check.mjs`, `lock.mjs`, baseline of PLAN §2 | done: 18 of 18 rows MATCH (`reports/J00-baseline.md`) |
| MV1 | Haiku | the six path edits of R6, checks at the old place | done: edits applied; 6 scripts (F0, H1, P1, S2-strings, S2-classes, S2-contrast) and the key probe match (P1 needed the static server on 4578 first) |
| MV2-MV6 | Haiku | rename the folder whole, hash-compare every file, key probe at the new place | done (MV6, third try): IDENTICAL, 840 files, key found (`openrouter` true), syntax 49/0; MV2 failed on the wrapper's working folder, MV3/MV5 found why |
| REG-MV | Haiku | full table of PLAN §2 at the new place (`REG.md`) | done in the cloud run instead: 18 of 18 rows green on the untouched code (Linux) |
| L1 | Haiku | A lens 16, D prices, E names, G0 store default | done (cloud run) |
| U1 | Sonnet | B inspector numbers, C3 Rebuild list, D/A mock | done (cloud run); `S2-behaviour` group K |
| DIFF P1 + R1 | Haiku + Sonnet | review of L1+U1 | folded into QA-A and QA-B2 |
| L2 | Sonnet | C1/C2 Rebuild words, F logic (Stop), H1/H2 split keeps paid work | done (cloud run); `S5-run` 16.x, `S3-run` 19 |
| U2 | Sonnet | F/G/H3/I interface | done (cloud run) |
| DIFF P2 + R2 | Haiku + Sonnet | review of L2+U2 | folded into QA-A and QA-B2 |
| L3 | Sonnet | G/I/K logic, S5-run proofs, whole regression | done (cloud run); `S5-run` section 17 |
| REG | Haiku | Step 3 full regression | done: all green (see FINAL) |
| QA-A, QA-B1, QA-B2 | Sonnet x3 | Steps 4, 5, 6 | QA-A done (`reports/QA-A.md`), QA-B2 done (`reports/QA-B2.md`), QA-B1 not run: needs Ariel's PC and GPU |
| R3 | Sonnet | final whole-diff review | covered by QA-B2 (fresh eyes, whole app) |
| FIX | Sonnet(s) | Step 8 fixes from R1–R3 and QA | done: QA-A F1/F2/F3/F4/F9, QA-B2 2 and 10, each with a check; QA-B2 1, 3–9 left open (HANDOFF §0) |
| FINAL | Haiku | regression, stop-all, `exports` empty, calls.jsonl unchanged | done on Linux (counts in HANDOFF §0); `stop-all.ps1` and `tasklist` not run (Windows only) |
| Deliver | main | HANDOFF/questions/README update, memory, reply to Ariel (Step 7 asked, not run) | done: branch and draft PR; step 7 not run |

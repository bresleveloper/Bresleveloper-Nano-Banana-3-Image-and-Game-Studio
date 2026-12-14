# QA — the three read-only test jobs (Sonnet each; none of them edits a product file)

Project root = `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio` (see COMMON.md: start every command in that folder). Read `build/jobs/COMMON.md` first
(rules, the lock, the report format). The test plans are in `docs/PLAN.md`; your prompt says which one is yours.
You change **no** product file (`app/`, `server.js`, the existing `build/checks/*.mjs` scripts, `docs/`). You write only your own
scripts (`build/checks/QA-*.mjs`), pictures (`build/checks/QA-*`) and your report. You report findings, you do not fix them.
Every finding: `id · blocker | should fix | taste · what · exact steps to repeat · the number or picture that shows it`.

- **QA-A** = `docs/PLAN.md` section 5 (Step 4, the robustness pass). Your own server on `NB3_PORT=4586`; a guard in the page that
  fails any POST to `/api/image`, `/api/detect` or `/api/svg-layers`. Scripts `build/checks/QA-A-*.mjs` already exist, unreviewed
  (written by an earlier worker that was stopped): read them first, keep what is right, fix what is wrong, delete none of them
  without saying why. Report: `build/reports/QA-A.md`, every test with pass or fail and numbers.
- **QA-B1** = `docs/PLAN.md` section 6 (Step 5, the real graphics card, screen scaling, speed, the default browser). Needs
  `tasklist | findstr /i D2R` empty. Copy `build/tools/cdp.mjs` to `build/checks/QA-B1-cdp.mjs` and change the Chrome flags there as the
  plan says; stay hidden; if hidden Chrome cannot get the card, write "not testable hidden" and stop that part. Report: `build/reports/QA-B1.md`.
- **QA-B2** = `docs/PLAN.md` section 7 (Step 6, fresh eyes: a first-time user's storyboard, motion strips, Hebrew, white on white,
  every sentence of the interface, side by side with `reference/nb3-layers-featured.jpg`). Look at every picture yourself (Read tool).
  Report: `build/reports/QA-B2.md` with the screenshots' paths and the findings.

## The lock for long jobs
Your runs are long. Take the lock per group of runs (for QA-A: one of the six groups of the plan; for QA-B1 and QA-B2: one
numbered item), release it between groups, and `beat` it every 10 minutes while you hold it, so the other two QA workers and any
fixer get their turn. Never run `stop-all.ps1` without holding the lock. Stop what you start before you release it.

# COMMON — rules every NB3 Studio worker follows (read this, then your own job file)

Project root = `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio`. Paths are relative to it. Your shell may start in another folder
(often `Claude Movies`): begin every PowerShell command with `Set-Location -LiteralPath '<project root>'`, or use absolute paths.
The work is `docs/PLAN.md` (read its sections 0 and 1 first, then the features your job names). The other files in `docs/`
(`CONTRACT.md`, `ENGINE.md`, `DESIGN.md`, `MAIN.md`, `NB3.md`, `DEMO-ART.md`) are the law for details. Where `docs/PLAN.md`
and an older "14 Dec amendment" differ, PLAN.md wins; correct the doc line when you build the feature.
The green baseline of the last full regression is `build/reports/J00-baseline.md` (and PLAN.md section 2).

## Hard rules
1. Never open, print or copy any `.env` file. The server reads the key by itself.
2. **No paid call.** Nothing posts to `/api/image`, `/api/detect` or `/api/svg-layers` on a real server. Every check uses the
   fakes the check scripts already have.
3. Hidden processes only: the browser is `build/tools/cdp.mjs` (hidden Chrome), child processes use `windowsHide: true`.
   No visible browser, never Claude in Chrome, no Explorer windows.
4. `tasklist | findstr /i D2R` must print nothing before any check that starts Chrome. If it prints something: stop and report.
5. Never edit: `_v1\`, `reference\`, `app/vendor/`, `app/fonts/`, `logs\calls.jsonl`, `build/baseline-14dec/`.
6. A check is never deleted or loosened to make it pass. A number that changed only because of your feature is updated, and
   listed in your report. A check you could not run is "not run", never "passed".
7. Keep the app loadable after every save. Edit with exact-string replacements (the Edit tool) and keep every save to one write.
8. Report facts and numbers. Do not call anything "good".

## One owner per file
Other workers edit other files at the same time. You edit only the files your job file lists as yours. If you need a change in a
file you do not own, do not make it: write it under "Needs from the owner of <file>" in your report, with the exact lines.
You never start other agents.

## The lock (one check-run at a time, across all workers)
Before any command that starts a server, Chrome or a check script:
`node build/tools/lock.mjs take <JOB>` (waits up to 9 minutes; if it prints `STILL HELD`, run it again; if it is held 30
minutes in a row, stop and report). When your runs are done: `node build/tools/lock.mjs release <JOB>`. Keep it only for
the runs themselves, never while you are editing or thinking. A run longer than 10 minutes: `node build/tools/lock.mjs beat <JOB>`.
- Start the static test server (only if a check needs it, only while you hold the lock):
  `Start-Process -FilePath node -ArgumentList 'build/tools/static.mjs','4578' -WorkingDirectory <root> -WindowStyle Hidden -PassThru`;
  stop that pid when your runs are done.
- Never run `build\tools\stop-all.ps1` unless you hold the lock (it kills every studio server and hidden Chrome).
- Each check script's first lines say what it needs. Run it with the tool timeout at 600000. `S5-run.mjs` takes about 6 minutes
  and is run only when your job says so, in the background.
- Syntax check, no lock needed: `node build/tools/syntax-check.mjs` (must print `failures: 0`).
- Screenshots: `build/tools/shot.mjs` / `build/tools/cdp.mjs`, the way the existing checks do it. Save new pictures as
  `build/checks/<JOB>-<name>.png`.

## When something is not covered
Decide the simplest option that agrees with the docs. List every such decision in your report as
`Ruling: <what> — <why> — <what it costs if wrong>`. Do not ask questions; there is nobody to answer in time.

## Report
Write `build/reports/<JOB>.md` AND put the same content in your reply (at most 45 lines):
1. files changed (path: what, in a few words); 2. checks run: name, the number it printed, baseline, MATCH / NO MATCH / not run;
3. every number or figure in a check that you updated, old → new; 4. Rulings; 5. "Needs from the owner of ..." lines;
6. anything that failed or that you could not do, with the exact output. No work journal, no summary of your thinking.

# REG — the full regression (Haiku: run exactly this; it changes no file except reports)

Project root = `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio` (see COMMON.md: start every command in that folder). Read `build/jobs/COMMON.md`
(rules, the lock, the report format) and do exactly what `build/jobs/J00-baseline.md` says in its sections **1, 4, 5 and 6**
(the gate, the baseline run of the table in `docs/PLAN.md` section 2, the clean-up, the report), with these differences:
- Your job name is `<JOB>` given in your prompt (not J00): the lock is taken and released with it, the outputs go to
  `build/reports/<JOB>-out/<script name>.txt`, the report is `build/reports/<JOB>.md`.
- Skip J00's sections 2 and 3 (the snapshot and the tools already exist; never touch `build/baseline-14dec/`).
- The "baseline" column of your table has two numbers: the plan's (section 2 of `docs/PLAN.md`) and the latest totals the
  builders reported (the reports named in your prompt). A row is MATCH when the output is at or above both, with 0 failures.
- Also run, after the table, `node build/tools/syntax-check.mjs` (must print `failures: 0`).
- After the table, list the newest screenshots these checks wrote, with their last-write times (a Sonnet looks at them; you do not):
  `build/checks/S2-dlg-split*.png`, `S2-dlg-rebuild*.png`, `S2-doc*.png`, `S1-front-1.0-13layers.png`, `S1-threeQuarter-0.6.png`.
- At the end print `logs\calls.jsonl` (line count and the sum of `cost`; it must still be 14 lines and $0.5878: no paid call may
  have happened) and the number of files in `exports\` (must be 0).
Report facts only. Do not say whether anything is good.

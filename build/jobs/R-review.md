# R — review one phase of the NB3 Studio build (Sonnet; read only, you change no file except your report)

Project root = `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio` (see COMMON.md: start every command in that folder). Never open a `.env`. You start no server,
no browser, no check script: the builders ran those and their reports hold the numbers. You may look at the screenshots they saved
(`build/checks/*.png`, with the Read tool).

Your prompt names the PHASE, its diff files (`build/reviews/<NAME>-*.diff`: the work since the untouched snapshot
`build/baseline-14dec/`, or since the previous phase if the prompt says so), the job files (`build/jobs/*.md`, the briefs) and the
builders' reports (`build/reports/*.md`).

## Method
1. Read the briefs and `docs/PLAN.md` section 0 and the features the prompt names. They are the spec: what must exist, and the
   exact words, numbers and shapes.
2. Read the diffs. For every changed function read the whole function in the live file, not only the diff lines, and read its callers.
3. Two questions, answered separately:
   - **Spec**: does each named feature exist exactly as the plan and docs say? Missing pieces, wrong words, wrong numbers,
     shapes that differ from the contract between the logic and the interface halves, tests that do not prove what the plan says
     they prove, checks that were loosened or removed, figures updated without the feature explaining them.
   - **Quality**: bugs (wrong condition, unhandled abort or error, a promise that can hang, a state that is not cleared, a leak of an
     event listener or a timer), edits to a file the worker did not own, code that touches a paid route, anything that opens a `.env`,
     dead code left behind, text that is not plain sentence-case English.
4. Hunt for the failure that the tests would not see: what happens on Stop, on a 402 in the middle, with an empty list, with a Hebrew
   name, with two clicks in a row, with a saved session from the old version.

## Report
Write `build/reports/<PHASE>-review.md` AND put the same in your reply (at most 50 lines). A table of findings, each:
`id · blocker | should fix | taste · file:line · what is wrong · how to repeat or what breaks · the fix in one line`.
Then two lines: "Spec: <every named feature present: yes/no, the gaps>" and "Quality: <the main risks>". Say "Cannot verify from the diff" for
anything that needs a run. Do not fix anything. Do not pad: no findings is a valid answer.

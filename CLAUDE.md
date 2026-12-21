# Nano Banana 3 Studio

Ariel's layered-picture studio: real 3D (three.js, vendored), no build step, Nano Banana 3 through OpenRouter.
START at `HANDOFF.md`, then `build/jobs/LEDGER.md` (where the orchestration stands), then `docs/PLAN.md` (what is left).
Run it: `start-studio.bat`, or `node server.js` → http://localhost:4577.

The studio moved here on 14 Dec 2026 from `Claude Movies\nb3-studio`. `Claude Movies\CLAUDE.md` no longer applies in this folder,
so the rules that governed the work are written here. (`C:\Users\Ariel\.claude\CLAUDE.md` still applies everywhere.)

## Who does what (Ariel: 27 Oct, 9 Nov, 14 Dec 2026)
- **The main session plans and chooses.** It reads, decides, writes the plan, the job files and the contracts, reads the
  workers' reports and picks. It runs no build, copy, check or measurement itself, not even a quick verification command.
- **A Haiku agent executes every job and runs its checks**, from exact commands, and reports facts. It decides nothing.
  Ariel, 14 Dec: "simple implementations do with haiku".
- **A Sonnet agent does what needs judgment:** reading code, building a feature, looking at screenshots, credit-spending jobs.
- One owner per file. The shared names and formats are written down before the workers start. A worker never starts other agents.
- One command-heavy job at a time (no terminal storms). Hidden processes only: `windowsHide: true`, hidden Chrome through
  `build/tools/cdp.mjs`; no visible browser, never Claude in Chrome, no Explorer windows.
- `tasklist | findstr /i D2R` must print nothing before a graphics job. Stop what you start: `build\tools\stop-all.ps1`.

## Money and secrets
- Never open, print or copy any `.env` file. The key is in `Claude Movies\.env`, shared with other work; the server finds it by itself.
- No paid call (a POST to `/api/image`, `/api/detect` or `/api/svg-layers` on a real server) without Ariel's word in his own
  message. "continue" is not that word. Never buy credits. Step 7 of `docs/PLAN.md` is that paid call: it waits for him.
- A check is never deleted or loosened to make it pass. A check that could not run is "not run", never "passed".

## State files
State files and memory hold reasoning that will matter later and Ariel's verdicts (pleased or displeased), not a journal of routine
work (Ariel, 10 Dec 2026).

Never edit: `_v1\`, `reference\`, `app/vendor/`, `app/fonts/`, `logs\calls.jsonl`, `build/baseline-14dec/`.

## Every code change goes through Kavana (Ariel, 21 Dec 2026)
`kavana/src/*.kav` describes the studio page in `app/`. Every change to the product code (`app/`, `server.js`) goes this way:
1. Change the Kavana source first, in `kavana/src/`. Code that Kavana does not describe yet is described (mapped) there first.
2. Run the Kavana tool on `kavana/` (the installed `kavana` plugin; the `kavana:kavana` skill gives the command):
   `check --dir kavana` must say 0 errors; then `map` and `units` the same way.
3. An Opus subagent reviews that Kavana change: `review request`, the plugin's `kavana-reviewer` agent (Opus) answers,
   `review apply`, and `review status` must say passed. Then an Opus agent holds the change against the code and either
   approves it with an exact plan, file by file and with the checks that prove it, or sends it back.
4. Only after Opus approves, Haiku subagents write the code and the checks of that plan, one owner per file; then the checks run.
For product code this rule comes before "Who does what" above. Kavana cannot build this stack (`@html @static @css` has no
technology guide, so `kavana next` stops), which is why steps 3 and 4 are done by agents by hand. `server.js` has no Kavana
description yet: it is described first, the first time it changes.

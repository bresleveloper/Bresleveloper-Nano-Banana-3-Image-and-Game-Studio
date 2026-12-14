# J01 — make the two browser tools find Linux Chromium, then the green baseline on Linux (Haiku: run exactly this)

Read `build/jobs/LINUX.md`, then `build/jobs/COMMON.md` (rules, the lock), then `docs/PLAN.md` sections 0 and 2.
You change only `build/tools/cdp.mjs` and `build/tools/shot.mjs` (step 1), and write `build/reports/J01-out/*` and
`build/reports/J01.md`. No product file. No `.env`. No paid call.

## 1. Two exact edits (Edit tool)
**1a. `build/tools/cdp.mjs`**
- In the `candidates` array, after the line `  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',` add the line
  `  '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome',`
- Replace `const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--remote-allow-origins=*',`
  with `const proc = spawn(exe, ['--headless=new', '--remote-debugging-port=0', '--remote-allow-origins=*', ...(process.platform === 'linux' ? ['--no-sandbox'] : []),`

**1b. `build/tools/shot.mjs`**
- Same candidate line after its `msedge.exe` line in `candidates`.
- Replace `const common = ['--headless=new', '--no-first-run',` with
  `const common = ['--headless=new', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--no-first-run',`

Then `node build/tools/syntax-check.mjs` (report its last line).

## 2. Baseline (take the lock first: `node build/tools/lock.mjs take J01`)
1. Start the static test server as LINUX.md says; check `curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:4578/` prints 200.
2. Run every row of the table in `docs/PLAN.md` section 2, one at a time, in the table's order (the S2 row is four scripts:
   `S2-strings.mjs`, `S2-classes.mjs`, `S2-contrast.mjs`, `S2-yellow.mjs`). Before each, read its first 20 lines. Run it with the
   Bash timeout 600000, as `( time node build/checks/<script> ) > build/reports/J01-out/<script>.txt 2>&1; echo EXIT $?`.
   `S5-run.mjs` (about 6 minutes or more): run it with `run_in_background: true` and wait for the notice; do not poll in a loop.
3. A failing script: run it once more. Do not fix anything. Do not edit any check.

## 3. Stop and clean up
Kill the static server pid. List leftovers with the `ps` line of LINUX.md and kill only ones your runs started (servers on
ports 4578–4590 started by the checks, chrome with a `nb3-cdp-` or `nb3-shot-` profile). `node build/tools/lock.mjs release J01`;
`node build/tools/lock.mjs status` must print FREE. `wc -l logs/calls.jsonl` must still be 14. `ls exports 2>/dev/null | wc -l`.

## 4. Report: `build/reports/J01.md` AND the same in your reply (at most 45 lines)
- The table: script · baseline from the plan · its last 3 lines, trimmed · exit · seconds · MATCH or NO MATCH.
- For every NO MATCH: the last 30 lines of its output (both runs if it failed twice).
- syntax-check's last line; `node --version`; the Chromium version if any script printed it.
- `logs/calls.jsonl` line count; files in `exports/`; lock status.
Facts only. Do not say whether anything is good, and do not guess why something failed.

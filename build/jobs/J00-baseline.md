# J00 — snapshot, two helper tools, green baseline (Haiku, no thinking: run exactly this)

Project root = `C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio` (your working folder). Paths below are
relative to it. You change NO product file: not `app\`, not `server.js`, not `docs\`. You only create the
files named here. Never open, print or copy any `.env`. No paid call (nothing posts to `/api/image`,
`/api/detect`, `/api/svg-layers` on a real server). Hidden processes only: no visible browser, no Explorer.

Read first (short): `docs/PLAN.md` section 0 (rules) and section 2 (the baseline table).

## 1. Gate
Run `tasklist | findstr /i D2R`. If it prints anything: write "D2R running" at the top of the report and STOP.

## 2. Snapshot (do this before anything else; never touch it afterwards)
PowerShell. robocopy exit codes 0-7 are success.
```
$root = (Get-Location).Path
$snap = "$root\build\baseline-14dec"
New-Item -ItemType Directory -Force $snap | Out-Null
robocopy "$root\app"   "$snap\app"  /E /NFL /NDL /NJH /NJS /NP
robocopy "$root\docs"  "$snap\docs" /E /NFL /NDL /NJH /NJS /NP
Copy-Item "$root\server.js" "$snap\server.js"
robocopy "$root\build\checks" "$snap\build\checks" *.mjs /NFL /NDL /NJH /NJS /NP
robocopy "$root\build\tools"  "$snap\build\tools"  *.mjs *.ps1 /NFL /NDL /NJH /NJS /NP
```
Then write `build\baseline-14dec\MANIFEST.txt`: the number of files and the total bytes in the snapshot.

## 3. Two helper tools (plain Node ESM `.mjs`, no packages; every child process with `windowsHide: true`)

**3a. `build/tools/syntax-check.mjs`**
- Finds every `.js` file under `app/js` (recursive) and `app/dev` (this folder only, not recursive), plus `server.js`.
- Skips anything under a `vendor` folder.
- For each app file: copies it to a new temp folder (`os.tmpdir()`, name `nb3-syntax-<random>`) as `f<N>.mjs` and runs
  `node --check` on the copy with `spawnSync(process.execPath, ['--check', copy], { windowsHide: true, encoding: 'utf8' })`.
  `server.js` is CommonJS: run `node --check` on the real file.
- A failure prints `FAIL <relative path>` and the first 6 lines of stderr.
- At the end it deletes the temp folder and prints `files checked: N, failures: M`. Exit code 1 if M > 0, else 0.

**3b. `build/tools/lock.mjs`** — one lock so that only one worker runs a check at a time. The lock is the folder
`build/.checklock` holding a file `owner.txt` (text: `<who> <ISO time>`).
- `node build/tools/lock.mjs take <who> [--no-wait]`:
  - `mkdirSync` (not recursive) succeeds → write owner.txt, print `LOCK TAKEN by <who>`, exit 0.
  - The folder exists and owner.txt is older than 45 minutes → it is stale: remove the folder, print
    `STALE LOCK of <old owner> REMOVED`, then take it as above.
  - The folder exists and is fresh → print `LOCK HELD by <owner> since <time>`. With `--no-wait` exit 3. Without it, check
    again every 15 seconds for at most 9 minutes; if still held print `STILL HELD` and exit 2 (the caller runs `take` again).
- `node build/tools/lock.mjs beat <who>`: touches owner.txt (rewrite it, same text, new time) if it is yours.
- `node build/tools/lock.mjs release <who>`: removes the folder if owner.txt starts with `<who>`, prints `LOCK RELEASED`
  (otherwise prints `NOT YOURS`, exit 4, removes nothing).
- `node build/tools/lock.mjs status`: prints `FREE` or `HELD by <owner> since <time>`.

Test them: `node build/tools/syntax-check.mjs` must print `files checked: 49, failures: 0` (if the count differs, report the
number, it is not a failure). Test the lock: take as `T1`; `take T2 --no-wait` → exit 3; `status`; `release T2` → NOT YOURS;
`release T1`; `status` → FREE.

## 4. The baseline (take the lock first: `node build/tools/lock.mjs take J00`; it ends in step 5)
1. Start the static test server hidden and remember its pid:
   `Start-Process -FilePath node -ArgumentList 'build/tools/static.mjs','4578' -WorkingDirectory $root -WindowStyle Hidden -PassThru`.
   Check `http://127.0.0.1:4578/` answers.
2. Run the rows of the table in `docs/PLAN.md` section 2 **one at a time**, in the table's order. Before each script, read its
   first 20 lines: they say what it needs. Run it with the tool timeout set to 600000, send everything it prints to
   `build/reports/J00-out/<script name>.txt` (create the folder), and note its exit code and its running time.
   `S5-run.mjs` takes about 6 minutes: run it with `run_in_background: true` and wait for the notice, do not poll.
3. If a script fails, do not retry more than once, and do not fix anything. Report it.

## 5. Stop and clean up
Run `powershell -NoProfile -ExecutionPolicy Bypass -File build\tools\stop-all.ps1`, then `node build/tools/lock.mjs release J00`,
then `node build/tools/lock.mjs status` (must say FREE).

## 6. Report
Write `build/reports/J00-baseline.md` AND give the same content in your reply (at most 45 lines):
- the table: script · baseline from the plan · what it printed (its last 3 lines, trimmed) · exit code · seconds · MATCH or NO MATCH;
- for every NO MATCH: the last 30 lines of its output;
- the two tools: their test results; the snapshot MANIFEST numbers;
- `node --version`, the OS build, and the Chrome version if any script printed it;
- the output of stop-all (the last 8 lines).
Report facts only. Do not say whether anything is good.

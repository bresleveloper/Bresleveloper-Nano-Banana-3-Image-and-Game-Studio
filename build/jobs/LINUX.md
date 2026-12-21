# LINUX — how COMMON.md applies in the cloud container (15 Dec 2026, Opus orchestrator)

From 14 Dec evening the build continues in a Linux cloud container (a fresh clone of the GitHub repo), not on Ariel's Windows PC.
Read `build/jobs/COMMON.md` first. Where COMMON.md (or any job file) says something Windows-only, this file replaces it.

- **Project root** = `/home/user/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio`. Start every Bash command with
  `cd /home/user/Bresleveloper-Nano-Banana-3-Image-and-Game-Studio &&`, or use absolute paths. The shell is Bash, not PowerShell.
- **Node** is v22 (`node --version`). No npm installs, no downloads.
- **Browser**: Chromium at `/opt/pw-browsers/chromium`. `build/tools/cdp.mjs` and `build/tools/shot.mjs` find it by themselves
  (job J01 adds it to their candidate list, with `--no-sandbox` on Linux because the container runs as root). If a script prints
  `no Chrome or Edge found`, export `NB3_BROWSER=/opt/pw-browsers/chromium` and say so in the report. Do not use Playwright.
- **D2R gate** (`tasklist | findstr /i D2R`): not applicable here (Linux container, no game). Write `D2R gate: n/a (Linux)`.
- **Static test server**: `node build/tools/static.mjs 4578 > /tmp/claude-static.log 2>&1 & echo $!` — note the pid, and
  `kill <pid>` when your runs are done. Only while you hold the lock.
- **stop-all.ps1** does not run here. Stop what you started by its pid. Never `pkill node` or `pkill chrome` blindly: other
  workers' runs may be alive. If you must find your leftovers: `ps -eo pid,etimes,args | grep -E 'server.js|static.mjs|chrome' | grep -v grep`.
- **The `.env`**: there is none in this container, so the real server answers `openrouter: false`, and every paid route answers 503
  without any network call. Still never create, open, print or copy a `.env`.
- **Network**: `openrouter.ai` is blocked by the container's proxy. Nothing in a check may need it.
- **Reports**: write `build/reports/<JOB>.md` yourself (the old rule that a worker cannot write report files does not apply here).
- **Git**: do not commit, push, branch or reset. The orchestrator commits.
- **Timings** differ from the Windows baseline (4 CPUs, software rendering). A figure that differs only in seconds is not a NO MATCH.

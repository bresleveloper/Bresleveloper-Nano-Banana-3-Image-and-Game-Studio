# MV1 — get the studio ready to leave `Claude Movies` (Haiku: run exactly this)

Ariel, 14 Dec: "move everything of the studio here C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio".
The move itself is job MV2 (later). You do only the preparation: six text edits, then checks that the edits broke nothing.

Project root = `C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio` (your working folder). Read `build/jobs/COMMON.md` first
(rules, the lock). Your job name for the lock is `MV1`. Never open, print or copy any `.env`. No paid call.
You touch no file other than the five named in section 2 (`server.js`, `ui-test.js`, `S4-gen.mjs`, `dialog-video.js`, `dialogs.js`). Other `nb3-studio` words in the code are NOT the folder name and
stay as they are (`app: 'nb3-studio'`, the IndexedDB name, `nb3-studio-app`): do not replace them.

## 1. Gate
1. `tasklist | findstr /i D2R` must print nothing. If it prints something: stop and say "D2R running".
2. `node build/tools/lock.mjs take MV1`.
3. Facts for the report. `Test-Path` only, never open these files:
   `Test-Path 'C:\Users\Ariel\source\GENERAL\.env'` · `Test-Path 'C:\Users\Ariel\source\GENERAL\Claude Movies\.env'` ·
   `Test-Path -LiteralPath 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio'`. If the last one is True, also list the
   names inside it: `Get-ChildItem -LiteralPath 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio' -Force | Select-Object -ExpandProperty Name`.
4. Shortcuts that point into the studio folder (report only, change nothing). PowerShell:
```
$sh = New-Object -ComObject WScript.Shell
$dirs = @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('StartMenu'), [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('CommonStartMenu'), [Environment]::GetFolderPath('CommonDesktopDirectory')) | Where-Object { $_ -and (Test-Path -LiteralPath $_) } | Select-Object -Unique
$hits = @()
foreach ($d in $dirs) { foreach ($f in @(Get-ChildItem -LiteralPath $d -Filter *.lnk -Recurse -ErrorAction SilentlyContinue)) { $l = $sh.CreateShortcut($f.FullName); $all = $l.TargetPath + ' ' + $l.Arguments + ' ' + $l.WorkingDirectory; if ($all -like ('*nb3-' + 'studio*')) { $hits += ($f.FullName + ' -> ' + $all) } } }
if ($hits.Count -eq 0) { 'no shortcut points into the studio folder' } else { $hits }
```

## 2. Six edits (the Edit tool; Read each file first; each old text occurs exactly once; one write per edit)
Characters exactly as written below. In the two UI files and in `ui-test.js` a double backslash is two characters in the file.

**2a. `server.js`, first edit.** old (one line, 4 spaces in front):
```
    text = fs.readFileSync(path.join(__dirname, "..", ".env"), "utf8");
```
new:
```
    text = fs.readFileSync(envFilePath(), "utf8");
```

**2b. `server.js`, second edit.** old (two lines):
```
// --- .env (copied from _v1) ---
function readKeys() {
```
new:
```
// --- .env (copied from _v1) ---
// The key file is the first of these that exists: inside the studio folder; one folder above it (where it sat while the
// studio lived inside Claude Movies); the Claude Movies folder next to the studio (since the move of 14 Dec 2026).
function envFilePath() {
  const places = [
    path.join(__dirname, ".env"),
    path.join(__dirname, "..", ".env"),
    path.join(__dirname, "..", "Claude Movies", ".env"),
  ];
  return places.find((f) => fs.existsSync(f)) || places[1];
}
function readKeys() {
```

**2c. `app/dev/ui-test.js`** (line 27). old:
```
const FILE_DIR = 'C:\\Users\\Ariel\\source\\GENERAL\\Claude Movies\\nb3-studio\\';
```
new:
```
const FILE_DIR = 'C:\\Users\\Ariel\\source\\GENERAL\\Nano Banana 3 Studio\\';
```

**2d. `build/checks/S4-gen.mjs`** (line 4). old:
```
const OUT = 'C:/Users/Ariel/source/GENERAL/Claude Movies/nb3-studio/app/demo/paper-theatre.svg';
```
new:
```
const OUT = 'C:/Users/Ariel/source/GENERAL/Nano Banana 3 Studio/app/demo/paper-theatre.svg';
```

**2e. `app/js/ui/dialog-video.js`** (line 77). old (only this part of the line):
```
Saved in nb3-studio\\exports.
```
new:
```
Saved in Nano Banana 3 Studio\\exports.
```

**2f. `app/js/ui/dialogs.js`** (line 157). old (only this part of the line):
```
Full records: nb3-studio\\logs\\calls.jsonl
```
new:
```
Full records: Nano Banana 3 Studio\\logs\\calls.jsonl
```
(`docs/DESIGN.md` already has the matching words; the main session did that. Do not edit any doc.)

## 3. Checks (you hold the lock; PowerShell; tool timeout 600000)
Each one's output goes to `build/reports/MV1-out/<script name>.txt` (create the folder), and you note its exit code.
1. `node --check server.js` — no output, exit 0.
2. `node build/tools/syntax-check.mjs` — must print `files checked: 49, failures: 0`.
3. `node build/checks/F0-store.test.mjs` — `12 passed`.
4. `node build/checks/H1-check.mjs` — `101 passed, 0 failed`.
5. `node build/checks/P1-import.mjs` — `13 passed, 0 failed`.
6. `node build/checks/S2-strings.mjs` — exit 0. Also `S2-classes.mjs` and `S2-contrast.mjs` — exit 0.
7. The key probe (the server answers with yes/no words only; it never prints the key). `$root = (Get-Location).Path`:
```
$env:NB3_PORT = '4580'
$p = Start-Process -FilePath node -ArgumentList 'server.js' -WorkingDirectory $root -WindowStyle Hidden -PassThru
Start-Sleep -Seconds 2
$s = Invoke-RestMethod -Uri 'http://127.0.0.1:4580/api/status'
'openrouter=' + $s.openrouter + ' gemini=' + $s.gemini + ' ffmpeg=' + $s.ffmpeg
'GET / -> ' + (Invoke-WebRequest -UseBasicParsing -Uri 'http://127.0.0.1:4580/').StatusCode
Stop-Process -Id $p.Id -Force
Remove-Item Env:NB3_PORT
```
   Expected: `openrouter=True gemini=False`, and `GET / -> 200`.
If any check does not match its number, do not fix anything and do not retry more than once: report it.

## 4. Clean up
`powershell -NoProfile -ExecutionPolicy Bypass -File build\tools\stop-all.ps1`, then `node build/tools/lock.mjs release MV1`,
then `node build/tools/lock.mjs status` (must say FREE).

## 5. Report (in your reply, at most 25 lines; the main session saves it)
Facts only: the three `Test-Path` answers (and the names inside the destination if it exists); the shortcut result; for each of
2a-2f "applied" or the exact error; the checks as `name · number printed · exit code`; the key probe lines; the last 6 lines of
stop-all's output; the lock status. No opinions.

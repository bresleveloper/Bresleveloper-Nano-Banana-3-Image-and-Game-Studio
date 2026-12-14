# MV4 — move the studio by copy, verify, then remove the old contents (Haiku: run exactly this)

SRC = `C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio`
DST = `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio`

Used because the plain rename of MV2 failed (something holds the folder). Ariel, 14 Dec: "move everything of the studio here
C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio". The copy must be proven identical, file by file, before anything is removed.
Read `build/jobs/COMMON.md` (rules, the lock). Your job name for the lock is `MV4`. Never open, print or copy any `.env`. No paid call.
The move is the one thing allowed to relocate the frozen folders (`_v1\`, `reference\`, `app/vendor/`, `app/fonts/`, `logs\`,
`build/baseline-14dec/`); their bytes must stay identical, and the hash comparison proves it.
If any step fails: do not improvise, do not retry by hand, write down the exact output and report.

## 1. Gate (no file is changed here)
1. `node build/tools/lock.mjs take MV4`, then `powershell -NoProfile -ExecutionPolicy Bypass -File build\tools\stop-all.ps1`, then
   `node build/tools/lock.mjs release MV4`, then `node build/tools/lock.mjs status` must say FREE (the lock folder is part of the
   tree; it must be gone before the inventory).
2. `Test-Path 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio'`: if True, it must be an empty folder
   (`@(Get-ChildItem -LiteralPath ... -Force).Count` is 0). If it holds anything: stop and report its names.

## 2. Block C — copy and compare: ONE PowerShell command (copy the whole block; do not split it)
```
$ErrorActionPreference = 'Stop'
$src  = 'C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio'
$dst  = 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio'
$work = Join-Path $env:TEMP 'nb3-move'
function Get-Inventory([string]$root, [string]$out) {
  $r = (Get-Item -LiteralPath $root).FullName.TrimEnd('\')
  $rows = New-Object System.Collections.Generic.List[string]
  $files = @(Get-ChildItem -LiteralPath $r -Recurse -Force -File)
  $dirs  = @(Get-ChildItem -LiteralPath $r -Recurse -Force -Directory)
  $bytes = 0
  foreach ($f in $files) {
    $hash = (Get-FileHash -LiteralPath $f.FullName -Algorithm SHA256).Hash
    $rows.Add('F|' + $f.FullName.Substring($r.Length + 1) + '|' + $f.Length + '|' + $f.LastWriteTimeUtc.Ticks + '|' + $hash)
    $bytes += $f.Length
  }
  foreach ($d in $dirs) { $rows.Add('D|' + $d.FullName.Substring($r.Length + 1)) }
  Set-Content -LiteralPath $out -Value @($rows | Sort-Object) -Encoding UTF8
  return ('files=' + $files.Count + ' dirs=' + $dirs.Count + ' bytes=' + $bytes)
}
[Environment]::CurrentDirectory = 'C:\Users\Ariel\source\GENERAL'
Set-Location -LiteralPath 'C:\Users\Ariel\source\GENERAL'
New-Item -ItemType Directory -Force -Path $work | Out-Null
$before = Join-Path $work 'before-copy.txt'
$after  = Join-Path $work 'after-copy.txt'
'BEFORE ' + (Get-Inventory $src $before)
if (Test-Path -LiteralPath $dst) {
  if (@(Get-ChildItem -LiteralPath $dst -Force).Count -ne 0) { throw 'STOP: the destination exists and is not empty' }
}
robocopy $src $dst /E /COPY:DAT /DCOPY:DAT /R:2 /W:2 /NFL /NDL /NJH /NJS /NP
$rc = $LASTEXITCODE
'robocopy exit code ' + $rc + ' (0 to 7 = copied; 8 or more = some file failed)'
if ($rc -ge 8) { throw 'STOP: robocopy reported failures' }
'AFTER  ' + (Get-Inventory $dst $after)
$diff = @(Compare-Object (Get-Content -LiteralPath $before) (Get-Content -LiteralPath $after))
if ($diff.Count -eq 0) { 'IDENTICAL: every file (name, size, write time, SHA-256) and every folder' }
else { 'DIFFERENT: ' + $diff.Count + ' lines'; ($diff | Select-Object -First 20 | Out-String) }
```
Print the whole output into your report. If it did not print `IDENTICAL`: go no further, remove nothing, report the exact text.

## 3. Block D — remove the old contents: ONE PowerShell command, only if Block C printed `IDENTICAL`
```
$ErrorActionPreference = 'Continue'
$src = 'C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio'
[Environment]::CurrentDirectory = 'C:\Users\Ariel\source\GENERAL'
Set-Location -LiteralPath 'C:\Users\Ariel\source\GENERAL'
if ($src -ne 'C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio') { throw 'wrong folder' }
foreach ($c in @(Get-ChildItem -LiteralPath $src -Force)) {
  try { Remove-Item -LiteralPath $c.FullName -Recurse -Force -ErrorAction Stop }
  catch { 'could not remove ' + $c.Name + ': ' + $_.Exception.Message }
}
try { Remove-Item -LiteralPath $src -Force -ErrorAction Stop; 'old folder removed' }
catch { 'old folder left: ' + $_.Exception.Message }
if (Test-Path -LiteralPath $src) { 'items still inside the old folder: ' + @(Get-ChildItem -LiteralPath $src -Recurse -Force -ErrorAction SilentlyContinue).Count; (Get-ChildItem -LiteralPath $src -Recurse -Force -ErrorAction SilentlyContinue | Select-Object -First 20 -ExpandProperty FullName) }
else { 'the old folder is gone' }
```
Print the whole output into your report.

## 4. After (in the new folder)
Every command starts with `Set-Location -LiteralPath 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio'` and uses paths relative to it.
1. `node build/tools/lock.mjs take MV4`.
2. `node build/tools/syntax-check.mjs` — must print `files checked: 49, failures: 0`.
3. The key probe (the server answers yes/no words only; it never prints the key). `$root = (Get-Location).Path`:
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
   Expected: `openrouter=True gemini=False`, `GET / -> 200`.
4. `powershell -NoProfile -ExecutionPolicy Bypass -File build\tools\stop-all.ps1` (its last lines print the money log, expected 14 lines
   and $0.5878, and `exports\`, expected 0 files).
5. `node build/tools/lock.mjs release MV4`, then `node build/tools/lock.mjs status` (FREE).
6. Facts: the names at the top level of the new folder (`Get-ChildItem -Force | Select-Object -ExpandProperty Name`);
   `Test-Path 'C:\Users\Ariel\source\GENERAL\Claude Movies\CLAUDE.md'` (must be True: the parent project is untouched);
   `Test-Path 'C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio'` (True or False, say which).

## 5. Report (in your reply, at most 30 lines; the main session saves it)
Facts only: the whole output of Block C and Block D; the gate results; the syntax-check line; the key probe lines; the last 8 lines
of stop-all; the lock status; the facts of 4.6. No opinions.

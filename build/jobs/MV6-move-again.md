# MV6 — move the whole studio folder, second try (Haiku: run exactly this)

SRC = `C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio`
DST = `C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio`

Ariel, 14 Dec: "move everything of the studio here C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio".
Why MV2 failed: every PowerShell call runs inside a `cmd.exe` whose working folder was SRC, and a folder that is some process's
working folder cannot be renamed. The main session has since moved the session's folder to `Claude Movies`, so your shell now
starts in `C:\Users\Ariel\source\GENERAL\Claude Movies`, NOT in SRC. Paths in `build/jobs/COMMON.md` are relative to SRC: until the
move is done, start every command with `Set-Location -LiteralPath 'C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio'`.
MV1 already fixed the code. You move the folder whole, then prove that nothing was lost or changed.
Read `build/jobs/COMMON.md` (rules, the lock). Your job name for the lock is `MV6`. Never open, print or copy any `.env`. No paid call.
The move is the one thing allowed to relocate the frozen folders (`_v1\`, `reference\`, `app/vendor/`, `app/fonts/`, `logs\`,
`build/baseline-14dec/`); their bytes must stay identical, and the hash comparison in step 2 proves it.
If any step fails: do not improvise, do not retry more than the job says, write down the exact output and report.

## 0. Where does your shell start? (PowerShell; change nothing)
```
(Get-Location).Path
Test-Path -LiteralPath 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio'
```
The first line must print `C:\Users\Ariel\source\GENERAL\Claude Movies`; the second should print False. If the first line prints the
studio folder (`...\nb3-studio`): stop here and report both lines. If the second prints True, list the names inside it
(`Get-ChildItem -LiteralPath 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio' -Force | Select-Object -ExpandProperty Name`) and go on only if there are none.

## 1. Gate (no file is changed here; each command starts with the Set-Location above)
1. `node build/tools/lock.mjs take MV6`.
2. `powershell -NoProfile -ExecutionPolicy Bypass -File build\tools\stop-all.ps1` (stops every studio server and hidden Chrome).
3. `node build/tools/lock.mjs release MV6` (the lock folder is part of the tree; it must be gone before the inventory), then
   `node build/tools/lock.mjs status` must say FREE.

## 2. The move — ONE PowerShell command (copy the whole block; do not split it; do not run anything else in between)
It takes an inventory of every file (size, write time, SHA-256) and every folder, renames SRC to DST, takes the inventory again and compares.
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
$before = Join-Path $work 'before.txt'
$after  = Join-Path $work 'after.txt'
'BEFORE ' + (Get-Inventory $src $before)
if (Test-Path -LiteralPath $dst) {
  if (@(Get-ChildItem -LiteralPath $dst -Force).Count -ne 0) { throw 'STOP: the destination exists and is not empty' }
  Remove-Item -LiteralPath $dst -Confirm:$false
  'the destination was an empty folder; removed so the rename can take its name'
}
$err = $null
foreach ($try in 1..3) {
  try { Move-Item -LiteralPath $src -Destination $dst -ErrorAction Stop; $err = $null; break }
  catch { $err = $_.Exception.Message; Start-Sleep -Seconds 3 }
}
if ($err) {
  'MOVE FAILED: ' + $err
  'source still there: ' + (Test-Path -LiteralPath $src) + ' | destination there: ' + (Test-Path -LiteralPath $dst)
} else {
  'AFTER  ' + (Get-Inventory $dst $after)
  $diff = @(Compare-Object (Get-Content -LiteralPath $before) (Get-Content -LiteralPath $after))
  if ($diff.Count -eq 0) { 'IDENTICAL: every file (name, size, write time, SHA-256) and every folder' }
  else { 'DIFFERENT: ' + $diff.Count + ' lines'; ($diff | Select-Object -First 20 | Out-String) }
  'source gone: ' + (-not (Test-Path -LiteralPath $src)) + ' | destination there: ' + (Test-Path -LiteralPath $dst)
}
```
- Print the whole output into your report.
- If it printed `MOVE FAILED`, `DIFFERENT` or a `STOP:` error: go no further. Do not copy, delete or retry by hand. Report the exact text.

## 3. After the move (only if step 2 printed `IDENTICAL` and `source gone: True`)
The old folder no longer exists. **Every command starts with**
`Set-Location -LiteralPath 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio'` and uses paths relative to that folder.
1. `node build/tools/lock.mjs take MV6`.
2. `node build/tools/syntax-check.mjs` — must print `files checked: 49, failures: 0`.
3. The key probe (the server answers with yes/no words only; it never prints the key). `$root = (Get-Location).Path`:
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
   Expected: `openrouter=True gemini=False`, `GET / -> 200`. (`openrouter=True` is the proof that the key file is found from the new folder.)
4. `powershell -NoProfile -ExecutionPolicy Bypass -File build\tools\stop-all.ps1`; its last lines print the money log and
   `exports\` (expected: 14 lines, $0.5878; 0 files).
5. `node build/tools/lock.mjs release MV6`, then `node build/tools/lock.mjs status` (FREE).
6. Facts: the names at the top level of the new folder (`Get-ChildItem -Force | Select-Object -ExpandProperty Name`);
   `Test-Path 'C:\Users\Ariel\source\GENERAL\Claude Movies\CLAUDE.md'` (must be True: the parent project is untouched);
   `Test-Path 'C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio'` (must be False).

## 4. Report (in your reply, at most 25 lines; the main session saves it)
Facts only: the two lines of step 0; the gate results; the output of step 2 whole (BEFORE / AFTER / IDENTICAL or the differences /
source gone); the syntax-check line; the key probe lines; the last 8 lines of stop-all; the lock status; the facts of 3.6. No opinions.

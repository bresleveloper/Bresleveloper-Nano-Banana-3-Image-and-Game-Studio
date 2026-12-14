# NB3 Studio - stop what the build workers left running, and write down what is on disk.
#
# Run:  powershell -NoProfile -ExecutionPolicy Bypass -File "<...>\nb3-studio\build\tools\stop-all.ps1"
#
# It kills ONLY:
#   - node.exe / python.exe that LISTEN on a studio port (4577-4590);
#   - node.exe whose command line names this studio's folder or one of its check scripts;
#   - chrome.exe started by build\tools\cdp.mjs (its profile folder starts with "nb3-cdp-").
# It never kills by program name alone. The result goes to build\reports\STOP-STATE.txt and to the screen.

$ErrorActionPreference = 'Continue'
$root = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$outFile = Join-Path $root 'build\reports\STOP-STATE.txt'
$L = New-Object System.Collections.Generic.List[string]
function Say([string]$s) { $L.Add($s) }
function Short($s, [int]$n) {
  if ($null -eq $s) { return '' }
  $t = [string]$s
  if ($t.Length -gt $n) { return $t.Substring(0, $n) + '...' }
  return $t
}
function StudioListeners {
  try {
    return @(Get-NetTCPConnection -State Listen -ErrorAction Stop | Where-Object { $_.LocalPort -ge 4577 -and $_.LocalPort -le 4590 })
  } catch { return @() }
}

Say ('NB3 Studio - state at the stop. Written ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
Say ''
Say '== 1. Processes =='
$all = @(Get-CimInstance Win32_Process -ErrorAction SilentlyContinue)
$byId = @{}
foreach ($p in $all) { $byId[[int]$p.ProcessId] = $p }
$kill = @{}

# a) whatever listens on the studio's ports
foreach ($c in (StudioListeners)) {
  $procId = [int]$c.OwningProcess
  $p = $byId[$procId]
  $name = ''
  $cl = ''
  if ($p) { $name = [string]$p.Name; $cl = [string]$p.CommandLine }
  Say ('  port ' + $c.LocalPort + ' -> pid ' + $procId + ' ' + $name + '  ' + (Short $cl 150))
  if ($name -eq 'node.exe' -or $name -eq 'python.exe') { $kill[$procId] = ('listens on port ' + $c.LocalPort) }
}

# b) node processes that run this studio's scripts
$scriptRx = 'build[\\/]+(checks|tools)[\\/]+(F0|H1|S[1-6]|P1|Q1|QA|SMOKE|CDP|static|shot|probe)'
$notOurs  = '(?i)\\\.claude\\|claude-code|anthropic-ai|modelcontextprotocol|playwright'
foreach ($p in $all) {
  if ($p.Name -ne 'node.exe') { continue }
  $cl = [string]$p.CommandLine
  if ($cl -match $notOurs) { continue }
  if ($cl -match 'nb3-studio' -or $cl -match $scriptRx) {
    $procId = [int]$p.ProcessId
    if (-not $kill.ContainsKey($procId)) { $kill[$procId] = 'studio script' }
  }
}

# c) the hidden Chromes of build\tools\cdp.mjs
foreach ($p in $all) {
  if ($p.Name -ne 'chrome.exe') { continue }
  if (([string]$p.CommandLine) -match 'nb3-cdp-') { $kill[[int]$p.ProcessId] = 'hidden Chrome of cdp.mjs' }
}

if ($kill.Count -eq 0) { Say '  nothing to stop.' }
foreach ($k in @($kill.Keys)) {
  $p = $byId[$k]
  $line = '  pid ' + $k + ' ' + $p.Name + ' (' + $kill[$k] + ')  ' + (Short $p.CommandLine 120)
  try {
    Stop-Process -Id $k -Force -ErrorAction Stop
    Say ($line + '  -> stopped')
  } catch {
    Say ($line + '  -> ' + $_.Exception.Message)
  }
}
Start-Sleep -Seconds 2
$left = @(StudioListeners)
Say ('  listeners left on ports 4577-4590: ' + $left.Count)
$chromeLeft = @(Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" -ErrorAction SilentlyContinue | Where-Object { ([string]$_.CommandLine) -match 'nb3-cdp-' })
Say ('  hidden Chromes left: ' + $chromeLeft.Count)

Say ''
Say '== 2. Product files written after the last green regression =='
$cutFile = Join-Path $root 'build\reports\SMOKE.md'
$cut = (Get-Item $cutFile).LastWriteTime
Say ('  cut line = last write of build\reports\SMOKE.md = ' + $cut.ToString('yyyy-MM-dd HH:mm:ss'))
Say '  (everything below was written by the two interrupted build rounds)'
$changed = @()
$appDir = Join-Path $root 'app'
$changed += @(Get-ChildItem $appDir -Recurse -File | Where-Object { $_.LastWriteTime -gt $cut -and $_.FullName -notmatch '\\vendor\\' })
foreach ($w in @('server.js', 'start-studio.bat', 'README.md')) {
  $f = Get-Item (Join-Path $root $w) -ErrorAction SilentlyContinue
  if ($f -and $f.LastWriteTime -gt $cut) { $changed += $f }
}
foreach ($f in ($changed | Sort-Object LastWriteTime)) {
  Say ('  ' + $f.LastWriteTime.ToString('HH:mm:ss') + '  ' + $f.FullName.Substring($root.Length + 1) + '  ' + $f.Length + ' bytes')
}
if ($changed.Count -eq 0) { Say '  none.' }

Say ''
Say '== 3. Check scripts and reports written after the cut =='
$chk = @(Get-ChildItem (Join-Path $root 'build\checks') -File -Filter *.mjs | Where-Object { $_.LastWriteTime -gt $cut })
$chk += @(Get-ChildItem (Join-Path $root 'build\reports') -File | Where-Object { $_.LastWriteTime -gt $cut -and $_.Name -ne 'STOP-STATE.txt' })
foreach ($f in ($chk | Sort-Object LastWriteTime)) {
  Say ('  ' + $f.LastWriteTime.ToString('HH:mm:ss') + '  ' + $f.FullName.Substring($root.Length + 1))
}
if ($chk.Count -eq 0) { Say '  none.' }

Say ''
Say '== 4. Syntax check =='
$tmp = Join-Path $env:TEMP ('nb3-syntax-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
New-Item -ItemType Directory -Force $tmp | Out-Null
$js = @(Get-ChildItem (Join-Path $root 'app\js') -Recurse -File -Filter *.js | Where-Object { $_.FullName -notmatch '\\vendor\\' })
$js += @(Get-ChildItem (Join-Path $root 'app\dev') -File -Filter *.js)
$bad = 0
$i = 0
foreach ($f in $js) {
  $i++
  # the app files are ES modules: check a copy named .mjs so node reads it as a module
  $copy = Join-Path $tmp ("f$i.mjs")
  Copy-Item $f.FullName $copy
  $res = & node --check $copy 2>&1
  if ($LASTEXITCODE -ne 0) {
    $bad++
    Say ('  FAIL ' + $f.FullName.Substring($root.Length + 1))
    foreach ($r in @($res | Select-Object -First 6)) { Say ('       ' + [string]$r) }
  }
}
$res = & node --check (Join-Path $root 'server.js') 2>&1
if ($LASTEXITCODE -ne 0) {
  $bad++
  Say '  FAIL server.js'
  foreach ($r in @($res | Select-Object -First 6)) { Say ('       ' + [string]$r) }
}
Remove-Item -Recurse -Force $tmp -ErrorAction SilentlyContinue
Say ('  files checked: ' + ($js.Count + 1) + ', failures: ' + $bad)

Say ''
Say '== 5. Money log and exports =='
$log = Join-Path $root 'logs\calls.jsonl'
if (Test-Path $log) {
  $rows = @(Get-Content $log | Where-Object { $_.Trim() -ne '' })
  $sum = 0.0
  foreach ($r in $rows) {
    try { $o = $r | ConvertFrom-Json; if ($o.cost) { $sum += [double]$o.cost } } catch { }
  }
  Say ('  logs\calls.jsonl: ' + $rows.Count + ' lines, total $' + ([math]::Round($sum, 4)) + '  (expected: 14 lines, $0.5878)')
} else {
  Say '  logs\calls.jsonl is missing.'
}
$exp = @(Get-ChildItem (Join-Path $root 'exports') -File -ErrorAction SilentlyContinue)
Say ('  exports\: ' + $exp.Count + ' files (expected: 0)')

$L | Set-Content -Path $outFile -Encoding utf8
$L | ForEach-Object { Write-Output $_ }

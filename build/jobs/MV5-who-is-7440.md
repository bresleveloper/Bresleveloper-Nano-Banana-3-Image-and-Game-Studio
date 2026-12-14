# MV5 — what is the `cmd` process that has the studio folder as its working folder? (Haiku: run exactly this; read-only)

MV3 found two processes whose working folder is `C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio\`: a `cmd` (pid 7440) and
the PowerShell shell that ran MV3. Find out what the `cmd` is, how old it is, and who started it. You stop and change nothing.
Never open, print or copy any `.env`. No lock is needed.

## 1. Run this ONE PowerShell command, exactly as written
```
$all = @(Get-CimInstance Win32_Process)
$by = @{}
foreach ($p in $all) { $by[[int]$p.ProcessId] = $p }
function Show([int]$id) {
  $p = $by[$id]
  if (-not $p) { 'pid ' + $id + ': not running'; return }
  $cl = [string]$p.CommandLine
  if ($cl.Length -gt 220) { $cl = $cl.Substring(0, 220) + '...' }
  'pid ' + $p.ProcessId + ' ' + $p.Name + ' parent=' + $p.ParentProcessId + ' started=' + $p.CreationDate.ToString('yyyy-MM-dd HH:mm:ss') + ' cmd=' + $cl
}
'now = ' + (Get-Date).ToString('yyyy-MM-dd HH:mm:ss')
'--- 7440 and its parent chain'
$id = 7440; $n = 0
while ($id -and $n -lt 8) { Show $id; $p = $by[[int]$id]; if (-not $p) { break }; $id = [int]$p.ParentProcessId; $n++ }
'--- this shell and its parent chain'
$id = $PID; $n = 0
while ($id -and $n -lt 8) { Show $id; $p = $by[[int]$id]; if (-not $p) { break }; $id = [int]$p.ParentProcessId; $n++ }
'--- children of 7440'
$kids = @($all | Where-Object { $_.ParentProcessId -eq 7440 })
if ($kids.Count -eq 0) { 'none' } else { foreach ($k in $kids) { Show ([int]$k.ProcessId) } }
'--- the cmd, node and bash processes that were started in the last 3 hours (pid, name, parent, started)'
$since = (Get-Date).AddHours(-3)
$all | Where-Object { $_.Name -match '^(cmd|node|bash)\.exe$' -and $_.CreationDate -gt $since } | Sort-Object CreationDate | ForEach-Object { '' + $_.ProcessId + ' ' + $_.Name + ' parent=' + $_.ParentProcessId + ' started=' + $_.CreationDate.ToString('HH:mm:ss') }
```

## 2. Report (in your reply, at most 40 lines)
The whole output of section 1. Facts only. Do not stop, kill or change any process.

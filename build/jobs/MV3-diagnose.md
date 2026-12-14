# MV3 — who holds the studio folder? (Haiku: run exactly this; read-only, it changes nothing)

Job MV2 could not rename `C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio`: "The process cannot access the file because
it is being used by another process." Something has the folder (as its working folder) or a file inside it open. Find out what.

Project root = `C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio` (your working folder). Never open, print or copy any `.env`.
You rename, copy, delete and stop nothing. No lock is needed: nothing here starts a server or a browser.

## 1. Run this ONE PowerShell command, exactly as written
(Keep the line that holds only `'@` at the very start of its line: PowerShell needs that.)
```
$ErrorActionPreference = 'Continue'
$studio = 'C:\Users\Ariel\source\GENERAL\Claude Movies\nb3-studio'
$general = 'C:\Users\Ariel\source\GENERAL'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class ProcCwd {
  [DllImport("kernel32.dll", SetLastError = true)] static extern IntPtr OpenProcess(uint access, bool inherit, int pid);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", SetLastError = true)] static extern bool ReadProcessMemory(IntPtr h, IntPtr addr, byte[] buf, IntPtr size, out IntPtr read);
  [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr h, int cls, byte[] info, int len, out int ret);
  public static string Get(int pid) {
    IntPtr h = OpenProcess(0x0410, false, pid);
    if (h == IntPtr.Zero) return null;
    try {
      byte[] pbi = new byte[48];
      int ret;
      if (NtQueryInformationProcess(h, 0, pbi, pbi.Length, out ret) != 0) return null;
      long peb = BitConverter.ToInt64(pbi, 8);
      if (peb == 0) return null;
      byte[] b8 = new byte[8];
      IntPtr rd;
      if (!ReadProcessMemory(h, new IntPtr(peb + 0x20), b8, (IntPtr)8, out rd)) return null;
      long pp = BitConverter.ToInt64(b8, 0);
      if (pp == 0) return null;
      byte[] us = new byte[16];
      if (!ReadProcessMemory(h, new IntPtr(pp + 0x38), us, (IntPtr)16, out rd)) return null;
      int len = BitConverter.ToUInt16(us, 0);
      long buf = BitConverter.ToInt64(us, 8);
      if (len == 0 || len > 4096 || buf == 0) return null;
      byte[] sb = new byte[len];
      if (!ReadProcessMemory(h, new IntPtr(buf), sb, (IntPtr)len, out rd)) return null;
      return Encoding.Unicode.GetString(sb);
    } finally { CloseHandle(h); }
  }
}
'@
'--- 1. processes whose working folder is inside GENERAL: pid, name, folder'
foreach ($p in Get-Process) {
  $cwd = $null
  try { $cwd = [ProcCwd]::Get($p.Id) } catch { }
  if ($cwd -and $cwd.StartsWith($general, [StringComparison]::OrdinalIgnoreCase)) {
    $mark = ''
    if ($p.Id -eq $PID) { $mark = '  (this shell)' }
    ('' + $p.Id + ' ' + $p.ProcessName + '  ' + $cwd + $mark)
  }
}
'--- 2. files inside the studio that cannot be opened with sharing off (someone has them open)'
$locked = 0
foreach ($f in Get-ChildItem -LiteralPath $studio -Recurse -Force -File) {
  try { $fs = [System.IO.File]::Open($f.FullName, 'Open', 'Read', 'None'); $fs.Close() }
  catch { $locked++; $f.FullName.Substring($studio.Length + 1) + '  <- ' + $_.Exception.Message }
}
'locked files: ' + $locked
'--- 3. Explorer windows that show a folder inside Claude Movies or the studio'
try { foreach ($w in (New-Object -ComObject Shell.Application).Windows()) { $u = [string]$w.LocationURL; if ($u -like '*Claude%20Movies*' -or $u -like '*nb3-studio*' -or $u -like '*Nano%20Banana*') { $u } } } catch { 'could not list Explorer windows: ' + $_.Exception.Message }
'--- 4. program windows whose title names the studio or Claude Movies'
Get-Process | Where-Object { $_.MainWindowTitle -and ($_.MainWindowTitle -match 'nb3|Nano Banana|Claude Movies|HANDOFF|PLAN\.md') } | ForEach-Object { '' + $_.Id + ' ' + $_.ProcessName + '  ' + $_.MainWindowTitle }
'--- done'
```
If `Add-Type` prints a compile error: copy the error text into the report and stop (do not try to fix the code).

## 2. Two more facts (PowerShell)
- `Get-Process | Where-Object { $_.ProcessName -match '^(node|claude|bash|powershell|pwsh|cmd|Code|explorer|WindowsTerminal|conhost)$' } | Group-Object ProcessName | ForEach-Object { $_.Name + ' x' + $_.Count }`
- `Test-Path 'C:\Users\Ariel\source\GENERAL\Nano Banana 3 Studio'` (the empty destination was removed by MV2; say whether it exists now).

## 3. Report (in your reply, at most 40 lines; the main session saves it)
The whole output of section 1 (cut lines longer than 200 characters), then the two facts of section 2. Facts only, no guesses
about which process is the cause.

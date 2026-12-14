// Which headless flag lets requestAnimationFrame loops run before the DOM dump?
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const exe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const url = 'http://127.0.0.1:4578/dev/webgl-probe.html';
const variants = {
  A_virtual: ['--virtual-time-budget=4000'],
  B_timeout: ['--timeout=4000'],
  C_both: ['--virtual-time-budget=4000', '--timeout=4000'],
  D_virtual_allstages: ['--virtual-time-budget=4000', '--run-all-compositor-stages-before-draw'],
};
for (const [name, extra] of Object.entries(variants)) {
  const profile = mkdtempSync(join(tmpdir(), 'nb3-probe-'));
  const t0 = Date.now();
  const r = spawnSync(exe, ['--headless=new', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
    '--force-device-scale-factor=1', `--user-data-dir=${profile}`, '--window-size=800,600', ...extra, '--dump-dom', url],
    { windowsHide: true, encoding: 'utf8', timeout: 60000, maxBuffer: 64 * 1024 * 1024 });
  try { rmSync(profile, { recursive: true, force: true }); } catch {}
  const m = /<body[^>]*>/.exec(r.stdout || '');
  console.log(name, (Date.now() - t0) + 'ms', m ? m[0] : 'NO_BODY status=' + r.status + ' err=' + String(r.stderr || '').slice(0, 200));
}

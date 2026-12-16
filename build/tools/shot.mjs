// Headless-browser checks without any npm package.
//   node shot.mjs png <url> <out.png> [width] [height] [budgetMs]
//   node shot.mjs dom <url> [budgetMs]     -> prints the DOM after the page settles
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const candidates = [
  process.env.NB3_BROWSER,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome',
].filter(Boolean);
const exe = candidates.find((p) => existsSync(p));
if (!exe) { console.error('NO_BROWSER'); process.exit(2); }

const [mode, url, a3, a4, a5, a6] = process.argv.slice(2);
const profile = mkdtempSync(join(tmpdir(), 'nb3-shot-'));
const common = ['--headless=new', ...(process.platform === 'linux' ? ['--no-sandbox'] : []), '--no-first-run', '--no-default-browser-check', '--disable-extensions',
  '--hide-scrollbars', '--mute-audio', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader',
  '--force-device-scale-factor=1', `--user-data-dir=${profile}`];
let args;
if (mode === 'png') {
  const out = resolve(a3); const w = Number(a4 || 1440); const h = Number(a5 || 900); const budget = Number(a6 || 6000);
  args = [...common, `--window-size=${w},${h}`, `--virtual-time-budget=${budget}`, `--timeout=${budget}`, `--screenshot=${out}`, url];
} else if (mode === 'dom') {
  const budget = Number(a3 || 6000);
  args = [...common, '--window-size=1440,900', `--virtual-time-budget=${budget}`, `--timeout=${budget}`, '--dump-dom', url];
} else { console.error('usage: shot.mjs png|dom ...'); process.exit(2); }

const r = spawnSync(exe, args, { windowsHide: true, encoding: 'utf8', timeout: 120000, maxBuffer: 64 * 1024 * 1024 });
try { rmSync(profile, { recursive: true, force: true }); } catch {}
if (mode === 'dom') process.stdout.write(r.stdout || '');
else console.log(existsSync(resolve(a3)) ? 'SHOT_OK ' + resolve(a3) : 'SHOT_FAIL ' + (r.stderr || '').slice(0, 400));
process.exit(0);

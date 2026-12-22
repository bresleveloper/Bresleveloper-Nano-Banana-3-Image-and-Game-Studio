// S6-app.mjs — one smoke test of the REAL studio (index.html, main.js, ctx.actions) after video was removed (V0.1,
// decision 4; until then this file recorded videos through actions.exportVideo): with the 13-layer fixture on the table
// at a three-quarter view the studio has no video action and serves no js/video.js; opened again flat and straight-on it
// stays so, no file is made in exports/ and the console stays clean.
//   node build/checks/S6-app.mjs
// Starts its own server on port 4580 (hidden, stopped in `finally`) and a hidden Chrome (build/tools/cdp.mjs).
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';
import { openFixture } from './fixture-lib.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const EXPORTS = join(ROOT, 'exports');
const PORT = 4580;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (label, pass, got) => {
  if (!pass) failures++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}: ${got}`);
};

const before = existsSync(EXPORTS) ? new Set(readdirSync(EXPORTS)) : new Set();
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, stdio: 'ignore' });
let browser = null;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`${BASE}/api/status`)).ok) break; } catch { /* not up yet */ }
    await sleep(100);
  }
  browser = await launch({ width: 1280, height: 800 });
  await openFixture(browser, `${BASE}/index.html?demo=1&nointro=1&stretch=0.3&rot=-14,-38,0`);
  await browser.waitFor('window.__nb3 && window.__nb3.store.state.doc && window.__nb3.stage.debugState().ready', 60000, 200);
  const layers = await browser.eval('window.__nb3.store.state.doc.layers.length');
  console.log(`studio open with the fixture: ${layers} layers`);

  const video = JSON.parse(await browser.eval('JSON.stringify({ exportVideo: typeof window.__nb3.actions.exportVideo, showVideo: typeof window.__nb3.actions.showVideo })'));
  check('actions.exportVideo is undefined', video.exportVideo === 'undefined', video.exportVideo);
  check('actions.showVideo is undefined', video.showVideo === 'undefined', video.showVideo);
  const gone = (await fetch(`${BASE}/js/video.js`)).status; // asked from Node: a 404 in the page would be a console error
  check('js/video.js answers 404', gone === 404, String(gone));

  // the same studio, opened again flat and straight-on
  await openFixture(browser, `${BASE}/index.html?demo=1&nointro=1&stretch=0&rot=0,0,0`);
  await browser.waitFor('window.__nb3 && window.__nb3.store.state.doc && window.__nb3.stage.debugState().ready', 60000, 200);
  const flat = JSON.parse(await browser.eval('JSON.stringify({ stretch: window.__nb3.stage.debugState().stretch, quat: window.__nb3.stage.debugState().quat })'));
  check('studio reopened flat and straight-on', flat.stretch === 0 && Math.abs(Math.abs(flat.quat[3]) - 1) < 1e-9, JSON.stringify(flat));
  const stray = existsSync(EXPORTS) ? readdirSync(EXPORTS).filter((f) => !before.has(f)) : [];
  check('no file in exports/ that was not there at the start', stray.length === 0, stray.join(', ') || 'none');
  const errors = browser.errors;
  check('zero console errors', errors.length === 0, `${errors.length}${errors.length ? ' ' + JSON.stringify(errors.slice(0, 3)) : ''}`);
} catch (e) {
  check('the check ran to the end', false, String((e && e.stack) || e).slice(0, 500));
} finally {
  if (browser) await browser.close();
  try { server.kill(); } catch { /* gone */ }
  console.log(`FAILURES: ${failures}`);
}
process.exit(failures ? 1 : 0);

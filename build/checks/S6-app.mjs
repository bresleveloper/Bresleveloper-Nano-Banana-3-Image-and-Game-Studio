// S6-app.mjs — one smoke test of js/video.js through the REAL studio (index.html, main.js, actions.exportVideo),
// not through my harness: records a 1 s turntable and a 1 s openTurn, stops a third run after frame 10, then records a 1 s open
// and a 1 s openTurn again from a flat, straight-on live view (where they open to the three-quarter view).
//   node build/checks/S6-app.mjs
// Starts its own server on port 4580 (hidden, stopped in `finally`) and a hidden Chrome (build/tools/cdp.mjs);
// deletes the videos it made from exports/.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const EXPORTS = join(ROOT, 'exports');
const PORT = 4580;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;
const check = (label, pass, got) => {
  if (!pass) failures++;
  console.log(`${pass ? 'PASS' : 'FAIL'}  ${label}: ${got}`);
};
const probe = (file) => {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_read_frames,r_frame_rate,pix_fmt', '-of', 'json', file], { windowsHide: true, encoding: 'utf8' });
  return JSON.parse(r.stdout).streams[0];
};

const before = existsSync(EXPORTS) ? new Set(readdirSync(EXPORTS)) : new Set();
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, stdio: 'ignore' });
let browser = null;
const made = [];
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/api/status`)).ok) break; } catch { /* not up yet */ }
    await sleep(100);
  }
  browser = await launch({ width: 1280, height: 800 });
  await browser.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&nointro=1&stretch=0.3&rot=-14,-38,0`, { timeout: 30000 });
  await browser.waitFor('window.__nb3 && window.__nb3.store.state.doc && window.__nb3.stage.debugState().ready', 60000, 200);
  const layers = await browser.eval('window.__nb3.store.state.doc.layers.length');
  console.log(`studio open with the demo: ${layers} layers`);

  const recordThrough = async (label, move, w, h) => {
    const quatBefore = await browser.eval('JSON.stringify(window.__nb3.stage.debugState().quat)');
    const out = JSON.parse(await browser.eval(`(async () => {
      const events = [];
      try {
        const res = await window.__nb3.actions.exportVideo({ move: ${JSON.stringify(move)}, seconds: 1, size: { w: ${w}, h: ${h} }, onProgress: (e) => events.push(e) });
        return JSON.stringify({ res, n: events.length, last: events[events.length - 1] });
      } catch (err) { return JSON.stringify({ error: err.message }); }
    })()`));
    check(`${label}: exportVideo resolves with { url, file }`, Boolean(out.res && out.res.file && out.res.url), JSON.stringify(out).slice(0, 220));
    if (out.res && out.res.file) {
      made.push(out.res.file);
      const p = probe(out.res.file);
      check(`${label}: 30 frames, 30 fps, ${w}x${h}, yuv420p`, p.nb_read_frames === '30' && p.r_frame_rate === '30/1' && p.width === w && p.height === h && p.pix_fmt === 'yuv420p', JSON.stringify(p));
      check(`${label}: progress reported every frame, last {frame: 30, total: 30}`, out.n === 30 && out.last && out.last.frame === 30 && out.last.total === 30, `${out.n} events, last ${JSON.stringify(out.last)}`);
    }
    const quatAfter = await browser.eval('JSON.stringify(window.__nb3.stage.debugState().quat)');
    check(`${label}: the live view is unchanged afterwards`, quatAfter === quatBefore, quatAfter);
  };

  for (const [move, w, h] of [['turntable', 320, 180], ['openTurn', 320, 180]]) await recordThrough(move, move, w, h);

  const stopped = JSON.parse(await browser.eval(`(async () => {
    const c = new AbortController();
    try {
      await window.__nb3.actions.exportVideo({ move: 'turntable', seconds: 1, size: { w: 320, h: 180 }, signal: c.signal, onProgress: (e) => { if (e.frame === 10) c.abort(); } });
      return JSON.stringify({ resolved: true });
    } catch (err) { return JSON.stringify({ error: err.message }); }
  })()`));
  check('aborted run rejects with "Stopped."', stopped.error === 'Stopped.', JSON.stringify(stopped));

  // the same studio, opened flat and straight-on: open and openTurn swing open to the three-quarter view
  await browser.goto(`http://127.0.0.1:${PORT}/index.html?demo=1&nointro=1&stretch=0&rot=0,0,0`, { timeout: 30000 });
  await browser.waitFor('window.__nb3 && window.__nb3.store.state.doc && window.__nb3.stage.debugState().ready', 60000, 200);
  const flat = JSON.parse(await browser.eval('JSON.stringify({ stretch: window.__nb3.stage.debugState().stretch, quat: window.__nb3.stage.debugState().quat })'));
  check('studio reopened flat and straight-on', flat.stretch === 0 && Math.abs(Math.abs(flat.quat[3]) - 1) < 1e-9, JSON.stringify(flat));
  for (const move of ['open', 'openTurn']) await recordThrough(`${move} from flat`, move, 320, 180);
  const stray = existsSync(EXPORTS) ? readdirSync(EXPORTS).filter((f) => !before.has(f) && !made.some((m) => m.endsWith(f))) : [];
  check('no extra file in exports/ after the stopped run', stray.length === 0, stray.join(', ') || 'none');
  const errors = browser.errors;
  check('zero console errors', errors.length === 0, `${errors.length}${errors.length ? ' ' + JSON.stringify(errors.slice(0, 3)) : ''}`);
} finally {
  if (browser) await browser.close();
  try { server.kill(); } catch { /* gone */ }
  for (const f of made) {
    try { rmSync(f, { force: true }); } catch { /* best effort */ }
  }
  const left = existsSync(EXPORTS) ? readdirSync(EXPORTS).filter((f) => !before.has(f)) : [];
  console.log(`exports/ files left that were not there at the start: ${left.length ? left.join(', ') : 'none'}`);
  console.log(`FAILURES: ${failures}`);
}
process.exit(failures ? 1 : 0);

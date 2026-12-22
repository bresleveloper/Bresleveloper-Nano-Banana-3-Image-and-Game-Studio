// Q1-lens.mjs - quick look: the 13-layer paper theatre (the checks' fixture) at four lens angles in three states. Free: no model call is made.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../tools/cdp.mjs';
import { openFixture } from './fixture-lib.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PORT = 4588;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FOVS = [12, 16, 22, 30];
const STATES = [
  ['fan', 'stretch=0.27&rot=-14,-38,0'],
  ['wall', 'stretch=1&rot=-14,-38,0'],
  ['fan60', 'stretch=0.6&rot=-8,-24,0'],
];

const server = spawn(process.execPath, ['server.js'], {
  cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, stdio: 'ignore',
});
let b = null;
try {
  let up = false;
  for (let i = 0; i < 40 && !up; i++) {
    try { up = (await fetch(`${BASE}/api/status`)).ok; } catch { /* not yet */ }
    if (!up) await sleep(250);
  }
  if (!up) throw new Error('server did not start on ' + PORT);

  b = await launch({ width: 1440, height: 900 });
  for (const [tag, q] of STATES) {
    for (const fov of FOVS) {
      await openFixture(b, `${BASE}/?demo=1&${q}&fov=${fov}`);
      await sleep(500);
      await b.screenshot(path.join(HERE, `Q1-lens-${tag}-${fov}.png`));
      console.log('shot', tag, fov);
    }
  }
  console.log('page errors:', JSON.stringify(b.errors));
  await b.close();
  b = null;

  const cell = (tag, fov) => `<figure><div class="crop"><img src="Q1-lens-${tag}-${fov}.png"></div><figcaption>${tag} - lens ${fov} deg</figcaption></figure>`;
  const html = `<!doctype html><meta charset="utf-8"><style>
body{margin:0;background:#1b1c1f;display:grid;grid-template-columns:repeat(4,558px);gap:8px;padding:8px;font:600 18px Arial,sans-serif;color:#fff}
figure{margin:0}.crop{width:1116px;height:832px;overflow:hidden;zoom:.5}.crop img{display:block;margin:-58px 0 0 -10px}
figcaption{padding:4px 2px 8px}</style>` + STATES.map(([tag]) => FOVS.map((f) => cell(tag, f)).join('')).join('');
  const gridFile = path.join(HERE, 'Q1-lens-grid.html');
  writeFileSync(gridFile, html);

  b = await launch({ width: 2280, height: 1400 });
  await b.goto(pathToFileURL(gridFile).href, {
    waitFor: "document.images.length === 12 && [...document.images].every((i) => i.complete && i.naturalWidth > 0)",
    timeout: 30000,
  });
  await sleep(300);
  await b.screenshot(path.join(HERE, 'Q1-lens-grid.png'));
  console.log('GRID_OK', path.join(HERE, 'Q1-lens-grid.png'));
} finally {
  if (b) { try { await b.close(); } catch { /* ignore */ } }
  server.kill();
}

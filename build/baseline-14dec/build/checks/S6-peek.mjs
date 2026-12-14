// S6-peek.mjs — draws single frames of a move through dev/video-test.html (no recording, nothing sent) and saves
// them as PNGs, for looking at what the recorder draws between the frames of a video.
//   node build/checks/S6-peek.mjs <outprefix> "<query: move=…&w=…&h=…&stretch=…&rot=…>" <frame,frame,…>
// e.g. node build/checks/S6-peek.mjs build/checks/S6-peek-a "move=turntable&w=640&h=360&stretch=0.3&rot=-14,-38,0" 22.5,22.625,22.75
// Starts its own static copy of the studio server on port 4580 and stops it again.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const [, , prefix, query, frames] = process.argv;
const PORT = 4580;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, stdio: 'ignore' });
let browser = null;
try {
  for (let i = 0; i < 100; i++) {
    try { if ((await fetch(`http://127.0.0.1:${PORT}/api/status`)).ok) break; } catch { /* not up yet */ }
    await sleep(100);
  }
  browser = await launch({ width: 1280, height: 800 });
  const tag = Date.now().toString(36);
  await browser.goto(`http://127.0.0.1:${PORT}/dev/video-test.html?${query}&peek=${frames}&run=${tag}`, { timeout: 30000 });
  await browser.waitFor(`location.search.includes('run=${tag}') && document.body && document.body.dataset.done === '1'`, 120000, 200);
  const peeks = JSON.parse(await browser.eval('JSON.stringify(window.__vt.peeks)'));
  for (const p of peeks) {
    const file = `${prefix}-${String(p.at).replace('.', '_')}.png`;
    writeFileSync(file, Buffer.from(p.url.split(',')[1], 'base64'));
    console.log(`frame ${p.at}: pixel box ${JSON.stringify(p.box)}, projected deck box ${JSON.stringify(p.pane.map((v) => Math.round(v * 10) / 10))}, fitD ${p.fitD} -> ${file}`);
  }
  console.log('page error: "' + (await browser.eval('document.body.dataset.error || ""')) + '", console errors: ' + browser.errors.length);
} finally {
  if (browser) await browser.close();
  try { server.kill(); } catch { /* gone */ }
}

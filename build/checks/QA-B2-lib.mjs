// QA-B2-lib.mjs — what the QA-B2 ("Step 6 — fresh eyes") scripts share. Writes only into build/reports/QA-B2-out/.
// Server: our own `node server.js` on port 4588 (NB3_PORT), no key. Paid routes: answered inside the page by S5-lib's fake
// (installHooks), so nothing reaches the server, let alone an upstream. A guard counts any POST that still reaches the server
// (it cannot: the fake replaces window.fetch) by reading logs/calls.jsonl's line count before and after.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch as cdpLaunch } from '../tools/cdp.mjs';
import { installHooks, ROOT, callLogLines } from './S5-lib.mjs';

export { ROOT, callLogLines };
export const OUT = resolve(ROOT, 'build', 'reports', 'QA-B2-out');
export const PORT = 4588;
export const BASE = 'http://127.0.0.1:' + PORT;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
mkdirSync(OUT, { recursive: true });

// cdp.mjs does not hand out its socket; this subclass remembers it so that events (screencast frames) can be heard.
const RealWS = globalThis.WebSocket;
let lastSocket = null;
globalThis.WebSocket = class extends RealWS {
  constructor(...a) { super(...a); lastSocket = this; }
};

/** Launches hidden Chrome (cdp.mjs) with the in-page fake; b.on(method, fn) hears protocol events. */
export async function launch(width, height, { statusKey = true } = {}) {
  const b = await cdpLaunch({ width, height });
  const ws = lastSocket;
  const handlers = new Map();
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
    if (m.method && handlers.has(m.method)) for (const fn of handlers.get(m.method)) fn(m.params);
  });
  b.on = (method, fn) => { if (!handlers.has(method)) handlers.set(method, []); handlers.get(method).push(fn); };
  await installHooks(b, { statusKey });
  b.W = width;
  b.H = height;
  return b;
}

/** Starts server.js hidden on 4588; returns { pid, stop }. */
export async function startServer() {
  const env = { ...process.env, NB3_PORT: String(PORT) };
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env, stdio: 'ignore', windowsHide: true });
  let exited = false;
  child.once('exit', () => { exited = true; });
  for (let i = 0; i < 80; i++) {
    if (exited) throw new Error('QA-B2: server exited');
    try { const r = await fetch(BASE + '/api/status'); if (r.ok) break; } catch { /* not yet */ }
    await sleep(100);
  }
  const stop = async () => {
    if (exited) return;
    child.kill();
    for (let i = 0; i < 30 && !exited; i++) await sleep(100);
    if (!exited) try { process.kill(child.pid, 'SIGKILL'); } catch { /* gone */ }
  };
  return { pid: child.pid, stop };
}

/** Full-window PNG into OUT. */
export async function shot(b, name) {
  const f = join(OUT, name + '.png');
  await b.screenshot(f);
  return 'build/reports/QA-B2-out/' + name + '.png';
}

/** A clipped PNG (page px) into OUT. */
export async function clipShot(b, name, clip, scale = 1) {
  const r = await b.send('Page.captureScreenshot', { format: 'png', clip: { ...clip, scale } });
  const f = join(OUT, name + '.png');
  writeFileSync(f, Buffer.from(r.data, 'base64'));
  return 'build/reports/QA-B2-out/' + name + '.png';
}

/** Hands images (base64) to Python/PIL on stdin and writes one contact sheet PNG. No temp files. */
export function contactSheet(name, frames, { cols = 6, labels = [], title = '' } = {}) {
  const py = `
import sys, json, base64, io
from PIL import Image, ImageDraw
d = json.load(sys.stdin)
ims = [Image.open(io.BytesIO(base64.b64decode(x))).convert('RGB') for x in d['frames']]
w, h = ims[0].size
cols = d['cols']; rows = (len(ims) + cols - 1) // cols
pad = 4; lab = 16; top = 22 if d['title'] else 0
sheet = Image.new('RGB', (cols * (w + pad) + pad, top + rows * (h + lab + pad) + pad), (40, 42, 48))
dr = ImageDraw.Draw(sheet)
if d['title']: dr.text((pad, 4), d['title'], fill=(236, 237, 239))
for i, im in enumerate(ims):
    x = pad + (i % cols) * (w + pad); y = top + pad + (i // cols) * (h + lab + pad)
    sheet.paste(im, (x, y + lab))
    if i < len(d['labels']): dr.text((x + 2, y + 2), d['labels'][i], fill=(255, 210, 63))
sheet = sheet.quantize(colors=256, method=Image.Quantize.MEDIANCUT) if d.get('q') else sheet
sheet.save(d['out'], optimize=True)
print(sheet.size)
`;
  const out = join(OUT, name + '.png');
  const r = spawnSync('python3', ['-I', '-c', py], { input: JSON.stringify({ frames, cols, labels, title, out, q: true }), maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('contact sheet: ' + r.stderr.toString());
  return 'build/reports/QA-B2-out/' + name + '.png';
}

/** Runs a Python snippet with JSON on stdin; returns parsed stdout JSON. */
export function py(code, input) {
  const r = spawnSync('python3', ['-I', '-c', code], { input: JSON.stringify(input), maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error('py: ' + r.stderr.toString());
  return JSON.parse(r.stdout.toString());
}

/** Small JPEG of the viewport, base64 (for strips). */
export async function frame(b, scale = 0.4, quality = 70) {
  const r = await b.send('Page.captureScreenshot', { format: 'jpeg', quality, clip: { x: 0, y: 0, width: b.W, height: b.H, scale } });
  return r.data;
}

/** Appends a line to the run log (stdout + OUT/run-log.txt). */
const LOG = join(OUT, 'run-log.txt');
export function log(...a) {
  const s = a.map((x) => (typeof x === 'string' ? x : JSON.stringify(x))).join(' ');
  console.log(s);
  writeFileSync(LOG, (existsSync(LOG) ? readFileSync(LOG, 'utf8') : '') + s + '\n');
}

export const stageState = (b) => b.eval('JSON.parse(JSON.stringify(window.__nb3.stage.debugState()))');
export const viewRot = (b) => b.eval('JSON.stringify(window.__nb3.store.state.view.rot)');

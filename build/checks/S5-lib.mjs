// S5-lib.mjs — what the S5 checks share: a hidden studio server, the in-page fake for the two paid routes,
// download capture, geometry helpers and a tiny report writer. Nothing here talks to a paid service:
// POST /api/image and POST /api/detect are answered inside the page before fetch can reach the server.
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

export const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '..', '..');
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- report

let failures = 0;
let passes = 0;
let transcript = '';
let outFile = null;

/** Starts a transcript file; every line printed through say()/check() is also written to it. */
export function openReport(file, append = false) {
  outFile = resolve(HERE, file);
  if (!append) writeFileSync(outFile, '');
  transcript = '';
}

export function say(line = '') {
  console.log(line);
  if (outFile) appendFileSync(outFile, line + '\n');
}

/** PASS/FAIL with what was found and what was wanted, like the S1 and S2 checks. */
export function check(name, pass, got, want) {
  if (pass) passes++;
  else failures++;
  say((pass ? 'PASS ' : 'FAIL ') + name + '\n     got:  ' + got + '\n     want: ' + want);
  return pass;
}

export const tally = () => ({ passes, failures });

// ---------------------------------------------------------------- the studio server (hidden, ours, stopped at the end)

function portBusy(port) {
  return new Promise((res) => {
    const s = createConnection({ host: '127.0.0.1', port });
    s.once('connect', () => { s.destroy(); res(true); });
    s.once('error', () => res(false));
  });
}

/**
 * Starts server.js without a window. Port 4577 unless something else holds it, then 4581 (NB3_PORT).
 * @returns {Promise<{port: number, base: string, status: object, stop: () => Promise<void>}>}
 */
export async function startServer() {
  let port = 4577;
  const env = { ...process.env };
  if (await portBusy(port)) {
    port = 4581;
    env.NB3_PORT = String(port);
  } else {
    delete env.NB3_PORT;
  }
  if (await portBusy(port)) throw new Error('S5: neither 4577 nor 4581 is free');
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, windowsHide: true, env, stdio: 'ignore' });
  let exited = false;
  child.once('exit', () => { exited = true; });
  const base = 'http://127.0.0.1:' + port;
  let status = null;
  for (let i = 0; i < 80 && !status; i++) {
    if (exited) throw new Error('S5: the studio server exited at start');
    try {
      const r = await fetch(base + '/api/status');
      if (r.ok) status = await r.json();
    } catch { /* not up yet */ }
    if (!status) await sleep(100);
  }
  if (!status) {
    child.kill();
    throw new Error('S5: the studio server did not answer');
  }
  const stop = async () => {
    if (exited) return;
    child.kill();
    for (let i = 0; i < 50 && !exited; i++) await sleep(100);
    if (!exited) {
      try { process.kill(child.pid, 'SIGKILL'); } catch { /* gone */ }
    }
  };
  process.once('exit', () => { try { child.kill(); } catch { /* gone */ } });
  return { port, base, status, stop };
}

/** The number of lines in logs/calls.jsonl: the proof that no paid call reached the server. */
export function callLogLines() {
  const f = join(ROOT, 'logs', 'calls.jsonl');
  if (!existsSync(f)) return 0;
  const text = readFileSync(f, 'utf8');
  return text.split('\n').filter((l) => l.trim()).length;
}

// ---------------------------------------------------------------- test pictures

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

/** Writes an RGBA PNG (8 bit) with Node's zlib. `pixel(x, y)` returns [r, g, b, a]. */
export function writePng(file, w, h, pixel) {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 4 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const p = pixel(x, y);
      const o = y * (w * 4 + 1) + 1 + x * 4;
      raw[o] = p[0]; raw[o + 1] = p[1]; raw[o + 2] = p[2]; raw[o + 3] = p[3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const png = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, png);
}

/** Two small pictures for the open and add-layer checks: an opaque photo-like one and a transparent sticker. */
export function makeAssets() {
  const dir = join(HERE, 'S5-assets');
  const photo = join(dir, 'S5-photo.png');
  const sticker = join(dir, 'S5-sticker.png');
  writePng(photo, 480, 320, (x, y) => {
    const sky = [90 + (y / 320) * 80, 150 + (y / 320) * 60, 220 - (y / 320) * 40, 255];
    if (Math.hypot(x - 360, y - 80) < 38) return [255, 214, 80, 255];
    if (y > 230 + Math.sin(x / 40) * 14) return [60, 140, 70, 255];
    if (x > 90 && x < 190 && y > 150 && y < 250) return [200, 80, 70, 255];
    return sky;
  });
  writePng(sticker, 200, 200, (x, y) => (Math.hypot(x - 100, y - 100) < 70 ? [250, 90, 160, 255] : [0, 0, 0, 0]));
  return { dir, photo, sticker };
}

/** Reads width, height and colour type from a PNG's IHDR; null when it is not a PNG. */
export function pngInfo(bytes) {
  const sig = [137, 80, 78, 71, 13, 10, 26, 10];
  if (bytes.length < 33 || !sig.every((v, i) => bytes[i] === v)) return null;
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { w: dv.getUint32(16), h: dv.getUint32(20), bits: bytes[24], colorType: bytes[25] };
}

// ---------------------------------------------------------------- geometry (convex quads in screen px)

const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Area of a polygon (shoelace). */
export function area(poly) {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    s += a.x * b.y - b.x * a.y;
  }
  return Math.abs(s) / 2;
}

/** Sutherland-Hodgman: the part of the polygon `subject` inside the convex polygon `clip`. */
export function clipPolygon(subject, clip) {
  const orient = Math.sign(area(clip) && ((clip[1].x - clip[0].x) * (clip[2].y - clip[0].y) - (clip[1].y - clip[0].y) * (clip[2].x - clip[0].x))) || 1;
  let out = subject.slice();
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i];
    const b = clip[(i + 1) % clip.length];
    const input = out;
    out = [];
    const inside = (p) => orient * cross(a, b, p) >= -1e-9;
    const meet = (p, q) => {
      const A1 = b.y - a.y, B1 = a.x - b.x, C1 = A1 * a.x + B1 * a.y;
      const A2 = q.y - p.y, B2 = p.x - q.x, C2 = A2 * p.x + B2 * p.y;
      const det = A1 * B2 - A2 * B1;
      return { x: (B2 * C1 - B1 * C2) / det, y: (A1 * C2 - A2 * C1) / det };
    };
    for (let j = 0; j < input.length; j++) {
      const p = input[j];
      const q = input[(j + 1) % input.length];
      if (inside(q)) {
        if (!inside(p)) out.push(meet(p, q));
        out.push(q);
      } else if (inside(p)) {
        out.push(meet(p, q));
      }
    }
  }
  return out;
}

/** Overlap area of two convex quads (px squared). */
export function overlapArea(a, b) {
  const poly = clipPolygon(a, b);
  return poly.length >= 3 ? area(poly) : 0;
}

/** Axis-aligned rectangle as a polygon. */
export const rectPoly = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];

// ---------------------------------------------------------------- what is drawn over the stage, found from the DOM

/**
 * In-page script. The interface elements drawn over the stage, read from the page itself and not from a list of names, so
 * that a float added later is measured too. `permanent`: always there (the tool rail, the dock). `shown`: transient
 * overlays that are on screen right now (the busy chip, a toast, the empty state, the drop veil). Rectangles in page px.
 */
export const OVER_STAGE = `(() => {
  const stage = document.getElementById('stage');
  const out = { permanent: [], shown: [] };
  if (!stage) return out;
  const layers = ['stageMount', 'labels'];
  const transient = ['busy', 'toasts', 'dropVeil', 'empty'];
  for (const el of stage.children) {
    if (layers.includes(el.id)) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    const item = { id: el.id || String(el.className), x: r.x, y: r.y, r: r.right, b: r.bottom };
    (transient.includes(el.id) ? out.shown : out.permanent).push(item);
  }
  return out;
})()`;

/**
 * The hard layout check of round 2: which panes of the deck lie under which interface element drawn over the stage.
 * The empty state and the drop veil cover the whole stage by nature, so they are not counted.
 * @param {object} d stage.debugState().
 * @param {{x: number, y: number}} canvasRect the canvas's rectangle in page px (the panes' corners are canvas px).
 * @param {{permanent: object[], shown: object[]}} over the result of OVER_STAGE.
 * @returns {{checked: string[], hits: {element: string, panes: string[]}[]}} the elements measured and the panes under them.
 */
export function panesUnderInterface(d, canvasRect, over) {
  const vis = d.sheets.filter((s) => s.visible && s.corners);
  const list = [...over.permanent, ...over.shown.filter((e) => e.id !== 'empty' && e.id !== 'dropVeil')];
  const hits = [];
  for (const e of list) {
    const poly = rectPoly(e.x - canvasRect.x, e.y - canvasRect.y, e.r - canvasRect.x, e.b - canvasRect.y);
    const panes = vis.filter((s) => overlapArea(s.corners, poly) > 1).map((s) => s.name);
    if (panes.length) hits.push({ element: e.id, panes });
  }
  return { checked: list.map((e) => e.id), hits };
}

// ---------------------------------------------------------------- the server's own error sentences

/**
 * docs/NB3.md, "Error sentences", written out here on purpose: the checks do not borrow them from the code under test.
 * `who` is "Nano Banana 3" on /api/image and "The part finder" on /api/detect. The 403 and 502 sentences end with the first
 * 200 characters of the upstream message.
 */
export const SENTENCES = {
  401: 'OpenRouter refused the key (401). Check it with the Key button.',
  402: 'OpenRouter says the balance is too low for this call (402).',
  403: 'Nano Banana 3 refused this request (403). This model is not available for the account.',
  429: 'Nano Banana 3 is busy (429). Wait a moment and try again.',
  502: 'Nano Banana 3 did not answer (500). Provider returned error',
  detect502: 'The part finder did not answer (500). Provider returned error',
};

// ---------------------------------------------------------------- what the page gets before it loads

/**
 * The in-page fake for the two paid routes (installed with Page.addScriptToEvaluateOnNewDocument).
 * window.__fake.calls: every request answered with a picture (what the real server would have billed).
 * window.__fake.log: EVERY request that arrived, in order, with its size, part and the status it was answered with.
 * window.__fake.rules: [{ route, purpose, part, status, error, delay, times }]: a request that matches a rule is answered with
 *   that status and the server's own body shape { "error": "<sentence>" } (docs/NB3.md, "Error sentences") instead of a picture.
 *   `delay` (ms) holds the answer back; `times` limits how many requests the rule takes. Nothing here reaches a server.
 */
function fakeSource(opts) {
  const o = JSON.parse(opts);
  const realFetch = window.fetch.bind(window);
  const calls = [];
  const log = [];
  const T0 = Date.now();
  window.__fake = { calls, log, rules: [], opts: o };
  const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135 };
  const PARTS = [
    { name: 'Sun', description: 'the round sun in the sky at the top right' },
    { name: 'House', description: 'the red house on the left' },
    { name: 'Tree', description: 'the tree on the right' },
  ];
  const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  const canvasOf = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const load = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
  const sizeFor = (aspect) => {
    const [a, b] = String(aspect || '3:2').split(':').map(Number);
    const long = 960;
    return a >= b ? [long, Math.round((long * b) / a)] : [Math.round((long * a) / b), long];
  };
  // the scene is drawn in unit coordinates so every aspect gets the same picture
  const SUN = { cx: 0.78, cy: 0.2, r: 0.09 };
  const HOUSE = { x0: 0.18, y0: 0.5, x1: 0.46, y1: 0.8 };
  const TREE = { cx: 0.72, cy: 0.52, rx: 0.1, ry: 0.14 };
  function scene(w, h, bare) {
    const c = canvasOf(w, h);
    const g = c.getContext('2d');
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#6fb4ee');
    sky.addColorStop(1, '#cfe9f7');
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = '#58a85a';
    g.beginPath();
    g.moveTo(0, h * 0.78);
    g.quadraticCurveTo(w * 0.3, h * 0.64, w * 0.6, h * 0.78);
    g.quadraticCurveTo(w * 0.85, h * 0.9, w, h * 0.74);
    g.lineTo(w, h);
    g.lineTo(0, h);
    g.fill();
    if (bare) return c;
    g.fillStyle = '#ffd650';
    g.beginPath();
    g.arc(SUN.cx * w, SUN.cy * h, SUN.r * h, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c8503f';
    g.fillRect(HOUSE.x0 * w, HOUSE.y0 * h, (HOUSE.x1 - HOUSE.x0) * w, (HOUSE.y1 - HOUSE.y0) * h);
    g.fillStyle = '#7a2f26';
    g.beginPath();
    g.moveTo(HOUSE.x0 * w - 10, HOUSE.y0 * h);
    g.lineTo(((HOUSE.x0 + HOUSE.x1) / 2) * w, (HOUSE.y0 - 0.14) * h);
    g.lineTo(HOUSE.x1 * w + 10, HOUSE.y0 * h);
    g.fill();
    g.fillStyle = '#6b4a2b';
    g.fillRect((TREE.cx - 0.012) * w, TREE.cy * h, 0.024 * w, 0.3 * h);
    g.fillStyle = '#2f7d3a';
    g.beginPath();
    g.ellipse(TREE.cx * w, TREE.cy * h, TREE.rx * w, TREE.ry * h, 0, 0, Math.PI * 2);
    g.fill();
    return c;
  }
  // the mask of one named part, as a path on a context
  function partPath(g, name, w, h) {
    g.beginPath();
    const n = String(name).toLowerCase();
    if (n.includes('sun')) g.arc(SUN.cx * w, SUN.cy * h, SUN.r * h * 1.1, 0, Math.PI * 2);
    else if (n.includes('house')) g.rect((HOUSE.x0 - 0.02) * w, (HOUSE.y0 - 0.16) * h, (HOUSE.x1 - HOUSE.x0 + 0.04) * w, (HOUSE.y1 - HOUSE.y0 + 0.18) * h);
    else if (n.includes('tree')) g.ellipse(TREE.cx * w, (TREE.cy + 0.1) * h, (TREE.rx + 0.02) * w, (TREE.ry + 0.2) * h, 0, 0, Math.PI * 2);
    else g.ellipse(w * 0.5, h * 0.5, w * 0.16, h * 0.2, 0, 0, Math.PI * 2);
  }
  const partOf = (prompt) => {
    const m = /Keep only one thing: ([^\n]*?)(?: \(([^)]*)\))?\.\n/.exec(prompt);
    return m ? m[1] : 'part';
  };
  async function answerImage(body) {
    const purpose = body.purpose || 'generate';
    const prompt = String(body.prompt || '');
    let canvas;
    if (purpose === 'generate' || !body.images || !body.images.length) {
      const [w, h] = sizeFor(body.aspect);
      canvas = scene(w, h, false);
    } else {
      const src = await load(body.images[0]);
      const w = src.naturalWidth;
      const h = src.naturalHeight;
      canvas = canvasOf(w, h);
      const g = canvas.getContext('2d');
      if (purpose === 'cutout') {
        const name = partOf(prompt);
        const key = /colour \((#[0-9a-fA-F]{6})\)/.exec(prompt);
        if (key && body.background !== 'transparent') {
          g.fillStyle = key[1];
          g.fillRect(0, 0, w, h);
        }
        g.save();
        partPath(g, name, w, h);
        g.clip();
        g.drawImage(src, 0, 0);
        g.restore();
      } else if (purpose === 'plate') {
        g.drawImage(scene(w, h, true), 0, 0);
      } else {
        // rebuild: the same picture with a warm wash and a frame, so before and after differ on sight
        g.drawImage(src, 0, 0);
        g.fillStyle = 'rgba(255, 170, 60, 0.18)';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = '#ffd23f';
        g.lineWidth = Math.max(6, w / 80);
        g.strokeRect(g.lineWidth / 2, g.lineWidth / 2, w - g.lineWidth, h - g.lineWidth);
      }
    }
    const cost = PRICE[body.size] ?? PRICE['1K'];
    calls.push({ route: '/api/image', purpose, prompt: prompt.slice(0, 80), promptFull: prompt, background: body.background || null, images: (body.images || []).length, size: body.size || null, cost });
    return json({ image: canvas.toDataURL('image/png'), mediaType: 'image/png', cost, usage: {}, ms: 5 });
  }
  // A request arrives: it is logged, and a rule that matches it answers with the server's error body (null: no rule, answer normally).
  async function arrive(info) {
    const entry = { ...info, t: Date.now() - T0, status: null };
    log.push(entry);
    const rule = window.__fake.rules.find((r) => (!r.route || r.route === info.route) && (!r.purpose || r.purpose === info.purpose)
      && (!r.part || r.part === info.part) && (r.times === undefined || (r.used || 0) < r.times));
    if (rule) rule.used = (rule.used || 0) + 1;
    const wait = rule && rule.delay !== undefined ? rule.delay : window.__fake.opts.delay;
    if (wait) await new Promise((r) => setTimeout(r, wait));
    if (rule) {
      entry.status = rule.status;
      return json({ error: rule.error }, rule.status);
    }
    entry.status = 200;
    return null;
  }
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const method = String(init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
    if (method === 'POST' && url.pathname === '/api/image') {
      const body = JSON.parse(init.body);
      const purpose = body.purpose || 'generate';
      const keyHeader = (init.headers && init.headers['X-OpenRouter-Key']) || null; // docs/KEY.md section 3: what the page sends
      // an aborted fetch rejects at once (like the real one); the fake still finishes the call, as a real server would bill it
      const run = (async () => {
        const failed = await arrive({ route: '/api/image', keyHeader, purpose, part: purpose === 'cutout' ? partOf(String(body.prompt || '')) : null, size: body.size || null, background: body.background || null });
        return failed || answerImage(body);
      })();
      const sig = init.signal;
      if (!sig) return run;
      if (sig.aborted) { run.catch(() => {}); throw new DOMException('Aborted', 'AbortError'); }
      return Promise.race([run, new Promise((_, rej) => sig.addEventListener('abort', () => { run.catch(() => {}); rej(new DOMException('Aborted', 'AbortError')); }, { once: true }))]);
    }
    if (method === 'POST' && url.pathname === '/api/detect') {
      const failed = await arrive({ route: '/api/detect', keyHeader: (init.headers && init.headers['X-OpenRouter-Key']) || null, purpose: 'detect', part: null, size: null, background: null });
      if (failed) return failed;
      calls.push({ route: '/api/detect', cost: 0.002 });
      return json({ parts: PARTS, background: 'sky and hills', cost: 0.002 });
    }
    if (method === 'POST' && url.pathname === '/api/svg-layers') {
      calls.push({ route: '/api/svg-layers', cost: 0 });
      return json({ error: 'The check refuses this route.' }, 500);
    }
    if ((window.__fake.opts.failDemo || /nodemo/.test(location.hash)) && /\/demo\/paper-theatre\.svg$/.test(url.pathname)) {
      return new Response('', { status: 404 });
    }
    // statusKey true: the server reports a key in its .env (openrouter and openrouterEnv). statusKey 'none': it reports none.
    // (opts is window.__fake.opts, so a section may change it for the pages it loads next.)
    if (window.__fake.opts.statusKey && url.pathname === '/api/status') {
      const real = await realFetch(input, init);
      const body = await real.json();
      const has = window.__fake.opts.statusKey !== 'none';
      return json({ ...body, openrouter: has, openrouterEnv: has });
    }
    return realFetch(input, init);
  };
}

/** Records every download the page starts (name, bytes) and every object URL it creates. */
function downloadSource() {
  const blobs = new Map();
  const create = URL.createObjectURL.bind(URL);
  URL.createObjectURL = (obj) => {
    const url = create(obj);
    blobs.set(url, obj);
    return url;
  };
  window.__downloads = [];
  // A download link the app clicks is recorded (name and bytes) and not followed, so no file lands in the Downloads folder.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) {
      window.__downloads.push({ name: this.download, url: this.href, blob: blobs.get(this.href) || null });
      return undefined;
    }
    return click.call(this);
  };
  // the hidden file input the app builds: hold it, so a check can hand it a file instead of the OS dialog
  window.__pickers = [];
  const inputClick = HTMLInputElement.prototype.click;
  HTMLInputElement.prototype.click = function () {
    if (this.type === 'file') {
      window.__pickers.push(this);
      return undefined;
    }
    return inputClick.call(this);
  };
}

/**
 * Installs the fake and the download recorder before any page script runs.
 * @param {object} b a cdp.mjs browser.
 * @param {{statusKey?: boolean|string, delay?: number}} [o] statusKey: true reports an OpenRouter key in the server's .env even when it has none; 'none' reports no key.
 */
export async function installHooks(b, o = {}) {
  const src = `(${fakeSource.toString()})(${JSON.stringify(JSON.stringify(o))});(${downloadSource.toString()})();`;
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: src });
}

/** A downloaded blob's bytes, as a Node Buffer, plus its name and MIME type. */
export async function takeDownload(b, index = -1) {
  const info = await b.eval(`(async () => {
    const list = window.__downloads;
    const d = list[${index} < 0 ? list.length + ${index} : ${index}];
    if (!d) return null;
    if (!d.blob && /^data:/.test(d.url)) d.blob = await (await fetch(d.url)).blob();
    if (!d.blob) return { name: d.name, type: null, b64: null };
    const buf = new Uint8Array(await d.blob.arrayBuffer());
    let s = '';
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
    return { name: d.name, type: d.blob.type, size: buf.length, b64: btoa(s) };
  })()`);
  if (!info) return null;
  return { name: info.name, type: info.type, size: info.size, bytes: info.b64 ? Buffer.from(info.b64, 'base64') : null };
}

export function fileSize(f) {
  return statSync(f).size;
}

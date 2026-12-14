// QA-A-lib.mjs — what the QA-A checks share: my own hidden studio server on port 4586, a hidden browser with a
// three-layer guard on the paid routes (a counter, the builders' fake, a sentinel) and a CDP backstop, a URL
// inventory, in-page helpers and a tiny report writer. NOTHING here may reach a paid service:
//   POST /api/image, /api/detect and /api/svg-layers are answered inside the page, and anything that gets past the
//   fake is refused by the sentinel, and anything that gets past that is failed by the browser's Fetch domain.
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import { appendFileSync, existsSync, mkdirSync, openSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { installHooks, takeDownload, writePng, pngInfo, OVER_STAGE, panesUnderInterface, overlapArea, rectPoly, SENTENCES, ROOT } from './S5-lib.mjs';

// The WebSocket the browser driver opens is wrapped BEFORE the driver is loaded, so every protocol event can be read here.
const NativeWS = globalThis.WebSocket;
export const wsList = [];
globalThis.WebSocket = class TapWS extends NativeWS {
  constructor(...a) { super(...a); wsList.push(this); }
};
const { launch } = await import('../tools/cdp.mjs');

export { installHooks, takeDownload, writePng, pngInfo, OVER_STAGE, panesUnderInterface, overlapArea, rectPoly, SENTENCES, ROOT, launch };
export const HERE = dirname(fileURLToPath(import.meta.url));
export const ASSETS = join(HERE, 'QA-A-assets');
export const SHOTS = join(ASSETS, 'shots');
mkdirSync(SHOTS, { recursive: true });
export const PORT = 4586;
export const BASE = 'http://127.0.0.1:' + PORT;
export const MARK = 'QA-A-MARKER';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PIDFILE = join(ASSETS, 'server.pid');
const TALLY = join(ASSETS, 'guard-tally.jsonl');

// ---------------------------------------------------------------- output

let out = null;
export function openOut(name) {
  out = join(ASSETS, 'QA-A-' + name + '.txt');
  writeFileSync(out, '');
  return out;
}
export function say(line = '') {
  console.log(line);
  if (out) appendFileSync(out, line + '\n');
}
export const j = (v) => JSON.stringify(v);
export const round = (v, d = 2) => (Number.isFinite(v) ? Math.round(v * 10 ** d) / 10 ** d : v);

// ---------------------------------------------------------------- my server (port 4586, hidden, stopped by pid at the end)

function portBusy(port) {
  return new Promise((res) => {
    const s = createConnection({ host: '127.0.0.1', port });
    s.once('connect', () => { s.destroy(); res(true); });
    s.once('error', () => res(false));
  });
}
async function statusOf() {
  try {
    const r = await fetch(BASE + '/api/status');
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
export function serverPid() {
  try { return Number(readFileSync(PIDFILE, 'utf8')) || null; } catch { return null; }
}
// Review fix (step 4): the pid file could be stale (the one found here was copied from another machine: pid 19816), and
// stopServer() killed whatever pid the file named, and no script ever called it. Now a pid is trusted only when this run
// started it, or when the process behind it is a `node server.js` (checked through /proc where there is one).
let startedPid = null;
function pidIsMyServer(pid) {
  if (!pid) return false;
  if (pid === startedPid) return true;
  try {
    return /server\.js/.test(readFileSync('/proc/' + pid + '/cmdline', 'utf8'));
  } catch {
    return process.platform === 'win32'; // no /proc on Windows: the old behaviour there
  }
}
/**
 * Starts (or reuses) my own server on 4586. Writes its pid to QA-A-assets/server.pid.
 * @param {{logFile?: string}} [o] logFile: the server's stdout and stderr go to this file (only when this call starts it).
 */
export async function ensureServer({ logFile = null } = {}) {
  let st = await statusOf();
  if (st) return { base: BASE, status: st, pid: serverPid(), reused: true };
  if (await portBusy(PORT)) throw new Error('QA-A: port 4586 is busy and does not answer /api/status');
  try { rmSync(PIDFILE, { force: true }); } catch { /* ok */ }
  let stdio = 'ignore';
  if (logFile) { const fd = openSync(logFile, 'w'); stdio = ['ignore', fd, fd]; }
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, detached: true, stdio,
  });
  child.unref();
  startedPid = child.pid;
  writeFileSync(PIDFILE, String(child.pid));
  for (let i = 0; i < 80 && !st; i++) {
    await sleep(100);
    st = await statusOf();
  }
  if (!st) throw new Error('QA-A: my server did not answer');
  return { base: BASE, status: st, pid: child.pid, reused: false };
}
/** Stops only the server this QA started (by the pid in QA-A-assets/server.pid). */
export function stopServer() {
  const pid = serverPid();
  if (!pid) return false;
  const mine = pidIsMyServer(pid);
  if (mine) { try { process.kill(pid); } catch { /* gone already */ } }
  try { rmSync(PIDFILE, { force: true }); } catch { /* ok */ }
  return mine;
}
/** Stops my server only when this run started it (scripts call this at the end). */
export function stopIfStarted() {
  if (startedPid && serverPid() === startedPid) return stopServer();
  return false;
}

// ---------------------------------------------------------------- the guard (in-page scripts)

const PAID_PATHS = ['/api/image', '/api/detect', '/api/svg-layers'];

// Innermost: the real fetch. Anything that arrives here would have gone to the server, so it is refused and counted.
const SENTINEL = `(() => {
  const PAID = ${JSON.stringify(PAID_PATHS)};
  const isPaid = (u) => { try { const p = new URL(u, location.href).pathname; return PAID.some((x) => p === x || p.startsWith(x + '/')); } catch { return false; } };
  const qa = window.__qa = { reached: 0, blocked: [], seen: 0, seenLog: [] };
  const nativeFetch = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const u = typeof input === 'string' ? input : (input && input.url) || String(input);
    if (isPaid(u)) { qa.reached++; qa.blocked.push({ via: 'fetch', url: String(u).slice(0, 100) }); return Promise.reject(new TypeError('Failed to fetch')); }
    return nativeFetch(input, init);
  };
  const xo = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (m, u) {
    if (isPaid(u)) { qa.reached++; qa.blocked.push({ via: 'xhr', url: String(u).slice(0, 100) }); throw new Error('blocked'); }
    return xo.apply(this, arguments);
  };
  if (navigator.sendBeacon) {
    const sb = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = (u, d) => { if (isPaid(u)) { qa.reached++; qa.blocked.push({ via: 'beacon', url: String(u).slice(0, 100) }); return false; } return sb(u, d); };
  }
})();`;

// Outermost: counts every request the app makes to a paid route, whoever answers it.
const COUNTER = `(() => {
  const PAID = ${JSON.stringify(PAID_PATHS)};
  const inner = window.fetch.bind(window);
  window.fetch = function (input, init) {
    try {
      const u = new URL(typeof input === 'string' ? input : input.url, location.href);
      if (PAID.some((x) => u.pathname === x || u.pathname.startsWith(x + '/'))) {
        window.__qa.seen++;
        let purpose = null;
        try { purpose = JSON.parse(init && init.body).purpose || null; } catch { /* not json */ }
        window.__qa.seenLog.push({ path: u.pathname, method: String((init && init.method) || 'GET'), purpose });
      }
    } catch { /* not a url */ }
    return inner(input, init);
  };
})();`;

/**
 * Launches one hidden browser and puts the guard in before any page script runs.
 * @param {object} [o] width, height, scale, path (URL path and query), fake (install the builders' fake), statusKey, delay, ready (wait for the ready marker).
 * @returns {Promise<object>} the page object: { b, requests, tally(), sync(), goto(), close(), ... }
 */
export async function openPage({ width = 1440, height = 900, scale = 1, path = '/?fresh=1&nointro=1', fake = true, statusKey = true, delay = 0, ready = true, name = 'page' } = {}) {
  const b = await launch({ width, height, scale });
  const ws = wsList[wsList.length - 1];
  const page = {
    b, name, requests: [], failed: [], cdpBlocked: [], totals: { seen: 0, reached: 0, fakeCalls: 0, fakeLog: 0 }, seenLog: [], blockedLog: [], closed: false,
  };
  ws.addEventListener('message', (ev) => {
    const raw = typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8');
    if (raw.includes('"method":"Network.requestWillBeSent"')) {
      try {
        const m = JSON.parse(raw);
        const r = m.params.request;
        page.requests.push({ url: r.url, method: r.method, type: m.params.type || null, initiator: m.params.initiator && m.params.initiator.type });
      } catch { /* ignore */ }
    } else if (raw.includes('"method":"Network.loadingFailed"')) {
      try {
        const m = JSON.parse(raw);
        page.failed.push({ id: m.params.requestId, error: m.params.errorText, type: m.params.type, blocked: m.params.blockedReason || null });
      } catch { /* ignore */ }
    } else if (raw.includes('"method":"Fetch.requestPaused"')) {
      try {
        const m = JSON.parse(raw);
        page.cdpBlocked.push({ url: m.params.request.url.slice(0, 100), method: m.params.request.method });
        b.send('Fetch.failRequest', { requestId: m.params.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
      } catch { /* ignore */ }
    }
  });
  await b.send('Network.enable');
  await b.send('Fetch.enable', { patterns: PAID_PATHS.map((p) => ({ urlPattern: '*' + p + '*' })) });
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: SENTINEL });
  if (fake) await installHooks(b, { statusKey, delay });
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: COUNTER });

  /** Adds the in-page counters to the totals (call before any navigation, and at the end). */
  page.sync = async () => {
    let c = null;
    try {
      c = await b.eval('({ seen: (window.__qa || {}).seen || 0, reached: (window.__qa || {}).reached || 0, seenLog: (window.__qa || {}).seenLog || [], blocked: (window.__qa || {}).blocked || [], fakeCalls: (window.__fake ? window.__fake.calls.length : 0), fakeLog: (window.__fake ? window.__fake.log.length : 0) })');
    } catch { /* page gone */ }
    if (!c) return page.totals;
    page.totals.seen += c.seen;
    page.totals.reached += c.reached;
    page.totals.fakeCalls += c.fakeCalls;
    page.totals.fakeLog += c.fakeLog;
    page.seenLog.push(...c.seenLog);
    page.blockedLog.push(...c.blocked);
    try { await b.eval('(() => { if (window.__qa) { window.__qa.seen = 0; window.__qa.reached = 0; window.__qa.seenLog.length = 0; window.__qa.blocked.length = 0; } if (window.__fake) { window.__fake.calls.length = 0; window.__fake.log.length = 0; } })()'); } catch { /* ok */ }
    return page.totals;
  };
  // Review fix (step 4): letThrough was the constant 0. It is now measured: requests to a paid path that the browser's
  // network layer saw (Network.requestWillBeSent) and that the Fetch backstop did not pause and fail.
  page.tally = () => {
    const netPaid = page.requests.filter((r) => { try { const p = new URL(r.url).pathname; return PAID_PATHS.some((x) => p === x || p.startsWith(x + '/')); } catch { return false; } }).length;
    return { seen: page.totals.seen, answeredByFake: page.totals.fakeLog, reachedSentinel: page.totals.reached, pausedByCdp: page.cdpBlocked.length, networkPaid: netPaid, letThrough: Math.max(0, netPaid - page.cdpBlocked.length) };
  };
  page.goto = async (url, wait = 'document.body.dataset.ready === "1"') => {
    await page.sync();
    await b.goto(url.startsWith('http') ? url : BASE + url, { waitFor: ready ? wait : null, timeout: 40000 });
  };
  page.close = async () => {
    if (page.closed) return page.tally();
    page.closed = true;
    await page.sync();
    const t = page.tally();
    try { appendFileSync(TALLY, JSON.stringify({ script: process.argv[1] ? process.argv[1].split(/[\\/]/).pop() : '?', page: name, ...t, requests: page.requests.length }) + '\n'); } catch { /* ok */ }
    await b.close();
    return t;
  };
  await page.goto(path);
  return page;
}

// ---------------------------------------------------------------- urls

/** Every URL a page asked for, grouped: local (127.0.0.1:4586), data, blob, and everything else (a finding). */
export function urlInventory(page) {
  const local = new Set();
  const other = new Set();
  let data = 0;
  let blob = 0;
  for (const r of page.requests) {
    if (r.url.startsWith('data:')) { data++; continue; }
    if (r.url.startsWith('blob:')) { blob++; continue; }
    try {
      const u = new URL(r.url);
      if ((u.hostname === '127.0.0.1' || u.hostname === 'localhost') && Number(u.port) === PORT) local.add(u.pathname);
      else other.add(r.method + ' ' + r.url.slice(0, 140));
    } catch { other.add(r.url.slice(0, 140)); }
  }
  return { local: [...local].sort(), other: [...other], data, blob, total: page.requests.length };
}

// ---------------------------------------------------------------- in-page helpers

/** Builds a deterministic picture with n layers of the given frame; every layer is a coloured shape on its own box. */
export const BUILD_DOC_SRC = `async (spec) => {
  const { makeDoc, makeLayer } = await import('/js/model.js');
  const { hydrateDoc } = await import('/js/io/raster.js');
  const frame = { w: spec.w, h: spec.h };
  let seed = spec.seed || 7;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const png = (w, h, hue, shape) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (shape === 'bg') { g.fillStyle = 'hsl(' + hue + ' 40% 88%)'; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(0,0,0,0.25)'; g.lineWidth = Math.max(2, w / 60); g.strokeRect(0, 0, w, h); }
    else { g.fillStyle = 'hsl(' + hue + ' 70% 50%)'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.48, h * 0.48, 0, 0, 7); g.fill(); g.fillStyle = '#fff'; g.font = 'bold ' + Math.round(h * 0.4) + 'px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(spec.label || ''), w / 2, h / 2); }
    return c.toDataURL('image/png');
  };
  const layers = [];
  for (let i = 0; i < spec.n; i++) {
    let box;
    if (i === 0 && spec.n > 1) box = { x: 0, y: 0, w: frame.w, h: frame.h };
    else if (spec.n === 1) box = { x: 0, y: 0, w: frame.w, h: frame.h };
    else { const bw = frame.w * (0.15 + rnd() * 0.3); const bh = frame.h * (0.15 + rnd() * 0.3); box = { x: rnd() * (frame.w - bw), y: rnd() * (frame.h - bh), w: bw, h: bh }; }
    const hue = (i * 47) % 360;
    const bw = Math.max(8, Math.round(box.w / 4)); const bh = Math.max(8, Math.round(box.h / 4));
    layers.push(makeLayer({ name: (i === 0 ? 'Background' : 'Part ') + (i === 0 ? '' : i), kind: i === 0 ? 'background' : 'cutout', box, src: { type: 'bitmap', dataURL: png(Math.min(bw, 400), Math.min(bh, 400), hue, i === 0 ? 'bg' : 'part') } }));
  }
  const doc = makeDoc({ name: spec.name || 'QA doc', frame, layers });
  await hydrateDoc(doc);
  return doc;
}`;

/** Installs window.__qaOpen(spec) on the page: builds a document and makes it the open one (no animation, no stash). */
export async function installOpenHelper(page) {
  await page.b.eval(`window.__qaBuild = (${BUILD_DOC_SRC});
    window.__qaOpen = async (spec) => {
      const doc = await window.__qaBuild(spec);
      const { store, stage } = window.__nb3;
      store.setView({ stretch: 0, rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' });
      store.setDoc(doc);
      stage.renderNow();
      return doc.layers.length;
    }; true`);
}

/** Frame sizes by shape name; the long side is 1200 px. */
export const SHAPES = { '16:9': [1200, 675], '3:2': [1200, 800], '1:1': [1000, 1000], '9:16': [675, 1200], '21:9': [1260, 540] };

/** Resizes the window like a user would. */
export async function resize(page, width, height) {
  await page.b.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await sleep(250);
  await page.b.eval('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
}

export function listTmpVideoDirs() {
  try { return readdirSync(tmpdir()).filter((n) => n.startsWith('nb3-video-')); } catch { return []; }
}
export function listExports() {
  const d = join(ROOT, 'exports');
  try { return readdirSync(d); } catch { return []; }
}
export { existsSync, readFileSync, writeFileSync, appendFileSync, mkdirSync, readdirSync, rmSync, statSync, join, resolve, tmpdir };

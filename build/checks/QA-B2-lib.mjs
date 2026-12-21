// QA-B2-lib.mjs — what the QA-B2 storyboard scripts share (read-only QA; no paid call).
//  * a static server that serves the repo under /<repo>/ like GitHub Pages (port 4584, the K2 way)
//  * my own studio server (node server.js, NB3_PORT=4587), started and stopped by pid
//  * a hidden Chromium (build/tools/cdp.mjs) with a guard: any POST to /api/image, /api/detect, /api/svg-layers and any request to
//    openrouter.ai is failed by the browser's Fetch domain (and refused in the page); the tally is kept. `page.allowCheck` lets ONE
//    request to openrouter.ai through (the Key dialog's Check in no-server mode, which the container's proxy refuses anyway).
//  * `page.hold = true` makes the page itself answer a paid route with a request that never leaves the page (so a Stop button
//    can be looked at); the tally counts those as "held in page".
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const NativeWS = globalThis.WebSocket;
export const wsList = [];
globalThis.WebSocket = class TapWS extends NativeWS { constructor(...a) { super(...a); wsList.push(this); } };
const { launch } = await import('../tools/cdp.mjs');

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
export const ASSETS = path.join(HERE, 'QA-B2-assets');
export const SHOTS = path.join(ASSETS, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
export const REPO = 'Bresleveloper-Nano-Banana-3-Image-and-Game-Studio';
export const PAGES_PORT = 4584;
export const SERVER_PORT = 4587;
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const CALL_LOG = path.join(ROOT, 'logs', 'calls.jsonl');
export const callLines = () => (fs.existsSync(CALL_LOG) ? fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length : 0);
const TALLY = path.join(ASSETS, 'guard-tally.jsonl');
const PAID = ['/api/image', '/api/detect', '/api/svg-layers'];

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};
/** GitHub-Pages-like host: the repo root under /<repo>/, an HTML 404 for everything else. */
export async function startPagesServer() {
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    const missing = () => { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<!DOCTYPE html><html><body><h1>404</h1></body></html>'); };
    const prefix = '/' + REPO + '/';
    if (!p.startsWith(prefix)) return missing();
    let rel = p.slice(prefix.length);
    if (rel === '' || rel.endsWith('/')) rel += 'index.html';
    const file = path.normalize(path.join(ROOT, rel));
    if (file !== ROOT && !file.startsWith(ROOT + path.sep)) return missing();
    fs.readFile(file, (err, data) => {
      if (err) return missing();
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(data);
    });
  });
  await new Promise((r) => server.listen(PAGES_PORT, '127.0.0.1', r));
  return { close: () => new Promise((r) => server.close(r)), base: `http://127.0.0.1:${PAGES_PORT}/${REPO}/` };
}

/** My own studio server on 4587 (pid recorded in QA-B2-assets/server.pid). */
export async function startStudio() {
  const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, NB3_PORT: String(SERVER_PORT) }, detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  fs.writeFileSync(path.join(ASSETS, 'server.pid'), String(child.pid));
  const base = `http://127.0.0.1:${SERVER_PORT}`;
  let st = null;
  for (let i = 0; i < 80 && !st; i++) { await sleep(100); try { const r = await fetch(base + '/api/status'); if (r.ok) st = await r.json(); } catch { /* wait */ } }
  if (!st) throw new Error('studio server did not answer');
  return { pid: child.pid, base, status: st, stop: () => { try { process.kill(child.pid); } catch { /* gone */ } } };
}

const GUARD = `(() => {
  const PAID = ${JSON.stringify(PAID)};
  const qa = window.__qa = { paid: 0, held: 0, orRefused: 0, orAllowed: 0, log: [] };
  const url = (i) => { try { return new URL(typeof i === 'string' ? i : (i && i.url) || String(i), location.href); } catch { return null; } };
  const nf = window.fetch.bind(window);
  window.fetch = function (input, init) {
    const u = url(input);
    if (u) {
      const paid = PAID.some((x) => u.pathname === x || u.pathname.endsWith(x) || u.pathname.startsWith(x + '/'));
      const or = /(^|\\.)openrouter\\.ai$/.test(u.hostname);
      if (paid || or) {
        if (window.__qaHold) {
          qa.held++; qa.log.push('held ' + u.pathname);
          return new Promise((res, rej) => { const s = init && init.signal; const stop = () => rej(new DOMException('Aborted', 'AbortError')); if (s) { if (s.aborted) stop(); else s.addEventListener('abort', stop); } });
        }
        if (or && window.__qaAllowCheck > 0) { window.__qaAllowCheck--; qa.orAllowed++; qa.log.push('allowed ' + u.host + u.pathname); return nf(input, init); }
        if (paid) qa.paid++; else qa.orRefused++;
        qa.log.push('refused ' + (init && init.method || 'GET') + ' ' + u.host + u.pathname);
        return Promise.reject(new TypeError('Failed to fetch'));
      }
    }
    return nf(input, init);
  };
})();`;

/** A guarded hidden browser. */
export async function openPage({ width = 1440, height = 900, url, name = 'page', ready = true } = {}) {
  const b = await launch({ width, height, scale: 1 });
  const ws = wsList[wsList.length - 1];
  const page = { b, name, cdpBlocked: [], cdpAllowed: [], hostsSeen: new Set(), allowCheck: false, closed: false, tallyTotals: { paid: 0, held: 0, orRefused: 0, orAllowed: 0 } };
  ws.addEventListener('message', (ev) => {
    const raw = typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8');
    if (raw.includes('"method":"Network.requestWillBeSent"')) {
      try { page.hostsSeen.add(new URL(JSON.parse(raw).params.request.url).host); } catch { /* data: etc */ }
    } else if (raw.includes('"method":"Fetch.requestPaused"')) {
      try {
        const m = JSON.parse(raw).params;
        const isOr = /openrouter\.ai/.test(m.request.url);
        if (isOr && page.allowCheck) { page.cdpAllowed.push(m.request.method + ' ' + m.request.url.slice(0, 90)); b.send('Fetch.continueRequest', { requestId: m.requestId }).catch(() => {}); }
        else { page.cdpBlocked.push(m.request.method + ' ' + m.request.url.slice(0, 90)); b.send('Fetch.failRequest', { requestId: m.requestId, errorReason: 'BlockedByClient' }).catch(() => {}); }
      } catch { /* ignore */ }
    }
  });
  await b.send('Network.enable');
  await b.send('Fetch.enable', { patterns: [...PAID.map((p) => ({ urlPattern: '*' + p + '*' })), { urlPattern: '*openrouter.ai*' }] });
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: GUARD });
  page.sync = async () => {
    try {
      const q = await b.eval('JSON.stringify(window.__qa || null)');
      const o = JSON.parse(q);
      if (o) { for (const k of Object.keys(page.tallyTotals)) page.tallyTotals[k] = Math.max(page.tallyTotals[k], o[k]); page.qaLog = o.log; }
    } catch { /* page gone */ }
  };
  page.allowOne = async () => { page.allowCheck = true; await b.eval('window.__qaAllowCheck = 1'); };
  page.hold = (on) => b.eval('window.__qaHold = ' + (on ? 'true' : 'false'));
  page.tally = () => ({ paidPostsRefusedInPage: page.tallyTotals.paid, heldInPage: page.tallyTotals.held, openrouterRefusedInPage: page.tallyTotals.orRefused, openrouterAllowedOnce: page.tallyTotals.orAllowed, cdpBlocked: page.cdpBlocked.length, cdpAllowed: page.cdpAllowed.length });
  page.shot = async (nm) => { const f = path.join(SHOTS, nm + '.png'); await b.screenshot(f); return f; };
  page.go = async (u) => { await page.sync(); await b.goto(u, { waitFor: ready ? 'document.body.dataset.ready === "1" && window.__nb3' : null, timeout: 40000 }); await sleep(500); };
  page.close = async () => {
    if (page.closed) return page.tally();
    page.closed = true;
    await page.sync();
    const t = page.tally();
    try { fs.appendFileSync(TALLY, JSON.stringify({ script: path.basename(process.argv[1] || '?'), page: name, ...t, hosts: [...page.hostsSeen] }) + '\n'); } catch { /* ok */ }
    await b.close();
    return t;
  };
  if (url) await page.go(url);
  return page;
}

/** Text of what a person sees now: topbar buttons (with disabled state), dock, modal, toasts, empty state. */
export const SNAPSHOT_SRC = `(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; };
  const lab = (e) => (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 60);
  const btns = (root) => [...root.querySelectorAll('button')].filter(vis).map((e) => lab(e) + (e.disabled ? ' [disabled]' : ''));
  const q = (s) => document.querySelector(s);
  const modal = q('#modalRoot [role=dialog], #modalRoot .modal');
  return JSON.stringify({
    doc: (q('.docname') || {}).textContent || '',
    topbar: btns(q('#topbar')),
    dock: btns(q('#dock')),
    empty: q('#empty') && vis(q('#empty')) ? q('#empty').innerText.replace(/\\s+/g, ' ').trim() : '',
    modal: modal ? { text: modal.innerText.replace(/\\s+/g, ' ').trim().slice(0, 600), buttons: btns(modal) } : null,
    toasts: [...document.querySelectorAll('#toasts > *')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim()),
    busy: q('#busy') && vis(q('#busy')) ? q('#busy').innerText.replace(/\\s+/g, ' ').trim() : '',
  });
})()`;

export function openOut(name) {
  const f = path.join(ASSETS, 'QA-B2-' + name + '.txt');
  fs.writeFileSync(f, '');
  return (line = '') => { console.log(line); fs.appendFileSync(f, line + '\n'); };
}

/** One image from many frames (ImageMagick montage), `cols` per row, each frame labelled. */
export function strip(files, labels, out, { cols = files.length, tile = '' } = {}) {
  const args = files.map((f, i) => `-label '${labels[i]}' '${f}'`).join(' ');
  execSync(`montage -pointsize 14 -fill white -background '#222' ${args} -tile ${cols}x -geometry ${tile || '+2+2'} '${out}'`, { stdio: 'pipe' });
}
export { launch, fs, path };

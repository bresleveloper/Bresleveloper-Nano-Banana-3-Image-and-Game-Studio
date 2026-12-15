// K2-subpath.mjs — the studio under a sub-path, the way GitHub Pages serves it (FIX-A2 A1; docs/KEY.md section 7).
//   node build/checks/K2-subpath.mjs        (take the lock first: node build/tools/lock.mjs take FIX-A2)
// A tiny static server inside this script serves the repository root under /Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/
// and answers every other path with an HTML 404 page (like GitHub Pages). One hidden Chrome (build/tools/cdp.mjs).
// Phase 1: the host root has no /api/status. Phase 2: the host root answers /api/status with { "version": 2 }: the page under
// the sub-path must NOT take that for its server. Nothing reaches openrouter.ai; no paid route is called.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = 'Bresleveloper-Nano-Banana-3-Image-and-Game-Studio';
const PORT = 4584;
const BASE = `http://127.0.0.1:${PORT}`;
const EXPECT = { 'paper-theatre': 13, 'lighthouse-layers': 4, 'lighthouse-flat': 1, 'night-city': 11, 'under-the-sea': 11, 'desert-caravan': 11 };
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
};
const NOT_FOUND = '<!DOCTYPE html><html><body><h1>404</h1><p>There isn\'t a GitHub Pages site here.</p></body></html>';
let rootStatusAnswers = false; // phase 2: the host root answers /api/status as a v2 studio server
const hits = [];

let n = 0;
let passed = 0;
let failed = 0;
function check(name, ok, got) {
  n++;
  if (ok) passed++; else failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}. ${name}${ok ? '' : ' :: got ' + JSON.stringify(got)}`);
}

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  hits.push(p);
  const missing = () => { res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(NOT_FOUND); };
  if (p === '/api/status' && rootStatusAnswers) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ version: 2 }));
    return;
  }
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
await new Promise((r) => server.listen(PORT, '127.0.0.1', r));

const CALL_LOG = path.join(ROOT, 'logs', 'calls.jsonl');
const linesBefore = fs.existsSync(CALL_LOG) ? fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length : 0;
let b = null;
try {
  b = await launch({ width: 1280, height: 800 });
  // ---- phase 1: GitHub-Pages-like host ----
  await b.goto(`${BASE}/${REPO}/`, { waitFor: 'document.body.dataset.ready === "1" && window.__nb3', timeout: 30000 });
  const where = await b.eval('location.pathname');
  check('opening /<repo>/ follows the root index.html to /<repo>/app/', where === `/${REPO}/app/`, where);
  check('the studio booted (document.body.dataset.ready === "1")', (await b.eval('document.body.dataset.ready')) === '1', null);
  await b.sleep(400);
  check('caps.direct is true (the sub-path has no studio server)', (await b.eval('window.__nb3.store.state.caps.direct')) === true, await b.eval('JSON.stringify(window.__nb3.store.state.caps)'));
  check('the status probe went to /<repo>/app/api/status, not to the host root', hits.includes(`/${REPO}/app/api/status`) && !hits.includes('/api/status'), hits.filter((h) => h.includes('status')));

  await b.eval(`window.__nb3.actions.showSamples()`);
  await b.waitFor(`document.body.classList.contains('has-modal')`, 4000);
  const cards = await b.eval(`[...document.querySelectorAll('.samples__card')].map((c) => c.dataset.sample)`);
  check('the Samples dialog opens with the six cards', JSON.stringify(cards) === JSON.stringify(Object.keys(EXPECT)), cards);
  for (const id of Object.keys(EXPECT)) {
    const got = await b.eval(`(async () => { const { actions, store } = window.__nb3; await actions.openSample(${JSON.stringify(id)}); return store.state.doc ? store.state.doc.layers.length : -1; })()`);
    check(`sample ${id} opens with ${EXPECT[id]} layers under the sub-path`, got === EXPECT[id], got);
  }

  // ---- FIX-D (15 Dec 2026): the sentences of no-server mode, and the way back, in the real page ----
  const E = (x) => b.eval(x);
  const VIDEO_WEB = 'Video needs the studio running on your computer (node server.js).';
  await E(`(async () => { const { actions } = window.__nb3; await actions.openSample('paper-theatre'); await actions.openSample('night-city'); return 1; })()`);
  await b.sleep(500);
  await E(`document.querySelector('[data-act="export"]').click()`);
  await b.sleep(200);
  const vid = await E(`(() => { const it = [...document.querySelectorAll('#popRoot .pop [role="menuitem"]')].find((e) => e.textContent.trim().startsWith('Video of a move')); return it ? { tip: it.dataset.tip || null, dis: it.getAttribute('aria-disabled') } : null; })()`);
  check('D2 no-server mode (real page): the greyed "Video of a move…" item says "' + VIDEO_WEB + '"', vid && vid.dis === 'true' && vid.tip === VIDEO_WEB, vid);
  await E(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await E(`document.getElementById('spendBtn').click()`);
  await b.sleep(400);
  const foot = await E(`(() => { const f = document.querySelector('#popRoot .pop--log .log__foot'); return f ? f.textContent : null; })()`);
  check('D3 no-server mode (real page): the Spent footer says where the calls are kept (this browser, the last 200)', foot === 'All time $0.00. Calls made from this page are kept in this browser (the last 200).', foot);
  await E(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
  await b.sleep(150);

  // D4: two samples open, press the way back: tip and toast name the picture, Undo brings the first one back
  const nameNow = () => E('window.__nb3.store.state.doc.name');
  const wayTip = () => E(`(() => { const x = document.querySelector('#topbar [data-act="bring-back"]'); return x && !x.hidden ? x.dataset.tip : null; })()`);
  const toastText = () => E(`[...document.querySelectorAll('#toasts .toast')].map((t) => t.querySelector('.toast__msg').textContent + '|' + ((t.querySelector('.toast__action') || {}).textContent || '')).join(' // ')`);
  const second = await nameNow();
  const first = await E('window.__nb3.store.state.caps.previous');
  check('D4 the way-back tip names the previous picture: Bring back "<name>"', first && (await wayTip()) === `Bring back "${first}"`, { first, tip: await wayTip() });
  await E(`document.querySelector('#topbar [data-act="bring-back"]').click()`);
  await b.waitFor(`window.__nb3.store.state.doc.name === ${JSON.stringify(first)}`, 6000).catch(() => {});
  await b.sleep(300);
  const afterPress = await nameNow();
  const tipAfter = await wayTip();
  const toast1 = await toastText();
  check('D4 after the press the first picture is shown, the tip now names the picture just left, the toast reads Brought back "<name>". with the action Undo',
    afterPress === first && tipAfter === `Bring back "${second}"` && toast1.includes(`Brought back "${first}".|Undo`), { first, second, afterPress, tipAfter, toast1 });
  await E(`[...document.querySelectorAll('#toasts .toast__action')].find((x) => x.textContent === 'Undo').click()`);
  await b.waitFor(`window.__nb3.store.state.doc.name === ${JSON.stringify(second)}`, 6000).catch(() => {});
  await b.sleep(300);
  const afterUndo = await nameNow();
  check('D4 Undo presses the way back again: the picture that was in front before the first press is back', afterUndo === second, { second, afterUndo });

  // ---- phase 2: a decoy studio at the host root ----
  rootStatusAnswers = true;
  hits.length = 0;
  await b.goto(`${BASE}/${REPO}/app/index.html?fresh=1&nointro=1`, { waitFor: 'document.body.dataset.ready === "1" && window.__nb3', timeout: 30000 });
  await b.sleep(500);
  check('a host root that answers /api/status with { "version": 2 } does not flip the sub-path page to server mode',
    (await b.eval('window.__nb3.store.state.caps.direct')) === true && !hits.includes('/api/status'), { direct: await b.eval('window.__nb3.store.state.caps.direct'), hits: hits.filter((h) => h.includes('status')) });

  // ---- console ----
  await b.sleep(300);
  const noise = b.errors.filter((e) => !/favicon\.ico/.test(e) && !new RegExp('status of 404 .*:' + PORT + '/' + REPO + '/app/api/status$').test(e));
  check('no console error other than the host\'s 404 for the status probe (and favicon)', noise.length === 0, noise);
} catch (err) {
  check('the check ran to the end', false, String((err && err.stack) || err).slice(0, 500));
} finally {
  if (b) await b.close().catch(() => {});
  await new Promise((r) => server.close(r));
}
const linesAfter = fs.existsSync(CALL_LOG) ? fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length : 0;
check('logs/calls.jsonl has 14 lines, as at the start', linesAfter === linesBefore && linesAfter === 14, { before: linesBefore, after: linesAfter });
console.log(`RESULT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

// K2-subpath.mjs — the studio under a sub-path, the way GitHub Pages serves it (FIX-A2 A1; docs/KEY.md section 7).
//   node build/checks/K2-subpath.mjs        (take the lock first: node build/tools/lock.mjs take FIX-A2)
// A tiny static server inside this script serves the repository root under /Bresleveloper-Nano-Banana-3-Image-and-Game-Studio/
// and answers every other path with an HTML 404 page (like GitHub Pages). One hidden Chrome (build/tools/cdp.mjs).
// Phase 1: the host root has no /api/status. Phase 2: the host root answers /api/status with { "version": 2 }. The page is
// browser only (V0.1, decision 5): in neither phase does it ask for any /api/ path. The samples are read from the page's own
// list. Nothing reaches openrouter.ai; no paid route is called.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const REPO = 'Bresleveloper-Nano-Banana-3-Image-and-Game-Studio';
const EXPECT = { 'paper-theatre': 13, 'lighthouse-layers': 4, 'night-city': 11, 'under-the-sea': 11, 'desert-caravan': 11, 'example-2': 1 };
const CHOOSER = '/' + REPO + '/nano-banana-studio/'; // the first page: where the root address ends
const IMAGE = '/' + REPO + '/nano-banana-studio/image-studio/'; // where the studio lives
const PORT = 4584;
const BASE = `http://127.0.0.1:${PORT}`;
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
  // The root address ends at the chooser (V0.2); the image studio is entered from there, by its card.
  const chooserThere = 'document.readyState === "complete" && document.querySelector(\'a.card[data-studio="image"]\') && document.querySelector(\'a.card[data-studio="game"]\')';
  await b.goto(`${BASE}/${REPO}/`, { waitFor: `location.pathname === ${JSON.stringify(CHOOSER)} && ${chooserThere}`, timeout: 30000 });
  const where = await b.eval('location.pathname');
  check('opening /<repo>/ follows the root index.html to the chooser at /<repo>/nano-banana-studio/', where === CHOOSER && hits[0] === `/${REPO}/` && hits.includes(CHOOSER), { where, hits: hits.slice(0, 4) });
  await b.clickOn('a.card[data-studio="image"] .card__name');
  await b.waitFor(`location.pathname === ${JSON.stringify(IMAGE)} && document.body.dataset.ready === "1" && window.__nb3`, 30000);
  const entered = await b.eval('[location.pathname, document.body.dataset.ready]');
  check('the chooser\'s Image Studio card opens the image studio, and it booted (document.body.dataset.ready === "1")', entered[0] === IMAGE && entered[1] === '1', entered);
  await b.sleep(400);
  const capKeys = await b.eval('Object.keys(window.__nb3.store.state.caps).sort()');
  check('the caps keys are exactly browserKey, openrouter and previous (browser only: no server flags)', JSON.stringify(capKeys) === JSON.stringify(['browserKey', 'openrouter', 'previous']), capKeys);
  const apiAsks = () => hits.filter((h) => h.includes('/api/'));
  check('no request path holds /api/, under the sub-path or at the host root', apiAsks().length === 0, apiAsks());

  await b.eval(`window.__nb3.actions.showSamples()`);
  await b.waitFor(`document.body.classList.contains('has-modal')`, 4000);
  const entries = await b.eval(`window.__nb3.actions.listSamples().map((s) => ({ id: s.id, name: s.name, note: s.note, file: s.file, thumb: s.thumb }))`);
  const cards = await b.eval(`[...document.querySelectorAll('.samples__card')].map((c) => ({ id: c.dataset.sample, name: c.querySelector('.samples__name').textContent, note: c.querySelector('.samples__note').textContent, src: c.querySelector('img') ? c.querySelector('img').src : null }))`);
  check('the list holds the six samples, in order', JSON.stringify(entries.map((s) => s.id)) === JSON.stringify(Object.keys(EXPECT)), entries.map((s) => s.id));
  check('the Samples dialog shows one card for each entry of the list: its id, name, note and its thumbnail',
    entries.length > 0 && cards.length === entries.length && entries.every((s, i) => cards[i].id === s.id && cards[i].name === s.name && cards[i].note === s.note
      && cards[i].src !== null && cards[i].src.endsWith(s.thumb.replace(/^\./, ''))), { entries, cards });
  for (const s of entries) {
    // "fresh": another picture took the table, so a failed open cannot pass on the count of the one before it.
    const got = await b.eval(`(async () => { const { actions, store } = window.__nb3; const before = store.state.doc; await actions.openSample(${JSON.stringify(s.id)}); const doc = store.state.doc; return { fresh: Boolean(doc) && doc !== before, layers: doc ? doc.layers.length : -1 }; })()`);
    check(`sample ${s.id} opens with ${EXPECT[s.id]} layer(s) under the sub-path`, got.fresh && got.layers === EXPECT[s.id], got);
  }

  // ---- FIX-D (15 Dec 2026): the sentences of the static page, and the way back, in the real page ----
  const E = (x) => b.eval(x);
  // the first and the last entry: the first one's layer is moved, so that it is worth keeping and can be brought back
  const firstId = JSON.stringify(entries[0].id);
  const lastId = JSON.stringify(entries[entries.length - 1].id);
  await E(`(async () => { const { actions, store } = window.__nb3; await actions.openSample(${firstId}); const l = store.state.doc.layers[0]; store.updateLayer(l.id, { t: { x: l.t.x + 10 } }, { label: 'Move layer' }); await actions.openSample(${lastId}); return 1; })()`);
  await b.sleep(500);
  await E(`document.querySelector('[data-act="export"]').click()`);
  await b.sleep(200);
  const items = await E(`[...document.querySelectorAll('#popRoot .pop [role="menuitem"]')].map((e) => e.textContent.trim())`);
  check('D2 static page (real page): no Export item starts with "Video" (removed in V0.1, decision 4)', items.length > 0 && !items.some((t) => t.startsWith('Video')), items);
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

  // ---- the old addresses: each lands on the new one, the query and the hash kept ----
  const booted = 'document.body.dataset.ready === "1" && window.__nb3';
  for (const [old, now, ready] of [
    ['app/?fresh=1&nointro=1#old-link', '?fresh=1&nointro=1#old-link', booted],
    ['app/index.html?fresh=1&nointro=1&stretch=0.4#old-link', '?fresh=1&nointro=1&stretch=0.4#old-link', booted],
    ['app/tutorial.html?from=old#old-link', 'tutorial.html?from=old#old-link', 'document.querySelector("ol.tut__steps")'],
  ]) {
    hits.length = 0;
    await b.goto(`${BASE}/${REPO}/${old}`, { waitFor: `location.pathname.startsWith(${JSON.stringify(IMAGE)}) && ${ready}`, timeout: 30000 }).catch(() => {});
    const landed = await b.eval('location.pathname + location.search + location.hash');
    check(`the old address ${old} lands on the image studio's ${now}`, landed === IMAGE + now && hits[0] === `/${REPO}/${old.split('?')[0]}`, { landed, first: hits[0] });
  }
  await b.send('Emulation.setScriptExecutionDisabled', { value: true });
  for (const [old, now] of [['app/', ''], ['app/tutorial.html', 'tutorial.html']]) {
    await b.goto(`${BASE}/${REPO}/${old}`, { waitFor: `location.pathname === ${JSON.stringify(IMAGE + now)}`, timeout: 15000 }).catch(() => {});
    const landed = await b.eval('location.pathname');
    check(`without scripts the old address ${old} still lands on ${now || 'the image studio'}`, landed === IMAGE + now, landed);
  }
  await b.send('Emulation.setScriptExecutionDisabled', { value: false });

  // ---- phase 2: a decoy studio at the host root ----
  rootStatusAnswers = true;
  hits.length = 0;
  await b.goto(`${BASE}${IMAGE}index.html?fresh=1&nointro=1`, { waitFor: 'document.body.dataset.ready === "1" && window.__nb3', timeout: 30000 });
  await b.sleep(500);
  check('a host root that answers /api/status with { "version": 2 } is never asked: no request path holds /api/ at all',
    hits.includes(IMAGE + 'index.html') && apiAsks().length === 0, apiAsks());

  // ---- console ----
  await b.sleep(300);
  const noise = b.errors.filter((e) => !/favicon\.ico/.test(e));
  check('no console error (favicon aside)', noise.length === 0, noise);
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

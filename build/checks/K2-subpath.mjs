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

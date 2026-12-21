// K1-key.mjs — the OpenRouter key in the page, server mode and no-server mode (docs/KEY.md sections 2 to 4).
//   node build/checks/K1-key.mjs        (take the lock first: node build/tools/lock.mjs take KEY-S)
// Starts, hidden: a fake OpenRouter on 127.0.0.1 (inside this script), the real server.js on port 4582 (NB3_OPENROUTER_BASE
// = the fake, NB3_LOG_FILE = a temp file), build/tools/static.mjs on port 4583, and one hidden Chrome (build/tools/cdp.mjs).
// Nothing reaches openrouter.ai: in no-server mode every https://openrouter.ai/* request is caught with CDP Fetch and
// answered or failed by this script. No paid call, logs/calls.jsonl is not touched. Prints "RESULT: n passed, m failed".
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SERVER_PORT = 4582;
const STATIC_PORT = 4583;
const KEY = 'sk-or-v1-K1KEY0123456789abcdef0123456789';
const OTHER_KEY = 'sk-or-v1-OTHERKEY123456789abcdef0123456';
const NO_KEY = 'No OpenRouter key. Add yours with the Key button in the top bar.';
const UNREACHABLE = 'The browser could not reach openrouter.ai. Check your connection. If it keeps failing, OpenRouter may not accept calls from a web page: run the studio on your computer with node server.js.';
const NO_SVG = 'Layered SVG straight from Google needs the studio server.';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CALL_LOG = path.join(ROOT, 'logs', 'calls.jsonl');
const logLinesBefore = fs.existsSync(CALL_LOG) ? fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length : 0;

let n = 0;
let passed = 0;
let failed = 0;
function check(name, ok, got) {
  n++;
  if (ok) passed++; else failed++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${n}. ${name}${ok ? '' : ' :: got ' + JSON.stringify(got)}`);
}
const j = (v) => JSON.stringify(v);

// ---- the fake OpenRouter (server mode: the real server.js talks to it) ----
const seen = [];
let slowMs = 0;
const fake = http.createServer((rq, rs) => {
  const chunks = [];
  rq.on('data', (c) => chunks.push(c));
  rq.on('end', () => {
    seen.push({ method: rq.method, url: rq.url, auth: rq.headers.authorization, body: Buffer.concat(chunks).toString('utf8') });
    const reply = () => {
      rs.writeHead(200, { 'Content-Type': 'application/json' });
      if (rq.url === '/key') rs.end(j({ data: { label: 'k1 test key', limit: 5, limit_remaining: 4.25, usage: 0.75, is_free_tier: false } }));
      else rs.end(j({ data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } }));
    };
    if (slowMs) setTimeout(reply, slowMs); else reply();
  });
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
const fakePort = fake.address().port;

const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'k1-'));
const children = [];
function start(args, env, marker) {
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, args, { cwd: ROOT, windowsHide: true, env: { ...process.env, ...env } });
    children.push(c);
    let out = '';
    const timer = setTimeout(() => reject(new Error('no start line: ' + out.slice(-200))), 20000);
    c.stdout.on('data', (d) => { out += d; if (out.includes(marker)) { clearTimeout(timer); resolve(c); } });
    c.stderr.on('data', (d) => { out += d; });
    c.on('exit', (code) => { clearTimeout(timer); reject(new Error('exited ' + code + ': ' + out.slice(-200))); });
  });
}

let browser = null;
try {
  await start(['server.js'], { NB3_PORT: String(SERVER_PORT), NB3_OPENROUTER_BASE: `http://127.0.0.1:${fakePort}`, NB3_LOG_FILE: path.join(temp, 'calls.jsonl') }, 'NB3 Studio on');
  await start(['build/tools/static.mjs', String(STATIC_PORT)], {}, 'static on');
  browser = await launch({ width: 1280, height: 800 });
  const b = browser;
  const ev = (code) => b.eval(code);
  // runs an async body in the page with the api and key modules of THIS page load (fresh instances, mode unknown)
  const load = async (url) => {
    await b.goto(url, { timeout: 30000 });
    await ev(`localStorage.clear(); (async () => { window.__api = await import('./js/nb3/api.js?k1=' + Date.now()); window.__key = await import('./js/nb3/key.js'); })()`);
  };
  const attempt = (body) => ev(`(async () => { try { const v = await (${body}); return { ok: true, v }; } catch (e) { return { ok: false, message: e.message, status: e.status === undefined ? 'none' : e.status }; } })()`);

  // ================= server mode =================
  await load(`http://127.0.0.1:${SERVER_PORT}/index.html?nointro=1`);
  const st = await ev(`__api.getStatus()`);
  check('server mode: getStatus().direct is false, mode() is "server", the server fields are there',
    st.direct === false && (await ev('__api.mode()')) === 'server' && typeof st.openrouterEnv === 'boolean' && st.imageModel === 'google/gemini-nano-banana-3', st);

  await ev(`__key.setKey(${j(KEY)})`);
  let r = await attempt(`__api.requestImage({ prompt: 'k1 server mode' })`);
  let last = seen[seen.length - 1];
  check('server mode: with a stored key, requestImage reaches the fake upstream as "Bearer <key>" on /images and answers the server shape',
    r.ok && r.v.image === 'data:image/png;base64,QUJD' && r.v.cost === 0.04 && last && last.url === '/images' && last.auth === 'Bearer ' + KEY, { r, last });

  r = await attempt(`__api.checkKey()`);
  last = seen[seen.length - 1];
  const want = { ok: true, source: 'page', label: 'k1 test key', limit: 5, limitRemaining: 4.25, usage: 0.75, isFreeTier: false };
  check('server mode: checkKey() answers the KEY.md section 2 shape (stored key sent as Bearer to /key)', r.ok && j(r.v) === j(want) && last.url === '/key' && last.auth === 'Bearer ' + KEY, { r, last });
  r = await attempt(`__api.checkKey(${j(OTHER_KEY)})`);
  last = seen[seen.length - 1];
  check('server mode: checkKey(key) uses the given key, not the stored one', r.ok && last.url === '/key' && last.auth === 'Bearer ' + OTHER_KEY, { r, last });

  const before = seen.length;
  r = await attempt(`__api.requestImage({ prompt: 'k1 aborted before', signal: AbortSignal.abort() })`);
  check('server mode: an already-aborted signal rejects "Stopped." with no status and sends nothing', !r.ok && r.message === 'Stopped.' && r.status === 'none' && seen.length === before, { r, sent: seen.length - before });
  slowMs = 1500;
  r = await attempt(`(async () => { const c = new AbortController(); setTimeout(() => c.abort(), 300); return __api.requestImage({ prompt: 'k1 slow', signal: c.signal }); })()`);
  slowMs = 0;
  check('server mode: an abort during a slow answer rejects "Stopped." with no status', !r.ok && r.message === 'Stopped.' && r.status === 'none', r);
  await sleep(1300);

  // ================= FIX-A2 A3: on localhost a failed first /api/status is asked once more after 800 ms =================
  {
    const statusAsks = [];
    let failFirst = false;
    const off = b.on('Fetch.requestPaused', (p) => {
      if (!new URL(p.request.url).pathname.endsWith('/api/status')) { b.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {}); return; }
      statusAsks.push(Date.now());
      if (failFirst && statusAsks.length === 1) b.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionRefused' }).catch(() => {});
      else b.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
    });
    await b.send('Fetch.enable', { patterns: [{ urlPattern: `http://127.0.0.1:${SERVER_PORT}/*api/status*` }] });
    await b.goto(`http://127.0.0.1:${SERVER_PORT}/index.html?nointro=1`, { timeout: 30000 });
    await ev(`localStorage.clear(); (async () => { window.__api = await import('./js/nb3/api.js?k1a3=' + Date.now()); })()`);
    await sleep(300);
    statusAsks.length = 0;
    failFirst = true; // the page has booted: from now on the first ask fails
    const s3 = await ev(`__api.getStatus()`);
    check('A3: on 127.0.0.1 a first /api/status that fails is asked again (2 asks, 800 ms apart or more) and the page stays in server mode',
      s3.direct === false && (await ev('__api.mode()')) === 'server' && statusAsks.length === 2 && statusAsks[1] - statusAsks[0] >= 750, { s3, asks: statusAsks.length, gap: statusAsks[1] - statusAsks[0] });
    await b.send('Fetch.disable');
    off();
  }
  // off localhost there is one probe only (api.js run in Node with a fake page: another host name, a counting fetch)
  {
    let asks = 0;
    const seenUrls = [];
    globalThis.location = { hostname: 'user.github.io' };
    globalThis.document = { baseURI: 'https://user.github.io/Repo/app/' };
    globalThis.fetch = async (u) => { asks++; seenUrls.push(String(u)); throw new TypeError('down'); };
    const t0 = Date.now();
    const apiOff = await import(pathToFileURL(path.join(ROOT, 'app', 'js', 'nb3', 'api.js')).href + '?k1off=' + Date.now());
    const sOff = await apiOff.getStatus();
    check('A3: off localhost (user.github.io) a failed /api/status is asked once, at once, and means no-server mode',
      sOff.direct === true && asks === 1 && Date.now() - t0 < 700, { asks, ms: Date.now() - t0 });
    check('A1: the probe URL is relative to the page: https://user.github.io/Repo/app/api/status', seenUrls[0] === 'https://user.github.io/Repo/app/api/status', seenUrls);
    delete globalThis.location; delete globalThis.document;
  }

  // ================= no-server mode =================
  const openrouterRequests = [];
  let mode = 'fail'; // 'fail' | 'fulfill' | 'hold'
  const held = [];
  const cors = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }, { name: 'Access-Control-Allow-Methods', value: '*' }, { name: 'Content-Type', value: 'application/json' }];
  const answers = {
    '/api/v1/images': { data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } },
    '/api/v1/chat/completions': { choices: [{ message: { content: '{"parts":[{"name":"Boat","description":"a boat"}],"background":"sea"}' } }], usage: { cost: 0.002 } },
    '/api/v1/key': { data: { label: 'direct key', limit: null, limit_remaining: null, usage: 1.5, is_free_tier: true } },
  };
  b.on('Fetch.requestPaused', (p) => {
    const url = new URL(p.request.url);
    if (p.request.method === 'OPTIONS') { b.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 204, responseHeaders: cors, body: '' }).catch(() => {}); return; }
    openrouterRequests.push({ method: p.request.method, path: url.pathname, headers: p.request.headers, body: p.request.postData || '' });
    if (mode === 'hold') { held.push(p.requestId); return; }
    if (mode === 'fulfill' && answers[url.pathname]) {
      b.send('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: cors, body: Buffer.from(j(answers[url.pathname])).toString('base64') }).catch(() => {});
      return;
    }
    b.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'ConnectionRefused' }).catch(() => {});
  });
  await b.send('Fetch.enable', { patterns: [{ urlPattern: 'https://openrouter.ai/*' }] });

  await load(`http://127.0.0.1:${STATIC_PORT}/index.html?nointro=1`);
  await sleep(1500); // the app boots and asks for its status
  const direct = await ev(`__api.getStatus()`);
  const toasts = await ev(`document.querySelectorAll('.toast--error').length`);
  check('no-server mode: getStatus().direct is true, mode() is "direct", everything else off, no error toast', direct.direct === true && (await ev('__api.mode()')) === 'direct' && direct.openrouter === false && direct.ffmpeg === false && toasts === 0, { direct, toasts });

  openrouterRequests.length = 0;
  r = await attempt(`__api.requestImage({ prompt: 'k1 no key' })`);
  const r2 = await attempt(`__api.requestDetect({ image: 'data:image/png;base64,AAAA' })`);
  await sleep(300);
  check('no-server mode, no key: requestImage and requestDetect reject with the no-key sentence and the browser makes NO request to openrouter.ai',
    !r.ok && r.message === NO_KEY && !r2.ok && r2.message === NO_KEY && openrouterRequests.length === 0, { r, r2, requests: openrouterRequests.length });

  await ev(`__key.setKey(${j(KEY)})`);
  mode = 'fulfill';
  openrouterRequests.length = 0;
  r = await attempt(`__api.requestImage({ prompt: 'k1 direct', aspect: '16:9', size: '2K', images: ['data:image/png;base64,AAAA'], background: 'transparent', purpose: 'cutout' })`);
  let q = openrouterRequests[0];
  const body = q && (() => { try { return JSON.parse(q.body); } catch { return null; } })();
  check('no-server mode, stored key: requestImage posts to /api/v1/images with "Authorization: Bearer <key>"',
    q && q.method === 'POST' && q.path === '/api/v1/images' && q.headers.Authorization === 'Bearer ' + KEY, q);
  check('no-server mode: the body has the server\'s payload fields (model, prompt, resolution, aspect_ratio, input_references, background)',
    body && body.model === 'google/gemini-nano-banana-3' && body.prompt === 'k1 direct' && body.resolution === '2K' && body.aspect_ratio === '16:9'
      && Array.isArray(body.input_references) && body.input_references[0].type === 'image_url' && body.input_references[0].image_url.url === 'data:image/png;base64,AAAA' && body.background === 'transparent', body);
  check('no-server mode: the answer comes back in the server\'s shape ({image, mediaType, cost, usage, ms})',
    r.ok && r.v.image === 'data:image/png;base64,QUJD' && r.v.mediaType === 'image/png' && r.v.cost === 0.04 && typeof r.v.ms === 'number' && r.v.usage && r.v.usage.cost === 0.04, r);
  const stored = await ev(`JSON.parse(localStorage.getItem('nb3.directLog') || '[]')`);
  check('no-server mode: one entry lands in localStorage["nb3.directLog"] with { ts, what, model, ms, cost, ok }',
    stored.length === 1 && stored[0].what === 'Cut-out' && stored[0].model === 'google/gemini-nano-banana-3' && stored[0].cost === 0.04 && stored[0].ok === true && typeof stored[0].ts === 'string' && typeof stored[0].ms === 'number', stored);
  r = await attempt(`__api.requestLog()`);
  check('no-server mode: requestLog() reads it in the server\'s shape (entries newest first, total)', r.ok && r.v.entries.length === 1 && r.v.entries[0].what === 'Cut-out' && r.v.total === 0.04, r);

  openrouterRequests.length = 0;
  r = await attempt(`__api.requestDetect({ image: 'data:image/png;base64,AAAA', max: 5 })`);
  q = openrouterRequests[0];
  const dbody = q && (() => { try { return JSON.parse(q.body); } catch { return null; } })();
  check('no-server mode: requestDetect posts the server\'s chat payload to /api/v1/chat/completions and returns {parts, background, cost}',
    r.ok && r.v.parts.length === 1 && r.v.parts[0].name === 'Boat' && r.v.background === 'sea' && r.v.cost === 0.002 && q && q.path === '/api/v1/chat/completions' && q.headers.Authorization === 'Bearer ' + KEY
      && dbody && dbody.model === 'google/gemini-3.5-flash-lite' && dbody.temperature === 0.2 && dbody.max_tokens === 900 && dbody.response_format.type === 'json_object' && dbody.messages[0].content[0].text.includes('3 to 5 items'), { r, q: q && q.path });

  openrouterRequests.length = 0;
  r = await attempt(`__api.checkKey()`);
  q = openrouterRequests[0];
  check('no-server mode: checkKey() GETs /api/v1/key with Bearer and answers the section 2 shape (missing values null)',
    r.ok && j(r.v) === j({ ok: true, source: 'page', label: 'direct key', limit: null, limitRemaining: null, usage: 1.5, isFreeTier: true }) && q && q.method === 'GET' && q.path === '/api/v1/key' && q.headers.Authorization === 'Bearer ' + KEY, { r, q });

  r = await attempt(`__api.requestSvgLayers({ prompt: 'k1 svg' })`);
  check('no-server mode: requestSvgLayers rejects "Layered SVG straight from Google needs the studio server."', !r.ok && r.message === NO_SVG, r);

  mode = 'fail';
  r = await attempt(`__api.requestImage({ prompt: 'k1 unreachable' })`);
  check('no-server mode: a request failed with Fetch.failRequest → the "could not reach" sentence (status 0)', !r.ok && r.message === UNREACHABLE && r.status === 0, r);

  openrouterRequests.length = 0;
  r = await attempt(`__api.requestImage({ prompt: 'k1 aborted before', signal: AbortSignal.abort() })`);
  check('no-server mode: an already-aborted signal rejects "Stopped." with no status and makes no request', !r.ok && r.message === 'Stopped.' && r.status === 'none' && openrouterRequests.length === 0, { r, requests: openrouterRequests.length });
  mode = 'hold';
  await b.send('Network.enable');
  const cancelled = [];
  b.on('Network.loadingFailed', (p) => { if (p.canceled) cancelled.push(p.requestId); });
  const heldNet = [];
  b.on('Fetch.requestPaused', (p) => { if (mode === 'hold' && p.request.method !== 'OPTIONS') heldNet.push(p.networkId); });
  await ev(`delete AbortSignal.any`); // an older browser: the Stop signal must still reach the fetch (FIX-A2 A6)
  const noAny = await ev(`typeof AbortSignal.any`);
  const logCount = () => ev(`JSON.parse(localStorage.getItem('nb3.directLog') || '[]').length`);
  const logBeforeStop = await logCount();
  const holdStart = Date.now();
  r = await attempt(`(async () => { const c = new AbortController(); setTimeout(() => c.abort(), 300); return __api.requestImage({ prompt: 'k1 hold', signal: c.signal }); })()`);
  check('no-server mode: an abort while the request is pending rejects "Stopped." with no status', !r.ok && r.message === 'Stopped.' && r.status === 'none' && openrouterRequests.length === 1, { r, requests: openrouterRequests.length });
  await sleep(300);
  const holdMs = Date.now() - holdStart - 300;
  check('A6: (AbortSignal.any removed from the page) the Stop cancels the pending request at once (under 5 s, not at the 330 s timeout)', noAny === 'undefined' && heldNet.length === 1 && cancelled.includes(heldNet[0]) && holdMs < 5000, { noAny, held: heldNet.length, cancelled: cancelled.length, holdMs });
  const logAfterStop = await ev(`JSON.parse(localStorage.getItem('nb3.directLog') || '[]')`);
  check('A6: a stopped call writes exactly one log entry with ok:false', logAfterStop.length === logBeforeStop + 1 && logAfterStop[logAfterStop.length - 1].ok === false && logAfterStop[logAfterStop.length - 1].what === 'Picture', { before: logBeforeStop, after: logAfterStop.length });
  for (const id of held) await b.send('Fetch.failRequest', { requestId: id, errorReason: 'Aborted' }).catch(() => {});

  const keyJs = await ev(`(() => { const k = __key; localStorage.clear(); return [k.getKey(), k.setKey('  ' + ${j(KEY)} + '  '), k.getKey(), k.looksLikeKey('short'), k.looksLikeKey(${j(KEY)}), k.maskKey(${j(KEY)}), k.maskKey(''), (k.setKey(''), k.getKey())]; })()`);
  check('key.js: getKey / setKey (trims, empty clears) / looksLikeKey / maskKey', j(keyJs) === j(['', KEY, KEY, false, true, KEY.slice(0, 9) + '…' + KEY.slice(-4), '', '']), keyJs);
} catch (err) {
  check('the check ran to the end', false, String(err && err.stack || err).slice(0, 500));
} finally {
  if (browser) await browser.close().catch(() => {});
  for (const c of children) { try { c.removeAllListeners('exit'); c.kill(); } catch { /* already gone */ } }
  await new Promise((r) => fake.close(r));
  fs.rmSync(temp, { recursive: true, force: true });
}
const logLinesAfter = fs.existsSync(CALL_LOG) ? fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length : 0;
check('logs/calls.jsonl has the same number of lines as at the start (14 expected)', logLinesAfter === logLinesBefore && logLinesAfter === 14, { before: logLinesBefore, after: logLinesAfter });
console.log(`RESULT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

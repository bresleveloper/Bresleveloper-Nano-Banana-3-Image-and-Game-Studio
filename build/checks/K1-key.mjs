// K1-key.mjs — the OpenRouter key in the page (docs/KEY.md sections 2 to 4). The page is browser only (V0.1, decision 5):
// served by server.js or by a static host, it talks to openrouter.ai itself and never calls the studio server.
//   node build/checks/K1-key.mjs        (take the lock first: node build/tools/lock.mjs take KEY-S)
// Starts, hidden: a fake OpenRouter on 127.0.0.1 (inside this script, behind server.js: it must see nothing), the real
// server.js on port 4582 (NB3_OPENROUTER_BASE = the fake, NB3_LOG_FILE = a temp file), build/tools/static.mjs on port 4583,
// and one hidden Chrome (build/tools/cdp.mjs). Nothing reaches openrouter.ai: from before the first page every
// https://openrouter.ai/* request is caught with CDP Fetch and answered, held or failed by this script. No paid call,
// logs/calls.jsonl is not touched. Prints "RESULT: n passed, m failed".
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
const UNREACHABLE = 'The browser could not reach openrouter.ai. Check your connection.';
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

// ---- the fake OpenRouter behind server.js: the page no longer calls the server, so nothing may arrive here ----
const seen = [];
const fake = http.createServer((rq, rs) => {
  const chunks = [];
  rq.on('data', (c) => chunks.push(c));
  rq.on('end', () => {
    seen.push({ method: rq.method, url: rq.url, auth: rq.headers.authorization, body: Buffer.concat(chunks).toString('utf8') });
    rs.writeHead(200, { 'Content-Type': 'application/json' });
    if (rq.url === '/key') rs.end(j({ data: { label: 'k1 test key', limit: 5, limit_remaining: 4.25, usage: 0.75, is_free_tier: false } }));
    else rs.end(j({ data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } }));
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
  // runs an async body in the page with the api and key modules of THIS page load (fresh api instance)
  const load = async (url) => {
    await b.goto(url, { timeout: 30000 });
    await ev(`localStorage.clear(); (async () => { window.__api = await import('./js/nb3/api.js?k1=' + Date.now()); window.__key = await import('./js/nb3/key.js'); })()`);
  };
  const attempt = (body) => ev(`(async () => { try { const v = await (${body}); return { ok: true, v }; } catch (e) { return { ok: false, message: e.message, status: e.status === undefined ? 'none' : e.status }; } })()`);

  // Recorded from before the first page: every URL the pages ask for, and every openrouter.ai request (caught).
  const asked = [];
  await b.send('Network.enable');
  b.on('Network.requestWillBeSent', (p) => asked.push(p.request.url));
  const openrouterRequests = [];
  let mode = 'fulfill'; // 'fail' | 'fulfill' | 'hold'
  const held = [];
  const cors = [{ name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' }, { name: 'Access-Control-Allow-Methods', value: '*' }, { name: 'Content-Type', value: 'application/json' }];
  // the page server.js serves: the values of the Node fake above
  const servedAnswers = {
    '/api/v1/images': { data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } },
    '/api/v1/key': { data: { label: 'k1 test key', limit: 5, limit_remaining: 4.25, usage: 0.75, is_free_tier: false } },
  };
  // the page on the static host
  const staticAnswers = {
    '/api/v1/images': { data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } },
    '/api/v1/chat/completions': { choices: [{ message: { content: '{"parts":[{"name":"Boat","description":"a boat"}],"background":"sea"}' } }], usage: { cost: 0.002 } },
    '/api/v1/key': { data: { label: 'direct key', limit: null, limit_remaining: null, usage: 1.5, is_free_tier: true } },
  };
  let answers = servedAnswers;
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

  // ================= the page server.js serves: browser only, so it never calls the studio server =================
  const served = `http://127.0.0.1:${SERVER_PORT}`;
  const toServer = () => asked.filter((u) => u.startsWith(served + '/') && new URL(u).pathname.includes('/api/'));
  await load(`${served}/index.html?nointro=1`);
  await sleep(1500); // the app boots
  const exp = await ev(`({ getStatus: 'getStatus' in __api, mode: 'mode' in __api, requestImage: typeof __api.requestImage })`);
  check('served by server.js: api.js exports no getStatus and no mode, the page asks the server nothing under api/, and the fake upstream sees 0 requests',
    exp.requestImage === 'function' && !exp.getStatus && !exp.mode && asked.some((u) => u.startsWith(served + '/')) && toServer().length === 0 && seen.length === 0,
    { exp, toServer: toServer(), upstream: seen.length });

  await ev(`__key.setKey(${j(KEY)})`);
  openrouterRequests.length = 0;
  let r = await attempt(`__api.requestImage({ prompt: 'k1 server mode' })`);
  let last = openrouterRequests[openrouterRequests.length - 1];
  check('served by server.js: with a stored key, requestImage reaches openrouter.ai as "Bearer <key>" on /api/v1/images, not through the server, and answers the same shape',
    r.ok && r.v.image === 'data:image/png;base64,QUJD' && r.v.cost === 0.04 && last && last.path === '/api/v1/images' && last.headers.Authorization === 'Bearer ' + KEY && seen.length === 0, { r, last, upstream: seen.length });

  r = await attempt(`__api.checkKey()`);
  last = openrouterRequests[openrouterRequests.length - 1];
  const want = { ok: true, source: 'page', label: 'k1 test key', limit: 5, limitRemaining: 4.25, usage: 0.75, isFreeTier: false };
  check('served by server.js: checkKey() answers the KEY.md section 2 shape (stored key sent as Bearer to /api/v1/key)', r.ok && j(r.v) === j(want) && last && last.path === '/api/v1/key' && last.headers.Authorization === 'Bearer ' + KEY && seen.length === 0, { r, last });
  r = await attempt(`__api.checkKey(${j(OTHER_KEY)})`);
  last = openrouterRequests[openrouterRequests.length - 1];
  check('served by server.js: checkKey(key) uses the given key, not the stored one', r.ok && last && last.path === '/api/v1/key' && last.headers.Authorization === 'Bearer ' + OTHER_KEY && seen.length === 0, { r, last });

  const before = openrouterRequests.length;
  r = await attempt(`__api.requestImage({ prompt: 'k1 aborted before', signal: AbortSignal.abort() })`);
  await sleep(200);
  check('served by server.js: an already-aborted signal rejects "Stopped." with no status and sends nothing', !r.ok && r.message === 'Stopped.' && r.status === 'none' && openrouterRequests.length === before && seen.length === 0, { r, sent: openrouterRequests.length - before });
  mode = 'hold'; // the slow answer: the request is held and never answered before the Stop
  r = await attempt(`(async () => { const c = new AbortController(); setTimeout(() => c.abort(), 300); return __api.requestImage({ prompt: 'k1 slow', signal: c.signal }); })()`);
  mode = 'fulfill';
  check('served by server.js: an abort during a slow answer rejects "Stopped." with no status', !r.ok && r.message === 'Stopped.' && r.status === 'none' && held.length === 1, { r, held: held.length });
  for (const id of held.splice(0)) await b.send('Fetch.failRequest', { requestId: id, errorReason: 'Aborted' }).catch(() => {});

  // ================= no probe of the studio server =================
  asked.length = 0;
  await b.goto(`${served}/index.html?nointro=1`, { timeout: 30000 });
  await sleep(2000);
  const probes = asked.filter((u) => u.includes('api/status'));
  check('served by server.js: no request for api/status in 2 s', asked.length > 0 && probes.length === 0, { probes, requests: asked.length });
  // the module in Node, with a fake page on a static host: importing it asks nothing
  {
    let asks = 0;
    const realFetch = globalThis.fetch;
    globalThis.location = { hostname: 'user.github.io' };
    globalThis.document = { baseURI: 'https://user.github.io/Repo/app/' };
    globalThis.fetch = async () => { asks++; throw new TypeError('down'); };
    const apiOff = await import(pathToFileURL(path.join(ROOT, 'nano-banana-studio', 'image-studio', 'js', 'nb3', 'api.js')).href + '?k1off=' + Date.now());
    await sleep(100);
    check('the Node import of api.js (a fake page on user.github.io) calls fetch 0 times and exports no getStatus',
      typeof apiOff.requestImage === 'function' && asks === 0 && !('getStatus' in apiOff), { asks, exports: Object.keys(apiOff) });
    globalThis.fetch = realFetch;
    delete globalThis.location; delete globalThis.document;
  }
  const apiText = fs.readFileSync(path.join(ROOT, 'nano-banana-studio', 'image-studio', 'js', 'nb3', 'api.js'), 'utf8');
  check('the text of api.js holds no api/status', !apiText.includes('api/status'), apiText.split('\n').filter((l) => l.includes('api/status')));

  // ================= the page on a static host =================
  answers = staticAnswers;
  mode = 'fail';
  openrouterRequests.length = 0;
  await load(`http://127.0.0.1:${STATIC_PORT}/index.html?nointro=1`);
  await sleep(1500); // the app boots and reads the key flags from this browser
  const capKeys = await ev(`Object.keys(window.__nb3.store.state.caps).sort()`);
  const caps = await ev(`window.__nb3.store.state.caps`);
  const toasts = await ev(`document.querySelectorAll('.toast--error').length`);
  check('static host: the caps keys are exactly browserKey, openrouter and previous, with no stored key openrouter and browserKey are false, and no error toast shows',
    j(capKeys) === j(['browserKey', 'openrouter', 'previous']) && caps.openrouter === false && caps.browserKey === false && toasts === 0, { capKeys, caps, toasts });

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

  const svg = await ev(`(async () => { const d = await import('./js/nb3/direct.js'); return { api: 'requestSvgLayers' in __api, direct: 'directSvgLayers' in d, loaded: typeof d.directImage }; })()`);
  check('requestSvgLayers is not exported by api.js, and directSvgLayers not by direct.js (removed in V0.1, decision 5)', !svg.api && !svg.direct && svg.loaded === 'function', svg);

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

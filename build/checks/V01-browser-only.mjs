// V01-browser-only.mjs — N5 (V0.1, decision 5): the studio runs in the browser alone and makes no server call.
//   node build/checks/V01-browser-only.mjs
// Points 1 to 19 read nano-banana-studio/image-studio/: index.html, tutorial.html, css/*.css and js/**/*.js hold none of the server mode's words, and
// api.js exports the four calls only. Points 20 to 25 drive the studio on build/tools/static.mjs (port 4578) and points
// 26 to 31 do the same through server.js (port 4589): boot, Check the key with a made-up one, Save, the call log, a
// sample card and Generate. Point 32: logs/calls.jsonl has as many lines as at the start (counted, never edited).
// Nothing reaches openrouter.ai, so no paid call can happen: CDP Fetch catches every request of the page. openrouter.ai
// is answered here; an api/ path of the page's own origin is refused before it reaches the server; anything else outside
// the origin is failed. For good measure server.js also gets a fake OpenRouter and a temporary call log. Chrome and the
// servers are hidden and stopped at the end.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = path.join(ROOT, 'nano-banana-studio', 'image-studio');
const STATIC_PORT = 4578;
const SERVER_PORT = 4589;
const OPENROUTER = 'https://openrouter.ai';
const KEY = 'sk-or-v1-V01FAKEKEY0123456789abcdef0123';
const DIRECT_LINE = 'For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.';
const FOOT = '. Calls made from this page are kept in this browser (the last 200).';
const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGPQz7YCAAGhANWudHS/AAAAAElFTkSuQmCC';
const WORDS = ['/api/', 'api/status', 'X-OpenRouter-Key', 'getStatus', 'envKey', 'openrouterEnv', 'gemini:', 'caps.gemini', 'ffmpeg',
  'SERVER_LINE', 'ENV_LINE', 'calls.jsonl', 'start-studio', 'node server.js', 'caps.direct', 'requestSvgLayers', 'directSvgLayers', 'NO_SVG'];
const CORS = [
  { name: 'Access-Control-Allow-Origin', value: '*' },
  { name: 'Access-Control-Allow-Headers', value: 'authorization, content-type, x-title' },
  { name: 'Access-Control-Allow-Methods', value: 'GET, POST, OPTIONS' },
];
const ANSWERS = {
  'GET /api/v1/key': { data: { label: 'v01 fake', limit: null, limit_remaining: null, usage: 0, is_free_tier: false } },
  'POST /api/v1/images': { data: [{ b64_json: PNG_1X1, media_type: 'image/png' }], usage: { cost: 0.05 } },
};
const CALL_LOG = path.join(ROOT, 'logs', 'calls.jsonl');
const callLines = () => (fs.existsSync(CALL_LOG) ? fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length : 0);
const linesBefore = callLines();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = (v) => JSON.stringify(v);

let passed = 0;
let failed = 0;
let notRun = 0;
/** One line per point; `state` is true, false or 'NOT RUN' (which never counts as passed). */
function point(n, name, state, got) {
  if (state === 'NOT RUN') { notRun++; console.log(`NOT RUN ${n}. ${name} :: ${j(got)}`); return; }
  if (state) passed++; else failed++;
  console.log(`${state ? 'ok  ' : 'FAIL'} ${n}. ${name}${state ? '' : ' :: got ' + j(got)}`);
}

// ---------------------------------------------------------------- 1 to 19: what nano-banana-studio/image-studio/ says

const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/');
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true })
  .flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
const sources = [
  path.join(APP, 'index.html'), path.join(APP, 'tutorial.html'),
  ...fs.readdirSync(path.join(APP, 'css')).filter((f) => f.endsWith('.css')).map((f) => path.join(APP, 'css', f)),
  ...walk(path.join(APP, 'js')).filter((f) => f.endsWith('.js')),
];
const texts = [];
const unread = [];
for (const f of sources) {
  try { texts.push([rel(f), fs.readFileSync(f, 'utf8')]); } catch { unread.push(rel(f)); }
}
WORDS.forEach((word, i) => {
  const hits = [];
  for (const [file, text] of texts) {
    // openrouter.ai's own address holds /api/: it is the one place where it is allowed
    const body = word === '/api/' ? text.replaceAll(OPENROUTER + '/api/v1', '') : text;
    body.split('\n').forEach((line, k) => { if (line.includes(word)) hits.push(`${file}:${k + 1}`); });
  }
  const name = `nano-banana-studio/image-studio/ holds no "${word}"` + (word === '/api/' ? " outside openrouter.ai's address" : '');
  point(i + 1, name, hits.length ? false : unread.length ? 'NOT RUN' : true, hits.length ? hits.slice(0, 8) : unread);
});

{
  const name = 'nano-banana-studio/image-studio/js/nb3/api.js exports exactly checkKey, requestDetect, requestImage and requestLog';
  try {
    const api = await import(pathToFileURL(path.join(APP, 'js', 'nb3', 'api.js')).href);
    const names = Object.keys(api).sort();
    point(19, name, j(names) === j(['checkKey', 'requestDetect', 'requestImage', 'requestLog']), names);
  } catch (e) {
    point(19, name, false, String(e.message || e).slice(0, 300));
  }
}

// ---------------------------------------------------------------- 20 to 31: the studio runs

const pointNames = (label) => [
  `${label}: the caps are exactly browserKey, openrouter and previous`,
  `${label}: no request to an api/ path of the page's own origin`,
  `${label}: every request outside the origin is an openrouter.ai one, answered by the fake`,
  `${label}: Check the key sends one GET /api/v1/key with the made-up Bearer key, and the dialog says it works`,
  `${label}: the key dialog shows the browser line, and the call log's footer is the browser one`,
  `${label}: Generate sends one POST /api/v1/images with that key, and its picture opens`,
];

/**
 * Drives the studio at one origin and prints its six points (numbers first to first + 5).
 * @param {number} first the number of the first point.
 * @param {string} label the server.
 * @param {string} origin the page's origin.
 * @param {() => number} upstreamSeen how many requests reached the server's fake OpenRouter.
 */
async function drive(first, label, origin, upstreamSeen) {
  const names = pointNames(label);
  const facts = {};
  const sent = [];       // every openrouter.ai request the fake got: { method, url, auth }
  const ownApi = [];     // api/ paths of the page's own origin, refused
  const unexpected = []; // openrouter.ai requests the fake has no answer for, and anything else outside the origin
  const network = [];    // CDP Network: every http(s) request of the page
  const problems = [];
  let b = null;
  const step = async (what, fn) => {
    try { await fn(); } catch (e) { problems.push(what + ': ' + String(e.message || e).slice(0, 160)); }
  };
  try {
    b = await launch({ width: 1440, height: 900 });
    await b.send('Network.enable');
    b.on('Network.requestWillBeSent', (p) => { if (/^https?:/i.test(p.request.url)) network.push(p.request.url); });
    b.on('Fetch.requestPaused', (p) => {
      const { url: href, method, headers } = p.request;
      const url = new URL(href);
      const go = () => b.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
      const answer = (status, body, responseHeaders = []) => b.send('Fetch.fulfillRequest',
        { requestId: p.requestId, responseCode: status, responseHeaders, body: Buffer.from(body).toString('base64') }).catch(() => {});
      if (url.protocol === 'data:' || url.protocol === 'blob:') { go(); return; }
      if (url.origin === origin) {
        if (!url.pathname.includes('/api/')) { go(); return; }
        ownApi.push(method + ' ' + url.pathname);
        answer(500, 'The check refuses this route.');
        return;
      }
      if (url.origin !== OPENROUTER) {
        unexpected.push(method + ' ' + href);
        b.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
        return;
      }
      const auth = Object.entries(headers).find(([k]) => k.toLowerCase() === 'authorization');
      sent.push({ method, url: href, auth: auth ? auth[1] : null });
      if (method === 'OPTIONS') { answer(204, '', CORS); return; }
      const known = url.search === '' ? ANSWERS[method + ' ' + url.pathname] : undefined;
      const headersOut = [...CORS, { name: 'Content-Type', value: 'application/json' }];
      if (known) { answer(200, j(known), headersOut); return; }
      unexpected.push(method + ' ' + href);
      answer(500, j({ error: { message: 'The check refuses this route.' } }), headersOut);
    });
    await b.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });

    await step('boot', async () => {
      await b.goto(origin + '/?fresh=1&nointro=1', { waitFor: 'window.__nb3 && document.body.dataset.ready === "1"', timeout: 30000 });
    });
    await step('key dialog', async () => {
      await b.clickOn('#topbar [data-act="key"]');
      await b.waitFor('document.querySelector(".modal .keyfield")', 5000);
      await sleep(300); // the dialog's entrance
      facts.intro = await b.eval('document.querySelector(".modal .dlg-intro").textContent');
    });
    await step('check the key', async () => {
      await b.eval('document.querySelector(".modal .keyfield").focus()');
      await b.type(KEY);
      const before = sent.length;
      await b.clickOn('.modal [data-act="check"]');
      await b.waitFor('document.querySelector(".modal .msg--ok, .modal .msg--error")', 15000);
      facts.answer = await b.eval('document.querySelector(".modal .msg--ok, .modal .msg--error").textContent.trim()');
      facts.keyAsks = sent.slice(before);
    });
    await step('save', async () => {
      await b.clickOn('.modal [data-act="save"]');
      await b.waitFor('!document.querySelector(".modal")', 5000);
    });
    await step('call log', async () => {
      await b.clickOn('#spendBtn');
      await b.waitFor('document.querySelector(".pop--log .log__foot")', 10000);
      facts.footer = await b.eval('document.querySelector(".pop--log .log__foot").textContent');
      await b.key('Escape');
    });
    await step('sample', async () => {
      const name = await b.eval('window.__nb3.actions.listSamples().find((s) => s.id === "example-2").name');
      await b.eval('window.__nb3.actions.showSamples()');
      await b.waitFor(`document.querySelector('[data-sample="example-2"]')`, 5000);
      await sleep(300);
      await b.eval(`document.querySelector('[data-sample="example-2"]').scrollIntoView({ block: 'nearest' })`);
      await b.clickOn('[data-sample="example-2"]');
      await b.waitFor(`window.__nb3.store.state.doc && window.__nb3.store.state.doc.name === ${j(name)} && !window.__nb3.store.state.busy`, 20000);
    });
    await step('generate', async () => {
      const before = sent.length;
      facts.picture = await b.eval(`(async () => {
        const late = new Promise((_, no) => setTimeout(() => no(new Error('no answer in 30 s')), 30000));
        try { await Promise.race([window.__nb3.actions.generate({ prompt: 'a test', aspect: '1:1', size: '1K' }), late]); } catch (e) { return { error: e.message }; }
        const doc = window.__nb3.store.state.doc;
        return { source: doc.meta.source, layers: doc.layers.length, w: doc.frame.w, h: doc.frame.h };
      })()`);
      await sleep(500);
      facts.imageAsks = sent.slice(before);
    });
    await step('caps', async () => { facts.caps = await b.eval('Object.keys(window.__nb3.store.state.caps).sort()'); });
  } catch (e) {
    problems.push('browser: ' + String(e.message || e).slice(0, 160));
  } finally {
    if (b) await b.close().catch(() => {});
  }

  const why = problems.join(' | ') || 'not reached';
  const asked = (list) => (list || []).filter((r) => r.method !== 'OPTIONS');
  const one = (list, method, address) => list.length === 1 && list[0].method === method && list[0].url === address && list[0].auth === 'Bearer ' + KEY;

  point(first, names[0], facts.caps === undefined ? 'NOT RUN' : j(facts.caps) === j(['browserKey', 'openrouter', 'previous']), facts.caps === undefined ? why : facts.caps);

  const apiHits = [...new Set([...ownApi, ...network.filter((u) => new URL(u).origin === origin && new URL(u).pathname.includes('/api/'))])];
  if (upstreamSeen()) apiHits.push(`the server's fake OpenRouter got ${upstreamSeen()} request(s)`);
  point(first + 1, names[1], apiHits.length ? false : problems.length ? 'NOT RUN' : true, apiHits.length ? apiHits.slice(0, 8) : why);

  const stray = [...new Set([
    ...unexpected,
    ...network.filter((u) => ![origin, OPENROUTER].includes(new URL(u).origin)),
    ...network.filter((u) => new URL(u).origin === OPENROUTER && !sent.some((r) => r.url === u)).map((u) => 'not caught: ' + u),
  ])];
  point(first + 2, names[2], stray.length ? false : problems.length ? 'NOT RUN' : true, stray.length ? stray.slice(0, 8) : why);

  const keyAsks = asked(facts.keyAsks);
  point(first + 3, names[3],
    facts.answer === undefined ? 'NOT RUN' : one(keyAsks, 'GET', OPENROUTER + '/api/v1/key') && facts.answer === 'Key works · v01 fake · no limit',
    facts.answer === undefined ? why : { answer: facts.answer, asks: keyAsks });

  const texted = facts.intro !== undefined && facts.footer !== undefined;
  point(first + 4, names[4], texted ? facts.intro === DIRECT_LINE && facts.footer.endsWith(FOOT) : 'NOT RUN',
    texted ? { intro: facts.intro, footer: facts.footer } : why);

  const posts = asked(facts.imageAsks);
  const pic = facts.picture;
  point(first + 5, names[5],
    pic === undefined ? 'NOT RUN' : one(posts, 'POST', OPENROUTER + '/api/v1/images') && pic.source === 'nb3' && pic.layers === 1 && pic.w === 1 && pic.h === 1,
    pic === undefined ? why : { picture: pic, asks: posts });
}

const portBusy = (port) => new Promise((res) => {
  const s = net.createConnection({ host: '127.0.0.1', port });
  s.once('connect', () => { s.destroy(); res(true); });
  s.once('error', () => res(false));
});

const children = [];
process.once('exit', () => { for (const c of children) { try { c.kill(); } catch { /* gone */ } } });

/** Starts a hidden Node server and waits for its start line. */
function start(args, env, marker) {
  return new Promise((resolve, reject) => {
    const c = spawn(process.execPath, args, { cwd: ROOT, windowsHide: true, env: { ...process.env, ...env } });
    children.push(c);
    let out = '';
    const timer = setTimeout(() => reject(new Error('no start line: ' + out.slice(-200))), 20000);
    const read = (d) => { out += d; if (out.includes(marker)) { clearTimeout(timer); resolve(c); } };
    c.stdout.on('data', read);
    c.stderr.on('data', read);
    c.on('exit', (code) => { clearTimeout(timer); reject(new Error('exited ' + code + ': ' + out.slice(-200))); });
  });
}

let reached = 0; // requests that got as far as the server's fake OpenRouter: there should be none
const upstream = http.createServer((rq, rs) => {
  reached++;
  rq.resume();
  rs.writeHead(500, { 'Content-Type': 'application/json' });
  rs.end(j({ error: { message: 'The check refuses this route.' } }));
});
await new Promise((r) => upstream.listen(0, '127.0.0.1', r));
const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'v01-browser-'));

try {
  const runs = [
    { first: 20, label: 'static server', port: STATIC_PORT, args: ['build/tools/static.mjs', String(STATIC_PORT)], env: {}, marker: 'static on', seen: () => 0 },
    {
      first: 26, label: 'server.js', port: SERVER_PORT, args: ['server.js'], marker: 'NB3 Studio on', seen: () => reached,
      env: {
        NB3_PORT: String(SERVER_PORT),
        NB3_OPENROUTER_BASE: `http://127.0.0.1:${upstream.address().port}`,
        NB3_LOG_FILE: path.join(temp, 'calls.jsonl'),
      },
    },
  ];
  for (const run of runs) {
    let child = null;
    try {
      if (await portBusy(run.port)) throw new Error(`port ${run.port} is already taken`);
      child = await start(run.args, run.env, run.marker);
      await drive(run.first, run.label, `http://127.0.0.1:${run.port}`, run.seen);
    } catch (e) {
      pointNames(run.label).forEach((name, i) => point(run.first + i, name, 'NOT RUN', String(e.message || e).slice(0, 200)));
    } finally {
      if (child) child.kill();
    }
  }
} finally {
  upstream.closeAllConnections();
  await new Promise((r) => upstream.close(r));
  fs.rmSync(temp, { recursive: true, force: true });
}

const linesAfter = callLines();
point(32, 'logs/calls.jsonl has as many lines as at the start', linesAfter === linesBefore, { before: linesBefore, after: linesAfter });
console.log(`RESULT: ${passed} passed, ${failed} failed${notRun ? `, ${notRun} not run` : ''}`);
process.exit(failed || notRun ? 1 : 0);

// H1 check for the NB3 Studio server. Run from ROOT:  node build/checks/H1-check.mjs
// It starts server.js on port 4579, runs every check, then stops it. It makes no paid call:
// every /api/image and /api/detect request sent to the real server here is refused by validation
// (or by the body limit) before any upstream call; the failure sentences of the upstream calls are
// proved offline (the pure function, and the routes run in a vm sandbox with a stub fetch and a
// fake key in a temp folder). At the end it proves that exports/ and logs/calls.jsonl are as found.
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import http from 'node:http';
import { createRequire } from 'node:module';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 4579;
const HOST = '127.0.0.1';
const BASE = `http://${HOST}:${PORT}`;
const JSON_HEADERS = { 'Content-Type': 'application/json' };
const PNG_HEADERS = { 'Content-Type': 'image/png' };
const EXPORTS = path.join(ROOT, 'exports');
const CALL_LOG = path.join(ROOT, 'logs', 'calls.jsonl');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// the sentences docs/NB3.md section 2 lists
const SENTENCE = {
  key401: 'OpenRouter refused the key (401). Check it with the Key button.',
  noKey: 'No OpenRouter key. Add yours with the Key button in the top bar.',
  badKey: 'That OpenRouter key does not look right. Paste it again.',
  keyRefused: 'OpenRouter refused this key.',
  money402: 'OpenRouter says the balance is too low for this call (402).',
  tooLarge: 'That is too large to send. Try a smaller picture.',
  cutOff: 'The request was cut off. Try again.',
};
const IMAGE_WHO = 'Nano Banana 3';
const DETECT_WHO = 'The part finder';

let passed = 0;
let failed = 0;
const apiHeaders = []; // headers of every /api/ answer, for the Access-Control check

const show = (v) => (v === undefined ? 'undefined' : JSON.stringify(v));

function pass(name, extra) {
  passed++;
  console.log(`ok   ${name}${extra ? ' :: ' + extra : ''}`);
}

function bad(name, got, want) {
  failed++;
  process.exitCode = 1;
  console.log(`FAIL ${name} :: got ${show(got)} want ${show(want)}`);
}

function expect(name, cond, got, want, extra) {
  if (cond) pass(name, extra);
  else bad(name, got, want);
}

const jsonOf = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

const errorOf = (r) => (jsonOf(r.text) || {}).error;

// normal requests: global fetch
async function call(method, p, { headers = {}, body } = {}) {
  const res = await fetch(BASE + p, { method, headers, body });
  const buf = Buffer.from(await res.arrayBuffer());
  const hdrs = Object.fromEntries(res.headers.entries());
  if (p.startsWith('/api/')) apiHeaders.push(hdrs);
  return { status: res.status, headers: hdrs, buf, text: buf.toString('utf8') };
}

// raw requests: http.request, with the path and headers exactly as written (fetch would normalise ../)
function raw(method, p, headers = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ host: HOST, port: PORT, method, path: p, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        if (p.startsWith('/api/')) apiHeaders.push(res.headers);
        resolve({ status: res.statusCode, headers: res.headers, buf, text: buf.toString('utf8') });
      });
    });
    req.on('error', reject);
    req.end();
  });
}

function startServer() {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      env: { ...process.env, NB3_PORT: String(PORT) },
      windowsHide: true,
    });
    let output = '';
    const timer = setTimeout(() => reject(new Error('no start line within 20 s: ' + output.slice(-300))), 20000);
    child.stdout.on('data', (d) => {
      output += d;
      if (output.includes('NB3 Studio on')) {
        clearTimeout(timer);
        child.startOutput = output;
        resolve(child);
      }
    });
    child.stderr.on('data', (d) => {
      output += d;
    });
    child.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error('server exited with code ' + code + ': ' + output.slice(-300)));
    });
  });
}

function stopServer(child) {
  return new Promise((resolve) => {
    if (child.exitCode !== null || child.signalCode !== null) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, 5000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve();
    });
    child.kill();
  });
}

// a request that must never throw: a refused connection or a reset socket becomes status 0
async function callSafe(method, p, opts) {
  try {
    return await call(method, p, opts);
  } catch (err) {
    return { status: 0, headers: {}, buf: Buffer.alloc(0), text: String(err && err.message) };
  }
}

const listExports = () => (fs.existsSync(EXPORTS) ? fs.readdirSync(EXPORTS).sort() : []);
const hashFile = (file) => (fs.existsSync(file) ? crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') : 'missing');

// ffprobe the first video stream of a file: { ok, text, got: { field: value } }
function probeVideo(file) {
  const probe = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0',
    '-show_entries', 'stream=nb_read_frames,pix_fmt,color_space,color_primaries,color_transfer,color_range,width,height',
    '-of', 'default=nw=1', file], { windowsHide: true, encoding: 'utf8' });
  const text = String(probe.stdout || '').trim();
  const got = {};
  for (const l of text.split(/\r?\n/)) {
    const eq = l.indexOf('=');
    if (eq > 0) got[l.slice(0, eq)] = l.slice(eq + 1);
  }
  return { ok: probe.status === 0, text, got };
}
// the studio writes BT.709, limited range: all three tags (setparams) and the range
const COLOUR_WANT = { color_space: 'bt709', color_primaries: 'bt709', color_transfer: 'bt709', color_range: 'tv' };
const colourOf = (got) => Object.fromEntries(Object.keys(COLOUR_WANT).map((k) => [k, got[k]]));
const colourOk = (got) => Object.keys(COLOUR_WANT).every((k) => got[k] === COLOUR_WANT[k]);

// Recordings finished in the same second must get different files (-2, -3 ...), none overwritten.
// A pair finished back to back, then three finished at the same moment. Every attempt starts on a
// fresh wall-clock second so the recordings share one stamp; an attempt that crossed a second is
// deleted and repeated (up to 4 times). Every file made here is deleted again.
async function checkVideoNames(frame1, frame2) {
  const record = async () => {
    const s = await call('POST', '/api/video/start', { headers: JSON_HEADERS, body: JSON.stringify({ fps: 2, width: 64, height: 48, frames: 2, name: 'h1-names' }) });
    const id = (jsonOf(s.text) || {}).id;
    for (const [n, file] of [[1, frame1], [2, frame2]]) {
      await call('POST', `/api/video/frame?id=${id}&n=${n}`, { headers: PNG_HEADERS, body: fs.readFileSync(file) });
    }
    return id;
  };
  const finish = async (id) => {
    const r = await call('POST', '/api/video/finish', { headers: JSON_HEADERS, body: JSON.stringify({ id }) });
    return { status: r.status, ...(jsonOf(r.text) || {}) };
  };
  // name-yyyymmdd-hhmmss.mp4 is number 1; name-yyyymmdd-hhmmss-2.mp4 is number 2, and so on
  const partsOf = (r) => {
    const m = /^(.*-\d{8}-\d{6})(?:-(\d+))?\.mp4$/.exec(path.basename(r.file || ''));
    return m ? { stamp: m[1], n: m[2] ? Number(m[2]) : 1 } : { stamp: null, n: 0 };
  };
  const attempt = async (count, together) => {
    let last = null;
    for (let tries = 1; tries <= 4; tries++) {
      const ids = [];
      for (let i = 0; i < count; i++) ids.push(await record());
      const ms = Date.now() % 1000;
      if (ms > 60) await sleep(1000 - ms + 15);
      let results = [];
      if (together) results = await Promise.all(ids.map(finish));
      else for (const id of ids) results.push(await finish(id));
      const stamps = new Set(results.map((r) => partsOf(r).stamp));
      const sameSecond = results.every((r) => r.status === 200) && stamps.size === 1 && !stamps.has(null);
      last = { results, sameSecond, tries };
      if (sameSecond || tries === 4) return last; // the last attempt keeps its files, so a failure can be read
      for (const r of results) if (r.file) fs.rmSync(r.file, { force: true });
    }
    return last;
  };
  const describe = ({ results }) => results.map((r) => path.basename(r.file || `status ${r.status}`));
  const onDisk = (r) => typeof r.file === 'string' && fs.existsSync(r.file) && fs.statSync(r.file).size === r.bytes && r.bytes > 0;
  const allProbed = (results) => results.map((r) => ({ name: path.basename(r.file || ''), ...probeVideo(r.file) }));
  const probesOk = (probes) => probes.every((p) => p.ok && p.got.nb_read_frames === '2' && p.got.pix_fmt === 'yuv420p' && colourOk(p.got));
  const cleanup = (results) => results.forEach((r) => { if (r.file) fs.rmSync(r.file, { force: true }); });

  const pair = await attempt(2, false);
  const [a, b] = pair.results;
  expect('two recordings finished back to back in one second → two different files, the second "-2"',
    pair.sameSecond && a.file !== b.file && partsOf(a).n === 1 && partsOf(b).n === 2,
    describe(pair), ['name-stamp.mp4', 'name-stamp-2.mp4'], `${describe(pair).join(' + ')} (attempt ${pair.tries})`);
  expect('both files of the pair exist, with the sizes the answers gave', pair.results.every(onDisk),
    pair.results.map(onDisk), [true, true], pair.results.map((r) => r.bytes + ' bytes').join(' + '));
  const pairProbes = allProbed(pair.results);
  expect('both files of the pair: 2 frames, yuv420p, color_space + primaries + transfer bt709, range tv', probesOk(pairProbes),
    pairProbes.map((p) => ({ name: p.name, ...p.got })), 'all bt709');
  cleanup(pair.results);

  const trio = await attempt(3, true);
  const trioNames = describe(trio).sort();
  const trioNumbers = trio.results.map((r) => partsOf(r).n).sort();
  expect('three recordings finished at the same moment → three different files (name, name-2, name-3)',
    trio.sameSecond && new Set(trioNames).size === 3 && JSON.stringify(trioNumbers) === '[1,2,3]',
    trioNames, ['name-stamp.mp4', 'name-stamp-2.mp4', 'name-stamp-3.mp4'], `${trioNames.join(' + ')} (attempt ${trio.tries})`);
  expect('all three files exist, with the sizes the answers gave', trio.results.every(onDisk),
    trio.results.map(onDisk), [true, true, true]);
  const trioProbes = allProbed(trio.results);
  expect('all three files: 2 frames, yuv420p, color_space + primaries + transfer bt709, range tv', probesOk(trioProbes),
    trioProbes.map((p) => ({ name: p.name, ...p.got })), 'all bt709');
  cleanup(trio.results);
  expect('the naming test mp4s are deleted again', [...pair.results, ...trio.results].every((r) => !r.file || !fs.existsSync(r.file)), 'some left', 'none left');
}

// --- video: two PNG frames -> server finish -> mp4 checked with ffprobe -> range request ---
async function checkVideo() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'h1-check-'));
  try {
    const frame1 = path.join(dir, 'frame1.png');
    const frame2 = path.join(dir, 'frame2.png');
    const made = [
      spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0xFFD23F:s=64x48', '-frames:v', '1', frame1], { windowsHide: true, encoding: 'utf8' }),
      spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=0x4C8DF6:s=64x48', '-frames:v', '1', frame2], { windowsHide: true, encoding: 'utf8' }),
    ];
    expect('ffmpeg makes two test frames', made.every((m) => m.status === 0), made.map((m) => m.status), [0, 0]);
    if (!made.every((m) => m.status === 0)) return;

    const start = await call('POST', '/api/video/start', { headers: JSON_HEADERS, body: JSON.stringify({ fps: 2, width: 64, height: 48, frames: 2, name: 'h1-check' }) });
    const id = (jsonOf(start.text) || {}).id;
    expect('POST /api/video/start → id', start.status === 200 && typeof id === 'string' && id.length === 16,
      { status: start.status, id: typeof id === 'string' ? 'present' : 'missing' },
      { status: 200, id: '16 hex characters' });
    if (typeof id !== 'string') return;

    const early = await call('POST', '/api/video/finish', { headers: JSON_HEADERS, body: JSON.stringify({ id }) });
    expect('finish before the frames arrive → 400', early.status === 400 && errorOf(early) === 'Frame 1 never arrived.',
      { status: early.status, error: errorOf(early) }, { status: 400, error: 'Frame 1 never arrived.' });

    for (const [n, file] of [[1, frame1], [2, frame2]]) {
      const up = await call('POST', `/api/video/frame?id=${id}&n=${n}`, { headers: { 'Content-Type': 'image/png' }, body: fs.readFileSync(file) });
      expect(`POST /api/video/frame n=${n} → ok`, up.status === 200 && (jsonOf(up.text) || {}).ok === true,
        { status: up.status, body: up.text.slice(0, 120) }, { status: 200, ok: true });
    }

    const fin = await call('POST', '/api/video/finish', { headers: JSON_HEADERS, body: JSON.stringify({ id }) });
    const done = jsonOf(fin.text) || {};
    const finOk = fin.status === 200 && typeof done.file === 'string' && typeof done.url === 'string'
      && typeof done.bytes === 'number' && done.bytes > 0;
    expect('POST /api/video/finish → file, url, bytes', finOk,
      { status: fin.status, bytes: done.bytes }, { status: 200, bytes: 'over 0' }, done.url);
    if (!finOk) return;

    const onDisk = fs.existsSync(done.file) && fs.statSync(done.file).size === done.bytes;
    expect('the mp4 exists in exports/ with the reported size', onDisk, onDisk, true, done.file);

    const probed = probeVideo(done.file);
    if (probed.text) console.log(probed.text.split(/\r?\n/).map((l) => '     ' + l).join('\n'));
    const got = probed.got;
    const want = { nb_read_frames: '2', pix_fmt: 'yuv420p', color_space: 'bt709', width: '64', height: '48' };
    expect('ffprobe: 2 frames, yuv420p, bt709, 64x48', probed.ok && Object.keys(want).every((k) => got[k] === want[k]), got, want);
    expect('ffprobe: color_space, color_primaries and color_transfer all read bt709 (range tv)', probed.ok && colourOk(got),
      colourOf(got), COLOUR_WANT);

    const whole = await call('GET', done.url);
    expect('GET the mp4 url → 200 video/mp4', whole.status === 200 && whole.headers['content-type'] === 'video/mp4',
      { status: whole.status, type: whole.headers['content-type'] }, { status: 200, type: 'video/mp4' });
    const part = await call('GET', done.url, { headers: { Range: 'bytes=0-99' } });
    expect('Range bytes=0-99 → 206 with 100 bytes', part.status === 206 && part.buf.length === 100,
      { status: part.status, bytes: part.buf.length }, { status: 206, bytes: 100 });
    fs.unlinkSync(done.file);
    pass('test mp4 deleted');

    const zero = await call('POST', '/api/video/start', { headers: JSON_HEADERS, body: JSON.stringify({ fps: 2, width: 64, height: 48, frames: 0, name: 'h1-check' }) });
    expect('video start with frames 0 → 400', zero.status === 400, zero.status, 400);

    const second = await call('POST', '/api/video/start', { headers: JSON_HEADERS, body: JSON.stringify({ fps: 2, width: 64, height: 48, frames: 2, name: 'h1-check' }) });
    const id2 = (jsonOf(second.text) || {}).id;
    const cancel = await call('POST', '/api/video/cancel', { headers: JSON_HEADERS, body: JSON.stringify({ id: id2 }) });
    expect('POST /api/video/cancel → ok', cancel.status === 200 && (jsonOf(cancel.text) || {}).ok === true,
      { status: cancel.status }, { status: 200, ok: true });

    await checkVideoNames(frame1, frame2);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// --- require(): the file can be loaded by a test without listening on a port ---
function checkRequireIsSafe() {
  const r = spawnSync(process.execPath, ['-e', "const m = require('./server.js'); console.log(Object.keys(m).join(','));"],
    { cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, encoding: 'utf8', timeout: 20000 });
  const out = String(r.stdout || '').trim();
  expect('require("./server.js") opens no port: the process ends by itself, and exports only upstreamFailure and pickKey',
    r.status === 0 && !r.error && out === 'upstreamFailure,pickKey',
    { status: r.status, signal: r.signal, error: r.error && r.error.code, out }, { status: 0, out: 'upstreamFailure,pickKey' });
}

// --- the pure function: status and sentence for an upstream failure ---
function checkUpstreamFailure() {
  const { upstreamFailure } = createRequire(import.meta.url)(path.join(ROOT, 'server.js'));
  expect('require("server.js").upstreamFailure is a function', typeof upstreamFailure === 'function', typeof upstreamFailure, 'function');
  if (typeof upstreamFailure !== 'function') return;
  for (const who of [IMAGE_WHO, DETECT_WHO]) {
    const rows = [
      [401, 'No auth credentials found', 401, SENTENCE.key401],
      [402, 'Insufficient credits', 402, SENTENCE.money402],
      [403, 'Blocked by the safety filter', 403, `${who} refused this request (403). Blocked by the safety filter`],
      [429, 'Rate limit exceeded', 429, `${who} is busy (429). Wait a moment and try again.`],
      [500, 'Internal error', 502, `${who} did not answer (500). Internal error`],
    ];
    for (const [upstream, detail, status, message] of rows) {
      const got = upstreamFailure(upstream, who, detail);
      expect(`upstreamFailure(${upstream}, "${who}") → ${status} "${message.slice(0, 48)}…"`,
        got && got.status === status && got.message === message, got, { status, message });
    }
  }
  // the edges of the "first 200 characters of its message" rule, and the statuses that stay 502
  const long = 'x'.repeat(150) + '\n\n  ' + 'y'.repeat(150);
  const cut = upstreamFailure(500, IMAGE_WHO, long);
  const wantCut = `${IMAGE_WHO} did not answer (500). ${'x'.repeat(150)} ${'y'.repeat(49)}`;
  expect('upstreamFailure: the message is collapsed to one line and cut at 200 characters',
    cut.status === 502 && cut.message === wantCut, cut.message.length, wantCut.length);
  const bare = [upstreamFailure(403, DETECT_WHO), upstreamFailure(500, DETECT_WHO, ''), upstreamFailure(404, IMAGE_WHO, '   ')];
  expect('upstreamFailure: no message → the sentence ends at the full stop, no trailing space',
    JSON.stringify(bare) === JSON.stringify([
      { status: 403, message: `${DETECT_WHO} refused this request (403).` },
      { status: 502, message: `${DETECT_WHO} did not answer (500).` },
      { status: 502, message: `${IMAGE_WHO} did not answer (404).` }]), bare, 'bare sentences');
  const rest = [400, 404, 408, 500, 502, 503, 504].map((s) => upstreamFailure(s, IMAGE_WHO, 'x').status);
  expect('upstreamFailure: 400, 404, 408, 500, 502, 503, 504 all stay 502', rest.every((s) => s === 502), rest, 'all 502');
}

// --- in-process: server.js run inside a vm sandbox ---
// fetch is a stub, the key is a fake one in a temp folder, and the call log goes to that folder:
// nothing leaves this process, and nothing real (key, log, exports/) is touched.
async function checkInProcess() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'h1-sandbox-'));
  try {
    const FAKE_KEY = 'sk-or-fake-0123456789abcdef';
    fs.writeFileSync(path.join(temp, '.env'), `OPENROUTER_API_KEY=${FAKE_KEY}\n`);
    const URLS = { image: 'https://openrouter.ai/api/v1/images', detect: 'https://openrouter.ai/api/v1/chat/completions' };
    const calls = [];
    let script = null;
    const stubFetch = async (url, init) => {
      calls.push({ url, auth: init && init.headers && init.headers.Authorization });
      if (script.throws) throw script.throws;
      return { ok: script.status >= 200 && script.status < 300, status: script.status, text: async () => script.body };
    };
    const file = path.join(ROOT, 'server.js');
    const sandbox = {
      require: createRequire(file), module: { exports: {} }, process, console, Buffer, URLSearchParams,
      AbortController, setTimeout, clearTimeout, __dirname: path.join(temp, 'nb3-studio'), fetch: stubFetch,
    };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
    expect('server.js loaded in a sandbox listens on nothing: its routes and readers are there',
      ['routeImage', 'routeDetect', 'readBody', 'readRawBody'].every((n) => typeof sandbox[n] === 'function'),
      ['routeImage', 'routeDetect', 'readBody', 'readRawBody'].map((n) => typeof sandbox[n]), 'four functions');

    // the two body readers: an over-limit body is 413, a cut-off one is 400, both with the NB3.md sentences
    const settle = (p) => p.then((v) => ({ ok: true, text: v.toString('utf8') }), (e) => ({ ok: false, status: e.status, error: e.message }));
    const feed = async (reader, args, steps) => {
      const req = new EventEmitter();
      const done = settle(reader(req, ...args));
      for (const [event, payload] of steps) req.emit(event, payload);
      return done;
    };
    const wantTooLarge = { ok: false, status: 413, error: SENTENCE.tooLarge };
    const wantCutOff = { ok: false, status: 400, error: SENTENCE.cutOff };
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    let r = await feed(sandbox.readBody, [], [['data', Buffer.alloc(64 * 1024 * 1024 + 1)]]);
    expect('readBody: a body over 64 MB → 413 "That is too large to send. Try a smaller picture."', same(r, wantTooLarge), r, wantTooLarge);
    r = await feed(sandbox.readBody, [], [['data', Buffer.from('{"half":')], ['error', new Error('aborted')]]);
    expect('readBody: a request cut off → 400 "The request was cut off. Try again."', same(r, wantCutOff), r, wantCutOff);
    r = await feed(sandbox.readBody, [], [['data', Buffer.from('{"a":1}')], ['end']]);
    expect('readBody: a whole body still comes through', r.ok && r.text === '{"a":1}', r, { ok: true, text: '{"a":1}' });
    r = await feed(sandbox.readRawBody, [10], [['data', Buffer.alloc(11)]]);
    expect('readRawBody (video frames): over its limit → 413, the same sentence', same(r, wantTooLarge), r, wantTooLarge);
    r = await feed(sandbox.readRawBody, [10], [['data', Buffer.alloc(4)], ['error', new Error('aborted')]]);
    expect('readRawBody (video frames): a request cut off → 400, the same sentence', same(r, wantCutOff), r, wantCutOff);
    r = await feed(sandbox.readRawBody, [10], [['data', Buffer.alloc(10)], ['end']]);
    expect('readRawBody: a body exactly at the limit still comes through', r.ok && r.text.length === 10, r, { ok: true });

    // the routes: what the user is told for every kind of upstream failure
    const run = async (route, body) => {
      const req = new EventEmitter();
      setImmediate(() => { req.emit('data', Buffer.from(JSON.stringify(body))); req.emit('end'); });
      const res = { headersSent: false, status: null, body: null, setHeader() {}, writeHead(s) { this.status = s; this.headersSent = true; }, end(t) { this.body = t; } };
      try {
        await sandbox[route === 'image' ? 'routeImage' : 'routeDetect'](req, res);
        return { status: res.status, json: jsonOf(res.body) };
      } catch (e) {
        return { status: e.status, error: e.message };
      }
    };
    const answer = (status, body) => ({ status, body: typeof body === 'string' ? body : JSON.stringify(body) });
    const said = (m) => ({ error: { message: m } });
    const IMG = { prompt: 'sandbox check: this request never leaves the process' };
    const DET = { image: 'data:image/png;base64,AAAA' };
    const cases = [
      ['image', 'upstream 401 → 401, the key sentence', IMG, answer(401, said('No auth credentials found')), 401, SENTENCE.key401],
      ['image', 'upstream 402 → 402, the balance sentence', IMG, answer(402, said('Insufficient credits')), 402, SENTENCE.money402],
      ['image', 'upstream 403 → 403, "Nano Banana 3 refused…", a key in the message blanked', IMG, answer(403, said(`Blocked for ${FAKE_KEY} policy`)), 403, `${IMAGE_WHO} refused this request (403). Blocked for [key removed] policy`],
      ['image', 'upstream 429 → 429, "Nano Banana 3 is busy"', IMG, answer(429, said('Rate limit')), 429, `${IMAGE_WHO} is busy (429). Wait a moment and try again.`],
      ['image', 'upstream 500 (not JSON) → 502, "Nano Banana 3 did not answer (500)"', IMG, answer(500, '<html>  Bad   gateway </html>'), 502, `${IMAGE_WHO} did not answer (500). <html> Bad gateway </html>`],
      ['image', 'upstream 400 on a request with background → 422', { ...IMG, background: 'transparent' }, answer(400, said('background is not supported')), 422, `${IMAGE_WHO} did not answer (400). background is not supported`],
      ['image', 'upstream 400 on a request without background → 502', IMG, answer(400, said('bad request')), 502, `${IMAGE_WHO} did not answer (400). bad request`],
      ['image', 'upstream 429 on a request with background stays 429 (only 400 becomes 422)', { ...IMG, background: 'transparent' }, answer(429, said('Rate limit')), 429, `${IMAGE_WHO} is busy (429). Wait a moment and try again.`],
      ['image', 'no connection → 502, "Nano Banana 3 could not be reached."', IMG, { throws: new TypeError('fetch failed') }, 502, `${IMAGE_WHO} could not be reached. Try again.`],
      ['image', 'timeout → 504, "Nano Banana 3 took longer than 5 minutes."', IMG, { throws: Object.assign(new Error('aborted'), { name: 'AbortError' }) }, 504, `${IMAGE_WHO} took longer than 5 minutes. Try again.`],
      ['detect', 'upstream 401 → 401, the key sentence', DET, answer(401, said('No auth credentials found')), 401, SENTENCE.key401],
      ['detect', 'upstream 402 → 402, the balance sentence', DET, answer(402, said('Insufficient credits')), 402, SENTENCE.money402],
      ['detect', 'upstream 403 → 403, "The part finder refused…"', DET, answer(403, said('Blocked')), 403, `${DETECT_WHO} refused this request (403). Blocked`],
      ['detect', 'upstream 429 → 429, "The part finder is busy"', DET, answer(429, said('Rate limit')), 429, `${DETECT_WHO} is busy (429). Wait a moment and try again.`],
      ['detect', 'upstream 500 → 502, "The part finder did not answer (500)"', DET, answer(500, said('Internal error')), 502, `${DETECT_WHO} did not answer (500). Internal error`],
      ['detect', 'upstream 400 → 502 (detect never sends background)', DET, answer(400, said('bad request')), 502, `${DETECT_WHO} did not answer (400). bad request`],
      ['detect', 'no connection → 502, "The part finder could not be reached."', DET, { throws: new TypeError('fetch failed') }, 502, `${DETECT_WHO} could not be reached. Try again.`],
      ['detect', 'timeout → 504, "The part finder took longer than 5 minutes."', DET, { throws: Object.assign(new Error('aborted'), { name: 'AbortError' }) }, 504, `${DETECT_WHO} took longer than 5 minutes. Try again.`],
    ];
    for (const [route, name, body, upstream, status, error] of cases) {
      script = upstream;
      const before = calls.length;
      const got = await run(route, body);
      const call1 = calls[before];
      const rightPlace = calls.length === before + 1 && call1.url === URLS[route] && call1.auth === 'Bearer ' + FAKE_KEY;
      expect(`route ${route}: ${name}`, got.status === status && got.error === error && rightPlace,
        { ...got, calls: calls.length - before, url: call1 && call1.url }, { status, error, url: URLS[route] });
    }
    // the good answers still work: the picture comes back, the part list comes back
    script = answer(200, { data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } });
    const okImage = await run('image', IMG);
    expect('route image: a good upstream answer → 200 with the picture and its cost',
      okImage.status === 200 && okImage.json && okImage.json.image === 'data:image/png;base64,QUJD' && okImage.json.cost === 0.04,
      okImage, { status: 200, image: 'data:image/png;base64,QUJD', cost: 0.04 });
    script = answer(200, { choices: [{ message: { content: '{"parts":[{"name":"Boat","description":"a boat"}],"background":"sea"}' } }], usage: { cost: 0.002 } });
    const okDetect = await run('detect', DET);
    expect('route detect: a good upstream answer → 200 with the parts',
      okDetect.status === 200 && okDetect.json && okDetect.json.parts.length === 1 && okDetect.json.parts[0].name === 'Boat',
      okDetect, { status: 200, parts: 1 });
    const logFile = path.join(temp, 'nb3-studio', 'logs', 'calls.jsonl');
    const logLines = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).length : 0;
    expect('every upstream call, failed or not, wrote one line to the (temporary) call log', logLines === calls.length, logLines, calls.length);
    expect('the only addresses called were the two OpenRouter constants',
      calls.every((c) => c.url === URLS.image || c.url === URLS.detect), [...new Set(calls.map((c) => c.url))], Object.values(URLS));
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

// --- the real server: oversize bodies, a cut-off request, a second copy on the same port ---
async function checkBodyLimits() {
  // 'x' bytes are not JSON, so even a missed limit could never turn into an upstream call
  const big = Buffer.alloc(64 * 1024 * 1024 + 1, 0x78);
  const r1 = await callSafe('POST', '/api/image', { headers: JSON_HEADERS, body: big });
  expect('POST /api/image with a body over 64 MB → 413 "That is too large to send."',
    r1.status === 413 && errorOf(r1) === SENTENCE.tooLarge, { status: r1.status, error: errorOf(r1) || r1.text.slice(0, 80) }, { status: 413, error: SENTENCE.tooLarge });

  const s = await call('POST', '/api/video/start', { headers: JSON_HEADERS, body: JSON.stringify({ fps: 2, width: 64, height: 48, frames: 1, name: 'h1-limit' }) });
  const id = (jsonOf(s.text) || {}).id;
  const frame = Buffer.alloc(48 * 1024 * 1024 + 1, 0x78);
  const r2 = await callSafe('POST', `/api/video/frame?id=${id}&n=1`, { headers: PNG_HEADERS, body: frame });
  expect('POST /api/video/frame with a body over 48 MB → 413, the same sentence',
    r2.status === 413 && errorOf(r2) === SENTENCE.tooLarge, { status: r2.status, error: errorOf(r2) || r2.text.slice(0, 80) }, { status: 413, error: SENTENCE.tooLarge });
  await callSafe('POST', '/api/video/cancel', { headers: JSON_HEADERS, body: JSON.stringify({ id }) });
}

async function checkCutOff(child) {
  await new Promise((resolve) => {
    const sock = net.connect(PORT, HOST, () => {
      sock.write(`POST /api/image HTTP/1.1\r\nHost: ${HOST}:${PORT}\r\nContent-Type: application/json\r\nContent-Length: 5000\r\n\r\n{"note":"this request is cut off here`);
      setTimeout(() => { sock.destroy(); resolve(); }, 200);
    });
    sock.on('error', () => resolve());
  });
  await sleep(300);
  const alive = await callSafe('GET', '/api/status');
  expect('a request cut off half way does not hurt the server: it still answers', alive.status === 200 && child.exitCode === null,
    { status: alive.status, exitCode: child.exitCode }, { status: 200, exitCode: null });
}

function checkAlreadyRunning() {
  const dup = spawnSync(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, encoding: 'utf8', timeout: 20000 });
  const line = String(dup.stdout || '').trim();
  const want = `NB3 Studio is already running on http://localhost:${PORT}/nano-banana-studio/`;
  expect('a second server on the same port prints "already running" and exits 0', dup.status === 0 && line === want,
    { status: dup.status, signal: dup.signal, line }, { status: 0, line: want });
}

async function runChecks(child) {
  // --- static files ---
  {
    const r = await call('GET', '/');
    if (r.status === 404) {
      console.log('skip index.html not written yet');
    } else {
      expect('GET / serves the studio page', r.status === 200 && (r.headers['content-type'] || '').startsWith('text/html'),
        { status: r.status, type: r.headers['content-type'] }, { status: 200, type: 'text/html...' });
    }
  }
  {
    const r = await call('GET', '/vendor/three/three.module.js');
    const type = r.headers['content-type'];
    expect('GET /vendor/three/three.module.js',
      r.status === 200 && type === 'text/javascript; charset=utf-8' && r.buf.length > 1000000,
      { status: r.status, type: type, bytes: r.buf.length },
      { status: 200, type: 'text/javascript; charset=utf-8', bytes: 'over 1000000' },
      `${r.buf.length} bytes`);
  }
  {
    const r = await call('GET', '/fonts/Archivo-Variable.ttf');
    expect('GET /fonts/Archivo-Variable.ttf', r.status === 200 && r.headers['content-type'] === 'font/ttf',
      { status: r.status, type: r.headers['content-type'] }, { status: 200, type: 'font/ttf' });
  }

  // --- the whole nano-banana-studio folder, at its own path ---
  for (const [inRoot, inFolder] of [['/', '/nano-banana-studio/image-studio/'], ['/js/main.js', '/nano-banana-studio/image-studio/js/main.js']]) {
    const a = await raw('GET', inRoot);
    const c = await raw('GET', inFolder);
    expect(`GET ${inFolder} is the same file as ${inRoot}, and nothing is cached`, a.status === 200 && c.status === 200 && a.buf.length > 0 && a.buf.equals(c.buf)
      && a.headers['content-type'] === c.headers['content-type'] && c.headers['cache-control'] === 'no-store',
      { status: [a.status, c.status], bytes: [a.buf.length, c.buf.length], cache: c.headers['cache-control'] }, { status: [200, 200], bytes: 'equal', cache: 'no-store' });
  }
  for (const [from, to] of [['/nano-banana-studio', '/nano-banana-studio/'], ['/nano-banana-studio?a=1&b=2', '/nano-banana-studio/?a=1&b=2'],
    ['/nano-banana-studio/image-studio?a=1', '/nano-banana-studio/image-studio/?a=1']]) {
    const r = await raw('GET', from);
    expect(`GET ${from} answers 301 to ${to}`, r.status === 301 && r.headers.location === to, { status: r.status, location: r.headers.location }, { status: 301, location: to });
  }
  {
    const r = await raw('GET', '/nano-banana-studio/image-studio/vendor/three/LICENSE');
    expect('a kind of file the server does not know is refused under the folder too', r.status === 404, r.status, 404);
  }

  // --- traversal: refused with JSON, never the file ---
  for (const p of ['/../server.js', '/%2e%2e/server.js', '/..%5cserver.js', '/%2e%2e%2fserver.js',
    '/vendor/../../server.js', '/%00', '/exports/../server.js', '/nano-banana-studio/../server.js', '/nano-banana-studio/%2e%2e/server.js',
    '/nano-banana-studio/..%5cserver.js', '/nano-banana-studio/..%2fserver.js', '/nano-banana-studio/image-studio/../../server.js',
    '/nano-banana-studio/..', '/nano-banana-studio/%00', '/nano-banana-studiox/image-studio/index.html']) {
    const r = await raw('GET', p);
    const json = (r.headers['content-type'] || '').startsWith('application/json') && jsonOf(r.text) !== null;
    const leak = r.text.includes('IMAGE_MODEL');
    expect(`refused ${p}`, r.status === 404 && json && !leak,
      { status: r.status, json: json, leak: leak }, { status: 404, json: true, leak: false });
  }

  // --- /api/status ---
  const st = await call('GET', '/api/status');
  const sj = jsonOf(st.text);
  const flagsOk = sj !== null && typeof sj.openrouter === 'boolean' && typeof sj.gemini === 'boolean'
    && typeof sj.ffmpeg === 'boolean';
  const keyFieldsOk = sj !== null && typeof sj.openrouterEnv === 'boolean' && sj.keyHeader === 'X-OpenRouter-Key' && sj.openrouter === sj.openrouterEnv;
  expect('GET /api/status: openrouterEnv (bool), keyHeader "X-OpenRouter-Key", openrouter equals openrouterEnv', keyFieldsOk,
    sj && { openrouter: sj.openrouter, openrouterEnv: sj.openrouterEnv, keyHeader: sj.keyHeader }, { openrouterEnv: 'bool', keyHeader: 'X-OpenRouter-Key' });
  const statusOk = st.status === 200 && sj !== null && sj.ok === true && sj.version === 2 && flagsOk
    && typeof sj.imageModel === 'string' && typeof sj.detectModel === 'string';
  expect('GET /api/status', statusOk,
    { status: st.status, ok: sj ? sj.ok : null, version: sj ? sj.version : null },
    { status: 200, ok: true, version: 2 },
    flagsOk ? `openrouter=${sj.openrouter} gemini=${sj.gemini} ffmpeg=${sj.ffmpeg}` : 'flags missing');
  const ffmpegOn = Boolean(sj && sj.ffmpeg === true);

  // --- /api/log ---
  const lg = await call('GET', '/api/log?tail=3');
  const lj = jsonOf(lg.text);
  const ENTRY_KEYS = 'cost,model,ms,ok,ts,what';
  const entriesOk = lj !== null && Array.isArray(lj.entries) && lj.entries.length <= 3 &&
    lj.entries.every((e) => e !== null && typeof e === 'object' && Object.keys(e).sort().join(',') === ENTRY_KEYS);
  const totalOk = lj !== null && typeof lj.total === 'number';
  expect('GET /api/log?tail=3', lg.status === 200 && entriesOk && totalOk,
    { status: lg.status, entriesOk: entriesOk, totalOk: totalOk },
    { status: 200, entriesOk: true, totalOk: true },
    lj !== null && Array.isArray(lj.entries) ? `total ${lj.total}, ${lj.entries.length} entries` : 'no JSON');
  const lg200 = await call('GET', '/api/log?tail=200');
  const leaks = ['request', 'response', 'Bearer', 'sk-'].filter((s) => lg200.text.includes(s));
  expect('GET /api/log?tail=200 holds no request, response or key text', lg200.status === 200 && leaks.length === 0,
    leaks, []);

  // --- POST validation: every request here is refused before any upstream call ---
  const i1 = await call('POST', '/api/image', { headers: JSON_HEADERS, body: '{}' });
  expect('POST /api/image {} → 400 "Write a prompt first."', i1.status === 400 && errorOf(i1) === 'Write a prompt first.',
    { status: i1.status, error: errorOf(i1) }, { status: 400, error: 'Write a prompt first.' });
  const i2 = await call('POST', '/api/image', { headers: JSON_HEADERS, body: JSON.stringify({ prompt: 'x', size: '9K' }) });
  expect('POST /api/image size 9K → 400', i2.status === 400 && errorOf(i2) === 'Size must be 1K, 2K or 4K.',
    { status: i2.status, error: errorOf(i2) }, { status: 400, error: 'Size must be 1K, 2K or 4K.' });
  const i3 = await call('POST', '/api/image', { headers: JSON_HEADERS, body: JSON.stringify({ prompt: 'x', aspect: '7:3' }) });
  expect('POST /api/image aspect 7:3 → 400', i3.status === 400 && errorOf(i3) === 'That shape is not supported.',
    { status: i3.status, error: errorOf(i3) }, { status: 400, error: 'That shape is not supported.' });
  const i4 = await call('POST', '/api/image', { headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ prompt: 'x', size: '9K' }) });
  expect('POST /api/image as text/plain → 415', i4.status === 415 && errorOf(i4) === 'Send JSON.',
    { status: i4.status, error: errorOf(i4) }, { status: 415, error: 'Send JSON.' });
  const i5 = await call('POST', '/api/image', { headers: JSON_HEADERS, body: JSON.stringify({ prompt: 'x', background: 'pink' }) });
  expect('POST /api/image background "pink" → 400', i5.status === 400 && errorOf(i5) === 'Unknown background.',
    { status: i5.status, error: errorOf(i5) }, { status: 400, error: 'Unknown background.' });
  const i6 = await call('POST', '/api/image', { headers: JSON_HEADERS, body: JSON.stringify({ prompt: 'x', aspect: '21:9', size: '9K' }) });
  expect('POST /api/image aspect 21:9 with size 9K → 400', i6.status === 400 && errorOf(i6) === 'Size must be 1K, 2K or 4K.',
    { status: i6.status, error: errorOf(i6) }, { status: 400, error: 'Size must be 1K, 2K or 4K.' });
  const d1 = await call('POST', '/api/detect', { headers: JSON_HEADERS, body: '{}' });
  expect('POST /api/detect {} → 400 "Send a picture first."', d1.status === 400 && errorOf(d1) === 'Send a picture first.',
    { status: d1.status, error: errorOf(d1) }, { status: 400, error: 'Send a picture first.' });

  // --- guard ---
  const g1 = await raw('GET', '/api/status', { Origin: 'http://evil.example' });
  expect('guard: foreign Origin → 403', g1.status === 403 && errorOf(g1) === 'This page is not allowed to use the studio.',
    { status: g1.status, error: errorOf(g1) }, { status: 403, error: 'This page is not allowed to use the studio.' });
  const g2 = await raw('GET', '/api/status', { Host: 'evil.example' });
  expect('guard: foreign Host → 403', g2.status === 403 && errorOf(g2) === 'This address is not allowed.',
    { status: g2.status, error: errorOf(g2) }, { status: 403, error: 'This address is not allowed.' });
  const g3 = await raw('GET', '/api/status', { Origin: 'http://localhost:4579' });
  expect('guard: Origin http://localhost:4579 → 200', g3.status === 200, g3.status, 200);
  const g4 = await raw('GET', '/api/status', { Host: 'localhost:4579' });
  expect('guard: Host localhost:4579 → 200', g4.status === 200, g4.status, 200);

  // --- routing ---
  const nope = await call('GET', '/api/nope');
  expect('GET /api/nope → 404 JSON', nope.status === 404 && errorOf(nope) === 'Not found.',
    { status: nope.status, error: errorOf(nope) }, { status: 404, error: 'Not found.' });
  const put = await raw('PUT', '/api/status');
  expect('PUT /api/status → 405 JSON',
    put.status === 405 && (put.headers['content-type'] || '').startsWith('application/json') && jsonOf(put.text) !== null,
    { status: put.status, type: put.headers['content-type'] }, { status: 405, type: 'application/json' });

  // --- video ---
  if (ffmpegOn) {
    await checkVideo();
  } else {
    const v = await call('POST', '/api/video/start', { headers: JSON_HEADERS, body: JSON.stringify({ fps: 2, width: 64, height: 48, frames: 2, name: 'h1-check' }) });
    expect('POST /api/video/start with ffmpeg off → 503', v.status === 503 && errorOf(v) === 'ffmpeg was not found on this PC, so video is off.',
      { status: v.status, error: errorOf(v) }, { status: 503, error: 'ffmpeg was not found on this PC, so video is off.' });
  }

  // --- body limits, a cut-off request, a second copy of the server ---
  await checkBodyLimits();
  await checkCutOff(child);
  checkAlreadyRunning();

  // --- no Access-Control header on any /api/ answer ---
  const withAcao = apiHeaders.filter((h) => Object.keys(h).some((k) => k.startsWith('access-control-')));
  expect('no /api/ answer carries an Access-Control header', withAcao.length === 0, withAcao.length, 0,
    `${apiHeaders.length} answers checked`);
}

// --- the key in the page (docs/KEY.md section 2): pickKey, the 400 / 503 / 401 sentences, /api/key, scrubbing ---
const PAGE_KEY = 'sk-or-v1-PAGEKEY0123456789abcdef0123456789';
const ENV_KEY = 'sk-or-v1-ENVKEY00123456789abcdef0123456789';

function checkPickKey() {
  const { pickKey } = createRequire(import.meta.url)(path.join(ROOT, 'server.js'));
  const reqWith = (v) => ({ headers: v === undefined ? {} : { 'x-openrouter-key': v } });
  const envKeys = { OPENROUTER_API_KEY: ENV_KEY };
  const t = (name, fn, want) => {
    let got;
    try { got = fn(); } catch (e) { got = { status: e.status, error: e.message }; }
    expect(`pickKey: ${name}`, JSON.stringify(got) === JSON.stringify(want), got, want);
  };
  t('a header and a .env key → the header wins', () => pickKey(reqWith(PAGE_KEY), envKeys), { key: PAGE_KEY, source: 'page' });
  t('a header with spaces around it is trimmed', () => pickKey(reqWith('  ' + PAGE_KEY + '  '), envKeys), { key: PAGE_KEY, source: 'page' });
  t('no header, a .env key → the .env key', () => pickKey(reqWith(undefined), envKeys), { key: ENV_KEY, source: 'env' });
  t('an empty header, a .env key → the .env key', () => pickKey(reqWith('   '), envKeys), { key: ENV_KEY, source: 'env' });
  t('no header, no .env key → none', () => pickKey(reqWith(undefined), {}), { key: '', source: null });
  t('a header and no .env key → the header', () => pickKey(reqWith(PAGE_KEY), {}), { key: PAGE_KEY, source: 'page' });
  t('a request with no headers object (a test stub) → the .env key', () => pickKey({}, envKeys), { key: ENV_KEY, source: 'env' });
  for (const [name, v] of [['too short (19)', 'x'.repeat(19)], ['too long (301)', 'x'.repeat(301)], ['a space inside', 'sk-or-v1-abc def0123456789abcdef'], ['a non-ASCII letter', 'sk-or-v1-abcdéf0123456789abcdef']]) {
    t(`a malformed header (${name}) → 400 with the sentence`, () => pickKey(reqWith(v), envKeys), { status: 400, error: SENTENCE.badKey });
  }
  t('20 and 300 characters are accepted', () => [pickKey(reqWith('k'.repeat(20)), {}).key.length, pickKey(reqWith('k'.repeat(300)), {}).key.length], [20, 300]);
}

// server.js in a vm sandbox with NO .env anywhere: no key at all, and the page key
async function checkKeySandbox() {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'h1-nokey-'));
  try {
    const calls = [];
    let script = { status: 200, body: '{}' };
    const stubFetch = async (url, init) => {
      calls.push({ url, auth: init && init.headers && init.headers.Authorization });
      return { ok: script.status >= 200 && script.status < 300, status: script.status, text: async () => script.body };
    };
    const file = path.join(ROOT, 'server.js');
    const sandbox = {
      require: createRequire(file), module: { exports: {} }, process, console, Buffer, URLSearchParams,
      AbortController, setTimeout, clearTimeout, __dirname: path.join(temp, 'nb3-studio'), fetch: stubFetch,
    };
    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(file, 'utf8'), sandbox, { filename: file });
    const run = async (route, body, headers) => {
      const req = new EventEmitter();
      req.headers = headers || {};
      setImmediate(() => { req.emit('data', Buffer.from(JSON.stringify(body || {}))); req.emit('end'); });
      const res = { headersSent: false, status: null, body: null, setHeader() {}, writeHead(s) { this.status = s; this.headersSent = true; }, end(t) { this.body = t; } };
      try {
        await sandbox[{ image: 'routeImage', detect: 'routeDetect', key: 'routeKey' }[route]](req, res);
        return { status: res.status, json: jsonOf(res.body) };
      } catch (e) {
        return { status: e.status, error: e.message };
      }
    };
    const IMG = { prompt: 'sandbox check: this request never leaves the process' };
    const DET = { image: 'data:image/png;base64,AAAA' };
    for (const [route, body] of [['image', IMG], ['detect', DET], ['key', {}]]) {
      const before = calls.length;
      const got = await run(route, body);
      expect(`no .env and no header: ${route} → 503 "No OpenRouter key. Add yours with the Key button in the top bar." and no upstream call`,
        got.status === 503 && got.error === SENTENCE.noKey && calls.length === before, { ...got, calls: calls.length - before }, { status: 503, error: SENTENCE.noKey });
    }
    // with no .env the page's key is used (the only way to test "header with .env absent")
    script = { status: 200, body: JSON.stringify({ data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } }) };
    let got = await run('image', IMG, { 'x-openrouter-key': PAGE_KEY });
    let last = calls[calls.length - 1];
    expect('no .env, a header key → the call goes out with Authorization "Bearer <page key>"',
      got.status === 200 && last && last.auth === 'Bearer ' + PAGE_KEY && last.url === 'https://openrouter.ai/api/v1/images', { got: got.status, last }, { status: 200, auth: 'Bearer <page key>' });
    // upstream 401 with the page key echoed in its message: the sentence only, the key nowhere
    script = { status: 403, body: JSON.stringify({ error: { message: 'Blocked for ' + PAGE_KEY + ' policy' } }) };
    got = await run('image', IMG, { 'x-openrouter-key': PAGE_KEY });
    expect('upstream 403 echoing the page key → the key is blanked in the answer',
      got.status === 403 && !String(got.error).includes(PAGE_KEY) && String(got.error).includes('[key removed]'), got, 'no key in the sentence');
    const logFile = path.join(temp, 'nb3-studio', 'logs', 'calls.jsonl');
    const logText = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
    expect('the (temporary) call log holds no Authorization header and no copy of the page key in a request', !logText.includes('Bearer') && !JSON.stringify(logText.split('\n').filter(Boolean).map((l) => jsonOf(l).request)).includes(PAGE_KEY), logText.length, 'no key in request');
    expect('the call log lines carry no page key at all', !logText.includes(PAGE_KEY), logText.includes(PAGE_KEY), false);
  } finally {
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

// the real server on its own port, talking to a fake upstream on 127.0.0.1 (NB3_OPENROUTER_BASE) and logging to a temp file (NB3_LOG_FILE)
async function checkKeyRoutes() {
  const KPORT = 4581;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'h1-key-'));
  const logFile = path.join(temp, 'calls.jsonl');
  const seen = [];
  let script = null;
  const fake = http.createServer((rq, rs) => {
    const chunks = [];
    rq.on('data', (c) => chunks.push(c));
    rq.on('end', () => {
      seen.push({ method: rq.method, url: rq.url, auth: rq.headers.authorization, body: Buffer.concat(chunks).toString('utf8') });
      if (script.destroy) { rq.socket.destroy(); return; }
      rs.writeHead(script.status, { 'Content-Type': 'application/json' });
      rs.end(script.body);
    });
  });
  await new Promise((r) => fake.listen(0, '127.0.0.1', r));
  const fakePort = fake.address().port;
  const child = await new Promise((resolve, reject) => {
    const c = spawn(process.execPath, ['server.js'], {
      cwd: ROOT, windowsHide: true,
      env: { ...process.env, NB3_PORT: String(KPORT), NB3_OPENROUTER_BASE: `http://127.0.0.1:${fakePort}`, NB3_LOG_FILE: logFile },
    });
    let out = '';
    const timer = setTimeout(() => reject(new Error('key server: no start line within 20 s: ' + out.slice(-200))), 20000);
    c.stdout.on('data', (d) => { out += d; if (out.includes('NB3 Studio on')) { clearTimeout(timer); resolve(c); } });
    c.stderr.on('data', (d) => { out += d; });
    c.on('exit', (code) => { clearTimeout(timer); reject(new Error('key server exited ' + code + ': ' + out.slice(-200))); });
  });
  const at = async (method, p, { headers = {}, body } = {}) => {
    const res = await fetch(`http://127.0.0.1:${KPORT}${p}`, { method, headers, body });
    const text = await res.text();
    return { status: res.status, text, json: jsonOf(text), error: (jsonOf(text) || {}).error };
  };
  const rawAt = (p, headers) => new Promise((resolve, reject) => {
    const rq = http.request({ host: '127.0.0.1', port: KPORT, method: 'GET', path: p, headers }, (rs) => {
      const chunks = [];
      rs.on('data', (c) => chunks.push(c));
      rs.on('end', () => { const text = Buffer.concat(chunks).toString('utf8'); resolve({ status: rs.statusCode, error: (jsonOf(text) || {}).error }); });
    });
    rq.on('error', reject);
    rq.end();
  });
  const IMG = JSON.stringify({ prompt: 'fake upstream check' });
  const DET = JSON.stringify({ image: 'data:image/png;base64,AAAA' });
  const KEYH = (k) => ({ ...JSON_HEADERS, 'X-OpenRouter-Key': k });
  try {
    const st = await at('GET', '/api/status');
    expect('key server: /api/status has openrouterEnv and keyHeader', typeof st.json.openrouterEnv === 'boolean' && st.json.keyHeader === 'X-OpenRouter-Key' && st.json.openrouter === st.json.openrouterEnv, st.json, 'fields');

    // malformed header: 400 on all three routes, nothing reaches the upstream
    for (const [route, method, body] of [['/api/image', 'POST', IMG], ['/api/detect', 'POST', DET], ['/api/key', 'GET', undefined]]) {
      const r = await at(method, route, { headers: KEYH('has a space inside the key 123456'), body });
      expect(`${route} with a malformed X-OpenRouter-Key → 400 "That OpenRouter key does not look right. Paste it again."`, r.status === 400 && r.error === SENTENCE.badKey, { status: r.status, error: r.error }, { status: 400, error: SENTENCE.badKey });
    }
    expect('the malformed key reached no upstream', seen.length === 0, seen.length, 0);

    // the page key reaches the fake upstream as a Bearer token (the .env key, if one exists here, loses to it)
    script = { status: 200, body: JSON.stringify({ data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } }) };
    let r = await at('POST', '/api/image', { headers: KEYH(PAGE_KEY), body: IMG });
    let last = seen[seen.length - 1];
    expect('/api/image with a header key → upstream POST /images with Authorization "Bearer <page key>", answer 200',
      r.status === 200 && r.json.image === 'data:image/png;base64,QUJD' && last && last.method === 'POST' && last.url === '/images' && last.auth === 'Bearer ' + PAGE_KEY,
      { status: r.status, last: last && { url: last.url, auth: last.auth } }, { status: 200, url: '/images' });
    expect('the payload sent upstream is the server\'s own (model, prompt, resolution, aspect_ratio)',
      jsonOf(last.body) && jsonOf(last.body).model === 'google/gemini-nano-banana-3' && jsonOf(last.body).prompt === 'fake upstream check' && jsonOf(last.body).resolution === '1K' && jsonOf(last.body).aspect_ratio === '1:1', last.body.slice(0, 120), 'model/prompt/resolution/aspect_ratio');
    r = await at('POST', '/api/image', { headers: KEYH('  ' + PAGE_KEY + '  '), body: IMG });
    last = seen[seen.length - 1];
    expect('a header key with spaces around it is trimmed before it goes upstream', r.status === 200 && last.auth === 'Bearer ' + PAGE_KEY, last.auth, 'Bearer <page key>');

    script = { status: 200, body: JSON.stringify({ choices: [{ message: { content: '{"parts":[{"name":"Boat","description":"a boat"}],"background":"sea"}' } }], usage: { cost: 0.002 } }) };
    r = await at('POST', '/api/detect', { headers: KEYH(PAGE_KEY), body: DET });
    last = seen[seen.length - 1];
    expect('/api/detect with a header key → upstream POST /chat/completions with "Bearer <page key>", answer 200',
      r.status === 200 && r.json.parts.length === 1 && last.url === '/chat/completions' && last.auth === 'Bearer ' + PAGE_KEY, { status: r.status, url: last.url, auth: last.auth }, { status: 200, url: '/chat/completions' });

    // /api/key: the free key check, mapped to the KEY.md shape, never logged
    const logLines = () => (fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean).length : 0);
    const linesBefore = logLines();
    script = { status: 200, body: JSON.stringify({ data: { label: 'sk-or-v1-abc…xyz', limit: 10, limit_remaining: 7.5, usage: 2.5, is_free_tier: false } }) };
    r = await at('GET', '/api/key', { headers: { 'X-OpenRouter-Key': PAGE_KEY } });
    last = seen[seen.length - 1];
    const wantKey = { ok: true, source: 'page', label: 'sk-or-v1-abc…xyz', limit: 10, limitRemaining: 7.5, usage: 2.5, isFreeTier: false };
    expect('GET /api/key with a header key → upstream GET /key with "Bearer <page key>", the KEY.md §2 shape',
      r.status === 200 && JSON.stringify(r.json) === JSON.stringify(wantKey) && last.method === 'GET' && last.url === '/key' && last.auth === 'Bearer ' + PAGE_KEY, { status: r.status, json: r.json, url: last.url }, wantKey);
    script = { status: 200, body: JSON.stringify({ data: { label: 'only a label' } }) };
    r = await at('GET', '/api/key', { headers: { 'X-OpenRouter-Key': PAGE_KEY } });
    expect('GET /api/key: every value OpenRouter leaves out is null', r.status === 200 && r.json.limit === null && r.json.limitRemaining === null && r.json.usage === null && r.json.isFreeTier === null && r.json.label === 'only a label', r.json, 'nulls');
    script = { status: 401, body: JSON.stringify({ error: { message: 'User not found. ' + PAGE_KEY } }) };
    r = await at('GET', '/api/key', { headers: { 'X-OpenRouter-Key': PAGE_KEY } });
    expect('GET /api/key, upstream 401 → 401 "OpenRouter refused this key." and no key in the answer', r.status === 401 && r.error === SENTENCE.keyRefused && !r.text.includes(PAGE_KEY), { status: r.status, error: r.error }, { status: 401, error: SENTENCE.keyRefused });
    script = { destroy: true };
    r = await at('GET', '/api/key', { headers: { 'X-OpenRouter-Key': PAGE_KEY } });
    expect('GET /api/key, upstream connection cut → 502 "OpenRouter could not be reached. Try again."', r.status === 502 && r.error === 'OpenRouter could not be reached. Try again.', { status: r.status, error: r.error }, 502);
    expect('/api/key wrote nothing to the call log', logLines() === linesBefore, logLines() - linesBefore, 0);
    const guard1 = await rawAt('/api/key', { 'X-OpenRouter-Key': PAGE_KEY, Origin: 'http://evil.example' });
    const guard2 = await rawAt('/api/key', { 'X-OpenRouter-Key': PAGE_KEY, Host: 'evil.example' });
    const beforeGuard = seen.length;
    expect('the Origin guard refuses /api/key from a foreign page (403)', guard1.status === 403 && guard1.error === 'This page is not allowed to use the studio.', guard1, 403);
    expect('the Host guard refuses /api/key for a foreign host (403)', guard2.status === 403 && guard2.error === 'This address is not allowed.', guard2, 403);
    expect('a refused /api/key request reached no upstream', seen.length === beforeGuard, seen.length, beforeGuard);

    // upstream failures with the page key: the sentence, the status, the key nowhere in the answer
    script = { status: 401, body: JSON.stringify({ error: { message: 'No auth credentials found ' + PAGE_KEY } }) };
    r = await at('POST', '/api/image', { headers: KEYH(PAGE_KEY), body: IMG });
    expect('/api/image, upstream 401 → 401 "OpenRouter refused the key (401). Check it with the Key button." and no key in the answer', r.status === 401 && r.error === SENTENCE.key401 && !r.text.includes(PAGE_KEY), { status: r.status, error: r.error }, { status: 401, error: SENTENCE.key401 });
    script = { status: 403, body: JSON.stringify({ error: { message: 'Blocked for ' + PAGE_KEY + ' policy' } }) };
    r = await at('POST', '/api/detect', { headers: KEYH(PAGE_KEY), body: DET });
    expect('/api/detect, upstream 403 echoing the page key → the key is blanked', r.status === 403 && !r.text.includes(PAGE_KEY) && r.error.includes('[key removed]'), r.error, 'no key');

    // the log file the server wrote: only its own calls, never a key
    const logText = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
    const lines = logText.split('\n').filter(Boolean);
    expect('the temp call log has one new line for each of the 2 failed upstream calls, and none for /api/key', lines.length === linesBefore + 2, lines.length, linesBefore + 2);
    expect('the temp call log never holds the page key or an Authorization header', !logText.includes(PAGE_KEY) && !logText.includes('Authorization'), logText.includes(PAGE_KEY), false);
    const viaLog = await at('GET', '/api/log?tail=200');
    expect('/api/log (read from NB3_LOG_FILE) shows those calls and no key', viaLog.status === 200 && viaLog.json.entries.length === lines.length && !viaLog.text.includes(PAGE_KEY), viaLog.json && viaLog.json.entries.length, lines.length);

    // FIX-A2 A4: a key that straddles the 4000-character cut of a non-JSON upstream answer is scrubbed BEFORE the cut
    const readLog = () => (fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8').split('\n').filter(Boolean) : []);
    let before = readLog().length;
    script = { status: 500, body: 'x'.repeat(3990) + PAGE_KEY + ' tail' };
    r = await at('POST', '/api/image', { headers: KEYH(PAGE_KEY), body: IMG });
    let fresh = readLog().slice(before).join('\n');
    expect('A4: a non-JSON upstream answer with the key across the 4000-character cut: no part of the key reaches the call log',
      r.status === 502 && fresh.length > 0 && !fresh.includes(PAGE_KEY.slice(0, 10)) && fresh.includes('[key rem'), { status: r.status, leaked: fresh.includes(PAGE_KEY.slice(0, 10)), lines: fresh.length }, 'no key fragment');
    // FIX-A2 A5: a key typed into a prompt is not written to the call log (the request payload is scrubbed too)
    before = readLog().length;
    script = { status: 200, body: JSON.stringify({ data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } }) };
    r = await at('POST', '/api/image', { headers: KEYH(PAGE_KEY), body: JSON.stringify({ prompt: 'draw ' + PAGE_KEY + ' please' }) });
    fresh = readLog().slice(before).join('\n');
    expect('A5: a prompt that holds the key is sent upstream as typed, but the call log line holds no key',
      r.status === 200 && fresh.length > 0 && !fresh.includes(PAGE_KEY) && fresh.includes('draw [key removed] please') && (jsonOf(seen[seen.length - 1].body) || {}).prompt === 'draw ' + PAGE_KEY + ' please',
      { status: r.status, leaked: fresh.includes(PAGE_KEY) }, 'no key in the log');
  } finally {
    await stopServer(child);
    await new Promise((r) => fake.close(r));
    fs.rmSync(temp, { recursive: true, force: true });
  }
}

async function main() {
  const exportsBefore = listExports();
  const logBefore = hashFile(CALL_LOG);

  const syntax = spawnSync(process.execPath, ['--check', 'server.js'], { cwd: ROOT, windowsHide: true, encoding: 'utf8' });
  expect('node --check server.js', syntax.status === 0, (syntax.stderr || '').trim().slice(0, 300) || syntax.status, 0);

  // offline: before the server exists
  checkRequireIsSafe();
  checkUpstreamFailure();
  checkPickKey();
  try {
    await checkKeySandbox();
  } catch (err) {
    bad('key sandbox run', String(err && err.stack || err).slice(0, 400), 'every key sandbox check run');
  }
  try {
    await checkKeyRoutes();
  } catch (err) {
    bad('key routes run', String(err && err.stack || err).slice(0, 400), 'every key route check run');
  }
  try {
    await checkInProcess();
  } catch (err) {
    bad('sandbox run', String(err && err.stack || err).slice(0, 400), 'every sandbox check run');
  }

  let child = null;
  try {
    child = await startServer();
    pass(`server started on port ${PORT}`);
    expect('the start line is exactly "NB3 Studio on http://localhost:' + PORT + '/nano-banana-studio/"', child.startOutput.trim() === `NB3 Studio on http://localhost:${PORT}/nano-banana-studio/`,
      child.startOutput.trim(), `NB3 Studio on http://localhost:${PORT}/nano-banana-studio/`);
    await runChecks(child);
  } catch (err) {
    bad('server run', String(err && err.message), 'every check run');
  } finally {
    if (child) await stopServer(child);
  }

  // as found: no recording left behind, no paid call logged
  const exportsAfter = listExports();
  expect('exports/ ends as it was found', JSON.stringify(exportsAfter) === JSON.stringify(exportsBefore), exportsAfter, exportsBefore,
    exportsBefore.length ? exportsBefore.join(', ') : 'empty');
  const logAfter = hashFile(CALL_LOG);
  expect('logs/calls.jsonl is byte for byte as found: this run made no paid call', logAfter === logBefore, logAfter.slice(0, 12), logBefore.slice(0, 12));
  console.log(`${passed} passed, ${failed} failed`);
}

await main();

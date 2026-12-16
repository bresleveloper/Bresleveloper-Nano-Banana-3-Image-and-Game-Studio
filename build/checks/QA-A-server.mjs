// QA-A area 6 (PLAN.md §5.6): the server, spoken to directly with node:http (raw paths, chosen Host and Origin headers).
// Every request to a paid route is one the server refuses BEFORE any upstream call (server.js: checkGuard, the method check,
// checkBodyType, readBody's size limit and parseJson all run before readKeys and before any fetch; the empty object {} to
// /api/image, /api/detect and /api/svg-layers stops at the prompt or picture check, also before readKeys).
//   a. path tricks       b. other Origins and Hosts       c. bodies over the limit       d. wrong methods
//   e. broken JSON and wrong body types       f. no answer and no log line holds the key       g. it stays up
//   node build/checks/QA-A-server.mjs      (starts its own server on 4586, with its stdout/stderr in QA-A-assets/QA-A-server-stdout.log)
import http from 'node:http';
import { ensureServer, openOut, say, j, ASSETS, join, ROOT, readFileSync, existsSync, readdirSync, stopIfStarted, serverPid, sleep } from './QA-A-lib.mjs';

openOut('server');
const LOG = join(ASSETS, 'QA-A-server-stdout.log');
const PORT = 4586;
const CALLS = join(ROOT, 'logs', 'calls.jsonl');
// read-only: the number of lines of the call log, and how many of them look like they hold an OpenRouter key (never printed)
const callLog = () => { if (!existsSync(CALLS)) return { lines: 0, keyLike: 0 }; const t = readFileSync(CALLS, 'utf8'); return { lines: t.split('\n').filter((l) => l.trim()).length, keyLike: (t.match(/sk-or-[A-Za-z0-9_-]{10,}/g) || []).length }; };
const calls0 = callLog();
const srv = await ensureServer({ logFile: LOG });
say(`server ${j({ pid: srv.pid, reused: srv.reused, status: srv.status })}`);
if (srv.reused) say('NOTE: the server was already running, so its stdout is not captured here.');
const results = [];
const verdict = (name, pass, detail) => { results.push({ name, pass }); say(`${pass === null ? 'NOT RUN' : pass ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };
const bodies = [];

/** One raw request. headers: given as is (host included); body: a Buffer or a function that writes the body. */
function req({ method = 'GET', path = '/', headers = {}, body = null, timeout = 20000 }) {
  return new Promise((resolve) => {
    const h = { host: '127.0.0.1:' + PORT, ...headers };
    for (const k of Object.keys(h)) if (h[k] === null) delete h[k];
    const r = http.request({ host: '127.0.0.1', port: PORT, method, path, headers: h, setHost: false }, (res) => {
      const chunks = [];
      res.on('data', (c) => { if (chunks.reduce((a, x) => a + x.length, 0) < 200000) chunks.push(c); });
      res.on('end', () => { const text = Buffer.concat(chunks).toString('utf8'); bodies.push(text); resolve({ status: res.statusCode, headers: res.headers, text, json: (() => { try { return JSON.parse(text); } catch { return null; } })() }); });
      res.on('error', (e) => resolve({ status: res.statusCode, error: String(e) }));
    });
    r.setTimeout(timeout, () => { r.destroy(new Error('timeout')); });
    r.on('error', (e) => resolve({ status: null, error: e.code || String(e) }));
    if (typeof body === 'function') body(r); else { if (body) r.write(body); r.end(); }
  });
}
const OK_HDR = { origin: 'http://127.0.0.1:' + PORT, 'content-type': 'application/json' };

// ---- a. path tricks
say('== a. path tricks (GET)');
const tricks = ['/..%2f.env', '/%2e%2e/', '/%2e%2e/.env', '/%2e%2e/server.js', '/..%2fserver.js', '/js/../../server.js', '/%2e%2e%2f%2e%2e%2f.env', '/..%5c.env', '/..%5cserver.js', '/..\\server.js',
  '/%252e%252e/server.js', '/%00', '/index.html%00.png', '/.env', '/exports/..%2f.env', '/exports/../server.js', '/exports/%2e%2e%2fserver.js', '//etc/passwd', '/vendor/../../logs/calls.jsonl',
  '/%c0%ae%c0%ae/server.js', '/app/../server.js', '/..', '/js/%2e%2e/%2e%2e/server.js', '/logs/calls.jsonl', '/../logs/calls.jsonl', '/api/../server.js', '/api/..%2f..%2fserver.js', '/demo/..%2f..%2f..%2f.env'];
let trickOk = 0;
for (const p of tricks) {
  const r = await req({ path: p });
  const leaks = /OPENROUTER|require\('http'\)|"route":|sk-or-/.test(r.text || '');
  const ok = r.status !== null && r.status >= 400 && r.status < 500 && !leaks;
  if (ok) trickOk++;
  say(`  ${ok ? 'ok  ' : 'BAD '} ${p} -> ${r.status} ${(r.text || r.error || '').slice(0, 70).replace(/\n/g, ' ')}`);
}
verdict('a. path tricks are refused and show nothing outside app/', trickOk === tricks.length, `${trickOk} of ${tricks.length} refused (4xx) with nothing from server.js, .env or the call log`);
const ctl = await req({ path: '/index.html' });
verdict('a. control: /index.html is served', ctl.status === 200, String(ctl.status));

// ---- b. Origins and Hosts
say('\n== b. other Origins and Hosts');
const hostCases = [
  ['Host evil.example:4586', { host: 'evil.example:' + PORT }, 403],
  ['Host localhost:4586 (allowed)', { host: 'localhost:' + PORT }, 200],
  ['Host LOCALHOST:4586 (case)', { host: 'LOCALHOST:' + PORT }, 200],
  ['Host 127.0.0.1 without the port', { host: '127.0.0.1' }, 403],
  ['Host 127.0.0.1:4577 (another port)', { host: '127.0.0.1:4577' }, 403],
  ['no Host header (Node itself answers 400 before the studio sees it; either refusal counts)', { host: null }, 'refused'],
  ['Origin http://evil.example', { origin: 'http://evil.example' }, 403],
  ['Origin null', { origin: 'null' }, 403],
  ['Origin http://localhost:4586.evil.example', { origin: 'http://localhost:' + PORT + '.evil.example' }, 403],
  ['Origin https://127.0.0.1:4586 (https)', { origin: 'https://127.0.0.1:' + PORT }, 403],
  ['Origin http://127.0.0.1:4577 (another port)', { origin: 'http://127.0.0.1:4577' }, 403],
  ['Origin http://127.0.0.1:4586 (allowed)', { origin: 'http://127.0.0.1:' + PORT }, 200],
];
let hostOk = 0;
for (const [label, hdr, want] of hostCases) {
  const r = await req({ path: '/api/status', headers: hdr });
  const ok = want === 'refused' ? r.status === 400 || r.status === 403 : r.status === want;
  if (ok) hostOk++;
  say(`  ${ok ? 'ok  ' : 'BAD '} GET /api/status, ${label} -> ${r.status} (want ${want}) ${(r.text || '').slice(0, 60)}`);
}
verdict('b. /api/status: other Hosts and Origins get 403, the studio\'s own get 200', hostOk === hostCases.length, `${hostOk} of ${hostCases.length}`);
let paidOk = 0;
const paidCases = [];
for (const route of ['/api/image', '/api/detect', '/api/svg-layers', '/api/video/start', '/api/log']) {
  for (const [label, hdr] of [['Host evil.example', { host: 'evil.example:' + PORT, ...OK_HDR }], ['Origin http://evil.example', { ...OK_HDR, origin: 'http://evil.example' }]]) {
    const method = route === '/api/log' ? 'GET' : 'POST';
    const r = await req({ method, path: route, headers: hdr, body: method === 'POST' ? Buffer.from('{"prompt":"qa"}') : null });
    paidCases.push(`${method} ${route} ${label} -> ${r.status}`);
    if (r.status === 403) paidOk++;
  }
}
say('  ' + paidCases.join('\n  '));
verdict('b. the paid and video routes refuse other Hosts and Origins (403, before the body is read)', paidOk === 10, `${paidOk} of 10`);
// the static files and the exports folder: the guard only covers /api/
const st = await req({ path: '/index.html', headers: { host: 'evil.example:' + PORT } });
const exp = readdirSync(join(ROOT, 'exports')).find((n) => /^[A-Za-z0-9._-]+\.(mp4|png)$/.test(n));
// with no export on disk, a made-up name still shows whether the guard ran: the guard would answer 403 before the file lookup's 404
const exName = exp || 'qa-a-no-such-export.mp4';
const ex = await req({ method: 'GET', path: '/exports/' + exName, headers: { host: 'evil.example:' + PORT, range: 'bytes=0-15' } });
const exGood = await req({ method: 'GET', path: '/exports/' + exName, headers: { range: 'bytes=0-15' } });
say(`  GET /index.html with Host evil.example -> ${st.status}; GET /exports/${exName}${exp ? '' : ' (made-up name, exports/ is empty)'} with Host evil.example -> ${ex.status}, with the studio's own Host -> ${exGood.status}`);
verdict('b. static files and /exports/ refuse a foreign Host (DNS rebinding)', st.status === 403 && ex.status === 403, `/index.html ${st.status}; /exports/ ${ex.status} (the Host/Origin guard runs only for /api/; ${exp ? 'a real export' : 'a 404 rather than 403 means the guard was skipped'})`);

// ---- c. bodies over the limit
say('\n== c. bodies over the limit (64 MiB for JSON, 48 MiB for a video frame)');
const MiB = 1024 * 1024;
async function bigPost(path, size, type = 'application/json') {
  const t0 = Date.now();
  let sent = 0;
  const r = await req({
    method: 'POST', path, headers: { ...OK_HDR, 'content-type': type, 'content-length': String(size) }, timeout: 60000,
    body: (rq) => {
      const block = Buffer.alloc(MiB, 0x20);
      const pump = () => {
        while (sent < size) {
          const n = Math.min(MiB, size - sent);
          sent += n;
          if (!rq.write(n === MiB ? block : block.subarray(0, n))) { rq.once('drain', pump); return; }
        }
        rq.end();
      };
      rq.on('error', () => {});
      pump();
    },
  });
  return { ...r, ms: Date.now() - t0, sentMiB: Math.round(sent / MiB) };
}
const bigCases = [['/api/image', 65 * MiB], ['/api/detect', 65 * MiB], ['/api/svg-layers', 65 * MiB]];
let bigOk = 0;
for (const [path, size] of bigCases) {
  const r = await bigPost(path, size);
  const ok = r.status === 413 && r.json && typeof r.json.error === 'string';
  if (ok) bigOk++;
  say(`  ${ok ? 'ok  ' : 'BAD '} POST ${path} ${size / MiB} MiB -> ${r.status} ${r.error || ''} ${(r.text || '').slice(0, 80)} (${r.ms} ms, ${r.sentMiB} MiB written)`);
}
verdict('c. JSON bodies over 64 MiB get 413 with a sentence', bigOk === bigCases.length, `${bigOk} of ${bigCases.length}`);
const fr = await bigPost('/api/video/frame?id=nosuchjob&n=1', 49 * MiB, 'image/png');
say(`  POST /api/video/frame 49 MiB to an unknown job -> ${fr.status} ${(fr.text || fr.error || '').slice(0, 80)}`);
verdict('c. a video frame for an unknown job is refused at once', fr.status === 400 || fr.status === 503 || fr.status === 413, `${fr.status} (400 = unknown job, checked before the body; 503 = no ffmpeg)`);
const under = await req({ method: 'POST', path: '/api/image', headers: OK_HDR, body: Buffer.from('{"prompt": ' + ' '.repeat(2 * MiB) + '}') });
say(`  POST /api/image 2 MiB of broken JSON -> ${under.status} ${(under.text || '').slice(0, 60)}`);

// ---- d. wrong methods
say('\n== d. wrong methods');
const methodCases = [['PUT', '/api/image', 405], ['DELETE', '/api/image', 405], ['PATCH', '/api/detect', 405], ['OPTIONS', '/api/image', 405], ['GET', '/api/image', 405], ['GET', '/api/svg-layers', 405],
  ['POST', '/api/status', 405], ['POST', '/index.html', 405], ['PUT', '/', 405], ['DELETE', '/js/main.js', 405], ['TRACE', '/api/status', 405], ['HEAD', '/api/status', 200], ['GET', '/api/nothing', 404]];
let mOk = 0;
for (const [m, p, want] of methodCases) {
  const r = await req({ method: m, path: p, headers: m === 'GET' || m === 'HEAD' ? {} : OK_HDR, body: m === 'POST' || m === 'PUT' || m === 'PATCH' ? Buffer.from('{}') : null });
  const ok = r.status === want;
  if (ok) mOk++;
  say(`  ${ok ? 'ok  ' : 'BAD '} ${m} ${p} -> ${r.status} (want ${want}) ${(r.text || r.error || '').slice(0, 60)}`);
}
verdict('d. wrong methods get 405 (HEAD on a GET route is allowed)', mOk === methodCases.length, `${mOk} of ${methodCases.length}`);

// ---- e. broken JSON and wrong body types
say('\n== e. broken JSON, not an object, wrong content type, empty object');
const jsonCases = [
  ['/api/image', '{"prompt":', 'application/json', 400], ['/api/image', '[]', 'application/json', 400], ['/api/image', '"text"', 'application/json', 400], ['/api/image', 'null', 'application/json', 400],
  ['/api/image', '{"prompt":"x"}', 'text/plain', 415], ['/api/image', '{}', 'application/json', 400], ['/api/image', '', 'application/json', 400], ['/api/image', '﻿{"a":1}', 'application/json', 400],
  ['/api/detect', '{"image":', 'application/json', 400], ['/api/detect', '{}', 'application/json', 400], ['/api/detect', '{"image":"data:image/png"}', 'application/xml', 415],
  ['/api/svg-layers', '{bad json}', 'application/json', 400], ['/api/svg-layers', '{}', 'application/json', 400], ['/api/video/start', '{"fps":', 'application/json', 'any4xx/503'],
];
let eOk = 0;
for (const [p, body, type, want] of jsonCases) {
  const r = await req({ method: 'POST', path: p, headers: { ...OK_HDR, 'content-type': type }, body: Buffer.from(body) });
  const ok = want === 'any4xx/503' ? (r.status >= 400 && r.status < 500) || r.status === 503 : r.status === want;
  const sentence = r.json && typeof r.json.error === 'string' ? r.json.error : null;
  if (ok && sentence) eOk++;
  say(`  ${ok && sentence ? 'ok  ' : 'BAD '} POST ${p} ${type} ${j(body.slice(0, 24))} -> ${r.status} (want ${want}) ${j(sentence)}`);
}
verdict('e. broken JSON and wrong body types get their refusal with a sentence', eOk === jsonCases.length, `${eOk} of ${jsonCases.length}`);

// ---- g. staying up: a request cut off half-way, then fifty at once
say('\n== g. a body cut off half-way, then 50 requests at once');
await new Promise((resolve) => {
  const r = http.request({ host: '127.0.0.1', port: PORT, method: 'POST', path: '/api/image', headers: { ...OK_HDR, host: '127.0.0.1:' + PORT, 'content-length': '100000' }, setHost: false });
  r.on('error', () => resolve());
  r.write('{"prompt": "cut');
  setTimeout(() => { r.destroy(); resolve(); }, 300);
});
await sleep(300);
const many = await Promise.all(Array.from({ length: 50 }, () => req({ path: '/api/status' })));
const up = many.filter((r) => r.status === 200).length;
verdict('g. after a cut-off body the server still answers 50 requests at once', up === 50, `${up} of 50 answered 200; server pid ${serverPid()} still running ${(() => { try { process.kill(serverPid(), 0); return true; } catch { return false; } })()}`);

// ---- f. the key
say('\n== f. the key in answers and log lines');
const status = await req({ path: '/api/status' });
const logR = await req({ path: '/api/log?tail=200' });
const allText = bodies.join('\n');
const keyLikeAnswers = (allText.match(/sk-or-[A-Za-z0-9_-]{10,}/g) || []).length;
const envLike = /OPENROUTER_API_KEY\s*=|GEMINI_API_KEY\s*=/.test(allText);
const stdout = existsSync(LOG) ? readFileSync(LOG, 'utf8') : '';
const keyLikeStdout = (stdout.match(/sk-or-[A-Za-z0-9_-]{10,}/g) || []).length + (/API_KEY\s*=/.test(stdout) ? 1 : 0);
const calls1 = callLog();
say(`  /api/status says openrouter=${status.json && status.json.openrouter}, gemini=${status.json && status.json.gemini} (booleans only: ${status.json && typeof status.json.openrouter === 'boolean'})`);
say(`  answers read: ${bodies.length}; key-like strings in them: ${keyLikeAnswers}; an .env line in them: ${envLike}`);
say(`  server stdout/stderr (${stdout.length} chars): key-like strings ${keyLikeStdout}; text: ${j(stdout.slice(0, 300))}`);
say(`  logs/calls.jsonl lines before ${calls0.lines} after ${calls1.lines}; key-like strings in it ${calls1.keyLike} (count only, nothing printed)`);
say(`  /api/log answer: ${logR.status}, ${logR.json ? logR.json.entries.length : '?'} entries, fields ${logR.json && logR.json.entries[0] ? j(Object.keys(logR.json.entries[0])) : '-'}`);
verdict('f. no answer, no server output and no call-log line holds a key; the refusals wrote no call-log line', keyLikeAnswers === 0 && !envLike && keyLikeStdout === 0 && calls1.keyLike === 0 && calls1.lines === calls0.lines,
  `key-like strings: answers ${keyLikeAnswers}, stdout ${keyLikeStdout}, call log ${calls1.keyLike}; call-log lines ${calls0.lines} -> ${calls1.lines}`);
verdict('f. with a real key present: scrubbing of an upstream answer that echoes the key', null, `not run: there is no OpenRouter key on this machine (status openrouter=${status.json && status.json.openrouter}), and a key may not be made or a paid call sent`);

say(`\nRESULT server: ${results.filter((r) => r.pass).length} pass, ${results.filter((r) => r.pass === false).length} fail, ${results.filter((r) => r.pass === null).length} not run, of ${results.length}`);
stopIfStarted();

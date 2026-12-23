// QA-A group 6: the server, with the key header (docs/KEY.md). No browser. No paid call: the server is started on port 4586 with
// NB3_OPENROUTER_BASE pointing at a fake OpenRouter inside this script (127.0.0.1), NB3_LOG_FILE at a temp file. Every key used here is
// a made-up string. The repository's logs/calls.jsonl is counted before and after (it must stay as found).
//   S1 path tricks   S2 Host and Origin   S3 methods, content types, broken JSON   S4 body limit
//   S5 the key header: malformed, huge, newline, doubled   S6 /api/key guard   S7 no answer, no log line, no stdout line holds a key
//   node build/checks/QA-A-server.mjs
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ROOT, openOut, say, j, stopServer, serverPid, ASSETS, sleep } from './QA-A-lib.mjs';

openOut('server');
const PORT = 4586;
const CALL_LOG = path.join(ROOT, 'logs', 'calls.jsonl');
const linesBefore = fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length;
const KEY = 'sk-or-v1-QAFAKEKEY0123456789abcdef0123456789';
const KEY_ODD = 'sk-or-v1-QA"FAKE\\KEY$&.*+?^{}()|[]0123456789abc'; // quote, backslash and regex characters
const KEY_B = 'sk-or-v1-QAFAKEKEYBBBBBBBBBBBBBBBBBBBBBBBBBB';
const results = [];
const verdict = (id, ok, text) => { results.push({ id, ok }); say(`${ok ? 'PASS' : 'FAIL'} ${id}: ${text}`); };
const allAnswers = []; // every answer (status, headers, body) for the final key scan

// ---- the fake OpenRouter
const upstream = []; // what the fake received
let mode = 'ok';
const fake = http.createServer((rq, rs) => {
  const chunks = [];
  rq.on('data', (c) => chunks.push(c));
  rq.on('end', () => {
    const auth = rq.headers.authorization || '';
    upstream.push({ method: rq.method, url: rq.url, auth, bytes: Buffer.concat(chunks).length });
    const send = (code, obj) => { rs.writeHead(code, { 'Content-Type': 'application/json' }); rs.end(JSON.stringify(obj)); };
    if (mode === 'echo') {
      if (rq.url === '/key') send(200, { data: { label: 'label echoes ' + auth.replace('Bearer ', ''), limit: 5, limit_remaining: 4, usage: 1, is_free_tier: false } });
      else send(500, { error: { message: 'internal error for ' + auth + ' and ' + auth.replace('Bearer ', '') } });
    } else if (mode === 'echo401') {
      send(401, { error: { message: 'No auth credentials found for ' + auth.replace('Bearer ', '') } });
    } else if (rq.url === '/key') send(200, { data: { label: 'qa key', limit: 5, limit_remaining: 4.25, usage: 0.75, is_free_tier: false } });
    else send(200, { data: [{ b64_json: 'QUJD', media_type: 'image/png' }], usage: { cost: 0.04 } });
  });
});
await new Promise((r) => fake.listen(0, '127.0.0.1', r));
const fakePort = fake.address().port;

// ---- my server, on 4586, with the fake as its upstream
stopServer(); // the plain one other scripts left (by pid, mine only)
await sleep(500);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qa-a-srv-'));
const LOGFILE = path.join(tmp, 'calls.jsonl');
let out = '';
const child = spawn(process.execPath, ['server.js'], { cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT), NB3_OPENROUTER_BASE: `http://127.0.0.1:${fakePort}`, NB3_LOG_FILE: LOGFILE }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
fs.writeFileSync(path.join(ASSETS, 'server.pid'), String(child.pid));
child.stdout.on('data', (d) => { out += d; });
child.stderr.on('data', (d) => { out += d; });
for (let i = 0; i < 80 && !/NB3 Studio on/.test(out); i++) await sleep(100);
say('server pid ' + child.pid + ' on ' + PORT + ' upstream ' + fakePort + ' log ' + LOGFILE + ' start line: ' + out.trim().slice(0, 100));

// ---- helpers
function raw(text, { body = null, wait = 4000, max = 400000 } = {}) {
  return new Promise((resolve) => {
    const s = net.connect(PORT, '127.0.0.1');
    const chunks = [];
    let done = false;
    const finish = (why) => {
      if (done) return; done = true; clearTimeout(timer); s.destroy();
      const buf = Buffer.concat(chunks);
      const head = buf.toString('latin1').split('\r\n\r\n')[0];
      const m = /^HTTP\/1\.\d (\d+)/.exec(head);
      const rest = buf.toString('utf8').split('\r\n\r\n').slice(1).join('\r\n\r\n');
      const r = { status: m ? Number(m[1]) : 0, head, body: rest, closed: why };
      allAnswers.push({ req: (Buffer.isBuffer(text) ? text.toString('latin1') : text).split('\r\n')[0].slice(0, 80), head, body: rest });
      resolve(r);
    };
    const timer = setTimeout(() => finish('timeout'), wait);
    s.on('connect', () => { s.write(Buffer.isBuffer(text) ? text : Buffer.from(text, 'latin1')); if (body) s.write(body); });
    s.on('data', (d) => { chunks.push(d); if (Buffer.concat(chunks).length > max) finish('max'); });
    s.on('end', () => finish('end'));
    s.on('error', () => finish('error'));
    s.on('close', () => finish('close'));
  });
}
const req = (method, p, { host = `127.0.0.1:${PORT}`, headers = {}, body = null, extra = '' } = {}) => {
  const hs = Object.entries({ Host: host, Connection: 'close', ...(body !== null ? { 'Content-Length': Buffer.byteLength(body, 'utf8') } : {}), ...headers }).filter(([, v]) => v !== null).map(([k, v]) => `${k}: ${v}`).join('\r\n');
  return raw(`${method} ${p} HTTP/1.1\r\n${hs}\r\n${extra}\r\n`, { body: body !== null ? Buffer.from(body, 'utf8') : null });
};
const alive = async () => { const r = await req('GET', '/api/status'); return r.status === 200; };
const upstreamCalls = () => upstream.length;
const SRC_MARK = /NB3 studio server|KEY_HEADER|require\('node:|spawnSync/;
const IMG_BODY = JSON.stringify({ prompt: 'a cat', size: '1K', aspect: '1:1' });

// ============================================================ S1 path tricks
{
  const tries = ['/..%2f.env', '/%2e%2e/', '/%2e%2e%2f.env', '/..%2fserver.js', '/%2e%2e%2fserver.js', '/../server.js', '/app/../server.js', '/.env', '/%2eenv', '//etc/passwd', '/%2e%2e%2f%2e%2e%2fetc%2fpasswd',
    '/js/..%5c..%5cserver.js', '/js/..\\..\\server.js', '/%00', '/index.html%00.png', '/%c0%ae%c0%ae/server.js', '/logs/calls.jsonl', '/exports/..%2fserver.js', '/exports/x.mp4/../../server.js', '/api/../server.js',
    '/api%2fstatus', '/js/../../server.js', '/nano-banana-studio/../server.js', '/nano-banana-studio/..%2fserver.js', '/nano-banana-studio/%2e%2e/logs/calls.jsonl', '/nano-banana-studio/image-studio/../../.env', '/%252e%252e/server.js', '/..;/server.js', '/package.json', '/CLAUDE.md', '/docs/PLAN.md', '/build/jobs/QA.md', '/node_modules', '/.git/config', '/' + 'a'.repeat(20000)];
  const bad = [];
  const table = [];
  for (const p of tries) {
    const r = await req('GET', p);
    const leaked = SRC_MARK.test(r.body) || /sk-or-/.test(r.body) || (r.status === 200 && /OPENROUTER_API_KEY|GEMINI_API_KEY/.test(r.body));
    table.push(`${p.length > 40 ? p.slice(0, 24) + '...(' + p.length + ')' : p} -> ${r.status}`);
    if (leaked || r.status === 200 && p !== '/package.json' && !['/'].includes(p)) bad.push(`${p.slice(0, 50)} -> ${r.status}${leaked ? ' LEAK' : ''}`);
  }
  say('   ' + table.join('; '));
  verdict('S1 path tricks', bad.length === 0, `${tries.length} paths; ${bad.length} answered 200 or leaked${bad.length ? ': ' + bad.join(' | ') : ''}; server alive after: ${await alive()}`);
}
// ============================================================ S2 Host and Origin
{
  const rows = [];
  const check = async (label, r, want) => { rows.push(`${label} -> ${r.status}`); return want(r.status); };
  let ok = true;
  const before = upstreamCalls();
  const H = { good1: `127.0.0.1:${PORT}`, good2: `localhost:${PORT}`, upper: `LOCALHOST:${PORT}` };
  ok = (await check('Host 127.0.0.1:4586', await req('GET', '/api/status', { host: H.good1 }), (s) => s === 200)) && ok;
  ok = (await check('Host localhost:4586', await req('GET', '/api/status', { host: H.good2 }), (s) => s === 200)) && ok;
  ok = (await check('Host LOCALHOST:4586 (upper case)', await req('GET', '/api/status', { host: H.upper }), (s) => s === 200)) && ok;
  for (const host of ['evil.com', 'evil.com:4586', `127.0.0.1:${PORT}.evil.com`, `127.0.0.1:${PORT}@evil.com`, 'localhost', '127.0.0.1', 'localhost:4577', `[::1]:${PORT}`, '', `localhost:${PORT} `, `0.0.0.0:${PORT}`, `localhost.:${PORT}`]) {
    ok = (await check('Host "' + host + '"', await req('GET', '/api/status', { host }), (s) => s === 403 || s === 400 || (host.endsWith(' ') && s === 200))) && ok;
  }
  const nohost = await raw('GET /api/status HTTP/1.0\r\n\r\n');
  ok = (await check('no Host header (HTTP/1.0)', nohost, (s) => s === 403 || s === 400)) && ok;
  for (const origin of ['http://evil.com', 'null', 'https://localhost:4586', `http://localhost:${PORT}.evil.com`, 'http://localhost:4577', 'http://[::1]:4586', '']) {
    ok = (await check('Origin "' + origin + '" on GET /api/status', await req('GET', '/api/status', { headers: { Origin: origin } }), (s) => s === 403 || s === 400)) && ok;
  }
  ok = (await check('Origin http://localhost:4586 (own page)', await req('GET', '/api/status', { headers: { Origin: `http://localhost:${PORT}` } }), (s) => s === 200)) && ok;
  ok = (await check('Origin http://127.0.0.1:4586 (own page)', await req('GET', '/api/status', { headers: { Origin: `http://127.0.0.1:${PORT}` } }), (s) => s === 200)) && ok;
  ok = (await check('POST /api/image with Origin http://evil.com', await req('POST', '/api/image', { headers: { Origin: 'http://evil.com', 'Content-Type': 'application/json' }, body: IMG_BODY }), (s) => s === 403)) && ok;
  ok = (await check('POST /api/image with Host evil.com', await req('POST', '/api/image', { host: 'evil.com', headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': KEY }, body: IMG_BODY }), (s) => s === 403)) && ok;
  // CORS: no permissive header on any answer
  const st = await req('GET', '/api/status', { headers: { Origin: `http://localhost:${PORT}` } });
  const cors = /access-control-allow/i.test(st.head);
  const preflight = await req('OPTIONS', '/api/image', { headers: { Origin: 'http://evil.com', 'Access-Control-Request-Method': 'POST', 'Access-Control-Request-Headers': 'x-openrouter-key' } });
  rows.push('OPTIONS preflight from evil.com -> ' + preflight.status + (/access-control-allow/i.test(preflight.head) ? ' WITH CORS HEADERS' : ''));
  say('   ' + rows.join('; '));
  verdict('S2 Host and Origin guard', ok && !cors && !/access-control-allow/i.test(preflight.head) && upstreamCalls() === before, `${rows.length} requests; every wrong one refused: ${ok}; CORS header present: ${cors}; upstream calls caused: ${upstreamCalls() - before}`);
}
// ============================================================ S3 methods, types, JSON
{
  const rows = [];
  let ok = true;
  const want = async (label, r, f) => { rows.push(`${label} -> ${r.status}`); if (!f(r)) { ok = false; rows.push('  ^ UNEXPECTED'); } };
  const before = upstreamCalls();
  for (const m of ['PUT', 'DELETE', 'PATCH', 'TRACE', 'CONNECT', 'PROPFIND', 'FOO']) await want(m + ' /api/status', await req(m, '/api/status'), (r) => r.status === 405 || r.status === 400 || r.status === 501 || (m === 'CONNECT' && r.status === 0));
  await want('OPTIONS /api/status', await req('OPTIONS', '/api/status'), (r) => r.status === 405);
  await want('HEAD /api/status', await req('HEAD', '/api/status'), (r) => r.status === 200);
  await want('POST /api/status', await req('POST', '/api/status', { headers: { 'Content-Type': 'application/json' }, body: '{}' }), (r) => r.status === 405);
  await want('GET /api/image', await req('GET', '/api/image'), (r) => r.status === 405);
  await want('GET /api/detect', await req('GET', '/api/detect'), (r) => r.status === 405);
  await want('POST /api/key', await req('POST', '/api/key', { headers: { 'Content-Type': 'application/json' }, body: '{}' }), (r) => r.status === 405);
  await want('GET /api/nope', await req('GET', '/api/nope'), (r) => r.status === 404);
  await want('GET /api/', await req('GET', '/api/'), (r) => r.status === 404);
  await want('POST / (static)', await req('POST', '/', { headers: { 'Content-Type': 'application/json' }, body: '{}' }), (r) => r.status === 405);
  await want('POST /api/image no content type', await req('POST', '/api/image', { body: IMG_BODY, headers: { 'X-OpenRouter-Key': KEY } }), (r) => r.status === 415);
  await want('POST /api/image text/plain', await req('POST', '/api/image', { body: IMG_BODY, headers: { 'Content-Type': 'text/plain', 'X-OpenRouter-Key': KEY } }), (r) => r.status === 415);
  await want('POST /api/image form-encoded', await req('POST', '/api/image', { body: 'prompt=x', headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-OpenRouter-Key': KEY } }), (r) => r.status === 415);
  await want('POST /api/video/frame as json', await req('POST', '/api/video/frame', { body: '{}', headers: { 'Content-Type': 'application/json' } }), (r) => r.status === 415);
  for (const [label, body] of [['broken JSON', '{"prompt": "x",'], ['empty body', ''], ['JSON null', 'null'], ['JSON array', '[1,2]'], ['JSON string', '"hello"'], ['number', '42'], ['prompt is an object', '{"prompt":{"a":1}}'], ['prompt is a number', '{"prompt":5}'], ['prompt is blank', '{"prompt":"   "}'], ['size 8K', '{"prompt":"x","size":"8K"}'], ['aspect 7:3', '{"prompt":"x","aspect":"7:3"}'], ['images is a string', '{"prompt":"x","images":"abc"}'], ['images not data URLs', '{"prompt":"x","images":["http://evil.com/a.png"]}'], ['purpose unknown', '{"prompt":"x","purpose":"steal"}'], ['proto pollution', '{"prompt":"x","__proto__":{"admin":true},"constructor":{"prototype":{"x":1}}}'], ['BOM + JSON', '﻿{"prompt":"x"}'], ['deep nesting 5000', '['.repeat(5000) + ']'.repeat(5000)], ['huge number', '{"prompt":"x","size":1e999}']]) {
    const r = await req('POST', '/api/image', { body, headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': KEY } });
    // a proto-pollution body is a VALID request (extra keys ignored): it may reach the fake upstream, nothing else may
    const expectOk = label === 'proto pollution';
    await want('POST /api/image ' + label, r, (x) => (expectOk ? x.status === 200 || x.status === 400 : x.status === 400 || x.status === 422));
  }
  for (const route of ['/api/detect', '/api/svg-layers']) {
    for (const [label, body] of [['broken JSON', '{"x":'], ['empty object', '{}'], ['array', '[]']]) {
      const r = await req('POST', route, { body, headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': KEY } });
      await want(`POST ${route} ${label}`, r, (x) => x.status >= 400 && x.status < 500);
    }
  }
  // none of the refusals may have reached the upstream (except the proto pollution one, which is a valid prompt)
  const reached = upstreamCalls() - before;
  rows.push('upstream calls caused: ' + reached);
  say('   ' + rows.join('; '));
  verdict('S3 methods, content types, broken JSON', ok && reached <= 1, `${rows.length} requests; every one got its refusal: ${ok}; calls that reached the fake upstream: ${reached} (only the prototype-pollution body is a valid prompt); server alive after: ${await alive()}`);
}
// ============================================================ S4 body limit
{
  const t0 = Date.now();
  const before = upstreamCalls();
  const status = await new Promise((resolve) => {
    const rq = http.request({ host: '127.0.0.1', port: PORT, method: 'POST', path: '/api/image', headers: { 'Content-Type': 'application/json', 'Content-Length': 66 * 1048576, 'X-OpenRouter-Key': KEY } }, (rs) => { let b = ''; rs.on('data', (d) => { b += d; }); rs.on('end', () => resolve({ status: rs.statusCode, body: b })); });
    rq.on('error', (e) => resolve({ status: 0, err: e.code }));
    const chunk = Buffer.alloc(1048576, 0x61);
    let sent = 0;
    const pump = () => { while (sent < 66) { sent++; if (!rq.write(chunk)) { rq.once('drain', pump); return; } } rq.end(); };
    rq.write('{"prompt":"');
    pump();
    setTimeout(() => resolve({ status: -1 }), 60000);
  });
  say('   66 MB body: ' + j(status) + ' in ' + (Date.now() - t0) + ' ms');
  const frame = await req('POST', '/api/video/frame', { headers: { 'Content-Type': 'image/png' }, body: 'x'.repeat(1000) });
  verdict('S4 bodies over the limit', (status.status === 413 || status.status === 0) && upstreamCalls() === before && (await alive()), `66 MB JSON body -> ${status.status === 0 ? 'connection closed (' + status.err + ')' : status.status} ${status.body ? status.body.slice(0, 80) : ''}; upstream calls caused ${upstreamCalls() - before}; a 1 KB "png" to /api/video/frame -> ${frame.status} (400-class expected: no video job); server alive after: ${await alive()}`);
}
// ============================================================ S5 the key header
{
  const before = upstreamCalls();
  const rows = [];
  let ok = true;
  const expect400 = async (label, r) => { const bad = r.status !== 400 || /sk-or-/.test(r.body); rows.push(`${label} -> ${r.status}`); if (bad) { ok = false; rows.push('  ^ UNEXPECTED ' + r.body.slice(0, 80)); } };
  const hdr = (v) => ({ 'X-OpenRouter-Key': v });
  await expect400('too short (19 chars)', await req('GET', '/api/key', { headers: hdr('sk-or-v1-123456789') }));
  await expect400('too long (301 chars)', await req('GET', '/api/key', { headers: hdr('k'.repeat(301)) }));
  await expect400('contains a space in the middle', await req('GET', '/api/key', { headers: hdr('sk-or-v1-ABCDEF GHIJKLMNOPQRSTUV') }));
  await expect400('contains a tab in the middle', await req('GET', '/api/key', { headers: hdr('sk-or-v1-ABCDEF\tGHIJKLMNOPQRSTUV') }));
  await expect400('contains a double quote and a semicolon only chars below 0x21', await req('GET', '/api/key', { headers: hdr('sk-or-v1-ABCDEFGHIJ\u0001KLMNOPQRSTUV') }));
  const hi = await raw(Buffer.concat([Buffer.from(`GET /api/key HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nConnection: close\r\nX-OpenRouter-Key: sk-or-v1-ABCDEFGHIJKLMNOP`, 'latin1'), Buffer.from([0xe2, 0x82, 0xac, 0xe2, 0x82, 0xac]), Buffer.from('QRSTUVWX\r\n\r\n', 'latin1')]));
  await expect400('non-ASCII bytes (euro signs) inside the value', hi);
  await expect400('two key headers', await raw(`GET /api/key HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nConnection: close\r\nX-OpenRouter-Key: ${KEY}\r\nX-OpenRouter-Key: ${KEY_B}\r\n\r\n`));
  // a key followed by a comma list (what a proxy would send for two headers)
  await expect400('"key, key" in one header', await req('GET', '/api/key', { headers: hdr(KEY + ', ' + KEY_B) }));
  // newline: a header value cannot carry one. A bare LF or CR in the raw bytes
  for (const [label, sep] of [['bare LF', '\n'], ['CR LF then a second header', '\r\nX-Injected: yes\r\n'], ['bare CR', '\r']]) {
    const r = await raw(`GET /api/key HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nConnection: close\r\nX-OpenRouter-Key: ${KEY.slice(0, 25)}${sep}${KEY.slice(25)}\r\n\r\n`);
    const leaked = r.body.includes(KEY) || r.head.includes(KEY);
    rows.push(`newline (${label}) in the key -> ${r.status || 'closed'}${leaked ? ' LEAK' : ''}`);
    if (leaked || (r.status !== 400 && r.status !== 0 && r.status !== 401 && r.status !== 503)) ok = false;
    // the key's two halves, sent as separate lines, must not have been joined into a call to the upstream
  }
  const huge = await raw(`GET /api/key HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nConnection: close\r\nX-OpenRouter-Key: ${'A'.repeat(200000)}\r\n\r\n`);
  rows.push('200 KB header value -> ' + (huge.status || 'connection closed'));
  if (![0, 400, 431].includes(huge.status)) ok = false;
  const huge2 = await raw(`GET /api/key HTTP/1.1\r\nHost: 127.0.0.1:${PORT}\r\nConnection: close\r\n${Array.from({ length: 400 }, (_, i) => 'X-Pad' + i + ': ' + 'p'.repeat(60)).join('\r\n')}\r\n\r\n`);
  rows.push('400 padding headers (about 28 KB) -> ' + (huge2.status || 'connection closed'));
  if (![0, 400, 431].includes(huge2.status)) ok = false;
  const reached = upstreamCalls() - before;
  rows.push('upstream calls caused by the bad headers: ' + reached);
  if (reached !== 0) ok = false;
  say('   ' + rows.join('; '));
  verdict('S5 key header: malformed, huge, newline, doubled', ok && (await alive()), `${rows.length} cases; all refused before any upstream call: ${ok}; calls that reached the upstream: ${reached}; server alive after: ${await alive()}`);
}
// ============================================================ S6 /api/key
{
  const before = upstreamCalls();
  const rows = [];
  let ok = true;
  const none = await req('GET', '/api/key');
  rows.push('no header, no .env key -> ' + none.status + ' ' + none.body.slice(0, 80));
  if (none.status !== 503) ok = false;
  const good = await req('GET', '/api/key', { headers: { 'X-OpenRouter-Key': KEY } });
  rows.push('good fake key -> ' + good.status + ' ' + good.body.slice(0, 160));
  const up = upstream.slice(before);
  if (good.status !== 200 || up.length !== 1 || up[0].auth !== 'Bearer ' + KEY || up[0].url !== '/key') ok = false;
  rows.push(`the fake upstream got ${up.length} call(s): ${up.map((u) => u.method + ' ' + u.url + ' auth ok ' + (u.auth === 'Bearer ' + KEY)).join(', ')}`);
  const b2 = upstreamCalls();
  const evil = await req('GET', '/api/key', { headers: { 'X-OpenRouter-Key': KEY, Origin: 'http://evil.com' } });
  const evilHost = await req('GET', '/api/key', { host: 'evil.com', headers: { 'X-OpenRouter-Key': KEY } });
  const noOrigin = await req('GET', '/api/key', { headers: { 'X-OpenRouter-Key': KEY } });
  const ownOrigin = await req('GET', '/api/key', { headers: { 'X-OpenRouter-Key': KEY, Origin: `http://localhost:${PORT}` } });
  rows.push(`Origin evil -> ${evil.status}; Host evil -> ${evilHost.status}; no Origin -> ${noOrigin.status}; own Origin -> ${ownOrigin.status}; upstream calls for the two refused: ${upstreamCalls() - b2 - 2}`);
  if (evil.status !== 403 || evilHost.status !== 403 || noOrigin.status !== 200 || ownOrigin.status !== 200 || upstreamCalls() - b2 !== 2) ok = false;
  // the key in the URL or the body must not be used
  const b3 = upstreamCalls();
  const inUrl = await req('GET', `/api/key?key=${KEY}&apiKey=${KEY}`);
  rows.push('key only in the query string -> ' + inUrl.status + ' (503 expected: not a key source)');
  if (inUrl.status !== 503 || upstreamCalls() !== b3) ok = false;
  const hd = await req('HEAD', '/api/key', { headers: { 'X-OpenRouter-Key': KEY } });
  rows.push('HEAD /api/key -> ' + hd.status);
  // a key the upstream refuses
  mode = 'echo401';
  const refused = await req('GET', '/api/key', { headers: { 'X-OpenRouter-Key': KEY } });
  rows.push('upstream says 401 and repeats the key -> ' + refused.status + ' ' + refused.body.slice(0, 80));
  if (refused.status !== 401 || refused.body.includes(KEY)) ok = false;
  mode = 'ok';
  // /api/status
  const st = await req('GET', '/api/status', { headers: { 'X-OpenRouter-Key': KEY } });
  rows.push('/api/status with a key header: ' + st.body.slice(0, 220));
  if (st.body.includes(KEY)) ok = false;
  say('   ' + rows.join('\n   '));
  verdict('S6 /api/key and its Origin/Host guard', ok, 'see the lines above; key route needs the header, refuses wrong Origin and Host before any upstream call, ignores the query string');
}
// ============================================================ S7 no answer, no log line, no stdout holds a key
{
  const before = upstreamCalls();
  const kinds = [];
  for (const key of [KEY, KEY_ODD]) {
    // a good image call (fake answers), the same with an upstream that echoes the key in a 500, an echoing label on /api/key, and a validation failure
    mode = 'ok';
    kinds.push(['image ok', await req('POST', '/api/image', { headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': key }, body: IMG_BODY })]);
    kinds.push(['key ok', await req('GET', '/api/key', { headers: { 'X-OpenRouter-Key': key } })]);
    mode = 'echo';
    kinds.push(['image 500 echoing the key', await req('POST', '/api/image', { headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': key }, body: IMG_BODY })]);
    kinds.push(['key label echoing the key', await req('GET', '/api/key', { headers: { 'X-OpenRouter-Key': key } })]);
    kinds.push(['detect 500 echoing the key', await req('POST', '/api/detect', { headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': key }, body: JSON.stringify({ image: 'data:image/png;base64,QUJD', hint: '' }) })]);
    mode = 'echo401';
    kinds.push(['image 401 echoing the key', await req('POST', '/api/image', { headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': key }, body: IMG_BODY })]);
    mode = 'ok';
    kinds.push(['bad request (no prompt)', await req('POST', '/api/image', { headers: { 'Content-Type': 'application/json', 'X-OpenRouter-Key': key }, body: '{}' })]);
  }
  mode = 'ok';
  await sleep(500);
  const logText = fs.existsSync(LOGFILE) ? fs.readFileSync(LOGFILE, 'utf8') : '';
  const logLines = logText.split('\n').filter(Boolean).length;
  const enc = (k) => [k, JSON.stringify(k).slice(1, -1), encodeURIComponent(k), Buffer.from(k).toString('base64')];
  const leaks = [];
  for (const [kname, k] of [['KEY', KEY], ['KEY_ODD', KEY_ODD]]) {
    for (const form of enc(k)) {
      if (form.length < 16) continue;
      for (const a of allAnswers) { if (a.head.includes(form) || a.body.includes(form)) leaks.push(`${kname} (${form === k ? 'plain' : 'encoded'}) in an answer to "${a.req}": ${a.body.slice(0, 100)}`); }
      if (logText.includes(form)) leaks.push(`${kname} (${form === k ? 'plain' : 'encoded'}) in the call log`);
      if (out.includes(form)) leaks.push(`${kname} (${form === k ? 'plain' : 'encoded'}) in the server's stdout/stderr`);
    }
  }
  // the key's tail alone (a partial leak)
  for (const a of allAnswers) if (/QAFAKEKEY0123/.test(a.body + a.head)) leaks.push('part of KEY in an answer to "' + a.req + '": ' + a.body.slice(0, 100));
  if (/QAFAKEKEY0123|QA"FAKE|QA\\\\FAKE/.test(logText)) leaks.push('part of a key in the call log');
  say('   statuses: ' + kinds.map(([n, r]) => n + '=' + r.status).join('; '));
  say('   call log: ' + logLines + ' lines; answers scanned: ' + allAnswers.length + '; server output bytes: ' + out.length);
  const dedup = [...new Set(leaks)];
  verdict('S7 no answer, no log line and no output line holds a key', dedup.length === 0, `${allAnswers.length} answers, ${logLines} log lines and ${out.length} bytes of server output scanned for two fake keys (plain, JSON-escaped, URL-encoded, base64); ${dedup.length} leaks${dedup.length ? ': ' + dedup.slice(0, 6).join(' || ') : ''}`);
  say('   log sample (first line, request/response only): ' + (logText.split('\n')[0] || '').slice(0, 300));
}
// ---- end
const alive2 = await alive();
try { child.kill(); } catch { /* gone */ }
try { fs.rmSync(path.join(ASSETS, 'server.pid'), { force: true }); } catch { /* ok */ }
fake.close();
const linesAfter = fs.readFileSync(CALL_LOG, 'utf8').split('\n').filter(Boolean).length;
verdict('S8 the repository call log is untouched', linesBefore === linesAfter && linesAfter === 14, `logs/calls.jsonl ${linesBefore} -> ${linesAfter} lines; server alive at the end: ${alive2}`);
say('\nRESULT: ' + results.filter((r) => r.ok).length + ' passed, ' + results.filter((r) => !r.ok).length + ' failed');
void serverPid;
process.exit(0);

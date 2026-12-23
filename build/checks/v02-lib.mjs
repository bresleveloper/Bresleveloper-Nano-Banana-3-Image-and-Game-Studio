// v02-lib.mjs: the shared helpers of the v0.2 checks (docs/v0.2/PLAN.md, section 3.10).
//
//   import { ROOT, suite, serveSite, openPage, tap, stageSite } from './v02-lib.mjs';
//
// Everything of the repository is loaded through ROOT (NB3_ROOT, else two folders up from this file), so that a check
// also runs from a folder outside the repository. A browser check starts its own headless Chrome through
// build/tools/cdp.mjs; whoever runs it takes the team's browser lock first. Nothing reaches openrouter.ai: every call
// to it is caught in the browser and answered by b.router(fn), or refused.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = path.resolve(process.env.NB3_ROOT || path.join(HERE, '..', '..'));
export const PREFIX = '/repo/';
export const PUBLISHED = ['index.html', 'app', 'nano-banana-studio'];

if (!fs.existsSync(path.join(ROOT, 'build', 'tools', 'cdp.mjs'))) {
  console.log(`NOT RUN: no checkout of the repository at ${ROOT} (set NB3_ROOT)`);
  process.exit(2);
}
// Chrome asks the session bus for a scope of its own and would leave a CPU cap; this keeps it where it started.
if (process.platform === 'linux') process.env.DBUS_SESSION_BUS_ADDRESS = 'disabled:';

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const fromRoot = (...rel) => path.join(ROOT, ...rel);
export const has = (rel) => fs.existsSync(fromRoot(rel));
export const read = (rel) => fs.readFileSync(fromRoot(rel), 'utf8');
/** Imports a module of the repository, e.g. load('nano-banana-studio/game-studio/samples/sample-01/js/rules.js'). */
export const load = (rel) => import(pathToFileURL(fromRoot(rel)).href);
/** A read-only git command in ROOT, answered as text. opts.input goes to its stdin. */
export const git = (args, opts = {}) => execFileSync('git', ['-C', ROOT, ...args], {
  encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: [opts.input === undefined ? 'ignore' : 'pipe', 'pipe', 'pipe'], ...opts,
});

/** Every file under dir, as sorted relative paths with forward slashes. */
export function walk(dir, base = dir, out = []) {
  let list = [];
  try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch { return out; }
  for (const e of list) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) walk(full, base, out);
    else out.push(path.relative(base, full).split(path.sep).join('/'));
  }
  return out.sort();
}

// the same rule as build/tools/publish-ghpages.sh: no .env file and no *.env folder is ever published
const envish = (rel) => { const s = `/${rel.toLowerCase()}/`; return s.includes('/.env') || s.includes('.env/'); };

/** The files of the three published paths, as the publish script takes them from a working tree. */
export function publishedFiles() {
  let list;
  try {
    list = git(['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--deduplicate', '--', ...PUBLISHED])
      .split('\0').filter(Boolean);
  } catch {
    list = PUBLISHED.flatMap((p) => {
      if (!has(p)) return [];
      return fs.statSync(fromRoot(p)).isDirectory() ? walk(fromRoot(p), ROOT) : [p];
    });
  }
  return [...new Set(list)].filter((f) => !envish(f) && fs.existsSync(fromRoot(f))).sort();
}

/** Copies the three published paths into a new (or empty) folder and returns it. */
export function stageSite(dir) {
  const out = dir ? path.resolve(dir) : fs.mkdtempSync(path.join(os.tmpdir(), 'nb3-stage-'));
  fs.mkdirSync(out, { recursive: true });
  if (fs.readdirSync(out).length) throw new Error(`stageSite: ${out} is not empty`);
  for (const rel of publishedFiles()) {
    const to = path.join(out, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(fromRoot(rel), to);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------------- results

const clip = (v, n = 700) => {
  let s;
  try { s = typeof v === 'string' ? v : JSON.stringify(v); } catch { s = String(v); }
  if (s === undefined) s = 'undefined';
  return s.length > n ? s.slice(0, n) + '...' : s;
};

/**
 * One result line per point id. ok() may be called many times for one id: any false one makes the point FAIL; else any
 * notRun() makes it NOT RUN; else ok. A declared id that nothing touched is NOT RUN.
 * @param {string} name the check's name.
 * @param {{ids?: Object<string,string>|string[]}} [opts] the ids in printing order, with their descriptions.
 * finish() prints, sets the exit code (FAIL 1, NOT RUN 2, else 0) and returns the counts.
 */
export function suite(name, { ids = {} } = {}) {
  const points = new Map();
  const notes = [];
  let crashed = null;
  let done = null;
  const point = (id, text) => {
    let p = points.get(id);
    if (!p) { p = { title: '', fails: [], skips: [], passes: 0 }; points.set(id, p); }
    if (!p.title && text) p.title = text;
    return p;
  };
  for (const [id, title] of Array.isArray(ids) ? ids.map((i) => [i, '']) : Object.entries(ids)) point(id, title);
  const api = {
    ok(id, text, pass, got) {
      const p = point(id, text);
      if (pass) p.passes++;
      else p.fails.push({ text, got });
      return Boolean(pass);
    },
    notRun(id, text, why) { point(id, text).skips.push({ text, why }); },
    /** An information line, printed at the end, not counted. */
    note(text) { notes.push(text); },
    /** fn answers true/false or [pass, got]; a throw is a FAIL with its message. */
    async step(id, text, fn) {
      try {
        const v = await fn();
        const [pass, got] = Array.isArray(v) ? v : [v, v];
        return api.ok(id, text, pass, got);
      } catch (e) {
        return api.ok(id, text, false, String((e && e.message) || e));
      }
    },
    /** The check itself broke: printed, exit code 1, and the untouched points stay NOT RUN. */
    crash(e) { crashed = e; },
    finish() {
      if (done) return done;
      let ok = 0;
      let fail = 0;
      let skip = 0;
      const pad = (id) => id.padEnd(9);
      console.log('');
      for (const [id, p] of points) {
        if (p.fails.length) {
          fail++;
          console.log(`FAIL    ${pad(id)}${p.title}`);
          for (const f of p.fails) console.log(`          x ${f.text && f.text !== p.title ? f.text + ' ' : ''}:: got ${clip(f.got)}`);
          for (const s of p.skips) console.log(`          - not run: ${s.text}: ${s.why}`);
        } else if (p.skips.length || !p.passes) {
          skip++;
          const why = p.skips.length ? [...new Set(p.skips.map((s) => s.why))].join('; ')
            : crashed ? 'the check crashed before this point' : 'the check did not reach this point';
          console.log(`NOT RUN ${pad(id)}${p.title} :: ${why}`);
        } else {
          ok++;
          console.log(`ok      ${pad(id)}${p.title}`);
        }
      }
      for (const n of notes) console.log(`note    ${n}`);
      if (crashed) console.log(`CRASH   ${(crashed && crashed.stack) || crashed}`);
      console.log(`RESULT ${name}: ${ok} ok, ${fail} FAIL, ${skip} NOT RUN (${points.size} points)`);
      const code = fail || crashed ? 1 : skip ? 2 : 0;
      process.exitCode = code;
      setTimeout(() => process.exit(code), 5000).unref(); // a socket or a child left open must not hang the run
      done = { ok, fail, notRun: skip, code };
      return done;
    },
  };
  for (const signal of ['SIGTERM', 'SIGINT']) {
    process.once(signal, () => {
      for (const p of points.values()) if (!p.fails.length) p.skips.push({ text: p.title, why: 'the run was stopped before its end' });
      api.finish();
      process.stdout.write('', () => process.exit(1));
    });
  }
  return api;
}

// ---------------------------------------------------------------------------------------------------- the site

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.wasm': 'application/wasm',
};
const SITE_URLS = new Set();

/**
 * Serves the published paths of ROOT, and nothing else, under /repo/ on a free port of 127.0.0.1, as GitHub Pages
 * would: a folder address without its slash answers 301. serveSite({ root }) serves another folder laid out the same way.
 * @returns {Promise<{url: string, origin: string, prefix: string, port: number, at: (rel?: string) => string,
 *   hits: {method: string, url: string, path: string, status: number}[], override: Function, close: Function}>}
 *   url ends in '/repo/'. override(rel, fn) answers one path by hand: fn({url, search}) gives {status?, type?, body}
 *   or null to serve the file; it returns a function that takes the override away.
 */
export async function serveSite({ root = ROOT } = {}) {
  const hits = [];
  const overrides = new Map();
  const server = http.createServer((req, res) => {
    const hit = { method: req.method, url: req.url, path: '', status: 0 };
    hits.push(hit);
    const answer = (status, type, body, headers = {}) => {
      hit.status = status;
      // no-cache, not no-store: no-store would keep pages out of the back/forward cache, unlike a static host
      res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-cache', ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const no = (status = 404) => answer(status, 'text/plain; charset=utf-8', 'not found');
    try {
      const u = new URL(req.url, 'http://site');
      let p;
      try { p = decodeURIComponent(u.pathname); } catch { return no(); }
      hit.path = p;
      if (req.method !== 'GET' && req.method !== 'HEAD') return no(405);
      if (p === PREFIX.slice(0, -1)) return answer(301, 'text/plain', '', { Location: PREFIX + u.search });
      if (!p.startsWith(PREFIX) || p.includes('\\') || p.includes('\0')) return no();
      let rel = p.slice(PREFIX.length);
      if (rel.split('/').some((s) => s === '..' || s === '.')) return no();
      if (rel === '' || rel.endsWith('/')) rel += 'index.html';
      const over = overrides.get(rel);
      if (over) {
        const o = over({ url: req.url, search: u.search });
        if (o) return answer(o.status || 200, o.type || TYPES[path.extname(rel)] || 'text/html; charset=utf-8', o.body || '');
      }
      if (!PUBLISHED.some((x) => rel === x || rel.startsWith(x + '/')) || envish(rel)) return no();
      const file = path.join(root, rel);
      let st;
      try { st = fs.statSync(file); } catch { return no(); }
      if (st.isDirectory()) return answer(301, 'text/plain', '', { Location: u.pathname + '/' + u.search });
      return answer(200, TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', fs.readFileSync(file));
    } catch {
      return no(500);
    }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  const port = server.address().port;
  const origin = `http://127.0.0.1:${port}`;
  SITE_URLS.add(origin + PREFIX);
  return {
    port,
    origin,
    prefix: PREFIX,
    url: origin + PREFIX,
    at: (rel = '') => origin + PREFIX + rel,
    hits,
    override(rel, fn) {
      const before = overrides.get(rel);
      overrides.set(rel, fn);
      return () => { if (before) overrides.set(rel, before); else overrides.delete(rel); };
    },
    close: () => new Promise((resolve) => { server.closeAllConnections?.(); server.close(() => resolve()); }),
  };
}

// ---------------------------------------------------------------------------------------------------- the browser

const NO_WEBGL = `(() => {
  for (const proto of [window.HTMLCanvasElement && HTMLCanvasElement.prototype, window.OffscreenCanvas && OffscreenCanvas.prototype]) {
    if (!proto) continue;
    const get = proto.getContext;
    proto.getContext = function (type, ...rest) { return /webgl/i.test(String(type)) ? null : get.call(this, type, ...rest); };
  }
})();`;

const CORS = [
  { name: 'Access-Control-Allow-Origin', value: '*' }, { name: 'Access-Control-Allow-Headers', value: '*' },
  { name: 'Access-Control-Allow-Methods', value: '*' }, { name: 'Content-Type', value: 'application/json' },
];

// Headless Chrome on a server says it has no mouse, so (hover: hover) and (pointer: fine) are false, as on no real
// desktop. A wrapper gives it one before cdp.mjs reads NB3_BROWSER; a touch page's emulation still takes it away.
let mouseGiven = false;
function giveMouse() {
  if (mouseGiven || process.platform !== 'linux') return;
  mouseGiven = true;
  const exe = [process.env.NB3_BROWSER, '/opt/pw-browsers/chromium', '/usr/bin/chromium', '/usr/bin/google-chrome'].find((x) => x && fs.existsSync(x));
  if (!exe) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nb3-mouse-'));
  const wrapper = path.join(dir, 'chrome');
  fs.writeFileSync(wrapper, `#!/bin/sh\nexec '${exe}' --blink-settings=primaryHoverType=2,availableHoverTypes=2,primaryPointerType=4,availablePointerTypes=4 "$@"\n`, { mode: 0o755 });
  process.env.NB3_BROWSER = wrapper;
  process.on('exit', () => fs.rmSync(dir, { recursive: true, force: true }));
}

/**
 * One headless Chrome with one page: build/tools/cdp.mjs's driver, plus
 *   b.requests            every request the page and its frames make ({url, method, type, from: its document})
 *   b.outside()           the URLs among them that are outside the served site
 *   b.openrouter          every openrouter.ai call caught ({method, url, path, headers, body}); preflights not listed
 *   b.router(fn)          answers them: fn(call) gives {status?, body} (body: object or string) or null to refuse
 *   b.siteErrors()        console errors and uncaught exceptions, without the ones the refusals above cause
 *   b.visit(url, opts)    a full load from a blank page, then waits for opts.waitFor (an expression)
 *   b.reload(opts)        a real reload, then waits for opts.waitFor
 *   b.resize(w, h)
 * Do not call Fetch.enable on this page: it would drop the openrouter.ai catch.
 * @param {object} [o] width, height; touch: a phone (mobile viewport, touch, no hover); reduced: prefers-reduced-motion;
 *   noWebgl: getContext('webgl*') answers null before any page code, frames too; before: script text (or a function, or
 *   an array) to run before every page's code.
 */
export async function openPage({ width = 1440, height = 900, touch = false, reduced = false, noWebgl = false, before } = {}) {
  giveMouse();
  const { launch } = await load('build/tools/cdp.mjs');
  const b = await launch({ width, height, timeout: 60000 });
  try {
    const metrics = (w, h) => b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: touch });
    if (touch) {
      await metrics(width, height);
      await b.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
    }
    if (reduced) await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const scripts = [noWebgl ? NO_WEBGL : '', ...[].concat(before || []).map((s) => (typeof s === 'function' ? `(${s})();` : s))];
    for (const source of scripts.filter(Boolean)) await b.send('Page.addScriptToEvaluateOnNewDocument', { source });

    b.touch = touch;
    b.requests = [];
    await b.send('Network.enable');
    b.on('Network.requestWillBeSent', (p) => b.requests.push({ url: p.request.url, method: p.request.method, type: p.type, from: p.documentURL }));
    b.outside = () => b.requests.map((r) => r.url)
      .filter((u) => !/^(data|blob|about|chrome|devtools):/.test(u) && ![...SITE_URLS].some((s) => u.startsWith(s)));

    b.openrouter = [];
    let router = null;
    b.router = (fn) => { router = fn; };
    b.on('Fetch.requestPaused', async (p) => {
      const { requestId, request } = p;
      let url;
      try { url = new URL(request.url); } catch { return; }
      if (!/(^|\.)openrouter\.ai$/i.test(url.hostname)) return;
      const send = (method, params) => b.send(method, params).catch(() => {});
      if (request.method === 'OPTIONS') { send('Fetch.fulfillRequest', { requestId, responseCode: 204, responseHeaders: CORS, body: '' }); return; }
      const call = { method: request.method, url: request.url, path: url.pathname, headers: request.headers, body: request.postData || '' };
      b.openrouter.push(call);
      let a = null;
      try { a = router ? await router(call) : null; } catch { a = null; }
      if (!a) { send('Fetch.failRequest', { requestId, errorReason: 'ConnectionRefused' }); return; }
      const body = typeof a.body === 'string' ? a.body : JSON.stringify(a.body ?? {});
      send('Fetch.fulfillRequest', { requestId, responseCode: a.status || 200, responseHeaders: CORS, body: Buffer.from(body).toString('base64') });
    });
    await b.send('Fetch.enable', { patterns: [{ urlPattern: '*://openrouter.ai/*' }, { urlPattern: '*://*.openrouter.ai/*' }] });
    b.siteErrors = () => b.errors.filter((e) => !/openrouter\.ai/i.test(e));

    b.visit = async (url, { waitFor = null, timeout = 20000 } = {}) => {
      await b.send('Page.navigate', { url: 'about:blank' });
      await b.waitFor('location.href === "about:blank"', 10000);
      await b.send('Page.navigate', { url });
      await b.waitFor('location.href !== "about:blank" && document.readyState === "complete"', timeout);
      if (waitFor) await b.waitFor(waitFor, timeout);
    };
    b.reload = async ({ waitFor = null, timeout = 20000 } = {}) => {
      await b.eval('window.__v02old = 1');
      await b.send('Page.reload');
      await b.waitFor('!window.__v02old && document.readyState === "complete"', timeout);
      if (waitFor) await b.waitFor(waitFor, timeout);
    };
    b.resize = (w, h) => metrics(w, h);
    return b;
  } catch (e) {
    await b.close();
    throw e;
  }
}

/** The box of the first match in page pixels, scrolled into view first when its centre is outside; null when none. */
export async function rectOf(b, selector, { scroll = true } = {}) {
  return b.eval(`(() => {
    const e = document.querySelector(${JSON.stringify(selector)});
    if (!e) return null;
    let r = e.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (${scroll} && (x < 0 || y < 0 || x > innerWidth || y > innerHeight)) { e.scrollIntoView({ block: 'center', inline: 'center' }); r = e.getBoundingClientRect(); }
    return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  })()`);
}

/** The box, in page pixels, of an element inside a same-origin frame; null when the frame or the element is missing. */
export async function rectInFrame(b, frameSelector, selector) {
  return b.eval(`(() => {
    const f = document.querySelector(${JSON.stringify(frameSelector)});
    const e = f && f.contentDocument && f.contentDocument.querySelector(${JSON.stringify(selector)});
    if (!e) return null;
    const o = f.getBoundingClientRect(), r = e.getBoundingClientRect();
    const x = o.x + f.clientLeft + r.x, y = o.y + f.clientTop + r.y;
    return { x, y, w: r.width, h: r.height, cx: x + r.width / 2, cy: y + r.height / 2 };
  })()`);
}

/** A finger tap on a phone page (touch events), a mouse click elsewhere. */
export async function tapAt(b, x, y) {
  if (!b.touch) return b.click(x, y);
  await b.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  await b.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

export async function tap(b, selector) {
  const r = await rectOf(b, selector);
  if (!r || !r.w || !r.h) throw new Error('tap: nothing to tap at ' + selector);
  await tapAt(b, r.cx, r.cy);
  return r;
}

/** A real mouse click on the first match (scrolled into view). */
export async function press(b, selector, opts) {
  const r = await rectOf(b, selector);
  if (!r || !r.w || !r.h) throw new Error('press: nothing to click at ' + selector);
  await b.click(r.cx, r.cy, opts);
  return r;
}

// ---------------------------------------------------------------------------------------------------- pictures

let shots = null;
/** NB3_SHOTS or a new folder under the system's temporary folder; never inside the repository. */
export function shotsDir() {
  if (shots) return shots;
  const dir = process.env.NB3_SHOTS ? path.resolve(process.env.NB3_SHOTS) : fs.mkdtempSync(path.join(os.tmpdir(), 'nb3-v02-shots-'));
  if ((dir + path.sep).startsWith(ROOT + path.sep)) throw new Error('NB3_SHOTS must not be inside the repository');
  fs.mkdirSync(dir, { recursive: true });
  shots = dir;
  return shots;
}
export const shot = (b, name) => b.screenshot(path.join(shotsDir(), name));

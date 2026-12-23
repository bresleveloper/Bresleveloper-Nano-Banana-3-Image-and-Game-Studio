// V01-samples.mjs — N6 (V0.1, decision 6): the six samples: each opens with its own layers and its name in the list, the first
// visit opens the first of them, the Paper theatre, and the five earlier ones are the files they were
// ("Lighthouse bay, one picture" left in V0.2, and its two files with it).
//   node build/checks/V01-samples.mjs
// Starts, hidden, build/tools/static.mjs (port 4578) and one Chrome (build/tools/cdp.mjs); both are stopped at the end.
// Nothing leaves this computer: CDP Fetch fails any request outside the page's origin, and it counts against point 11.
// The points are numbered as in the plan; points 3 and 4 give one line for each sample.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const APP = path.join(ROOT, 'nano-banana-studio', 'image-studio');
const PORT = 4578;
const ORIGIN = `http://127.0.0.1:${PORT}`;
const KEY = 'sk-or-v1-V01FAKEKEY0123456789abcdef0123';
const BEFORE = '9400483'; // the commit before V0.1's code; the five earlier samples are its files
const FIELDS = ['file', 'id', 'name', 'note', 'thumb'];
const EXPECT = {
  'paper-theatre': { layers: 13, w: 1600, h: 1000 },
  'lighthouse-layers': { layers: 4, w: 1152, h: 864 },
  'night-city': { layers: 11, w: 1600, h: 1000 },
  'under-the-sea': { layers: 11, w: 1600, h: 1000 },
  'desert-caravan': { layers: 11, w: 1600, h: 1000 },
  'example-2': { layers: 1, w: 864, h: 1152 },
};
const appPath = (address) => path.join(APP, address.replace(/^\.\//, ''));
/** What a file is, by its content: 'jpg', 'webp', 'svg', 'json' (a saved project) or null. */
function kindOf(bytes) {
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return 'jpg';
  if (bytes.toString('latin1', 0, 4) === 'RIFF' && bytes.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  const text = bytes.toString('utf8');
  if (/<svg[\s>]/.test(text)) return 'svg';
  try { return JSON.parse(text).app === 'nb3-studio' ? 'json' : null; } catch { return null; }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const j = (v) => JSON.stringify(v);
const message = (e) => String((e && e.message) || e).slice(0, 200);

let passed = 0;
let failed = 0;
let notRun = 0;
/** One line per point; `state` is true, false or 'NOT RUN' (which never counts as passed). */
function point(n, name, state, got) {
  if (state === 'NOT RUN') { notRun++; console.log(`NOT RUN ${n}. ${name} :: ${j(got)}`); return; }
  if (state) passed++; else failed++;
  console.log(`${state ? 'ok  ' : 'FAIL'} ${n}. ${name}${state ? '' : ' :: got ' + j(got)}`);
}
/** A point that reads only files: a thrown error is a FAIL. */
function filePoint(n, name, fn) {
  try {
    const [state, got] = fn();
    point(n, name, state, got);
  } catch (e) {
    point(n, name, false, message(e));
  }
}

// `var samples` of kavana/src/studio-sample.kav, with nano-banana-studio/image-studio/ read as ./
function kavanaSamples() {
  const text = fs.readFileSync(path.join(ROOT, 'kavana', 'src', 'studio-sample.kav'), 'utf8');
  const block = /^var samples\b[^=]*=\s*\[([\s\S]*?)^\]/m.exec(text);
  if (!block) throw new Error('no var samples in studio-sample.kav');
  return [...block[1].matchAll(/\{([^}]*)\}/g)].map(([, body]) => {
    const entry = Object.fromEntries([...body.matchAll(/(\w+):\s*"((?:[^"\\]|\\.)*)"/g)].map(([, k, v]) => [k, JSON.parse(`"${v}"`)]));
    for (const k of ['file', 'thumb']) if (entry[k]) entry[k] = entry[k].replace(/^nano-banana-studio\/image-studio\//, './');
    return entry;
  });
}
const plain = (entry) => j(Object.keys(entry).sort().map((k) => [k, entry[k]]));

// the list that names the points: the product's own, read by Node (the page reads it again for point 1)
let list = [];
try {
  list = (await import(pathToFileURL(path.join(APP, 'js', 'io', 'samples.js')).href)).SAMPLES;
} catch {
  try { list = kavanaSamples(); } catch { list = []; }
}

// ---------------------------------------------------------------- the browser: gather the facts

const facts = { opened: {} };
const problems = [];
const outside = []; // requests that left the page's origin
let server = null;
let b = null;
const step = async (what, fn) => {
  try { await fn(); } catch (e) { problems.push(what + ': ' + message(e)); }
};

const portBusy = (port) => new Promise((res) => {
  const s = net.createConnection({ host: '127.0.0.1', port });
  s.once('connect', () => { s.destroy(); res(true); });
  s.once('error', () => res(false));
});
process.once('exit', () => { try { if (server) server.kill(); } catch { /* gone */ } });

try {
  if (await portBusy(PORT)) throw new Error(`port ${PORT} is already taken`);
  await new Promise((resolve, reject) => {
    server = spawn(process.execPath, ['build/tools/static.mjs', String(PORT)], { cwd: ROOT, windowsHide: true });
    let out = '';
    const timer = setTimeout(() => reject(new Error('no start line: ' + out.slice(-200))), 20000);
    const read = (d) => { out += d; if (out.includes('static on')) { clearTimeout(timer); resolve(); } };
    server.stdout.on('data', read);
    server.stderr.on('data', read);
    server.on('exit', (code) => { clearTimeout(timer); reject(new Error('the static server exited ' + code + ': ' + out.slice(-200))); });
  });

  b = await launch({ width: 1440, height: 900 });
  const external = (href) => /^(https?|wss?):/i.test(href) && new URL(href).origin !== ORIGIN;
  await b.send('Network.enable');
  b.on('Network.requestWillBeSent', (p) => { if (external(p.request.url)) outside.push(p.request.url); });
  b.on('Fetch.requestPaused', (p) => {
    if (external(p.request.url)) b.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
    else b.send('Fetch.continueRequest', { requestId: p.requestId }).catch(() => {});
  });
  await b.send('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
  const E = (code) => b.eval(code);
  const ready = 'window.__nb3 && document.body.dataset.ready === "1"';

  // 9: the first load, once its open-up is over
  await step('first load', async () => {
    await b.goto(ORIGIN + '/?fresh=1', { waitFor: ready, timeout: 30000 });
    await b.waitFor('!window.__nb3.stage.rig.busy && !window.__nb3.stage._tween', 60000);
    facts.first = await E('(() => { const { store, stage } = window.__nb3; const d = store.state.doc; return { layers: d.layers.length, name: d.name, source: d.meta.source, stretch: store.state.view.stretch, rot: stage.debugState().rot }; })()');
  });

  // 10: the primary button with a key and without
  await step('the key', async () => {
    await E(`window.__nb3.actions.openSample('example-2')`);
    const kinds =() => E(`(() => { const primary = (act) => document.querySelector('#topbar [data-act="' + act + '"]').classList.contains('btn--primary'); return { split: primary('split'), key: primary('key') }; })()`);
    await E(`window.__nb3.actions.saveKey(${j(KEY)})`);
    const saved = await kinds();
    await E('window.__nb3.actions.forgetKey()');
    facts.primary = { saved, forgotten: await kinds() };
  });

  // 1: the list as the page holds it
  await step('the list', async () => {
    facts.list = await E(`(async () => (await import(new URL('js/io/samples.js', document.baseURI).href)).SAMPLES)()`);
  });

  // 4: each sample opens as a new project
  for (const s of list) {
    await step('open ' + s.id, async () => {
      facts.opened[s.id] = await E(`(async () => {
        const { store, actions } = window.__nb3;
        const before = store.state.doc;
        await actions.openSample(${j(s.id)});
        const doc = store.state.doc;
        return { fresh: doc !== before, layers: doc.layers.length, frame: { w: doc.frame.w, h: doc.frame.h },
          name: doc.name, layer: doc.layers[0] && doc.layers[0].name };
      })()`);
    });
  }

  // 5: the dialog
  await step('the dialog', async () => {
    await E('window.__nb3.actions.showSamples()');
    await b.waitFor('document.querySelector(".modal .samples__card")', 5000);
    await b.waitFor('[...document.querySelectorAll(".modal img.samples__thumb")].every((i) => i.complete && i.naturalWidth > 0)', 5000).catch(() => {});
    facts.cards = await E(`[...document.querySelectorAll('.modal .samples__card')].map((c) => {
      const img = c.querySelector('img.samples__thumb');
      return { id: c.dataset.sample, x: Math.round(c.getBoundingClientRect().x), fit: img && getComputedStyle(img).objectFit, src: img && img.getAttribute('src'), shown: Boolean(img) && img.complete && img.naturalWidth > 0,
        name: (c.querySelector('.samples__name') || {}).textContent, note: (c.querySelector('.samples__note') || {}).textContent };
    })`);
  });
  await sleep(300);
  facts.errors = b.errors.filter((e) => !/favicon/i.test(e));
} catch (e) {
  problems.push(message(e));
} finally {
  if (b) await b.close().catch(() => {});
  if (server) { server.removeAllListeners('exit'); server.kill(); }
}

// ---------------------------------------------------------------- the points

const why = problems.join(' | ') || 'not reached';

{
  const name = 'SAMPLES, read in the page, is `var samples` of studio-sample.kav, field for field, and no entry has another field';
  if (!facts.list) point(1, name, 'NOT RUN', why);
  else {
    filePoint(1, name, () => {
      const kav = kavanaSamples();
      const same = kav.length === facts.list.length && kav.length > 0
        && facts.list.every((s, i) => plain(s) === plain(kav[i]) && j(Object.keys(s).sort()) === j(FIELDS));
      return [same, { page: facts.list, kavana: kav }];
    });
  }
}

const entries = facts.list || list;
if (!entries.length) point(2, 'the list is the six samples in order, the Paper theatre first', 'NOT RUN', why);
else {
  point(2, 'the list is the six samples in order, the Paper theatre first',
    j(entries.map((s) => s.id)) === j(Object.keys(EXPECT)), entries.map((s) => s.id));
}

for (const s of list) {
  filePoint(3, `${s.id}: its file and its thumbnail are there, each of the kind its name says`, () => {
    const kind = (address) => kindOf(fs.readFileSync(appPath(address)));
    const says = (address) => address.split('.').pop();
    return [kind(s.file) === says(s.file) && kind(s.thumb) === says(s.thumb), { file: [s.file, kind(s.file)], thumb: [s.thumb, kind(s.thumb)] }];
  });
}

for (const s of list) {
  const e = EXPECT[s.id] || {};
  const name = `${s.id}: opens as a new project with ${e.layers} layer(s) at ${e.w}x${e.h}, named "${s.name}"`;
  const o = facts.opened[s.id];
  if (!o) point(4, name, 'NOT RUN', why);
  else point(4, name, o.fresh && o.layers === e.layers && o.frame.w === e.w && o.frame.h === e.h && o.name === s.name && (e.layers > 1 || o.layer === s.name), o);
}

{
  const name = 'the Samples dialog shows one card for each sample, in order, each with its thumbnail, name and note';
  if (!facts.cards) point(5, name, 'NOT RUN', why);
  else {
    const right = facts.cards.length === entries.length && facts.cards.every((c, i) => c.id === entries[i].id
      && c.src === entries[i].thumb && c.shown && c.name === entries[i].name && c.note === entries[i].note);
    point(5, name, right, facts.cards);
  }
}

filePoint(6, 'the paper theatre has one copy, nano-banana-studio/image-studio/demo/paper-theatre.svg', () => {
  const copy = fs.existsSync(path.join(APP, 'demo', 'paper-theatre.svg'));
  const fixtureCopy = fs.existsSync(path.join(ROOT, 'build', 'checks', 'fixtures', 'paper-theatre.svg'));
  return [copy && !fixtureCopy, { copy, fixtureCopy }];
});

filePoint(7, 'the files of nano-banana-studio/image-studio/samples/ together are under 4 MB', () => {
  const size = (dir) => fs.readdirSync(dir, { withFileTypes: true })
    .reduce((n, e) => n + (e.isDirectory() ? size(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size), 0);
  const total = size(path.join(APP, 'samples'));
  return [total < 4 * 1024 * 1024, total];
});

filePoint(8, `the files of the five earlier samples are the ones of ${BEFORE} (sha256), and the two of the removed one are gone`, () => {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, windowsHide: true, maxBuffer: 64 * 1024 * 1024 });
  const files = git('ls-tree', '-r', '--name-only', BEFORE, 'app/demo', 'app/samples').toString().split('\n').filter(Boolean);
  // a text file may have CRLF line ends in a Windows checkout
  const sha = (f, bytes) => createHash('sha256').update(/\.(svg|json)$/.test(f) ? bytes.toString('utf8').replace(/\r\n/g, '\n') : bytes).digest('hex');
  const now = (f) => path.join(APP, f.slice('app/'.length)); // app/ then is the image studio's folder now
  const removed = ['app/samples/lighthouse-flat.jpg', 'app/samples/thumbs/lighthouse-flat.webp'];
  const kept = files.filter((f) => !removed.includes(f));
  const wrong = kept.filter((f) => !fs.existsSync(now(f)) || sha(f, fs.readFileSync(now(f))) !== sha(f, git('show', `${BEFORE}:${f}`)));
  const left = removed.filter((f) => fs.existsSync(now(f)));
  return [files.length === 12 && kept.length === 10 && wrong.length === 0 && left.length === 0, { files: files.length, kept: kept.length, wrong, left }];
});

{
  const name = 'the first load is the Paper theatre, 13 layers, opened up by itself to three-quarter';
  const f = facts.first;
  if (!f) point(9, name, 'NOT RUN', why);
  else {
    point(9, name, f.layers === 13 && f.name === 'Paper theatre' && f.source === 'demo' && Math.abs(f.stretch - 0.27016) < 0.002
      && Math.abs(f.rot.x + 14) < 0.05 && Math.abs(f.rot.y + 38) < 0.05 && Math.abs(f.rot.z) < 0.05, f);
  }
}

{
  const name = 'on a one-layer picture, with a key saved, Split is the primary button and Key is not; with the key forgotten, Key is';
  const p = facts.primary;
  if (!p) point(10, name, 'NOT RUN', why);
  else point(10, name, p.saved.split && !p.saved.key && p.forgotten.key, p);
}

{
  const name = 'no request left the origin while the first load ran, the samples opened and their dialog showed';
  const ran = Boolean(facts.first && facts.cards && list.length && list.every((s) => facts.opened[s.id]));
  point(11, name, outside.length ? false : ran ? true : 'NOT RUN', outside.length ? outside.slice(0, 8) : why);
}

{
  const name = 'no console error, the favicon aside';
  if (!facts.errors) point(12, name, 'NOT RUN', why);
  else point(12, name, facts.errors.length === 0, facts.errors.slice(0, 3));
}

{
  const name = 'at 1440 px the cards stand in three columns';
  if (!facts.cards) point(13, name, 'NOT RUN', why);
  else point(13, name, new Set(facts.cards.map((c) => c.x)).size === 3, facts.cards.map((c) => c.x));
}

{
  const name = 'every thumbnail fills its frame, and the upright Jazz poster is shown whole';
  if (!facts.cards) point(14, name, 'NOT RUN', why);
  else point(14, name, facts.cards.length === entries.length && facts.cards.every((c) => c.fit === (c.id === 'example-2' ? 'contain' : 'cover')),
    facts.cards.map((c) => [c.id, c.fit]));
}

console.log(`RESULT: ${passed} passed, ${failed} failed${notRun ? `, ${notRun} not run` : ''}`);
process.exit(failed || notRun ? 1 : 0);

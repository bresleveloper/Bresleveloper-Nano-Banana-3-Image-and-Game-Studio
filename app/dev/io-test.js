// io-test.js — S3 harness: import, export, keying, pipeline, session (NB3.md §6).
// Open /dev/io-test.html?run=1&stub=1. With ?stub=1 every /api/ call is answered by a fake
// that lives in this file and draws its answers on canvases. Nothing here talks to the internet.
import { T0, makeDoc, makeLayer, serializeDoc } from '../js/model.js';
import * as R from '../js/io/raster.js';
import { docFromFiles, docFromImageDataURL, docFromProjectText, docFromSvgText, layersFromFiles } from '../js/io/import.js';
import { canvasToBlob, download, layeredSvgText, layerPngBlob, projectText } from '../js/io/export.js';
import { clearSession, loadSession, saveSession } from '../js/io/persist.js';
import * as API from '../js/nb3/api.js';
import { KEYS, hasRealAlpha, keyOut, pickKey } from '../js/nb3/keying.js';
import * as PIPE from '../js/nb3/pipeline.js';

const P = new URLSearchParams(location.search);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const S = {};          // things one test leaves for the next
const cardsEl = document.getElementById('cards');

// ------------------------------------------------------------------ small helpers

function mk(w, h, draw) {
  const c = R.newCanvas(w, h);
  if (draw) draw(R.context2d(c), c);
  return c;
}

async function pngFile(canvas, name) {
  return new File([await canvasToBlob(canvas, 'image/png')], name, { type: 'image/png' });
}

function near(a, b, tol) {
  return Math.abs(a - b) <= tol;
}

function edgeDiff(a, b) {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.w - b.x - b.w), Math.abs(a.y + a.h - b.y - b.h));
}

const f1 = (n) => (Math.round(n * 10) / 10).toString();
const f3 = (n) => (Math.round(n * 1000) / 1000).toString();

function compose(doc, scale) {
  const c = mk(doc.frame.w * scale, doc.frame.h * scale, (x) => {
    x.fillStyle = '#fff';
    x.fillRect(0, 0, doc.frame.w * scale, doc.frame.h * scale);
    for (const l of doc.layers) {
      if (!l.visible || !l.bitmap) continue;
      x.drawImage(l.bitmap, l.box.x * scale, l.box.y * scale, l.box.w * scale, l.box.h * scale);
    }
  });
  return c;
}

function makeCard(num, title) {
  const el = document.createElement('div');
  el.className = 'card';
  el.id = 'card-' + num;
  el.innerHTML = '<div class="head"><span class="tag">...</span><span class="title"></span></div><div class="info"></div><div class="shots"></div>';
  el.querySelector('.title').textContent = `${num}. ${title}`;
  cardsEl.appendChild(el);
  const infoEl = el.querySelector('.info');
  const shots = el.querySelector('.shots');
  return {
    el,
    setStatus(pass) {
      el.classList.add(pass ? 'pass' : 'fail');
      el.querySelector('.tag').textContent = pass ? 'ok' : 'FAIL';
    },
    info(text) {
      infoEl.textContent += (infoEl.textContent ? '\n' : '') + text;
    },
    shot(canvas, label, { w = 150, bg = 'checker', raw = false } = {}) {
      const fig = document.createElement('figure');
      let disp = canvas;
      if (!raw) {
        const cw = Math.min(w, canvas.width);
        disp = R.scaleCanvas(canvas, cw, (canvas.height * cw) / canvas.width);
      }
      disp.className = bg;
      fig.appendChild(disp);
      const cap = document.createElement('figcaption');
      cap.textContent = label || '';
      fig.appendChild(cap);
      shots.appendChild(fig);
    },
  };
}

async function runTest(num, title, fn) {
  const card = makeCard(num, title);
  if (num === 7 || num === 12) card.el.classList.add('wide');
  const subs = [];
  const infos = [];
  const t = {
    card,
    check(label, pass, got, want) { subs.push({ label, pass: !!pass, got, want }); },
    info(text) { infos.push(text); card.info(text); },
  };
  let error = null;
  try { await fn(t); } catch (e) { error = e; }
  const failed = subs.filter((s) => !s.pass);
  const pass = !error && failed.length === 0 && subs.length > 0;
  const first = failed[0];
  results.push({
    name: `${num}. ${title}`,
    pass,
    got: error ? String((error && error.stack) || error) : first ? { check: first.label, value: first.got } : null,
    want: error ? 'no error' : first ? first.want : null,
    info: infos.join(' | '),
    checks: subs.length,
    failedChecks: failed.map((s) => s.label),
  });
  card.setStatus(pass);
  if (!pass) card.info('FAILED: ' + (error ? String(error.message || error) : failed.map((s) => `${s.label} (got ${JSON.stringify(s.got)}, want ${JSON.stringify(s.want)})`).join('; ')));
}

// ------------------------------------------------------------------ the stub server

const STUB = {
  mode: 'alpha', log: [], charged: 0, delay: 25, failTimes: {}, down: false, scene: { w: 800, h: 600, ox: 0, oy: 0 },
  // 14 Dec (PLAN.md H): `fatalFrom` = the picture call (cut-out or plate, counted from 0) from which on every answer is
  // that status; `fatalCutoutsFrom` the same but counting cut-outs only; `plateFail` = how many plate calls fail (502);
  // `detectParts` replaces the parts /api/detect answers.
  fatalFrom: null, fatalCutoutsFrom: null, fatalStatus: 402, picCalls: 0, cutoutCalls: 0, plateFail: 0, detectParts: null,
};
const FATAL_SENTENCE = { 402: 'OpenRouter says the balance is too low for this call (402).', 401: 'OpenRouter refused the key (401).', 403: 'OpenRouter refused this call (403).' };

const PARTS = [   // nearest first
  { name: 'Star', description: 'yellow star, bottom right' },
  { name: 'House', description: 'brick house with a dark roof, left' },
  { name: 'Sun', description: 'orange sun disc, top right' },
];
const BOXES = {     // known geometry in the 800 x 600 design space
  Sun: { x: 530, y: 80, w: 140, h: 140 },
  House: { x: 100, y: 225, w: 240, h: 245 },
  Star: { x: 509.4, y: 335, w: 181.2, h: 172.8 },
};

function drawBackground(x, W, H) {
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#274b8f');
  g.addColorStop(0.7, '#f3b27a');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#2f6b3a';
  x.fillRect(0, H * 0.87, W, H * 0.13);
}

function drawPart(x, name) {
  x.save();
  if (name === 'Sun') {
    const g = x.createRadialGradient(600, 150, 10, 600, 150, 70);
    g.addColorStop(0, '#f8c14a');
    g.addColorStop(1, '#e8742a');
    x.fillStyle = g;
    x.beginPath(); x.arc(600, 150, 70, 0, Math.PI * 2); x.fill();
  } else if (name === 'House') {
    x.fillStyle = '#b5473a'; x.fillRect(120, 300, 200, 170);
    x.fillStyle = '#4a2a2a';
    x.beginPath(); x.moveTo(100, 300); x.lineTo(190, 225); x.lineTo(250, 225); x.lineTo(340, 300); x.closePath(); x.fill();
    x.fillStyle = '#3b2a20'; x.fillRect(200, 390, 40, 80);
    x.fillStyle = '#f2d58a'; x.fillRect(140, 330, 40, 40);
  } else if (name === 'Star') {
    x.fillStyle = '#f2c230';
    x.strokeStyle = '#f2c230';
    x.lineWidth = 10;
    x.lineJoin = 'round';
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 90 : 38;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const px = 600 + r * Math.cos(a);
      const py = 430 + r * Math.sin(a);
      if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
    }
    x.closePath(); x.fill(); x.stroke();
  } else {
    const n = Number(/\d+/.exec(name)) || 1;
    x.fillStyle = ['#7a2f8a', '#c0392b', '#1f7a5c'][n % 3];
    x.fillRect(30 + n * 60, 30, 40, 40);
  }
  x.restore();
}

function sceneCanvas(sc) {
  return mk(sc.w, sc.h, (x) => {
    drawBackground(x, sc.w, sc.h);
    x.save();
    x.translate(sc.ox, sc.oy);
    for (const p of PARTS.slice().reverse()) drawPart(x, p.name);
    x.restore();
  });
}

function shiftIn(rgb) {
  const d = [12, 10, 9];
  return rgb.map((c, i) => (c <= 127 ? c + d[i] : c - d[i]));
}

function jsonResponse(status, obj) {
  return new Response(JSON.stringify(obj), { status, headers: { 'Content-Type': 'application/json' } });
}

const stubError = (status, message) => jsonResponse(status, { error: message });

async function stubImage(body) {
  const { prompt, aspect, size, images, background, purpose } = body || {};
  if (typeof prompt !== 'string' || !prompt.trim()) return stubError(400, 'Write a prompt first.');
  if (size && !['1K', '2K', '4K'].includes(size)) return stubError(400, 'Unknown size.');
  if (aspect && !PIPE.ASPECTS.includes(aspect)) return stubError(400, 'Unknown aspect ratio.');
  if (images && (!Array.isArray(images) || images.some((u) => typeof u !== 'string' || !/^data:image\/[a-z]+;base64,/.test(u)))) return stubError(400, 'Send pictures as data URLs.');
  if (purpose && !['generate', 'cutout', 'plate', 'rebuild'].includes(purpose)) return stubError(400, 'Unknown purpose.');
  if (background && !['auto', 'transparent', 'opaque'].includes(background)) return stubError(400, 'Unknown background.');
  const rec = { t: performance.now(), prompt, purpose: purpose || 'generate', background: background || null, aspect, size, part: null, key: null, sentW: 0, sentH: 0, status: 200 };
  STUB.log.push(rec);
  const sc = STUB.scene;
  let canvas = null;
  let type = 'image/png';

  if (rec.purpose === 'generate') {
    const [aw, ah] = (aspect || '1:1').split(':').map(Number);
    canvas = mk(1024, Math.round((1024 * ah) / aw), (x, c) => {
      x.save(); x.scale(c.width / 800, c.width / 800);
      drawBackground(x, 800, (800 * ah) / aw);
      for (const p of PARTS.slice().reverse()) drawPart(x, p.name);
      x.restore();
    });
  } else {
    if (!images || !images.length) return stubError(400, 'This call needs a picture.');
    if (rec.purpose === 'cutout' || rec.purpose === 'plate') {
      const n = STUB.picCalls++;
      const c = rec.purpose === 'cutout' ? STUB.cutoutCalls++ : -1;
      if ((STUB.fatalFrom !== null && n >= STUB.fatalFrom) || (STUB.fatalCutoutsFrom !== null && c >= STUB.fatalCutoutsFrom)) {
        rec.status = STUB.fatalStatus;
        return stubError(STUB.fatalStatus, FATAL_SENTENCE[STUB.fatalStatus] || 'Refused.');
      }
      if (rec.purpose === 'plate' && STUB.plateFail > 0) {
        STUB.plateFail--;
        rec.status = 502;
        return stubError(502, 'Nano Banana 3 did not answer (500). stub plate failure');
      }
    }
    const sent = await R.loadImage(images[0]);
    rec.sentW = sent.naturalWidth;
    rec.sentH = sent.naturalHeight;
    const s = 1024 / sent.naturalWidth;
    const AW = 1024;
    const AH = Math.round(sent.naturalHeight * s);
    const offX = (sent.naturalWidth - sc.w) / 2 + sc.ox;
    const offY = (sent.naturalHeight - sc.h) / 2 + sc.oy;
    const drawAt = (x, fn) => { x.save(); x.scale(s, s); x.translate(offX, offY); fn(); x.restore(); };
    if (rec.purpose === 'rebuild') {
      canvas = mk(AW, AH, (x) => x.drawImage(sent, 0, 0, AW, AH));
      type = 'image/jpeg';
    } else if (rec.purpose === 'plate') {
      canvas = mk(AW, AH, (x) => {
        x.fillStyle = '#fff'; x.fillRect(0, 0, AW, AH);
        drawAt(x, () => { x.translate(-sc.ox, -sc.oy); drawBackground(x, sc.w, sc.h); });
      });
      type = 'image/jpeg';
    } else {
      const m = /Keep only one thing: ([^(\n]+?)(?: \(.*\))?\.(?:\n|$)/.exec(prompt);
      const name = m ? m[1].trim() : 'Sun';
      rec.part = name;
      const fail = STUB.failTimes[name];
      if (fail && fail.left > 0) {
        fail.left--;
        rec.status = fail.status || 502;
        return fail.status === 429
          ? stubError(429, 'Nano Banana 3 is busy (429). Wait a moment and try again.')
          : stubError(502, 'Nano Banana 3 did not answer (500). stub failure');
      }
      if (background === 'transparent') {
        if (STUB.mode === '422') { rec.status = 422; return stubError(422, 'Nano Banana 3 did not answer (400). background is not supported by this model.'); }
        if (STUB.mode === 'alpha') {
          canvas = mk(AW, AH, (x) => drawAt(x, () => drawPart(x, name)));
        } else {   // 'opaque': a model that ignores transparency and paints white
          canvas = mk(AW, AH, (x) => { x.fillStyle = '#fff'; x.fillRect(0, 0, AW, AH); drawAt(x, () => drawPart(x, name)); });
          type = 'image/jpeg';
        }
      } else {
        const hexes = prompt.match(/\(#[0-9A-Fa-f]{6}\)/g) || [];
        const hex = hexes.length ? hexes[hexes.length - 1].slice(1, 7 + 1) : '#00FF00';
        rec.key = hex;
        const nominal = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
        const bd = shiftIn(nominal);
        canvas = mk(AW, AH, (x) => { x.fillStyle = `rgb(${bd[0]},${bd[1]},${bd[2]})`; x.fillRect(0, 0, AW, AH); drawAt(x, () => drawPart(x, name)); });
        type = 'image/jpeg';
      }
    }
  }
  STUB.charged++;
  const image = canvas.toDataURL(type, 0.85);
  return jsonResponse(200, { image, mediaType: type, cost: 0.045, usage: { cost: 0.045 }, ms: STUB.delay });
}

function installStub() {
  const orig = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (!url.pathname.startsWith('/api/')) return orig(input, init);
    if (STUB.down) throw new TypeError('Failed to fetch');
    const body = init.body ? JSON.parse(init.body) : null;
    await sleep(STUB.delay);
    if (url.pathname === '/api/status') return jsonResponse(200, { ok: true, version: 2, openrouter: true, gemini: false, ffmpeg: true, imageModel: 'google/gemini-nano-banana-3', detectModel: 'google/gemini-3.5-flash-lite' });
    if (url.pathname === '/api/image' && init.method === 'POST') return stubImage(body);
    if (url.pathname === '/api/detect' && init.method === 'POST') {
      if (!body || typeof body.image !== 'string') return stubError(400, 'Send a picture.');
      return jsonResponse(200, { parts: STUB.detectParts || PARTS, background: 'blue sky over a green field', cost: 0.0021, usage: {}, ms: 3 });
    }
    if (url.pathname === '/api/log') return jsonResponse(200, { entries: [{ ts: '2026-12-14T10:00:00Z', what: 'Picture', model: 'stub', ms: 10, cost: 0.045, ok: true }], total: 0.045 });
    if (url.pathname === '/api/svg-layers') return jsonResponse(200, { svg: '<svg xmlns="http://www.w3.org/2000/svg"/>', preview: 'data:image/png;base64,AAAA', previewType: 'image/png', cost: 0.05, usage: {}, ms: 1 });
    return stubError(404, 'Unknown route.');
  };
}

// ------------------------------------------------------------------ test data

function svg5(photoURL) {
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 800 600" width="800" height="600">
<defs><linearGradient id="skyg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#274b8f"/><stop offset="1" stop-color="#f3b27a"/></linearGradient></defs>
<rect id="back" width="800" height="600" fill="url(#skyg)"/>
<g id="blob-a"><circle cx="300" cy="260" r="120" fill="#e0523a"/><rect x="200" y="330" width="260" height="60" rx="10" fill="#b13a2a"/></g>
<g id="blob-b"><ellipse cx="470" cy="300" rx="130" ry="90" fill="#3aa68c"/><circle cx="560" cy="230" r="50" fill="#2d7f6c"/></g>
<image id="photo" x="500" y="380" width="200" height="140" href="${photoURL}"/>
<text id="title" x="60" y="110" font-family="Arial, sans-serif" font-size="64" font-weight="700" fill="#1d1d1d">Hello layers</text>
</svg>`;
}

const SVG_WRAP = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300">
<defs><linearGradient id="g1"><stop offset="0" stop-color="#ffaa00"/><stop offset="1" stop-color="#ff5500"/></linearGradient></defs>
<g id="scene" transform="translate(20 10)" fill="#333333">
<rect id="ground" x="0" y="200" width="360" height="80" fill="#44aa77"/>
<circle id="sun" cx="280" cy="60" r="40" fill="url(#g1)"/>
<g id="house"><rect x="60" y="120" width="120" height="80" fill="#cc5555"/><path d="M50 120 L120 70 L190 120 Z" fill="#772222"/></g>
</g></svg>`;

// Sketch writes Page-1 > Artboard > the pieces: a chain of single-child wrappers.
const SVG_SKETCH = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200" width="300" height="200">
<title>Sketch export</title><desc>made with a drawing tool</desc><defs></defs>
<g id="Page-1" stroke="none" stroke-width="1" fill="none" fill-rule="evenodd">
<g id="Artboard" transform="translate(10 10)">
<rect id="sky" x="0" y="0" width="280" height="180" fill="#9ad0ec"/>
<circle id="sun" cx="200" cy="50" r="30" fill="#f6b93b"/>
<g id="hill"><path d="M0 180 Q 100 90 200 180 Z" fill="#3a8f5a"/></g>
</g></g></svg>`;

// Inkscape: millimetre sizes, a foreign namespace element, made-up ids with the real names in inkscape:label,
// CSS classes in a <style>, and a <use> of a <symbol>.
const SVG_INKSCAPE = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"
 xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:sodipodi="http://sodipodi.sourceforge.net/DTD/sodipodi-0.dtd"
 width="210mm" height="105mm" viewBox="0 0 210 105">
<sodipodi:namedview id="namedview1" inkscape:zoom="2"/>
<defs id="defs1"><style>.sea { fill: #2a7f9e; } .sun { fill: #f6b93b; }</style>
<symbol id="boat-sym" viewBox="0 0 40 20"><path d="M0 0 H40 L32 20 H8 Z" fill="#7a4b2a"/></symbol></defs>
<g inkscape:groupmode="layer" id="layer1" inkscape:label="Sky"><rect id="rect1" x="0" y="0" width="210" height="105" fill="#bfe3f5"/></g>
<g inkscape:groupmode="layer" id="layer2" inkscape:label="Sea and sun"><circle id="path2" class="sun" cx="150" cy="40" r="18"/><rect id="rect3" class="sea" x="0" y="60" width="210" height="45"/></g>
<g inkscape:groupmode="layer" id="layer3" inkscape:label="Boat"><use id="use1" xlink:href="#boat-sym" x="60" y="48" width="40" height="20"/></g>
</svg>`;

// An editor that numbers everything: no meaningful names anywhere, and text that says what it is.
const SVG_NUMBERED = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100" width="200" height="100">
<g id="g1234"><rect id="rect-12" x="10" y="10" width="60" height="40" fill="#c33"/></g>
<g id="Group_3"><circle id="path4567" cx="120" cy="50" r="30" fill="#36c"/></g>
<text id="text99" x="20" y="90" font-family="Arial" font-size="20" fill="#222">Sale ends Friday</text>
</svg>`;

function photoCanvas() {
  return mk(40, 28, (x) => {
    x.fillStyle = '#c0392b'; x.fillRect(0, 0, 40, 28);
    x.fillStyle = '#2980b9'; x.fillRect(0, 0, 20, 14); x.fillRect(20, 14, 20, 14);
  });
}

function opaquePicture(w, h) {
  return mk(w, h, (x) => {
    const g = x.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#3a6ea5'); g.addColorStop(1, '#e8c07d');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    x.fillStyle = '#c0392b'; x.beginPath(); x.arc(w * 0.3, h * 0.4, h * 0.2, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#1d3557'; x.fillRect(w * 0.55, h * 0.5, w * 0.3, h * 0.3);
  });
}

// ------------------------------------------------------------------ the tests

async function test1(t) {
  const doc = await docFromSvgText(svg5(photoCanvas().toDataURL('image/png')), 'Five layers');
  S.svgDoc = doc;
  const textBox = (() => {
    const x = R.context2d(mk(10, 10));
    x.font = '700 64px Arial';
    const m = x.measureText('Hello layers');
    return { x: 60 - m.actualBoundingBoxLeft, y: 110 - m.actualBoundingBoxAscent, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent };
  })();
  const want = [
    { name: 'Back', kind: 'background', box: { x: 0, y: 0, w: 800, h: 600 } },
    { name: 'Blob a', kind: 'vector', box: { x: 180, y: 140, w: 280, h: 250 } },
    { name: 'Blob b', kind: 'vector', box: { x: 340, y: 180, w: 270, h: 210 } },
    { name: 'Photo', kind: 'picture', box: { x: 500, y: 380, w: 200, h: 140 } },
    { name: 'Title', kind: 'text', box: textBox },
  ];
  t.check('five layers', doc.layers.length === 5, doc.layers.length, 5);
  t.check('frame', doc.frame.w === 800 && doc.frame.h === 600, doc.frame, { w: 800, h: 600 });
  t.check('names from ids, in order', JSON.stringify(doc.layers.map((l) => l.name)) === JSON.stringify(want.map((w) => w.name)), doc.layers.map((l) => l.name), want.map((w) => w.name));
  t.check('kinds', JSON.stringify(doc.layers.map((l) => l.kind)) === JSON.stringify(want.map((w) => w.kind)), doc.layers.map((l) => l.kind), want.map((w) => w.kind));
  t.check('only the background is locked', JSON.stringify(doc.layers.map((l) => l.locked)) === JSON.stringify([true, false, false, false, false]), doc.layers.map((l) => l.locked), [true, false, false, false, false]);
  const diffs = doc.layers.map((l, i) => edgeDiff(l.box, want[i].box));
  t.check('every box within 2 px of the known geometry', diffs.every((d) => d <= 2), diffs.map(f1), 'each <= 2');
  t.info(`box edge errors (px): ${diffs.map((d, i) => `${want[i].name} ${f1(d)}`).join(', ')}`);
  const empties = doc.layers.filter((l) => !l.bitmap || !R.alphaBox(l.bitmap, 8) || !l.alphaMask || !l.thumb);
  t.check('every bitmap, mask and thumb present and non-empty', empties.length === 0, empties.map((l) => l.name), []);
  t.check('thumbs at most 96 px', doc.layers.every((l) => Math.max(l.thumb.width, l.thumb.height) <= 96), doc.layers.map((l) => [l.thumb.width, l.thumb.height]), '<= 96');
  t.check('every layer src is svg with shared defs and viewBox', doc.layers.every((l) => l.src.type === 'svg' && l.src.shared.includes('linearGradient') && l.src.viewBox.join() === '0,0,800,600'), doc.layers.map((l) => l.src.type), 'svg');
  t.info(`bitmap sizes: ${doc.layers.map((l) => `${l.bitmap.width}x${l.bitmap.height}`).join(' ')}`);
  t.card.shot(compose(doc, 0.35), 'all layers composed', { w: 200 });
  doc.layers.forEach((l) => t.card.shot(l.thumb, l.name + ' (' + l.kind + ')', { w: 70 }));
}

async function test2(t) {
  const doc = await docFromSvgText(SVG_WRAP, 'Wrapped');
  const want = [
    { name: 'Ground', box: { x: 20, y: 210, w: 360, h: 80 } },
    { name: 'Sun', box: { x: 260, y: 30, w: 80, h: 80 } },
    { name: 'House', box: { x: 70, y: 80, w: 140, h: 130 } },
  ];
  t.check('three layers (the wrapper was opened)', doc.layers.length === 3, doc.layers.map((l) => l.name), want.map((w) => w.name));
  t.check('names', JSON.stringify(doc.layers.map((l) => l.name)) === JSON.stringify(want.map((w) => w.name)), doc.layers.map((l) => l.name), want.map((w) => w.name));
  const diffs = doc.layers.map((l, i) => (want[i] ? edgeDiff(l.box, want[i].box) : 99));
  t.check('boxes include the wrapper transform (within 2 px)', diffs.every((d) => d <= 2), diffs.map(f1), 'each <= 2');
  t.check('wrapper tags kept in the markup', doc.layers.every((l) => l.src.markup.startsWith('<g transform="translate(20 10)"') && !/id="scene"/.test(l.src.markup)), doc.layers.map((l) => l.src.markup.slice(0, 50)), 'starts with the wrapper, without its id');
  t.check('kinds are vectors', doc.layers.every((l) => l.kind === 'vector'), doc.layers.map((l) => l.kind), 'vector');
  t.check('bitmaps non-empty', doc.layers.every((l) => l.bitmap && R.alphaBox(l.bitmap, 8)), null, 'non-empty');
  t.card.shot(compose(doc, 0.5), 'composed', { w: 200 });
  doc.layers.forEach((l) => t.card.shot(l.thumb, l.name, { w: 70 }));

  // a chain of single-child wrappers (Sketch)
  const sk = await docFromSvgText(SVG_SKETCH, 'Sketch');
  const skWant = [
    { name: 'Sky', box: { x: 10, y: 10, w: 280, h: 180 } },
    { name: 'Sun', box: { x: 180, y: 30, w: 60, h: 60 } },
    // the curve "M0 180 Q 100 90 200 180" peaks halfway to its control point: y = 135, not 90
    { name: 'Hill', box: { x: 10, y: 145, w: 200, h: 45 } },
  ];
  t.check('Sketch chain: three layers, named from ids', JSON.stringify(sk.layers.map((l) => l.name)) === JSON.stringify(skWant.map((w) => w.name)), sk.layers.map((l) => l.name), skWant.map((w) => w.name));
  const skDiffs = sk.layers.map((l, i) => (skWant[i] ? edgeDiff(l.box, skWant[i].box) : 99));
  t.check('Sketch chain: boxes carry both wrappers\' transforms (2 units)', skDiffs.every((d) => d <= 2), skDiffs.map(f1), 'each <= 2');
  t.check('Sketch chain: the wrappers\' fill and stroke settings travel with every layer', sk.layers.every((l) => l.src.markup.startsWith('<g stroke="none"') && l.src.markup.includes('<g transform="translate(10 10)">')), sk.layers.map((l) => l.src.markup.slice(0, 60)), 'both open tags');
  t.card.shot(compose(sk, 0.6), 'Sketch chain composed', { w: 180 });

  // Inkscape: labels, classes, use + symbol, millimetre sizes
  const ink = await docFromSvgText(SVG_INKSCAPE, 'Inkscape');
  const inkWant = [
    { name: 'Sky', kind: 'background', box: { x: 0, y: 0, w: 210, h: 105 } },
    { name: 'Sea and sun', kind: 'vector', box: { x: 0, y: 22, w: 210, h: 83 } },
    { name: 'Boat', kind: 'vector', box: { x: 60, y: 48, w: 40, h: 20 } },
  ];
  t.check('Inkscape: frame is the viewBox, not the millimetres', ink.frame.w === 210 && ink.frame.h === 105, ink.frame, { w: 210, h: 105 });
  t.check('Inkscape: names come from inkscape:label, not the made-up ids', JSON.stringify(ink.layers.map((l) => l.name)) === JSON.stringify(inkWant.map((w) => w.name)), ink.layers.map((l) => l.name), inkWant.map((w) => w.name));
  t.check('Inkscape: kinds', JSON.stringify(ink.layers.map((l) => l.kind)) === JSON.stringify(inkWant.map((w) => w.kind)), ink.layers.map((l) => l.kind), inkWant.map((w) => w.kind));
  const inkDiffs = ink.layers.map((l, i) => (inkWant[i] ? edgeDiff(l.box, inkWant[i].box) : 99));
  t.check('Inkscape: boxes within 1 unit (the use of a symbol is placed right)', inkDiffs.every((d) => d <= 1), inkDiffs.map(f1), 'each <= 1');
  const colourAt = (layer, fx, fy) => {
    const b = layer.box;
    const x = Math.round(((fx - b.x) / b.w) * (layer.bitmap.width - 1));
    const y = Math.round(((fy - b.y) / b.h) * (layer.bitmap.height - 1));
    return Array.from(R.context2d(layer.bitmap).getImageData(x, y, 1, 1).data);
  };
  const sunPx = colourAt(ink.layers[1], 150, 40);
  const seaPx = colourAt(ink.layers[1], 30, 90);
  const boatPx = colourAt(ink.layers[2], 80, 56);
  t.check('Inkscape: CSS classes in <style> still colour their shapes (sun, sea)', sunPx.join() === '246,185,59,255' && seaPx.join() === '42,127,158,255', [sunPx, seaPx], [[246, 185, 59, 255], [42, 127, 158, 255]]);
  t.check('Inkscape: the symbol used by <use> is drawn (brown hull)', boatPx.join() === '122,75,42,255', boatPx, [122, 75, 42, 255]);
  t.card.shot(compose(ink, 2), 'Inkscape composed', { w: 200 });

  // numbered ids say nothing: Layer N, and the words for text
  const num = await docFromSvgText(SVG_NUMBERED, 'Numbered');
  t.check('made-up ids give Layer N, text gives its words', JSON.stringify(num.layers.map((l) => l.name)) === JSON.stringify(['Layer 1', 'Layer 2', 'Sale ends Friday']), num.layers.map((l) => l.name), ['Layer 1', 'Layer 2', 'Sale ends Friday']);
  t.check('numbered: the text layer is a text layer', num.layers[2].kind === 'text', num.layers[2].kind, 'text');
}

async function test3(t) {
  const opaque = await docFromFiles([await pngFile(opaquePicture(400, 300), 'sunny-day.png')]);
  const l = opaque.layers[0];
  t.check('one layer', opaque.layers.length === 1, opaque.layers.length, 1);
  t.check('kind picture, unlocked', l.kind === 'picture' && !l.locked, [l.kind, l.locked], ['picture', false]);
  t.check('frame is the picture size', opaque.frame.w === 400 && opaque.frame.h === 300, opaque.frame, { w: 400, h: 300 });
  t.check('box is the whole frame', l.box.x === 0 && l.box.y === 0 && l.box.w === 400 && l.box.h === 300, l.box, { x: 0, y: 0, w: 400, h: 300 });
  t.check('named from the file', opaque.name === 'Sunny day' && l.name === 'Sunny day', [opaque.name, l.name], 'Sunny day');
  t.check('original data URL kept', l.src.type === 'bitmap' && l.src.dataURL.startsWith('data:image/png;base64,'), l.src.dataURL.slice(0, 30), 'data:image/png');

  const margin = mk(400, 300, (x) => { x.fillStyle = '#d33'; x.fillRect(50, 60, 200, 100); x.fillStyle = '#fff'; x.fillRect(60, 70, 30, 30); });
  const clear = await docFromFiles([await pngFile(margin, 'badge.png')]);
  const m = clear.layers[0];
  t.check('transparent margin: box is the opaque area (+-1 px)', edgeDiff(m.box, { x: 50, y: 60, w: 200, h: 100 }) <= 1, m.box, { x: 50, y: 60, w: 200, h: 100 });
  t.check('transparent margin: bitmap is cropped to the box', m.bitmap.width === 200 && m.bitmap.height === 100, [m.bitmap.width, m.bitmap.height], [200, 100]);
  t.check('transparent margin: frame stays the picture size', clear.frame.w === 400 && clear.frame.h === 300, clear.frame, { w: 400, h: 300 });
  t.check('transparent margin: still one picture layer', clear.layers.length === 1 && m.kind === 'picture', [clear.layers.length, m.kind], [1, 'picture']);
  t.card.shot(opaque.layers[0].bitmap, 'opaque, box = frame', { w: 130 });
  t.card.shot(m.bitmap, 'cropped to the opaque area', { w: 130 });

  const fromURL = await docFromImageDataURL(opaque.layers[0].src.dataURL, 'From a data URL');
  t.check('docFromImageDataURL: one picture layer, named, box = frame', fromURL.layers.length === 1 && fromURL.name === 'From a data URL' && fromURL.layers[0].kind === 'picture' && fromURL.layers[0].box.w === 400 && fromURL.meta.source === 'image' && fromURL.layers[0].bitmap, [fromURL.name, fromURL.layers[0].kind, fromURL.meta.source], 'From a data URL, picture, image');
  let message = null;
  try { await docFromFiles([new File(['hello'], 'notes.txt', { type: 'text/plain' })]); } catch (e) { message = e.message; }
  t.check('unknown file type says why', message === 'This file could not be read as a picture, an SVG or a project.', message, 'This file could not be read as a picture, an SVG or a project.');
  message = null;
  try { await docFromProjectText('{"app":"other"}'); } catch (e) { message = e.message; }
  t.check('foreign project says why', message === 'This is not an NB3 Studio project.', message, 'This is not an NB3 Studio project.');
  message = null;
  try { await docFromSvgText('<svg><g></svg>', 'x'); } catch (e) { message = e.message; }
  t.check('broken SVG says why', message === 'This SVG could not be read.', message, 'This SVG could not be read.');
}

async function test4(t) {
  const sky = opaquePicture(400, 300);
  const tree = mk(300, 200, (x) => { x.fillStyle = '#2d7f4a'; x.beginPath(); x.arc(150, 100, 70, 0, Math.PI * 2); x.fill(); });
  const sun = mk(200, 200, (x) => { x.fillStyle = '#f6c744'; x.beginPath(); x.arc(100, 100, 60, 0, Math.PI * 2); x.fill(); });
  const files = [await pngFile(sun, 'c-sun.png'), await pngFile(sky, 'a-sky.png'), await pngFile(tree, 'b-tree.png')];
  const doc = await docFromFiles(files);
  t.check('three layers', doc.layers.length === 3, doc.layers.length, 3);
  t.check('frame is the largest picture', doc.frame.w === 400 && doc.frame.h === 300, doc.frame, { w: 400, h: 300 });
  t.check('background first and locked', doc.layers[0].kind === 'background' && doc.layers[0].locked === true, [doc.layers[0].kind, doc.layers[0].locked], ['background', true]);
  t.check('background fills the frame', doc.layers[0].box.w === 400 && doc.layers[0].box.h === 300, doc.layers[0].box, { w: 400, h: 300 });
  t.check('the others follow by file name', JSON.stringify(doc.layers.map((l) => l.name)) === JSON.stringify(['A sky', 'B tree', 'C sun']), doc.layers.map((l) => l.name), ['A sky', 'B tree', 'C sun']);
  t.check('transparent ones are cut-outs, unlocked', doc.layers[1].kind === 'cutout' && doc.layers[2].kind === 'cutout' && !doc.layers[1].locked, doc.layers.map((l) => l.kind), ['background', 'cutout', 'cutout']);
  const tb = doc.layers[1].box;
  t.check('a smaller picture keeps its size, centred', near(tb.x + tb.w / 2, 200, 1) && near(tb.y + tb.h / 2, 150, 1) && near(tb.w, 140, 1), tb, 'centre (200,150), 140 wide');
  const added = await layersFromFiles([await pngFile(sun, 'extra-2.png'), await pngFile(tree, 'extra-1.png')], doc.frame);
  t.check('layersFromFiles: sorted, hydrated, cut-outs', added.length === 2 && added[0].name === 'Extra 1' && added.every((l) => l.kind === 'cutout' && l.bitmap && l.alphaMask && l.thumb), added.map((l) => [l.name, l.kind]), 'two cut-outs, Extra 1 first');
  const full = await layersFromFiles([await pngFile(opaquePicture(800, 600), 'wide-4x3.png')], doc.frame);
  t.check('layersFromFiles: same shape as the frame fills it, kind picture', full[0].kind === 'picture' && full[0].box.w === 400 && full[0].box.h === 300, full[0].box, { w: 400, h: 300 });
  doc.layers.forEach((l) => t.card.shot(l.thumb, `${l.name} (${l.kind}${l.locked ? ', locked' : ''})`, { w: 90 }));
}

function mutate(doc) {
  doc.layers[1].t = { ...T0, x: 40, y: -20, z: 30, rx: 10, ry: -20, rz: 15, sx: 1.2, sy: 1.2, opacity: 0.8 };
  doc.layers[2].visible = false;
  doc.layers[2].locked = true;
  doc.layers[3].t = { ...T0, x: -12.5, y: 8 };
}

async function test5(t) {
  const doc = S.svgDoc;
  mutate(doc);
  const back = await docFromProjectText(projectText(doc));
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  t.check('same layer count', back.layers.length === doc.layers.length, back.layers.length, doc.layers.length);
  t.check('names', same(back.layers.map((l) => l.name), doc.layers.map((l) => l.name)), back.layers.map((l) => l.name), doc.layers.map((l) => l.name));
  t.check('ids', same(back.layers.map((l) => l.id), doc.layers.map((l) => l.id)), 'differ', 'equal');
  t.check('boxes', same(back.layers.map((l) => l.box), doc.layers.map((l) => l.box)), back.layers.map((l) => l.box), doc.layers.map((l) => l.box));
  t.check('t', same(back.layers.map((l) => l.t), doc.layers.map((l) => l.t)), back.layers.map((l) => l.t), doc.layers.map((l) => l.t));
  t.check('kinds, visible, locked', same(back.layers.map((l) => [l.kind, l.visible, l.locked]), doc.layers.map((l) => [l.kind, l.visible, l.locked])), 'differ', 'equal');
  t.check('src (markup, shared, viewBox)', same(back.layers.map((l) => l.src), doc.layers.map((l) => l.src)), 'differ', 'equal');
  t.check('bitmaps equal in size', back.layers.every((l, i) => l.bitmap.width === doc.layers[i].bitmap.width && l.bitmap.height === doc.layers[i].bitmap.height), back.layers.map((l) => [l.bitmap.width, l.bitmap.height]), doc.layers.map((l) => [l.bitmap.width, l.bitmap.height]));
  t.check('frame and name', same(back.frame, doc.frame) && back.name === doc.name, [back.frame, back.name], [doc.frame, doc.name]);
  t.check('meta.source becomes project', back.meta.source === 'project', back.meta.source, 'project');
  t.check('project text has no runtime fields', !/"bitmap"|"alphaMask"|"thumb"/.test(projectText(doc)), 'found', 'none');
  t.check('document serializes back to the same text', projectText(back) === projectText({ ...doc, meta: { ...doc.meta, source: 'project' } }), 'differ', 'equal');
  // a bitmap project too
  const imgDoc = await docFromFiles([await pngFile(opaquePicture(400, 300), 'a.png'), await pngFile(mk(120, 90, (x) => { x.fillStyle = '#e33'; x.fillRect(10, 10, 90, 60); }), 'b.png')]);
  imgDoc.layers[1].t = { ...T0, x: 20, rz: -30, opacity: 0.5 };
  const back2 = await docFromProjectText(projectText(imgDoc));
  t.check('bitmap project round trip', same(back2.layers.map((l) => [l.name, l.box, l.t, l.kind]), imgDoc.layers.map((l) => [l.name, l.box, l.t, l.kind])) && back2.layers.every((l, i) => l.bitmap.width === imgDoc.layers[i].bitmap.width), 'differ', 'equal');
  S.imgDoc = imgDoc;
  const png = await layerPngBlob(back.layers[1]);
  t.check('layerPngBlob gives a PNG of the right size', png.type === 'image/png' && png.size > 100, [png.type, png.size], 'image/png');
  const dec = await R.canvasFromDataURL(await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(png); }));
  t.check('that PNG decodes to the layer bitmap size', dec.width === back.layers[1].bitmap.width && dec.height === back.layers[1].bitmap.height, [dec.width, dec.height], [back.layers[1].bitmap.width, back.layers[1].bitmap.height]);
  t.card.shot(compose(back, 0.35), 're-opened project (layer 3 hidden)', { w: 200 });
}

async function test6(t) {
  const doc = S.svgDoc;
  const text = layeredSvgText(doc);
  const xml = new DOMParser().parseFromString(text, 'image/svg+xml');
  t.check('parses as SVG', xml.getElementsByTagName('parsererror').length === 0 && xml.documentElement.localName === 'svg', 'parser error', 'valid');
  const root = xml.documentElement;
  const groups = Array.from(root.children).filter((c) => c.localName === 'g');
  t.check('one group per layer', groups.length === doc.layers.length, groups.length, doc.layers.length);
  const ids = groups.map((g) => g.getAttribute('id'));
  t.check('right ids', JSON.stringify(ids) === JSON.stringify(['back', 'blob-a', 'blob-b', 'photo', 'title']), ids, ['back', 'blob-a', 'blob-b', 'photo', 'title']);
  t.check('ids are unique across the whole file', new Set(Array.from(xml.querySelectorAll('[id]')).map((e) => e.getAttribute('id'))).size === xml.querySelectorAll('[id]').length, 'duplicates', 'unique');
  t.check('data-name carries the layer name', groups.map((g) => g.getAttribute('data-name')).join('|') === doc.layers.map((l) => l.name).join('|'), groups.map((g) => g.getAttribute('data-name')), doc.layers.map((l) => l.name));
  const moved = groups[1];
  const b = doc.layers[1].box;
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const tr = moved.getAttribute('transform');
  t.check('moved layer has its transform', tr === `translate(${f3(cx + 40)} ${f3(cy - 20)}) rotate(15) scale(1.2 1.2) translate(${f3(-cx)} ${f3(-cy)})`, tr, 'translate(cx+x cy+y) rotate(15) scale(1.2 1.2) translate(-cx -cy)');
  t.check('opacity written', moved.getAttribute('opacity') === '0.8', moved.getAttribute('opacity'), '0.8');
  t.check('hidden layer has display none', groups[2].getAttribute('display') === 'none' && !groups[1].hasAttribute('display'), groups[2].getAttribute('display'), 'none');
  t.check('shared defs written once', (text.match(/<linearGradient/g) || []).length === 1, (text.match(/<linearGradient/g) || []).length, 1);
  t.check('photo became a data-URL image, 3D tilt left out', /<image [^>]*href="data:image\/png;base64,/.test(text) && !/rotateX|rotateY|perspective/.test(text), 'missing', 'image href data:');
  const again = await docFromSvgText(text, 'again');
  t.check('re-importing gives the same layer count', again.layers.length === doc.layers.length, again.layers.length, doc.layers.length);
  t.check('re-imported names match', JSON.stringify(again.layers.map((l) => l.name)) === JSON.stringify(doc.layers.map((l) => l.name)), again.layers.map((l) => l.name), doc.layers.map((l) => l.name));
  // The moved layer comes back where it was moved to. Its new box is the bounding box of the moved, turned and
  // scaled picture (not centred on the turning point), so the expectation is that box, found by drawing the
  // layer's own bitmap with the same transform.
  const was = doc.layers[1];
  const expected = R.alphaBox(mk(doc.frame.w, doc.frame.h, (x) => {
    x.translate(cx + 40, cy - 20);
    x.rotate((15 * Math.PI) / 180);
    x.scale(1.2, 1.2);
    x.translate(-cx, -cy);
    x.drawImage(was.bitmap, was.box.x, was.box.y, was.box.w, was.box.h);
  }), 8);
  const drift = edgeDiff(again.layers[1].box, expected);
  t.info(`re-imported moved layer: box ${JSON.stringify(again.layers[1].box)}, bitmap drawn with the same transform: ${JSON.stringify(expected)}; largest edge difference ${f1(drift)} px`);
  t.check('moved layer re-imports at its moved place (4 px)', drift <= 4, f1(drift), '<= 4');
  // bitmap documents export and re-import too
  const imgText = layeredSvgText(S.imgDoc);
  const imgAgain = await docFromSvgText(imgText, 'img again');
  t.check('bitmap document: layered SVG re-imports with the same count', imgAgain.layers.length === S.imgDoc.layers.length, imgAgain.layers.length, S.imgDoc.layers.length);
  // a duplicate name gets a unique id
  const dup = makeDoc({ name: 'dup', frame: { w: 100, h: 100 }, layers: S.imgDoc.layers.slice(0, 2).map((l) => ({ ...l, name: 'Same name', id: l.id + 'x' })) });
  const dupIds = Array.from(new DOMParser().parseFromString(layeredSvgText(dup), 'image/svg+xml').documentElement.children).filter((c) => c.localName === 'g').map((g) => g.getAttribute('id'));
  t.check('duplicate names get slug and slug-2', JSON.stringify(dupIds) === JSON.stringify(['same-name', 'same-name-2']), dupIds, ['same-name', 'same-name-2']);
  S.svgText = text;
  t.card.shot(compose(again, 0.35), 're-imported layered SVG', { w: 200 });
}

// ---- 7. keying

const PALETTES = {
  green: ['#d9482b', '#f6b93b', '#3a2a20', '#f4efe6', '#222222', '#ffffff'],
  magenta: ['#2a9d8f', '#e9c46a', '#264653', '#f4f1de', '#1b1b1b', '#ffffff'],
  blue: ['#e76f51', '#f4a261', '#3b2f2f', '#f1faee', '#202020', '#ffffff'],
};

function keyShapes(x, pal) {
  const c = (i) => (pal ? pal[i] : '#fff');
  let ring = '#fff';
  if (pal) { ring = x.createLinearGradient(70, 70, 530, 530); ring.addColorStop(0, pal[0]); ring.addColorStop(1, pal[1]); }
  x.fillStyle = ring;
  x.beginPath(); x.arc(300, 300, 230, 0, Math.PI * 2); x.arc(300, 300, 130, 0, Math.PI * 2, true); x.fill('evenodd');
  x.fillStyle = c(2);
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 190 : 85;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    if (i === 0) x.moveTo(730 + r * Math.cos(a), 300 + r * Math.sin(a)); else x.lineTo(730 + r * Math.cos(a), 300 + r * Math.sin(a));
  }
  x.closePath(); x.fill();
  if (pal) {
    x.fillStyle = pal[3];
    x.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = (i % 2 === 0 ? 190 : 85) * 0.4;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      if (i === 0) x.moveTo(730 + r * Math.cos(a), 300 + r * Math.sin(a)); else x.lineTo(730 + r * Math.cos(a), 300 + r * Math.sin(a));
    }
    x.closePath(); x.fill();
  }
  x.fillStyle = c(4); x.fillRect(80, 619, 380, 3);
  x.fillStyle = c(1); x.fillRect(960, 470, 3, 250);
  x.strokeStyle = c(5); x.lineWidth = 3;
  x.beginPath(); x.moveTo(520, 560); x.lineTo(930, 700); x.stroke();
}

function dilate(mask, w, h, r) {
  const tmp = new Uint8Array(w * h);
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let v = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r) && !v; k++) v = mask[y * w + k];
      tmp[y * w + x] = v;
    }
  }
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) {
      let v = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r) && !v; k++) v = tmp[k * w + x];
      out[y * w + x] = v;
    }
  }
  return out;
}

function chromaDist(r, g, b, key) {
  const cb = (q) => -0.168736 * q[0] - 0.331264 * q[1] + 0.5 * q[2];
  const cr = (q) => 0.5 * q[0] - 0.418688 * q[1] - 0.081312 * q[2];
  const p = [r, g, b];
  return Math.hypot(cb(p) - cb(key), cr(p) - cr(key));
}

async function keyingRun(name, shifted, opts) {
  const key = KEYS[name];
  const W = 1024;
  const H = 768;
  const bd = shifted ? shiftIn(key.rgb) : key.rgb.slice();
  const obj = mk(W, H, (x) => keyShapes(x, PALETTES[name]));
  const mask = mk(W, H, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); keyShapes(x, null); });
  const plate = mk(W, H, (x) => { x.fillStyle = `rgb(${bd[0]},${bd[1]},${bd[2]})`; x.fillRect(0, 0, W, H); x.drawImage(obj, 0, 0); });
  const jpeg = await R.canvasFromDataURL(plate.toDataURL('image/jpeg', 0.85));
  const t0 = performance.now();
  const out = keyOut(jpeg, key, opts);
  const ms = performance.now() - t0;
  const a = R.context2d(out).getImageData(0, 0, W, H).data;
  const m = R.context2d(mask).getImageData(0, 0, W, H).data;
  const truth = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) truth[i] = m[i * 4] >= 128 ? 1 : 0;
  let inter = 0;
  let union = 0;
  let lines = 0;
  let linesKept = 0;
  let far = 0;
  const near8 = dilate(truth, W, H, 8);
  let softN = 0;
  let softDist = 0;
  for (let i = 0; i < W * H; i++) {
    const kept = a[i * 4 + 3] >= 128 ? 1 : 0;
    if (kept && truth[i]) inter++;
    if (kept || truth[i]) union++;
    if (a[i * 4 + 3] > 0 && !near8[i]) far++;
    const al = a[i * 4 + 3];
    if (al > 0 && al < 255) { softN++; softDist += chromaDist(a[i * 4], a[i * 4 + 1], a[i * 4 + 2], key.rgb); }
    // below y = 540 only the three thin lines exist (the ring ends at 530, the star at 454)
    if (truth[i] && i >= 540 * W) { lines++; if (kept) linesKept++; }
  }
  // Colour at the edge, as the eye sees it: the keyed layer and the true object, both laid over white
  // and over dark, compared in the band within 2 px of the true outline (mean absolute level difference).
  const inv = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) inv[i] = truth[i] ? 0 : 1;
  const outer = dilate(truth, W, H, 2);
  const outsideNear = dilate(inv, W, H, 2);
  const over = (src, bg) => {
    const cv = mk(W, H, (x) => { x.fillStyle = bg; x.fillRect(0, 0, W, H); x.drawImage(src, 0, 0); });
    return R.context2d(cv).getImageData(0, 0, W, H).data;
  };
  // what the pipeline keeps: keyOut, then bleedEdges on the result
  const bled = mk(W, H, (x) => x.drawImage(out, 0, 0));
  R.bleedEdges(bled, 4);
  const edgeError = (bg, src = out) => {
    const k = over(src, bg);
    const g = over(obj, bg);
    let n = 0;
    let sum = 0;
    for (let i = 0; i < W * H; i++) {
      if (!(outer[i] && outsideNear[i])) continue;
      n++;
      sum += (Math.abs(k[i * 4] - g[i * 4]) + Math.abs(k[i * 4 + 1] - g[i * 4 + 1]) + Math.abs(k[i * 4 + 2] - g[i * 4 + 2])) / 3;
    }
    return n ? sum / n : 0;
  };
  // Effective width of the three 3 px lines: the sum of alpha across each line.
  const across = (pts) => pts.reduce((s, [x, y]) => s + a[(y * W + x) * 4 + 3], 0) / 255;
  const span = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);
  const widths = {
    h: across(span(612, 628).map((y) => [270, y])),
    v: across(span(952, 970).map((x) => [x, 600])),
    d: across(span(606, 640).map((y) => [700, y])) * Math.cos(Math.atan(140 / 410)),
  };
  return {
    name, shifted, jpeg, out, bled, obj, iou: inter / union, far, softN, fringe: softN ? softDist / softN : Infinity, ms,
    linesShare: lines ? linesKept / lines : 1, backdrop: bd, widths,
    edgeWhite: edgeError('#ffffff'), edgeDark: edgeError('#1c1c1c'),
    bledWhite: edgeError('#ffffff', bled), bledDark: edgeError('#1c1c1c', bled),
  };
}

async function test7(t) {
  S.keying = [];
  for (const name of ['green', 'magenta', 'blue']) {
    for (const shifted of [false, true]) S.keying.push(await keyingRun(name, shifted));
  }
  for (const r of S.keying) {
    const tag = `${r.name}${r.shifted ? ' shifted' : ''}`;
    t.check(`${tag}: IoU >= 0.985`, r.iou >= 0.985, f3(r.iou), '>= 0.985');
    t.check(`${tag}: nothing kept in the far backdrop`, r.far === 0, r.far, 0);
    t.check(`${tag}: no key-coloured fringe (mean edge chroma distance > 60)`, r.fringe > 60, f1(r.fringe), '> 60');
  }
  t.info(S.keying.map((r) => `${r.name}${r.shifted ? '*' : ''}: IoU ${f3(r.iou)}, far ${r.far}, fringe ${f1(r.fringe)} over ${r.softN} soft px, ${f1(r.ms)} ms`).join('\n'));
  t.info('* = backdrop shifted by (12, 10, 9) towards the middle of the colour range');
  t.info('3 px lines, kept width in px (horizontal / vertical / diagonal): ' + S.keying.map((r) => `${r.name}${r.shifted ? '*' : ''} ${f1(r.widths.h)}/${f1(r.widths.v)}/${f1(r.widths.d)}`).join(', '));
  t.info('edge colour error, mean level difference to the true object within 2 px of the outline, over white / over dark, keyOut alone: ' + S.keying.map((r) => `${r.name}${r.shifted ? '*' : ''} ${f1(r.edgeWhite)}/${f1(r.edgeDark)}`).join(', '));
  t.info('the same after bleedEdges (what the pipeline keeps): ' + S.keying.map((r) => `${r.name}${r.shifted ? '*' : ''} ${f1(r.bledWhite)}/${f1(r.bledDark)}`).join(', '));
  // for information: the pull-in strength is the one knob that trades edge fullness against fringe
  const sens = [];
  for (const pull of [0.2, 0.35, 0.6]) {
    const r = pull === 0.35 ? S.keying.find((q) => q.name === 'green' && q.shifted) : await keyingRun('green', true, { pull });
    sens.push(`pull ${pull}: IoU ${f3(r.iou)}, line widths ${f1(r.widths.h)}/${f1(r.widths.v)}/${f1(r.widths.d)} px, fringe ${f1(r.fringe)}, edge error over white ${f1(r.edgeWhite)}`);
  }
  t.info('pull-in strength on green* (default 0.35):\n' + sens.join('\n'));
  for (const r of S.keying) {
    t.card.shot(r.jpeg, `${r.name}${r.shifted ? ' shifted' : ''} JPEG 0.85`, { w: 150 });
    t.card.shot(r.out, 'keyed', { w: 150 });
  }
  const zoom = (canvas, box, k, bg) => mk(box.w * k, box.h * k, (x) => {
    x.fillStyle = bg; x.fillRect(0, 0, box.w * k, box.h * k);
    x.imageSmoothingEnabled = false;
    x.drawImage(canvas, box.x, box.y, box.w, box.h, 0, 0, box.w * k, box.h * k);
  });
  const feature = (run, label, box) => {
    t.card.shot(zoom(run.jpeg, box, 5, '#000'), `${label}: JPEG source (${run.name}${run.shifted ? ' shifted' : ''}, 5x)`, { raw: true });
    t.card.shot(zoom(run.out, box, 5, '#ffffff'), 'keyOut alone, over white', { raw: true });
    t.card.shot(zoom(run.bled, box, 5, '#ffffff'), 'keyOut + bleedEdges, over white', { raw: true });
    t.card.shot(zoom(run.out, box, 5, '#1c1c1c'), 'keyOut alone, over dark', { raw: true });
    t.card.shot(zoom(run.bled, box, 5, '#1c1c1c'), 'keyOut + bleedEdges, over dark', { raw: true });
  };
  const gs = S.keying.find((r) => r.name === 'green' && r.shifted);
  const ms = S.keying.find((r) => r.name === 'magenta' && r.shifted);
  const bs = S.keying.find((r) => r.name === 'blue' && r.shifted);
  feature(gs, 'ring, outer edge', { x: 52, y: 286, w: 40, h: 28 });
  feature(gs, 'star tip', { x: 710, y: 100, w: 40, h: 28 });
  feature(gs, 'horizontal 3 px line, its end', { x: 440, y: 608, w: 40, h: 28 });
  feature(gs, 'diagonal 3 px line', { x: 690, y: 610, w: 40, h: 28 });
  feature(gs, 'vertical 3 px line', { x: 944, y: 560, w: 40, h: 28 });
  feature(ms, 'ring, outer edge', { x: 52, y: 286, w: 40, h: 28 });
  feature(bs, 'ring, outer edge', { x: 52, y: 286, w: 40, h: 28 });
}

// ---- 8, 9, 10, 11

async function test8(t) {
  const greenish = mk(300, 200, (x) => {
    x.fillStyle = '#2f9e44'; x.fillRect(0, 0, 300, 200);
    x.fillStyle = '#5fb85f'; x.fillRect(0, 0, 150, 100);
    x.fillStyle = '#7a5230'; x.fillRect(220, 140, 80, 60);
    x.fillStyle = '#9ad06a'; x.fillRect(40, 120, 60, 60);
  });
  const pink = mk(300, 200, (x) => {
    x.fillStyle = '#e0409a'; x.fillRect(0, 0, 300, 200);
    x.fillStyle = '#ff6ec7'; x.fillRect(0, 0, 160, 120);
    x.fillStyle = '#c42d8a'; x.fillRect(180, 100, 120, 100);
    x.fillStyle = '#2a2a3a'; x.fillRect(20, 140, 60, 50);
  });
  const blueish = mk(300, 200, (x) => { x.fillStyle = '#1d4ed8'; x.fillRect(0, 0, 300, 200); x.fillStyle = '#60a5fa'; x.fillRect(0, 0, 150, 90); x.fillStyle = '#e5e7eb'; x.fillRect(200, 120, 80, 60); });
  const warm = mk(300, 200, (x) => { x.fillStyle = '#c0392b'; x.fillRect(0, 0, 300, 200); x.fillStyle = '#f39c12'; x.fillRect(0, 0, 150, 100); x.fillStyle = '#ecf0f1'; x.fillRect(200, 120, 80, 60); });
  const kGreen = pickKey(greenish);
  const kPink = pickKey(pink);
  const kBlue = pickKey(blueish);
  const kWarm = pickKey(warm);
  t.check('mostly-green picture: not green', kGreen.name !== 'green', kGreen.name, 'magenta or blue');
  t.check('magenta-heavy picture: not magenta', kPink.name !== 'magenta', kPink.name, 'green or blue');
  t.check('mostly-blue picture: not blue', kBlue.name !== 'blue', kBlue.name, 'green or magenta');
  t.check('result has name, hex, rgb', ['name', 'hex', 'rgb'].every((k) => kWarm[k] !== undefined) && /^#[0-9A-F]{6}$/.test(kWarm.hex), kWarm, 'name hex rgb');
  t.info(`green picture -> ${kGreen.name}; pink picture -> ${kPink.name}; blue picture -> ${kBlue.name}; warm picture -> ${kWarm.name}`);
  t.card.shot(greenish, `-> ${kGreen.name}`, { w: 110 });
  t.card.shot(pink, `-> ${kPink.name}`, { w: 110 });
  t.card.shot(blueish, `-> ${kBlue.name}`, { w: 110 });
}

async function test9(t) {
  const opaque = opaquePicture(300, 200);
  const hole = mk(300, 200, (x) => { x.drawImage(opaque, 0, 0); x.clearRect(100, 60, 120, 90); });
  const speck = mk(300, 200, (x) => { x.drawImage(opaque, 0, 0); x.clearRect(0, 0, 300, 1); });
  const jpeg = await R.canvasFromDataURL(opaque.toDataURL('image/jpeg', 0.8));
  t.check('opaque: false', hasRealAlpha(opaque) === false, hasRealAlpha(opaque), false);
  t.check('with a transparent hole: true', hasRealAlpha(hole) === true, hasRealAlpha(hole), true);
  t.check('a JPEG round trip: false', hasRealAlpha(jpeg) === false, hasRealAlpha(jpeg), false);
  t.check('a one-pixel clear row (0.3%): below the 1% line, false', hasRealAlpha(speck) === false, hasRealAlpha(speck), false);
  t.check('isOpaque agrees', R.isOpaque(opaque) === true && R.isOpaque(hole) === false && R.isOpaque(jpeg) === true, [R.isOpaque(opaque), R.isOpaque(hole)], [true, false]);
  t.card.shot(hole, 'with a hole', { w: 110 });
}

async function test10(t) {
  const a = PIPE.closestAspect(1600, 1000);
  t.check('1600x1000 -> 3:2', a === '3:2', a, '3:2');
  t.check('864x1152 -> 3:4', PIPE.closestAspect(864, 1152) === '3:4', PIPE.closestAspect(864, 1152), '3:4');
  t.check('1080x1920 -> 9:16', PIPE.closestAspect(1080, 1920) === '9:16', PIPE.closestAspect(1080, 1920), '9:16');
  t.check('square -> 1:1', PIPE.closestAspect(512, 512) === '1:1', PIPE.closestAspect(512, 512), '1:1');
  t.check('2560x1080 -> 21:9', PIPE.closestAspect(2560, 1080) === '21:9', PIPE.closestAspect(2560, 1080), '21:9');
  t.check('14 aspects', PIPE.ASPECTS.length === 14, PIPE.ASPECTS.length, 14);
  t.info('1600x1000 is 1.600. In log-ratio: 3:2 (1.500) is 0.065 away, 16:9 (1.778) is 0.105 away, 4:3 (1.333) is 0.182 away. With the full 14-value list the nearest is 3:2, so the studio pads such a picture with white to 3:2 (it is 6.7% off) and crops the same margins off the answer.');
  // 14 Dec (PLAN.md D): the prices of the real bill, 1K $0.05, 2K $0.07, 4K $0.135; a 3-part split at 1K is $0.20.
  t.check('estimates', PIPE.estimate('generate', { size: '1K' }) === 0.05 && PIPE.estimate('split', { size: '1K', parts: 5 }) === 0.3 && PIPE.estimate('split', { size: '1K', parts: 3 }) === 0.2 && PIPE.estimate('detect') === 0.002 && PIPE.estimate('rebuild', { size: '4K' }) === 0.135 && PIPE.estimate('split', { size: '2K', parts: 3 }) === 0.28 && PIPE.estimate('generate', { size: '2K' }) === 0.07, [PIPE.estimate('generate', { size: '1K' }), PIPE.estimate('split', { size: '1K', parts: 5 }), PIPE.estimate('split', { size: '1K', parts: 3 }), PIPE.estimate('rebuild', { size: '4K' }), PIPE.estimate('split', { size: '2K', parts: 3 })], [0.05, 0.3, 0.2, 0.135, 0.28]);
}

async function test11(t) {
  const frame = { w: 800, h: 600 };
  const L = (name, tt, extra = {}) => makeLayer({ name, box: { x: 0, y: 0, w: 100, h: 100 }, t: tt, ...extra });
  const doc = makeDoc({
    name: 'sheet', frame,
    layers: [
      L('A', { x: 80, y: -30 }),
      L('B', {}, { visible: false }),
      L('C', { rx: 20, ry: -15 }),
      L('D', {}),
    ],
  });
  // 14 Dec (PLAN.md C): changeSheet is the read-only list of the Rebuild dialog, front first, never sent.
  const id = (d, n) => d.layers.find((l) => l.name === n).id;
  const want = [
    { id: id(doc, 'C'), name: 'C', what: 'tilted in 3D (20° around the horizontal axis, -15° around the vertical axis)' },
    { id: id(doc, 'B'), name: 'B', what: 'hidden' },
    { id: id(doc, 'A'), name: 'A', what: 'moved 10% of the picture width to the right and 5% of its height up' },
  ];
  const got = PIPE.changeSheet(doc);
  t.check('moved, hidden, tilted, untouched: one entry each, front first, D left out', JSON.stringify(got) === JSON.stringify(want), got, want);
  const doc2 = makeDoc({
    name: 'sheet2', frame,
    layers: [
      L('E', { rz: 30, sx: 1.5, sy: 1.5, opacity: 0.6 }),
      L('F', { x: -48, y: 0, rz: -10, sx: 0.8, sy: 1.2 }),
      L('G', { y: 12 }),
    ],
  });
  const want2 = [
    { name: 'G', what: 'moved 2% of the picture height down' },
    { name: 'F', what: 'moved 6% of the picture width to the left; rotated 10° anticlockwise; scaled to 80% wide and 120% tall' },
    { name: 'E', what: 'rotated 30° clockwise; scaled to 150%; faded to 60%' },
  ];
  const got2 = PIPE.changeSheet(doc2).map(({ name, what }) => ({ name, what }));
  t.check('rotate, scale, fade, uneven scale, vertical move', JSON.stringify(got2) === JSON.stringify(want2), got2, want2);
  const doc3 = makeDoc({ name: 's3', frame, layers: [L('H', { x: 3.9, y: -2.9, rz: 0.9, sx: 1.01, sy: 0.99, opacity: 0.98, z: 50 })] });
  t.check('below every threshold: an empty list', JSON.stringify(PIPE.changeSheet(doc3)) === '[]', PIPE.changeSheet(doc3), []);
  // the words sent to the model (NB3.md §3.3, 14 Dec): names only, nothing that can be applied as a move
  const docR = makeDoc({
    name: 'words', frame,
    layers: [
      L('Lighthouse', {}),
      L('Gull', { x: 120, y: -40 }),
      L('Kite', { rz: 25 }),
      L('Cloud', {}, { visible: false }),
      L('Boat', { opacity: 0.5 }),
    ],
  });
  const pr = PIPE.rebuildPrompt(docR, '');
  const lines = pr.split('\n');
  const lineOf = (n) => lines.findIndex((x) => new RegExp('\\b' + n + '\\b').test(x));
  t.check('rebuildPrompt starts with "Edit this picture." and says no "Redraw"', pr.startsWith('Edit this picture.') && !/Redraw/.test(pr), pr.slice(0, 60), 'Edit this picture. …');
  t.check('rebuildPrompt carries no amount and no direction', !/\d\s*%/.test(pr) && !/\b(moved|rotated|scaled|right|left|up|down)\b/i.test(pr), (pr.match(/\d\s*%|\b(moved|rotated|scaled|right|left|up|down)\b/gi) || []), 'none');
  t.check('rebuildPrompt names each changed layer in its line and leaves the unchanged one out',
    lineOf('Gull') >= 2 && lineOf('Gull') === lineOf('Kite') && /placed by hand/.test(lines[lineOf('Gull')])
      && /taken out/.test(lines[lineOf('Cloud')] || '') && /see-through/.test(lines[lineOf('Boat')] || '') && lineOf('Lighthouse') === -1,
    lines, 'Gull and Kite on the placed line, Cloud on the taken-out line, Boat on the see-through line, no Lighthouse');
  const still = PIPE.rebuildPrompt(makeDoc({ name: 'still', frame, layers: [L('Lighthouse', {})] }), '');
  t.check('an unchanged document gives exactly two lines', still.split('\n').length === 2, still.split('\n').length, 2);
  t.check('the extra wish is the last line, after "Also:"', PIPE.rebuildPrompt(docR, ' make it warmer ').endsWith('\nAlso: make it warmer') && !pr.endsWith('\n'), PIPE.rebuildPrompt(docR, ' make it warmer ').slice(-40), '…Also: make it warmer');
  // added layers (PLAN.md K): a layer whose id is not in doc.meta.baseIds is listed as added
  const docK = makeDoc({ name: 'k', frame, layers: [L('Sea', {}), L('Ship', {})] });
  docK.meta = { ...(docK.meta || {}), baseIds: [docK.layers[0].id] };
  const sheetK = PIPE.changeSheet(docK);
  t.check('a layer that was not there when the picture took the table reads "added"', sheetK.length === 1 && sheetK[0].name === 'Ship' && sheetK[0].what === 'added' && /added by hand[^\n]*Ship/.test(PIPE.rebuildPrompt(docK, '')), [sheetK, PIPE.rebuildPrompt(docK, '').split('\n').slice(2)], 'Ship: added');
  // tidy names (PLAN.md E)
  const table = [
    ['A flat paper-cut illustration: a lighthouse', 'A flat paper-cut illustration'], ['red boat', 'Red boat'], ['A cat, sitting on the', 'A cat'],
    ['Sun.', 'Sun'], ['', 'Picture'], ['סירה אדומה בים', 'סירה אדומה בים'],
  ];
  const named = table.map(([inp]) => PIPE.nameFromPrompt(inp));
  t.check('nameFromPrompt: the table of PLAN.md E', table.every(([, w], i) => named[i] === w), named, table.map(([, w]) => w));
  const p = PIPE.isolatePrompt({ name: 'Sun', description: 'orange disc' }, KEYS.magenta);
  t.check('isolate prompt text', p.includes('Keep only one thing: Sun (orange disc).') && p.includes('one flat, even pure magenta colour (#FF00FF): no shadows'), p, 'per NB3.md §3.2');
  t.check('alpha prompt text', PIPE.alphaPrompt({ name: 'Sun', description: 'orange disc' }).includes('stands isolated on a fully transparent background'), 'missing', 'transparent background line');
  t.check('plate prompt text', PIPE.platePrompt(PARTS).includes('Remove these things completely: Star (yellow star, bottom right); House (brick house with a dark roof, left); Sun (orange sun disc, top right).'), PIPE.platePrompt(PARTS), 'semicolon list');
  t.info(JSON.stringify(got) + '\n---\n' + pr);
}

// ---- 12. split with the stub

function analyseProgress(events, n) {
  const subjects = [...Array(n).keys(), 'background'];
  const by = new Map(subjects.map((s) => [s, []]));
  const states = events.filter((e) => e.state);
  states.forEach((e) => { if (by.has(e.part)) by.get(e.part).push(e.state); });
  const firstWaiting = states.slice(0, n + 1).map((e) => e.part);
  const wait = states.slice(0, n + 1).every((e) => e.state === 'waiting') && JSON.stringify(firstWaiting) === JSON.stringify(subjects);
  const working = states.filter((e) => e.state === 'working' && e.part !== 'background').map((e) => e.part);
  const ascending = working.every((p, i) => i === 0 || p > working[i - 1]);
  const lines = subjects.map((s) => by.get(s));
  const wellFormed = lines.every((l) => l.length >= 2 && l[0] === 'waiting' && l[1] === 'working' && (l.length === 2 || (l.length === 3 && (l[2] === 'done' || l[2] === 'failed' || l[2] === 'stopped'))));
  return { wait, ascending, wellFormed, by, working };
}

function boxOk(layer, name, sc, tol = 3) {
  const b = BOXES[name];
  return edgeDiff(layer.box, { x: b.x + sc.ox, y: b.y + sc.oy, w: b.w, h: b.h });
}

async function runSplit(mode, { sc = { w: 800, h: 600, ox: 0, oy: 0 }, parts = PARTS, fail = {}, signalAt = null, cutout = 'auto', stub = {}, only = null } = {}) {
  STUB.mode = mode;
  STUB.log = [];
  STUB.charged = 0;
  STUB.scene = sc;
  STUB.failTimes = Object.fromEntries(Object.entries(fail).map(([k, v]) => [k, typeof v === 'object' ? { ...v } : { left: v }]));
  Object.assign(STUB, { fatalFrom: null, fatalCutoutsFrom: null, fatalStatus: 402, picCalls: 0, cutoutCalls: 0, plateFail: 0 }, stub);
  const picture = sceneCanvas(sc);
  const events = [];
  const ctl = new AbortController();
  let abortedAt = null;
  const onProgress = (e) => {
    events.push(e);
    if (signalAt && e.state === signalAt && abortedAt === null) { abortedAt = performance.now(); ctl.abort(); }
  };
  let res = null;
  let error = null;
  try {
    res = await PIPE.splitPicture(picture, { w: sc.w, h: sc.h }, { parts, size: '1K', cutout, onProgress, signal: ctl.signal, ...(only ? { only } : {}) });
  } catch (e) { error = e; }
  Object.assign(STUB, { fatalFrom: null, fatalCutoutsFrom: null, plateFail: 0, failTimes: {} });
  return { res, error, events, picture, abortedAt, log: STUB.log.slice(), charged: STUB.charged, sc };
}

function describeRun(r) {
  const calls = r.log.length;
  return `${calls} calls, ${r.charged} charged`;
}

async function test12(t) {
  // A: a model that gives real alpha
  const A = await runSplit('alpha');
  t.check('A alpha: resolves', !A.error && A.res, A.error && A.error.message, 'a result');
  const ra = A.res;
  t.check('A alpha: mode alpha, 4 layers in the right order', ra.mode === 'alpha' && JSON.stringify(ra.layers.map((l) => l.name)) === JSON.stringify(['Background', 'Sun', 'House', 'Star']), [ra.mode, ra.layers.map((l) => l.name)], ['alpha', ['Background', 'Sun', 'House', 'Star']]);
  t.check('A alpha: kinds and lock', JSON.stringify(ra.layers.map((l) => [l.kind, l.locked])) === JSON.stringify([['background', true], ['cutout', false], ['cutout', false], ['cutout', false]]), ra.layers.map((l) => [l.kind, l.locked]), 'background locked first');
  const aDiffs = ['Sun', 'House', 'Star'].map((n) => boxOk(ra.layers.find((l) => l.name === n), n, A.sc));
  t.check('A alpha: boxes within 3 px', aDiffs.every((d) => d <= 3), aDiffs.map(f1), '<= 3');
  t.check('A alpha: background box is the whole frame', JSON.stringify(ra.layers[0].box) === JSON.stringify({ x: 0, y: 0, w: 800, h: 600 }), ra.layers[0].box, { x: 0, y: 0, w: 800, h: 600 });
  t.check('A alpha: cost summed (4 charged calls)', near(ra.cost, 4 * 0.045, 1e-9) && ra.failed.length === 0, [ra.cost, ra.failed], [0.18, []]);
  t.check('A alpha: calls were 3 cut-outs asking for transparency + 1 plate', A.log.filter((r) => r.purpose === 'cutout' && r.background === 'transparent').length === 3 && A.log.filter((r) => r.purpose === 'plate').length === 1 && A.log.length === 4, A.log.map((r) => [r.purpose, r.background]), '3 transparent cut-outs + plate');
  t.check('A alpha: every layer hydrated', ra.layers.every((l) => l.bitmap && l.alphaMask && l.thumb && l.src.type === 'bitmap' && l.src.dataURL.startsWith('data:image/')), 'missing', 'bitmap, mask, thumb, dataURL');
  t.check('A alpha: cut-outs carry real alpha and are tight to their box', ra.layers.slice(1).every((l) => hasRealAlpha(l.bitmap) && l.bitmap.width <= 1024), ra.layers.slice(1).map((l) => [l.bitmap.width, l.bitmap.height]), 'real alpha');
  const pa = analyseProgress(A.events, 3);
  t.check('A alpha: progress events in order', pa.wait && pa.ascending && pa.wellFormed, [...pa.by.entries()].map(([k, v]) => `${k}:${v.join('>')}`), 'waiting > working > done for each, parts started nearest first');
  t.check('A alpha: the pictures sent were data URLs at the right aspect', A.log.every((r) => r.aspect === '4:3' && r.sentW === 800 && r.sentH === 600), A.log.map((r) => [r.aspect, r.sentW, r.sentH]), '4:3, 800x600');
  t.info(`A (stub gives real alpha): ${describeRun(A)}, cost ${f3(ra.cost)}, box errors ${aDiffs.map(f1).join('/')}`);

  // B: the server answers 422 to background
  const B = await runSplit('422');
  const rb = B.res;
  t.check('B 422: resolves in key mode', !B.error && rb && rb.mode === 'key', B.error && B.error.message, 'mode key');
  t.check('B 422: layers in order', JSON.stringify(rb.layers.map((l) => l.name)) === JSON.stringify(['Background', 'Sun', 'House', 'Star']), rb.layers.map((l) => l.name), 'Background Sun House Star');
  const bDiffs = ['Sun', 'House', 'Star'].map((n) => boxOk(rb.layers.find((l) => l.name === n), n, B.sc));
  t.check('B 422: boxes within 3 px', bDiffs.every((d) => d <= 3), bDiffs.map(f1), '<= 3');
  // 14 Dec (NB3.md §3.2 item 9): one probe settles the mode before the other parts start, so one call is refused, not three
  t.check('B 422: one refused probe, then 3 key cut-outs and 1 plate (5 calls; it was 7)', B.log.filter((r) => r.status === 422).length === 1 && B.log.filter((r) => r.background === null && r.purpose === 'cutout').length === 3 && B.log.length === 5, B.log.map((r) => [r.purpose, r.background, r.status]), '1x422, 3 key cut-outs, 1 plate');
  t.check('B 422: refused calls cost nothing, cost = charged calls', near(rb.cost, B.charged * 0.045, 1e-9) && B.charged === 4, [rb.cost, B.charged], [0.18, 4]);
  t.check('B 422: the key was chosen from the picture (magenta: the scene has blue sky and green ground)', B.log.filter((r) => r.key).every((r) => r.key === '#FF00FF'), B.log.filter((r) => r.key).map((r) => r.key), '#FF00FF');
  t.check('B 422: key-mode cut-outs got despilled and cleaned (no magenta rim)', rb.layers.slice(1).every((l) => rimScore(l.bitmap, KEYS.magenta) > 60), rb.layers.slice(1).map((l) => f1(rimScore(l.bitmap, KEYS.magenta))), 'edge chroma distance > 60');
  t.info(`B (server says 422): ${describeRun(B)}, cost ${f3(rb.cost)}, box errors ${bDiffs.map(f1).join('/')}`);

  // C: a model that ignores transparency and paints white
  const C = await runSplit('opaque');
  const rc = C.res;
  t.check('C ignores transparency: falls back to key, 4 layers', !C.error && rc.mode === 'key' && rc.layers.length === 4, C.error && C.error.message, 'mode key, 4 layers');
  t.check('C: 1 wasted alpha probe charged, then 3 key calls and the plate (5 charged; it was 7)', C.charged === 5 && C.log.length === 5 && near(rc.cost, 5 * 0.045, 1e-9), [C.charged, C.log.length, rc.cost], [5, 5, 0.225]);
  const cDiffs = ['Sun', 'House', 'Star'].map((n) => boxOk(rc.layers.find((l) => l.name === n), n, C.sc));
  t.check('C: boxes within 3 px', cDiffs.every((d) => d <= 3), cDiffs.map(f1), '<= 3');
  t.info(`C (model ignores transparency): ${describeRun(C)}, cost ${f3(rc.cost)}, box errors ${cDiffs.map(f1).join('/')}`);

  // D: one forced failure, retried once; then a part that fails twice
  const D = await runSplit('alpha', { fail: { House: 1 } });
  const houseCalls = D.log.filter((r) => r.part === 'House');
  t.check('D: forced failure retried once and succeeded', !D.error && D.res.layers.length === 4 && D.res.failed.length === 0 && houseCalls.length === 2, [D.error && D.error.message, houseCalls.length], '4 layers, House asked twice');
  t.check('D: that part never reported failed', !D.events.some((e) => e.state === 'failed'), D.events.filter((e) => e.state === 'failed'), 'none');
  t.check('D: the refused try cost nothing', near(D.res.cost, 4 * 0.045, 1e-9), D.res.cost, 0.18);
  const D2 = await runSplit('alpha', { fail: { House: 2 } });
  t.check('D2: fails twice -> reported failed, the rest still resolves', !D2.error && D2.res.layers.length === 3 && JSON.stringify(D2.res.failed) === JSON.stringify(['House']) && D2.events.some((e) => e.part === 1 && e.state === 'failed' && /stub failure/.test(e.error || '')), [D2.error && D2.error.message, D2.res && D2.res.failed], 'failed [House], 3 layers');
  const allFail = await runSplit('alpha', { fail: { Star: 2, House: 2, Sun: 2 } });
  t.check('D3: every part failed -> spent reported, then the sentence', allFail.error && allFail.error.message === 'Nano Banana 3 could not cut the parts out. Try again, or describe them differently.' && allFail.events.some((e) => typeof e.spent === 'number') && allFail.events[allFail.events.length - 1].spent !== undefined, [allFail.error && allFail.error.message, allFail.events.slice(-1)], 'sentence + {spent}');

  // E: abort
  const six = [...PARTS, { name: 'Extra 1', description: 'a small square' }, { name: 'Extra 2', description: 'a small square' }, { name: 'Extra 3', description: 'a small square' }];
  const E = await runSplit('alpha', { parts: six, signalAt: 'done' });
  const spentEvent = E.events.filter((e) => typeof e.spent === 'number');
  t.check('E abort: rejects with Stopped.', E.error && E.error.message === 'Stopped.', E.error && E.error.message, 'Stopped.');
  t.check('E abort: no new call after the stop', E.abortedAt !== null && E.log.every((r) => r.t <= E.abortedAt), E.log.map((r) => f1(r.t - E.abortedAt)), 'all <= 0');
  t.check('E abort: the money already spent is reported first, once', spentEvent.length === 1 && near(spentEvent[0].spent, E.charged * 0.045, 1e-9) && E.events[E.events.length - 1] === spentEvent[0], [spentEvent, E.charged], 'one {spent} event, last');
  t.check('E abort: parts 4 to 6 never started', E.log.length <= 4 && E.log.length < 3 + 3 + 1, E.log.length, '<= 4');
  t.info(`E (abort at the first done): ${E.log.length} calls were sent, spent ${spentEvent.length ? f3(spentEvent[0].spent) : 'none'} before 'Stopped.'`);

  // F: a picture whose shape is not a supported aspect: padded to 3:2 and the margins cropped off
  const sc = { w: 1000, h: 640, ox: 100, oy: 20 };
  const F = await runSplit('alpha', { sc });
  const rf = F.res;
  t.check('F padded: resolves with 4 layers', !F.error && rf.layers.length === 4, F.error && F.error.message, 4);
  t.check('F padded: the picture was sent on white paper of ratio 3:2', F.log.every((r) => r.aspect === '3:2' && near(r.sentW / r.sentH, 1.5, 0.01) && r.sentW === 1000), F.log.map((r) => [r.aspect, r.sentW, r.sentH]), '3:2, 1000 x 667');
  const fDiffs = ['Sun', 'House', 'Star'].map((n) => boxOk(rf.layers.find((l) => l.name === n), n, sc));
  t.check('F padded: boxes within 3 px of the known geometry (margins cropped off the answers)', fDiffs.every((d) => d <= 3), fDiffs.map(f1), '<= 3');
  const F2 = await runSplit('422', { sc });
  const fDiffs2 = F2.res ? ['Sun', 'House', 'Star'].map((n) => boxOk(F2.res.layers.find((l) => l.name === n), n, sc)) : [99];
  t.check('F2 padded, key mode: boxes within 3 px', !F2.error && fDiffs2.every((d) => d <= 3), [F2.error && F2.error.message, fDiffs2.map(f1)], '<= 3');
  t.check('F padded: the plate has the frame ratio, not the padded one', rf.layers[0].bitmap.width / rf.layers[0].bitmap.height > 1.5 && near(rf.layers[0].bitmap.width / rf.layers[0].bitmap.height, 1000 / 640, 0.02), rf.layers[0].bitmap.width / rf.layers[0].bitmap.height, 1.5625);
  t.info(`F (1000x640, padded to 3:2): box errors ${fDiffs.map(f1).join('/')} alpha, ${fDiffs2.map(f1).join('/')} key`);

  S.splitA = A;
  S.splitB = B;
  S.splitC = C;
  for (const [label, run] of [['A alpha', A], ['B key (422)', B], ['C key (opaque)', C]]) {
    t.card.shot(compose(makeDoc({ name: label, frame: { w: 800, h: 600 }, layers: run.res.layers }), 0.25), label + ' composed', { w: 150 });
    run.res.layers.slice(1).forEach((l) => t.card.shot(l.thumb, l.name, { w: 70 }));
  }
}

// ---- 19. a split never throws away paid work (14 Dec, PLAN.md H and I; NB3.md §3.2 items 9–13)

const lastState = (events, part) => { const l = events.filter((e) => e.part === part && e.state); return l.length ? l[l.length - 1].state : null; };
const pixelAt = (c, x, y) => Array.from(R.context2d(c).getImageData(x, y, 1, 1).data);

async function test19(t) {
  const names = (r) => (r.res ? r.res.layers.map((l) => l.name) : null);
  const tally = (r) => `${r.log.length} calls (${r.log.map((q) => q.purpose[0] + (q.part ? ':' + q.part : '') + ':' + q.status).join(' ')})`;

  // 1. transparency ignored, 3 parts: 5 calls, not 7
  const O = await runSplit('opaque');
  t.check('transparency ignored, 3 parts: 5 calls (one alpha probe, 3 key cut-outs, the plate)', !O.error && O.log.length === 5 && O.log.filter((q) => q.background === 'transparent').length === 1 && O.res.mode === 'key' && O.res.layers.length === 4, [O.error && O.error.message, tally(O)], 5);

  // 2. a 402 after two finished cut-outs: resolves with what was made
  const P = await runSplit('alpha', { stub: { fatalCutoutsFrom: 2 } });
  const lost = P.res ? PARTS.findIndex((p) => P.res.failed.includes(p.name)) : -1;
  t.check('402 after two cut-outs: resolves with the background and the 2 cut-outs', !P.error && P.res && P.res.layers.length === 3 && P.res.layers[0].name === 'Background' && P.res.failed.length === 1 && !P.res.plateFailed, [P.error && P.error.message, names(P), P.res && P.res.failed], 'Background + 2 cut-outs, 1 failed');
  t.check('402 after two cut-outs: `stopped` holds the 402 sentence', P.res && P.res.stopped === FATAL_SENTENCE[402], P.res && P.res.stopped, FATAL_SENTENCE[402]);
  t.check('402 after two cut-outs: the unfinished part\'s last event is stopped', lost >= 0 && lastState(P.events, lost) === 'stopped', lost >= 0 ? P.events.filter((e) => e.part === lost).map((e) => e.state) : 'no failed part', 'stopped');
  t.check('402 after two cut-outs: the cost is the 3 charged calls (2 cut-outs, the plate)', P.res && P.charged === 3 && near(P.res.cost, 3 * 0.045, 1e-9), [P.charged, P.res && P.res.cost], [3, 0.135]);
  t.check('402 after two cut-outs: nothing is asked after the 402', P.log.filter((q) => q.status === 402).length === 1 && P.log.length === 4, tally(P), '4 calls, one 402');

  // 3. a 402 on the very first call: rejects, as before
  const F = await runSplit('alpha', { stub: { fatalFrom: 0 } });
  t.check('402 on the very first call: rejects with the 402 sentence and reports the spend', F.error && F.error.status === 402 && F.error.message === FATAL_SENTENCE[402] && F.events.some((e) => typeof e.spent === 'number'), [F.error && F.error.status, F.error && F.error.message], [402, FATAL_SENTENCE[402]]);
  t.check('402 on the very first call: at most the two calls already in flight were sent', F.log.length <= 2 && F.charged === 0, tally(F), '<= 2 calls, 0 charged');

  // 4. a 429 on one part twice: that part failed, the others in the layers
  const Q = await runSplit('alpha', { fail: { House: { left: 2, status: 429 } } });
  t.check('429 twice on House: resolves, House failed, the others in the layers', !Q.error && JSON.stringify(Q.res.failed) === JSON.stringify(['House']) && JSON.stringify(names(Q)) === JSON.stringify(['Background', 'Sun', 'Star']) && Q.res.stopped === null, [Q.error && Q.error.message, names(Q), Q.res && Q.res.failed], 'Background Sun Star, failed [House]');
  t.check('429 twice on House: its last event is failed with the 429 sentence', lastState(Q.events, 1) === 'failed' && Q.events.some((e) => e.part === 1 && e.state === 'failed' && /429/.test(e.error || '')), Q.events.filter((e) => e.part === 1), 'failed (429)');
  t.check('429 twice on House: 5 calls (the plate, Star, Sun, House twice)', Q.log.length === 5 && Q.log.filter((q) => q.part === 'House').length === 2, tally(Q), 5);

  // 5. the plate fails twice: plateFailed, and the background is the original picture
  const W = await runSplit('alpha', { stub: { plateFail: 2 } });
  const bg = W.res && W.res.layers[0];
  const star = bg ? pixelAt(bg.bitmap, Math.round(600 * bg.bitmap.width / 800), Math.round(430 * bg.bitmap.height / 600)) : null;
  t.check('plate fails twice: resolves with plateFailed and every cut-out', !W.error && W.res.plateFailed === true && W.res.failed.length === 0 && W.res.layers.length === 4 && W.res.pieces.plate === null, [W.error && W.error.message, W.res && W.res.plateFailed, names(W)], 'plateFailed, 4 layers');
  t.check('plate fails twice: the background is the original picture (the star is still painted in it)', star && star[0] > 200 && star[1] > 150 && star[2] < 120, star, 'the star\'s yellow');
  t.check('plate fails twice: background\'s last event is failed; 2 plate calls', lastState(W.events, 'background') === 'failed' && W.log.filter((q) => q.purpose === 'plate').length === 2, [lastState(W.events, 'background'), tally(W)], 'failed, 2 plate calls');

  // 6. every part fails: the old sentence; the user's Stop: Stopped. (also test 12 D3 and E)
  const X = await runSplit('alpha', { fail: { Star: 2, House: 2, Sun: 2 } });
  t.check('every part fails: rejects with the old sentence', X.error && X.error.message === 'Nano Banana 3 could not cut the parts out. Try again, or describe them differently.', X.error && X.error.message, 'the old sentence');
  const S2 = await runSplit('alpha', { signalAt: 'working' });
  t.check('the user\'s Stop: rejects "Stopped." with no status', S2.error && S2.error.message === 'Stopped.' && S2.error.status === undefined, S2.error && [S2.error.message, S2.error.status], 'Stopped.');

  // 7. `only` (PLAN.md I): ask again for just the failed pieces
  const R1 = await runSplit('alpha', { only: { parts: [1], plate: false } });
  t.check('only part 1: exactly 1 call, for House, and it comes back alone', !R1.error && R1.log.length === 1 && R1.log[0].part === 'House' && R1.res.layers.length === 1 && R1.res.layers[0].name === 'House' && R1.res.pieces.cuts[1] && !R1.res.pieces.cuts[0] && R1.res.pieces.plate === null, [R1.error && R1.error.message, tally(R1), names(R1)], '1 call, [House]');
  const R2 = await runSplit('alpha', { only: { parts: [], plate: true } });
  t.check('only the plate: exactly 1 call, a plate, no cut-outs', !R2.error && R2.log.length === 1 && R2.log[0].purpose === 'plate' && R2.res.pieces.plate && R2.res.layers.length === 0 && !R2.res.plateFailed, [R2.error && R2.error.message, tally(R2)], '1 plate call');
  const R3 = await runSplit('alpha', { only: { parts: [], plate: false } });
  t.check('only nothing: "Nothing to try again." and no call', R3.error && R3.error.message === 'Nothing to try again.' && R3.log.length === 0, [R3.error && R3.error.message, R3.log.length], 'Nothing to try again.');
  t.info(['opaque ' + tally(O), '402 ' + tally(P), '429 ' + tally(Q), 'plate ' + tally(W)].join(' | '));
}

// How far from the key colour the soft edge pixels of a cut-out are, on average.
// Step 8 fixes (QA-B2 and QA-A): a call answered and then stopped is still counted; an imported transform keeps only numbers.
async function test20(t) {
  const realFetch = window.fetch;
  const c = document.createElement('canvas');
  c.width = 40; c.height = 30;
  c.getContext('2d').fillRect(0, 0, 40, 30);
  const png = c.toDataURL('image/png');
  // an answer that arrives, then the user's Stop lands while it is read
  const answerThenStop = (ctrl) => async () => ({ ok: true, status: 200, json: async () => { ctrl.abort(); return { image: png, mediaType: 'image/png', cost: 0.05 }; } });
  try {
    const c1 = new AbortController();
    window.fetch = answerThenStop(c1);
    let e1 = null;
    try { await API.requestImage({ prompt: 'x', aspect: '4:3', signal: c1.signal }); } catch (e) { e1 = e; }
    t.check('Stop while a paid answer is read: rejects "Stopped." with no status and carries the cost', e1 && e1.message === 'Stopped.' && e1.status === undefined && e1.cost === 0.05, e1 && [e1.message, e1.status, e1.cost], ['Stopped.', undefined, 0.05]);
    const c2 = new AbortController();
    window.fetch = answerThenStop(c2);
    let e2 = null;
    try { await PIPE.generateDoc({ prompt: 'A red house', aspect: '4:3', signal: c2.signal }); } catch (e) { e2 = e; }
    t.check('generateDoc stopped after its answer came: the cost reaches the caller', e2 && e2.message === 'Stopped.' && e2.cost === 0.05, e2 && [e2.message, e2.cost], ['Stopped.', 0.05]);
    const c3 = new AbortController();
    c3.abort();
    window.fetch = answerThenStop(new AbortController());
    let e3 = null;
    try { await API.requestImage({ prompt: 'x', aspect: '4:3', signal: c3.signal }); } catch (e) { e3 = e; }
    t.check('Stop before the call: rejects "Stopped." with no cost (nothing was asked)', e3 && e3.message === 'Stopped.' && e3.cost === undefined, e3 && [e3.message, e3.cost], ['Stopped.', undefined]);
  } finally {
    window.fetch = realFetch;
  }
  const obj = JSON.parse(projectText(makeDoc({ name: 'T', frame: { w: 40, h: 30 }, layers: [makeLayer({ name: 'a', box: { x: 0, y: 0, w: 40, h: 30 }, src: { type: 'bitmap', dataURL: png } })] })));
  obj.layers[0].t = { x: null, y: 'abc', z: 5, rz: 1e400, sx: 2 };
  const doc = await docFromProjectText(JSON.stringify(obj));
  const tt = doc.layers[0].t;
  t.check('a project transform with null, text and an overflow keeps only the numbers; the rest fall back to the defaults', tt.x === T0.x && tt.y === T0.y && tt.z === 5 && tt.rz === T0.rz && tt.sx === 2 && Object.values(tt).every(Number.isFinite), tt, { x: T0.x, y: T0.y, z: 5, rz: T0.rz, sx: 2 });
}

function rimScore(canvas, key) {
  const { width: w, height: h } = canvas;
  const d = R.context2d(canvas).getImageData(0, 0, w, h).data;
  let n = 0;
  let sum = 0;
  for (let i = 0; i < w * h; i++) {
    const a = d[i * 4 + 3];
    if (a > 40 && a < 250) { n++; sum += chromaDist(d[i * 4], d[i * 4 + 1], d[i * 4 + 2], key.rgb); }
  }
  return n ? sum / n : Infinity;
}

// ---- 13. session

async function test13(t) {
  const doc = S.svgDoc;
  const view = { stretch: 0.4, arrangement: 'depth', rot: { x: -14, y: -38, z: 0 }, zoom: 1.2, pan: { x: 3, y: -4 }, fov: 30, spin: false, showSheets: true, showLabels: true, stageTheme: 'light' };
  await saveSession(doc, view, 'test-session');
  const back = await loadSession('test-session');
  t.check('loads something', back && back.doc, back, 'a session');
  t.check('document equal (serialized)', JSON.stringify(serializeDoc(back.doc)) === JSON.stringify(serializeDoc(doc)), 'differ', 'equal');
  t.check('view equal', JSON.stringify(back.view) === JSON.stringify(view), back.view, view);
  t.check('layers come back hydrated', back.doc.layers.every((l) => l.bitmap && l.alphaMask && l.thumb), 'missing', 'bitmap, mask, thumb');
  t.check('meta.source kept', back.doc.meta.source === doc.meta.source, back.doc.meta.source, doc.meta.source);
  // slots stay apart
  await saveSession(S.imgDoc, { stretch: 0 }, 'test-previous');
  const prev = await loadSession('test-previous');
  const again = await loadSession('test-session');
  t.check('slots stay apart', prev.doc.layers.length === S.imgDoc.layers.length && again.doc.layers.length === doc.layers.length, [prev.doc.layers.length, again.doc.layers.length], [S.imgDoc.layers.length, doc.layers.length]);
  // corrupted records
  const db = await new Promise((res, rej) => { const r = indexedDB.open('nb3-studio'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const put = (key, value) => new Promise((res, rej) => { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(value, key); tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
  await put('test-bad-1', 'not an object at all');
  await put('test-bad-2', { doc: { app: 'nb3-studio', version: 2, name: 'x', frame: { w: 10, h: 10 }, layers: 'junk' }, view: {} });
  await put('test-bad-3', { doc: { app: 'nb3-studio', version: 2, name: 'x', frame: { w: 10, h: 10 }, layers: [{ name: 'broken', box: { x: 0, y: 0, w: 5, h: 5 }, src: { type: 'bitmap', dataURL: 'data:image/png;base64,AAAA' } }] }, view: {} });
  await put('test-bad-4', { doc: null });
  await put('test-bad-5', { doc: { app: 'someone-else', layers: [] } });
  let threw = false;
  const outs = [];
  for (const k of ['test-bad-1', 'test-bad-2', 'test-bad-3', 'test-bad-4', 'test-bad-5', 'test-missing']) {
    try { outs.push(await loadSession(k)); } catch { threw = true; }
  }
  db.close();
  t.check('corrupted or missing records give null, never a throw', !threw && outs.every((o) => o === null), [threw, outs], [false, 'all null']);
  await clearSession('test-session');
  t.check('clearSession forgets the slot', (await loadSession('test-session')) === null, 'still there', null);
  await clearSession('test-previous');
  await clearSession('test-bad-1');
}

// ---- extras (mine)

async function test14(t) {
  const W = 120;
  const H = 120;
  const c = mk(W, H);
  const x = R.context2d(c);
  const id = x.createImageData(W, H);
  const key = [0, 255, 0];
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const r = Math.hypot(i - 60, j - 60);
      const p = (j * W + i) * 4;
      if (r <= 40) { id.data.set([250, 250, 250, 255], p); }
      else if (r <= 42) { id.data.set([60, 200, 60, 80], p); }       // thin, green-tinted edge
      else if (r <= 43) { id.data.set([120, 220, 120, 215], p); }    // nearly solid, slightly tinted
      else if (r > 52 && r <= 54) { id.data.set([60, 200, 60, 90], p); }   // far from the disc: left alone
    }
  }
  x.putImageData(id, 0, 0);
  const before = x.getImageData(0, 0, W, H).data.slice();
  R.bleedEdges(c, 4);
  const after = x.getImageData(0, 0, W, H).data;
  let thin = 0; let thinClean = 0; let high = 0; let highChanged = 0; let far = 0; let farChanged = 0; let alphaChanged = 0;
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const r = Math.hypot(i - 60, j - 60);
      const p = (j * W + i) * 4;
      if (before[p + 3] !== after[p + 3]) alphaChanged++;
      if (r > 40 && r <= 42) { thin++; if (after[p] > 225 && after[p + 1] > 225 && after[p + 2] > 225) thinClean++; }
      if (r > 42 && r <= 43) { high++; if (Math.abs(after[p] - before[p]) > 40) highChanged++; }
      if (r > 52 && r <= 54) { far++; if (after[p] !== before[p] || after[p + 1] !== before[p + 1]) farChanged++; }
    }
  }
  t.check('alpha is never changed', alphaChanged === 0, alphaChanged, 0);
  t.check('thin tinted edge takes the interior colour', thinClean >= thin * 0.95, `${thinClean}/${thin}`, '>= 95%');
  t.check('nearly solid edge pixels keep most of their own colour', highChanged < high * 0.2, `${highChanged}/${high}`, '< 20% changed by more than 40 levels');
  t.check('pixels far from any solid pixel are left alone', farChanged === 0, `${farChanged}/${far}`, 0);
  const wholeSolid = mk(40, 40, (q) => { q.fillStyle = '#c33'; q.fillRect(0, 0, 40, 40); });
  R.bleedEdges(wholeSolid, 4);
  t.check('a fully solid picture is untouched', JSON.stringify(Array.from(R.context2d(wholeSolid).getImageData(5, 5, 1, 1).data)) === '[204,51,51,255]', 'changed', '[204,51,51,255]');
  // what a 2D canvas keeps under alpha 0 (the reason the function acts on partly transparent pixels only)
  const probe = mk(1, 1);
  const pid = R.context2d(probe).createImageData(1, 1);
  pid.data.set([255, 0, 0, 0]);
  R.context2d(probe).putImageData(pid, 0, 0);
  const kept = Array.from(R.context2d(probe).getImageData(0, 0, 1, 1).data);
  t.info(`a 2D canvas keeps rgba(255,0,0,0) as [${kept}]: colour under alpha 0 cannot be stored`);
  t.check('probe: colour under alpha 0 is lost by the canvas (documented limit)', kept.join() === '0,0,0,0', kept, [0, 0, 0, 0]);
  const img0 = mk(W, H);
  R.context2d(img0).putImageData(new ImageData(new Uint8ClampedArray(before), W, H), 0, 0);
  const zoomOn = (src, bg) => mk(W * 4, H * 4, (q) => {
    q.fillStyle = bg; q.fillRect(0, 0, W * 4, H * 4);
    q.imageSmoothingEnabled = false;
    q.drawImage(src, 20, 20, 50, 50, 0, 0, W * 4, H * 4);
  });
  t.card.shot(zoomOn(img0, '#1c1c1c'), 'before, 8x on dark (green-tinted edge ring)', { raw: true });
  t.card.shot(zoomOn(c, '#1c1c1c'), 'after bleed, 8x on dark', { raw: true });
}

async function test15(t) {
  const N = 2048;
  const plate = mk(N, N, (x) => {
    x.fillStyle = '#00ff00'; x.fillRect(0, 0, N, N);
    x.fillStyle = '#d9482b'; x.beginPath(); x.arc(1024, 1024, 700, 0, Math.PI * 2); x.arc(1024, 1024, 300, 0, Math.PI * 2, true); x.fill('evenodd');
    x.fillStyle = '#f4efe6'; x.fillRect(300, 300, 400, 400);
  });
  const src = await R.canvasFromDataURL(plate.toDataURL('image/jpeg', 0.85));
  keyOut(mk(64, 64), KEYS.green);   // warm up the code
  const times = [];
  for (let i = 0; i < 3; i++) {
    const t0 = performance.now();
    keyOut(src, KEYS.green);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  S.keyMs = times;
  t.check('2048 x 2048 keys in under 1.5 s (median of 3)', times[1] < 1500, f1(times[1]) + ' ms', '< 1500 ms');
  t.info(`keyOut 2048x2048: ${times.map(f1).join(' / ')} ms (sorted of 3 runs)`);
  // harsher plates: 60,000 small random specks on the key (every one is a region to test and clear),
  // and colour noise over the whole frame (one giant region, nothing to key out)
  let seed = 12345;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const specks = mk(N, N, (x) => {
    x.fillStyle = '#00ff00'; x.fillRect(0, 0, N, N);
    for (let i = 0; i < 60000; i++) {
      x.fillStyle = `rgb(${(rnd() * 255) | 0},${(rnd() * 255) | 0},${(rnd() * 255) | 0})`;
      x.fillRect((rnd() * N) | 0, (rnd() * N) | 0, 1 + ((rnd() * 3) | 0), 1 + ((rnd() * 3) | 0));
    }
  });
  const noise = mk(N, N);
  const nid = R.context2d(noise).createImageData(N, N);
  for (let i = 0; i < nid.data.length; i += 4) { nid.data[i] = (rnd() * 256) | 0; nid.data[i + 1] = (rnd() * 256) | 0; nid.data[i + 2] = (rnd() * 256) | 0; nid.data[i + 3] = 255; }
  R.context2d(noise).putImageData(nid, 0, 0);
  for (const [label, plate2] of [['60,000 specks', specks], ['full-frame noise', noise]]) {
    const ts = [];
    for (let i = 0; i < 3; i++) { const t0 = performance.now(); keyOut(plate2, KEYS.green); ts.push(performance.now() - t0); }
    ts.sort((a, b) => a - b);
    t.check(`${label}: 2048 x 2048 keys in under 1.5 s (median of 3)`, ts[1] < 1500, f1(ts[1]) + ' ms', '< 1500 ms');
    t.info(`keyOut 2048x2048 on ${label}: ${ts.map(f1).join(' / ')} ms`);
    S.keyWorst = Math.max(S.keyWorst || 0, ts[1]);
  }
  const cut = keyOut(src, KEYS.green);
  const box = R.alphaBox(cut, 16);
  const t1 = performance.now();
  R.bleedEdges(R.cropCanvas(cut, box), 4);
  const bleedMs = performance.now() - t1;
  t.info(`crop + bleedEdges on the ${box.w}x${box.h} cut-out: ${f1(bleedMs)} ms`);
  t.check('bleedEdges on a 2K cut-out stays under 1 s', bleedMs < 1000, f1(bleedMs), '< 1000 ms');
  const t2 = performance.now();
  R.makeAlphaMask(cut);
  R.makeThumb(cut);
  t.info(`alpha mask + thumb of a 2048 canvas: ${f1(performance.now() - t2)} ms`);
}

async function test16(t) {
  const sc = { w: 800, h: 600, ox: 0, oy: 0 };
  STUB.scene = sc; STUB.mode = 'alpha'; STUB.log = []; STUB.failTimes = {};
  const status = await API.getStatus();
  t.check('getStatus shape', status.openrouter === true && status.gemini === false && status.ffmpeg === true && typeof status.imageModel === 'string', status, 'booleans and model names');
  const log = await API.requestLog(5);
  t.check('requestLog shape', Array.isArray(log.entries) && log.entries[0].what === 'Picture' && log.total === 0.045, log, 'entries + total');
  const layered = await API.requestSvgLayers({ prompt: 'a lighthouse', aspect: '1:1', size: '1K' });
  t.check('requestSvgLayers shape', typeof layered.svg === 'string' && layered.svg.startsWith('<svg') && near(layered.cost, 0.05, 1e-9), layered, 'svg + cost');
  const det = await PIPE.detectParts(sceneCanvas(sc));
  t.check('detectParts: parts, background, cost', det.parts.length === 3 && det.parts[0].name === 'Star' && typeof det.background === 'string' && near(det.cost, 0.0021, 1e-9), det, '3 parts, cost 0.0021');
  STUB.detectParts = [{ name: 'red sailboat', description: 'a boat' }, { name: 'cloud', description: 'left' }, { name: '  cloud ', description: 'right' }];
  const det2 = await PIPE.detectParts(sceneCanvas(sc));
  STUB.detectParts = null;
  t.check('detectParts tidies the names (PLAN.md E): Red sailboat, Cloud, Cloud 2, descriptions kept', JSON.stringify(det2.parts.map((p) => p.name)) === JSON.stringify(['Red sailboat', 'Cloud', 'Cloud 2']) && det2.parts[2].description === 'right', det2.parts, ['Red sailboat', 'Cloud', 'Cloud 2']);
  const gen = await PIPE.generateDoc({ prompt: 'A small harbour town at dusk, cut paper style, warm light', aspect: '3:2', size: '1K' });
  // 14 Dec (PLAN.md E): the name is nameFromPrompt — the words before the first comma, not the first five words
  t.check('generateDoc: one layer, source nb3, prompt kept, name from nameFromPrompt', gen.doc.layers.length === 1 && gen.doc.meta.source === 'nb3' && gen.doc.meta.prompt.startsWith('A small harbour') && gen.doc.name === 'A small harbour town at dusk' && near(gen.cost, 0.045, 1e-9), [gen.doc.layers.length, gen.doc.meta, gen.doc.name, gen.cost], 'doc with nb3 meta, name "A small harbour town at dusk"');
  t.check('generateDoc: the picture came back at 1024 wide, frame follows', gen.doc.frame.w === 1024 && gen.doc.frame.h === 683, gen.doc.frame, { w: 1024, h: 683 });
  const flat = sceneCanvas({ w: 1000, h: 640, ox: 100, oy: 20 });
  STUB.scene = { w: 1000, h: 640, ox: 100, oy: 20 };
  const moved = makeDoc({ name: 'moved', frame: { w: 1000, h: 640 }, layers: [makeLayer({ name: 'Boat', box: { x: 0, y: 0, w: 100, h: 100 }, t: { x: 90 } })] });
  const rb = await PIPE.rebuildPicture(flat, { doc: moved, extra: 'keep it bright' });
  const rbc = await R.canvasFromDataURL(rb.image);
  t.check('rebuildPicture: the answer comes back cropped to the picture ratio', near(rbc.width / rbc.height, 1000 / 640, 0.01) && near(rb.cost, 0.045, 1e-9), [rbc.width, rbc.height, rb.cost], 'ratio 1.5625');
  const rq = STUB.log[STUB.log.length - 1];
  t.check('rebuildPicture: sent purpose rebuild with rebuildPrompt(doc, extra), word for word', rq.purpose === 'rebuild' && rq.prompt === PIPE.rebuildPrompt(moved, 'keep it bright') && rq.prompt.startsWith('Edit this picture.') && rq.prompt.endsWith('Also: keep it bright') && !/\d\s*%/.test(rq.prompt), rq.prompt.slice(-80), 'the rebuildPrompt text');
  // Stop (PLAN.md F): an aborted request rejects with exactly "Stopped." and no status
  const ctlG = new AbortController();
  const slow = STUB.delay;
  STUB.delay = 400;
  const pend = PIPE.generateDoc({ prompt: 'a lighthouse', aspect: '1:1', size: '1K', signal: ctlG.signal }).then(() => null, (e) => e);
  setTimeout(() => ctlG.abort(), 60);
  const eStop = await pend;
  const ctlR = new AbortController();
  ctlR.abort();
  const eStop2 = await PIPE.rebuildPicture(flat, { doc: moved, signal: ctlR.signal }).then(() => null, (e) => e);
  STUB.delay = slow;
  t.check('Stop during generateDoc and rebuildPicture rejects "Stopped." with no status', eStop && eStop.message === 'Stopped.' && eStop.status === undefined && eStop2 && eStop2.message === 'Stopped.' && eStop2.status === undefined, [eStop && eStop.message, eStop && eStop.status, eStop2 && eStop2.message], ['Stopped.', undefined, 'Stopped.']);
  // errors
  STUB.scene = sc;
  let e422 = null;
  STUB.mode = '422';
  try { await API.requestImage({ prompt: 'x', images: [sceneCanvas(sc).toDataURL('image/png')], background: 'transparent', purpose: 'cutout', aspect: '4:3' }); } catch (e) { e422 = e; }
  t.check('non-2xx: Error carries the server sentence and the status', e422 && e422.status === 422 && /background is not supported/.test(e422.message), e422 && [e422.status, e422.message], '422 + sentence');
  let e400 = null;
  try { await API.requestImage({ prompt: '   ' }); } catch (e) { e400 = e; }
  t.check('400 sentence from the server', e400 && e400.status === 400 && e400.message === 'Write a prompt first.', e400 && [e400.status, e400.message], '400 Write a prompt first.');
  STUB.down = true;
  let eDown = null;
  try { await API.getStatus(); } catch (e) { eDown = e; }
  STUB.down = false;
  t.check('fetch failure: the start-it sentence', eDown && eDown.message === 'The studio server is not answering. Start it with start-studio.bat.', eDown && eDown.message, 'The studio server is not answering. Start it with start-studio.bat.');
  // a dead server during a split stops at once and says so
  STUB.down = true;
  const dead = await runSplit('alpha');
  STUB.down = false;
  t.check('split with the server down: one sentence, no hammering', dead.error && dead.error.message === 'The studio server is not answering. Start it with start-studio.bat.' && dead.log.length === 0, [dead.error && dead.error.message, dead.log.length], 'sentence, 0 calls logged');
  // raster basics
  const svgCanvas = await R.rasterizeSvg('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><rect width="10" height="10" fill="#f00"/></svg>', 60, 60);
  const px = R.context2d(svgCanvas).getImageData(30, 30, 1, 1).data;
  t.check('rasterizeSvg scales a small SVG up crisply', svgCanvas.width === 60 && px[0] === 255 && px[3] === 255, Array.from(px), [255, 0, 0, 255]);
  const layer = makeLayer({ name: 'x', box: { x: 0, y: 0, w: 60, h: 60 }, src: { type: 'bitmap', dataURL: svgCanvas.toDataURL('image/png') } });
  await R.hydrateLayer(layer, { w: 60, h: 60 });
  const bm = layer.bitmap;
  await R.hydrateLayer(layer, { w: 60, h: 60 });
  t.check('hydrateLayer is idempotent', layer.bitmap === bm && layer.alphaMask.w === 60 && layer.thumb.width === 60, 'rebuilt', 'same canvas');
  t.check('alphaMask row 0 is the top', (() => { const q = mk(4, 4, (x) => { x.fillStyle = '#000'; x.fillRect(0, 0, 4, 1); }); const m = R.makeAlphaMask(q); return m.data[0] === 255 && m.data[m.w * (m.h - 1)] === 0; })(), 'wrong way up', 'top row filled');
  const big = mk(4096 + 200, 300, (x) => { x.fillStyle = '#123'; x.fillRect(0, 0, 4296, 300); });
  const small = await R.canvasFromDataURL(big.toDataURL('image/png'));
  t.check('canvasFromDataURL downscales to 4096', small.width === 4096 && small.height === Math.round((300 * 4096) / 4296), [small.width, small.height], [4096, Math.round((300 * 4096) / 4296)]);
  let bad = null;
  try { await R.loadImage('data:image/png;base64,AAAA'); } catch (e) { bad = e.message; }
  t.check('loadImage rejects with a sentence', bad === 'This picture could not be read.', bad, 'This picture could not be read.');
  STUB.mode = 'alpha';
}

async function test17(t) {
  const seen = [];
  const realClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { seen.push({ name: this.download, href: this.href }); };
  let readBack = [];
  let threw = null;
  try {
    download(new Blob(['abc'], { type: 'text/plain' }), 'a.txt');
    const png = await canvasToBlob(mk(3, 3, (x) => { x.fillStyle = '#c33'; x.fillRect(0, 0, 3, 3); }), 'image/png');
    const url = await new Promise((res) => { const r = new FileReader(); r.onload = () => res(r.result); r.readAsDataURL(png); });
    download(url, 'dot.png');
    download('data:text/plain;charset=utf-8,hello%20there', 'hi.txt');
    readBack = await Promise.all(seen.map(async (s) => { const b = await (await fetch(s.href)).blob(); return { name: s.name, type: b.type, size: b.size, text: b.type.startsWith('text') ? await b.text() : null }; }));
    try { download('not a url', 'x.bin'); } catch (e) { threw = e.message; }
  } finally {
    HTMLAnchorElement.prototype.click = realClick;
  }
  t.check('three downloads started, each with its file name', seen.length === 3 && seen.map((s) => s.name).join('|') === 'a.txt|dot.png|hi.txt' && seen.every((s) => s.href.startsWith('blob:')), seen, 'a.txt, dot.png, hi.txt as blob URLs');
  t.check('a Blob keeps its content and type', readBack[0] && readBack[0].text === 'abc' && readBack[0].type === 'text/plain', readBack[0], 'text/plain abc');
  t.check('a base64 data URL becomes a PNG blob of the same bytes', readBack[1] && readBack[1].type === 'image/png' && readBack[1].size === (await canvasToBlob(mk(3, 3, (x) => { x.fillStyle = '#c33'; x.fillRect(0, 0, 3, 3); }), 'image/png')).size, readBack[1], 'image/png, same size');
  t.check('a plain data URL is decoded', readBack[2] && readBack[2].text === 'hello there', readBack[2], 'hello there');
  t.check('a string that is no data URL says why', threw === 'The picture could not be saved.', threw, 'The picture could not be saved.');
  const leftovers = document.querySelectorAll('a[download]').length;
  t.check('no anchor left in the page', leftovers === 0, leftovers, 0);
}

async function test18(t) {
  const NS = 'xmlns="http://www.w3.org/2000/svg"';
  const alphaCount = (c) => {
    const d = R.context2d(c).getImageData(0, 0, c.width, c.height).data;
    let n = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i] >= 128) n++;
    return n;
  };

  // 100 small pieces: merged into at most 64 layers, and nothing is lost
  const cells = Array.from({ length: 100 }, (_, i) => `<rect id="cell-${i}" x="${(i % 10) * 20 + 2}" y="${Math.floor(i / 10) * 20 + 2}" width="16" height="16" fill="hsl(${i * 3.6},70%,50%)"/>`).join('');
  const manyText = `<svg ${NS} viewBox="0 0 200 200" width="200" height="200">${cells}</svg>`;
  const many = await docFromSvgText(manyText, 'Many');
  const direct = await R.rasterizeSvg(manyText, 200, 200);
  const composed = mk(200, 200, (x) => { for (const l of many.layers) x.drawImage(l.bitmap, l.box.x, l.box.y, l.box.w, l.box.h); });
  const lost = Math.abs(alphaCount(composed) - alphaCount(direct)) / alphaCount(direct);
  t.check('100 pieces become at most 64 layers', many.layers.length <= 64 && many.layers.length >= 50, many.layers.length, '50 to 64');
  t.check('merged layers cover the same area as the whole drawing (within 1%)', lost < 0.01, f3(lost), '< 0.01');
  t.info(`100 pieces -> ${many.layers.length} layers, area difference ${f3(lost * 100)}%`);

  // hidden pieces stay as hidden layers; empty ones are dropped
  const hid = await docFromSvgText(`<svg ${NS} viewBox="0 0 100 100" width="100" height="100"><rect id="plain" x="10" y="10" width="30" height="30" fill="#c33"/><g id="ghost" display="none"><circle cx="70" cy="70" r="20" fill="#36c"/></g><g id="styled-ghost" style="display:none;fill:#3c3"><rect x="60" y="5" width="30" height="20"/></g><g id="empty"></g><rect id="nothing" width="0" height="0"/></svg>`, 'Hidden');
  t.check('hidden pieces are kept, empty ones dropped', JSON.stringify(hid.layers.map((l) => [l.name, l.visible])) === JSON.stringify([['Plain', true], ['Ghost', false], ['Styled ghost', false]]), hid.layers.map((l) => [l.name, l.visible]), [['Plain', true], ['Ghost', false], ['Styled ghost', false]]);
  const ghostDiff = edgeDiff(hid.layers[1].box, { x: 50, y: 50, w: 40, h: 40 });
  const styledDiff = edgeDiff(hid.layers[2].box, { x: 60, y: 5, w: 30, h: 20 });
  t.check('a hidden piece still has its true box and picture', ghostDiff <= 1 && styledDiff <= 1 && hid.layers[1].bitmap && R.alphaBox(hid.layers[1].bitmap, 8) && R.alphaBox(hid.layers[2].bitmap, 8), [f1(ghostDiff), f1(styledDiff)], '<= 1');
  const styledPx = R.context2d(hid.layers[2].bitmap).getImageData(Math.floor(hid.layers[2].bitmap.width / 2), Math.floor(hid.layers[2].bitmap.height / 2), 1, 1).data;
  t.check('display:none is removed but the rest of the style stays (fill green)', styledPx[0] === 51 && styledPx[1] === 204 && styledPx[2] === 51, Array.from(styledPx), [51, 204, 51, 255]);

  // nothing visible at all
  let message = null;
  try { await docFromSvgText(`<svg ${NS} viewBox="0 0 10 10"><g id="a"></g></svg>`, 'x'); } catch (e) { message = e.message; }
  t.check('an SVG with nothing visible says so', message === 'This SVG has nothing visible to show.', message, 'This SVG has nothing visible to show.');

  // no viewBox: width and height are the frame
  const plain = await docFromSvgText(`<svg ${NS} width="120" height="80"><rect x="0" y="0" width="60" height="40" fill="#c33"/><circle cx="90" cy="40" r="20" fill="#36c"/></svg>`, 'Plain');
  const plainWant = [{ x: 0, y: 0, w: 60, h: 40 }, { x: 70, y: 20, w: 40, h: 40 }];
  t.check('no viewBox: the frame is width x height, pieces numbered', plain.frame.w === 120 && plain.frame.h === 80 && plain.layers.map((l) => l.name).join() === 'Layer 1,Layer 2', [plain.frame, plain.layers.map((l) => l.name)], '120x80, Layer 1, Layer 2');
  t.check('no viewBox: boxes', plain.layers.every((l, i) => edgeDiff(l.box, plainWant[i]) <= 1), plain.layers.map((l) => l.box), plainWant);

  // a viewBox that does not start at 0,0: boxes are in frame pixels, and the export reads back the same
  const off = await docFromSvgText(`<svg ${NS} viewBox="-50 -50 200 100" width="200" height="100"><rect id="a" x="-40" y="-40" width="30" height="30" fill="#c33"/><circle id="b" cx="100" cy="0" r="20" fill="#36c"/></svg>`, 'Offset');
  const offWant = [{ x: 10, y: 10, w: 30, h: 30 }, { x: 130, y: 30, w: 40, h: 40 }];
  t.check('offset viewBox: frame is its size, boxes in frame pixels', off.frame.w === 200 && off.frame.h === 100 && off.layers.every((l, i) => edgeDiff(l.box, offWant[i]) <= 1), [off.frame, off.layers.map((l) => l.box)], offWant);
  const offBack = await docFromSvgText(layeredSvgText(off), 'Offset again');
  t.check('offset viewBox: the layered SVG re-imports at the same places', offBack.layers.length === 2 && offBack.layers.every((l, i) => edgeDiff(l.box, offWant[i]) <= 1) && offBack.layers.map((l) => l.name).join() === 'A,B', [offBack.layers.map((l) => l.name), offBack.layers.map((l) => l.box)], offWant);
  t.card.shot(compose(off, 1), 'offset viewBox', { w: 160 });
  t.card.shot(compose(offBack, 1), 'after the layered SVG', { w: 160 });

  // pictures that all have transparency: no background, the largest sets the frame
  const disc = mk(300, 200, (x) => { x.fillStyle = '#d33'; x.beginPath(); x.arc(150, 100, 80, 0, Math.PI * 2); x.fill(); });
  const square = mk(120, 120, (x) => { x.fillStyle = '#36c'; x.fillRect(20, 20, 80, 80); });
  const two = await docFromFiles([await pngFile(disc, 'b-disc.png'), await pngFile(square, 'a-square.png')]);
  t.check('two transparent pictures: no background, both cut-outs, unlocked', two.layers.length === 2 && two.layers.every((l) => l.kind === 'cutout' && !l.locked) && two.layers.map((l) => l.name).join() === 'A square,B disc', two.layers.map((l) => [l.name, l.kind, l.locked]), 'A square, B disc: cutout');
  t.check('two transparent pictures: frame from the largest, boxes where they sit', two.frame.w === 300 && edgeDiff(two.layers[1].box, { x: 70, y: 20, w: 160, h: 160 }) <= 1 && edgeDiff(two.layers[0].box, { x: 110, y: 60, w: 80, h: 80 }) <= 1, [two.frame, two.layers.map((l) => l.box)], 'frame 300x200, square {110,60,80,80}, disc {70,20,160,160}');
  // a file that is not a picture among pictures is ignored, a picture file among projects is not
  const mixed = await docFromFiles([new File(['x'], 'readme.txt', { type: 'text/plain' }), await pngFile(opaquePicture(200, 100), 'real.png')]);
  t.check('an unreadable file among pictures is skipped', mixed.layers.length === 1 && mixed.name === 'Real', [mixed.layers.length, mixed.name], [1, 'Real']);
  let none = null;
  try { await docFromFiles([]); } catch (e) { none = e.message; }
  t.check('no file at all says so', none === 'Choose a picture, an SVG or a project file first.', none, 'Choose a picture, an SVG or a project file first.');
  let damaged = null;
  try { await docFromProjectText(JSON.stringify({ app: 'nb3-studio', version: 2, name: 'x', frame: { w: 10, h: 10 }, layers: [{ name: 'Oops', box: { x: 0, y: 0, w: 5, h: 5 }, src: { type: 'bitmap' } }] })); } catch (e) { damaged = e.message; }
  t.check('a damaged layer is named in the sentence', damaged === 'This project file is damaged: the layer "Oops" cannot be read.', damaged, 'This project file is damaged: the layer "Oops" cannot be read.');
  let newer = null;
  try { await docFromProjectText(JSON.stringify({ app: 'nb3-studio', version: 3, name: 'x', frame: { w: 10, h: 10 }, layers: [] })); } catch (e) { newer = e.message; }
  t.check('a project from a newer studio says so', newer === 'This project was saved by a newer NB3 Studio. Update the studio to open it.', newer, 'This project was saved by a newer NB3 Studio. Update the studio to open it.');
}

// ------------------------------------------------------------------ main

async function main() {
  const summary = document.getElementById('summary');
  if (P.get('run') === '1' && P.get('stub') !== '1') {
    // The tests call splitPicture, generateDoc and friends: without the fake server they could reach a real one.
    summary.textContent = 'Not running: add &stub=1. This page only ever talks to its own fake server, never to a real one.';
    document.body.dataset.results = '[]';
    document.body.dataset.ready = '1';
    return;
  }
  if (P.get('stub') === '1') installStub();
  if (P.get('run') !== '1') {
    summary.innerHTML = 'Open this page with <code>?run=1&amp;stub=1</code> to run every test. Nothing here sends anything to the internet.';
    document.body.dataset.ready = '1';
    return;
  }
  summary.textContent = 'Running...';
  const t0 = performance.now();
  await runTest(1, 'SVG import: five layers, kinds, boxes', test1);
  await runTest(2, 'SVG import: a single wrapper group is opened', test2);
  await runTest(3, 'Picture import: opaque, transparent margin, bad files', test3);
  await runTest(4, 'Several pictures: background first and locked', test4);
  await runTest(5, 'Project round trip', test5);
  await runTest(6, 'Layered SVG export and re-import', test6);
  await runTest(7, 'Keying: ring, star and 3 px lines on each key, JPEG 0.85, nominal and shifted backdrop', test7);
  await runTest(8, 'pickKey', test8);
  await runTest(9, 'hasRealAlpha', test9);
  await runTest(10, 'closestAspect and estimates', test10);
  await runTest(11, 'changeSheet and prompts', test11);
  await runTest(12, 'splitPicture against the stub: alpha, 422, ignored transparency, retry, abort, padding', test12);
  await runTest(13, 'Session save, load, corrupted record', test13);
  await runTest(14, 'extra: bleedEdges', test14);
  await runTest(15, 'extra: keying speed at 2048 x 2048', test15);
  await runTest(16, 'extra: API client, detect, generate, rebuild, raster helpers', test16);
  await runTest(17, 'extra: download', test17);
  await runTest(18, 'extra: SVG and picture edge cases', test18);
  await runTest(19, 'extra: a split never throws away paid work (14 Dec)', test19);
  await runTest(20, 'extra: Stop after a paid answer is counted; imported transforms keep only numbers (step 8)', test20);
  const ok = results.filter((r) => r.pass).length;
  const required = results.slice(0, 13).filter((r) => r.pass).length;
  summary.innerHTML = `<b class="${ok === results.length ? 'ok' : 'bad'}">${ok} of ${results.length} pass</b> (the 13 required tests: ${required} of 13) in ${Math.round(performance.now() - t0)} ms. Keying 2048x2048: ${S.keyMs ? S.keyMs.map(f1).join(' / ') + ' ms' : 'not measured'}.`;
  document.body.dataset.results = JSON.stringify(results);
  window.__io = { results, S };
  setTimeout(() => { document.body.dataset.ready = '1'; }, 0);
}

window.addEventListener('error', (e) => { document.body.dataset.error = String(e.message); });
window.addEventListener('unhandledrejection', (e) => { document.body.dataset.error = String(e.reason && e.reason.message || e.reason); });
main().catch((e) => {
  document.body.dataset.error = String((e && e.stack) || e);
  document.body.dataset.results = JSON.stringify(results);
  document.body.dataset.ready = '1';
});

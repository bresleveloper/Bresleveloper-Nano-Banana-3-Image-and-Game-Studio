// io-test.js — S3 harness: import, export, keying, pipeline, session (NB3.md §6).
// Open /dev/io-test.html?run=1&stub=1. With ?stub=1 every call to openrouter.ai is answered, in OpenRouter's shapes, by a
// fake that lives in this file and draws its answers on canvases. Nothing here talks to the internet. The studio has no
// server mode, so the fake also stands in for this browser's key and call log, in memory: the real ones are not touched.
import { T0, makeDoc, makeLayer, serializeDoc } from '../js/model.js';
import * as R from '../js/io/raster.js';
import { docFromFiles, docFromImageDataURL, docFromProjectText, docFromSvgText, layersFromFiles } from '../js/io/import.js';
import { canvasToBlob, download, layeredSvgText, layerPngBlob, projectText } from '../js/io/export.js';
import { clearSession, loadSession, saveSession } from '../js/io/persist.js';
import * as API from '../js/nb3/api.js';
import { KEY_STORE } from '../js/nb3/key.js';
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

// ------------------------------------------------------------------ the stub OpenRouter

const STUB = { mode: 'alpha', log: [], charged: 0, delay: 25, failTimes: {}, failStatus: 502, alwaysFail: {}, allFail: null, plateFail: 0, failDesc: {}, down: false, scene: { w: 800, h: 600, ox: 0, oy: 0 }, callLog: null };
const FAKE_KEY = 'sk-or-v1-IOTESTFAKEKEY0123456789abcdef012345';   // made up: the stub answers, nothing is sent anywhere
const LOG_STORE = 'nb3.directLog';                                  // where direct.js keeps this browser's call log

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

// OpenRouter's error shape. `status` is what the page should see, so the stub answers what OpenRouter would have answered
// to make direct.js say so: its 500 reads as 502, and its 400 on a request that carries `background` reads as 422.
const stubError = (status, message) => jsonResponse(status === 502 ? 500 : status === 422 ? 400 : status, { error: { message } });

async function stubImage(body) {
  const { model, prompt, resolution: size, aspect_ratio: aspect, input_references: refs, background } = body || {};
  if (model !== 'google/gemini-nano-banana-3') return stubError(400, 'Unknown model.');
  if (typeof prompt !== 'string' || !prompt.trim()) return stubError(400, 'Write a prompt first.');
  if (!['1K', '2K', '4K'].includes(size)) return stubError(400, 'Unknown size.');
  if (!PIPE.ASPECTS.includes(aspect)) return stubError(400, 'Unknown aspect ratio.');
  if (refs !== undefined && (!Array.isArray(refs) || refs.some((r) => !r || r.type !== 'image_url' || !r.image_url || !/^data:image\/[a-z]+;base64,/.test(r.image_url.url)))) return stubError(400, 'Send pictures as data URLs.');
  if (background !== undefined && !['auto', 'transparent', 'opaque'].includes(background)) return stubError(400, 'Unknown background.');
  const images = (refs || []).map((r) => r.image_url.url);
  // direct.js sends no purpose, so the request itself tells the kind of call: only a cut-out asks for transparency, and
  // every edit prompt opens 'Edit this picture.' (with or without its picture, so that a missing one is refused below)
  const purpose = prompt.includes('Keep only one thing: ') || background === 'transparent' ? 'cutout'
    : prompt.includes('Remove these things completely: ') ? 'plate'
      : images.length || prompt.startsWith('Edit this picture.') ? 'rebuild' : 'generate';
  const rec = { t: performance.now(), prompt, purpose, background: background || null, aspect, size, part: null, key: null, sentW: 0, sentH: 0, status: 200 };
  STUB.log.push(rec);
  const refuse = (status, message) => { rec.status = status; return stubError(status, message); };   // rec.status: what the page sees
  if (STUB.allFail) return refuse(STUB.allFail[0], STUB.allFail[1]);
  if (rec.purpose === 'plate' && STUB.plateFail > 0) { STUB.plateFail--; return refuse(502, 'stub plate failure'); }
  const sc = STUB.scene;
  let canvas = null;
  let type = 'image/png';

  if (rec.purpose === 'generate') {
    const [aw, ah] = aspect.split(':').map(Number);
    canvas = mk(1024, Math.round((1024 * ah) / aw), (x, c) => {
      x.save(); x.scale(c.width / 800, c.width / 800);
      drawBackground(x, 800, (800 * ah) / aw);
      for (const p of PARTS.slice().reverse()) drawPart(x, p.name);
      x.restore();
    });
  } else {
    if (!images.length) return stubError(400, 'This call needs a picture.');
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
      if (STUB.alwaysFail[name]) return refuse(STUB.alwaysFail[name][0], STUB.alwaysFail[name][1]);
      const fail = STUB.failTimes[name] || Object.entries(STUB.failDesc).map(([d, f]) => (prompt.includes(d) ? f : null)).find(Boolean);
      if (fail && fail.left > 0) {
        fail.left--;
        return refuse(STUB.failStatus, 'stub failure');
      }
      if (background === 'transparent') {
        if (STUB.mode === '422') return refuse(422, 'background is not supported by this model.');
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
  return jsonResponse(200, { data: [{ b64_json: image.slice(image.indexOf(',') + 1), media_type: type }], usage: { cost: 0.045 } });
}

function stubDetect(body) {
  const content = body && body.messages && body.messages[0] && body.messages[0].content;
  const picture = Array.isArray(content) ? content.find((c) => c.type === 'image_url') : null;
  if (!picture || !picture.image_url || typeof picture.image_url.url !== 'string') return stubError(400, 'Send a picture.');
  const answer = JSON.stringify({ parts: STUB.detectParts || PARTS, background: 'blue sky over a green field' });
  return jsonResponse(200, { choices: [{ message: { content: answer } }], usage: { cost: 0.0021 } });
}

function installStub() {
  // The page reads its key and keeps its call log in this browser. The stub answers for both, in memory.
  const realGet = Storage.prototype.getItem;
  const realSet = Storage.prototype.setItem;
  Storage.prototype.getItem = function (name) {
    if (this === window.localStorage && name === KEY_STORE) return FAKE_KEY;
    if (this === window.localStorage && name === LOG_STORE) return STUB.callLog;
    return realGet.call(this, name);
  };
  Storage.prototype.setItem = function (name, value) {
    if (this === window.localStorage && name === LOG_STORE) { STUB.callLog = String(value); return; }
    realSet.call(this, name, value);
  };
  const orig = window.fetch.bind(window);
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const openrouter = url.hostname === 'openrouter.ai';
    // the page has no server mode: a call to an /api/ path of this origin is refused, so it can never reach a server
    const ownApi = url.origin === location.origin && url.pathname.startsWith('/api/');
    if (!openrouter && !ownApi) return orig(input, init);
    if (STUB.down) throw new TypeError('Failed to fetch');
    const body = init.body ? JSON.parse(init.body) : null;
    const sig = init.signal;
    if (sig && sig.aborted) throw new DOMException('Aborted', 'AbortError');
    await new Promise((res, rej) => {
      const to = setTimeout(res, STUB.delay);
      if (sig) sig.addEventListener('abort', () => { clearTimeout(to); rej(new DOMException('Aborted', 'AbortError')); }, { once: true });
    });
    const method = init.method || 'GET';
    if (openrouter) {
      if (new Headers(init.headers).get('Authorization') !== 'Bearer ' + FAKE_KEY) return stubError(401, 'Wrong key.');
      if (method === 'POST' && url.pathname === '/api/v1/images') return stubImage(body);
      if (method === 'POST' && url.pathname === '/api/v1/chat/completions') return stubDetect(body);
      if (method === 'GET' && url.pathname === '/api/v1/key') return jsonResponse(200, { data: { label: 'io-test fake key', limit: null, limit_remaining: null, usage: 0, is_free_tier: false } });
    }
    return stubError(500, 'The check refuses this route.');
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
  t.check('estimates', PIPE.estimate('generate', { size: '1K' }) === 0.05 && PIPE.estimate('split', { size: '1K', parts: 5 }) === 0.30 && PIPE.estimate('detect') === 0.002 && PIPE.estimate('rebuild', { size: '4K' }) === 0.135 && PIPE.estimate('split', { size: '2K', parts: 3 }) === 0.28, [PIPE.estimate('split', { size: '1K', parts: 5 }), PIPE.estimate('split', { size: '2K', parts: 3 })], [0.30, 0.28]);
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
  const [lA, lB, lC] = doc.layers;
  const want = [
    { id: lC.id, name: 'C', what: 'tilted in 3D (20° around the horizontal axis, -15° around the vertical axis)' },
    { id: lB.id, name: 'B', what: 'hidden' },
    { id: lA.id, name: 'A', what: 'moved 10% of the picture width to the right and 5% of its height up' },
  ];
  const got = PIPE.changeSheet(doc);
  t.check('changeSheet is an array, front layer first: tilted, hidden, moved, untouched left out', JSON.stringify(got) === JSON.stringify(want), got, want);
  const doc2 = makeDoc({
    name: 'sheet2', frame,
    layers: [
      L('E', { rz: 30, sx: 1.5, sy: 1.5, opacity: 0.6 }),
      L('F', { x: -48, y: 0, rz: -10, sx: 0.8, sy: 1.2 }),
      L('G', { y: 12 }),
    ],
  });
  const got2 = PIPE.changeSheet(doc2).map((e) => [e.name, e.what]);
  const want2 = [
    ['G', 'moved 2% of the picture height down'],
    ['F', 'moved 6% of the picture width to the left; rotated 10° anticlockwise; scaled to 80% wide and 120% tall'],
    ['E', 'rotated 30° clockwise; scaled to 150%; faded to 60%'],
  ];
  t.check('rotate, scale, fade, uneven scale, vertical move (the user-facing words are unchanged)', JSON.stringify(got2) === JSON.stringify(want2), got2, want2);
  const doc3 = makeDoc({ name: 's3', frame, layers: [L('H', { x: 3.9, y: -2.9, rz: 0.9, sx: 1.01, sy: 0.99, opacity: 0.98, z: 50 })] });
  t.check('below every threshold: an empty array', Array.isArray(PIPE.changeSheet(doc3)) && PIPE.changeSheet(doc3).length === 0, PIPE.changeSheet(doc3), []);

  // feature C: the words the model gets hold names only
  const docC = makeDoc({
    name: 'rebuild', frame,
    layers: [
      L('Hill', {}),
      L('Boat', { x: 120, y: 0 }),
      L('Gull', { rz: 20 }),
      L('Anchor', {}, { visible: false }),
      L('Cloud', { opacity: 0.5 }),
    ],
  });
  const rp = PIPE.rebuildPrompt(docC, '');
  const lines = rp.split('\n');
  t.check('C rebuildPrompt starts with Edit this picture. and never says Redraw', rp.startsWith('Edit this picture.') && !/Redraw/.test(rp), rp.slice(0, 40), 'Edit this picture.');
  t.check('C rebuildPrompt holds no percent figure and no direction word', !/\d\s*%/.test(rp) && !/\b(moved|rotated|scaled|right|left|up|down)\b/.test(rp), (rp.match(/\d\s*%|\b(moved|rotated|scaled|right|left|up|down)\b/g) || []), 'none');
  const placedLine = lines.find((l) => l.startsWith('Parts placed by hand'));
  const goneLine = lines.find((l) => l.startsWith('Parts taken out'));
  const fadedLine = lines.find((l) => l.startsWith('Parts made partly see-through'));
  t.check('C rebuildPrompt names each changed layer in its own line (front layer first)', !!placedLine && placedLine.endsWith(': "Gull", "Boat".') && !!goneLine && goneLine.endsWith(': "Anchor".') && !!fadedLine && fadedLine.endsWith(': "Cloud".'), [placedLine, goneLine, fadedLine], 'placed "Gull", "Boat"; gone "Anchor"; faded "Cloud"');
  t.check('C rebuildPrompt never names the unchanged layer, has 5 lines', !/Hill/.test(rp) && lines.length === 5, [lines.length], 5);
  t.check('C promptSheet carries the same three lines, not the two fixed ones', PIPE.promptSheet(docC).split('\n').length === 3 && PIPE.promptSheet(docC) === [placedLine, goneLine, fadedLine].join('\n'), PIPE.promptSheet(docC), 'three lines');
  const docU = makeDoc({ name: 'plain', frame, layers: [L('Hill', {}), L('Sky', { x: 2 })] });
  const ru = PIPE.rebuildPrompt(docU, '');
  t.check('C rebuildPrompt of an unchanged document has exactly two lines; no doc also two', ru.split('\n').length === 2 && PIPE.rebuildPrompt(null, '').split('\n').length === 2 && PIPE.rebuildPrompt(undefined).split('\n').length === 2, ru.split('\n').length, 2);
  t.check('C the extra wish goes last as "Also: ..." with spaces tidied', PIPE.rebuildPrompt(docC, '  make it   warmer ').endsWith('\nAlso: make it warmer') && PIPE.rebuildPrompt(docC, '  make it   warmer ').split('\n').length === 6, PIPE.rebuildPrompt(docC, ' x ').slice(-30), 'ends with Also: make it warmer');
  const docK = makeDoc({ name: 'added', frame, layers: [L('Old', {}), L('Fresh', { x: 300 }), L('Pale', { opacity: 0.4 })] });
  docK.meta.baseIds = [docK.layers[0].id];
  const rk = PIPE.promptSheet(docK);
  t.check('K added layers: "Parts added by hand" line; a faded added layer is also in the see-through line', /^Parts added by hand[^\n]*: "Pale", "Fresh"\.$/m.test(rk) && /^Parts made partly see-through[^\n]*: "Pale"\.$/m.test(rk) && !/Old/.test(rk), rk, 'added "Pale", "Fresh"; faded "Pale"');

  // B3: names are printed in double quotes and cannot leak a figure, a direction or a line break into the prompt
  const docN = makeDoc({
    name: 'names', frame,
    layers: [
      L('Hill', {}),
      L('Moved 15%', { x: 120 }),
      L('Boat, 10% right', {}, { visible: false }),
      L('Two\nlines\tand tab', { x: 80 }),
      L('Say "hi"  ', { y: 60 }),
      L('  \n ', { x: 90 }),
      L('', {}, { visible: false }),
      L('x'.repeat(80), { x: 100 }),
    ],
  });
  const pn = PIPE.promptSheet(docN);
  const pnLines = pn.split('\n');
  const pPlaced = pnLines.find((l) => l.startsWith('Parts placed by hand')) || '';
  const pGone = pnLines.find((l) => l.startsWith('Parts taken out')) || '';
  t.check('B3 the moved "Moved 15%" and the hidden "Boat, 10% right" are printed in double quotes, each in its own line', pPlaced.includes('"Moved 15%"') && pGone.endsWith(': "Boat, 10% right".') && !pPlaced.includes('Boat') && !pGone.includes('Moved'), [pPlaced, pGone], 'quoted names in their lines');
  t.check('B3 no line break or tab inside a name, inner double quotes become single, long names cut to 60', pnLines.length === 2 && pPlaced.includes('"Two lines and tab"') && pPlaced.includes('"Say \'hi\'"') && pPlaced.includes('"' + 'x'.repeat(60) + '"') && !pPlaced.includes('x'.repeat(61)) && !/\t/.test(pn), pnLines, 'two lines, cleaned names');
  t.check('B3 the empty-named changed layers leave no empty quotes and no ": ."', !/""/.test(pn) && !/: \./.test(pn) && !/:\s*"\s*"/.test(pn) && (pn.match(/"/g) || []).length === 2 * (pPlaced.split('", "').length + pGone.split('", "').length), pn, 'no empty entry');
  const rpn = PIPE.rebuildPrompt(docN, '');
  const bare = rpn.replace(/"[^"\n]*"/g, '');
  t.check('B3 with every quoted name removed the prompt holds no percent figure and no direction word', !/\d\s*%/.test(bare) && !/\b(moved|rotated|scaled|right|left|up|down)\b/.test(bare) && rpn.split('\n').length === 4, bare.match(/\d\s*%|\b(moved|rotated|scaled|right|left|up|down)\b/g), 'none');
  const docE = makeDoc({ name: 'empty', frame, layers: [L('Hill', {}), L('   ', { x: 120 }), L('', {}, { visible: false })] });
  t.check('B3 a document whose only changed layers have empty names writes no line at all', PIPE.promptSheet(docE) === '' && PIPE.rebuildPrompt(docE, '').split('\n').length === 2, PIPE.promptSheet(docE), '');
  t.info(rp);
  const p = PIPE.isolatePrompt({ name: 'Sun', description: 'orange disc' }, KEYS.magenta);
  t.check('isolate prompt text', p.includes('Keep only one thing: Sun (orange disc).') && p.includes('one flat, even pure magenta colour (#FF00FF): no shadows'), p, 'per NB3.md §3.2');
  t.check('alpha prompt text', PIPE.alphaPrompt({ name: 'Sun', description: 'orange disc' }).includes('stands isolated on a fully transparent background'), 'missing', 'transparent background line');
  t.check('plate prompt text', PIPE.platePrompt(PARTS).includes('Remove these things completely: Star (yellow star, bottom right); House (brick house with a dark roof, left); Sun (orange sun disc, top right).'), PIPE.platePrompt(PARTS), 'semicolon list');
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
  const wellFormed = lines.every((l) => l.length >= 2 && l[0] === 'waiting' && l[1] === 'working' && (l.length === 2 || (l.length === 3 && (l[2] === 'done' || l[2] === 'failed'))));
  return { wait, ascending, wellFormed, by, working };
}

function boxOk(layer, name, sc, tol = 3) {
  const b = BOXES[name];
  return edgeDiff(layer.box, { x: b.x + sc.ox, y: b.y + sc.oy, w: b.w, h: b.h });
}

async function runSplit(mode, { sc = { w: 800, h: 600, ox: 0, oy: 0 }, parts = PARTS, fail = {}, signalAt = null, cutout = 'auto' } = {}) {
  STUB.mode = mode;
  STUB.log = [];
  STUB.charged = 0;
  STUB.scene = sc;
  STUB.failTimes = Object.fromEntries(Object.entries(fail).map(([k, v]) => [k, { left: v }]));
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
    res = await PIPE.splitPicture(picture, { w: sc.w, h: sc.h }, { parts, size: '1K', cutout, onProgress, signal: ctl.signal });
  } catch (e) { error = e; }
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

  // B: OpenRouter refuses `background`, which the page reads as 422
  const B = await runSplit('422');
  const rb = B.res;
  t.check('B 422: resolves in key mode', !B.error && rb && rb.mode === 'key', B.error && B.error.message, 'mode key');
  t.check('B 422: layers in order', JSON.stringify(rb.layers.map((l) => l.name)) === JSON.stringify(['Background', 'Sun', 'House', 'Star']), rb.layers.map((l) => l.name), 'Background Sun House Star');
  const bDiffs = ['Sun', 'House', 'Star'].map((n) => boxOk(rb.layers.find((l) => l.name === n), n, B.sc));
  t.check('B 422: boxes within 3 px', bDiffs.every((d) => d <= 3), bDiffs.map(f1), '<= 3');
  t.check('B 422: one wasted call, once (the probe: 1 refused, 3 key, 1 plate)', B.log.filter((r) => r.status === 422).length === 1 && B.log.filter((r) => r.background === null && r.purpose === 'cutout').length === 3 && B.log.length === 5, B.log.map((r) => [r.purpose, r.background, r.status]), '1x422, 3 key cut-outs, 1 plate');
  t.check('B 422: refused calls cost nothing, cost = charged calls', near(rb.cost, B.charged * 0.045, 1e-9) && B.charged === 4, [rb.cost, B.charged], [0.18, 4]);
  t.check('B 422: the key was chosen from the picture (magenta: the scene has blue sky and green ground)', B.log.filter((r) => r.key).every((r) => r.key === '#FF00FF'), B.log.filter((r) => r.key).map((r) => r.key), '#FF00FF');
  t.check('B 422: key-mode cut-outs got despilled and cleaned (no magenta rim)', rb.layers.slice(1).every((l) => rimScore(l.bitmap, KEYS.magenta) > 60), rb.layers.slice(1).map((l) => f1(rimScore(l.bitmap, KEYS.magenta))), 'edge chroma distance > 60');
  t.info(`B (server says 422): ${describeRun(B)}, cost ${f3(rb.cost)}, box errors ${bDiffs.map(f1).join('/')}`);

  // C: a model that ignores transparency and paints white
  const C = await runSplit('opaque');
  const rc = C.res;
  t.check('C ignores transparency: falls back to key, 4 layers', !C.error && rc.mode === 'key' && rc.layers.length === 4, C.error && C.error.message, 'mode key, 4 layers');
  t.check('C: 1 wasted alpha call charged (the probe), then 3 key calls and the plate (5 charged, was 7)', C.charged === 5 && C.log.length === 5 && near(rc.cost, 5 * 0.045, 1e-9), [C.charged, C.log.length, rc.cost], [5, 5, 0.225]);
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

// How far from the key colour the soft edge pixels of a cut-out are, on average.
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

// ---- 19. feature F (Stopped.) and feature H (a split keeps paid work), counting what the stub receives

async function test19(t) {
  const sc = { w: 800, h: 600, ox: 0, oy: 0 };
  const reset = () => { STUB.mode = 'alpha'; STUB.scene = sc; STUB.log = []; STUB.charged = 0; STUB.failTimes = {}; STUB.failStatus = 502; STUB.alwaysFail = {}; STUB.allFail = null; STUB.plateFail = 0; STUB.failDesc = {}; STUB.delay = 25; STUB.down = false; };
  const lastState = (events, part) => events.filter((e) => e.part === part && e.state).map((e) => e.state).pop();

  // H: the probe
  reset();
  const H1 = await runSplit('opaque');
  t.check('H1 transparency ignored, 3 parts: 5 calls (was 7)', !H1.error && H1.log.length === 5 && H1.res.mode === 'key', [H1.error && H1.error.message, H1.log.length], 5);
  t.check('H1 result shape: failed [], plateFailed false, stopped null, pieces', H1.res.failed.length === 0 && H1.res.plateFailed === false && H1.res.stopped === null && !!H1.res.pieces.plate && H1.res.pieces.cuts.filter(Boolean).length === 3, [H1.res.failed, H1.res.plateFailed, H1.res.stopped], 'shape');

  // H: a 402 after two finished cut-outs
  const LOW = 'OpenRouter says the balance is too low for this call (402).';   // direct.js's own sentence for a 402
  reset();
  STUB.alwaysFail = { Sun: [402, ''] };
  const H2 = await runSplit('alpha');
  t.check('H2 a 402 on the last part: resolves, background + 2 cut-outs, stopped holds the sentence', !H2.error && H2.res.layers.length === 3 && H2.res.layers[0].name === 'Background' && H2.res.stopped === LOW && JSON.stringify(H2.res.failed) === JSON.stringify(['Sun']), [H2.error && H2.error.message, H2.res && H2.res.layers.map((l) => l.name), H2.res && H2.res.stopped], '3 layers, stopped sentence');
  t.check('H2 the unfinished part\'s last event is stopped; the spend is the 3 finished calls', lastState(H2.events, 2) === 'stopped' && near(H2.res.cost, 3 * 0.045, 1e-9), [lastState(H2.events, 2), H2.res.cost], ['stopped', 0.135]);

  // H: a 402 on the very first call rejects
  reset();
  STUB.allFail = [402, ''];
  const H3 = await runSplit('alpha');
  t.check('H3 a 402 on the very first call: rejects with the sentence', H3.error && H3.error.status === 402 && H3.error.message === LOW, H3.error && [H3.error.status, H3.error.message], 'rejects 402');

  // H: a 429 on one part twice
  reset();
  STUB.failStatus = 429;
  const H4 = await runSplit('alpha', { fail: { House: 2 } });
  t.check('H4 a 429 twice on one part: that part failed, the others made', !H4.error && JSON.stringify(H4.res.failed) === JSON.stringify(['House']) && H4.res.layers.length === 3 && H4.res.stopped === null, [H4.error && H4.error.message, H4.res && H4.res.failed, H4.res && H4.res.layers.length], 'failed [House], 3 layers');
  STUB.failStatus = 502;

  // H: the plate fails twice
  reset();
  STUB.plateFail = 2;
  const H5 = await runSplit('alpha');
  const bg = H5.res && H5.res.layers[0];
  t.check('H5 the plate fails twice: plateFailed, the background is the original picture', !H5.error && H5.res.plateFailed === true && H5.res.pieces.plate === null && H5.res.layers.length === 4 && bg.name === 'Background' && bg.kind === 'background' && bg.bitmap.width === 800 && bg.bitmap.height === 600 && lastState(H5.events, 'background') === 'failed', [H5.error && H5.error.message, H5.res && H5.res.plateFailed, lastState(H5.events, 'background')], 'plateFailed + original');

  // H: every part fails, and the user's Stop
  reset();
  const H6 = await runSplit('alpha', { fail: { Star: 2, House: 2, Sun: 2 } });
  t.check('H6 every part fails: rejects with the old sentence', H6.error && H6.error.message === 'Nano Banana 3 could not cut the parts out. Try again, or describe them differently.', H6.error && H6.error.message, 'old sentence');
  reset();
  const H7 = await runSplit('alpha', { signalAt: 'done' });
  t.check('H7 the user\'s own Stop: rejects Stopped., no status', H7.error && H7.error.message === 'Stopped.' && H7.error.status === undefined, H7.error && [H7.error.message, H7.error.status], 'Stopped.');

  // B1: two parts typed with the same name, one fails -> failedIdx names the right one; a retry asks for exactly that one
  reset();
  const twins = [{ name: 'Sun', description: 'orange sun disc, top right' }, { name: 'Sun', description: 'pale ghost disc, low left' }];
  STUB.failDesc = { 'pale ghost disc': { left: 2 } };
  const B1 = await runSplit('alpha', { parts: twins });
  t.check('B1 two parts named alike, the second fails twice: failedIdx is [1], failed holds the name once, one cut-out made', !B1.error && JSON.stringify(B1.res.failedIdx) === '[1]' && JSON.stringify(B1.res.failed) === '["Sun"]' && B1.res.pieces.cuts[0] && !B1.res.pieces.cuts[1], [B1.error && B1.error.message, B1.res && B1.res.failedIdx, B1.res && B1.res.failed], 'failedIdx [1], failed ["Sun"]');
  t.check('B1 failedIdx is an empty array when nothing failed', Array.isArray(H1.res.failedIdx) && H1.res.failedIdx.length === 0, H1.res.failedIdx, []);
  STUB.failDesc = {};
  STUB.log = [];
  const B1r = await PIPE.splitPicture(B1.picture, { w: 800, h: 600 }, { parts: twins, only: { parts: B1.res.failedIdx } });
  t.check('B1 the retry by index asks for exactly one piece (the second Sun, no plate) and makes it', STUB.log.length === 1 && /pale ghost disc/.test(STUB.log[0].prompt) && B1r.layers.length === 1 && JSON.stringify(B1r.failedIdx) === '[]', [STUB.log.length, B1r.layers.length, B1r.failedIdx], '1 call, 1 layer');

  // I (the logic half of H1): only
  reset();
  const picture = sceneCanvas(sc);
  const frame = { w: 800, h: 600 };
  const O1 = await PIPE.splitPicture(picture, frame, { parts: PARTS, only: { parts: [1, 1, 9, -1, 'x'] } });
  t.check('only {parts:[1]}: one call, only House, no plate', STUB.log.length === 1 && O1.layers.length === 1 && O1.layers[0].name === 'House' && O1.plateFailed === false && O1.pieces.cuts[1] && !O1.pieces.cuts[0], [STUB.log.length, O1.layers.map((l) => l.name)], '1 call, House');
  STUB.log = [];
  const O2 = await PIPE.splitPicture(picture, frame, { parts: PARTS, only: { plate: true } });
  t.check('only {plate:true}: one plate call, no layers, pieces.plate set', STUB.log.length === 1 && STUB.log[0].purpose === 'plate' && O2.layers.length === 0 && !!O2.pieces.plate, [STUB.log.length, O2.layers.length], 'plate only');
  let eNone = null;
  try { await PIPE.splitPicture(picture, frame, { parts: PARTS, only: { parts: [7] } }); } catch (e) { eNone = e; }
  t.check('only with nothing valid: Nothing to try again.', eNone && eNone.message === 'Nothing to try again.', eNone && eNone.message, 'Nothing to try again.');

  // F: Stopped.
  reset();
  const dead = new AbortController(); dead.abort();
  const before = STUB.log.length;
  let g1 = null; let r1 = null;
  try { await PIPE.generateDoc({ prompt: 'a lighthouse', aspect: '1:1', size: '1K', signal: dead.signal }); } catch (e) { g1 = e; }
  try { await PIPE.rebuildPicture(sceneCanvas(sc), { doc: S.svgDoc, signal: dead.signal }); } catch (e) { r1 = e; }
  t.check('F already-aborted signal: generateDoc and rebuildPicture reject Stopped. (no status) and send nothing', g1 && g1.message === 'Stopped.' && g1.status === undefined && r1 && r1.message === 'Stopped.' && r1.status === undefined && STUB.log.length === before, [g1 && g1.message, r1 && r1.message, STUB.log.length - before], 'Stopped. x2, 0 calls');
  STUB.delay = 400;
  const c1 = new AbortController();
  const t1 = performance.now();
  setTimeout(() => c1.abort(), 60);
  let g2 = null;
  try { await PIPE.generateDoc({ prompt: 'a lighthouse', aspect: '1:1', size: '1K', signal: c1.signal }); } catch (e) { g2 = e; }
  const dt1 = performance.now() - t1;
  const c2 = new AbortController();
  const t2 = performance.now();
  setTimeout(() => c2.abort(), 60);
  let r2 = null;
  try { await PIPE.rebuildPicture(sceneCanvas(sc), { doc: S.svgDoc, signal: c2.signal }); } catch (e) { r2 = e; }
  const dt2 = performance.now() - t2;
  STUB.delay = 25;
  t.check('F abort during a slow answer: both reject Stopped. (no status) before the answer would come', g2 && g2.message === 'Stopped.' && g2.status === undefined && r2 && r2.message === 'Stopped.' && r2.status === undefined && dt1 < 380 && dt2 < 380, [g2 && g2.message, r2 && r2.message, f1(dt1), f1(dt2)], 'Stopped. in about 60-200 ms');
  t.info(`H calls: probe ${H1.log.length}, 402-last ${H2.log.length}, 402-first ${H3.log.length}, 429 ${H4.log.length}, plate-fail ${H5.log.length}`);
}

async function test16(t) {
  const sc = { w: 800, h: 600, ox: 0, oy: 0 };
  STUB.scene = sc; STUB.mode = 'alpha'; STUB.log = []; STUB.failTimes = {};
  // V0.1: the page has no server mode, so the two calls only a server could answer are gone
  t.check('getStatus is gone', API.getStatus === undefined, typeof API.getStatus, 'undefined');
  STUB.callLog = JSON.stringify([{ ts: '2026-12-14T10:00:00Z', what: 'Picture', model: 'stub', ms: 10, cost: 0.045, ok: true }]);
  const log = await API.requestLog(5);
  t.check('requestLog shape', Array.isArray(log.entries) && log.entries[0].what === 'Picture' && log.total === 0.045, log, 'entries + total');
  t.check('requestSvgLayers is gone', API.requestSvgLayers === undefined, typeof API.requestSvgLayers, 'undefined');
  const det = await PIPE.detectParts(sceneCanvas(sc));
  t.check('detectParts: parts, background, cost', det.parts.length === 3 && det.parts[0].name === 'Star' && typeof det.background === 'string' && near(det.cost, 0.0021, 1e-9), det, '3 parts, cost 0.0021');
  const gen = await PIPE.generateDoc({ prompt: 'A small harbour town at dusk, cut paper style, warm light', aspect: '3:2', size: '1K' });
  t.check('generateDoc: one layer, source nb3, prompt kept, name = first 5 words', gen.doc.layers.length === 1 && gen.doc.meta.source === 'nb3' && gen.doc.meta.prompt.startsWith('A small harbour') && gen.doc.name === 'A small harbour town at dusk' && near(gen.cost, 0.045, 1e-9), [gen.doc.layers.length, gen.doc.meta, gen.doc.name, gen.cost], 'doc with nb3 meta');
  // feature E: tidy names
  const NAMES = [['A flat paper-cut illustration: a lighthouse', 'A flat paper-cut illustration'], ['red boat', 'Red boat'], ['A cat, sitting on the', 'A cat'], ['Sun.', 'Sun'], ['', 'Picture'], ['סירה אדומה בים', 'סירה אדומה בים']];
  const gotNames = NAMES.map(([p]) => PIPE.nameFromPrompt(p));
  t.check('E nameFromPrompt: the table of six prompts', NAMES.every(([, want], i) => gotNames[i] === want), gotNames, NAMES.map((n) => n[1]));
  STUB.detectParts = [{ name: 'red sailboat', description: 'a red boat on the water' }, { name: 'cloud', description: 'a white cloud, top left' }, { name: 'cloud', description: 'a small cloud, right' }];
  const det2 = await PIPE.detectParts(sceneCanvas(sc));
  STUB.detectParts = null;
  t.check('E detectParts: names tidied to Red sailboat, Cloud, Cloud 2; descriptions kept', det2.parts.map((p) => p.name).join('|') === 'Red sailboat|Cloud|Cloud 2' && det2.parts.map((p) => p.description).join('|') === 'a red boat on the water|a white cloud, top left|a small cloud, right', det2.parts, 'Red sailboat|Cloud|Cloud 2');
  const gen2 = await PIPE.generateDoc({ prompt: 'A flat paper-cut illustration: a lighthouse', aspect: '3:2', size: '1K' });
  t.check('E generateDoc names the document with the same rule', gen2.doc.name === 'A flat paper-cut illustration', gen2.doc.name, 'A flat paper-cut illustration');
  t.check('generateDoc: the picture came back at 1024 wide, frame follows', gen.doc.frame.w === 1024 && gen.doc.frame.h === 683, gen.doc.frame, { w: 1024, h: 683 });
  const flat = sceneCanvas({ w: 1000, h: 640, ox: 100, oy: 20 });
  STUB.scene = { w: 1000, h: 640, ox: 100, oy: 20 };
  const rb = await PIPE.rebuildPicture(flat, { doc: S.svgDoc, extra: 'keep it bright' });
  const rbc = await R.canvasFromDataURL(rb.image);
  t.check('rebuildPicture: the answer comes back cropped to the picture ratio', near(rbc.width / rbc.height, 1000 / 640, 0.01) && near(rb.cost, 0.045, 1e-9), [rbc.width, rbc.height, rb.cost], 'ratio 1.5625');
  const rq = STUB.log[STUB.log.length - 1];
  t.check('rebuildPicture: sent purpose rebuild with the new words and the extra line', rq.purpose === 'rebuild' && rq.prompt.startsWith('Edit this picture.') && !rq.prompt.includes('Changes made by hand') && rq.prompt.endsWith('\nAlso: keep it bright'), rq.prompt.slice(-60), 'starts Edit this picture., ends Also: keep it bright');
  // errors
  STUB.scene = sc;
  let e422 = null;
  STUB.mode = '422';
  try { await API.requestImage({ prompt: 'x', images: [sceneCanvas(sc).toDataURL('image/png')], background: 'transparent', purpose: 'cutout', aspect: '4:3' }); } catch (e) { e422 = e; }
  t.check('non-2xx: Error carries the server sentence and the status', e422 && e422.status === 422 && /background is not supported/.test(e422.message), e422 && [e422.status, e422.message], '422 + sentence');
  let e400 = null;
  try { await API.requestImage({ prompt: '   ' }); } catch (e) { e400 = e; }
  t.check('400 sentence from the server', e400 && e400.status === 400 && e400.message === 'Write a prompt first.', e400 && [e400.status, e400.message], '400 Write a prompt first.');
  const UNREACHABLE = 'The browser could not reach openrouter.ai. Check your connection.';
  STUB.down = true;
  let eDown = null;
  try { await API.requestImage({ prompt: 'a lighthouse' }); } catch (e) { eDown = e; }
  STUB.down = false;
  t.check('fetch failure: the could-not-reach sentence', eDown && eDown.message === UNREACHABLE, eDown && eDown.message, UNREACHABLE);
  // OpenRouter out of reach during a split stops at once and says so
  STUB.down = true;
  const dead = await runSplit('alpha');
  STUB.down = false;
  t.check('split with openrouter.ai out of reach: one sentence, no hammering', dead.error && dead.error.message === UNREACHABLE && dead.log.length === 0, [dead.error && dead.error.message, dead.log.length], 'sentence, 0 calls logged');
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

// ---- 20. C2 (QA-A 3): a project file with a hostile `t` is cleaned field by field from T0

async function test20(t) {
  const base = JSON.parse(projectText(await docFromImageDataURL(opaquePicture(40, 30).toDataURL('image/png'), 'Hostile')));
  const open = (tt) => {
    const o = JSON.parse(JSON.stringify(base));
    o.layers.forEach((l) => { l.t = tt; });
    return docFromProjectText(JSON.stringify(o));
  };
  // JSON.parse turns 1e999 into Infinity, so the hostile text is written by hand
  const raw = JSON.stringify(base).replace(/"t":\{[^}]*\}/g, '"t":{"x":1e999,"y":"abc","z":1e300,"opacity":5,"sx":0,"sy":-1,"rz":"9","junk":1}');
  t.check('the hostile text really reads as Infinity', JSON.parse(raw).layers[0].t.x === Infinity, JSON.parse(raw).layers[0].t.x, Infinity);
  const doc = await docFromProjectText(raw);
  const want = { x: 0, y: 0, z: 1e300, rx: 0, ry: 0, rz: 0, sx: 0.01, sy: 0.01, opacity: 1 };
  const same = (a, b) => Object.keys(want).every((k) => a[k] === b[k]) && Object.keys(a).length === Object.keys(b).length;
  t.check('x Infinity, y text, rz text, junk key, opacity 5, sx 0, sy -1, z 1e300', same(doc.layers[0].t, want), doc.layers[0].t, want);
  t.check('every number in t is finite', Object.values(doc.layers[0].t).every(Number.isFinite), doc.layers[0].t, 'finite');
  const good = { x: 41, y: -7.5, z: 12, rx: 10, ry: -20, rz: 12, sx: 1.2, sy: 2, opacity: 0.4 };
  const okDoc = await open(good);
  t.check('a clean t passes through unchanged', same(okDoc.layers[0].t, good), okDoc.layers[0].t, good);
  const noT = await open(null);
  t.check('a missing or non-object t is T0', same(noT.layers[0].t, T0), noT.layers[0].t, T0);
  const top = await open({ sx: 1e9, sy: 11, opacity: -3 });
  t.check('too large scales clamp to 10, negative opacity to 0', top.layers[0].t.sx === 10 && top.layers[0].t.sy === 10 && top.layers[0].t.opacity === 0, top.layers[0].t, { sx: 10, sy: 10, opacity: 0 });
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
  await runTest(19, 'feature F and H: Stopped., the probe, 402 keeps paid work, 429, plate failure, only', test19);
  await runTest(20, 'C2: a hostile transform in a project file is cleaned from T0', test20);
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

// v02-game.mjs - what V02-play, V02-feel and V02-audio share: opening Sample 01, reading window.__game.state() (only
// reading), real taps and keys on the tile buttons, playing a level out with the checks' own solver, page-side probes
// that listen to the sound and drawing of the browser, and a PNG reader. Contracts: docs/v0.2/PLAN.md 3.4 to 3.8.
import zlib from 'node:zlib';
import { openPage, rectOf, tapAt, sleep, has } from './v02-lib.mjs';
import * as V from './v02-solver.mjs';

export const SAMPLE = 'nano-banana-studio/game-studio/samples/sample-01/';
export const GAME_PAGE = SAMPLE + 'index.html';
export const STUDIO_PAGE = 'nano-banana-studio/game-studio/index.html';
export const STORE_KEY = 'nb3.game.sample-01';
export const WIDE = { width: 1440, height: 900 };
export const PHONE = { width: 390, height: 844, touch: true };
export const LOW = { width: 844, height: 390, touch: true };
export const NO_WEBGL_WORDS = 'This game needs WebGL, and this browser cannot start it.';

export const tileSel = (i) => `#tiles button.tile[data-c="${V.col(i)}"][data-r="${V.row(i)}"]`;
export const tileName = (i) => `tile (${V.col(i)},${V.row(i)})`;
export const startAngles = (level) => V.boardOf(V.TABLE[level - 1]).angles.join('');

/** The missing piece of the product a browser check needs first, or null. */
export const missing = (...files) => files.filter((f) => !has(f));

// ---------------------------------------------------------------- pages

/**
 * The pages of one run. Every page's requests, openrouter calls and console errors are kept for SAFE 4 and SAFE 5
 * (a page opened with expectErrors keeps its errors out of that list, for the no-WebGL cases).
 */
export function session(site) {
  const log = { outside: new Set(), openrouter: [], errors: [], pages: 0 };
  const open = new Set();
  const harvest = async (b) => {
    if (!open.delete(b)) return;
    for (const u of b.outside()) log.outside.add(u);
    for (const c of b.openrouter) log.openrouter.push(c.url);
    if (!b.expectErrors) for (const e of b.siteErrors()) log.errors.push(`${b.label}: ${e}`);
    await b.close();
  };
  return {
    log,
    /** A new browser (fresh storage) on the game page with `query`, or on `url`; waits for the game to be there. */
    async open({ query = '', url, label = query, wait = true, expectErrors = false, ...opts } = {}) {
      const b = await openPage(opts);
      b.label = label || url || 'page';
      b.expectErrors = expectErrors;
      open.add(b);
      log.pages++;
      try {
        await b.visit(url || site.at(GAME_PAGE) + query, { timeout: 60000 });
        if (wait) await until(b, "s.phase !== 'loading'", { timeout: 60000, what: 'the game to start' });
      } catch (e) {
        await harvest(b);
        throw e;
      }
      return b;
    },
    close: harvest,
    async closeAll() { for (const b of [...open]) await harvest(b); },
  };
}

/**
 * Why the game cannot be checked at all, or null: no page, no test hook from the first line of main.js (PLAN 3.8), or a
 * page that never leaves "loading". Asked once before a browser check, so that a missing part costs one wait, not one per point.
 */
export async function unready(ses, site) {
  const b = await ses.open({ ...WIDE, query: '?level=1&anim=0', wait: false, label: 'first look' });
  try {
    const status = site.hits.filter((h) => h.path.endsWith('sample-01/index.html')).pop()?.status;
    if (!has(GAME_PAGE)) return `the game is missing: ${GAME_PAGE} (the server answered ${status})`;
    try { await b.waitFor('window.__game && window.__game.state()', 30000); } catch { return `the game has no window.__game after 30 s (errors: ${b.siteErrors().slice(0, 3).join(' | ') || 'none'})`; }
    try { await b.waitFor("window.__game.state().phase !== 'loading'", 60000); } catch { return `the game is still loading after 60 s (errors: ${b.siteErrors().slice(0, 3).join(' | ') || 'none'})`; }
    return null;
  } finally {
    await ses.close(b);
  }
}

// ---------------------------------------------------------------- state

const inFrame = (frame) => (frame ? `document.querySelector(${JSON.stringify(frame)}).contentWindow` : 'window');

export const stateOf = (b, frame) => b.eval(`${inFrame(frame)}.__game.state()`);

/** Waits until `expr` (over the state `s`) holds, then returns the state. The error says what was waited for. */
export async function until(b, expr, { timeout = 30000, what = expr, frame } = {}) {
  try {
    await b.waitFor(`(() => { const w = ${inFrame(frame)}; const s = w && w.__game && w.__game.state(); return Boolean(s) && (${expr}); })()`, timeout, 100);
  } catch {
    const last = await b.eval(`(() => { try { const s = ${inFrame(frame)}.__game.state(); return { phase: s.phase, level: s.level, busy: s.busy, turns: s.turns, paused: s.paused }; } catch (e) { return 'no window.__game: ' + e.message; } })()`).catch((e) => e.message);
    throw new Error(`waited ${timeout / 1000} s for ${what}; last state ${JSON.stringify(last)}`);
  }
  return stateOf(b, frame);
}

/** Two animation frames: enough for the page to have answered an input. */
export const settle = (b, frames = 2) => b.eval(`new Promise((done) => { let n = ${frames}; const f = () => (--n <= 0 ? done(true) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);

/** The state once the board no longer moves (the tile rects stay the same and nothing is busy). */
export async function steady(b, tries = 60) {
  let prev = '';
  for (let k = 0; k < tries; k++) {
    await settle(b);
    const s = await stateOf(b);
    const key = JSON.stringify(s.tileRects);
    if (key === prev && !s.busy) return s;
    prev = key;
    await sleep(150);
  }
  return stateOf(b);
}

// ---------------------------------------------------------------- the page

export const textOf = (b, sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);
/** aria-label, else the text, else the title. */
export const nameOf = (b, sel) => b.eval(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); return e ? (e.getAttribute('aria-label') || e.textContent || e.title || '').replace(/\\s+/g, ' ').trim() : null; })()`);

const VISIBLE = `(e) => {
  if (!e || !e.getClientRects().length) return false;
  const win = e.ownerDocument.defaultView;
  for (let x = e; x && x.nodeType === 1; x = x.parentElement) { const c = win.getComputedStyle(x); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) return false; }
  const r = e.getBoundingClientRect();
  return r.width > 0 && r.height > 0 && r.bottom > 0 && r.right > 0 && r.top < win.innerHeight && r.left < win.innerWidth;
}`;
/** Whether the element is on screen: rendered, not hidden or see-through, inside its window (or the frame's). */
export const visible = (b, sel, frame) => b.eval(`(${VISIBLE})(${frame ? `${inFrame(frame)}.document` : 'document'}.querySelector(${JSON.stringify(sel)}))`);

/** All visible buttons and links: name, size, whether a tile. */
export const buttons = (b) => b.eval(`(() => { const seen = ${VISIBLE}; return [...document.querySelectorAll('button, [role="button"], a[href]')].filter(seen).map((e) => { const r = e.getBoundingClientRect(); return { id: e.id, cls: String(e.className), tile: e.classList.contains('tile'), name: (e.getAttribute('aria-label') || e.textContent || e.title || '').replace(/\\s+/g, ' ').trim(), w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }; }); })()`);

/**
 * The painted boxes of the matched elements and what is inside them: text, pictures, buttons and filled or bordered
 * boxes. A transparent or lightly dimming layer that covers the whole window does not count.
 */
export const ink = (b, selectors) => b.eval(`(() => {
  const seen = ${VISIBLE};
  const alpha = (c) => { const m = /rgba?\\(([^)]*)\\)/.exec(c || ''); if (!m) return 0; const p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? parseFloat(p[3]) : 1; };
  const out = [];
  for (const root of document.querySelectorAll(${JSON.stringify(selectors)})) {
    for (const e of [root, ...root.querySelectorAll('*')]) {
      if (!seen(e)) continue;
      const c = getComputedStyle(e);
      const r = e.getBoundingClientRect();
      const picture = /^(img|svg|canvas|video)$/i.test(e.tagName);
      const painted = picture || e.tagName === 'BUTTON' || alpha(c.backgroundColor) > 0.05 || c.backgroundImage !== 'none' || (parseFloat(c.borderTopWidth) > 0 && alpha(c.borderTopColor) > 0.05);
      const whole = r.width >= innerWidth * 0.95 && r.height >= innerHeight * 0.95;
      if (painted && !(whole && !picture && alpha(c.backgroundColor) < 0.5)) out.push({ what: e.tagName.toLowerCase() + (e.id ? '#' + e.id : ''), x: r.x, y: r.y, w: r.width, h: r.height });
      for (const n of e.childNodes) {
        if (n.nodeType !== 3 || !n.textContent.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const q of range.getClientRects()) out.push({ what: 'text "' + n.textContent.trim().slice(0, 30) + '"', x: q.x, y: q.y, w: q.width, h: q.height });
      }
    }
  }
  return out;
})()`);

/** The boxes that overlap [x, y, w, h] by more than `slack` pixels in both directions. */
export const overlaps = (boxes, [x, y, w, h], slack = 1) => boxes.filter((q) => Math.min(q.x + q.w, x + w) - Math.max(q.x, x) > slack
  && Math.min(q.y + q.h, y + h) - Math.max(q.y, y) > slack);

export const cardFacts = (b) => b.eval(`(() => {
  const t = (s) => { const e = document.querySelector(s); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; };
  return { line: t('#cardLine'), turns: t('#cardTurns'), next: t('#btnNext'), again: t('#btnAgain'),
    stars: document.querySelectorAll('#card .star.is-on').length, focus: document.activeElement ? document.activeElement.id : null };
})()`);

// ---------------------------------------------------------------- input

/** A real tap (finger on a touch page, mouse elsewhere) in the middle of a tile button, which must be on top there. */
export async function tapTile(b, i, { cover = true } = {}) {
  const r = await rectOf(b, tileSel(i), { scroll: false });
  if (!r || !r.w || !r.h) throw new Error(`no button for ${tileName(i)}`);
  if (cover) {
    const over = await b.eval(`(() => { const t = document.querySelector(${JSON.stringify(tileSel(i))}); const e = document.elementFromPoint(${r.cx}, ${r.cy});
      return e === t || t.contains(e) ? '' : e ? e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') : 'nothing'; })()`);
    if (over) throw new Error(`${tileName(i)} is covered by ${over}`);
  }
  await tapAt(b, r.cx, r.cy);
  return r;
}

/** A tap that must count as a turn: waits for the turn count and for the board to rest (or for the win to begin). */
export async function turnTap(b, i) {
  const s0 = await stateOf(b);
  await tapTile(b, i);
  return until(b, `s.turns >= ${s0.turns + 1} && (!s.busy || s.phase !== 'play')`, { what: `turn ${s0.turns + 1} after a tap on ${tileName(i)}` });
}

/**
 * Plays the level on screen out with the taps the checks' solver works out from state().angles (the fewest turns; for
 * level 4 with all acorns; `choose(board, angles)` picks another trail). The last tap is the winning one; `before` is
 * the state seen just before it.
 */
export async function playOut(b, { choose } = {}) {
  const s = await until(b, "s.phase === 'play' && !s.busy", { timeout: 60000, what: 'a level ready to play' });
  const board = V.boardOf(V.TABLE[s.level - 1]);
  const sol = choose ? choose(board, s.angles) : V.bestSolution(board, s.angles, board.level.needAllAcorns);
  if (!sol) throw new Error(`level ${s.level}: the solver sees no way from the board shown (${s.angles.join('')})`);
  const taps = V.tapsFor(board, s.angles, sol);
  if (!taps.length) throw new Error(`level ${s.level}: the board shown is solved already`);
  let before = null;
  for (let k = 0; k < taps.length; k++) {
    if (k === taps.length - 1) {
      const t = await stateOf(b);
      before = { phase: t.phase, won: t.trail.won, turns: t.turns };
    }
    await turnTap(b, taps[k]);
  }
  return { level: s.level, board, sol, taps, need: taps.length, before, angles: s.angles, turns0: s.turns };
}

// ---------------------------------------------------------------- the keyboard

export const focusedTile = (b) => b.eval(`(() => { const e = document.activeElement; return e && e.matches('button.tile') ? Number(e.dataset.r) * 5 + Number(e.dataset.c) : null; })()`);

export async function tabToGrid(b) {
  for (let k = 0; k < 25; k++) {
    await b.key('Tab');
    const i = await focusedTile(b);
    if (i !== null) return i;
  }
  throw new Error('25 times Tab never reaches a tile button');
}

export const tileBoxes = (b) => b.eval(`Array.from({ length: 15 }, (_, i) => { const e = document.querySelector('#tiles button.tile[data-c="' + (i % 5) + '"][data-r="' + Math.floor(i / 5) + '"]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })`);

const DIRS = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] };

/** The tile seen next to `i` in the direction of an arrow key, or null. */
export function seenNext(boxes, i, key) {
  const [dx, dy] = DIRS[key];
  const [x, y, w, h] = boxes[i];
  const cx = x + w / 2;
  const cy = y + h / 2;
  let best = null;
  boxes.forEach((q, j) => {
    if (j === i || !q) return;
    const ax = q[0] + q[2] / 2 - cx;
    const ay = q[1] + q[3] / 2 - cy;
    const along = ax * dx + ay * dy;
    const across = Math.abs(ax * dy) + Math.abs(ay * dx);
    if (along > 1 && across < (dx ? h : w) / 2 && (!best || along < best.along)) best = { j, along };
  });
  return best ? best.j : null;
}

/** Arrow keys from `from` to `to`, each step checked against what is seen. */
export async function arrowsTo(b, boxes, from, to) {
  let at = from;
  for (let k = 0; k < 12 && at !== to; k++) {
    const ax = boxes[to][0] - boxes[at][0];
    const ay = boxes[to][1] - boxes[at][1];
    const key = Math.abs(ax) > boxes[at][2] / 2 ? (ax > 0 ? 'ArrowRight' : 'ArrowLeft') : (ay > 0 ? 'ArrowDown' : 'ArrowUp');
    const want = seenNext(boxes, at, key);
    await b.key(key);
    const now = await focusedTile(b);
    if (now !== want) throw new Error(`${key} from ${tileName(at)} went to ${now === null ? 'no tile' : tileName(now)}, not ${tileName(want)}`);
    at = now;
  }
  if (at !== to) throw new Error(`the arrows do not reach ${tileName(to)}`);
  return at;
}

// ---------------------------------------------------------------- what the page is doing (probes, installed by `before`)

/**
 * Listens to the browser's sound system: how many contexts are made, the frequencies given to oscillators, the start of
 * every oscillator or noise, and the output level (an analyser beside the destination, read every 20 ms).
 */
export const SOUND_PROBE = `(() => {
  const spy = window.__v02 = { contexts: 0, freqs: [], starts: [], peaks: [] };
  const AC = window.AudioContext;
  if (!AC) return;
  window.AudioContext = class extends AC { constructor(...a) { super(...a); spy.contexts++; } };
  if (window.webkitAudioContext) window.webkitAudioContext = window.AudioContext;
  const freq = new WeakSet();
  const make = BaseAudioContext.prototype.createOscillator;
  BaseAudioContext.prototype.createOscillator = function () { const o = make.call(this); freq.add(o.frequency); return o; };
  const Osc = window.OscillatorNode;
  window.OscillatorNode = class extends Osc { constructor(c, o) { super(c, o); freq.add(this.frequency); if (o && o.frequency) spy.freqs.push(o.frequency); } };
  for (const m of ['setValueAtTime', 'linearRampToValueAtTime', 'exponentialRampToValueAtTime', 'setTargetAtTime']) {
    const f = AudioParam.prototype[m];
    AudioParam.prototype[m] = function (v, ...r) { if (freq.has(this)) spy.freqs.push(v); return f.call(this, v, ...r); };
  }
  const value = Object.getOwnPropertyDescriptor(AudioParam.prototype, 'value');
  Object.defineProperty(AudioParam.prototype, 'value', { configurable: true, enumerable: true, get: value.get, set(v) { if (freq.has(this)) spy.freqs.push(v); value.set.call(this, v); } });
  const start = AudioScheduledSourceNode.prototype.start;
  AudioScheduledSourceNode.prototype.start = function (...a) { if (!(this.context instanceof OfflineAudioContext)) spy.starts.push(performance.now()); return start.apply(this, a); };
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    const out = connect.call(this, to, ...rest);
    const ctx = this.context;
    if (to === ctx.destination && !(ctx instanceof OfflineAudioContext)) {
      if (!ctx.__v02an) {
        const an = ctx.__v02an = ctx.createAnalyser();
        an.fftSize = 2048;
        const data = new Float32Array(2048);
        setInterval(() => {
          an.getFloatTimeDomainData(data);
          let m = 0;
          for (let i = 0; i < data.length; i++) m = Math.max(m, Math.abs(data[i]));
          spy.peaks.push([performance.now(), ctx.state === 'running' ? m : 0]);
          if (spy.peaks.length > 6000) spy.peaks.splice(0, 2000);
        }, 20);
      }
      connect.call(this, ctx.__v02an);
    }
    return out;
  };
})();`;

/** Keeps the "rotation" three.js gives its sprites, and the time of every frame drawn. */
export const DRAW_PROBE = `(() => {
  const spy = window.__v02gl = { rotations: [], frames: [] };
  for (const name of ['WebGLRenderingContext', 'WebGL2RenderingContext']) {
    const P = window[name] && window[name].prototype;
    if (!P) continue;
    const { getUniformLocation, uniform1f, clear } = P;
    P.getUniformLocation = function (program, n) { const l = getUniformLocation.call(this, program, n); if (l && n === 'rotation') l.__v02rot = true; return l; };
    P.uniform1f = function (l, v) { if (l && l.__v02rot) { spy.rotations.push([performance.now(), v]); if (spy.rotations.length > 4000) spy.rotations.splice(0, 1000); } return uniform1f.call(this, l, v); };
    P.clear = function (mask) { const t = performance.now(); if (!spy.frames.length || t - spy.frames[spy.frames.length - 1] > 4) spy.frames.push(t); if (spy.frames.length > 6000) spy.frames.splice(0, 2000); return clear.call(this, mask); };
  }
})();`;

/** The loudest output between two page times (performance.now). */
export const loudest = (b, from, to) => b.eval(`Math.max(0, ...window.__v02.peaks.filter(([t]) => t >= ${from} && t <= ${to}).map((p) => p[1]))`);
export const pageNow = (b) => b.eval('performance.now()');

/** Keeps fields of the state every `every` ms in the page: `fields` is the source of (s) => ({...}). */
export async function startSampler(b, fields, every = 15, frame) {
  await b.eval(`(() => { const log = window.__v02log = []; const read = () => { try { const s = ${inFrame(frame)}.__game.state(); log.push(Object.assign({ t: performance.now() }, (${fields})(s))); if (log.length > 8000) log.splice(0, 2000); } catch {} }; clearInterval(window.__v02timer); read(); window.__v02timer = setInterval(read, ${every}); })()`);
}
export const samples = (b) => b.eval('window.__v02log');
export const stopSampler = (b) => b.eval('clearInterval(window.__v02timer)');

// ---------------------------------------------------------------- pictures of the screen

/** An 8 bit RGB or RGBA PNG without interlace (what Chrome's screenshot gives) as { width, height, bpp, data }. */
export function decodePng(buf) {
  let pos = 8;
  let width = 0;
  let height = 0;
  let type = 0;
  const parts = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const tag = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (tag === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      type = data[9];
      if (data[8] !== 8 || data[12] !== 0 || (type !== 2 && type !== 6)) throw new Error('decodePng: a PNG of another kind');
    } else if (tag === 'IDAT') parts.push(data);
    else if (tag === 'IEND') break;
    pos += 12 + len;
  }
  const bpp = type === 6 ? 4 : 3;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(parts));
  const out = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = y * (stride + 1) + 1;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? out[y * stride + x - bpp] : 0;
      const up = y ? out[(y - 1) * stride + x] : 0;
      const c = y && x >= bpp ? out[(y - 1) * stride + x - bpp] : 0;
      let v = raw[line + x];
      if (filter === 1) v += a;
      else if (filter === 2) v += up;
      else if (filter === 3) v += (a + up) >> 1;
      else if (filter === 4) {
        const p = a + up - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? up : c;
      }
      out[y * stride + x] = v & 255;
    }
  }
  return { width, height, bpp, data: out };
}

export async function picture(b) {
  const r = await b.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  return decodePng(Buffer.from(r.data, 'base64'));
}

/** The share of pixels inside [x, y, w, h] that differ by more than `by` in some channel. */
export function changed(p, q, [x, y, w, h], by = 40) {
  let n = 0;
  let all = 0;
  for (let j = Math.max(0, Math.round(y)); j < Math.min(p.height, q.height, Math.round(y + h)); j++) {
    for (let i = Math.max(0, Math.round(x)); i < Math.min(p.width, q.width, Math.round(x + w)); i++) {
      const a = j * p.width * p.bpp + i * p.bpp;
      const c = j * q.width * q.bpp + i * q.bpp;
      all++;
      if (Math.abs(p.data[a] - q.data[c]) > by || Math.abs(p.data[a + 1] - q.data[c + 1]) > by || Math.abs(p.data[a + 2] - q.data[c + 2]) > by) n++;
    }
  }
  return all ? n / all : 0;
}

/** The inner part of a rect (a share of its size around the middle). */
export const inner = ([x, y, w, h], share = 0.6) => [x + (w * (1 - share)) / 2, y + (h * (1 - share)) / 2, w * share, h * share];

/** The mean colour over some rects: [r, g, b]. */
export function meanColour(p, rects) {
  const sum = [0, 0, 0];
  let n = 0;
  for (const [x, y, w, h] of rects) {
    for (let j = Math.max(0, Math.round(y)); j < Math.min(p.height, Math.round(y + h)); j += 2) {
      for (let i = Math.max(0, Math.round(x)); i < Math.min(p.width, Math.round(x + w)); i += 2) {
        const a = j * p.width * p.bpp + i * p.bpp;
        sum[0] += p.data[a];
        sum[1] += p.data[a + 1];
        sum[2] += p.data[a + 2];
        n++;
      }
    }
  }
  return sum.map((v) => Math.round(v / Math.max(1, n)));
}

// ---------------------------------------------------------------- a parent page for the game

/** Serves a page of the same origin that holds the game in a frame and keeps every message the game posts. */
export function harnessPages(site) {
  site.override('nano-banana-studio/__v02-harness.html', () => ({ type: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><title>v02 harness</title>
<style>html,body{margin:0}iframe{border:0;display:block}#game{width:100vw;height:100vh}#sib{position:absolute;left:-400px;width:10px;height:10px}</style>
<iframe id="game"></iframe><iframe id="sib" src="./__v02-sib.html"></iframe>
<script>window.__msgs = []; addEventListener('message', (e) => window.__msgs.push({ data: e.data, fromGame: e.source === document.getElementById('game').contentWindow, origin: e.origin }));</script>` }));
  site.override('nano-banana-studio/__v02-sib.html', () => ({ type: 'text/html; charset=utf-8', body: `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><script>window.poke = (m) => parent.document.getElementById('game').contentWindow.postMessage(m, location.origin);</script>` }));
}

/** Opens the harness and loads the game into its frame; waits for the game's state. */
export async function openHarness(ses, site, { query = '?anim=0', ...opts } = {}) {
  harnessPages(site);
  const b = await ses.open({ url: site.at('nano-banana-studio/__v02-harness.html'), wait: false, label: 'in a frame ' + query, ...opts });
  await b.eval(`document.getElementById('game').src = './game-studio/samples/sample-01/index.html${query}'`);
  await until(b, "s.phase !== 'loading'", { frame: '#game', timeout: 60000, what: 'the game in the frame' });
  return b;
}

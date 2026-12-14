// pipeline.js — Nano Banana 3 at work: make a picture, find its parts, split it into layers,
// rebuild it (NB3.md §3). It works on canvases that main.js hands it, never on the stage.
import { requestImage, requestDetect } from './api.js';
import { KEYS, hasRealAlpha, keyOut, pickKey } from './keying.js';
import {
  alphaBox, bleedEdges, context2d, cropCanvas, decodeImage, encodeBitmapURL, hydrateLayer, newCanvas, scaleCanvas,
} from '../io/raster.js';
import { docFromImageDataURL } from '../io/import.js';
import { makeLayer } from '../model.js';

/** The 14 aspect ratios Nano Banana 3 accepts. */
export const ASPECTS = ['1:1', '1:4', '1:8', '2:3', '3:2', '3:4', '4:1', '4:3', '4:5', '5:4', '8:1', '9:16', '16:9', '21:9'];

/** Dollars per call, for estimates only. */
export const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135, detect: 0.002 };

/** When true, a cut-out first asks for real transparency and falls back to a key colour by itself. */
export const AUTO_TRIES_ALPHA = true;

const PARALLEL = 3;

// ---------------------------------------------------------------- small helpers

function round6(n) {
  return Math.round(n * 1e6) / 1e6;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function tidy(s) {
  return String(s ?? '').replace(/\s+/g, ' ').trim();
}

/**
 * The supported aspect ratio nearest to a size, compared as log ratios.
 * @param {number} w width.
 * @param {number} h height.
 * @returns {string} one of ASPECTS.
 */
export function closestAspect(w, h) {
  const r = Math.log(w / h);
  let best = ASPECTS[0];
  let bestD = Infinity;
  for (const a of ASPECTS) {
    const [x, y] = a.split(':').map(Number);
    const d = Math.abs(Math.log(x / y) - r);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

/**
 * What a step costs, in dollars, before it is sent.
 * @param {'generate'|'detect'|'split'|'rebuild'} kind the step.
 * @param {{size?: string, parts?: number}} [opts] the picture size, and how many parts for a split.
 * @returns {number} dollars.
 */
export function estimate(kind, { size = '1K', parts = 0 } = {}) {
  const p = PRICE[size] ?? PRICE['1K'];
  const v = kind === 'detect' ? PRICE.detect : kind === 'split' ? (parts + 1) * p : p;
  return Math.round(v * 10000) / 10000;
}

// ---------------------------------------------------------------- prompts

function thing(part) {
  const name = tidy(part.name);
  const description = tidy(part.description);
  return description ? `${name} (${description})` : name;
}

/**
 * Prompt that keeps one part on a flat screen colour.
 * @param {{name: string, description?: string}} part the part.
 * @param {{words: string, hex: string}} key the screen colour.
 * @returns {string} the prompt.
 */
export function isolatePrompt(part, key) {
  return `Edit this picture. Keep only one thing: ${thing(part)}.\n`
    + 'Show it exactly where it is now, at the same size, in the same colours and style, and paint in any piece of it that other things were hiding.\n'
    + `Replace everything else with one flat, even ${key.words} colour (${key.hex}): no shadows, no reflections, no gradients, no texture, no outline, no other objects, no text.`;
}

/**
 * Prompt that keeps one part on a transparent background.
 * @param {{name: string, description?: string}} part the part.
 * @returns {string} the prompt.
 */
export function alphaPrompt(part) {
  return `Edit this picture. Keep only one thing: ${thing(part)}.\n`
    + 'Show it exactly where it is now, at the same size, in the same colours and style, and paint in any piece of it that other things were hiding.\n'
    + 'Remove everything else, so that it stands isolated on a fully transparent background: no shadows, no reflections, no outline, no other objects, no text.';
}

/**
 * Prompt that removes every part and repaints what was behind.
 * @param {{name: string, description?: string}[]} parts the parts.
 * @returns {string} the prompt.
 */
export function platePrompt(parts) {
  return `Edit this picture. Remove these things completely: ${parts.map(thing).join('; ')}.\n`
    + 'Paint what would be behind them so the background continues naturally, as if they were never there.\n'
    + 'Change nothing else: same framing, same style, same colours, same light. Add nothing new.';
}

// ---------------------------------------------------------------- change sheet

const SCALE_TOLERANCE = 0.01 + 1e-9;

function pct(v) {
  return Math.max(1, Math.round(Math.abs(v)));
}

function layerChanges(layer, frame) {
  const t = layer.t;
  const bits = [];
  const dx = (t.x / frame.w) * 100;
  const dy = (t.y / frame.h) * 100;
  const moveX = Math.abs(dx) >= 0.5;
  const moveY = Math.abs(dy) >= 0.5;
  if (moveX && moveY) bits.push(`moved ${pct(dx)}% of the picture width to the ${dx > 0 ? 'right' : 'left'} and ${pct(dy)}% of its height ${dy > 0 ? 'down' : 'up'}`);
  else if (moveX) bits.push(`moved ${pct(dx)}% of the picture width to the ${dx > 0 ? 'right' : 'left'}`);
  else if (moveY) bits.push(`moved ${pct(dy)}% of the picture height ${dy > 0 ? 'down' : 'up'}`);
  if (Math.abs(t.rz) >= 1) bits.push(`rotated ${pct(t.rz)}° ${t.rz > 0 ? 'clockwise' : 'anticlockwise'}`);
  const sx = Math.abs(t.sx);
  const sy = Math.abs(t.sy);
  // "within 1%" includes 1% itself: 1.01 - 1 is 0.010000000000000009 in floating point
  if (Math.abs(sx - 1) > SCALE_TOLERANCE || Math.abs(sy - 1) > SCALE_TOLERANCE) {
    bits.push(Math.abs(sx - sy) <= SCALE_TOLERANCE
      ? `scaled to ${Math.round(((sx + sy) / 2) * 100)}%`
      : `scaled to ${Math.round(sx * 100)}% wide and ${Math.round(sy * 100)}% tall`);
  }
  if (t.sx < 0) bits.push('flipped left to right');
  if (t.sy < 0) bits.push('flipped top to bottom');
  if (t.opacity < 0.98) bits.push(`faded to ${Math.round(t.opacity * 100)}%`);
  const tilt = [];
  if (Math.abs(t.rx) >= 1) tilt.push(`${Math.round(t.rx)}° around the horizontal axis`);
  if (Math.abs(t.ry) >= 1) tilt.push(`${Math.round(t.ry)}° around the vertical axis`);
  if (tilt.length) bits.push(`tilted in 3D (${tilt.join(', ')})`);
  return bits;
}

/**
 * Every layer the user changed by hand, front layer first (like the Layers panel). A layer whose id is not in
 * `doc.meta.baseIds` was added after the picture took the table (PLAN.md feature K); without baseIds nothing is "added".
 * @param {object} doc the Doc as it is now.
 * @returns {{layer: object, kind: 'hidden'|'added'|'changed', bits: string[]}[]} the changes.
 */
function changedLayers(doc) {
  const base = doc.meta && Array.isArray(doc.meta.baseIds) ? doc.meta.baseIds : null;
  const out = [];
  for (const layer of [...doc.layers].reverse()) {
    const added = !!base && !base.includes(layer.id);
    if (!layer.visible) { if (!added) out.push({ layer, kind: 'hidden', bits: [] }); continue; }
    const bits = layerChanges(layer, doc.frame);
    if (added) out.push({ layer, kind: 'added', bits });
    else if (bits.length) out.push({ layer, kind: 'changed', bits });
  }
  return out;
}

/**
 * What the user changed by hand, for the user's eyes only (the Rebuild dialog). Never sent to the model.
 * @param {object} doc the Doc as it is now.
 * @returns {{id: string, name: string, what: string}[]} one entry per changed layer, front first; [] when nothing changed.
 */
export function changeSheet(doc) {
  return changedLayers(doc).map(({ layer, kind, bits }) => ({
    id: layer.id,
    name: layer.name,
    what: kind === 'hidden' ? 'hidden' : kind === 'added' ? 'added' : bits.join('; '),
  }));
}

/**
 * What the user changed by hand, for the model: names only, no directions, no amounts (NB3.md §3.3 amendment).
 * @param {object} doc the Doc as it is now.
 * @returns {string} up to four lines; '' when nothing changed.
 */
export function promptSheet(doc) {
  const all = changedLayers(doc);
  const isFade = (b) => b.startsWith('faded to');
  const pick = (test) => all.filter(test).map((c) => c.layer.name).join(', ');
  const placed = pick((c) => c.kind === 'changed' && c.bits.some((b) => !isFade(b)));
  const added = pick((c) => c.kind === 'added');
  const gone = pick((c) => c.kind === 'hidden');
  const faded = pick((c) => c.kind !== 'hidden' && c.bits.some(isFade));
  const lines = [];
  if (placed) lines.push(`Parts placed by hand — they are already at their final place, size and angle; leave them exactly there and only blend them in: ${placed}.`);
  if (added) lines.push(`Parts added by hand — they belong in the picture exactly where they are; blend them in: ${added}.`);
  if (gone) lines.push(`Parts taken out — they are already gone; do not bring them back: ${gone}.`);
  if (faded) lines.push(`Parts made partly see-through on purpose — keep them see-through: ${faded}.`);
  return lines.join('\n');
}

/**
 * The words sent with the picture to be rebuilt. The picture is the truth: nothing here can be applied as a move.
 * @param {object|null} doc the Doc as it is now (null: no change lines).
 * @param {string} [extra] extra wishes from the user ("Anything else?").
 * @returns {string} the prompt.
 */
export function rebuildPrompt(doc, extra) {
  const lines = [
    'Edit this picture. It is a finished composition: keep every part exactly where it is now, at the same size and angle, in the same colours and style. Do not move, resize, turn, add or remove anything.',
    'Some parts were placed by hand, so they can look cut out or pasted on, and the places they came from can look patched. Fix only that: blend their edges into the scene, give them the shadows and light of the scene, and repaint patched areas so the background continues naturally.',
  ];
  const sheet = doc && typeof doc === 'object' ? promptSheet(doc) : '';
  if (sheet) lines.push(sheet);
  if (tidy(extra)) lines.push('Also: ' + tidy(extra));
  return lines.join('\n');
}

// ---------------------------------------------------------------- sending a picture

/**
 * Prepares a picture to send: made smaller when its long side is over `maxSide`; PNG, unless
 * that is over 6 MB (then JPEG 0.92), or always JPEG 0.85 when `jpeg` is set.
 * @param {HTMLCanvasElement} canvas the picture.
 * @param {number} [maxSide=2048] longest side, in px.
 * @param {boolean} [jpeg=false] force JPEG 0.85.
 * @returns {string} a data URL.
 */
export function toSendable(canvas, maxSide = 2048, jpeg = false) {
  const long = Math.max(canvas.width, canvas.height);
  const c = long > maxSide ? scaleCanvas(canvas, (canvas.width * maxSide) / long, (canvas.height * maxSide) / long) : canvas;
  if (jpeg) return flatten(c).toDataURL('image/jpeg', 0.85);
  const png = c.toDataURL('image/png');
  return png.length > 8e6 ? flatten(c).toDataURL('image/jpeg', 0.92) : png;
}

// JPEG has no alpha: a picture with transparent parts goes onto white first.
function flatten(canvas) {
  const out = newCanvas(canvas.width, canvas.height);
  const x = context2d(out);
  x.fillStyle = '#fff';
  x.fillRect(0, 0, out.width, out.height);
  x.drawImage(canvas, 0, 0);
  return out;
}

/**
 * Gets a picture ready for an image call: scaled down if large, and, when its shape is more
 * than 1.5% off the nearest supported aspect ratio, centred on white paper of that ratio.
 * @param {HTMLCanvasElement} canvas the picture.
 * @param {number} [maxSide=2048] longest side, in px.
 * @returns {{dataURL: string, aspect: string, margins: {l: number, t: number, r: number, b: number}|null}} what to send and the margins to crop off the answer, as fractions.
 */
export function prepareForModel(canvas, maxSide = 2048) {
  const long = Math.max(canvas.width, canvas.height);
  let c = long > maxSide ? scaleCanvas(canvas, (canvas.width * maxSide) / long, (canvas.height * maxSide) / long) : canvas;
  const aspect = closestAspect(c.width, c.height);
  const [aw, ah] = aspect.split(':').map(Number);
  const target = aw / ah;
  const own = c.width / c.height;
  let margins = null;
  if (Math.abs(own / target - 1) > 0.015) {
    let pw = c.width;
    let ph = c.height;
    if (own > target) ph = Math.round(pw / target); else pw = Math.round(ph * target);
    const padded = newCanvas(pw, ph);
    const x = context2d(padded);
    x.fillStyle = '#fff';
    x.fillRect(0, 0, pw, ph);
    const ox = Math.round((pw - c.width) / 2);
    const oy = Math.round((ph - c.height) / 2);
    x.drawImage(c, ox, oy);
    margins = { l: ox / pw, t: oy / ph, r: (pw - c.width - ox) / pw, b: (ph - c.height - oy) / ph };
    c = padded;
  }
  return { dataURL: toSendable(c, Infinity), aspect, margins };
}

// Takes the white margins off an answer, by fractions, whatever size the answer has.
function cropMargins(canvas, margins) {
  if (!margins) return canvas;
  const w = canvas.width;
  const h = canvas.height;
  const x = Math.round(margins.l * w);
  const y = Math.round(margins.t * h);
  return cropCanvas(canvas, { x, y, w: w - x - Math.round(margins.r * w), h: h - y - Math.round(margins.b * h) });
}

function isFatal(e) {
  return !!e && (e.status === 0 || [401, 402, 403, 503].includes(e.status));
}

// ---------------------------------------------------------------- generate and detect

const JOINING = new Set(['a', 'an', 'the', 'of', 'on', 'in', 'at', 'with', 'and', 'to', 'for', 'by', 'under', 'over', 'from']);

/**
 * A short name for a picture made from a prompt (NB3.md §3.3): the text before the first stop mark when that is 2 to 6
 * words, else the first 5 words; no trailing joining words; at most 40 characters cut at a word; capital first letter.
 * @param {string} prompt the prompt.
 * @returns {string} the name, or 'Picture'.
 */
export function nameFromPrompt(prompt) {
  const text = tidy(prompt);
  if (!text) return 'Picture';
  let words = text.split(/[.:;,!?—\n]/)[0].trim().split(/\s+/).filter(Boolean);
  if (words.length < 2 || words.length > 6) words = text.replace(/[.:;,!?—]/g, ' ').split(/\s+/).filter(Boolean).slice(0, 5);
  while (words.length > 1 && JOINING.has(words[words.length - 1].toLowerCase())) words.pop();
  let name = words.join(' ');
  if (name.length > 40) { name = name.slice(0, 40); const cut = name.lastIndexOf(' '); if (cut > 0) name = name.slice(0, cut); }
  return name ? name.charAt(0).toUpperCase() + name.slice(1) : 'Picture';
}

/**
 * Tidies the part names the model gave: single spaces, capital first Latin letter, at most 40 characters cut at a word,
 * unique in the list (`Cloud`, `Cloud 2`).
 * @param {string[]} names the names as given.
 * @returns {string[]} the tidy names, same order.
 */
export function tidyPartNames(names) {
  const used = new Set();
  return names.map((raw) => {
    let name = tidy(raw);
    if (name.length > 40) { name = name.slice(0, 40); const cut = name.lastIndexOf(' '); if (cut > 0) name = name.slice(0, cut); }
    if (/^[a-z]/.test(name)) name = name.charAt(0).toUpperCase() + name.slice(1);
    if (!name) name = 'Part';
    let out = name;
    let k = 1;
    while (used.has(out.toLowerCase())) { k += 1; out = `${name} ${k}`; }
    used.add(out.toLowerCase());
    return out;
  });
}

/**
 * Makes a new picture from a prompt and opens it as a one-layer document.
 * @param {object} args
 * @param {string} args.prompt what to draw.
 * @param {string} [args.aspect] one of ASPECTS.
 * @param {string} [args.size] '1K', '2K' or '4K'.
 * @param {AbortSignal} [args.signal] Stop: rejects with `Stopped.`.
 * @returns {Promise<{doc: object, cost: number}>} the document and what the call cost.
 */
export async function generateDoc({ prompt, aspect, size, signal } = {}) {
  if (!tidy(prompt)) throw new Error('Write a prompt first.');
  const res = await requestImage({ prompt, aspect, size, purpose: 'generate', signal });
  const doc = await docFromImageDataURL(res.image, nameFromPrompt(prompt));
  doc.meta.source = 'nb3';
  doc.meta.prompt = prompt;
  return { doc, cost: res.cost || 0 };
}

/**
 * Asks which separate things a picture holds, nearest first.
 * @param {HTMLCanvasElement} pictureCanvas the picture.
 * @returns {Promise<{parts: {name: string, description: string}[], background: string, cost: number}>} the list.
 */
export async function detectParts(pictureCanvas) {
  const res = await requestDetect({ image: toSendable(pictureCanvas, 1024, true) });
  const list = Array.isArray(res.parts) ? res.parts : [];
  const names = tidyPartNames(list.map((p) => p && p.name));
  return { parts: list.map((p, i) => ({ ...p, name: names[i] })), background: res.background, cost: res.cost || 0 };
}

// ---------------------------------------------------------------- split

// A real transparent answer: some see-through area, and something solid left.
function usableAlpha(canvas) {
  if (!hasRealAlpha(canvas)) return false;
  const d = context2d(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
  const n = d.length / 4;
  let clear = 0;
  let solid = 0;
  for (let i = 3; i < d.length; i += 4) {
    if (d[i] < 128) clear++;
    else if (d[i] >= 250) solid++;
  }
  return clear >= n * 0.05 && solid >= n * 0.0002;
}

/**
 * Cuts a picture into layers: one call per part plus one for the empty background, three parts
 * at a time. Asks for real transparency first and, when the model will not give it, keys out a
 * flat screen colour instead.
 * @param {HTMLCanvasElement} pictureCanvas the picture, as the stage shows it.
 * @param {{w: number, h: number}} frame the document's frame.
 * @param {object} opts
 * @param {{name: string, description?: string}[]} opts.parts the parts, nearest first.
 * @param {string} [opts.size='1K'] picture size.
 * @param {string} [opts.cutout='auto'] 'auto', 'green', 'magenta' or 'blue'.
 * @param {function} [opts.onProgress] gets {part, state, error?} events (state: waiting, working, done, failed, stopped),
 *   and {spent} just before a rejection.
 * @param {AbortSignal} [opts.signal] the user's Stop: no new call starts, the run rejects with `Stopped.`.
 * @param {{parts?: number[], plate?: boolean}} [opts.only] make just these pieces (NB3.md §3.2 item 10): the listed part
 *   indexes and the plate when asked. Progress events carry the original indexes.
 * @returns {Promise<{layers: object[], pieces: {plate: object|null, cuts: (object|null)[]}, cost: number, failed: string[],
 *   plateFailed: boolean, mode: 'alpha'|'key', stopped: string|null}>} `layers`: background first, then the cut-outs
 *   farthest to nearest (in an `only` run: the new cut-outs only). `stopped`: the sentence of a fatal answer that ended
 *   the run after some pieces were made (NB3.md §3.2 item 12).
 */
export async function splitPicture(pictureCanvas, frame, { parts, size = '1K', cutout = 'auto', onProgress, signal, only } = {}) {
  const list = (parts || []).map((p) => ({ name: tidy(p && p.name), description: tidy(p && p.description) })).filter((p) => p.name);
  if (!list.length) throw new Error('Choose at least one part to cut out.');
  const wantParts = only
    ? [...new Set((only.parts || []).filter((i) => Number.isInteger(i) && i >= 0 && i < list.length))]
    : list.map((_, i) => i);
  const wantPlate = only ? !!only.plate : true;
  if (only && !wantParts.length && !wantPlate) throw new Error('Nothing to try again.');
  const emit = (e) => {
    if (!onProgress) return;
    try { onProgress(e); } catch { /* a broken listener must not stop the run */ }
  };
  const sent = prepareForModel(pictureCanvas, 2048);
  // NB3.md §3.2: 'auto' picks the key from the picture and tries real transparency first; a named
  // key goes straight to keying. Anything else is treated as 'auto' for the key, but never tries alpha.
  const key = KEYS[cutout] || pickKey(pictureCanvas);
  let mode = cutout === 'auto' && AUTO_TRIES_ALPHA ? 'alpha' : 'key';
  let cost = 0;
  let fatal = null;
  const stopped = () => !!(signal && signal.aborted) || !!fatal;

  async function ask(prompt, purpose, background) {
    if (stopped()) throw new Error('Stopped.');
    let res;
    try {
      res = await requestImage({ prompt, aspect: sent.aspect, size, images: [sent.dataURL], purpose, background, signal });
    } catch (e) {
      if (e && e.cost) cost += e.cost; // the answer came and was paid for, then Stop
      throw e;
    }
    cost += res.cost || 0;
    return res;
  }

  async function decode(res) {
    const d = await decodeImage(res.image, 4096);
    return { canvas: cropMargins(d.canvas, sent.margins), resized: d.resized };
  }

  async function cutLayer(part, rgba) {
    const box = alphaBox(rgba, 16);
    if (!box || box.w * box.h < rgba.width * rgba.height * 0.0002) throw new Error('Nothing was cut out.');
    const crop = cropCanvas(rgba, box);
    bleedEdges(crop, 4);
    const fx = frame.w / rgba.width;
    const fy = frame.h / rgba.height;
    const layer = makeLayer({
      name: part.name,
      kind: 'cutout',
      box: { x: round2(box.x * fx), y: round2(box.y * fy), w: round2(box.w * fx), h: round2(box.h * fy) },
      src: { type: 'bitmap', dataURL: crop.toDataURL('image/png') },
      bitmap: crop,
    });
    return hydrateLayer(layer, frame);
  }

  async function cutAlpha(part) {
    let res;
    try {
      res = await ask(alphaPrompt(part), 'cutout', 'transparent');
    } catch (e) {
      if (e && e.status === 422) { mode = 'key'; return null; }
      throw e;
    }
    const { canvas } = await decode(res);
    if (!usableAlpha(canvas)) { mode = 'key'; return null; }
    return cutLayer(part, canvas);
  }

  async function cutKey(part) {
    const res = await ask(isolatePrompt(part, key), 'cutout');
    const { canvas } = await decode(res);
    return cutLayer(part, keyOut(canvas, key));
  }

  async function cutOne(part) {
    if (mode === 'alpha') {
      const layer = await cutAlpha(part);
      if (layer) return layer;
    }
    return cutKey(part);
  }

  async function runPart(i) {
    emit({ part: i, state: 'working' });
    let last = null;
    for (let attempt = 0; attempt < 2 && !stopped(); attempt++) {
      try {
        const layer = await cutOne(list[i]);
        emit({ part: i, state: 'done' });
        return layer;
      } catch (e) {
        last = e;
        if (signal && signal.aborted) break;
        if (isFatal(e)) { fatal = fatal || e; break; }
      }
    }
    if (stopped()) { emit({ part: i, state: 'stopped' }); return null; }
    emit({ part: i, state: 'failed', error: (last && last.message) || 'Nano Banana 3 could not cut this part out.' });
    return null;
  }

  async function originalAsBackground() {
    const copy = cropCanvas(pictureCanvas, { x: 0, y: 0, w: pictureCanvas.width, h: pictureCanvas.height });
    const layer = makeLayer({
      name: 'Background', kind: 'background', locked: true, box: { x: 0, y: 0, w: frame.w, h: frame.h },
      src: { type: 'bitmap', dataURL: encodeBitmapURL(copy) }, bitmap: copy,
    });
    return hydrateLayer(layer, frame);
  }

  let plateReal = false;
  async function runPlate() {
    emit({ part: 'background', state: 'working' });
    let last = null;
    for (let attempt = 0; attempt < 2 && !stopped(); attempt++) {
      try {
        const res = await ask(platePrompt(list), 'plate');
        const { canvas, resized } = await decode(res);
        const keep = !sent.margins && !resized;
        const layer = makeLayer({
          name: 'Background', kind: 'background', locked: true, box: { x: 0, y: 0, w: frame.w, h: frame.h },
          src: { type: 'bitmap', dataURL: keep ? res.image : encodeBitmapURL(canvas) }, bitmap: canvas,
        });
        await hydrateLayer(layer, frame);
        plateReal = true;
        emit({ part: 'background', state: 'done' });
        return layer;
      } catch (e) {
        last = e;
        if (signal && signal.aborted) break;
        if (isFatal(e)) { fatal = fatal || e; break; }
      }
    }
    if (stopped()) { emit({ part: 'background', state: 'stopped' }); return null; }
    emit({ part: 'background', state: 'failed', error: (last && last.message) || 'Nano Banana 3 could not repaint the background.' });
    return null;
  }

  wantParts.forEach((i) => emit({ part: i, state: 'waiting' }));
  if (wantPlate) emit({ part: 'background', state: 'waiting' });

  const results = new Array(list.length).fill(null);
  const queue = wantParts.slice();
  const plateRun = wantPlate ? runPlate() : Promise.resolve(null);
  // One probe before the crowd (NB3.md §3.2 item 9): in alpha mode the first part settles `mode` alone, so a model
  // that ignores transparency wastes one call, not one per parallel part.
  if (mode === 'alpha' && queue.length > 1) {
    const first = queue.shift();
    results[first] = await runPart(first);
  }
  const worker = async () => {
    while (!stopped() && queue.length) {
      const i = queue.shift();
      results[i] = await runPart(i);
    }
  };
  await Promise.all([plateRun, ...Array.from({ length: Math.min(PARALLEL, queue.length) }, worker)]);
  const plate = await plateRun;
  queue.forEach((i) => emit({ part: i, state: 'stopped' })); // never started

  const spent = round6(cost);
  if (signal && signal.aborted) { emit({ spent }); throw new Error('Stopped.'); }
  const made = wantParts.filter((i) => results[i]).length;
  const failed = wantParts.filter((i) => !results[i]).map((i) => list[i].name);
  const plateLayer = plateReal ? plate : null;
  if (fatal && made === 0 && !(only && plateLayer)) { emit({ spent }); throw fatal; }
  if (!only && made === 0) {
    emit({ spent });
    throw new Error('Nano Banana 3 could not cut the parts out. Try again, or describe them differently.');
  }
  const cuts = results.filter(Boolean).reverse(); // farthest first, nearest last
  const layers = only ? cuts : [plateLayer || await originalAsBackground(), ...cuts];
  return {
    layers,
    pieces: { plate: plateLayer, cuts: results }, // cuts: one slot per part, null = not made
    cost: spent,
    failed,
    plateFailed: wantPlate && !plateReal,
    mode,
    stopped: fatal ? (fatal.message || 'Nano Banana 3 stopped answering.') : null,
  };
}

// ---------------------------------------------------------------- rebuild

/**
 * Sends the rearranged picture back to Nano Banana 3 to be redrawn as one image.
 * @param {HTMLCanvasElement} flatCanvas the picture as it stands now.
 * @param {object} opts
 * @param {object} opts.doc the Doc as it is now: the words are built from it (rebuildPrompt). A `sheet` is ignored.
 * @param {string} [opts.extra=''] extra wishes from the user.
 * @param {string} [opts.size='1K'] picture size.
 * @param {AbortSignal} [opts.signal] Stop: rejects with `Stopped.`.
 * @returns {Promise<{image: string, cost: number}>} the new picture as a data URL.
 */
export async function rebuildPicture(flatCanvas, { doc = null, extra = '', size = '1K', signal } = {}) {
  const sent = prepareForModel(flatCanvas, 2048);
  const res = await requestImage({
    prompt: rebuildPrompt(doc, extra), aspect: sent.aspect, size, images: [sent.dataURL], purpose: 'rebuild', signal,
  });
  let image = res.image;
  if (sent.margins) {
    const d = await decodeImage(res.image, 4096);
    image = encodeBitmapURL(cropMargins(d.canvas, sent.margins));
  }
  return { image, cost: res.cost || 0 };
}

// import.js — files and text become documents (NB3.md §5). Every function throws an Error whose
// message is a sentence a person can read.
import { T0, makeDoc, makeLayer, uid } from '../model.js';
import {
  alphaBox, context2d, cropCanvas, decodeImage, drawSvgText, encodeBitmapURL, hydrateDoc,
  isOpaque, rasterizeSvg, svgLayerText, textureScale,
} from './raster.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const SHARED = new Set(['defs', 'style', 'linearGradient', 'radialGradient', 'pattern', 'clipPath', 'mask', 'filter', 'symbol', 'marker']);
const SKIP = new Set(['metadata', 'title', 'desc', 'script']);
const ROOT_INHERITED = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin',
  'stroke-miterlimit', 'stroke-dasharray', 'stroke-opacity', 'font-family', 'font-size', 'font-weight', 'font-style',
  'color', 'text-anchor', 'clip-rule', 'style'];
const WRAPPER_DROP = new Set(['id', 'data-name', 'aria-label', 'display', 'visibility']);
const NS_DEFAULT = / xmlns="http:\/\/www\.w3\.org\/2000\/svg"/g;
const NS_XLINK = / xmlns:xlink="http:\/\/www\.w3\.org\/1999\/xlink"/g;
const MEASURE_SIDE = 768;
const MAX_SVG_LAYERS = 64;
const KINDS = ['background', 'picture', 'cutout', 'vector', 'text'];
const MIME_BY_EXT = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', bmp: 'image/bmp', avif: 'image/avif' };

// ---------------------------------------------------------------- names and files

function baseName(fileName) {
  return String(fileName || '').replace(/\.nb3\.json$/i, '').replace(/\.[a-z0-9]{1,5}$/i, '');
}

function prettyName(raw) {
  const s = String(raw ?? '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

function naturalCompare(a, b) {
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function fileKind(file) {
  const name = String(file.name || '').toLowerCase();
  const type = String(file.type || '').toLowerCase();
  if (/\.json$/.test(name) || type === 'application/json') return 'project';
  if (/\.svg$/.test(name) || type === 'image/svg+xml') return 'svg';
  if (type.startsWith('image/') || /\.(png|jpe?g|webp|gif|bmp|avif)$/.test(name)) return 'image';
  return 'unknown';
}

/**
 * Reads a file as a data URL.
 * @param {Blob} file a File or Blob.
 * @returns {Promise<string>} the data URL.
 */
export function fileToDataURL(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error('This file could not be read.'));
    r.readAsDataURL(file);
  });
}

async function pictureDataURL(file) {
  const url = await fileToDataURL(file);
  if (/^data:image\//.test(url)) return url;
  const ext = (/\.([a-z0-9]+)$/i.exec(file.name || '') || [])[1];
  const mime = MIME_BY_EXT[String(ext || '').toLowerCase()] || 'image/png';
  return url.replace(/^data:[^;,]*/, 'data:' + mime);
}

// ---------------------------------------------------------------- SVG

function parseSvg(text) {
  const xml = new DOMParser().parseFromString(String(text).replace(/^﻿/, ''), 'image/svg+xml');
  const root = xml.documentElement;
  if (!root || root.localName !== 'svg' || xml.getElementsByTagName('parsererror').length) {
    throw new Error('This SVG could not be read.');
  }
  return root;
}

function readViewBox(root) {
  const vb = (root.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
  if (vb.length === 4 && vb.every(Number.isFinite) && vb[2] > 0 && vb[3] > 0) return vb.map((v) => Math.round(v * 1000) / 1000);
  const ws = root.getAttribute('width') || '';
  const hs = root.getAttribute('height') || '';
  const w = parseFloat(ws);
  const h = parseFloat(hs);
  if (w > 0 && h > 0 && !/%/.test(ws) && !/%/.test(hs)) return [0, 0, w, h];
  return [0, 0, 1024, 1024];
}

function isHiddenEl(el) {
  if (el.getAttribute('display') === 'none' || el.getAttribute('visibility') === 'hidden') return true;
  return /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(el.getAttribute('style') || '');
}

function visibleClone(el) {
  const c = el.cloneNode(true);
  c.removeAttribute('display');
  c.removeAttribute('visibility');
  const style = c.getAttribute('style');
  if (style) {
    const kept = style.split(';').filter((s) => s.trim() && !/^\s*(?:display\s*:\s*none|visibility\s*:\s*hidden)\b/i.test(s));
    if (kept.length) c.setAttribute('style', kept.join(';')); else c.removeAttribute('style');
  }
  return c;
}

function serializeEl(el) {
  return new XMLSerializer().serializeToString(el).replace(NS_DEFAULT, '').replace(NS_XLINK, '');
}

function escAttr(v) {
  return String(v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// The opening tag of a wrapper group, kept so inherited transforms and styles survive. Names,
// ids and prefixed attributes stay behind: a prefix declared on the root would not parse here.
function openTag(el) {
  let s = '<' + el.localName;
  for (const a of Array.from(el.attributes)) {
    if (WRAPPER_DROP.has(a.name) || a.name.includes(':') || a.name === 'xmlns') continue;
    s += ` ${a.name}="${escAttr(a.value)}"`;
  }
  return s + '>';
}

function rootWrapper(root) {
  let attrs = '';
  for (const name of ROOT_INHERITED) {
    const v = root.getAttribute(name);
    if (v) attrs += ` ${name}="${escAttr(v)}"`;
  }
  return attrs ? { open: `<g${attrs}>`, close: '</g>' } : { open: '', close: '' };
}

function partition(els) {
  const cands = [];
  const shared = [];
  for (const el of els) {
    if (el.namespaceURI && el.namespaceURI !== SVG_NS) continue;
    if (SKIP.has(el.localName)) continue;
    if (SHARED.has(el.localName)) shared.push(el); else cands.push(el);
  }
  return { cands, shared };
}

// The root's candidate elements. A wrapper group with two or more things inside is opened up, and
// so is a chain of single-child wrappers (Sketch writes Page-1 > Artboard > the pieces).
function collectParts(root) {
  const top = partition(Array.from(root.children));
  let cands = top.cands;
  const sharedEls = top.shared.slice();
  const wrappers = [];
  let hidden = false;
  while (cands.length === 1 && cands[0].localName === 'g') {
    const chain = [];
    const chainShared = [];
    let g = cands[0];
    let inner;
    for (;;) {
      chain.push(g);
      inner = partition(Array.from(g.children));
      chainShared.push(...inner.shared);
      if (inner.cands.length === 1 && inner.cands[0].localName === 'g') g = inner.cands[0]; else break;
    }
    if (inner.cands.length < 2) break;
    for (const w of chain) {
      wrappers.push(w);
      if (isHiddenEl(w)) hidden = true;
    }
    sharedEls.push(...chainShared);
    cands = inner.cands;
  }
  return { cands, sharedEls, wrappers, hidden };
}

function titleOf(el) {
  for (const c of Array.from(el.children)) {
    if (c.localName === 'title' && c.textContent.trim()) return c.textContent.trim();
  }
  return '';
}

// Ids that editors make up (g1234, path4567, rect-12, XMLID_12_, Layer_1, Group): they name nothing.
const GENERATED_ID = /^(?:xmlid|svg|g|path|rect|circle|ellipse|line|polygon|polyline|use|image|text|tspan|mask|clippath|group|layer|shape|object)[-_ ]*\d*[-_ ]*$/i;

// What the person who drew it called it: Inkscape's label, then data-name (Illustrator and this
// studio write the real name there and a mangled copy into id), then a meaningful id, then
// aria-label, a child <title> and, for text, the words themselves.
function nameOf(el) {
  const id = el.getAttribute('id') || '';
  const raw = el.getAttribute('inkscape:label') || el.getAttribute('data-name') || (GENERATED_ID.test(id) ? '' : id)
    || el.getAttribute('aria-label') || titleOf(el);
  if (raw) return prettyName(raw);
  if (el.localName === 'text') {
    const words = el.textContent.replace(/\s+/g, ' ').trim();
    if (words) return words.length > 28 ? words.slice(0, 27).trim() + '…' : words;
  }
  return '';
}

function describe(el, open, close, hiddenAll, stripHidden) {
  const own = isHiddenEl(el);
  const markup = open + serializeEl(own && stripHidden ? visibleClone(el) : el) + close;
  return {
    markup,
    name: nameOf(el),
    hidden: hiddenAll || (own && stripHidden),
    isText: el.localName === 'text',
    isImage: el.localName === 'image',
  };
}

// Too many pieces make a useless stack of sheets: join neighbours into at most MAX_SVG_LAYERS.
function capItems(items) {
  if (items.length <= MAX_SVG_LAYERS) return items;
  const size = Math.ceil(items.length / MAX_SVG_LAYERS);
  const out = [];
  for (let i = 0; i < items.length; i += size) {
    const group = items.slice(i, i + size);
    out.push({ markup: group.map((g) => g.markup).join(''), name: '', hidden: false, isText: false, isImage: false });
  }
  return out;
}

async function mapLimit(list, limit, fn) {
  const out = new Array(list.length);
  let next = 0;
  const run = async () => {
    while (next < list.length) {
      const i = next++;
      out[i] = await fn(list[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, list.length) }, run));
  return out;
}

function looksLikeBackdrop(mc, box, frame) {
  if ((box.w * box.h) / (frame.w * frame.h) < 0.92) return false;
  const w = mc.width;
  const h = mc.height;
  const ctx = context2d(mc);
  const solid = (x, y) => ctx.getImageData(Math.min(w - 1, Math.max(0, Math.round(x))), Math.min(h - 1, Math.max(0, Math.round(y))), 1, 1).data[3] >= 250;
  if (!solid(w / 2, h / 2)) return false;
  const ix = w * 0.02;
  const iy = h * 0.02;
  const corners = [solid(ix, iy), solid(w - 1 - ix, iy), solid(ix, h - 1 - iy), solid(w - 1 - ix, h - 1 - iy)];
  return corners.filter(Boolean).length >= 3;
}

// Draws one candidate twice: small, to find where it is; then at texture size, to keep.
async function measureAndRender(item, ctx) {
  const { frame, viewBox, shared } = ctx;
  const src = { markup: item.markup, shared };
  const mw = Math.max(1, Math.round(frame.w * ctx.m));
  const mh = Math.max(1, Math.round(frame.h * ctx.m));
  const mc = await drawSvgText(svgLayerText(src, viewBox, mw, mh), mw, mh);
  const mb = alphaBox(mc, 8);
  if (!mb) return null;
  const mx = mw / frame.w;
  const my = mh / frame.h;
  const x0 = Math.max(0, (mb.x - 1) / mx);
  const y0 = Math.max(0, (mb.y - 1) / my);
  const x1 = Math.min(frame.w, (mb.x + mb.w + 1) / mx);
  const y1 = Math.min(frame.h, (mb.y + mb.h + 1) / my);
  const region = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const k = textureScale(frame);
  const tw = Math.max(1, Math.round(region.w * k));
  const th = Math.max(1, Math.round(region.h * k));
  const vb = [viewBox[0] + region.x, viewBox[1] + region.y, region.w, region.h];
  const tex = await drawSvgText(svgLayerText(src, vb, tw, th), tw, th);
  const tb = alphaBox(tex, 8);
  if (!tb) return null;
  const cx0 = Math.max(0, tb.x - 1);
  const cy0 = Math.max(0, tb.y - 1);
  const cx1 = Math.min(tw, tb.x + tb.w + 1);
  const cy1 = Math.min(th, tb.y + tb.h + 1);
  const whole = cx0 === 0 && cy0 === 0 && cx1 === tw && cy1 === th;
  const bitmap = whole ? tex : cropCanvas(tex, { x: cx0, y: cy0, w: cx1 - cx0, h: cy1 - cy0 });
  const sx = tw / region.w;
  const sy = th / region.h;
  const box = {
    x: round2(region.x + cx0 / sx),
    y: round2(region.y + cy0 / sy),
    w: round2((cx1 - cx0) / sx),
    h: round2((cy1 - cy0) / sy),
  };
  return { box, bitmap, backdrop: looksLikeBackdrop(mc, box, frame) };
}

/**
 * Turns SVG text into a document: each top-level shape or group becomes a layer, back to front.
 * @param {string} text the SVG file's text.
 * @param {string} [name='Picture'] the document's name.
 * @returns {Promise<object>} a hydrated Doc.
 */
export async function docFromSvgText(text, name = 'Picture') {
  const root = parseSvg(text);
  const viewBox = readViewBox(root);
  const frame = { w: viewBox[2], h: viewBox[3] };
  const { cands, sharedEls, wrappers, hidden } = collectParts(root);
  const shared = sharedEls.map(serializeEl).join('');
  const rw = rootWrapper(root);
  const open = rw.open + wrappers.map(openTag).join('');
  const close = wrappers.map(() => '</g>').join('') + rw.close;
  const grouped = cands.length > MAX_SVG_LAYERS;
  const items = capItems(cands.map((el) => describe(el, open, close, hidden, !grouped)));
  const ctx = { frame, viewBox, shared, m: MEASURE_SIDE / Math.max(frame.w, frame.h) };
  let built;
  try {
    built = await mapLimit(items, 4, (item) => measureAndRender(item, ctx));
  } catch (e) {
    throw new Error(e && /SVG/.test(e.message) ? e.message : 'This SVG could not be drawn.');
  }
  const layers = [];
  built.forEach((b, i) => {
    if (!b) return;
    const item = items[i];
    const kind = item.isText ? 'text' : (i === 0 && b.backdrop) ? 'background' : item.isImage ? 'picture' : 'vector';
    layers.push(makeLayer({
      name: item.name || `Layer ${layers.length + 1}`,
      kind,
      visible: !item.hidden,
      locked: kind === 'background',
      box: b.box,
      src: { type: 'svg', markup: item.markup, shared, viewBox: viewBox.slice() },
      bitmap: b.bitmap,
    }));
  });
  if (!layers.length) throw new Error('This SVG has nothing visible to show.');
  const doc = makeDoc({ name: name || 'Picture', frame, layers, meta: { source: 'svg' } });
  await hydrateDoc(doc);
  return doc;
}

// ---------------------------------------------------------------- pictures

async function canvasFromSvgText(text, maxSide) {
  const root = parseSvg(text);
  const vb = readViewBox(root);
  const long = Math.max(vb[2], vb[3]);
  const k = Math.min(maxSide, Math.max(1024, long)) / long;
  return rasterizeSvg(text, vb[2] * k, vb[3] * k);
}

// A picture from a file, decoded, with what is needed to place it.
async function readPicture(file) {
  const name = prettyName(baseName(file.name)) || 'Picture';
  if (fileKind(file) === 'svg') {
    const canvas = await canvasFromSvgText(await file.text(), 4096);
    return { name, file: file.name || '', canvas, dataURL: null, resized: true, opaque: isOpaque(canvas) };
  }
  const dataURL = await pictureDataURL(file);
  const d = await decodeImage(dataURL, 4096);
  return { name, file: file.name || '', canvas: d.canvas, dataURL, resized: d.resized, opaque: isOpaque(d.canvas) };
}

// Where a picture sits in a frame: filling it when the shape matches (within 1%), else at its
// natural size in the middle (smaller if it would not fit).
function placement(pic, frame) {
  const c = pic.canvas;
  const same = Math.abs((c.width / c.height) / (frame.w / frame.h) - 1) <= 0.01;
  if (same) return { fill: true, ox: 0, oy: 0, sx: frame.w / c.width, sy: frame.h / c.height };
  const s = Math.min(1, frame.w / c.width, frame.h / c.height);
  return { fill: false, ox: (frame.w - c.width * s) / 2, oy: (frame.h - c.height * s) / 2, sx: s, sy: s };
}

function pictureLayer(pic, place, { kind, locked }) {
  const c = pic.canvas;
  let bitmap = c;
  let ab = { x: 0, y: 0, w: c.width, h: c.height };
  if (!pic.opaque) {
    ab = alphaBox(c, 8);
    if (!ab) throw new Error('This picture is empty: every pixel is transparent.');
    if (ab.w !== c.width || ab.h !== c.height) bitmap = cropCanvas(c, ab);
  }
  const changed = bitmap !== c || pic.resized || !pic.dataURL;
  return makeLayer({
    name: pic.name,
    kind,
    locked,
    box: {
      x: round2(place.ox + ab.x * place.sx),
      y: round2(place.oy + ab.y * place.sy),
      w: round2(ab.w * place.sx),
      h: round2(ab.h * place.sy),
    },
    src: { type: 'bitmap', dataURL: changed ? encodeBitmapURL(bitmap) : pic.dataURL },
    bitmap,
  });
}

async function docFromPictures(pics, docName) {
  pics.sort((a, b) => naturalCompare(a.file, b.file));
  let frame;
  let layers;
  if (pics.length === 1) {
    const c = pics[0].canvas;
    frame = { w: c.width, h: c.height };
    layers = [pictureLayer(pics[0], placement(pics[0], frame), { kind: 'picture', locked: false })];
  } else {
    const big = pics.reduce((a, b) => (b.canvas.width * b.canvas.height > a.canvas.width * a.canvas.height ? b : a));
    frame = { w: big.canvas.width, h: big.canvas.height };
    const placed = pics.map((p) => ({ pic: p, place: placement(p, frame) }));
    const back = placed.find((p) => p.place.fill && p.pic.opaque);
    const order = back ? [back, ...placed.filter((p) => p !== back)] : placed;
    layers = order.map((p) => (p === back
      ? pictureLayer(p.pic, p.place, { kind: 'background', locked: true })
      : pictureLayer(p.pic, p.place, { kind: p.pic.opaque ? 'picture' : 'cutout', locked: false })));
  }
  const doc = makeDoc({ name: docName, frame, layers, meta: { source: 'image' } });
  await hydrateDoc(doc);
  return doc;
}

/**
 * Opens one or more files: an SVG, pictures, or a saved project (.nb3.json).
 * @param {File[]|FileList} files what the user chose or dropped.
 * @returns {Promise<object>} a hydrated Doc.
 */
export async function docFromFiles(files) {
  const list = Array.from(files || []);
  if (!list.length) throw new Error('Choose a picture, an SVG or a project file first.');
  const kinds = list.map(fileKind);
  if (kinds.every((k) => k === 'unknown')) throw new Error('This file could not be read as a picture, an SVG or a project.');
  const project = list.find((f, i) => kinds[i] === 'project');
  if (project) return docFromProjectText(await project.text());
  const usable = list.filter((f, i) => kinds[i] !== 'unknown');
  if (usable.length === 1 && fileKind(usable[0]) === 'svg') {
    return docFromSvgText(await usable[0].text(), prettyName(baseName(usable[0].name)) || 'Picture');
  }
  const pics = await Promise.all(usable.map(readPicture));
  const sorted = pics.slice().sort((a, b) => naturalCompare(a.file, b.file));
  return docFromPictures(pics, sorted[0].name);
}

/**
 * Makes a one-layer document from a picture held as a data URL.
 * @param {string} dataURL the picture.
 * @param {string} [name='Picture'] the document's name.
 * @returns {Promise<object>} a hydrated Doc.
 */
export async function docFromImageDataURL(dataURL, name = 'Picture') {
  const d = await decodeImage(dataURL, 4096);
  const pic = { name: name || 'Picture', file: '', canvas: d.canvas, dataURL, resized: d.resized, opaque: isOpaque(d.canvas) };
  return docFromPictures([pic], name || 'Picture');
}

/**
 * Makes layers from pictures, sized for an existing frame, ready to be added to a document.
 * @param {File[]|FileList} files the pictures (or SVG files).
 * @param {{w: number, h: number}} frame the document's frame.
 * @returns {Promise<object[]>} hydrated Layers, in file-name order.
 */
export async function layersFromFiles(files, frame) {
  const usable = Array.from(files || []).filter((f) => ['image', 'svg'].includes(fileKind(f)));
  if (!usable.length) throw new Error('This file could not be added as a layer. Add a picture or an SVG.');
  const pics = await Promise.all(usable.map(readPicture));
  pics.sort((a, b) => naturalCompare(a.file, b.file));
  const layers = pics.map((p) => pictureLayer(p, placement(p, frame), { kind: p.opaque ? 'picture' : 'cutout', locked: false }));
  await hydrateDoc({ frame, layers });
  return layers;
}

// ---------------------------------------------------------------- projects

/** Scale limits: the inspector's Scale fields allow 1 to 1000 % (inspector.js scaleDef), that is 0.01 to 10. */
const SCALE_MIN = 0.01;
const SCALE_MAX = 10;

/**
 * Cleans a layer transform read from a file, field by field from T0: a field that is not a finite number takes T0's
 * value, unknown keys are dropped, opacity is clamped to 0..1 and sx, sy to the inspector's 0.01..10. x, y, z and the
 * rotations are kept when finite: neither the inspector nor the store has a range for them.
 * @param {*} t the `t` of a saved layer, of any type.
 * @returns {object} a transform with exactly the keys of T0, all finite.
 */
function cleanTransform(t) {
  const src = t && typeof t === 'object' ? t : {};
  const out = {};
  for (const k of Object.keys(T0)) out[k] = typeof src[k] === 'number' && Number.isFinite(src[k]) ? src[k] : T0[k];
  out.opacity = Math.min(1, Math.max(0, out.opacity));
  out.sx = Math.min(SCALE_MAX, Math.max(SCALE_MIN, out.sx));
  out.sy = Math.min(SCALE_MAX, Math.max(SCALE_MIN, out.sy));
  return out;
}

/**
 * Builds a document from a parsed project (a saved file or a saved session).
 * @param {object} obj the plain data made by serializeDoc.
 * @param {{keepMeta?: boolean}} [opts] keepMeta keeps meta.source as saved instead of 'project'.
 * @returns {Promise<object>} a hydrated Doc.
 */
export async function docFromProjectObject(obj, { keepMeta = false } = {}) {
  if (!obj || typeof obj !== 'object' || obj.app !== 'nb3-studio') throw new Error('This is not an NB3 Studio project.');
  if (obj.version !== undefined && !(obj.version <= 2)) throw new Error('This project was saved by a newer NB3 Studio. Update the studio to open it.');
  const f = obj.frame;
  if (!f || !(f.w > 0) || !(f.h > 0) || !Array.isArray(obj.layers)) throw new Error('This project file is damaged.');
  const seen = new Set();
  const layers = obj.layers.map((l, i) => {
    const label = (l && l.name) || `Layer ${i + 1}`;
    const s = l && l.src;
    const b = l && l.box;
    const goodSrc = s && ((s.type === 'bitmap' && typeof s.dataURL === 'string' && s.dataURL.startsWith('data:'))
      || (s.type === 'svg' && typeof s.markup === 'string'));
    const goodBox = b && [b.x, b.y, b.w, b.h].every(Number.isFinite) && b.w > 0 && b.h > 0;
    if (!goodSrc || !goodBox) throw new Error(`This project file is damaged: the layer "${label}" cannot be read.`);
    let id = typeof l.id === 'string' && l.id ? l.id : uid('L');
    if (seen.has(id)) id = uid('L');
    seen.add(id);
    return makeLayer({
      id,
      name: typeof l.name === 'string' ? l.name : 'Layer',
      kind: KINDS.includes(l.kind) ? l.kind : 'picture',
      visible: l.visible !== false,
      locked: l.locked === true,
      box: { x: b.x, y: b.y, w: b.w, h: b.h },
      src: s,
      t: cleanTransform(l.t),
    });
  });
  const meta = obj.meta && typeof obj.meta === 'object' ? { ...obj.meta } : {};
  if (!keepMeta || !meta.source) meta.source = 'project';
  const doc = makeDoc({ name: typeof obj.name === 'string' && obj.name ? obj.name : 'Untitled', frame: { w: f.w, h: f.h }, layers, meta });
  try {
    await hydrateDoc(doc);
  } catch (e) {
    throw new Error('This project file is damaged: a layer picture cannot be read.');
  }
  return doc;
}

/**
 * Opens the text of a project file (.nb3.json).
 * @param {string} text the file's text.
 * @returns {Promise<object>} a hydrated Doc.
 */
export async function docFromProjectText(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    throw new Error('This project file could not be read.');
  }
  return docFromProjectObject(obj, { keepMeta: false });
}

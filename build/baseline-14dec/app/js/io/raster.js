// raster.js — canvases, decoding, masks, thumbnails, drawing SVG, hydrating layers.
// CONTRACT.md §7.3 and NB3.md §5. Pixel loops are plain typed-array code, no per-pixel calls.
// Every canvas made here is a "read often" canvas: in Chrome that makes getImageData about six
// times faster. Note for everyone: a 2D canvas stores premultiplied colour, so the RGB of a
// fully transparent pixel is always lost (255,0,0,0 reads back as 0,0,0,0).

/** Longest side, in px, of the texture drawn for a vector layer. */
export const TEX_MAX = 2048;

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const BLEED_SOLID = 250;

/**
 * Makes an empty canvas. Sizes are rounded and never below 1 px.
 * @param {number} w width in px.
 * @param {number} h height in px.
 * @returns {HTMLCanvasElement} a transparent canvas.
 */
export function newCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * The 2D context of a canvas, set up for reading pixels back often.
 * @param {HTMLCanvasElement} canvas any canvas.
 * @returns {CanvasRenderingContext2D} its context.
 */
export function context2d(canvas) {
  return canvas.getContext('2d', { willReadFrequently: true });
}

function sourceSize(src) {
  return {
    w: src.naturalWidth || src.videoWidth || src.width || 0,
    h: src.naturalHeight || src.videoHeight || src.height || 0,
  };
}

/**
 * Loads a picture. Accepts a URL, a data URL or a Blob.
 * @param {string|Blob} src where the picture comes from.
 * @returns {Promise<HTMLImageElement>} the decoded image.
 */
export async function loadImage(src) {
  let url = src;
  let revoke = null;
  if (typeof Blob !== 'undefined' && src instanceof Blob) {
    url = URL.createObjectURL(src);
    revoke = url;
  }
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('This picture could not be read.'));
      im.src = url;
    });
    try { await img.decode(); } catch { /* drawing decodes it anyway */ }
    return img;
  } finally {
    if (revoke) URL.revokeObjectURL(revoke);
  }
}

/**
 * Scales any drawable to a new canvas. Big reductions go in halving steps, so every output
 * pixel is a fair average and thin lines do not vanish.
 * @param {CanvasImageSource} src a canvas or an image.
 * @param {number} w target width in px.
 * @param {number} h target height in px.
 * @returns {HTMLCanvasElement} a new canvas w × h.
 */
export function scaleCanvas(src, w, h) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  let cur = src;
  let { w: cw, h: ch } = sourceSize(src);
  while (cw / 2 >= w && ch / 2 >= h) {
    const nw = Math.max(w, Math.ceil(cw / 2));
    const nh = Math.max(h, Math.ceil(ch / 2));
    const step = newCanvas(nw, nh);
    const sx = context2d(step);
    sx.imageSmoothingQuality = 'high';
    sx.drawImage(cur, 0, 0, cw, ch, 0, 0, nw, nh);
    cur = step;
    cw = nw;
    ch = nh;
  }
  const out = newCanvas(w, h);
  const x = context2d(out);
  x.imageSmoothingQuality = 'high';
  x.drawImage(cur, 0, 0, cw, ch, 0, 0, w, h);
  return out;
}

/**
 * Decodes a picture and reports whether it had to be made smaller.
 * @param {string|Blob} src a data URL, URL or Blob.
 * @param {number} [maxSide=4096] longest side allowed, in px.
 * @returns {Promise<{canvas: HTMLCanvasElement, naturalW: number, naturalH: number, resized: boolean}>} the result.
 */
export async function decodeImage(src, maxSide = 4096) {
  const img = await loadImage(src);
  const { w, h } = sourceSize(img);
  if (!w || !h) throw new Error('This picture could not be read.');
  const k = Math.min(1, maxSide / Math.max(w, h));
  const canvas = scaleCanvas(img, w * k, h * k);
  return { canvas, naturalW: w, naturalH: h, resized: k < 1 };
}

/**
 * Decodes a data URL into a canvas, making it smaller when its long side is over `maxSide`.
 * @param {string} dataURL a data URL.
 * @param {number} [maxSide=4096] longest side allowed, in px.
 * @returns {Promise<HTMLCanvasElement>} the decoded picture.
 */
export async function canvasFromDataURL(dataURL, maxSide = 4096) {
  return (await decodeImage(dataURL, maxSide)).canvas;
}

/**
 * Pixels of a canvas on a coarse grid, for quick statistics.
 * @param {HTMLCanvasElement} canvas the canvas to look at.
 * @param {number} [maxSide=256] longest side of the sample, in px.
 * @param {'nearest'|'area'} [mode='nearest'] 'nearest' reads single pixels on a grid; 'area' averages.
 * @returns {ImageData} the sampled pixels.
 */
export function sampleImageData(canvas, maxSide = 256, mode = 'nearest') {
  const w = canvas.width;
  const h = canvas.height;
  const s = Math.min(1, maxSide / Math.max(w, h));
  const sw = Math.max(1, Math.round(w * s));
  const sh = Math.max(1, Math.round(h * s));
  if (sw === w && sh === h) return context2d(canvas).getImageData(0, 0, w, h);
  if (mode === 'area') return context2d(scaleCanvas(canvas, sw, sh)).getImageData(0, 0, sw, sh);
  const t = newCanvas(sw, sh);
  const x = context2d(t);
  x.imageSmoothingEnabled = false;
  x.drawImage(canvas, 0, 0, w, h, 0, 0, sw, sh);
  return x.getImageData(0, 0, sw, sh);
}

/**
 * The box that holds every visible pixel.
 * @param {HTMLCanvasElement} canvas the canvas to scan.
 * @param {number} [threshold=8] a pixel counts as visible when its alpha is above this (0–255).
 * @returns {{x: number, y: number, w: number, h: number}|null} the box in px, or null when nothing shows.
 */
export function alphaBox(canvas, threshold = 8) {
  const w = canvas.width;
  const h = canvas.height;
  if (!w || !h) return null;
  const d = context2d(canvas).getImageData(0, 0, w, h).data;
  let top = -1;
  let bottom = -1;
  let left = w;
  let right = -1;
  for (let y = 0; y < h; y++) {
    const row = y * w * 4 + 3;
    let x0 = -1;
    for (let x = 0; x < w; x++) {
      if (d[row + x * 4] > threshold) { x0 = x; break; }
    }
    if (x0 < 0) continue;
    let x1 = x0;
    for (let x = w - 1; x > x0; x--) {
      if (d[row + x * 4] > threshold) { x1 = x; break; }
    }
    if (top < 0) top = y;
    bottom = y;
    if (x0 < left) left = x0;
    if (x1 > right) right = x1;
  }
  return top < 0 ? null : { x: left, y: top, w: right - left + 1, h: bottom - top + 1 };
}

/**
 * Copies a region of a canvas into a new canvas. The region is clamped to the canvas.
 * @param {HTMLCanvasElement} canvas the source.
 * @param {{x: number, y: number, w: number, h: number}} box the region in px.
 * @returns {HTMLCanvasElement} a new canvas holding the region.
 */
export function cropCanvas(canvas, box) {
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const r = Math.min(canvas.width, Math.ceil(box.x + box.w));
  const b = Math.min(canvas.height, Math.ceil(box.y + box.h));
  const w = Math.max(1, r - x);
  const h = Math.max(1, b - y);
  const out = newCanvas(w, h);
  context2d(out).drawImage(canvas, x, y, w, h, 0, 0, w, h);
  return out;
}

/**
 * True when almost every sampled pixel is opaque (at least 99.5% with alpha 250 or more).
 * @param {HTMLCanvasElement} canvas the canvas to test.
 * @returns {boolean} true for a picture with no real transparency.
 */
export function isOpaque(canvas) {
  const d = sampleImageData(canvas, 256, 'nearest').data;
  const n = d.length / 4;
  let solid = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] >= 250) solid++;
  return solid >= n * 0.995;
}

/**
 * Alpha of a canvas on a small grid, for picking. Row 0 is the top.
 * @param {HTMLCanvasElement} canvas the canvas to read.
 * @param {number} [maxSide=256] longest side of the mask, in px.
 * @returns {{w: number, h: number, data: Uint8Array}} the mask.
 */
export function makeAlphaMask(canvas, maxSide = 256) {
  const s = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  const mw = Math.max(1, Math.round(canvas.width * s));
  const mh = Math.max(1, Math.round(canvas.height * s));
  const small = mw === canvas.width && mh === canvas.height ? canvas : scaleCanvas(canvas, mw, mh);
  const px = context2d(small).getImageData(0, 0, mw, mh).data;
  const data = new Uint8Array(mw * mh);
  for (let i = 0, p = 3; i < data.length; i++, p += 4) data[i] = px[p];
  return { w: mw, h: mh, data };
}

/**
 * A small copy of a canvas for lists. Never larger than the source.
 * @param {HTMLCanvasElement} canvas the source.
 * @param {number} [size=96] longest side, in px.
 * @returns {HTMLCanvasElement} the thumbnail.
 */
export function makeThumb(canvas, size = 96) {
  const s = Math.min(1, size / Math.max(canvas.width, canvas.height));
  return scaleCanvas(canvas, canvas.width * s, canvas.height * s);
}

/**
 * Writes a picture as a data URL: PNG, or JPEG when it is opaque and the PNG would be over 6 MB.
 * @param {HTMLCanvasElement} canvas the picture.
 * @returns {string} a data URL.
 */
export function encodeBitmapURL(canvas) {
  const png = canvas.toDataURL('image/png');
  if (png.length > 8e6 && isOpaque(canvas)) return canvas.toDataURL('image/jpeg', 0.92);
  return png;
}

function fmt(n) {
  return String(Math.round(n * 1000) / 1000);
}

/**
 * Text of a stand-alone SVG document that shows one vector layer.
 * @param {{markup: string, shared?: string}} src the layer's svg source.
 * @param {number[]} viewBox the region to show, [x, y, w, h], in the svg's own units.
 * @param {number} w the drawing's width in px.
 * @param {number} h the drawing's height in px.
 * @returns {string} SVG text with namespaces and an explicit size.
 */
export function svgLayerText(src, viewBox, w, h) {
  return `<svg xmlns="${SVG_NS}" xmlns:xlink="${XLINK_NS}" viewBox="${viewBox.map(fmt).join(' ')}" `
    + `width="${w}" height="${h}" preserveAspectRatio="none">${src.shared || ''}${src.markup}</svg>`;
}

/**
 * Draws SVG text, which already has namespaces and an explicit size, into a canvas.
 * @param {string} text the SVG document.
 * @param {number} w canvas width in px.
 * @param {number} h canvas height in px.
 * @returns {Promise<HTMLCanvasElement>} the drawing.
 */
export async function drawSvgText(text, w, h) {
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error('This SVG could not be drawn.'));
      im.src = url;
    });
    const c = newCanvas(w, h);
    context2d(c).drawImage(img, 0, 0, c.width, c.height);
    return c;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sizeSvgRoot(text, w, h) {
  const m = /<svg\b((?:[^>"']|"[^"]*"|'[^']*')*)>/i.exec(text);
  if (!m) throw new Error('This SVG could not be read.');
  let attrs = m[1];
  const closed = /\/\s*$/.test(attrs);
  if (closed) attrs = attrs.replace(/\/\s*$/, '');
  const grab = (name) => {
    const r = new RegExp('\\s' + name + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\')', 'i').exec(attrs);
    return r ? (r[1] ?? r[2]) : null;
  };
  const ow = parseFloat(grab('width'));
  const oh = parseFloat(grab('height'));
  let next = attrs.replace(/\s(?:width|height)\s*=\s*(?:"[^"]*"|'[^']*')/gi, '');
  if (!/\sviewBox\s*=/.test(next) && ow > 0 && oh > 0) next += ` viewBox="0 0 ${ow} ${oh}"`;
  if (!/\sxmlns\s*=/.test(next)) next += ` xmlns="${SVG_NS}"`;
  if (/xlink:/.test(text) && !/xmlns:xlink\s*=/.test(next)) next += ` xmlns:xlink="${XLINK_NS}"`;
  next += ` width="${w}" height="${h}"`;
  return text.slice(0, m.index) + '<svg' + next + (closed ? '/>' : '>') + text.slice(m.index + m[0].length);
}

/**
 * Draws a whole SVG into a canvas of the given size.
 * @param {string} svgText a complete SVG document.
 * @param {number} w canvas width in px.
 * @param {number} h canvas height in px.
 * @returns {Promise<HTMLCanvasElement>} the drawing, w × h.
 */
export async function rasterizeSvg(svgText, w, h) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  return drawSvgText(sizeSvgRoot(String(svgText).replace(/^\uFEFF/, ''), w, h), w, h);
}

/**
 * Pixels per frame pixel used for the texture of a vector layer.
 * @param {{w: number, h: number}} frame the picture's size.
 * @returns {number} min(4, TEX_MAX / long side).
 */
export function textureScale(frame) {
  return Math.min(4, TEX_MAX / Math.max(frame.w, frame.h));
}

async function renderLayerBitmap(layer, frame) {
  const src = layer.src;
  if (!src) throw new Error('This layer has no picture.');
  if (src.type === 'bitmap') {
    if (!src.dataURL) throw new Error('This layer has no picture.');
    return canvasFromDataURL(src.dataURL);
  }
  if (src.type === 'svg') {
    const b = layer.box;
    const k = textureScale(frame);
    const w = Math.max(1, Math.round(b.w * k));
    const h = Math.max(1, Math.round(b.h * k));
    const vb = src.viewBox || [0, 0, frame.w, frame.h];
    const ux = vb[2] / frame.w;
    const uy = vb[3] / frame.h;
    const region = [vb[0] + b.x * ux, vb[1] + b.y * uy, b.w * ux, b.h * uy];
    return drawSvgText(svgLayerText(src, region, w, h), w, h);
  }
  throw new Error('This layer has an unknown kind of picture.');
}

/**
 * Makes sure a layer has its bitmap, alpha mask and thumbnail, drawing them from `src`. Safe to
 * call again: whatever is already there is kept.
 * @param {object} layer a Layer.
 * @param {{w: number, h: number}} frame the document's frame.
 * @returns {Promise<object>} the same layer.
 */
export async function hydrateLayer(layer, frame) {
  if (!layer.bitmap) layer.bitmap = await renderLayerBitmap(layer, frame);
  if (!layer.alphaMask) layer.alphaMask = makeAlphaMask(layer.bitmap);
  if (!layer.thumb) layer.thumb = makeThumb(layer.bitmap);
  return layer;
}

/**
 * Hydrates every layer of a document, four at a time.
 * @param {object} doc a Doc.
 * @returns {Promise<object>} the same document.
 */
export async function hydrateDoc(doc) {
  const layers = doc.layers;
  let next = 0;
  const run = async () => {
    while (next < layers.length) await hydrateLayer(layers[next++], doc.frame);
  };
  await Promise.all(Array.from({ length: Math.min(4, layers.length) }, run));
  return doc;
}

/**
 * Cleans the soft edge of a cut-out so no dark or key-coloured rim shows when the stage filters
 * the texture. Every pixel that is partly transparent, and within `px` pixels of a solid one,
 * takes the colour of the solid pixels next to it, more strongly the thinner it is. Alpha is
 * never changed. A 2D canvas cannot keep the RGB of a fully transparent pixel (it stores
 * premultiplied colour), so those pixels are left alone; the stage draws premultiplied, which
 * makes their colour irrelevant.
 * @param {HTMLCanvasElement} canvas the cut-out, changed in place.
 * @param {number} [px=4] how far from a solid pixel the clean-up reaches.
 * @returns {HTMLCanvasElement} the same canvas.
 */
export function bleedEdges(canvas, px = 4) {
  const w = canvas.width;
  const h = canvas.height;
  const n = w * h;
  const ctx = context2d(canvas);
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const lvl = new Uint8Array(n).fill(255);
  let todo = [];
  for (let i = 0, p = 3; i < n; i++, p += 4) {
    const a = d[p];
    if (a >= BLEED_SOLID) lvl[i] = 0;
    else if (a > 0) todo.push(i);
  }
  if (!todo.length) return canvas;
  const clean = new Uint8Array(n * 3);
  const soft = todo.slice();
  for (let ring = 1; ring <= px && todo.length; ring++) {
    const found = [];
    const rest = [];
    for (let t = 0; t < todo.length; t++) {
      const i = todo[t];
      const x = i % w;
      const y = (i - x) / w;
      let r = 0;
      let g = 0;
      let b = 0;
      let c = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w || (dx === 0 && dy === 0)) continue;
          const j = yy * w + xx;
          if (lvl[j] !== ring - 1) continue;
          if (ring === 1) { r += d[j * 4]; g += d[j * 4 + 1]; b += d[j * 4 + 2]; }
          else { r += clean[j * 3]; g += clean[j * 3 + 1]; b += clean[j * 3 + 2]; }
          c++;
        }
      }
      if (c) found.push(i, Math.round(r / c), Math.round(g / c), Math.round(b / c));
      else rest.push(i);
    }
    for (let f = 0; f < found.length; f += 4) {
      const i = found[f];
      lvl[i] = ring;
      clean[i * 3] = found[f + 1];
      clean[i * 3 + 1] = found[f + 2];
      clean[i * 3 + 2] = found[f + 3];
    }
    todo = rest;
  }
  for (let t = 0; t < soft.length; t++) {
    const i = soft[t];
    if (lvl[i] === 255) continue;
    const p = i * 4;
    const wgt = Math.min(1, Math.max(0, (0.9 - d[p + 3] / 255) / 0.5));
    d[p] = Math.round(d[p] + (clean[i * 3] - d[p]) * wgt);
    d[p + 1] = Math.round(d[p + 1] + (clean[i * 3 + 1] - d[p + 1]) * wgt);
    d[p + 2] = Math.round(d[p + 2] + (clean[i * 3 + 2] - d[p + 2]) * wgt);
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

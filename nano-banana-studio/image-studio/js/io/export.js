// export.js — documents and layers leave the studio as files (NB3.md §5).
import { serializeDoc, slug } from '../model.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';

function dataURLToBlob(url) {
  const m = /^data:([^;,]*)((?:;[^;,]*)*),/i.exec(url);
  if (!m) throw new Error('The picture could not be saved.');
  const payload = url.slice(m[0].length);
  if (/;base64/i.test(m[2])) {
    const bin = atob(payload);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new Blob([bytes], { type: m[1] || 'application/octet-stream' });
  }
  return new Blob([decodeURIComponent(payload)], { type: m[1] || 'text/plain' });
}

/**
 * Saves a file through the browser's download.
 * @param {Blob|string} blobOrDataURL what to save: a Blob, or a data URL.
 * @param {string} filename the file name to suggest.
 * @returns {void}
 */
export function download(blobOrDataURL, filename) {
  const blob = typeof blobOrDataURL === 'string' ? dataURLToBlob(blobOrDataURL) : blobOrDataURL;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/**
 * Encodes a canvas.
 * @param {HTMLCanvasElement} canvas the picture.
 * @param {string} [type='image/png'] the file type.
 * @param {number} [quality] 0–1, for JPEG and WebP.
 * @returns {Promise<Blob>} the encoded file.
 */
export function canvasToBlob(canvas, type = 'image/png', quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('The picture could not be saved.'))), type, quality);
  });
}

function n3(v) {
  return String(Math.round(v * 1000) / 1000);
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function idsIn(text) {
  const out = [];
  const re = /\sid\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let m;
  while ((m = re.exec(text))) out.push(m[1] ?? m[2]);
  return out;
}

// Drops the first id="value" from a tag, so the layer's own group can carry it.
function dropId(markup, id) {
  return markup.replace(new RegExp('(<[^>]*?)\\sid\\s*=\\s*(?:"' + escRe(id) + '"|\'' + escRe(id) + '\')'), '$1');
}

function layerInner(layer) {
  const s = layer.src;
  const b = layer.box;
  if (s && s.type === 'svg') {
    const vx = s.viewBox ? s.viewBox[0] : 0;
    const vy = s.viewBox ? s.viewBox[1] : 0;
    return vx || vy ? `<g transform="translate(${n3(-vx)} ${n3(-vy)})">${s.markup}</g>` : s.markup;
  }
  const href = s && s.dataURL ? s.dataURL : '';
  return `<image x="${n3(b.x)}" y="${n3(b.y)}" width="${n3(b.w)}" height="${n3(b.h)}" href="${href}" preserveAspectRatio="none"/>`;
}

/**
 * Writes the document as one SVG with a group per layer, back to front. Bitmap layers become
 * embedded images; vector layers keep their markup. Move, turn, scale and fade are written as
 * group attributes; 3D tilt and depth cannot be written in SVG and are left out.
 * @param {object} doc a Doc.
 * @returns {string} the SVG text.
 */
export function layeredSvgText(doc) {
  const { w, h } = doc.frame;
  const shared = [];
  for (const l of doc.layers) {
    if (l.src && l.src.type === 'svg' && l.src.shared && !shared.includes(l.src.shared)) shared.push(l.src.shared);
  }
  const sharedText = shared.join('');
  const taken = new Set(idsIn(sharedText));
  const refs = sharedText + doc.layers.map((l) => (l.src && l.src.markup) || '').join('');
  const inner = new Map();
  for (const l of doc.layers) {
    if (l.src && l.src.type === 'svg') for (const id of idsIn(l.src.markup)) inner.set(id, (inner.get(id) || 0) + 1);
  }
  const groups = doc.layers.map((layer) => {
    const base = slug(layer.name);
    const own = layer.src && layer.src.type === 'svg' ? idsIn(layer.src.markup) : [];
    let markupLayer = layer;
    if (own.includes(base) && !refs.includes('#' + base + ')') && !refs.includes('#' + base + '"') && !refs.includes("#" + base + "'")) {
      markupLayer = { ...layer, src: { ...layer.src, markup: dropId(layer.src.markup, base) } };
      inner.set(base, (inner.get(base) || 1) - 1);
    }
    let id = base;
    for (let i = 2; taken.has(id) || (inner.get(id) || 0) > 0; i++) id = `${base}-${i}`;
    taken.add(id);
    const b = layer.box;
    const t = layer.t;
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const transform = `translate(${n3(cx + t.x)} ${n3(cy + t.y)}) rotate(${n3(t.rz)}) scale(${n3(t.sx)} ${n3(t.sy)}) translate(${n3(-cx)} ${n3(-cy)})`;
    return `<g id="${esc(id)}" data-name="${esc(layer.name)}" opacity="${n3(t.opacity)}"${layer.visible ? '' : ' display="none"'} transform="${transform}">${layerInner(markupLayer)}</g>`;
  });
  return `<svg xmlns="${SVG_NS}" xmlns:xlink="${XLINK_NS}" viewBox="0 0 ${n3(w)} ${n3(h)}" width="${n3(w)}" height="${n3(h)}">\n`
    + (sharedText ? `<defs>${sharedText}</defs>\n` : '') + groups.join('\n') + '\n</svg>\n';
}

/**
 * The project file's text: everything needed to open the document again.
 * @param {object} doc a Doc.
 * @returns {string} JSON text.
 */
export function projectText(doc) {
  return JSON.stringify(serializeDoc(doc));
}

/**
 * One layer's picture as a PNG file.
 * @param {object} layer a hydrated Layer.
 * @returns {Promise<Blob>} the PNG.
 */
export async function layerPngBlob(layer) {
  if (!layer || !layer.bitmap) throw new Error('This layer has no picture to save.');
  return canvasToBlob(layer.bitmap, 'image/png');
}

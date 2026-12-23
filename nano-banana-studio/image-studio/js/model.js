// model.js — document, layer and transform shapes (CONTRACT.md §4 and §5).
// Plain data helpers only: no DOM, so the same file runs in the browser and in Node.

/** Identity transform. Frozen: copy it, never change it. */
export const T0 = Object.freeze({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, opacity: 1 });

const ID_CHARS = '0123456789abcdefghijklmnopqrstuvwxyz';

/**
 * Makes a short unique id: the prefix plus exactly 8 random characters from 0-9a-z.
 * @param {string} [prefix='L'] text in front of the random part.
 * @returns {string} for example 'L3kd0a9q2'.
 */
export function uid(prefix = 'L') {
  let s = '';
  for (let i = 0; i < 8; i++) s += ID_CHARS[Math.floor(Math.random() * 36)];
  return prefix + s;
}

/**
 * Makes a layer with the contract defaults. Each layer gets its own copy of `t`.
 * @param {object} [p={}] layer fields; `box` and `t` are merged over the defaults.
 * @returns {object} a Layer (CONTRACT.md §4).
 */
export function makeLayer(p = {}) {
  return {
    id: p.id || uid('L'),
    name: p.name ?? 'Layer',
    kind: p.kind ?? 'picture',
    visible: p.visible ?? true,
    locked: p.locked ?? false,
    box: { x: 0, y: 0, w: 0, h: 0, ...(p.box ?? {}) },
    src: p.src ?? null,
    t: { ...T0, ...(p.t ?? {}) },
    bitmap: p.bitmap ?? null,
    alphaMask: p.alphaMask ?? null,
    thumb: p.thumb ?? null,
  };
}

/**
 * Makes a document.
 * @param {object} args
 * @param {string} [args.name='Untitled'] document name.
 * @param {{w: number, h: number}} args.frame picture size in px.
 * @param {object[]} [args.layers=[]] layers, back to front.
 * @param {object} [args.meta={}] extra meta, merged over `createdAt`.
 * @returns {object} a Doc with a new 'D' id.
 */
export function makeDoc({ name = 'Untitled', frame, layers = [], meta = {} }) {
  return {
    id: uid('D'),
    name,
    frame: { w: frame.w, h: frame.h },
    layers,
    meta: { createdAt: Date.now(), ...meta },
  };
}

/**
 * True when a transform equals T0 within 1e-6 on every key.
 * @param {object} t a transform object.
 * @returns {boolean} true for the identity.
 */
export function isIdentity(t) {
  if (!t) return false;
  for (const k of Object.keys(T0)) {
    if (!(Math.abs(t[k] - T0[k]) <= 1e-6)) return false;
  }
  return true;
}

/**
 * Plain-data copy of a document for saving. Drops bitmaps, masks and thumbnails.
 * @param {object} doc a Doc.
 * @returns {object} `{ app, version: 2, name, frame, meta, layers }`, safe for JSON.
 */
export function serializeDoc(doc) {
  return {
    app: 'nb3-studio',
    version: 2,
    name: doc.name,
    frame: { w: doc.frame.w, h: doc.frame.h },
    meta: { ...(doc.meta ?? {}) },
    layers: doc.layers.map((l) => ({
      id: l.id,
      name: l.name,
      kind: l.kind,
      visible: l.visible,
      locked: l.locked,
      box: { ...l.box },
      src: l.src,
      t: { ...l.t },
    })),
  };
}

/**
 * Makes a file-safe name: keeps letters and digits in any script, joins every other run with '-'.
 * @param {string} name a layer name.
 * @returns {string} for example 'cactus-pot'; 'layer' when nothing is left.
 */
export function slug(name) {
  const s = String(name ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
  return s || 'layer';
}

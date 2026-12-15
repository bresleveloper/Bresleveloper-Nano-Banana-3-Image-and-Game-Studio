// sheets.js — the deck of glass sheets: scene graph, layout, pane shader, picking, draw order
// (ENGINE.md §2, §3, §4, §7, §8, §9). Pure functions first, then the Sheets class.
import * as THREE from 'three';
import { clamp, roundTo, compatibleAngles } from './rig.js';

THREE.ColorManagement.enabled = false;

export const PANE_K = 1.08;
export const PANE_RADIUS_K = 0.055;
export const GAP_EPS = 0.0006;
// One continuous stretch (ENGINE §4): the slider first pulls the deck apart in depth (the fan, slider 0 to
// FAN_END), then slides every sheet out to its own place side by side (FAN_END to 1).
export const FAN_END = 0.6;
export const GAP_FAN = 0.55; // z gap between neighbours when the fan is fully open, in picture lengths
export const FAN_POW = 1.7; // the fan opens as pow(s / FAN_END, FAN_POW)
export const SLIDE_POW = 1.25; // the slide travels as pow(t, SLIDE_POW)
export const MARGIN_PX = 14; // design px of room kept around each outline quad for the line and its casing (screen px, any angle)

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/**
 * Units of a document frame (ENGINE §2).
 * @param {{w: number, h: number}} frame picture size in px.
 * @returns {{U: number, fw: number, fh: number}} px per world unit and the frame in world units.
 */
export function frameUnits(frame) {
  const U = Math.max(frame.w, frame.h, 1);
  return { U, fw: frame.w / U, fh: frame.h / U };
}

/**
 * The side-by-side cells of a deck (ENGINE §4 "grid"): the front layer top-left, reading order, the last
 * row centred. The column count is the one whose block of cells is closest to the viewport's shape.
 * @param {number} n number of visible layers.
 * @param {number} fw frame width in world units.
 * @param {number} fh frame height in world units.
 * @param {number} aspect viewport width / height.
 * @returns {{cells: number[][], cols: number, rows: number}} the cell centre [gx, gy] of each layer k (0 = back).
 */
export function gridCells(n, fw, fh, aspect) {
  const cellW = fw * PANE_K * 1.1;
  const cellH = fh * PANE_K * 1.16;
  let cols = 1;
  let best = Infinity;
  for (let c = 1; c <= n; c++) {
    const score = Math.abs(Math.log((c * cellW) / (Math.ceil(n / c) * cellH) / aspect));
    if (score < best - 1e-12) {
      best = score;
      cols = c;
    }
  }
  const rows = Math.max(1, Math.ceil(n / cols));
  const cells = [];
  for (let k = 0; k < n; k++) {
    const j = n - 1 - k;
    const col = j % cols;
    const row = Math.floor(j / cols);
    const inRow = row < rows - 1 ? cols : n - cols * (rows - 1);
    cells.push([(col - (inRow - 1) / 2) * cellW, ((rows - 1) / 2 - row) * cellH]);
  }
  return { cells, cols, rows };
}

/**
 * Where every visible sheet stands (ENGINE §4), plus the deck's half-extents `B` from those targets.
 * 'depth' is one continuous stretch: slider 0 to FAN_END pulls the deck apart in depth (the fan), FAN_END
 * to 1 slides every sheet to its grid cell while the depth gaps close, so at 1 the deck is a flat wall of
 * whole sheets. 'grid' is the pure side-by-side layout at any stretch.
 * @param {object} p
 * @param {number} p.n number of visible layers.
 * @param {number} p.stretch 0…1.
 * @param {string} p.arrangement 'depth' or 'grid'.
 * @param {number} p.fw frame width in world units.
 * @param {number} p.fh frame height in world units.
 * @param {number} p.aspect viewport width / height (grid column choice).
 * @returns {{targets: number[][], B: number[], hw: number, hh: number, gap: number, cols: number, rows: number, e: number}} layout:
 *   `hw`, `hh` the pane half sizes, `gap` the z distance between neighbours, `e` how far the sheets have slid toward
 *   their grid cells.
 */
export function computeLayout({ n, stretch, arrangement, fw, fh, aspect }) {
  const s = clamp(Number.isFinite(stretch) ? stretch : 0, 0, 1);
  const { cells, cols, rows } = gridCells(n, fw, fh, aspect);
  let e;
  let gap;
  if (arrangement === 'grid') {
    e = 1 - Math.pow(1 - s, 3);
    gap = GAP_EPS;
  } else {
    const d = Math.min(1, s / FAN_END);
    const t = Math.max(0, (s - FAN_END) / (1 - FAN_END));
    e = Math.pow(t, SLIDE_POW);
    gap = GAP_EPS + GAP_FAN * Math.pow(d, FAN_POW) * (1 - e); // the fan's gap, closing as the sheets slide out
  }
  const half = (n - 1) / 2;
  const targets = [];
  let bx = 0;
  let by = 0;
  let bz = 0;
  for (let k = 0; k < n; k++) {
    const x = cells[k][0] * e;
    const y = cells[k][1] * e;
    const z = (k - half) * gap;
    targets.push([x, y, z]);
    bx = Math.max(bx, Math.abs(x));
    by = Math.max(by, Math.abs(y));
    bz = Math.max(bz, Math.abs(z));
  }
  const hw = (fw * PANE_K) / 2;
  const hh = (fh * PANE_K) / 2;
  return { targets, B: [bx + hw, by + hh, bz], hw, hh, gap, cols, rows, e };
}

/**
 * Applies a layer's transform to its pivot (ENGINE §3).
 * @param {THREE.Object3D} pivot the layer's pivot group.
 * @param {object} layer the layer (box and t are read).
 * @param {{w: number, h: number}} frame picture size in px.
 * @param {number} U px per world unit.
 */
export function applyTransform(pivot, layer, frame, U) {
  const b = layer.box;
  const t = layer.t;
  const cx = (b.x + b.w / 2 - frame.w / 2) / U;
  const cy = -(b.y + b.h / 2 - frame.h / 2) / U;
  pivot.position.set(cx + t.x / U, cy - t.y / U, t.z / U);
  pivot.rotation.set(-RAD * t.rx, RAD * t.ry, -RAD * t.rz, 'XYZ');
  const sx = Math.abs(t.sx) < 1e-4 ? 1e-4 : t.sx;
  const sy = Math.abs(t.sy) < 1e-4 ? 1e-4 : t.sy;
  pivot.scale.set(sx, sy, 1);
}

/**
 * Reads a pivot back into layer transform values (ENGINE §3), rounded on write: positions 0.1 px,
 * angles 0.1 deg, scale 0.001. The angles are the canonical Euler triple, or with `prev` the equivalent
 * triple nearest the previous values (see compatibleAngles).
 * @param {THREE.Object3D} pivot the layer's pivot group.
 * @param {object} layer the layer (box is read).
 * @param {{w: number, h: number}} frame picture size in px.
 * @param {number} U px per world unit.
 * @param {{rx: number, ry: number, rz: number}|null} [prev] previous stored angles, for continuity.
 * @returns {{x: number, y: number, z: number, rx: number, ry: number, rz: number, sx: number, sy: number}} t values.
 */
export function readTransform(pivot, layer, frame, U, prev) {
  const b = layer.box;
  const cx = (b.x + b.w / 2 - frame.w / 2) / U;
  const cy = -(b.y + b.h / 2 - frame.h / 2) / U;
  const e = new THREE.Euler().setFromQuaternion(pivot.quaternion, 'XYZ');
  const a = compatibleAngles(-DEG * e.x, DEG * e.y, -DEG * e.z, prev);
  return {
    x: roundTo((pivot.position.x - cx) * U, 1),
    y: roundTo(-(pivot.position.y - cy) * U, 1),
    z: roundTo(pivot.position.z * U, 1),
    rx: roundTo(a.rx, 1),
    ry: roundTo(a.ry, 1),
    rz: roundTo(a.rz, 1),
    sx: roundTo(pivot.scale.x, 3),
    sy: roundTo(pivot.scale.y, 3),
  };
}

/**
 * Alpha of a layer's mask at a texture coordinate. A layer without a mask counts as opaque.
 * @param {{w: number, h: number, data: Uint8Array}|null} mask the layer's alphaMask.
 * @param {{x: number, y: number}} uv texture coordinate (v up).
 * @returns {number} 0…255.
 */
export function alphaAt(mask, uv) {
  if (!mask || !mask.data || !mask.w || !mask.h) return 255;
  const col = clamp(Math.floor(uv.x * mask.w), 0, mask.w - 1);
  const row = clamp(Math.floor((1 - uv.y) * mask.h), 0, mask.h - 1);
  return mask.data[row * mask.w + col];
}

const hexRgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255, a];
};

const THEMES = {
  light: {
    normal: { color: hexRgba('#C8C8CE', 1), width: 1.6, casing: hexRgba('#000000', 0), fill: hexRgba('#FFFFFF', 0) },
    hover: { color: hexRgba('#8F93A0', 1), width: 2.0, casing: hexRgba('#000000', 0), fill: hexRgba('#FFFFFF', 0.02) },
    selected: { color: hexRgba('#FFD23F', 1), width: 2.4, casing: hexRgba('#16171A', 0.85), fill: hexRgba('#FFD23F', 0.04) },
  },
  dark: {
    normal: { color: hexRgba('#5B606B', 1), width: 1.6, casing: hexRgba('#000000', 0), fill: hexRgba('#FFFFFF', 0) },
    hover: { color: hexRgba('#A7ADBA', 1), width: 2.0, casing: hexRgba('#000000', 0), fill: hexRgba('#FFFFFF', 0.02) },
    selected: { color: hexRgba('#FFD23F', 1), width: 2.4, casing: hexRgba('#000000', 0.85), fill: hexRgba('#FFD23F', 0.04) },
  },
};
const BOX_STYLE = { color: hexRgba('#FFD23F', 0.9), width: 1.2, casing: hexRgba('#16171A', 0.6), fill: hexRgba('#FFD23F', 0) };

// The pane outline. The distance to the outline is measured on the screen, in px, to the projected contour: the
// fragment's own plane-to-screen map (the inverse of the derivatives of the plane position) carries plane offsets to
// screen px, so a pane seen nearly edge-on, where one pixel spans the pane's whole width, still gets a true distance
// (the plain |d| / |grad d| estimate does not: it paints the whole quad). The quad's margin is measured in screen px as
// well, so the line always has room, and the line fades out as the pane squeezes to nothing.
const PANE_VERT = /* glsl */ `
uniform vec2 uSize;
uniform float uMarginPx;
uniform vec2 uView;
varying vec2 vP;
vec2 toPx(vec4 c) { return c.xy / c.w * 0.5 * uView; }
void main() {
  mat4 mvp = projectionMatrix * modelViewMatrix;
  float e = 0.05 * max(uSize.x, uSize.y);
  vec4 c0 = mvp * vec4(0.0, 0.0, 0.0, 1.0);
  vec4 cx = mvp * vec4(e, 0.0, 0.0, 1.0);
  vec4 cy = mvp * vec4(0.0, e, 0.0, 1.0);
  float m = 0.05;
  if (min(c0.w, min(cx.w, cy.w)) > 1e-4) {
    vec2 s0 = toPx(c0);
    vec2 sx = (toPx(cx) - s0) / e;
    vec2 sy = (toPx(cy) - s0) / e;
    float a = dot(sx, sx);
    float c = dot(sy, sy);
    float b = dot(sx, sy);
    float big = sqrt(0.5 * (a + c + sqrt((a - c) * (a - c) + 4.0 * b * b)));
    float least = abs(sx.x * sy.y - sx.y * sy.x) / max(big, 1e-9);
    m = min(uMarginPx / max(least, 1e-6), 16.0 * max(uSize.x, uSize.y) + 0.5);
  }
  vec2 corner = sign(position.xy);
  vP = corner * (uSize * 0.5 + vec2(m));
  gl_Position = mvp * vec4(vP, 0.0, 1.0);
}`;

const PANE_FRAG = /* glsl */ `
uniform vec2 uSize; uniform float uRadius; uniform float uWidth; uniform float uScale;
uniform vec4 uColor; uniform vec4 uCasing; uniform vec4 uFill;
varying vec2 vP;
const int ARC = 8;
const float ARC_SIN = 0.19509032; // sin and cos of a quarter turn / ARC
const float ARC_COS = 0.98078528;
const float FADE_END = 0.06; // squeeze (screen size of the narrow side / its size seen straight on) where the line is whole again
float sdRoundBox(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float segPx(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-12), 0.0, 1.0);
  return length(p - a - ab * t);
}
// Screen distance in px from plane point p to the contour of a rounded box (corners approximated by ARC chords), the
// plane-to-screen map being the linear map J; the box is symmetric, so p is mirrored into the first quadrant.
float contourPx(vec2 p, mat2 J, vec2 hb, float r) {
  mat2 K = mat2(J[0] * (p.x < 0.0 ? -1.0 : 1.0), J[1] * (p.y < 0.0 ? -1.0 : 1.0));
  vec2 sp = K * abs(p);
  vec2 centre = hb - vec2(r);
  vec2 prev = K * vec2(0.0, hb.y);
  float best = 1e20;
  float s = 0.0;
  float c = 1.0;
  for (int i = 0; i <= ARC; i++) {
    vec2 q = K * (centre + r * vec2(s, c));
    best = min(best, segPx(sp, prev, q));
    prev = q;
    float sn = s * ARC_COS + c * ARC_SIN;
    c = c * ARC_COS - s * ARC_SIN;
    s = sn;
  }
  return min(best, segPx(sp, prev, K * vec2(hb.x, 0.0)));
}
void main(){
  vec2 p = vP;
  vec2 gx = dFdx(p);
  vec2 gy = dFdy(p);
  float det = gx.x * gy.y - gy.x * gx.y;
  float a = dot(gx, gx);
  float c = dot(gy, gy);
  float b = dot(gx, gy);
  float lam = max(0.5 * (a + c + sqrt((a - c) * (a - c) + 4.0 * b * b)), 1e-20); // largest singular value of the map, squared
  float least = inversesqrt(lam);                 // screen px per plane unit along the most squeezed direction
  float squeeze = abs(det) / lam;                 // how much that direction is squeezed against the other one
  vec2 hb = 0.5 * uSize;
  float d = sdRoundBox(p, hb, uRadius);
  float hw = 0.5 * uWidth;
  float reach = max(hw + 0.6, uCasing.a > 0.0 ? hw + 2.1 * uScale : 0.0);
  float fade = smoothstep(0.0, FADE_END, squeeze);
  float line = 0.0;
  float casing = 0.0;
  float inside = d < 0.0 ? 1.0 : 0.0;
  if (least * abs(d) <= reach + 1.0) { // else the contour is farther than the line can reach, whatever the direction
    float dt = det < 0.0 ? min(det, -1e-12) : max(det, 1e-12);
    mat2 J = mat2(gy.y, -gx.y, -gy.x, gx.x) / dt;
    float dist = contourPx(p, J, hb, uRadius);
    line   = (1.0 - smoothstep(hw - 0.6, hw + 0.6, dist)) * uColor.a * fade;
    casing = (1.0 - smoothstep(hw + 0.9 * uScale, hw + 2.1 * uScale, dist)) * uCasing.a * fade;
    inside = 1.0 - smoothstep(-0.6, 0.6, d < 0.0 ? -dist : dist);
  }
  vec4 col = vec4(uFill.rgb * uFill.a, uFill.a) * inside;
  col = col * (1.0 - casing) + vec4(uCasing.rgb, 1.0) * casing;
  col = col * (1.0 - line)   + vec4(uColor.rgb, 1.0) * line;
  if (col.a < 0.003) discard;
  gl_FragColor = col;
}`;

/**
 * The pane / outline material (ENGINE §8): one small shader drawing a rounded outline of constant
 * screen width, premultiplied.
 * @returns {THREE.ShaderMaterial} a new material.
 */
export function makePaneMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSize: { value: new THREE.Vector2(1, 1) },
      uRadius: { value: 0 },
      uWidth: { value: 1.6 },
      uScale: { value: 1 },
      uMarginPx: { value: MARGIN_PX },
      uView: { value: new THREE.Vector2(800, 600) },
      uColor: { value: new THREE.Vector4() },
      uCasing: { value: new THREE.Vector4() },
      uFill: { value: new THREE.Vector4() },
    },
    vertexShader: PANE_VERT,
    fragmentShader: PANE_FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
}

/**
 * A layer material (ENGINE §1): premultiplied blending, raw colour.
 * @param {THREE.Texture} tex the layer texture.
 * @returns {THREE.MeshBasicMaterial} a new material.
 */
export function makeLayerMaterial(tex) {
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    side: THREE.DoubleSide,
    toneMapped: false,
    premultipliedAlpha: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  });
}

function setStyle(mat, st) {
  const u = mat.uniforms;
  u.uColor.value.set(st.color[0], st.color[1], st.color[2], st.color[3]);
  u.uCasing.value.set(st.casing[0], st.casing[1], st.casing[2], st.casing[3]);
  u.uFill.value.set(st.fill[0], st.fill[1], st.fill[2], st.fill[3]);
}

const _v = new THREE.Vector3();
const _view = new THREE.Vector2();

/** The scene graph of the deck: one sheet per layer, each with its glass outline and its picture. */
export class Sheets {
  /**
   * @param {THREE.WebGLRenderer} renderer used for the anisotropy limit.
   */
  constructor(renderer) {
    this._renderer = renderer;
    this.deck = new THREE.Group();
    this.deck.name = 'deck';
    this.unitPlane = new THREE.PlaneGeometry(1, 1);
    this.maxAniso = renderer.capabilities.getMaxAnisotropy();
    this.records = [];
    this.byId = new Map();
    this.frame = { w: 1, h: 1 };
    this.U = 1;
    this.fw = 1;
    this.fh = 1;
    this.paneW = PANE_K;
    this.paneH = PANE_K;
    this.theme = 'light';
  }

  /**
   * Rebuilds every sheet for a document (or clears with null).
   * @param {object|null} doc the document.
   */
  setDoc(doc) {
    for (const rec of this.records) this._dispose(rec);
    this.records = [];
    this.byId = new Map();
    if (!doc) return;
    this.frame = { w: doc.frame.w, h: doc.frame.h };
    const u = frameUnits(this.frame);
    this.U = u.U;
    this.fw = u.fw;
    this.fh = u.fh;
    this.paneW = u.fw * PANE_K;
    this.paneH = u.fh * PANE_K;
    this.sync(doc.layers);
  }

  /**
   * Reconciles the sheets with the layer list: add, remove, reorder, show, hide, new bitmap or box.
   * @param {object[]} layers the document's layers, back to front.
   */
  sync(layers) {
    const prev = this.byId;
    const next = new Map();
    const list = [];
    layers.forEach((layer, index) => {
      let rec = prev.get(layer.id);
      if (rec) prev.delete(layer.id);
      else rec = this._create(layer);
      rec.layer = layer;
      rec.index = index;
      this._refresh(rec);
      next.set(layer.id, rec);
      list.push(rec);
    });
    for (const rec of prev.values()) this._dispose(rec);
    this.records = list;
    this.byId = next;
  }

  /**
   * @param {string} id layer id.
   * @returns {object|undefined} the sheet record.
   */
  get(id) {
    return this.byId.get(id);
  }

  /** @returns {object[]} the sheets of visible layers, back to front. */
  visible() {
    return this.records.filter((r) => r.layer.visible);
  }

  /** Re-applies one layer's `t` to its pivot, and its opacity to its material. @param {object} rec a sheet record. */
  applyT(rec) {
    applyTransform(rec.pivot, rec.layer, this.frame, this.U);
    if (rec.mat) {
      const o = clamp(rec.layer.t.opacity ?? 1, 0, 1);
      rec.mat.opacity = o;
      rec.mat.color.setScalar(o);
    }
  }

  /**
   * Reads a sheet's pivot back as layer transform values.
   * @param {object} rec a sheet record.
   * @param {{rx: number, ry: number, rz: number}|null} [prev] previous stored angles (continuity of the read-back).
   * @returns {object} rounded t values.
   */
  readT(rec, prev) {
    return readTransform(rec.pivot, rec.layer, this.frame, this.U, prev);
  }

  /**
   * Moves the visible sheets toward their layout targets.
   * @param {{targets: number[][]}} layout the layout of the visible layers.
   * @param {number} a smoothing factor 0…1 (1 = jump).
   * @returns {boolean} true while any sheet is still on its way.
   */
  applyLayout(layout, a) {
    let moving = false;
    let i = 0;
    for (const rec of this.records) {
      if (!rec.layer.visible) {
        rec.group.visible = false;
        continue;
      }
      rec.group.visible = true;
      const tg = layout.targets[i++];
      rec.target.set(tg[0], tg[1], tg[2]);
      const p = rec.group.position;
      if (!rec.placed || a >= 1) {
        p.copy(rec.target);
        rec.placed = true;
        continue;
      }
      if (a > 0) p.lerp(rec.target, a);
      if (p.distanceToSquared(rec.target) < 1e-10) p.copy(rec.target);
      else moving = true;
    }
    return moving;
  }

  /**
   * Sets pane and outline styles for the selection, hover, theme and sheet visibility.
   * @param {{selection: string|null, hover: string|null, showSheets: boolean, theme: string}} s the state.
   */
  setStyles({ selection, hover, showSheets, theme }) {
    this.theme = theme === 'dark' ? 'dark' : 'light';
    const set = THEMES[this.theme];
    for (const rec of this.records) {
      const selected = rec.id === selection;
      const st = selected ? set.selected : rec.id === hover ? set.hover : set.normal;
      rec.paneStyle = st;
      setStyle(rec.pane.material, st);
      rec.pane.visible = showSheets || selected;
      rec.boxLine.visible = selected && Boolean(rec.image && rec.image.visible);
    }
  }

  /**
   * Updates the per-frame uniforms: line widths, casing reach and the room kept around each outline quad, all in
   * device px of the drawing buffer the next render goes to.
   * @param {number} _marginWorld unused: the room around a quad is now measured in screen px inside the shader;
   *   kept so callers need not change.
   * @param {number} pixelScale device px per design px of the output: the pixel ratio live, height / 800 in a still.
   */
  updateUniforms(_marginWorld, pixelScale) {
    this._renderer.getDrawingBufferSize(_view);
    const marginPx = MARGIN_PX * pixelScale;
    for (const rec of this.records) {
      const pu = rec.pane.material.uniforms;
      pu.uWidth.value = (rec.paneStyle ? rec.paneStyle.width : 1.6) * pixelScale;
      pu.uScale.value = pixelScale;
      pu.uMarginPx.value = marginPx;
      pu.uView.value.copy(_view);
      const bu = rec.boxLine.material.uniforms;
      bu.uWidth.value = BOX_STYLE.width * pixelScale;
      bu.uScale.value = pixelScale;
      bu.uMarginPx.value = marginPx;
      bu.uView.value.copy(_view);
    }
  }

  /**
   * Sets every draw order (ENGINE §7): farthest plane first, ties by layer index. Needs current matrices.
   * @param {THREE.Camera} camera the camera.
   */
  updateOrder(camera) {
    _v.copy(camera.position);
    this.deck.worldToLocal(_v);
    const camZ = _v.z;
    const vis = this.visible();
    for (const rec of vis) rec.key = Math.abs(camZ - (rec.group.position.z + rec.pivot.position.z));
    const asc = camZ >= 0;
    vis.sort((a, b) => {
      const d = b.key - a.key;
      if (Math.abs(d) > 1e-9) return d;
      return asc ? a.index - b.index : b.index - a.index;
    });
    vis.forEach((rec, r) => {
      rec.rank = r;
      rec.pane.renderOrder = 10 * r;
      if (rec.image) rec.image.renderOrder = 10 * r + 1;
      rec.boxLine.renderOrder = 10 * r + 2;
    });
    for (const rec of this.records) if (!rec.layer.visible) rec.rank = -1;
  }

  /**
   * Picks the layer under a ray: highest draw order first, transparent pixels are click-through.
   * @param {THREE.Raycaster} raycaster a raycaster already aimed.
   * @returns {string|null} the layer id, or null.
   */
  pick(raycaster) {
    const meshes = [];
    for (const rec of this.records) {
      const l = rec.layer;
      if (!l.visible || l.locked || !rec.image || !rec.image.visible || (l.t.opacity ?? 1) <= 0.01) continue;
      meshes.push(rec.image);
    }
    const hits = raycaster.intersectObjects(meshes, false);
    hits.sort((a, b) => b.object.renderOrder - a.object.renderOrder);
    for (const h of hits) {
      const rec = this.byId.get(h.object.userData.id);
      if (rec && h.uv && alphaAt(rec.layer.alphaMask, h.uv) > 24) return rec.id;
    }
    return null;
  }

  /**
   * The four corners of a sheet's pane in world space: top-left, top-right, bottom-right, bottom-left.
   * @param {object} rec a sheet record.
   * @returns {THREE.Vector3[]} four new vectors.
   */
  paneCornersWorld(rec) {
    const hw = this.paneW / 2;
    const hh = this.paneH / 2;
    return [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]].map(([x, y]) => rec.group.localToWorld(new THREE.Vector3(x, y, 0)));
  }

  /** Frees geometries, materials and textures of everything. */
  dispose() {
    for (const rec of this.records) this._dispose(rec);
    this.records = [];
    this.byId = new Map();
    this.unitPlane.dispose();
  }

  _create(layer) {
    const group = new THREE.Group();
    group.name = 'sheet:' + layer.id;
    const pane = new THREE.Mesh(this.unitPlane, makePaneMaterial());
    pane.frustumCulled = false;
    pane.name = 'pane';
    const pivot = new THREE.Group();
    pivot.name = 'pivot';
    const boxLine = new THREE.Mesh(this.unitPlane, makePaneMaterial());
    boxLine.frustumCulled = false;
    boxLine.visible = false;
    boxLine.name = 'boxLine';
    setStyle(boxLine.material, BOX_STYLE);
    pivot.add(boxLine);
    group.add(pane);
    group.add(pivot);
    this.deck.add(group);
    const pu = pane.material.uniforms;
    pu.uSize.value.set(this.paneW, this.paneH);
    pu.uRadius.value = PANE_RADIUS_K * Math.min(this.paneW, this.paneH);
    return {
      id: layer.id,
      layer,
      index: 0,
      group,
      pane,
      pivot,
      image: null,
      boxLine,
      tex: null,
      mat: null,
      bitmap: null,
      boxSig: '',
      target: new THREE.Vector3(),
      placed: false,
      rank: -1,
      key: 0,
      paneStyle: THEMES.light.normal,
    };
  }

  _refresh(rec) {
    const layer = rec.layer;
    const b = layer.box;
    const bm = layer.bitmap;
    const has = Boolean(bm) && bm.width > 0 && bm.height > 0 && b.w > 0 && b.h > 0;
    if (has) {
      if (!rec.image) {
        rec.image = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial());
        rec.image.name = 'image';
        rec.image.userData.id = rec.id;
        rec.pivot.add(rec.image);
      }
      if (bm !== rec.bitmap) {
        if (rec.tex) rec.tex.dispose();
        const tex = new THREE.CanvasTexture(bm);
        tex.colorSpace = THREE.NoColorSpace;
        tex.premultiplyAlpha = true;
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.anisotropy = this.maxAniso;
        const mat = makeLayerMaterial(tex);
        if (rec.mat) rec.mat.dispose();
        rec.image.material.dispose();
        rec.image.material = mat;
        rec.tex = tex;
        rec.mat = mat;
        rec.bitmap = bm;
      }
      const sig = b.w + '|' + b.h;
      if (sig !== rec.boxSig) {
        rec.image.geometry.dispose();
        rec.image.geometry = new THREE.PlaneGeometry(b.w / this.U, b.h / this.U);
        rec.boxSig = sig;
        const bu = rec.boxLine.material.uniforms;
        bu.uSize.value.set(b.w / this.U, b.h / this.U);
        bu.uRadius.value = 0;
      }
      rec.image.visible = true;
    } else if (rec.image) {
      rec.image.visible = false;
    }
    rec.group.visible = layer.visible;
    this.applyT(rec);
  }

  _dispose(rec) {
    this.deck.remove(rec.group);
    if (rec.image) rec.image.geometry.dispose();
    if (rec.tex) rec.tex.dispose();
    if (rec.mat) rec.mat.dispose();
    if (rec.image && rec.image.material) rec.image.material.dispose();
    rec.pane.material.dispose();
    rec.boxLine.material.dispose();
  }
}

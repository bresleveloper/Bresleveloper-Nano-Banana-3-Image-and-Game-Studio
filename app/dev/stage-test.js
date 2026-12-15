// stage-test.js — harness for the 3D stage (ENGINE.md §14). Uses the real store and model, builds a
// synthetic document (frame 1200x800, eight layers; layers=13 adds five more), takes the CONTRACT §9 URL
// params, and with ?selftest=1 drives the stage with synthetic pointer and wheel events and reports every result.
//
// Extra params: spin=1 · insets=top,right,bottom,left · instant=0 (keep smoothing on) · ui=1 (show the strip) ·
// layers=N (1…13, default 8).
// Markers on <body>: data-ready, data-debug (debugState JSON), data-selftest (results JSON), data-error.
import * as THREE from 'three';
import { createStore } from '../js/store.js';
import { makeDoc, makeLayer } from '../js/model.js';
import { Stage } from '../js/stage/stage.js';
import { ORBIT_SPEED, PRESETS, DEFAULT_INSETS, FIT_MARGIN, uiToQuat, fitFor } from '../js/stage/rig.js';
import { GAP_EPS, GAP_FAN, FAN_END, FAN_POW, SLIDE_POW } from '../js/stage/sheets.js';

const FRAME = { w: 1200, h: 800 };
const TAU = Math.PI * 2;
const qs = new URLSearchParams(location.search);
const SELFTEST = qs.get('selftest') === '1';
const STRIP_INSET_TOP = 88; // px the control strip covers at the top (two rows at 1440 wide)
const DEFAULT_LAYERS = 8;
const MAX_LAYERS = 13;
const LAYER_COUNT = Math.min(MAX_LAYERS, Math.max(1, Math.round(Number(qs.get('layers'))) || DEFAULT_LAYERS));
const DEBUG_KEYS = ['stretch', 'arr', 'rot', 'zoom', 'fov', 'select', 'tool', 'theme', 'sheets', 'labels', 't', 'selftest',
  'spin', 'insets', 'instant', 'fresh', 'demo', 'nointro', 'layers'];
const DEBUG = DEBUG_KEYS.some((k) => qs.has(k));
const T_KEYS = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'sx', 'sy'];
const ID = (i) => 'Lharness' + i;
const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ the synthetic document

function drawBackground(c) {
  const g = c.createLinearGradient(0, 0, FRAME.w, FRAME.h);
  g.addColorStop(0, '#9BD3F7');
  g.addColorStop(0.5, '#C9B8F5');
  g.addColorStop(1, '#F7C7A6');
  c.fillStyle = g;
  c.fillRect(0, 0, FRAME.w, FRAME.h);
  c.fillStyle = 'rgba(255,255,255,0.22)';
  c.beginPath();
  c.arc(140, 110, 250, 0, TAU);
  c.fill();
  c.beginPath();
  c.arc(1080, 720, 300, 0, TAU);
  c.fill();
  c.strokeStyle = 'rgba(255,255,255,0.85)';
  c.lineWidth = 6;
  c.strokeRect(12, 12, FRAME.w - 24, FRAME.h - 24);
}

function drawDisc(c) {
  c.save();
  c.shadowColor = 'rgba(20,20,40,0.38)';
  c.shadowBlur = 30;
  c.shadowOffsetY = 20;
  const g = c.createRadialGradient(240, 500, 20, 300, 560, 170);
  g.addColorStop(0, '#FFD27A');
  g.addColorStop(1, '#FF6B4A');
  c.fillStyle = g;
  c.beginPath();
  c.arc(300, 560, 170, 0, TAU);
  c.fill();
  c.restore();
}

function drawRing(c) {
  const g = c.createLinearGradient(770, 120, 1030, 380);
  g.addColorStop(0, '#16C4B0');
  g.addColorStop(1, '#0B7D8E');
  c.fillStyle = g;
  c.beginPath();
  c.arc(900, 250, 130, 0, TAU);
  c.moveTo(970, 250);
  c.arc(900, 250, 70, 0, TAU);
  c.fill('evenodd');
}

function drawStar(c) {
  c.fillStyle = '#FFC93C';
  c.strokeStyle = '#E39B00';
  c.lineWidth = 6;
  c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 150 : 62;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const x = 330 + r * Math.cos(a);
    const y = 230 + r * Math.sin(a);
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
  c.fill();
  c.stroke();
}

function drawBar(c) {
  const g = c.createLinearGradient(480, 0, 980, 0);
  g.addColorStop(0, '#7B61FF');
  g.addColorStop(1, '#B14EFF');
  c.fillStyle = g;
  c.beginPath();
  c.roundRect(480, 560, 500, 80, 40);
  c.fill();
}

function drawTitle(c) {
  c.font = '800 190px Archivo, Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  c.lineJoin = 'round';
  c.lineWidth = 8;
  c.strokeStyle = '#FFFFFF';
  c.strokeText('NB3', 700, 215);
  c.fillStyle = '#1F2A44';
  c.fillText('NB3', 700, 215);
}

function drawStroke(c) {
  c.strokeStyle = '#FF3D81';
  c.lineWidth = 10;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(80, 780);
  c.lineTo(700, 60);
  c.stroke();
}

function drawGem(c) {
  c.fillStyle = '#3DDC84';
  c.strokeStyle = '#FFFFFF';
  c.lineWidth = 5;
  c.lineJoin = 'round';
  c.beginPath();
  c.moveTo(1090, 645);
  c.lineTo(1130, 700);
  c.lineTo(1090, 755);
  c.lineTo(1050, 700);
  c.closePath();
  c.fill();
  c.stroke();
}

// five more cut-outs for the 13-layer document (layers=13)
function drawDots(c) {
  c.fillStyle = '#FF8A3D';
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 3; j++) {
      c.beginPath();
      c.arc(780 + i * 70, 420 + j * 70, 22, 0, TAU);
      c.fill();
    }
  }
}

function drawWave(c) {
  c.strokeStyle = '#2E86DE';
  c.lineWidth = 14;
  c.lineCap = 'round';
  c.lineJoin = 'round';
  c.beginPath();
  for (let x = 60; x <= 700; x += 10) {
    const y = 700 + 34 * Math.sin(x / 38);
    if (x === 60) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.stroke();
}

function drawBadge(c) {
  c.fillStyle = '#FFFFFF';
  c.strokeStyle = '#1F2A44';
  c.lineWidth = 8;
  c.beginPath();
  c.roundRect(540, 330, 150, 150, 30);
  c.fill();
  c.stroke();
  c.fillStyle = '#1F2A44';
  c.font = '800 96px Archivo, Arial, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillText('B', 615, 410);
}

function drawArrow(c) {
  c.fillStyle = '#8E44AD';
  c.beginPath();
  c.moveTo(930, 560);
  c.lineTo(1050, 560);
  c.lineTo(1050, 510);
  c.lineTo(1140, 590);
  c.lineTo(1050, 670);
  c.lineTo(1050, 620);
  c.lineTo(930, 620);
  c.closePath();
  c.fill();
}

function drawMoon(c) {
  c.fillStyle = '#F5E6A8';
  c.beginPath();
  c.arc(130, 140, 80, 0, TAU);
  c.fill();
  c.globalCompositeOperation = 'destination-out';
  c.beginPath();
  c.arc(165, 120, 70, 0, TAU);
  c.fill();
  c.globalCompositeOperation = 'source-over';
}

const DEFS = [
  { name: 'Background', scale: 1, draw: drawBackground },
  { name: 'Disc', scale: 2, draw: drawDisc },
  { name: 'Ring', scale: 1, draw: drawRing },
  { name: 'Star', scale: 2, draw: drawStar },
  { name: 'Bar', scale: 1, draw: drawBar },
  { name: 'Title', scale: 1, draw: drawTitle },
  { name: 'Stroke', scale: 1, draw: drawStroke },
  { name: 'Gem', scale: 2, draw: drawGem },
  { name: 'Dots', scale: 1, draw: drawDots },
  { name: 'Wave', scale: 1, draw: drawWave },
  { name: 'Badge', scale: 2, draw: drawBadge },
  { name: 'Arrow', scale: 1, draw: drawArrow },
  { name: 'Moon', scale: 2, draw: drawMoon },
];

function makeMask(bitmap) {
  const k = Math.min(1, 256 / Math.max(bitmap.width, bitmap.height));
  const w = Math.max(1, Math.round(bitmap.width * k));
  const h = Math.max(1, Math.round(bitmap.height * k));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(bitmap, 0, 0, w, h);
  const d = cx.getImageData(0, 0, w, h).data;
  const data = new Uint8Array(w * h);
  for (let i = 0; i < data.length; i++) data[i] = d[i * 4 + 3];
  return { w, h, data };
}

/** Draws one layer on a frame-sized canvas, cuts it to the box of its non-transparent pixels. */
function cutLayer(i, def) {
  const s = def.scale;
  const full = document.createElement('canvas');
  full.width = FRAME.w * s;
  full.height = FRAME.h * s;
  const fx = full.getContext('2d', { willReadFrequently: true });
  fx.scale(s, s);
  def.draw(fx);
  const W = full.width;
  const H = full.height;
  const px = fx.getImageData(0, 0, W, H).data;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W * 4;
    for (let x = 0; x < W; x++) {
      if (px[row + x * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
  }
  const bx = Math.floor(x0 / s);
  const by = Math.floor(y0 / s);
  const bw = Math.ceil((x1 + 1) / s) - bx;
  const bh = Math.ceil((y1 + 1) / s) - by;
  const bitmap = document.createElement('canvas');
  bitmap.width = bw * s;
  bitmap.height = bh * s;
  bitmap.getContext('2d').drawImage(full, bx * s, by * s, bw * s, bh * s, 0, 0, bw * s, bh * s);
  return makeLayer({ id: ID(i), name: def.name, box: { x: bx, y: by, w: bw, h: bh }, bitmap, alphaMask: makeMask(bitmap) });
}

async function loadFont() {
  try {
    await Promise.race([document.fonts.load('800 190px Archivo'), new Promise((r) => setTimeout(r, 2500))]);
  } catch {
    /* the system font does as well */
  }
}

// ------------------------------------------------------------------ state from the URL

function numbers(text, n) {
  const v = String(text).split(',').map(Number);
  while (v.length < n) v.push(0);
  return v.map((x) => (Number.isFinite(x) ? x : 0));
}

function applyParams(store, stage, ids) {
  const view = {};
  if (qs.has('stretch')) view.stretch = Number(qs.get('stretch'));
  if (qs.has('arr')) view.arrangement = qs.get('arr') === 'grid' ? 'grid' : 'depth';
  if (qs.has('rot')) {
    const [x, y, z] = numbers(qs.get('rot'), 3);
    view.rot = { x, y, z };
  }
  if (qs.has('zoom')) view.zoom = Number(qs.get('zoom'));
  if (qs.has('fov')) view.fov = Number(qs.get('fov'));
  if (qs.has('theme')) view.stageTheme = qs.get('theme') === 'dark' ? 'dark' : 'light';
  if (qs.has('sheets')) view.showSheets = qs.get('sheets') !== '0';
  if (qs.has('labels')) view.showLabels = qs.get('labels') !== '0';
  if (qs.has('spin')) view.spin = qs.get('spin') === '1';
  if (Object.keys(view).length) store.setView(view, { source: 'ui' });
  if (qs.has('insets')) {
    const [top, right, bottom, left] = numbers(qs.get('insets'), 4);
    stage.setSafeInsets({ top, right, bottom, left });
  }
  if (qs.has('tool')) store.setTool(qs.get('tool'));
  if (qs.has('select')) {
    const id = ids[Number(qs.get('select'))];
    if (id) store.select(id);
  }
  if (qs.has('t') && store.state.selection) {
    const v = numbers(qs.get('t'), 8);
    const t = {};
    T_KEYS.forEach((k, i) => {
      t[k] = v[i];
    });
    if (!qs.get('t').split(',')[6]) t.sx = 1;
    if (!qs.get('t').split(',')[7]) t.sy = 1;
    store.updateLayer(store.state.selection, { t }, { live: false, label: 'Set transform' });
  }
}

// ------------------------------------------------------------------ the strip (manual use only)

function wireStrip(store, stage) {
  const strip = $('strip');
  if (!DEBUG || qs.get('ui') === '1') {
    strip.hidden = false;
    stage.setSafeInsets({ top: STRIP_INSET_TOP }); // the deck is framed below the strip, as the app frames it below its toolbars
  }
  const presets = $('presets');
  for (const name of Object.keys(PRESETS)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = name;
    b.addEventListener('click', () => stage.setViewPreset(name));
    presets.appendChild(b);
  }
  $('ctlStretch').addEventListener('input', (e) => store.setView({ stretch: Number(e.target.value) }, { source: 'ui' }));
  $('ctlArr').addEventListener('change', (e) => store.setView({ arrangement: e.target.value }, { source: 'ui' }));
  $('ctlTool').addEventListener('change', (e) => store.setTool(e.target.value));
  $('ctlSpin').addEventListener('change', (e) => store.setView({ spin: e.target.checked }, { source: 'ui' }));
  $('ctlTheme').addEventListener('change', (e) => store.setView({ stageTheme: e.target.value }, { source: 'ui' }));
  $('ctlOpen').addEventListener('click', () => stage.playOpen());
  $('ctlFrame').addEventListener('click', () => stage.frame());
  store.on('view', ({ patch }) => {
    if (patch.stretch !== undefined) $('ctlStretch').value = String(patch.stretch);
    if (patch.stageTheme !== undefined) document.body.dataset.theme = patch.stageTheme;
    const v = store.state.view;
    $('ctlInfo').textContent = 'rot ' + [v.rot.x, v.rot.y, v.rot.z].map((n) => Math.round(n)).join(',') + ' zoom ' + v.zoom.toFixed(2);
  });
}

/** Keys 1 to 5 jump to the presets as the app's do (main.js PRESET_KEYS), for the real-input checks. */
function wirePresetKeys(stage) {
  const keys = { 1: 'front', 2: 'threeQuarter', 3: 'right', 4: 'top', 5: 'back' };
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
    if (keys[e.key]) stage.setViewPreset(keys[e.key]);
  });
}

// ------------------------------------------------------------------ self-tests

function sepQuads(A, B) {
  let best = -Infinity;
  for (const poly of [A, B]) {
    for (let i = 0; i < 4; i++) {
      const p = poly[i];
      const q = poly[(i + 1) % 4];
      let nx = q.y - p.y;
      let ny = p.x - q.x;
      const len = Math.hypot(nx, ny) || 1;
      nx /= len;
      ny /= len;
      const pa = A.map((v) => v.x * nx + v.y * ny);
      const pb = B.map((v) => v.x * nx + v.y * ny);
      const gap = Math.max(Math.min(...pb) - Math.max(...pa), Math.min(...pa) - Math.max(...pb));
      if (gap > best) best = gap;
    }
  }
  return best;
}

const r5 = (v) => Math.round(v * 1e5) / 1e5;

/** A new document with untouched layers that share the template bitmaps: the first `count` templates. */
function freshDoc(templates, count = LAYER_COUNT) {
  return makeDoc({ name: 'Harness', frame: FRAME, layers: templates.slice(0, count).map((tpl) => makeLayer({ ...tpl, t: undefined })) });
}

/**
 * Moves a synthetic mouse pointer outward from a layer's pivot until the gizmo reports the wanted handle
 * under it. Leaves the pointer there. Used by the self-tests and by the real-input checks to find a handle.
 * @returns {{x: number, y: number}|null} CSS px on the canvas, or null when no such handle was found.
 */
function findHandle(stage, id, axis) {
  const rec = stage.sheets.get(id);
  const c = stage.worldToScreen(rec.pivot.getWorldPosition(new THREE.Vector3()));
  const r0 = stage.canvas.getBoundingClientRect();
  for (let r = 8; r <= 280; r += 4) {
    for (let a = 0; a < 360; a += 5) {
      const x = c.x + r * Math.cos((a * Math.PI) / 180);
      const y = c.y + r * Math.sin((a * Math.PI) / 180);
      stage.canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, composed: true, clientX: r0.left + x, clientY: r0.top + y,
        pointerId: 1, pointerType: 'mouse', isPrimary: true, button: -1, buttons: 0 }));
      if (stage.gizmo.axis === axis) return { x, y };
    }
  }
  return null;
}

// ------------------------------------------------------------------ edge-on outline probe

const EDGE_ANGLES = [84, 87, 88.5, 89.5, 90, 90.5, 93];
const OUT_T = 3; // a channel difference (of 255) between "with outlines" and "without" that counts as painted
const LINE_T = 8; // ... that counts as an outline pixel in the monotonic count

/** Distance in px from a point to a convex quad (0 inside it); the quad may be a sliver or a line. */
function quadDist(x, y, q) {
  let best = Infinity;
  let pos = 0;
  let neg = 0;
  let area = 0;
  for (let i = 0; i < 4; i++) {
    const a = q[i];
    const b = q[(i + 1) % 4];
    const abx = b.x - a.x;
    const aby = b.y - a.y;
    const cross = abx * (y - a.y) - aby * (x - a.x);
    if (cross > 0) pos++;
    else if (cross < 0) neg++;
    area += a.x * b.y - b.x * a.y;
    const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (y - a.y) * aby) / (abx * abx + aby * aby || 1)));
    best = Math.min(best, Math.hypot(x - a.x - abx * t, y - a.y - aby * t));
  }
  return Math.abs(area) > 1 && (pos === 0 || neg === 0) ? 0 : best;
}

/** Runs fn and returns its value with the pane quads (4 screen points each) the first render call inside it drew. */
function withQuads(stage, fn) {
  const own = Object.prototype.hasOwnProperty.call(stage.renderer, 'render');
  const real = stage.renderer.render;
  let quads = null;
  stage.renderer.render = function seen(scene, cam) {
    if (!quads) {
      const size = stage.renderer.getDrawingBufferSize(new THREE.Vector2());
      quads = stage.sheets.visible().map((rec) => stage.sheets.paneCornersWorld(rec).map((p) => {
        p.applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
        return { x: ((p.x + 1) / 2) * size.x, y: ((1 - p.y) / 2) * size.y };
      }));
    }
    return real.call(this, scene, cam);
  };
  try {
    return { value: fn(), quads };
  } finally {
    if (own) stage.renderer.render = real;
    else delete stage.renderer.render;
  }
}

const pixelsOf = (canvas) => canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data;

/**
 * What the outlines painted in two renders of the same view, with and without them: how many pixels, how much
 * paint in all, and how far the farthest painted pixel lies outside every pane's projected quad.
 * @param {object} a { on, off, quads, tol } the two canvases, the quads of the "on" render, allowed reach in px.
 * @returns {object} count (pixels with a difference of LINE_T or more), mass (sum of differences / 255), maxOut (px),
 *   nOut (pixels farther out than tol), bbox [x0, y0, x1, y1] of the painted pixels.
 */
function paintedOutside({ on, off, quads, tol }) {
  const A = pixelsOf(on);
  const B = pixelsOf(off);
  const W = on.width;
  const H = on.height;
  let count = 0;
  let mass = 0;
  let maxOut = 0;
  let nOut = 0;
  let x0 = W;
  let y0 = H;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const d = Math.max(Math.abs(A[i] - B[i]), Math.abs(A[i + 1] - B[i + 1]), Math.abs(A[i + 2] - B[i + 2]));
      if (d === 0) continue;
      mass += d / 255;
      if (d >= LINE_T) count++;
      if (d >= OUT_T) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        let near = Infinity;
        for (const q of quads) near = Math.min(near, quadDist(x + 0.5, y + 0.5, q));
        if (near > maxOut) maxOut = near;
        if (near > tol) nOut++;
      }
    }
  }
  return { count, mass: Math.round(mass * 100) / 100, maxOut: Math.round(maxOut * 100) / 100, nOut, bbox: [x0, y0, x1, y1], tol };
}

/** The deck of the edge-on checks: one pane ('one') or the wall of eight panes at stretch 1 ('wall'). */
function edgeDeck({ store, stage, templates }, subject) {
  store.setDoc(freshDoc(templates, subject === 'one' ? 1 : DEFAULT_LAYERS));
  store.setTool('orbit');
  store.setView({
    stretch: subject === 'one' ? 0 : 1, arrangement: 'depth', rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 }, fov: 30,
    spin: false, showSheets: true, showLabels: false, stageTheme: 'light',
  }, { source: 'ui' });
  store.select(null);
  stage.setInstant(true);
  stage.rig.cancelMotion();
  stage.renderNow();
}

/**
 * One still of the edge-on check, with and without outlines.
 * @param {object} ctx { store, stage, templates }.
 * @param {object} o { subject: 'one'|'wall', axis: 'x'|'y', angle, width, height, background }.
 * @returns {{on: HTMLCanvasElement, off: HTMLCanvasElement, quads: object[][], stats: object}} both canvases, the quads and the measurements.
 */
function edgeStill(ctx, o) {
  const { stage } = ctx;
  const quat = uiToQuat(o.axis === 'x' ? { x: o.angle, y: 0, z: 0 } : { x: 0, y: o.angle, z: 0 }).toArray();
  const spec = { width: o.width, height: o.height, quat, stretch: o.subject === 'one' ? 0 : 1, arrangement: 'depth', background: o.background || '#000000' };
  const seen = withQuads(stage, () => stage.renderStill({ ...spec, showSheets: true }));
  const off = stage.renderStill({ ...spec, showSheets: false });
  const tol = 1.5 * Math.max(1, o.height / 800);
  return { on: seen.value, off, quads: seen.quads, stats: paintedOutside({ on: seen.value, off, quads: seen.quads, tol }) };
}

/**
 * The outline of a pane at a series of angles toward edge-on, from stills.
 * @param {object} ctx { store, stage, templates }.
 * @param {object} o { subject, axis, width, height, angles }.
 * @returns {object[]} per angle: angle and the measurements of edgeStill.
 */
function edgeSeries(ctx, o) {
  edgeDeck(ctx, o.subject);
  return (o.angles || EDGE_ANGLES).map((angle) => ({ angle, ...edgeStill(ctx, { ...o, angle }).stats }));
}

/**
 * The selected pane's outline (live canvas, with the selection and without it) at one angle. The panes of the
 * 'wall' (stretch 1) and the single pane all lie in planes through the view axis at 90 degrees, so each is exactly
 * edge-on there (a pane off the axis, as in a fanned deck, is seen from the side and keeps a sliver).
 * @param {object} ctx { store, stage, templates, ids }.
 * @param {object} o { subject: 'one'|'wall', axis, angle }.
 * @returns {object} the measurements of paintedOutside for the difference the selection made.
 */
function edgeSelected(ctx, { subject = 'wall', axis, angle }) {
  const { store, stage } = ctx;
  edgeDeck(ctx, subject);
  const ids = stage.debugState().sheets.map((s) => s.id);
  store.setView({ rot: axis === 'x' ? { x: angle, y: 0, z: 0 } : { x: 0, y: angle, z: 0 } }, { source: 'ui' });
  stage.renderNow();
  const grab = () => {
    stage.renderNow();
    const gl = stage.renderer.domElement;
    const c = document.createElement('canvas');
    c.width = gl.width;
    c.height = gl.height;
    const x = c.getContext('2d');
    x.fillStyle = '#000000';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(gl, 0, 0);
    return c;
  };
  const pick = ids[Math.min(3, ids.length - 1)];
  store.select(null);
  const off = grab();
  store.select(pick);
  const on = grab();
  const dpr = gl2dpr(stage);
  const quads = stage.debugState().sheets.filter((s) => s.visible && s.id === pick).map((s) => s.corners.map((c) => ({ x: c.x * dpr, y: c.y * dpr })));
  store.select(null);
  return paintedOutside({ on, off, quads, tol: 3.8 });
}

const gl2dpr = (stage) => stage.renderer.domElement.width / stage.size.w;

/**
 * 4x nearest-neighbour crops of the edge-on stills on one sheet (columns = angles, rows = one pane, the wall),
 * each around the end of the deck's silhouette where the streaks used to run out.
 * @param {object} ctx { store, stage, templates }.
 * @param {object} o { axis, angles, width, height, crop: {w, h}, scale }.
 * @returns {string} the sheet as a PNG data URL.
 */
function edgeSheet(ctx, { axis = 'y', angles = [88.5, 89.5], width = 640, height = 360, crop = { w: 100, h: 56 }, scale = 4 }) {
  const rows = ['one', 'wall'];
  const tw = crop.w * scale;
  const th = crop.h * scale;
  const sheet = document.createElement('canvas');
  sheet.width = tw * angles.length + 6 * (angles.length + 1);
  sheet.height = (th + 22) * rows.length + 6;
  const g = sheet.getContext('2d');
  g.fillStyle = '#3A3D45';
  g.fillRect(0, 0, sheet.width, sheet.height);
  g.imageSmoothingEnabled = false;
  g.font = '13px sans-serif';
  rows.forEach((subject, r) => {
    edgeDeck(ctx, subject);
    angles.forEach((angle, c) => {
      const s = edgeStill(ctx, { subject, axis, angle, width, height, background: '#101114' });
      const pts = s.quads.flat();
      const xs = pts.map((p) => p.x);
      const ys = pts.map((p) => p.y);
      // the end of the silhouette: the top of a vertical line, the left end of a horizontal one
      const cx = axis === 'y' ? (Math.min(...xs) + Math.max(...xs)) / 2 : Math.min(...xs) + crop.w * 0.3;
      const cy = axis === 'y' ? Math.min(...ys) + crop.h * 0.3 : (Math.min(...ys) + Math.max(...ys)) / 2;
      const sx = Math.max(0, Math.min(width - crop.w, Math.round(cx - crop.w / 2)));
      const sy = Math.max(0, Math.min(height - crop.h, Math.round(cy - crop.h / 2)));
      const ox = 6 + c * (tw + 6);
      const oy = 6 + r * (th + 22) + 16;
      g.drawImage(s.on, sx, sy, crop.w, crop.h, ox, oy, tw, th);
      g.fillStyle = '#FFFFFF';
      g.fillText((subject === 'one' ? 'one pane' : 'wall of 8') + ', ' + angle + ' deg about ' + axis.toUpperCase() + ', ' + width + 'x' + height + ', crop at ' + sx + ',' + sy, ox, oy - 4);
    });
  });
  return sheet.toDataURL('image/png');
}

function runSelfTests({ store, stage, templates, ids }) {
  const results = [];
  const check = (name, pass, got, want) => results.push({ name, pass: Boolean(pass), got, want });
  const canvas = stage.canvas;
  const AX = new THREE.Vector3(1, 0, 0);
  const AY = new THREE.Vector3(0, 1, 0);
  const AZ = new THREE.Vector3(0, 0, 1);
  const quat = () => new THREE.Quaternion().fromArray(stage.getQuat());

  // the self-tests always run on the default eight layers (o.layers asks for another count, up to 13)
  const fresh = (count = DEFAULT_LAYERS) => freshDoc(templates, count);

  function setup(o = {}) {
    store.setDoc(fresh(o.layers));
    store.setTool(o.tool || 'orbit');
    store.setView({
      stretch: o.stretch ?? 0, arrangement: o.arr || 'depth', rot: o.rot || { x: 0, y: 0, z: 0 }, zoom: o.zoom ?? 1,
      pan: o.pan || { x: 0, y: 0 }, fov: 30, spin: false, showSheets: true, showLabels: o.labels ?? true, stageTheme: 'light',
    }, { source: 'ui' });
    if (o.select !== undefined && o.select !== null) store.select(ids[o.select]);
    stage.setInstant(true);
    stage.rig.cancelMotion();
    stage.renderNow();
  }

  function pe(type, x, y, o = {}) {
    const r = canvas.getBoundingClientRect();
    const init = {
      bubbles: true, cancelable: true, composed: true, clientX: r.left + x, clientY: r.top + y, pointerId: 1,
      pointerType: 'mouse', isPrimary: true, button: o.button ?? (type === 'pointermove' ? -1 : 0), buttons: o.buttons ?? 0,
      shiftKey: Boolean(o.shift), ctrlKey: Boolean(o.ctrl), altKey: Boolean(o.alt),
    };
    canvas.dispatchEvent(new PointerEvent(type, init));
  }
  const mask = (b) => (b === 2 ? 2 : b === 1 ? 4 : 1);
  function path(points, o = {}) {
    const button = o.button ?? 0;
    const buttons = mask(button);
    const p0 = points[0];
    pe('pointerdown', p0.x, p0.y, { ...o, button, buttons });
    for (let i = 1; i < points.length; i++) pe('pointermove', points[i].x, points[i].y, { ...o, buttons });
    const pn = points[points.length - 1];
    pe('pointerup', pn.x, pn.y, { ...o, button, buttons: 0 });
  }
  function drag(a, b, o = {}) {
    const steps = o.steps || 8;
    const pts = [];
    for (let i = 0; i <= steps; i++) pts.push({ x: a.x + ((b.x - a.x) * i) / steps, y: a.y + ((b.y - a.y) * i) / steps });
    path(pts, o);
  }
  const click = (p, o = {}) => path([p, p], o);
  const size = () => stage.debugState().size;
  const sheetsOf = () => stage.debugState().sheets.filter((s) => s.visible);

  // 1. orbit
  {
    setup();
    const q0 = quat();
    const c = { x: size().w / 2, y: size().h / 2 };
    drag({ x: c.x - 100, y: c.y }, { x: c.x + 100, y: c.y });
    const want = new THREE.Quaternion().setFromAxisAngle(AY, 200 * ORBIT_SPEED).multiply(q0);
    const err = quat().angleTo(want);
    check('1 orbit', err < 0.001, 'angle error ' + r5(err) + ' rad', '< 0.001 rad vs qY(200*ORBIT_SPEED)*Q0');
  }

  // 2. no clamp
  {
    setup();
    const q0 = quat();
    const c = { x: size().w / 2, y: size().h / 2 };
    for (let i = 0; i < 12; i++) drag({ x: c.x - 100, y: c.y }, { x: c.x + 100, y: c.y });
    for (let i = 0; i < 9; i++) drag({ x: c.x, y: c.y - 100 }, { x: c.x, y: c.y + 100 });
    const want = new THREE.Quaternion().setFromAxisAngle(AX, 9 * 200 * ORBIT_SPEED)
      .multiply(new THREE.Quaternion().setFromAxisAngle(AY, 12 * 200 * ORBIT_SPEED)).multiply(q0);
    const err = quat().angleTo(want);
    const turns = (12 * 200 * ORBIT_SPEED) / TAU;
    check('2 no clamp', err < 0.001 && turns > 2, 'angle error ' + r5(err) + ' rad, ' + r5(turns) + ' turns about y',
      '< 0.001 rad vs qX(9*200s)*qY(12*200s)*Q0, well over 360 deg');
  }

  // 3. roll
  {
    setup();
    const cx = size().w / 2;
    const cy = size().h / 2;
    const pts = [];
    for (let i = 0; i <= 18; i++) pts.push({ x: cx + 250 * Math.cos((i * 5 * Math.PI) / 180), y: cy + 250 * Math.sin((i * 5 * Math.PI) / 180) });
    path(pts, { shift: true });
    const want = new THREE.Quaternion().setFromAxisAngle(AZ, -Math.PI / 2);
    const err = quat().angleTo(want);
    const rz = stage.debugState().rot.z;
    check('3 roll', err < 0.001 && Math.abs(rz - 90) < 0.05, 'angle error ' + r5(err) + ' rad, rot.z ' + rz,
      '90 deg about Z (rot.z = +90), error < 0.001 rad');
  }

  // 4. zoom
  {
    setup();
    const d0 = stage.debugState();
    const cur = { x: d0.size.w / 2 + 180, y: d0.size.h / 2 - 90 };
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((cur.x / d0.size.w) * 2 - 1, -(cur.y / d0.size.h) * 2 + 1), stage.camera);
    const P = ray.ray.intersectPlane(new THREE.Plane(AZ, 0), new THREE.Vector3());
    canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -400, deltaMode: 0, clientX: canvas.getBoundingClientRect().left + cur.x,
      clientY: canvas.getBoundingClientRect().top + cur.y, bubbles: true, cancelable: true }));
    const z = stage.debugState().zoom;
    const s = stage.worldToScreen(P);
    const moved = Math.hypot(s.x - cur.x, s.y - cur.y);
    check('4 zoom', Math.abs(z - Math.exp(0.6)) < 1e-6 && moved < 1, 'zoom ' + r5(z) + ', point moved ' + r5(moved) + ' px',
      'zoom = exp(0.6) = ' + r5(Math.exp(0.6)) + ', point under cursor moved < 1 px');
  }

  // 5. pan
  {
    setup();
    const wpp = stage.debugState().wpp;
    const c = { x: size().w / 2, y: size().h / 2 };
    drag(c, { x: c.x + 100, y: c.y + 50 }, { button: 2, steps: 5 });
    const pan = stage.debugState().pan;
    const ex = -100 * wpp;
    const ey = 50 * wpp;
    check('5 pan', Math.abs(pan.x - ex) < 1e-6 && Math.abs(pan.y - ey) < 1e-6,
      'pan ' + r5(pan.x) + ', ' + r5(pan.y), 'pan (' + r5(ex) + ', ' + r5(ey) + ') = (-100*wpp, +50*wpp)');
  }

  // 6. click selects
  {
    const out = {};
    for (const [label, o] of [['grid 1', { arr: 'grid', stretch: 1 }], ['depth 0', {}]]) {
      setup(o);
      const p = stage.framePointToScreen(ids[3], 330, 230);
      click(p);
      out[label + ' layer 3'] = store.state.selection === ids[3];
      click({ x: 3, y: 3 });
      out[label + ' empty'] = store.state.selection === null;
    }
    check('6 click selects', Object.values(out).every(Boolean), JSON.stringify(out),
      'layer 3 content centre selects layer 3 and an empty click selects null, in grid at 1 and depth at 0');
  }

  // 7. click-through
  {
    setup();
    click(stage.framePointToScreen(ids[2], 900, 250));
    const hole = store.state.selection;
    store.select(null);
    click(stage.framePointToScreen(ids[2], 1000, 250));
    const stroke = store.state.selection;
    check('7 click-through', hole === ids[0] && stroke === ids[2], 'hole -> ' + hole + ', stroke -> ' + stroke,
      'ring hole -> ' + ids[0] + ' (background), ring stroke -> ' + ids[2] + ' (ring)');
  }

  // 8. move tool
  {
    setup({ tool: 'move' });
    const wpp = stage.debugState().wpp;
    const p = stage.framePointToScreen(ids[4], 700, 600);
    drag(p, { x: p.x + 80, y: p.y + 40 });
    const t = store.layer(ids[4]).t;
    const ex = 80 * wpp * FRAME.w;
    const ey = 40 * wpp * FRAME.w;
    const after = stage.layerPointToScreen(ids[4], 700, 600);
    const follow = Math.hypot(after.x - (p.x + 80), after.y - (p.y + 40));
    const undone = store.undo();
    const t2 = store.layer(ids[4]).t;
    const ok = Math.abs(t.x - ex) <= 1 && Math.abs(t.y - ey) <= 1 && follow < 1 && undone && t2.x === 0 && t2.y === 0 && !store.canUndo();
    check('8 move tool', ok, 't (' + t.x + ', ' + t.y + '), on-screen follow error ' + r5(follow) + ' px, after one undo (' + t2.x + ', ' + t2.y + '), canUndo ' + store.canUndo(),
      't = (' + r5(ex) + ', ' + r5(ey) + ') +-1 picture px, layer follows the cursor < 1 px, one undo restores');
  }

  // 9. continuous stretch layout (ENGINE §4)
  {
    const out = {};
    const targetsOf = () => sheetsOf().sort((a, b) => a.index - b.index).map((sh) => sh.target);
    setup({ stretch: 1, arr: 'grid' });
    const cells = targetsOf().map((t) => [t[0], t[1]]); // every sheet's grid cell (the grid arrangement at stretch 1, e = 1)
    const n = cells.length;
    const wanted = (s) => {
      const d = Math.min(1, s / FAN_END);
      const t = Math.max(0, (s - FAN_END) / (1 - FAN_END));
      const g = Math.pow(t, SLIDE_POW);
      const fan = GAP_EPS + GAP_FAN * Math.pow(d, FAN_POW);
      const step = GAP_EPS + (fan - GAP_EPS) * (1 - g);
      return cells.map((c, k) => [c[0] * g, c[1] * g, (k - (n - 1) / 2) * step]);
    };
    const worst = (a, b) => Math.max(...a.map((v, k) => Math.max(Math.abs(v[0] - b[k][0]), Math.abs(v[1] - b[k][1]), Math.abs(v[2] - b[k][2]))));
    for (const s of [0, 0.3, 0.6, 0.8, 1]) {
      setup({ stretch: s });
      const t = targetsOf();
      const gaps = t.slice(1).map((v, i) => v[2] - t[i][2]);
      out['s ' + s] = {
        zGapMin: r5(Math.min(...gaps)), zGapMax: r5(Math.max(...gaps)), maxAbsXY: r5(Math.max(...t.map((v) => Math.max(Math.abs(v[0]), Math.abs(v[1]))))),
        worstVsFormula: worst(t, wanted(s)),
      };
    }
    const ok = (k) => out['s ' + k].worstVsFormula < 1e-6;
    const gapNear = (s, want) => Math.abs(out['s ' + s].zGapMin - want) < 1e-5 && Math.abs(out['s ' + s].zGapMax - want) < 1e-5;
    const pass = ok(0) && ok(0.3) && ok(0.6) && ok(0.8) && ok(1) && gapNear(0, GAP_EPS) && gapNear(0.6, GAP_EPS + GAP_FAN) && gapNear(1, GAP_EPS)
      && out['s 0'].maxAbsXY < 1e-6 && out['s 0.6'].maxAbsXY < 1e-6 && out['s 1'].maxAbsXY > 1;
    check('9 continuous stretch layout', pass, JSON.stringify(out),
      's 0: z gap = GAP_EPS (' + GAP_EPS + '); s 0.6: z gap = GAP_EPS + GAP_FAN (' + r5(GAP_EPS + GAP_FAN) + ') and every x = y = 0; s 1: every target = its grid cell and z gap = GAP_EPS; '
      + 's 0.3 and 0.8: targets match the formula (FAN_END ' + FAN_END + ', GAP_FAN ' + GAP_FAN + ', pow ' + FAN_POW + ' / ' + SLIDE_POW + '), all within 1e-6');
  }

  // 10. all parts visible
  {
    const out = {};
    let ok = true;
    for (const [label, o] of [['depth 1 front', { stretch: 1 }], ['depth 1 threeQuarter', { stretch: 1, rot: { x: -14, y: -38, z: 0 } }],
      ['depth 1 rot 20,200,35', { stretch: 1, rot: { x: 20, y: 200, z: 35 } }], ['grid 1 front', { stretch: 1, arr: 'grid' }]]) {
      setup(o);
      const d = stage.debugState();
      const vis = d.sheets.filter((s) => s.visible);
      const inside = vis.every((s) => s.corners.every((c) => c.x >= 0 && c.x <= d.size.w && c.y >= 0 && c.y <= d.size.h));
      let worstSep = Infinity;
      for (let i = 0; i < vis.length; i++) for (let j = i + 1; j < vis.length; j++) worstSep = Math.min(worstSep, sepQuads(vis[i].corners, vis[j].corners));
      const pass = inside && worstSep > 0;
      ok = ok && pass;
      out[label] = { cornersInsideCanvas: inside, worstSeparationPx: r5(worstSep), n: vis.length };
    }
    check('10 all parts visible', ok, JSON.stringify(out), 'stretch 1: every pane corner inside the canvas and every pair separated by > 0 px (SAT), front, threeQuarter, rot 20,200,35, and grid front');
  }

  // 11. draw order
  {
    const ranksOf = () => sheetsOf().sort((a, b) => a.index - b.index).map((s) => s.rank);
    const rising = (r) => r.every((v, i) => i === 0 || v > r[i - 1]);
    const out = {};
    let ok = true;
    for (const [label, o, up] of [['front 0', { stretch: 0 }, true], ['front 0.5', { stretch: 0.5 }, true],
      ['back 0.5', { stretch: 0.5, rot: { x: 0, y: 180, z: 0 } }, false], ['back 0', { stretch: 0, rot: { x: 0, y: 180, z: 0 } }, false]]) {
      setup(o);
      const r = ranksOf();
      const pass = up ? rising(r) : rising([...r].reverse());
      ok = ok && pass;
      out[label] = r.join(',');
    }
    check('11 draw order', ok, JSON.stringify(out), 'front view: rank rises with layer index; back view: it falls');
  }

  // 12. captureFlat
  {
    setup();
    const flat = stage.captureFlat({ maxSide: 600, background: 'transparent' });
    const bg = templates[0].bitmap;
    const sx = Math.floor(bg.width / 2);
    const sy = Math.floor(bg.height / 2);
    const want = bg.getContext('2d').getImageData(sx, sy, 1, 1).data;
    const got = flat.getContext('2d').getImageData(Math.floor(flat.width / 2), Math.floor(flat.height / 2), 1, 1).data;
    const diff = Math.max(Math.abs(got[0] - want[0]), Math.abs(got[1] - want[1]), Math.abs(got[2] - want[2]));
    const ratio = flat.width / flat.height;
    check('12 captureFlat', Math.abs(ratio - 1.5) < 0.004 && Math.max(flat.width, flat.height) === 600 && diff <= 2,
      flat.width + 'x' + flat.height + ', centre pixel [' + got.slice(0, 3) + '] vs background [' + want.slice(0, 3) + '], max diff ' + diff,
      'size ratio 1.5, long side 600, centre pixel within 2 per channel of the background centre');
  }

  // 13. fit (ENGINE §5: exact framing)
  {
    const TQ = { x: -14, y: -38, z: 0 };
    const states = [
      ['front 0', { stretch: 0 }],
      ['threeQuarter 0.3', { stretch: 0.3, rot: TQ }],
      ['threeQuarter 0.6', { stretch: 0.6, rot: TQ }],
      ['rot 0,-90,0 at 0.6', { stretch: 0.6, rot: { x: 0, y: -90, z: 0 } }],
      ['threeQuarter 1', { stretch: 1, rot: TQ }],
      ['rot 20,200,35 at 0.5', { stretch: 0.5, rot: { x: 20, y: 200, z: 35 } }],
      ['front 1 (extra)', { stretch: 1 }],
      ['threeQuarter 0.3, 13 layers (extra)', { stretch: 0.3, rot: TQ, layers: 13 }],
    ];
    const out = {};
    let ok = true;
    for (const [label, o] of states) {
      setup(o);
      const d = stage.debugState();
      const ins = d.insets;
      const L = ins.left;
      const T = ins.top;
      const R = d.size.w - ins.right;
      const Bt = d.size.h - ins.bottom;
      const pts = d.sheets.filter((s) => s.visible).flatMap((s) => s.corners);
      const xs = pts.map((c) => c.x);
      const ys = pts.map((c) => c.y);
      const fracW = (Math.max(...xs) - Math.min(...xs)) / (R - L);
      const fracH = (Math.max(...ys) - Math.min(...ys)) / (Bt - T);
      const dx = (Math.min(...xs) + Math.max(...xs)) / 2 - (L + R) / 2;
      const dy = (Math.min(...ys) + Math.max(...ys)) / 2 - (T + Bt) / 2;
      const inside = pts.every((c) => c.x >= L - 3 && c.x <= R + 3 && c.y >= T - 3 && c.y <= Bt + 3);
      const limit = Math.max(fracW, fracH);
      // what the closed-form camera position alone would give for the same state: the pane corners projected
      const vis = d.sheets.filter((s) => s.visible).sort((p, q) => p.index - q.index);
      const hw = stage.sheets.paneW / 2;
      const hh = stage.sheets.paneH / 2;
      const fit = fitFor({ targets: vis.map((s) => s.target), hw, hh, quat: quat(), fov: d.fov, width: d.size.w, height: d.size.h, insets: ins });
      const tv = Math.tan((d.fov * Math.PI) / 360);
      const th = (tv * (R - L)) / d.size.h;
      const ts = (tv * (Bt - T)) / d.size.h;
      const nx = [];
      const ny = [];
      for (const sh of vis) {
        for (let i = 0; i < 4; i++) {
          const p = new THREE.Vector3(sh.target[0] + (i & 1 ? hw : -hw), sh.target[1] + (i & 2 ? hh : -hh), sh.target[2]).applyQuaternion(quat());
          nx.push((p.x - fit.closed.x) / ((fit.D - p.z) * th));
          ny.push((p.y - fit.closed.y) / ((fit.D - p.z) * ts));
        }
      }
      const closedDx = ((Math.min(...nx) + Math.max(...nx)) / 2) * ((R - L) / 2);
      const closedDy = -((Math.min(...ny) + Math.max(...ny)) / 2) * ((Bt - T) / 2);
      const pass = Math.abs(limit - 1 / FIT_MARGIN) < 0.0015 && Math.abs(dx) <= 4 && Math.abs(dy) <= 4 && inside && (label !== 'front 0' || (d.size.w === 1440 && d.size.h === 900));
      ok = ok && pass;
      out[label] = {
        n: d.n, widthOfSafe: r5(fracW), heightOfSafe: r5(fracH), limitingSide: fracW >= fracH ? 'width' : 'height',
        centreOffPx: [r5(dx), r5(dy)], cornersInsideSafe3px: inside, closedFormOnlyCentreOffPx: [r5(closedDx), r5(closedDy)],
      };
    }
    check('13 fit', ok, JSON.stringify(out),
      '1440x900 with the default insets: the pane corners\' bounding box fills 1/FIT_MARGIN = ' + r5(1 / FIT_MARGIN) + ' of the safe area on its limiting side (within 0.0015) in every state, straight on or turned, 1 or 13 layers; its centre is within 4 px of the safe-area centre on both axes, every corner is inside the safe area (3 px allowed); eight states incl. 13 layers');
  }

  // 14. the gizmo owns its drag
  {
    setup({ tool: 'move', select: 3 });
    const q0 = quat();
    const hit = findHandle(stage, ids[3], 'X');
    let ok = Boolean(hit);
    let got = 'no X handle found under the pointer';
    if (hit) {
      drag(hit, { x: hit.x + 60, y: hit.y }, { steps: 6 });
      const t = store.layer(ids[3]).t;
      const still = quat().angleTo(q0) < 1e-6;
      const undone = store.undo();
      const t2 = store.layer(ids[3]).t;
      ok = t.x > 20 && Math.abs(t.y) < 0.5 && Math.abs(t.z) < 0.5 && still && undone && t2.x === 0 && !store.canUndo();
      got = 't (' + t.x + ', ' + t.y + ', ' + t.z + '), deck turned ' + !still + ', after one undo x ' + t2.x + ', canUndo ' + store.canUndo();
    }
    check('14 gizmo owns the drag', ok, got, 'dragging the X handle moves t.x only, the deck does not turn, one undo restores');
  }

  // 15. rotation is unbounded
  {
    setup({ tool: 'rotate', select: 3, stretch: 0.4, rot: { x: -14, y: -38, z: 0 } });
    const q0 = quat();
    const hit = findHandle(stage, ids[3], 'Y');
    let ok = Boolean(hit);
    let got = 'no Y ring found under the pointer';
    if (hit) {
      const pts = [];
      for (let i = 0; i <= 90; i++) pts.push({ x: hit.x + i * 40, y: hit.y });
      const seen = [];
      const off = store.on('layer', (e) => {
        if (e.id !== ids[3]) return;
        const l = store.layer(ids[3]).t;
        seen.push([l.rx, l.ry, l.rz]);
      });
      path(pts);
      off();
      const wrap = (a) => a - 360 * Math.round(a / 360);
      let step = 0;
      let leak = 0;
      let before = [0, 0, 0];
      for (const s of seen) {
        for (let k = 0; k < 3; k++) step = Math.max(step, Math.abs(wrap(s[k] - before[k])));
        leak = Math.max(leak, Math.abs(s[0]), Math.abs(s[2]));
        before = s;
      }
      const turned = Math.abs(stage.gizmo.tc.rotationAngle);
      const t = store.layer(ids[3]).t;
      const rec = stage.sheets.get(ids[3]);
      const fromT = new THREE.Quaternion().setFromEuler(new THREE.Euler(-t.rx * (Math.PI / 180), t.ry * (Math.PI / 180), -t.rz * (Math.PI / 180), 'XYZ'));
      const same = fromT.angleTo(rec.pivot.quaternion);
      const still = quat().angleTo(q0) < 1e-6;
      const undone = store.undo();
      const t2 = store.layer(ids[3]).t;
      ok = turned > 4 * Math.PI && same < 0.01 && still && undone && t2.rx === 0 && t2.ry === 0 && t2.rz === 0 && !store.canUndo()
        && seen.length >= 80 && step < 60 && leak < 0.3;
      got = 'handle turned ' + r5(turned / TAU) + ' turns, stored angles (' + t.rx + ', ' + t.ry + ', ' + t.rz + ') match the pivot within ' + r5(same)
        + ' rad; over ' + seen.length + ' live updates the largest step of any angle was ' + r5(step) + ' deg and rx, rz never left 0 by more than ' + r5(leak)
        + ' deg; deck turned ' + !still + ', after one undo (' + t2.rx + ', ' + t2.ry + ', ' + t2.rz + ')';
    }
    check('15 rotation is unbounded', ok, got, 'one drag of the Y ring through more than two full turns keeps turning; stored angles equal the pivot and read on continuously (no 180 degree flips of rx, rz while passing 90 on Y); one undo restores');
  }

  // 16. fitDistance is pure and matches the stage at insets 0
  {
    setup({ stretch: 0.7, rot: { x: -14, y: -38, z: 0 } });
    stage.setSafeInsets({ top: 0, right: 0, bottom: 0, left: 0 });
    const d = stage.debugState();
    const fd = stage.fitDistance({ stretch: 0.7, arrangement: 'depth', quat: stage.getQuat(), fov: 30, width: d.size.w, height: d.size.h });
    const turn = stage.fitDistance({ stretch: 0.7, arrangement: 'depth', quat: stage.getQuat(), fov: 30, width: d.size.w, height: d.size.h, fit: 'turn' });
    const before = JSON.stringify(stage.getQuat());
    stage.fitDistance({ stretch: 0, quat: [0, 0.7, 0, 0.7], width: 100, height: 100 });
    const pure = JSON.stringify(stage.getQuat()) === before;
    const still = stage.renderStill({ width: 320, height: 200, fit: 'turn' });
    const stillFixed = stage.renderStill({ width: 320, height: 200, fitD: 3 });
    const stillTurn = stage.fitDistance({ width: 320, height: 200, fit: 'turn' });
    stage.setSafeInsets(DEFAULT_INSETS);
    stage.renderNow();
    const ok = Math.abs(fd - d.fitD) < 1e-9 && turn >= fd - 1e-12 && pure && Math.abs(still.fitD - stillTurn) < 1e-9 && stillFixed.fitD === 3
      && still.width === 320 && still.height === 200;
    check('16 fitDistance / renderStill', ok, 'fitDistance ' + r5(fd) + ' vs stage ' + r5(d.fitD) + ', turn ' + r5(turn) + ', still.fitD ' + r5(still.fitD) + ' vs ' + r5(stillTurn) + ', fitD override ' + stillFixed.fitD,
      'fitDistance (insets 0) equals the stage fit, turn >= still, pure, renderStill reports the distance it used');
  }

  // 17. presets jump in instant mode, nav cube click
  {
    setup();
    stage.setViewPreset('right');
    const want = uiToQuat({ x: 0, y: -90, z: 0 });
    const e1 = quat().angleTo(want);
    setup();
    const nav = $('navCanvas');
    const px = stage.navcube.ends.find((e) => e.key === '+X');
    const r = nav.getBoundingClientRect();
    const fire = (type, x, y) => nav.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: r.left + x, clientY: r.top + y,
      pointerId: 2, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1 }));
    let ok = Boolean(px);
    let got = 'no +X end drawn';
    if (px) {
      fire('pointerdown', px.x, px.y);
      fire('pointerup', px.x, px.y);
      const e2 = quat().angleTo(want);
      ok = e1 < 1e-6 && e2 < 1e-6;
      got = 'setViewPreset("right") error ' + r5(e1) + ' rad, nav cube +X click error ' + r5(e2) + ' rad';
    }
    check('17 presets and nav cube', ok, got, 'preset jumps to rot 0,-90,0 in instant mode, and a click on the +X disc does the same');
  }

  // 18. the layer list reconciles
  {
    setup({ stretch: 0.5 });
    const n0 = stage.debugState().n;
    store.removeLayer(ids[7]);
    const n1 = stage.debugState().n;
    store.undo();
    const n2 = stage.debugState().n;
    store.reorderLayer(ids[0], 7);
    const idx = stage.debugState().sheets.find((s) => s.id === ids[0]).index;
    store.updateLayer(ids[1], { visible: false });
    const n3 = stage.debugState().n;
    store.updateLayer(ids[1], { visible: true });
    const n4 = stage.debugState().n;
    check('18 layers reconcile', n0 === 8 && n1 === 7 && n2 === 8 && idx === 7 && n3 === 7 && n4 === 8, [n0, n1, n2, idx, n3, n4].join(','),
      '8, 7 after delete, 8 after undo, background index 7 after reorder, 7 with a layer hidden, 8 shown again');
  }

  // 19. labels
  {
    const view = { x: -14, y: -38, z: 0 };
    setup({ stretch: 0.5, rot: view });
    const tags = [...document.querySelectorAll('#labels .sheet-tag')];
    const shown = tags.filter((t) => t.style.visibility === 'visible' && Number(t.style.opacity) > 0.9);
    const before = store.state.selection;
    shown[3]?.click();
    const sel = store.state.selection;
    const pressedEl = document.querySelector('#labels .sheet-tag[aria-pressed="true"]');
    const pressed = Boolean(pressedEl && pressedEl.classList.contains('is-selected'));
    // ENGINE §13 ramp, read on the nearest tag (the front layer's, which never gives way to another): smoothstep(0.06, 0.18, stretch)
    const ramp = [0.06, 0.12, 0.18].map((s) => {
      setup({ stretch: s, rot: view });
      const g = [...document.querySelectorAll('#labels .sheet-tag')].find((t) => t.textContent === 'Gem');
      return g && g.style.visibility === 'visible' ? Number(g.style.opacity) : 0;
    });
    setup({ stretch: 0.5, rot: view, labels: false });
    const off = [...document.querySelectorAll('#labels .sheet-tag')].filter((t) => t.style.visibility === 'visible').length;
    const rampOk = ramp[0] === 0 && Math.abs(ramp[1] - 0.5) < 0.01 && Math.abs(ramp[2] - 1) < 0.01;
    check('19 labels', tags.length === 8 && shown.length === 8 && before === null && sel !== null && pressed && rampOk && off === 0,
      tags.length + ' tags, ' + shown.length + ' shown at stretch 0.5, click selected ' + sel + '; front tag opacity at stretch 0.06 / 0.12 / 0.18: ' + ramp.join(' / ') + '; shown with showLabels off: ' + off,
      '8 tags, all visible at stretch 0.5 (3/4 view), a click selects, aria-pressed and is-selected follow; opacity 0 / 0.5 / 1 at stretch 0.06 / 0.12 / 0.18; none shown when showLabels is off');
  }

  // 20. flat capture is not mirrored
  {
    setup();
    const flat = stage.captureFlat({ maxSide: 1200, background: 'transparent' });
    const cx = flat.getContext('2d');
    const at = (fx, fy) => cx.getImageData(Math.round((fx / FRAME.w) * flat.width), Math.round((fy / FRAME.h) * flat.height), 1, 1).data;
    const dist = (p) => Math.hypot(p[0] - 255, p[1] - 201, p[2] - 60);
    const d = [dist(at(330, 110)), dist(at(330, 350)), dist(at(870, 110)), dist(at(870, 350))];
    check('20 capture orientation', d[0] < 30 && d[1] > 60 && d[2] > 60 && d[3] > 60, 'distance to the star gold at its up-tip, its mirror below, and the two mirrors across the frame: ' + d.map((v) => Math.round(v)).join(', '),
      'gold at the star\'s up-pointing tip (330,110) only; not at (330,350) (vertical mirror), (870,110) or (870,350) (horizontal mirrors)');
  }

  // 21. dispose
  {
    const tmp = document.createElement('div');
    tmp.style.cssText = 'position:absolute;left:0;top:0;width:200px;height:120px;visibility:hidden';
    document.body.appendChild(tmp);
    let err = '';
    try {
      const s2 = new Stage({ container: tmp, store, navCanvas: null, labelsEl: null });
      s2.renderNow();
      s2.dispose();
    } catch (e) {
      err = String(e && e.message ? e.message : e);
    }
    tmp.remove();
    check('21 dispose', err === '' && tmp.querySelector('canvas') === null, err || 'second stage built and disposed', 'no exception, its canvas removed');
  }

  // 22. name tags make room for each other
  {
    const shownTags = (min) => [...document.querySelectorAll('#labels .sheet-tag')].filter((t) => t.style.visibility === 'visible' && Number(t.style.opacity) > min);
    const worstOverlap = (list) => {
      const r = list.map((t) => t.getBoundingClientRect());
      let worst = 0;
      for (let i = 0; i < r.length; i++) {
        for (let j = i + 1; j < r.length; j++) {
          const w = Math.min(r[i].right, r[j].right) - Math.max(r[i].left, r[j].left);
          const h = Math.min(r[i].bottom, r[j].bottom) - Math.max(r[i].top, r[j].top);
          if (w > 0 && h > 0) worst = Math.max(worst, (w * h) / Math.max(r[i].width * r[i].height, r[j].width * r[j].height));
        }
      }
      return worst;
    };
    const rows = [];
    let ok = true;
    let lastCount = 0;
    for (const s of [0.18, 0.22, 0.3, 0.4, 0.6, 1]) {
      setup({ stretch: s, rot: { x: -14, y: -38, z: 0 } });
      const list = shownTags(0.5);
      const worst = worstOverlap(list);
      const front = list.some((t) => t.textContent === 'Gem');
      rows.push(s + ': ' + list.length + ' shown, worst overlap ' + r5(worst));
      ok = ok && front && worst < 0.15 && list.length >= lastCount;
      lastCount = list.length;
    }
    ok = ok && lastCount === 8;
    setup({ stretch: 0.18, rot: { x: -14, y: -38, z: 0 }, select: 0 });
    const sel = document.querySelector('#labels .sheet-tag[data-id="' + ids[0] + '"]');
    const selOp = sel ? Number(sel.style.opacity) : 0;
    ok = ok && selOp > 0.99;
    check('22 tags make room', ok, rows.join('; ') + '; selected back layer at 0.18: opacity ' + selOp,
      'the nearest tag is always there, no two shown tags cover more than 15% of the larger one, the count only grows with stretch and reaches 8, the selected tag is never faded');
  }

  // 23. the CONTRACT 7.1 surface, and captureView: size, backgrounds, plain state, nothing clipped
  {
    const names = ['frame', 'setViewPreset', 'playOpen', 'animateStretch', 'captureView', 'captureFlat', 'renderStill', 'debugState', 'setInstant', 'renderNow', 'setSafeInsets', 'getQuat', 'fitDistance', 'dispose'];
    const missing = names.filter((n) => typeof stage[n] !== 'function');
    setup({ tool: 'rotate', select: 3, stretch: 0.4, rot: { x: -14, y: -38, z: 0 } });
    const css = stage.debugState().size;
    const c1 = stage.captureView({ scale: 1, background: 'transparent' });
    const c2 = stage.captureView({ scale: 2, background: '#ff0000' });
    const c3 = stage.captureView({ scale: 1 });
    const px = (c, x, y) => Array.from(c.getContext('2d').getImageData(x, y, 1, 1).data);
    const d = c1.getContext('2d').getImageData(0, 0, c1.width, c1.height).data;
    let x0 = c1.width;
    let x1 = -1;
    let y0 = c1.height;
    let y1 = -1;
    let handles = 0;
    let edge = 0;
    for (let y = 0; y < c1.height; y++) {
      for (let x = 0; x < c1.width; x++) {
        const i = (y * c1.width + x) * 4;
        if (d[i + 3] > 8) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
          if (x === 0 || y === 0 || x === c1.width - 1 || y === c1.height - 1) edge++;
        }
        if (d[i + 3] > 200) {
          const r = d[i];
          const g = d[i + 1];
          const b = d[i + 2];
          if ((r < 40 && g < 40 && b > 215) || (r < 40 && g > 215 && b < 40) || (r > 215 && g < 40 && b < 40)) handles++;
        }
      }
    }
    const spanX = (x1 - x0 + 1) / c1.width;
    const spanY = (y1 - y0 + 1) / c1.height;
    const margin = Math.min(x0 / c1.width, (c1.width - 1 - x1) / c1.width, y0 / c1.height, (c1.height - 1 - y1) / c1.height);
    const k1 = px(c1, 2, 2);
    const k2 = px(c2, 2, 2);
    const k3 = px(c3, 2, 2);
    const ok = missing.length === 0 && Stage.length === 1 && c1.width === css.w && c1.height === css.h && c2.width === css.w * 2 && c2.height === css.h * 2
      && k1[3] === 0 && k2[0] === 255 && k2[1] === 0 && k2[2] === 0 && k2[3] === 255 && k3[3] === 255 && k3[0] > 200
      && handles === 0 && edge === 0 && margin > 0 && margin < 0.1;
    check('23 API surface and captureView', ok,
      (missing.length ? 'missing: ' + missing.join(', ') + '; ' : 'all ' + names.length + ' methods present; ') + 'captureView 1x ' + c1.width + 'x' + c1.height + ', 2x ' + c2.width + 'x' + c2.height
        + '; corner pixels transparent ' + JSON.stringify(k1) + ', #ff0000 ' + JSON.stringify(k2) + ', stage ' + JSON.stringify(k3)
        + '; deck box covers ' + r5(spanX) + ' x ' + r5(spanY) + ' of the capture, nearest edge gap ' + r5(margin) + ', ' + edge + ' edge pixels, ' + handles + ' gizmo-coloured pixels with the rotate gizmo selected',
      'every CONTRACT 7.1 method exists; sizes are scale x the stage; backgrounds are honoured; the deck is fitted (its nearest edge within 10% of the capture, nothing clipped); no gizmo in it');
  }

  // 24. the angles the stage publishes carry on past 90 on Y (the View panel shows them all the time)
  {
    const wrap = (a) => a - 360 * Math.round(a / 360);
    setup({ stretch: 0.4 });
    const seen = [];
    const off = store.on('view', (e) => {
      if (e.source === 'stage' && e.patch.rot) seen.push([e.patch.rot.x, e.patch.rot.y, e.patch.rot.z]);
    });
    const pts = [];
    for (let i = 0; i <= 60; i++) pts.push({ x: 300 + i * 12, y: 450 });
    path(pts);
    off();
    let step = 0;
    let leak = 0;
    let before = [0, 0, 0];
    for (const s of seen) {
      for (let k = 0; k < 3; k++) step = Math.max(step, Math.abs(wrap(s[k] - before[k])));
      leak = Math.max(leak, Math.abs(s[0]), Math.abs(s[2]));
      before = s;
    }
    const last = seen[seen.length - 1] || [0, 0, 0];
    const wantY = wrap(720 * ORBIT_SPEED * (180 / Math.PI));
    // a value typed into the View panel stays what it was typed, and an orbit carries on from it
    store.setView({ rot: { x: 0, y: 120, z: 0 } }, { source: 'ui' });
    stage.renderNow();
    const typed = stage.debugState().rot;
    path([{ x: 300, y: 450 }, { x: 310, y: 450 }, { x: 330, y: 450 }]);
    const after = store.state.view.rot;
    const wantAfter = 120 + 30 * ORBIT_SPEED * (180 / Math.PI);
    const ok = seen.length >= 50 && step < 10 && leak < 0.2 && Math.abs(wrap(last[1] - wantY)) < 0.5
      && typed.x === 0 && typed.y === 120 && typed.z === 0 && Math.abs(after.y - wantAfter) < 0.3 && Math.abs(after.x) < 0.2 && Math.abs(after.z) < 0.2;
    check('24 published angles are continuous', ok,
      seen.length + ' updates over a 227 degree turn about Y: largest step ' + r5(step) + ' deg, rx and rz never left 0 by more than ' + r5(leak) + ', ended at y ' + last[1] + ' (want ' + r5(wantY) + ')'
        + '; typed (0, 120, 0) reads back ' + JSON.stringify(typed) + ' and a 30 px orbit then gives (' + after.x + ', ' + after.y + ', ' + after.z + ') (want y ' + r5(wantAfter) + ')',
      'a turn about Y read as y only, no 180 degree flips of x and z while passing 90; a typed triple is read back as typed and the next orbit carries on from it');
  }

  // 25. an orientation set from numbers is reported as those numbers when the glide ends, whatever route it took
  {
    const names = ['front', 'threeQuarter', 'right', 'top', 'back'];
    const settle = () => {
      let n = 0;
      while (stage.advance(0.02) && n++ < 600) { /* glide to its end */ }
      return n;
    };
    const wrap = (a) => a - 360 * Math.round(a / 360);
    const bad = [];
    let pairs = 0;
    let steps = 0;
    for (const instant of [true, false]) {
      for (const from of names) {
        for (const to of names) {
          if (from === to) continue;
          setup();
          stage.setInstant(instant);
          stage.setViewPreset(from);
          steps += settle();
          const first = store.state.view.rot;
          const firstOk = first.x === PRESETS[from][0] && first.y === PRESETS[from][1] && first.z === PRESETS[from][2];
          stage.setViewPreset(to);
          steps += settle();
          const r = store.state.view.rot;
          const dbg = stage.debugState().rot;
          const ok = firstOk && r.x === PRESETS[to][0] && r.y === PRESETS[to][1] && r.z === PRESETS[to][2]
            && dbg.x === PRESETS[to][0] && dbg.y === PRESETS[to][1] && dbg.z === PRESETS[to][2] && !stage.rig.busy;
          pairs++;
          if (!ok) bad.push((instant ? 'instant ' : 'glide ') + from + ' -> ' + to + ': (' + r.x + ', ' + r.y + ', ' + r.z + ')');
        }
      }
    }
    // numbers typed into the View panel stay as typed, also after the stage republishes (a wheel zoom)
    const typed = [];
    for (const t of [{ x: 180, y: 0, z: 180 }, { x: 0, y: 180, z: 0 }, { x: 0, y: 95, z: 0 }]) {
      setup();
      store.setView({ rot: t }, { source: 'ui' });
      stage.advance(0.1);
      canvas.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, deltaMode: 0, clientX: 700, clientY: 400, bubbles: true, cancelable: true }));
      const r = store.state.view.rot;
      typed.push(r.x === t.x && r.y === t.y && r.z === t.z);
    }
    // a hand turn after landing carries on from the landed numbers (back = 0, 180, 0: a 30 px orbit reads y 189.5 as -170.5)
    setup();
    stage.setInstant(false);
    stage.setViewPreset('top');
    settle();
    stage.setViewPreset('back');
    settle();
    stage.setInstant(true);
    path([{ x: 300, y: 450 }, { x: 310, y: 450 }, { x: 330, y: 450 }]);
    const after = store.state.view.rot;
    const wantY = wrap(180 + 30 * ORBIT_SPEED * (180 / Math.PI));
    const carried = Math.abs(wrap(after.y - wantY)) < 0.3 && Math.abs(after.x) < 0.2 && Math.abs(after.z) < 0.2;
    check('25 presets report their own angles', bad.length === 0 && typed.every(Boolean) && carried,
      pairs + ' ordered pairs of the five presets (' + names.join(', ') + ') in instant mode and as glides (' + steps + ' glide steps): ' + (bad.length ? bad.join('; ') : 'all ended on the second preset\'s own triple')
        + '; typed (180,0,180), (0,180,0), (0,95,0) kept after a wheel zoom ' + JSON.stringify(typed) + '; orbit 30 px from back reads (' + after.x + ', ' + after.y + ', ' + after.z + ') (want y ' + r5(wantY) + ')',
      'every ordered pair of the five presets ends on the second one\'s exact triple (front 0,0,0 · threeQuarter -14,-38,0 · right 0,-90,0 · top -90,0,0 · back 0,180,0), glided or instant; typed triples stay as typed; a hand turn carries on from them');
  }

  // 26. a still does not depend on the size of the live window
  {
    setup({ stretch: 0.6, rot: { x: -14, y: -38, z: 0 } });
    const spec = { width: 480, height: 270, background: '#101114' };
    const a = stage.renderStill(spec);
    const mount = stage.container;
    mount.style.width = '900px';
    mount.style.height = '520px';
    stage.renderNow();
    const live = stage.debugState().size;
    const b = stage.renderStill(spec);
    mount.style.width = '';
    mount.style.height = '';
    stage.renderNow();
    const pa = pixelsOf(a);
    const pb = pixelsOf(b);
    let worst = 0;
    for (let i = 0; i < pa.length; i++) worst = Math.max(worst, Math.abs(pa[i] - pb[i]));
    check('26 stills ignore the window size', live.w === 900 && live.h === 520 && worst === 0,
      'the same 480x270 still drawn with the live view at 1440x900 and at ' + live.w + 'x' + live.h + ': largest channel difference ' + worst,
      'identical pixels (line weight is live line px x still height / 800, not tied to the window)');
  }

  // 27. edge-on outlines: nothing painted outside the pane's own quad, a hairline that fades out, no pop (640x360 stills here, 1080p in S1-edgeon.mjs)
  {
    const ctx = { store, stage, templates, ids };
    const rows = [];
    let ok = true;
    for (const subject of ['one', 'wall']) {
      for (const axis of ['y', 'x']) {
        const s = edgeSeries(ctx, { subject, axis, width: 640, height: 360 });
        const by = Object.fromEntries(s.map((r) => [r.angle, r]));
        // the paint (sum of coverage); a bare pixel count of a 0.7 px line jumps with the line's sub-pixel position
        const toward = (angles) => angles.every((a, i) => i === 0 || by[a].mass <= by[angles[i - 1]].mass * 1.05 + 0.5);
        const mono = toward([84, 87, 88.5, 89.5, 90]) && toward([93, 90.5, 90]);
        const clean = s.every((r) => r.nOut === 0);
        ok = ok && mono && clean && by[90].count === 0 && by[90].mass === 0;
        rows.push(subject + ' about ' + axis.toUpperCase() + ': ' + s.map((r) => r.angle + ' deg ' + r.count + ' px / paint ' + r.mass + ' (max ' + r.maxOut + ' out)').join(', ') + (mono ? '' : ' NOT MONOTONIC') + (clean ? '' : ' PAINTED OUTSIDE'));
      }
    }
    setup();
    check('27 edge-on outlines (640x360 stills)', ok, rows.join(' | '),
      'one pane and the 8-layer wall about Y and about X at 84, 87, 88.5, 89.5, 90, 90.5, 93 degrees: no painted pixel farther than 1.5 px from the pane\'s projected quad, the amount of outline paint never grows toward 90 (from either side), none at exactly 90');
  }

  setup();
  return results;
}

// ------------------------------------------------------------------ main

async function main() {
  if (SELFTEST) document.body.classList.add('fixed');
  await loadFont();
  const templates = DEFS.map((d, i) => cutLayer(i, d));
  const ids = templates.map((t) => t.id);
  const store = createStore();
  store.setDoc(freshDoc(templates));
  const stage = new Stage({ container: $('stageMount'), store, navCanvas: $('navCanvas'), labelsEl: $('labels') });
  /** Fresh document and view for the real-input checks: jumps to the state, then goes back to smoothing. */
  const reset = (o = {}) => {
    stage.setInstant(true);
    store.setDoc(freshDoc(templates));
    store.setTool(o.tool || 'orbit');
    store.setView({
      stretch: o.stretch ?? 0, arrangement: o.arr || 'depth', rot: o.rot || { x: 0, y: 0, z: 0 }, zoom: o.zoom ?? 1,
      pan: o.pan || { x: 0, y: 0 }, fov: 30, spin: false, showSheets: true, showLabels: true, stageTheme: 'light',
    }, { source: 'ui' });
    if (o.select !== undefined && o.select !== null) store.select(ids[o.select]);
    stage.rig.cancelMotion();
    stage.renderNow();
    stage.setInstant(false);
  };
  const ctx = { store, stage, templates, ids };
  window.nb3 = {
    stage, store, ids, templates, THREE, reset, findHandle: (id, axis) => findHandle(stage, id, axis),
    edgeSeries: (o) => edgeSeries(ctx, o), edgeSelected: (o) => edgeSelected(ctx, o), edgeSheet: (o) => edgeSheet(ctx, o),
  };
  document.body.dataset.theme = store.state.view.stageTheme;
  wireStrip(store, stage);
  wirePresetKeys(stage);
  if (qs.get('navpanel') === '1') {
    // the orientation cube in a side panel outside the stage, as the app puts it
    const side = document.createElement('aside');
    side.id = 'sidePanel';
    document.body.appendChild(side);
    side.appendChild($('orient'));
  }
  if (DEBUG && qs.get('instant') !== '0') stage.setInstant(true);
  applyParams(store, stage, ids);
  let results = null;
  if (SELFTEST) {
    results = runSelfTests({ store, stage, templates, ids });
    window.nb3.results = results;
  }
  stage.renderNow();
  setTimeout(() => {
    if (results) document.body.dataset.selftest = JSON.stringify(results);
    document.body.dataset.debug = JSON.stringify(stage.debugState());
    document.body.dataset.ready = '1';
  }, 0);
}

main().catch((e) => {
  console.error('harness failed: ' + (e && e.stack ? e.stack : e));
  document.body.dataset.ready = '1';
});

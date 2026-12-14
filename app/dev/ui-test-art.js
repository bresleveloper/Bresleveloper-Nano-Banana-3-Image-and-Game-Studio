// ui-test-art.js - painted mock layers for the shell harness. Everything is drawn on canvases: no image files.
import { makeLayer, makeDoc } from '../js/model.js';

/** The mock picture's size in px. */
export const FRAME = { w: 1200, h: 800 };
const RES = 0.75;

/**
 * Makes a canvas of a whole-pixel size (at least 1 x 1).
 * @param {number} w width in px.
 * @param {number} h height in px.
 * @returns {HTMLCanvasElement} the new canvas.
 */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/** Seeded pseudo-random, so every run draws the same picture. */
function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function sky(g, b) {
  const gr = g.createLinearGradient(0, 0, 0, b.h);
  gr.addColorStop(0, '#272A5A');
  gr.addColorStop(0.55, '#7A4A86');
  gr.addColorStop(1, '#F2A65E');
  g.fillStyle = gr;
  g.fillRect(0, 0, b.w, b.h);
  const r = rng(7);
  g.fillStyle = 'rgba(255,255,255,.75)';
  for (let i = 0; i < 80; i++) g.fillRect(r() * b.w, r() * b.h * 0.55, 2, 2);
}

function moon(g, b) {
  const R = b.w / 2;
  const gr = g.createRadialGradient(R * 0.8, R * 0.75, R * 0.1, R, R, R);
  gr.addColorStop(0, '#FFF8E0');
  gr.addColorStop(1, '#F2D68E');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(R, R, R * 0.97, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(190,160,100,.28)';
  for (const [x, y, rr] of [[0.62, 0.38, 0.14], [0.36, 0.62, 0.1], [0.66, 0.7, 0.07]]) {
    g.beginPath();
    g.arc(b.w * x, b.h * y, b.w * rr, 0, Math.PI * 2);
    g.fill();
  }
}

function curtain(g, b) {
  const w = 300;
  const strips = 8;
  for (const side of [0, 1]) {
    const x0 = side ? b.w - w : 0;
    for (let i = 0; i < strips; i++) {
      const d = side ? strips - 1 - i : i;
      const bottom = b.h - 16 - d * 22;
      g.fillStyle = i % 2 ? '#8E1D30' : '#B02A40';
      g.fillRect(x0 + (i * w) / strips, 0, w / strips + 0.5, bottom);
    }
  }
  g.fillStyle = '#7A1626';
  g.fillRect(0, 0, b.w, 52);
  const r = b.w / 16;
  for (let i = 0; i < 8; i++) {
    g.beginPath();
    g.arc(i * 2 * r + r, 52, r, 0, Math.PI);
    g.fill();
  }
  g.fillStyle = '#D9A441';
  g.fillRect(0, 46, b.w, 5);
}

function floor(g, b) {
  g.fillStyle = '#6E4B31';
  g.fillRect(0, 0, b.w, b.h);
  g.save();
  g.beginPath();
  g.rect(0, 0, b.w, b.h);
  g.clip();
  g.strokeStyle = 'rgba(30,18,10,.55)';
  g.lineWidth = 2;
  for (let i = -14; i <= 14; i++) {
    g.beginPath();
    g.moveTo(b.w / 2 + i * 34, 0);
    g.lineTo(b.w / 2 + i * 110, b.h);
    g.stroke();
  }
  const r = rng(11);
  for (let y = 0; y < 6; y++) {
    g.fillStyle = 'rgba(255,214,160,' + (0.04 + r() * 0.05).toFixed(3) + ')';
    g.fillRect(0, y * 40, b.w, 40);
  }
  g.fillStyle = 'rgba(0,0,0,.2)';
  g.fillRect(0, 0, b.w, 12);
  g.restore();
  g.fillStyle = '#4A3120';
  g.fillRect(0, b.h - 10, b.w, 10);
}

function lanterns(g) {
  for (const [x, y, s] of [[140, 150, 1], [420, 90, 1.2], [700, 190, 0.9]]) {
    g.strokeStyle = '#2A2230';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, y);
    g.stroke();
    const w = 74 * s;
    const hgt = 104 * s;
    const gr = g.createRadialGradient(x, y + hgt * 0.5, 4, x, y + hgt * 0.5, hgt * 0.7);
    gr.addColorStop(0, '#FFE9A8');
    gr.addColorStop(1, '#F0803A');
    g.fillStyle = gr;
    g.beginPath();
    g.roundRect(x - w / 2, y, w, hgt, 22 * s);
    g.fill();
    g.fillStyle = '#2A2230';
    g.fillRect(x - w * 0.3, y - 8, w * 0.6, 12);
    g.fillRect(x - w * 0.3, y + hgt - 4, w * 0.6, 10);
    g.strokeStyle = 'rgba(120,50,20,.45)';
    g.lineWidth = 2;
    for (const f of [-0.25, 0, 0.25]) {
      g.beginPath();
      g.moveTo(x + w * f, y + 8);
      g.lineTo(x + w * f, y + hgt - 8);
      g.stroke();
    }
  }
}

function palm(g) {
  g.lineCap = 'round';
  g.strokeStyle = '#5B3F2C';
  g.lineWidth = 24;
  g.beginPath();
  g.moveTo(190, 600);
  g.bezierCurveTo(170, 480, 250, 380, 220, 230);
  g.stroke();
  const frond = (ang, len) => {
    g.save();
    g.translate(220, 230);
    g.rotate(ang);
    g.fillStyle = '#2E7C4B';
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.5, -len * 0.28, len, 0);
    g.quadraticCurveTo(len * 0.5, len * 0.12, 0, 0);
    g.fill();
    g.strokeStyle = '#1D5A36';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(len * 0.5, -len * 0.08, len, 0);
    g.stroke();
    g.restore();
  };
  [-2.9, -2.4, -1.9, -1.2, -0.7, -0.2, 0.3, 0.8].forEach((a, i) => frond(a, 170 + (i % 3) * 20));
}

function birds(g) {
  g.strokeStyle = '#1C1F2C';
  g.lineWidth = 5;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [x, y, s] of [[40, 90, 1], [150, 40, 0.8], [250, 100, 1.2], [320, 50, 0.7], [110, 120, 0.6]]) {
    g.beginPath();
    g.moveTo(x - 24 * s, y);
    g.quadraticCurveTo(x - 10 * s, y - 20 * s, x, y);
    g.quadraticCurveTo(x + 10 * s, y - 20 * s, x + 24 * s, y);
    g.stroke();
  }
}

function title(g, b) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '800 78px Archivo, sans-serif';
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#2B1D2E';
  g.strokeText('PAPER THEATRE', b.w / 2, b.h / 2);
  g.fillStyle = '#FFF1CF';
  g.fillText('PAPER THEATRE', b.w / 2, b.h / 2);
}

const SPEC = [
  { name: 'Sky', kind: 'background', box: { x: 0, y: 0, w: 1200, h: 800 }, paint: sky, locked: true },
  { name: 'Moon', kind: 'cutout', box: { x: 820, y: 70, w: 220, h: 220 }, paint: moon },
  { name: 'Curtain', kind: 'cutout', box: { x: 0, y: 0, w: 1200, h: 620 }, paint: curtain },
  { name: 'Stage floor', kind: 'cutout', box: { x: 0, y: 560, w: 1200, h: 240 }, paint: floor },
  { name: 'Lanterns', kind: 'cutout', box: { x: 180, y: 40, w: 840, h: 340 }, paint: lanterns },
  { name: 'Palm', kind: 'cutout', box: { x: 80, y: 150, w: 360, h: 620 }, paint: palm, t: { x: 36, rz: 4 } },
  { name: 'Birds', kind: 'cutout', box: { x: 560, y: 150, w: 380, h: 150 }, paint: birds, visible: false },
  { name: 'Title', kind: 'text', box: { x: 260, y: 620, w: 680, h: 120 }, paint: title },
];

function thumbOf(src, size = 96) {
  const s = Math.min(size / src.width, size / src.height, 1);
  const c = makeCanvas(src.width * s, src.height * s);
  c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
  return c;
}

/**
 * Builds the mock document: eight painted layers, one moved, one hidden, one locked.
 * @param {{allVisible?: boolean}} [opts] `allVisible` shows every layer (used for the one-layer picture).
 * @returns {object} a Doc whose layers carry `bitmap` and `thumb` canvases.
 */
export function buildDoc({ allVisible = false } = {}) {
  const layers = SPEC.map((s) => {
    const bitmap = makeCanvas(s.box.w * RES, s.box.h * RES);
    const g = bitmap.getContext('2d');
    g.scale(RES, RES);
    s.paint(g, s.box);
    return makeLayer({
      name: s.name, kind: s.kind, box: s.box, t: s.t, locked: allVisible ? false : Boolean(s.locked),
      visible: allVisible ? true : s.visible !== false, bitmap, thumb: thumbOf(bitmap),
    });
  });
  return makeDoc({ name: 'Paper theatre', frame: { ...FRAME }, layers, meta: { source: 'demo' } });
}

/**
 * Draws the visible layers flat, straight on, the way "what it will see" is made.
 * @param {object} doc a Doc from buildDoc.
 * @param {number} [maxSide=640] longest side of the result in px.
 * @param {number} [warm=0] 0..1 warm tint, used to fake an "after" picture.
 * @returns {HTMLCanvasElement} the picture.
 */
export function compose(doc, maxSide = 640, warm = 0) {
  const s = Math.min(1, maxSide / Math.max(doc.frame.w, doc.frame.h));
  const c = makeCanvas(doc.frame.w * s, doc.frame.h * s);
  const g = c.getContext('2d');
  g.scale(s, s);
  for (const l of doc.layers) {
    if (!l.visible || !l.bitmap) continue;
    const { box, t } = l;
    g.save();
    g.globalAlpha = t.opacity;
    g.translate(box.x + box.w / 2 + t.x, box.y + box.h / 2 + t.y);
    g.rotate((t.rz * Math.PI) / 180);
    g.scale(t.sx, t.sy);
    g.drawImage(l.bitmap, -box.w / 2, -box.h / 2, box.w, box.h);
    g.restore();
  }
  if (warm) {
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = 'rgba(255,170,90,' + warm + ')';
    g.fillRect(0, 0, doc.frame.w, doc.frame.h);
  }
  return c;
}

/**
 * A document with the whole picture as one layer (the "one layer" state, where Split is the primary action).
 * @returns {object} a Doc with a single picture layer.
 */
export function buildSingleDoc() {
  const full = buildDoc({ allVisible: true });
  const bitmap = compose(full, 1200 * RES);
  const layer = makeLayer({
    name: 'Paper theatre', kind: 'picture', box: { x: 0, y: 0, ...FRAME }, bitmap, thumb: thumbOf(bitmap),
  });
  return makeDoc({ name: 'Paper theatre', frame: { ...FRAME }, layers: [layer], meta: { source: 'image' } });
}

export { makeCanvas };

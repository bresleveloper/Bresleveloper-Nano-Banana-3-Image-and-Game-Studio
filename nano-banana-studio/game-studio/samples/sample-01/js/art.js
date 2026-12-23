// art.js — which file paints what, the colours of the three themes, loading the pictures, and what is drawn or
// recoloured in code (shadows, pair rings, the paw mark, the leaves of the puffs, the autumn tree).
import * as THREE from 'three';

const ART = new URL('../art/', import.meta.url);

/** The address of a painted file of the game. */
export const artUrl = (name) => new URL(name, ART).href;

export const THEMES = {
  morning: {
    prefix: 'meadow', lip: '#7FA648', soil: '#6B4A2E', tray: '#2B3A1C', tint: '#FFFFFF', backdrop: 'bg-meadow.webp',
    gold: '#FFC928', glow: 0.68, seam: '#F5C94B', vignette: 0.22, leaves: ['#7FA648', '#9CC257'],
  },
  autumn: {
    prefix: 'autumn', lip: '#C98A3A', soil: '#6A4128', tray: '#3E2817', tint: '#FFF4E2', backdrop: 'bg-autumn.webp',
    gold: '#FFC928', glow: 0.68, seam: '#F5C94B', vignette: 0.22, leaves: ['#D9772B', '#E8B23C'],
  },
  night: {
    prefix: 'night', lip: '#3F6B78', soil: '#2C3350', tray: '#141C33', tint: '#C4CFF2', backdrop: 'bg-night.webp',
    gold: '#FFE27A', glow: 0.78, seam: '#F0D882', vignette: 0.4, leaves: ['#3F6B78', '#5C90A0'],
  },
};

/** How many painted tiles of each kind a theme has. Ground is only on the morning levels. */
export const POOLS = {
  morning: { I: 7, L: 11, G: 4 },
  autumn: { I: 7, L: 8, G: 4 },
  night: { I: 7, L: 8, G: 4 },
};

/** The picture of a tile: kind 'I' (the bridge takes one), 'L' or '.', number from 1. */
export function tileFile(theme, kind, n) {
  const { prefix } = THEMES[theme];
  if (kind === '.') return `meadow-g${n}.webp`;
  return kind === 'L' ? `${prefix}-l${n}.webp` : `${prefix}-i${n}.webp`;
}

export const MICHAEL = {
  sit: 'michael-sit.webp',
  'run-a': 'michael-run-a.webp',
  'run-b': 'michael-run-b.webp',
  cheer: 'michael-cheer.webp',
  eager: 'michael-eager.webp',
};

export const THINGS = {
  tree: 'tree.webp',
  acorn: 'acorn.webp',
  hazelnut: 'hazelnut.webp',
  roots: 'roots.webp',
  bridge: 'bridge.webp',
};

// ---------------------------------------------------------------- loading

const loading = new Map();   // file name -> promise of its texture
const ready = new Map();     // file name -> its texture

const image = (url) => new Promise((resolve, reject) => {
  const img = new Image();
  img.decoding = 'async';
  img.onload = () => resolve(img);
  img.onerror = () => reject(new Error('picture not loaded: ' + url));
  img.src = url;
});

/** The texture of a painted file, loaded once; one retry before it fails. */
export function loadTexture(name) {
  let got = loading.get(name);
  if (!got) {
    got = image(artUrl(name)).catch(() => image(artUrl(name))).then((img) => {
      const texture = new THREE.Texture(img);
      texture.anisotropy = 4;
      texture.needsUpdate = true;
      ready.set(name, texture);
      return texture;
    });
    got.catch(() => loading.delete(name));
    loading.set(name, got);
  }
  return got;
}

/** Loads every name; a failure is left out. @returns {Promise<string[]>} the names that did not load. */
export async function loadAll(names) {
  const failed = [];
  await Promise.all([...new Set(names)].map((n) => loadTexture(n).catch(() => failed.push(n))));
  return failed;
}

/** The loaded texture, or null. */
export const texture = (name) => ready.get(name) || null;

/** Frees the graphics memory of another theme's pictures; they are uploaded again if they come back. */
export function freeOtherThemes(theme) {
  const keep = THEMES[theme].prefix;
  for (const [name, t] of ready) {
    const other = Object.values(THEMES).some(({ prefix }) => prefix !== keep && name.startsWith(prefix + '-'));
    if (other) t.dispose();
  }
}

// ---------------------------------------------------------------- shapes drawn in code

function drawn(width, height, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  paint(canvas.getContext('2d'), width, height);
  const t = new THREE.CanvasTexture(canvas);
  t.anisotropy = 4;
  return t;
}

const roundRect = (g, x, y, w, h, r) => {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
};

/** A blurred black rounded rectangle: `margin` of the canvas on each side is the soft edge. */
export const shadowTexture = (w, h, margin, radius) => drawn(w, h, (g) => {
  g.shadowColor = '#000';
  g.shadowBlur = margin * 0.9;
  g.shadowOffsetX = w * 2;
  g.fillStyle = '#000';
  roundRect(g, margin - w * 2, margin, w - margin * 2, h - margin * 2, radius);
  g.fill();
});

/** A soft round blot, for the shadow under an animal or a tree. */
export const blobTexture = () => drawn(128, 128, (g) => {
  const fill = g.createRadialGradient(64, 64, 0, 64, 64, 62);
  fill.addColorStop(0, 'rgba(0,0,0,1)');
  fill.addColorStop(0.55, 'rgba(0,0,0,0.75)');
  fill.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fill;
  g.fillRect(0, 0, 128, 128);
});

/** The ring of a linked pair, white so that the pair's colour tints it; badge 'A' is a circle, 'B' a diamond. */
export const ringTexture = (badge) => drawn(256, 256, (g) => {
  g.strokeStyle = 'rgba(255,255,255,.85)';
  g.lineWidth = 7;
  roundRect(g, 12, 12, 232, 232, 22);
  g.stroke();
  g.lineWidth = 4;
  g.strokeStyle = '#1C3347';
  g.fillStyle = '#fff';
  g.beginPath();
  if (badge === 'A') g.arc(210, 46, 20, 0, Math.PI * 2);
  else {
    g.moveTo(210, 21);
    g.lineTo(235, 46);
    g.lineTo(210, 71);
    g.lineTo(185, 46);
    g.closePath();
  }
  g.fill();
  g.stroke();
});

/** A small leaf for the puffs, white so that its colour tints it, with a faint midrib. */
export const leafTexture = () => drawn(64, 64, (g) => {
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(6, 58);
  g.quadraticCurveTo(4, 14, 58, 6);
  g.quadraticCurveTo(52, 58, 6, 58);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,.25)';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(9, 55);
  g.lineTo(44, 20);
  g.stroke();
});

/** A blade of grass, bent, white so that its colour tints it. */
export const bladeTexture = () => drawn(64, 64, (g) => {
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(22, 62);
  g.quadraticCurveTo(24, 24, 50, 2);
  g.quadraticCurveTo(42, 30, 40, 62);
  g.closePath();
  g.fill();
});

// ---------------------------------------------------------------- the autumn tree

let amber = null;   // { from: the painted texture, texture }

/**
 * The tree for the autumn levels: a copy of the painted one with its green leaves turned amber, made once. The painted
 * one when that cannot be done.
 */
export function autumnTree() {
  const painted = ready.get(THINGS.tree);
  if (!painted) return null;
  if (amber?.from === painted) return amber.texture;
  let made = painted;
  try {
    const img = painted.image;
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.drawImage(img, 0, 0);
    const data = g.getImageData(0, 0, canvas.width, canvas.height);
    const p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      const [r, green, b] = [p[i], p[i + 1], p[i + 2]];
      const k = Math.min(1, (green - r + 6) / 22);   // how green: nuts and trunk are not
      if (k <= 0) continue;
      p[i] = r + (Math.min(255, 1.22 * green) - r) * k;
      p[i + 1] = green + (0.86 * r - green) * k;
      p[i + 2] = b + (0.55 * b - b) * k;
    }
    g.putImageData(data, 0, 0);
    made = new THREE.CanvasTexture(canvas);
    made.anisotropy = 4;
  } catch { /* the painted tree it is */ }
  amber = { from: painted, texture: made };
  return made;
}

/** A soft white square for the glow of a hinted tile. */
export const glowTexture = () => drawn(128, 128, (g) => {
  g.shadowColor = '#fff';
  g.shadowBlur = 22;
  g.shadowOffsetX = 256;
  g.fillStyle = '#fff';
  roundRect(g, 18 - 256, 18, 92, 92, 14);
  g.fill();
  g.fill();
});

/** A cream paw print, the toes toward the top of the canvas. */
export const pawTexture = () => drawn(128, 128, (g) => {
  g.fillStyle = '#FFF6E0';
  g.strokeStyle = '#4A2F1B';
  g.lineWidth = 6;
  const pad = (x, y, rx, ry, a) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2);
    g.stroke();
    g.fill();
  };
  pad(64, 80, 30, 26, 0);
  pad(28, 50, 12, 15, -0.45);
  pad(49, 28, 12, 16, -0.15);
  pad(79, 28, 12, 16, 0.15);
  pad(100, 50, 12, 15, 0.45);
});

/** A small four-pointed spark for the head of the trail while it grows. */
export const sparkTexture = () => drawn(128, 128, (g) => {
  const glow = g.createRadialGradient(64, 64, 0, 64, 64, 60);
  glow.addColorStop(0, 'rgba(255,255,255,1)');
  glow.addColorStop(0.25, 'rgba(255,236,160,0.85)');
  glow.addColorStop(1, 'rgba(255,214,90,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#FFFDF0';
  g.beginPath();
  for (let k = 0; k < 8; k++) {
    const r = k % 2 ? 10 : 52;
    const a = (k * Math.PI) / 4;
    g.lineTo(64 + r * Math.cos(a), 64 + r * Math.sin(a));
  }
  g.closePath();
  g.fill();
});

// keying.js — turn a picture on a flat screen colour into a cut-out (NB3.md §4).
// Plain loops over typed arrays: a 2048 × 2048 picture must key in under 1.5 s.
import { context2d, newCanvas, sampleImageData } from '../io/raster.js';

/** The three screen colours the studio can ask Nano Banana 3 to paint behind a part. */
export const KEYS = Object.freeze({
  green: Object.freeze({ name: 'green', hex: '#00FF00', rgb: Object.freeze([0, 255, 0]), words: 'pure green' }),
  magenta: Object.freeze({ name: 'magenta', hex: '#FF00FF', rgb: Object.freeze([255, 0, 255]), words: 'pure magenta' }),
  blue: Object.freeze({ name: 'blue', hex: '#0000FF', rgb: Object.freeze([0, 0, 255]), words: 'pure blue' }),
});

// BT.601 full range, without the +128 offset (only differences are ever used).
const CB_R = -0.168736;
const CB_G = -0.331264;
const CB_B = 0.5;
const CR_R = 0.5;
const CR_G = -0.418688;
const CR_B = -0.081312;
const PULL_IN = 0.35;   // NB3.md §4 step 3: the default for keyOut's `pull`

function chromaOf(rgb) {
  return [CB_R * rgb[0] + CB_G * rgb[1] + CB_B * rgb[2], CR_R * rgb[0] + CR_G * rgb[1] + CR_B * rgb[2]];
}

function resolveKey(key) {
  if (typeof key === 'string') return KEYS[key] || KEYS.green;
  return key && key.rgb ? key : KEYS.green;
}

// 1 = green, 2 = magenta, 3 = blue: which despill rule fits the colour.
function despillMode(key) {
  if (KEYS[key.name] && KEYS[key.name].hex === key.hex) return key.name === 'green' ? 1 : key.name === 'magenta' ? 2 : 3;
  let best = 1;
  let bestD = Infinity;
  [KEYS.green, KEYS.magenta, KEYS.blue].forEach((k, i) => {
    const d = (k.rgb[0] - key.rgb[0]) ** 2 + (k.rgb[1] - key.rgb[1]) ** 2 + (k.rgb[2] - key.rgb[2]) ** 2;
    if (d < bestD) { bestD = d; best = i + 1; }
  });
  return best;
}

/**
 * Chooses the screen colour the picture uses least: for each key, the 2nd percentile of the
 * chroma distance (Cb/Cr, BT.601) from the picture's pixels to the key; the largest wins.
 * @param {HTMLCanvasElement} canvas the picture to be cut up.
 * @returns {{name: string, hex: string, rgb: number[], words: string}} one of KEYS.
 */
export function pickKey(canvas) {
  const img = sampleImageData(canvas, 96, 'area');
  const d = img.data;
  const n = img.width * img.height;
  let best = KEYS.green;
  let bestValue = -1;
  for (const name of ['green', 'magenta', 'blue']) {
    const key = KEYS[name];
    const [kcb, kcr] = chromaOf(key.rgb);
    const hist = new Uint32Array(512);
    let count = 0;
    for (let i = 0, p = 0; i < n; i++, p += 4) {
      if (d[p + 3] < 128) continue;
      const r = d[p];
      const g = d[p + 1];
      const b = d[p + 2];
      const dcb = CB_R * r + CB_G * g + CB_B * b - kcb;
      const dcr = CR_R * r + CR_G * g + CR_B * b - kcr;
      const dist = Math.sqrt(dcb * dcb + dcr * dcr);
      hist[dist >= 511 ? 511 : dist | 0]++;
      count++;
    }
    if (!count) continue;
    const goal = Math.max(1, Math.floor(count * 0.02));
    let seen = 0;
    let value = 511;
    for (let v = 0; v < 512; v++) {
      seen += hist[v];
      if (seen >= goal) { value = v; break; }
    }
    if (value > bestValue) { bestValue = value; best = key; }
  }
  return best;
}

/**
 * True when the picture has real transparency: at least 1% of a grid of up to 256 × 256 samples
 * has alpha under 250.
 * @param {HTMLCanvasElement} canvas the picture to test.
 * @returns {boolean} true when it is not opaque.
 */
export function hasRealAlpha(canvas) {
  const d = sampleImageData(canvas, 256, 'nearest').data;
  const n = d.length / 4;
  let soft = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) soft++;
  return soft >= n * 0.01;
}

function medianOf(hist, total) {
  const half = total / 2;
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += hist[v];
    if (seen >= half) return v;
  }
  return 255;
}

/**
 * Measures the colour of the screen the model really painted. It is never exactly the hex.
 * Median R, G, B of the 2 px border plus every pixel within chroma distance 60 of the nominal
 * key; when fewer than 0.5% of the picture is that close, the nominal key is used.
 * @param {Uint8ClampedArray} px RGBA pixels.
 * @param {number} w width in px.
 * @param {number} h height in px.
 * @param {number[]} nominal the key's rgb.
 * @returns {{rgb: number[], found: boolean}} the backdrop colour, and whether it was measured.
 */
export function measureBackdrop(px, w, h, nominal) {
  const n = w * h;
  const [kcb, kcr] = chromaOf(nominal);
  const hr = new Uint32Array(256);
  const hg = new Uint32Array(256);
  const hb = new Uint32Array(256);
  const lim = 60 * 60;
  let near = 0;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = px[p];
    const g = px[p + 1];
    const b = px[p + 2];
    const dcb = CB_R * r + CB_G * g + CB_B * b - kcb;
    const dcr = CR_R * r + CR_G * g + CR_B * b - kcr;
    if (dcb * dcb + dcr * dcr < lim) { near++; hr[r]++; hg[g]++; hb[b]++; }
  }
  if (near < n * 0.005) return { rgb: nominal.slice(), found: false };
  let total = near;
  const addBorder = (x, y) => {
    const p = (y * w + x) * 4;
    const r = px[p];
    const g = px[p + 1];
    const b = px[p + 2];
    const dcb = CB_R * r + CB_G * g + CB_B * b - kcb;
    const dcr = CR_R * r + CR_G * g + CR_B * b - kcr;
    if (dcb * dcb + dcr * dcr < lim) return;
    hr[r]++;
    hg[g]++;
    hb[b]++;
    total++;
  };
  for (let y = 0; y < h; y++) {
    if (y < 2 || y >= h - 2) {
      for (let x = 0; x < w; x++) addBorder(x, y);
    } else {
      for (let x = 0; x < Math.min(2, w); x++) addBorder(x, y);
      for (let x = Math.max(2, w - 2); x < w; x++) addBorder(x, y);
    }
  }
  return { rgb: [medianOf(hr, total), medianOf(hg, total), medianOf(hb, total)], found: true };
}

function smoothAlpha(d2, low, high, lo2, hi2) {
  if (d2 <= lo2) return 0;
  if (d2 >= hi2) return 255;
  const t = (Math.sqrt(d2) - low) / (high - low);
  return Math.round(t * t * (3 - 2 * t) * 255);
}

// Alpha from the distance to the measured backdrop; 0–255 per pixel.
function rawAlpha(px, n, back, low, high) {
  const A = new Uint8Array(n);
  const [br, bg, bb] = back;
  const by = 0.299 * br + 0.587 * bg + 0.114 * bb;
  const bcb = CB_R * br + CB_G * bg + CB_B * bb;
  const bcr = CR_R * br + CR_G * bg + CR_B * bb;
  const lo2 = low * low;
  const hi2 = high * high;
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    const r = px[p];
    const g = px[p + 1];
    const b = px[p + 2];
    const dy = 0.299 * r + 0.587 * g + 0.114 * b - by;
    const dcb = CB_R * r + CB_G * g + CB_B * b - bcb;
    const dcr = CR_R * r + CR_G * g + CR_B * b - bcr;
    const d2 = dcb * dcb + dcr * dcr + 0.25 * dy * dy;
    A[i] = d2 <= lo2 ? 0 : d2 >= hi2 ? 255 : smoothAlpha(d2, low, high, lo2, hi2);
  }
  return A;
}

// alpha = min(alpha, min of the 4 neighbours' alpha + pull), neighbours outside the picture ignored.
// `pull` is in alpha levels (0.35 → 89): the edge pixel next to clear screen is held to that much.
function pullIn(A, w, h, pull) {
  const n = w * h;
  const B = new Uint8Array(n);
  for (let y = 0, i = 0; y < h; y++) {
    const up = y > 0 ? -w : 0;
    const down = y < h - 1 ? w : 0;
    for (let x = 0; x < w; x++, i++) {
      const a = A[i];
      if (a <= pull) { B[i] = a; continue; }
      const l = A[x > 0 ? i - 1 : i];
      const r = A[x < w - 1 ? i + 1 : i];
      const u = A[i + up];
      const dn = A[i + down];
      let m = l < r ? l : r;
      if (u < m) m = u;
      if (dn < m) m = dn;
      const cap = m + pull;
      B[i] = a < cap ? a : (cap + 0.5) | 0;
    }
  }
  return B;
}

// Writes alpha and the despilled colour back into the pixels.
function finishPixels(px, B, n, mode) {
  for (let i = 0, p = 0; i < n; i++, p += 4) {
    let a = B[i];
    if (a < 15.3) a = 0;
    else if (a > 239.7) a = 255;
    px[p + 3] = a;
    if (a === 0) continue;
    let r = px[p];
    let g = px[p + 1];
    let b = px[p + 2];
    if (mode === 1) {
      const m = r > b ? r : b;
      if (g > m) g = m;
      px[p + 1] = g;
    } else if (mode === 3) {
      const m = r > g ? r : g;
      if (b > m) b = m;
      px[p + 2] = b;
    } else {
      const m = (r < b ? r : b) - g;
      if (m > 0) {
        px[p] = r - 0.8 * m;
        px[p + 2] = b - 0.8 * m;
      }
    }
  }
}

// Clears 4-connected regions with alpha >= 0.5 that are smaller than 0.01% of the picture,
// together with the soft pixels around them.
function clearSpecks(px, w, h) {
  const n = w * h;
  const minArea = Math.max(1, Math.round(n * 0.0001));
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s] || px[s * 4 + 3] < 128) continue;
    let tail = 1;
    queue[0] = s;
    seen[s] = 1;
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const x = i % w;
      if (x > 0 && !seen[i - 1] && px[(i - 1) * 4 + 3] >= 128) { seen[i - 1] = 1; queue[tail++] = i - 1; }
      if (x < w - 1 && !seen[i + 1] && px[(i + 1) * 4 + 3] >= 128) { seen[i + 1] = 1; queue[tail++] = i + 1; }
      if (i >= w && !seen[i - w] && px[(i - w) * 4 + 3] >= 128) { seen[i - w] = 1; queue[tail++] = i - w; }
      if (i < n - w && !seen[i + w] && px[(i + w) * 4 + 3] >= 128) { seen[i + w] = 1; queue[tail++] = i + w; }
    }
    if (tail >= minArea) continue;
    for (let q = 0; q < tail; q++) {
      const i = queue[q];
      const x = i % w;
      const y = (i - x) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= w) continue;
          const p = (yy * w + xx) * 4 + 3;
          if (px[p] < 128) px[p] = 0;
        }
      }
      px[i * 4 + 3] = 0;
    }
  }
}

/**
 * Cuts the screen colour out of a picture.
 * @param {HTMLCanvasElement} canvas the picture, with the part on a flat key-coloured screen.
 * @param {{name: string, hex: string, rgb: number[]}|string} key one of KEYS, or its name.
 * @param {{low?: number, high?: number, pull?: number}} [opts] chroma distances where alpha starts and reaches 1 (30 and 85); pull = how much alpha, 0–1, the edge pixel next to clear screen may keep (0.35; more keeps thin lines and edges fuller but also more of the colour fringe).
 * @returns {HTMLCanvasElement} a new RGBA canvas of the same size.
 */
export function keyOut(canvas, key, { low = 30, high = 85, pull = PULL_IN } = {}) {
  const k = resolveKey(key);
  const w = canvas.width;
  const h = canvas.height;
  const n = w * h;
  const img = context2d(canvas).getImageData(0, 0, w, h);
  const px = img.data;
  const backdrop = measureBackdrop(px, w, h, k.rgb);
  const A = rawAlpha(px, n, backdrop.rgb, low, high);
  const B = pullIn(A, w, h, Math.max(0, Math.min(1, pull)) * 255);
  finishPixels(px, B, n, despillMode(k));
  clearSpecks(px, w, h);
  const out = newCanvas(w, h);
  context2d(out).putImageData(img, 0, 0);
  return out;
}

// P1: how much did the flat picture change?  node build/checks/P1-flatdiff.mjs [before.png] [after.png] [diff-out.png]
// Defaults: build/checks/P1-before-flat.png (the old SVG) vs build/checks/P1-flat.png (the new one), both 1600x1000.
// Prints PSNR and SSIM (ffmpeg), the count of pixels whose largest channel difference is >=1, >=4, >=16 and >=48,
// and where they are (clusters on a 40 px grid, with the largest difference in each). Writes the diff image
// (default build/checks/P1-flat-diff.png): the absolute difference times 8 on black, so a change that is hard to
// see is easy to find.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const before = path.resolve(process.argv[2] || path.join(HERE, 'P1-before-flat.png'));
const after = path.resolve(process.argv[3] || path.join(HERE, 'P1-flat.png'));
const W = 1600;
const H = 1000;

const run = (args) => spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'info', ...args], { windowsHide: true, maxBuffer: 1 << 28 });

// raw absolute difference (rgb24)
const raw = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', before, '-i', after,
  '-filter_complex', '[0:v]format=rgb24[a];[1:v]format=rgb24[b];[a][b]blend=all_mode=difference,format=rgb24',
  '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { windowsHide: true, maxBuffer: 1 << 28 });
if (raw.status !== 0 || raw.stdout.length !== W * H * 3) {
  console.error('ffmpeg diff failed', raw.status, raw.stdout.length, String(raw.stderr).slice(0, 300));
  process.exit(1);
}
const d = raw.stdout;
const counts = { 1: 0, 4: 0, 16: 0, 48: 0 };
const cell = 40;
const cols = Math.ceil(W / cell);
let max = 0;
for (let i = 0; i < W * H; i++) {
  const m = Math.max(d[i * 3], d[i * 3 + 1], d[i * 3 + 2]);
  if (m > max) max = m;
  for (const t of [1, 4, 16, 48]) if (m >= t) counts[t]++;
}
// regions of pixels whose largest channel difference is >= thr: 40 px cells, neighbours merged
function regionsAt(thr) {
  const grid = new Map();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      const m = Math.max(d[i], d[i + 1], d[i + 2]);
      if (m < thr) continue;
      const key = Math.floor(y / cell) * cols + Math.floor(x / cell);
      const g = grid.get(key) || { n: 0, max: 0, x0: x, y0: y, x1: x, y1: y };
      g.n++; g.max = Math.max(g.max, m);
      g.x0 = Math.min(g.x0, x); g.y0 = Math.min(g.y0, y); g.x1 = Math.max(g.x1, x); g.y1 = Math.max(g.y1, y);
      grid.set(key, g);
    }
  }
  const seen = new Set();
  const out = [];
  for (const k of grid.keys()) {
    if (seen.has(k)) continue;
    const stack = [k];
    seen.add(k);
    const r = { n: 0, max: 0, x0: 1e9, y0: 1e9, x1: -1, y1: -1 };
    while (stack.length) {
      const c = stack.pop();
      const g = grid.get(c);
      r.n += g.n; r.max = Math.max(r.max, g.max);
      r.x0 = Math.min(r.x0, g.x0); r.y0 = Math.min(r.y0, g.y0); r.x1 = Math.max(r.x1, g.x1); r.y1 = Math.max(r.y1, g.y1);
      const cx = c % cols;
      const cy = Math.floor(c / cols);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols) continue;
        const nk = ny * cols + nx;
        if (grid.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk); }
      }
    }
    out.push(r);
  }
  return out.sort((a, b) => b.n - a.n);
}

const quality = run(['-i', before, '-i', after, '-lavfi', '[0:v][1:v]psnr;[0:v][1:v]ssim', '-f', 'null', '-']);
const log = String(quality.stderr);
const psnr = /PSNR[^\n]*average:(\S+)/.exec(log)?.[1];
const ssim = /SSIM[^\n]*All:(\S+)/.exec(log)?.[1];

console.log(`compared ${path.basename(before)} -> ${path.basename(after)} (${W}x${H}, ${W * H} pixels)`);
console.log(`PSNR ${psnr}  SSIM ${ssim}`);
console.log(`pixels differing: >=1 level ${counts[1]}, >=4 ${counts[4]}, >=16 ${counts[16]}, >=48 ${counts[48]};  largest single-channel difference ${max}`);
for (const thr of [4, 1]) {
  const regions = regionsAt(thr);
  console.log(`regions with a difference of ${thr} or more (${regions.length}):`);
  for (const r of regions) console.log(`  x ${r.x0}-${r.x1}  y ${r.y0}-${r.y1}  pixels ${r.n}  largest ${r.max}`);
}

const out = path.resolve(process.argv[4] || path.join(HERE, 'P1-flat-diff.png'));
const amp = run(['-y', '-i', before, '-i', after, '-filter_complex',
  '[0:v]format=rgb24[a];[1:v]format=rgb24[b];[a][b]blend=all_mode=difference,format=rgb24,eq=brightness=0:contrast=1,lutrgb=r=val*8:g=val*8:b=val*8', '-frames:v', '1', out]);
console.log(amp.status === 0 && fs.existsSync(out) ? `saved ${out} (difference x8)` : 'diff image not written');

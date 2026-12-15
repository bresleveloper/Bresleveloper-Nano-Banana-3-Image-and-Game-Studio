// make-samples.mjs — builds app/samples/* (docs/SAMPLES.md): three drawn SVG scenes and the real split as a project file.
//   node build/tools/make-samples.mjs          (needs python3 with PIL for the project file; no network, no model)
// Thumbnails are made afterwards by build/tools/make-thumbs.sh-like steps described in build/reports/SAMPLES.md (shot + PIL).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'app', 'samples');
fs.mkdirSync(OUT, { recursive: true });

const f = (n) => +n.toFixed(1);
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const between = (r, a, b) => a + (b - a) * r();
const pick = (r, list) => list[Math.floor(r() * list.length)];
const pts = (list) => list.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
const lin = (id, stops, { x1 = 0, y1 = 0, x2 = 0, y2 = 1, user = false } = {}) =>
  `<linearGradient id="${id}"${user ? ' gradientUnits="userSpaceOnUse"' : ''} x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</linearGradient>`;
const rad = (id, cx, cy, r, stops) =>
  `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, op]) => `<stop offset="${o}" stop-color="${c}"${op != null ? ` stop-opacity="${op}"` : ''}/>`).join('')}</radialGradient>`;
const doc = (defs, layers, w = 1600, h = 1000) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n<defs>\n${defs.join('\n')}\n</defs>\n${layers.join('\n')}\n</svg>\n`;
const g = (id, body) => `<g id="${id}">\n${body.join('\n')}\n</g>`;

// A smooth closed ridge: x from -20 to 1620, y from a function, down to `bottom`.
function ridge(yAt, bottom, step = 40) {
  const p = [];
  for (let x = -20; x <= 1620; x += step) p.push([x, yAt(x)]);
  let d = `M${p[0][0]},${f(p[0][1])}`;
  for (let i = 1; i < p.length; i++) {
    const mx = (p[i - 1][0] + p[i][0]) / 2;
    d += ` Q${p[i - 1][0]},${f(p[i - 1][1])} ${f(mx)},${f((p[i - 1][1] + p[i][1]) / 2)}`;
  }
  d += ` L1620,${f(p[p.length - 1][1])} L1620,${bottom} L-20,${bottom} Z`;
  return d;
}

// ------------------------------------------------------------------ 1. night city
function nightCity() {
  const r = rng(11);
  const defs = [
    lin('gSky', [[0, '#0B0F3B'], [0.5, '#3B1E6E'], [0.82, '#C2457A'], [1, '#F2907A']]),
    rad('gMoon1', 1150, 230, 240, [[0, '#FFE9B8', 0.45], [1, '#FFE9B8', 0]]),
    lin('gFar', [[0, '#5B3C9A'], [1, '#8A58A8']]),
    lin('gMid', [[0, '#2F1F68'], [1, '#43286F']]),
    lin('gRoad', [[0, '#241A4A'], [1, '#0C0820']]),
    lin('gBlimp', [[0, '#FFB38F'], [1, '#E8657E']]),
  ];
  const sky = g('sky', ['<rect x="0" y="0" width="1600" height="1000" fill="url(#gSky)"/>']);

  const sb = [];
  for (let i = 0; i < 80; i++) {
    const x = between(r, 10, 1590); const y = between(r, 10, 520 - 0.2 * Math.abs(x - 800));
    sb.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(between(r, 1, 2.8))}" fill="#FFF3D6" stroke="#3B1E6E" stroke-width="1.5" paint-order="stroke" opacity="${f(between(r, 0.6, 1))}"/>`);
  }
  for (const [x, y, s] of [[180, 120, 14], [520, 240, 11], [860, 90, 16], [1430, 140, 12], [1500, 380, 10], [90, 400, 9]]) {
    sb.push(`<polygon points="${pts([[x, y - s], [x + s * 0.25, y - s * 0.25], [x + s, y], [x + s * 0.25, y + s * 0.25], [x, y + s], [x - s * 0.25, y + s * 0.25], [x - s, y], [x - s * 0.25, y - s * 0.25]])}" fill="#FFF3D6" stroke="#3B1E6E" stroke-width="2" paint-order="stroke"/>`);
  }
  const stars = g('stars', sb);

  const moon = g('moon', [
    '<circle cx="1150" cy="230" r="240" fill="url(#gMoon1)"/>',
    '<circle cx="1150" cy="230" r="165" fill="#FFE9B8" opacity=".16"/>',
    '<circle cx="1150" cy="230" r="98" fill="#FFF1C9" stroke="#D9BC72" stroke-width="3"/>',
    '<circle cx="1120" cy="205" r="20" fill="#EBD9A8"/>', '<circle cx="1182" cy="250" r="26" fill="#EBD9A8"/>',
    '<circle cx="1135" cy="268" r="11" fill="#EBD9A8"/>', '<circle cx="1186" cy="190" r="9" fill="#EBD9A8"/>',
  ]);

  const cl = [];
  for (const [x, y, w, o] of [[80, 360, 520, 0.9], [980, 300, 560, 0.85], [300, 470, 420, 0.7], [1090, 440, 460, 0.75]]) {
    cl.push(`<rect x="${x}" y="${y}" width="${w}" height="46" rx="23" fill="#4B2A7B" opacity="${o}"/>`);
    cl.push(`<rect x="${x + w * 0.2}" y="${y - 24}" width="${w * 0.45}" height="46" rx="23" fill="#4B2A7B" opacity="${o}"/>`);
  }
  const clouds = g('clouds', cl);

  function skyline(seed, x0, x1, base, hMin, hMax, wMin, wMax, fill, win) {
    const q = rng(seed);
    const out = [];
    const lit = []; const lit2 = []; const dark = [];
    let x = x0;
    while (x < x1) {
      const w = between(q, wMin, wMax); const h = between(q, hMin, hMax);
      const top = base - h;
      const style = q();
      if (style < 0.2) out.push(`<polygon points="${pts([[x, top], [x + w / 2, top - 40], [x + w, top], [x + w, base], [x, base]])}" fill="${fill}"/>`);
      else if (style < 0.32) {
        out.push(`<rect x="${f(x)}" y="${f(top)}" width="${f(w)}" height="${f(h + 4)}" fill="${fill}"/>`);
        out.push(`<rect x="${f(x + w * 0.42)}" y="${f(top - 70)}" width="${f(w * 0.16)}" height="72" fill="${fill}"/>`);
        out.push(`<circle cx="${f(x + w / 2)}" cy="${f(top - 76)}" r="5" fill="#FF5C8A"/>`);
      } else if (style < 0.42) {
        out.push(`<rect x="${f(x)}" y="${f(top)}" width="${f(w)}" height="${f(h + 4)}" fill="${fill}"/>`);
        out.push(`<rect x="${f(x + w * 0.2)}" y="${f(top - 34)}" width="${f(w * 0.6)}" height="36" rx="18" fill="${fill}"/>`);
      } else out.push(`<rect x="${f(x)}" y="${f(top)}" width="${f(w)}" height="${f(h + 4)}" fill="${fill}"/>`);
      if (win) {
        const cw = win.w; const ch = win.h; const gx = win.gx; const gy = win.gy;
        for (let wy = top + 22; wy < base - 30; wy += gy) {
          for (let wx = x + 12; wx < x + w - cw - 8; wx += gx) {
            const p = q();
            const cell = `M${f(wx)},${f(wy)}h${cw}v${ch}h${-cw}z`;
            if (p < win.lit) lit.push(cell); else if (p < win.lit + win.lit2) lit2.push(cell); else if (win.dark) dark.push(cell);
          }
        }
      }
      x += w + between(q, 0, win && win.gap != null ? win.gap : 6);
    }
    if (win) {
      if (win.dark) out.push(`<path d="${dark.join('')}" fill="${win.darkFill}"/>`);
      out.push(`<path d="${lit.join('')}" fill="#FFD27A"/>`);
      if (lit2.length) out.push(`<path d="${lit2.join('')}" fill="#FF8FB0"/>`);
    }
    return out;
  }
  const far = g('far-city', [...skyline(21, -10, 1610, 735, 120, 300, 50, 100, 'url(#gFar)', null), '<rect x="-20" y="720" width="1640" height="60" fill="#8A58A8"/>']);

  const blimp = g('blimp', [
    '<polygon points="228,330 170,292 176,340 170,372" fill="#C94F6F"/>',
    '<polygon points="236,336 200,270 262,318" fill="#E8657E"/>',
    '<ellipse cx="360" cy="332" rx="140" ry="50" fill="url(#gBlimp)"/>',
    '<path d="M240,318 Q360,262 480,318 Q360,288 240,318Z" fill="#FFE9B8" opacity=".9"/>',
    '<path d="M238,340 Q360,396 482,340 Q360,372 238,340Z" fill="#B7425F" opacity=".5"/>',
    '<rect x="326" y="378" width="70" height="24" rx="8" fill="#2A1B5E"/>',
    '<path d="M338,384h8v10h-8zM352,384h8v10h-8zM366,384h8v10h-8zM380,384h8v10h-8z" fill="#FFD27A"/>',
    '<circle cx="470" cy="326" r="7" fill="#FFF3D6"/>',
  ]);

  const mid = g('mid-city', skyline(31, -20, 1620, 835, 220, 440, 80, 150, 'url(#gMid)', { w: 9, h: 13, gx: 22, gy: 30, lit: 0.42, lit2: 0.08, gap: 14 }));
  const near = g('near-city', [
    ...skyline(41, -30, 520, 905, 300, 560, 100, 170, '#150F33', { w: 10, h: 14, gx: 24, gy: 34, lit: 0.3, lit2: 0.05, gap: 8 }),
    ...skyline(43, 1060, 1640, 905, 280, 540, 100, 170, '#150F33', { w: 10, h: 14, gx: 24, gy: 34, lit: 0.3, lit2: 0.05, gap: 8 }),
    ...skyline(47, 520, 1060, 905, 110, 200, 90, 160, '#1C1340', { w: 9, h: 12, gx: 22, gy: 30, lit: 0.25, lit2: 0.05, gap: 18 }),
  ]);

  const street = g('street', [
    '<rect x="-10" y="895" width="1620" height="110" fill="url(#gRoad)"/>',
    '<rect x="-10" y="895" width="1620" height="22" fill="#3A2B6B"/>',
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `<rect x="${60 + i * 210}" y="958" width="120" height="10" rx="5" fill="#F2C46B"/>`),
  ]);

  const lamps = [];
  for (const x of [190, 560, 940, 1350]) {
    lamps.push(`<circle cx="${x + 30}" cy="690" r="95" fill="#FFB86B" opacity=".09"/>`);
    lamps.push(`<circle cx="${x + 30}" cy="690" r="48" fill="#FFD27A" opacity=".14"/>`);
    lamps.push(`<rect x="${x - 5}" y="690" width="10" height="225" rx="3" fill="#0C0820"/>`);
    lamps.push(`<path d="M${x - 5},700 q0,-26 30,-26 h20 v10 h-20 q-16,0 -16,16z" fill="#0C0820"/>`);
    lamps.push(`<ellipse cx="${x + 38}" cy="690" rx="16" ry="8" fill="#FFE9B0"/>`);
    lamps.push(`<rect x="${x - 16}" y="900" width="32" height="18" rx="4" fill="#0C0820"/>`);
  }
  const lampLayer = g('lamps', lamps);

  const bats = [];
  const bat = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><ellipse cx="0" cy="0" rx="5" ry="8" fill="#0C0820"/><polygon points="-3,-6 -5,-14 0,-8" fill="#0C0820"/><polygon points="3,-6 5,-14 0,-8" fill="#0C0820"/><polygon points="-4,-2 -16,-14 -34,-9 -26,-1 -21,-4 -15,4 -9,0" fill="#0C0820"/><polygon points="4,-2 16,-14 34,-9 26,-1 21,-4 15,4 9,0" fill="#0C0820"/></g>`;
  for (const [x, y, s] of [[900, 170, 1.5], [1010, 330, 1], [760, 300, 0.8], [1330, 120, 1.2], [1420, 330, 0.9], [640, 140, 0.7]]) bats.push(bat(x, y, s));
  const batLayer = g('bats', bats);

  return doc(defs, [sky, stars, moon, clouds, far, blimp, mid, near, street, lampLayer, batLayer]);
}

// ------------------------------------------------------------------ 2. under the sea
function underSea() {
  const r = rng(7);
  const defs = [
    lin('gWater', [[0, '#8BE6EC'], [0.25, '#2FB0D2'], [0.6, '#1B5E9E'], [1, '#0B2465']]),
    lin('gReef', [[0, '#2A6BB0'], [1, '#14397A']]),
    lin('gWhale', [[0, '#3C86C6'], [1, '#235C9C']]),
    lin('gSand', [[0, '#F0D393'], [1, '#C79A55']]),
    lin('gRock', [[0, '#1B3F78'], [1, '#0B2250']]),
    lin('gJelly', [[0, '#FFC1DE'], [1, '#FF86BD']]),
  ];
  const water = g('water', ['<rect x="0" y="0" width="1600" height="1000" fill="url(#gWater)"/>']);

  const rays = [];
  [[120, 0.15], [380, 0.1], [620, 0.14], [900, 0.09], [1180, 0.13], [1420, 0.1]].forEach(([x, o], i) => {
    const w = 60 + (i % 3) * 30;
    rays.push(`<polygon points="${pts([[x, 0], [x + w, 0], [x + w - 330 - i * 20, 760], [x - 150 - i * 20, 760]])}" fill="#CFFBFF" opacity="${f(o * 2.2)}"/>`);
  });
  const raysL = g('light-rays', rays);

  const reef = [];
  const spires = [[40, 640, 150], [180, 560, 120], [330, 700, 170], [520, 640, 120], [780, 720, 200], [1020, 660, 140], [1240, 560, 130], [1400, 640, 170], [1540, 700, 140]];
  for (const [x, top, w] of spires) {
    reef.push(`<path d="M${x - w / 2},900 C${x - w / 2},${top + 140} ${x - w * 0.3},${top + 20} ${x - 10},${top} C${x + w * 0.1},${top - 10} ${x + w * 0.35},${top + 120} ${x + w / 2},900Z" fill="url(#gReef)"/>`);
  }
  reef.push('<rect x="-20" y="860" width="1640" height="60" fill="#14397A"/>');
  reef.push('<path d="M600,900 C640,760 780,640 900,760 C940,800 940,860 940,900Z" fill="#1A4A8E"/>');
  const reefL = g('far-reef', reef);

  const whale = g('whale', [
        '<path d="M1000,396 C1000,330 1100,300 1250,306 C1380,310 1470,336 1530,348 L1578,290 C1594,314 1590,350 1556,372 C1596,388 1604,424 1572,448 L1528,398 C1450,440 1340,470 1220,468 C1100,466 1000,456 1000,396Z" fill="url(#gWhale)"/>',
    '<path d="M1010,408 C1060,448 1140,462 1220,462 C1340,464 1450,436 1528,398 C1440,412 1340,420 1220,414 C1130,410 1060,410 1010,408Z" fill="#B7D8F2"/>',
    '<path d="M1180,440 L1130,520 L1230,452Z" fill="#1E548F"/>',
    '<path d="M1420,318 Q1450,282 1482,318Z" fill="#1E548F"/>',
    '<circle cx="1062" cy="378" r="9" fill="#0B2465"/>', '<circle cx="1065" cy="375" r="3" fill="#FFF"/>',
    '<path d="M1004,404 Q1050,420 1100,414" fill="none" stroke="#0B2465" stroke-width="4" stroke-linecap="round"/>',
    '<circle cx="1180" cy="334" r="14" fill="#7DB5E6" opacity=".6"/><circle cx="1260" cy="330" r="10" fill="#7DB5E6" opacity=".6"/><circle cx="1330" cy="342" r="12" fill="#7DB5E6" opacity=".6"/>',
  ]);

  const fish = (x, y, s, c1, c2, flip = 1) =>
    `<g transform="translate(${f(x)} ${f(y)}) scale(${f(s * flip)} ${f(s)})"><polygon points="-26,0 -48,-14 -44,0 -48,14" fill="${c2}"/><ellipse cx="0" cy="0" rx="30" ry="16" fill="${c1}"/><path d="M-6,-14 Q6,-26 16,-13Z" fill="${c2}"/><path d="M4,-14 Q12,0 4,14" fill="none" stroke="${c2}" stroke-width="3"/><circle cx="18" cy="-4" r="3.4" fill="#0B2465"/></g>`;
  const school = [];
  for (let i = 0; i < 16; i++) {
    const a = r() * Math.PI * 2; const d = Math.sqrt(r()) * 120;
    school.push(fish(430 + Math.cos(a) * d * 1.7, 430 + Math.sin(a) * d * 0.8, between(r, 0.55, 0.85), '#FFB347', '#FF7F3F'));
  }
  school.push(fish(1180, 640, 1.1, '#FFE066', '#F4A21E', -1), fish(1290, 700, 0.8, '#FFE066', '#F4A21E', -1), fish(210, 650, 1.3, '#7BE0B5', '#2BB673'));
  const schoolL = g('fish', school);

  const coral = [];
  const mounds = [[160, 900, 300, 190, '#2E7CB8'], [520, 900, 240, 130, '#2A6FAA'], [1380, 900, 340, 220, '#2E7CB8'], [1080, 900, 220, 120, '#2A6FAA']];
  for (const [cx, by, w, h, c] of mounds) coral.push(`<path d="M${cx - w / 2},${by} C${cx - w / 2},${by - h * 0.9} ${cx - w * 0.2},${by - h} ${cx},${by - h} C${cx + w * 0.25},${by - h} ${cx + w / 2},${by - h * 0.8} ${cx + w / 2},${by}Z" fill="${c}"/>`);
  const branch = (x, y, len, c, ang, depth) => {
    const x2 = x + Math.sin(ang) * len; const y2 = y - Math.cos(ang) * len;
    let s = `<path d="M${f(x)},${f(y)} L${f(x2)},${f(y2)}" stroke="${c}" stroke-width="${f(5 + depth * 3)}" stroke-linecap="round" fill="none"/>`;
    if (depth > 0) { s += branch(x2, y2, len * 0.7, c, ang - 0.5, depth - 1); s += branch(x2, y2, len * 0.7, c, ang + 0.5, depth - 1); }
    return s;
  };
  coral.push(branch(150, 730, 70, '#FF6F61', 0, 3), branch(220, 750, 55, '#F78FB3', 0.3, 3), branch(1370, 690, 80, '#9B5DE5', -0.1, 3), branch(1450, 720, 60, '#FF6F61', 0.2, 3), branch(520, 790, 50, '#F78FB3', 0, 2), branch(1080, 800, 50, '#FFB347', 0.1, 2));
  for (const [x, y, rr, c] of [[300, 790, 28, '#F78FB3'], [350, 820, 22, '#FF6F61'], [1250, 780, 30, '#F78FB3'], [1290, 815, 20, '#9B5DE5']]) {
    coral.push(`<circle cx="${x}" cy="${y}" r="${rr}" fill="${c}"/><circle cx="${x - rr * 0.3}" cy="${y - rr * 0.3}" r="${f(rr * 0.35)}" fill="#fff" opacity=".35"/>`);
  }
  const coralL = g('coral', coral);

  const weeds = [];
  const wave = (x, h, w, ph, c) => {
    const L = []; const R = [];
    for (let i = 0; i <= 14; i++) {
      const t = i / 14; const y = 940 - h * t; const off = Math.sin(t * 5 + ph) * 22 * t * (1 + t);
      const ww = w * (1 - t * 0.85);
      L.push([x + off - ww / 2, y]); R.push([x + off + ww / 2, y]);
    }
    return `<polygon points="${pts([...L, ...R.reverse()])}" fill="${c}"/>`;
  };
  [[60, 300, 34, 0, '#2BB673'], [110, 220, 30, 1, '#1E9E6A'], [250, 360, 36, 2, '#2BB673'], [420, 240, 30, 0.5, '#1E9E6A'], [700, 300, 34, 1.5, '#2BB673'], [770, 220, 28, 3, '#1E9E6A'], [980, 340, 36, 2.5, '#2BB673'], [1180, 260, 32, 0.8, '#1E9E6A'], [1500, 320, 36, 1.8, '#2BB673'], [1560, 220, 30, 3.5, '#1E9E6A']].forEach(([x, h, w, ph, c]) => weeds.push(wave(x, h, w, ph, c)));
  const weedL = g('seaweed', weeds);

  const jelly = (x, y, s) => {
    let t = '';
    for (let i = -2; i <= 2; i++) t += `<path d="M${i * 14},18 q${i % 2 ? 12 : -12},30 0,60 t0,60" fill="none" stroke="#FF9CCB" stroke-width="4" stroke-linecap="round" opacity=".75"/>`;
    return `<g transform="translate(${x} ${y}) scale(${s})">${t}<path d="M-64,20 C-64,-60 64,-60 64,20 Q48,6 32,20 Q16,6 0,20 Q-16,6 -32,20 Q-48,6 -64,20Z" fill="url(#gJelly)" opacity=".92"/><ellipse cx="-18" cy="-18" rx="20" ry="9" fill="#fff" opacity=".35"/></g>`;
  };
  const jellyL = g('jellyfish', [jelly(250, 230, 1.1), jelly(700, 140, 0.8), jelly(880, 470, 0.9)]);

  const sand = g('sand', [
    `<path d="${ridge((x) => 905 + Math.sin(x / 130) * 14 + Math.sin(x / 47) * 4, 1000)}" fill="url(#gSand)"/>`,
    '<path d="M60,950 q40,-10 80,0 M300,975 q50,-12 100,0 M620,960 q40,-10 80,0 M900,980 q60,-12 120,0 M1250,955 q40,-10 80,0" fill="none" stroke="#B88A4A" stroke-width="4" stroke-linecap="round" opacity=".5"/>',
    '<path d="M800,935 q22,-26 44,0 q-22,6 -44,0z" fill="#F7A8A0"/><path d="M806,934 q16,-18 32,0" fill="none" stroke="#fff" stroke-width="3" opacity=".7"/>',
  ]);

  const star = (x, y, s, c) => {
    const p = [];
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5; const rr = i % 2 ? s * 0.45 : s; p.push([x + Math.cos(a) * rr, y + Math.sin(a) * rr]); }
    return `<polygon points="${pts(p)}" fill="${c}"/>`;
  };
  const fgRocks = g('foreground-rocks', [
    '<path d="M-20,1000 L-20,790 C40,740 150,730 230,800 C280,840 320,920 380,1000Z" fill="url(#gRock)"/>',
    '<path d="M1180,1000 C1230,930 1300,880 1370,860 C1470,830 1560,800 1620,780 L1620,1000Z" fill="url(#gRock)"/>',
    star(190, 840, 40, '#FF8C42'), star(1420, 900, 34, '#FF6F61'),
  ]);

  const bub = [];
  for (let i = 0; i < 28; i++) {
    const x = between(r, 20, 1580); const y = between(r, 40, 880);
    bub.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(between(r, 4, 16))}" fill="#BFF3FF" fill-opacity=".25" stroke="#8FDCEF" stroke-opacity=".9" stroke-width="2"/>`);
  }
  const bubL = g('bubbles', bub);

  return doc(defs, [water, raysL, reefL, whale, schoolL, coralL, weedL, jellyL, sand, fgRocks, bubL]);
}

// ------------------------------------------------------------------ 3. desert caravan
function desert() {
  const crestMid = (x) => 770 + Math.sin(x / 210 + 1) * 34 + Math.sin(x / 83) * 8 + (x - 800) * 0.02;
  const defs = [
    lin('gSky', [[0, '#2E6FB7'], [0.4, '#8EC9E8'], [0.75, '#FFE2A8'], [1, '#FFC37A']]),
    rad('gSun', 1050, 430, 170, [[0, '#FFFBE0'], [1, '#FFE9A0']]),
    lin('gFarD', [[0, '#F7C27E'], [1, '#EBA25E']]),
    lin('gMidD', [[0, '#EE9E58'], [1, '#D9793A']]),
    lin('gNearD', [[0, '#E0833F'], [1, '#B8582A']]),
    lin('gPyrL', [[0, '#EBB07A'], [1, '#D9915A']]),
  ];
  const sky = g('sky', ['<rect x="0" y="0" width="1600" height="1000" fill="url(#gSky)"/>']);
  const sun = g('sun', [
    '<circle cx="1050" cy="430" r="420" fill="#FFE9A0" opacity=".12"/>',
    '<circle cx="1050" cy="430" r="290" fill="#FFE9A0" opacity=".22"/>',
    '<circle cx="1050" cy="430" r="170" fill="url(#gSun)" stroke="#F2CF7A" stroke-width="4"/>',
  ]);
  const clouds = g('clouds', [
    ...[[120, 170, 460], [620, 250, 320], [1180, 130, 380], [60, 310, 280], [1270, 290, 260]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="30" rx="15" fill="#C4DDF0" opacity=".85"/><rect x="${x + w * 0.25}" y="${y - 16}" width="${w * 0.4}" height="30" rx="15" fill="#C4DDF0" opacity=".85"/>`),
  ]);
  const pyr = [];
  for (const [cx, s, base] of [[300, 1.0, 650], [560, 1.45, 654], [760, 0.7, 648]]) {
    const hw = 150 * s; const h = 150 * s;
    pyr.push(`<polygon points="${pts([[cx - hw, base], [cx + 10 * s, base - h], [cx + hw * 0.55, base]])}" fill="url(#gPyrL)"/>`);
    pyr.push(`<polygon points="${pts([[cx + 10 * s, base - h], [cx + hw, base], [cx + hw * 0.55, base]])}" fill="#B96F45"/>`);
  }
  pyr.push('<rect x="-20" y="644" width="1640" height="40" fill="#F0B070"/>');
  const pyramids = g('pyramids', pyr);

  const farD = g('far-dunes', [`<path d="${ridge((x) => 650 + Math.sin(x / 170) * 24 + Math.sin(x / 61 + 2) * 7, 920)}" fill="url(#gFarD)"/>`]);
  const midD = g('mid-dunes', [
    `<path d="${ridge(crestMid, 900, 30)}" fill="url(#gMidD)"/>`,
    `<path d="${ridge((x) => crestMid(x) + 70 + Math.sin(x / 120) * 30, 900, 30)}" fill="#C96C34" opacity=".45"/>`,
  ]);

  const camel = (x, y, s, rider) => {
    const c = '#4A2414';
    return `<g transform="translate(${f(x)} ${f(y)}) scale(${s})">` +
      `<polygon points="-30,-52 -33,6 -25,6 -20,-40" fill="${c}"/><polygon points="-18,-44 -16,4 -8,4 -8,-44" fill="${c}"/>` +
      `<polygon points="14,-44 14,4 22,4 22,-44" fill="${c}"/><polygon points="26,-50 34,6 42,6 36,-46" fill="${c}"/>` +
      `<ellipse cx="0" cy="-58" rx="46" ry="19" fill="${c}"/><ellipse cx="-8" cy="-80" rx="15" ry="16" fill="${c}"/>` +
      `<path d="M30,-66 Q50,-72 52,-100 L66,-98 Q70,-110 82,-106 Q92,-102 86,-94 L66,-90 Q62,-70 42,-48Z" fill="${c}"/>` +
      `<path d="M-44,-62 Q-60,-50 -56,-30" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>` +
      (rider ? `<rect x="-14" y="-78" width="28" height="8" rx="3" fill="#C2457A"/><ellipse cx="0" cy="-92" rx="9" ry="14" fill="#2B2F77"/><circle cx="0" cy="-112" r="8" fill="#2B2F77"/>` : '') +
      '</g>';
  };
  const cv = [];
  const xs = [330, 520, 700, 880, 1060];
  xs.forEach((x, i) => cv.push(camel(x, crestMid(x) + 8 - (i % 2) * 2, 0.85, i === 0 || i === 3)));
  const rope = xs.map((x) => `${x + 40},${f(crestMid(x) + 8 - 60)}`).join(' L');
  const caravan = g('caravan', [`<path d="M${rope}" fill="none" stroke="#4A2414" stroke-width="2" opacity=".7"/>`, ...cv]);

  const nearD = g('near-dune', [
    `<path d="${ridge((x) => 850 + Math.sin(x / 260 + 3) * 40 - (x - 800) * 0.05, 1000, 30)}" fill="url(#gNearD)"/>`,
    `<path d="${ridge((x) => 930 + Math.sin(x / 200) * 30 + (x - 800) * 0.03, 1000, 30)}" fill="#A44A22" opacity=".55"/>`,
    '<path d="M100,900 q100,-18 200,0 M500,940 q120,-20 240,0 M900,890 q100,-16 200,0 M1200,960 q120,-20 240,0" fill="none" stroke="#F0A060" stroke-width="4" stroke-linecap="round" opacity=".6"/>',
  ]);

  const cactus = (x, y, s) =>
    `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke-linecap="round" stroke-linejoin="round">` +
    '<path d="M0,0 V-170 M0,-70 H-44 V-120 M0,-100 H46 V-146" stroke="#2F7D4F" stroke-width="28"/>' +
    '<path d="M-6,-6 V-160 M-44,-76 V-114 M46,-106 V-140" stroke="#4FAE74" stroke-width="7" opacity=".7"/>' +
    '<circle cx="2" cy="-176" r="8" fill="#FF5C8A" stroke="none"/></g>';
  const cacti = g('cacti', [cactus(150, 930, 1.2), cactus(260, 960, 0.8), cactus(1450, 900, 1.0)]);

  const bd = (x, y, s) => `<path d="M${x},${y} q${12 * s},${-14 * s} ${28 * s},${-2 * s} q${16 * s},${-12 * s} ${30 * s},${4 * s}" fill="none" stroke="#3A2A3A" stroke-width="4" stroke-linecap="round"/>`;
  const birds = g('birds', [bd(240, 120, 1.3), bd(360, 190, 1), bd(1360, 400, 1.1), bd(1460, 330, 0.8), bd(700, 380, 0.7)]);

  const rocks = g('rocks', [
    '<path d="M1180,1000 C1190,930 1250,900 1330,910 C1390,918 1420,960 1430,1000Z" fill="#8A4B2D"/>',
    '<path d="M1210,960 C1230,930 1280,920 1320,928 C1270,934 1240,950 1230,980Z" fill="#B3714A" opacity=".8"/>',
    '<path d="M-10,1000 C0,950 60,930 120,940 C170,950 190,980 190,1000Z" fill="#7A3F25"/>',
    '<path d="M20,968 C40,950 80,945 110,950 C80,956 55,968 50,990Z" fill="#A55E3B" opacity=".8"/>',
    '<path d="M700,1000 C705,972 740,960 770,968 C790,974 800,990 800,1000Z" fill="#8A4B2D"/>',
  ]);

  return doc(defs, [sky, sun, clouds, pyramids, farD, midD, caravan, nearD, cacti, birds, rocks]);
}

fs.writeFileSync(path.join(OUT, 'night-city.svg'), nightCity());
fs.writeFileSync(path.join(OUT, 'under-the-sea.svg'), underSea());
fs.writeFileSync(path.join(OUT, 'desert-caravan.svg'), desert());

// ------------------------------------------------------------------ the real split as a project file
const PY = `
import sys, json, base64, io
from PIL import Image
P = sys.argv[1] + '/build/checks/SMOKE-pics/'
def png_url(im):
    b = io.BytesIO(); im.save(b, 'PNG', optimize=True); return 'data:image/png;base64,' + base64.b64encode(b.getvalue()).decode()
frame = Image.open(P + '01-generate.jpg').size
plate = open(P + '04-split-answer-04-plate.jpg', 'rb').read()
layers = [{'id': 'L-bg', 'name': 'Background', 'kind': 'background', 'visible': True, 'locked': True,
           'box': {'x': 0, 'y': 0, 'w': frame[0], 'h': frame[1]},
           'src': {'type': 'bitmap', 'dataURL': 'data:image/jpeg;base64,' + base64.b64encode(plate).decode()}, 't': {}}]
for i, (fn, name) in enumerate([('07-white-clouds', 'Clouds'), ('06-white-lighthouse', 'Lighthouse'), ('05-red-sailboat', 'Sailboat')]):
    im = Image.open(P + '04-split-answer-' + fn + '-transparent.png').convert('RGBA')
    bb = im.getchannel('A').point(lambda v: 255 if v >= 8 else 0).getbbox()
    x0, y0, x1, y1 = max(0, bb[0] - 1), max(0, bb[1] - 1), min(frame[0], bb[2] + 1), min(frame[1], bb[3] + 1)
    c = im.crop((x0, y0, x1, y1))
    layers.append({'id': 'L-%d' % (i + 1), 'name': name, 'kind': 'cutout', 'visible': True, 'locked': False,
                   'box': {'x': x0, 'y': y0, 'w': x1 - x0, 'h': y1 - y0},
                   'src': {'type': 'bitmap', 'dataURL': png_url(c)}, 't': {}})
proj = {'app': 'nb3-studio', 'version': 2, 'name': 'Lighthouse bay', 'frame': {'w': frame[0], 'h': frame[1]}, 'meta': {}, 'layers': layers}
open(sys.argv[2], 'w').write(json.dumps(proj, separators=(',', ':')))
open(sys.argv[3], 'wb').write(open(P + '01-generate.jpg', 'rb').read())
`;
execFileSync('python3', ['-I', '-c', PY, ROOT, path.join(OUT, 'lighthouse-layers.nb3.json'), path.join(OUT, 'lighthouse-flat.jpg')]);
for (const n of fs.readdirSync(OUT)) if (!fs.statSync(path.join(OUT, n)).isDirectory()) console.log(n, fs.statSync(path.join(OUT, n)).size);

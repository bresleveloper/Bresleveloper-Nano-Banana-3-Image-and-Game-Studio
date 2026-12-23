// S4 generator: writes nano-banana-studio/image-studio/demo/paper-theatre.svg (plain SVG 1.1, 13 layers)
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, '..', '..', 'nano-banana-studio', 'image-studio', 'demo', 'paper-theatre.svg');

// ---------- number / element helpers (every number ends up with at most one decimal) ----------
const R = (v) => { const x = Math.round(v * 10) / 10; return Object.is(x, -0) ? 0 : x; };
const N = (v) => String(R(v));
const XY = (x, y) => `${N(x)} ${N(y)}`;
const op = (o) => (o === undefined || o >= 1 ? '' : ` fill-opacity="${o}"`);
const rect = (x, y, w, h, fill, rx = 0, o) => `<rect x="${N(x)}" y="${N(y)}" width="${N(w)}" height="${N(h)}"${rx ? ` rx="${N(rx)}"` : ''} fill="${fill}"${op(o)}/>`;
const circ = (cx, cy, r, fill, o) => `<circle cx="${N(cx)}" cy="${N(cy)}" r="${N(r)}" fill="${fill}"${op(o)}/>`;
const ell = (cx, cy, rx, ry, fill, o) => `<ellipse cx="${N(cx)}" cy="${N(cy)}" rx="${N(rx)}" ry="${N(ry)}" fill="${fill}"${op(o)}/>`;
const path = (d, fill, o) => `<path d="${d}" fill="${fill}"${op(o)}/>`;
const poly = (pts, fill, o) => `<polygon points="${pts.map(([x, y]) => XY(x, y)).join(' ')}" fill="${fill}"${op(o)}/>`;
const grp = (id, kids, attrs = '') => `<g id="${id}"${attrs ? ' ' + attrs : ''}>\n  ${kids.filter(Boolean).join('\n  ')}\n</g>`;

function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// smooth open curve through points (Catmull-Rom -> cubic); returns only the C segments
function through(pts, k = 1 / 6) {
  let d = '';
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    d += `C${XY(p1[0] + (p2[0] - p0[0]) * k, p1[1] + (p2[1] - p0[1]) * k)} ${XY(p2[0] - (p3[0] - p1[0]) * k, p2[1] - (p3[1] - p1[1]) * k)} ${XY(p2[0], p2[1])}`;
  }
  return d;
}
// closed "land" shape: smooth top edge through pts, straight sides, flat bottom at yb
const land = (pts, yb, dy = 0) => {
  const p = pts.map(([x, y]) => [x, y + dy]);
  return `M${XY(p[0][0], yb)}L${XY(...p[0])}${through(p)}L${XY(p[p.length - 1][0], yb)}Z`;
};
function bez(P, t) { const u = 1 - t; return [0, 1].map((i) => u * u * u * P[0][i] + 3 * u * u * t * P[1][i] + 3 * u * t * t * P[2][i] + t * t * t * P[3][i]); }
function bezTan(P, t) { const u = 1 - t; return [0, 1].map((i) => 3 * u * u * (P[1][i] - P[0][i]) + 6 * u * t * (P[2][i] - P[1][i]) + 3 * t * t * (P[3][i] - P[2][i])); }

function shiftPath(d, ox, oy) {
  let i = 0;
  return d.replace(/([MLCQZ])|(-?\d*\.?\d+)/g, (m, cmd, num) => { if (cmd) { i = 0; return cmd; } const v = parseFloat(num) + (i % 2 === 0 ? ox : oy); i++; return (i > 1 ? ' ' : '') + N(v); });
}
const NIGHT = '#2B2140', NIGHT2 = '#1C1530', NIGHT3 = '#151022', LIT = '#FFE38A';

// ---------- P1 (14 Dec): every layer must also read alone on a pure white stage ----------
// mixHex: t = 0 gives colour a, t = 1 gives colour b (both #rrggbb)
const mixHex = (a, b, t) => {
  const ch = (h, i) => parseInt(h.slice(1 + 2 * i, 3 + 2 * i), 16);
  return '#' + [0, 1, 2].map((i) => Math.round(ch(a, i) + (ch(b, i) - ch(a, i)) * t).toString(16).padStart(2, '0')).join('').toUpperCase();
};
// The sun's rim. Right outside the disc the two halos have left 66% sky + 34% coral, and the sky is a straight
// violet -> coral run between y=450 and y=780, so a rim in exactly that colour cannot be seen on the flat picture,
// while on a white stage it draws the disc's edge (the disc's own top is almost white).
const SKY_VIOLET = '#7B4FA3', CORAL = '#F28C6B';
const sunRim = `<linearGradient id="gSunRim" gradientUnits="userSpaceOnUse" x1="0" y1="450" x2="0" y2="780"><stop offset="0" stop-color="${mixHex(SKY_VIOLET, CORAL, .34)}"/><stop offset="1" stop-color="${CORAL}"/></linearGradient>`;
// A faint streak on the water (the boat's reflection) is drawn at k times its opacity, in a colour pulled back toward
// the sea beneath it (gSea). Over the sea the pixel is the same one the plain streak gave; alone on white it shows.
const seaAt = (y) => mixHex('#3D5A9E', '#27306B', (y - 650) / 350);
const streak = (x, y, w, h, color, rx, a, k = 2) => rect(x, y, w, h, mixHex(seaAt(y + h / 2), color, 1 / k), rx, Math.round(a * k * 100) / 100);

// ---------- defs ----------
const defs = `<defs>
  <linearGradient id="gSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2B2F77"/><stop offset=".45" stop-color="#7B4FA3"/><stop offset=".78" stop-color="#F28C6B"/><stop offset="1" stop-color="#FFD9A0"/></linearGradient>
  <linearGradient id="gSun" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF3D6"/><stop offset=".6" stop-color="#FFE9B8"/><stop offset="1" stop-color="#FFD9A0"/></linearGradient>
  ${sunRim}
  <linearGradient id="gHillB" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8A64B0"/><stop offset="1" stop-color="#C08FC8"/></linearGradient>
  <linearGradient id="gHillF" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6A4C93"/><stop offset="1" stop-color="#8F66B2"/></linearGradient>
  <linearGradient id="gSea" gradientUnits="userSpaceOnUse" x1="0" y1="650" x2="0" y2="1000"><stop offset="0" stop-color="#3D5A9E"/><stop offset="1" stop-color="#27306B"/></linearGradient>
  <radialGradient id="gGlow" gradientUnits="userSpaceOnUse" cx="1080" cy="650" r="360"><stop offset="0" stop-color="#E58FA0" stop-opacity=".55"/><stop offset=".5" stop-color="#E58FA0" stop-opacity=".22"/><stop offset="1" stop-color="#B07BC0" stop-opacity="0"/></radialGradient>
  <linearGradient id="gSeaA" gradientUnits="userSpaceOnUse" x1="0" y1="760" x2="0" y2="1000"><stop offset="0" stop-color="#35509A"/><stop offset="1" stop-color="#202864"/></linearGradient>
  <linearGradient id="gSeaB" gradientUnits="userSpaceOnUse" x1="0" y1="805" x2="0" y2="1000"><stop offset="0" stop-color="#2D4590"/><stop offset="1" stop-color="#1B2259"/></linearGradient>
  <linearGradient id="gSeaC" gradientUnits="userSpaceOnUse" x1="0" y1="850" x2="0" y2="1000"><stop offset="0" stop-color="#263A80"/><stop offset="1" stop-color="#171C4E"/></linearGradient>
  <linearGradient id="gShade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4B2A78" stop-opacity="0"/><stop offset=".5" stop-color="#4B2A78" stop-opacity=".12"/><stop offset="1" stop-color="#4B2A78" stop-opacity=".55"/></linearGradient>
  <linearGradient id="gWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1C1530"/><stop offset="1" stop-color="#151022"/></linearGradient>
</defs>`;

// =====================================================================================
// 1 sky
function sky() {
  const o = [`<rect width="1600" height="1000" fill="url(#gSky)"/>`];
  const dots = [[60, 44, 2, .8], [620, 36, 2.6, .95], [790, 64, 3, 1], [905, 132, 1.4, .7], [1126, 108, 2, .85], [1244, 74, 2.6, .9], [1360, 140, 1.3, .7], [1548, 126, 2, .8], [1190, 200, 1.3, .65], [1422, 216, 2.4, .9], [880, 222, 1.5, .7], [28, 200, 1.4, .6], [740, 176, 1.3, .6], [1480, 168, 1.2, .6]];
  dots.forEach(([x, y, r, a]) => o.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="#FFF3E0" fill-opacity="${a}"/>`));
  const spark = (x, y, s, a) => `<path d="M${XY(x, y - s)}Q${XY(x, y)} ${XY(x + s, y)}Q${XY(x, y)} ${XY(x, y + s)}Q${XY(x, y)} ${XY(x - s, y)}Q${XY(x, y)} ${XY(x, y - s)}Z" fill="#FFF3E0" fill-opacity="${a}"/>`;
  o.push(spark(1010, 54, 8, .95), spark(1470, 58, 7, .9), spark(1300, 176, 5, .8));
  return grp('sky', o);
}

// 2 sun
function sun() {
  return grp('sun', [
    circ(1080, 610, 360, '#F28C6B', .12),
    circ(1080, 610, 260, '#F28C6B', .25),
    `<circle cx="1080" cy="610" r="150" fill="url(#gSun)" stroke="url(#gSunRim)" stroke-width="8" paint-order="stroke"/>`,
  ]);
}

// 3 clouds: capsule bands, underside lit by the low sun
function clouds() {
  const caps = [
    // band A, upper left (long)
    [140, 246, 560, 36, '#E58FA0'], [60, 290, 420, 26, '#F7B7A3'], [300, 322, 300, 18, '#E58FA0'],
    // band B, right
    [1020, 328, 470, 30, '#E58FA0'], [1170, 366, 390, 22, '#F7B7A3'], [930, 396, 290, 16, '#E58FA0'],
    // band C, crossing the top of the sun
    [790, 446, 480, 42, '#F7B7A3'], [630, 490, 330, 22, '#E58FA0'], [1150, 518, 190, 16, '#F7B7A3'],
  ];
  const o = [];
  caps.forEach(([x, y, w, h, c]) => { o.push(rect(x, y + 4, w, h, '#FFD9A0', h / 2, .85)); o.push(rect(x, y, w, h, c, h / 2)); });
  return grp('clouds', o);
}

// 4 far hills + lighthouse
function farHills() {
  const ridgeB = [[-4, 588], [70, 566], [170, 552], [270, 562], [370, 584], [470, 602], [580, 610], [700, 618], [820, 630], [900, 644]];
  const ridgeF = [[-4, 616], [60, 598], [150, 588], [240, 594], [330, 610], [440, 622], [560, 616], [680, 624], [800, 632], [920, 636], [1040, 634], [1160, 626], [1260, 606], [1330, 584], [1385, 574], [1440, 580], [1520, 596], [1604, 606]];
  const lh = [
    circ(1385, 527, 9, LIT, .22),
    poly([[1377.5, 586], [1392.5, 586], [1389.5, 536], [1380.5, 536]], '#EBDDBA'),
    poly([[1379.1, 560], [1390.9, 560], [1390.3, 550], [1379.7, 550]], '#F28C6B'),
    rect(1376, 531, 18, 5, NIGHT, 1.5),
    rect(1380, 522, 10, 10, NIGHT, 3),
    circ(1385, 527, 3.3, LIT),
    poly([[1378.5, 522], [1385, 514], [1391.5, 522]], NIGHT),
  ];
  const ridgeY = (pts, x) => { for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1]; if (x >= x0 && x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0); } return pts[pts.length - 1][1]; };
  const cypress = (pts, x, h, w, c) => { const y = ridgeY(pts, x) + 4; return path(`M${XY(x - w, y)}Q${XY(x - w * 1.1, y - h * .5)} ${XY(x, y - h)}Q${XY(x + w * 1.1, y - h * .5)} ${XY(x + w, y)}Z`, c); };
  // paper-edge rim: a thin lit ribbon along the top of each ridge, drawn under the body so no hairline shows
  const ribbon = (pts, taper = 0) => {
    const top = pts, bot = pts.map(([x, y], i) => [x, y + 3.6 * (taper ? Math.min(1, i / taper) : 1)]);
    return `M${XY(...top[0])}${through(top)}L${XY(...bot[bot.length - 1])}${through([...bot].reverse())}Z`;
  };
  return grp('far-hills', [
    path(ribbon(ridgeB), '#F7B7A3', .8),
    path(land(ridgeB, 703, 3), 'url(#gHillB)'),
    cypress(ridgeB, 62, 30, 5, '#5B4088'), cypress(ridgeB, 84, 40, 6, '#5B4088'), cypress(ridgeB, 104, 26, 4.5, '#5B4088'),
    ...lh,
    path(ribbon(ridgeF.filter((p) => p[0] >= 880), 2), '#F7B7A3', .8),
    path(land(ridgeF, 703, 3), 'url(#gHillF)'),
    cypress(ridgeF, 1426, 30, 5, '#4B3274'), cypress(ridgeF, 1446, 38, 6, '#4B3274'), cypress(ridgeF, 1466, 24, 4.5, '#4B3274'),
  ]);
}

// 5 sea
function wavy(y, amps, x0 = -4, x1 = 1604) {
  const n = amps.length, pts = [];
  for (let i = 0; i < n; i++) pts.push([x0 + (x1 - x0) * i / (n - 1), y + amps[i]]);
  return pts;
}
function sea() {
  const o = [
    rect(0, 650, 1600, 350, 'url(#gSea)'),
    path('M730 650A350 350 0 0 0 1430 650Z', 'url(#gGlow)'),
  ];
  // sun glitter: rounded bars, widening toward the viewer
  const streaks = [[1072, 662, 60, .8], [1064, 680, 86, .8], [1052, 699, 116, .75], [1030, 718, 150, .68], [1012, 738, 186, .6], [990, 756, 220, .5]];
  streaks.forEach(([cx, y, w, a]) => o.push(rect(cx - w / 2, y, w, 7, '#FFD9A0', 3.5, a)));
  // quiet ripples on the open water
  [[70, 688, 120], [262, 708, 70], [650, 690, 110], [790, 716, 150], [130, 738, 170], [338, 744, 96], [706, 754, 124]].forEach(([x, y, w]) => o.push(rect(x, y, w, 4, '#7F9BD6', 2, .3)));
  // paper wave strips, nearer = darker; a lighter copy shows as the cut edge
  const A = wavy(764, [2, -4, 4, -2, 5, -3, 3, -4, 4, -2, 2]);
  const B = wavy(810, [-3, 4, -2, 5, -4, 3, -3, 5, -2, 3, -3]);
  const C = wavy(858, [3, -3, 4, -4, 3, -2, 4, -3, 2, -4, 3]);
  o.push(path(land(A, 1004, -3), '#6485CC', .75), path(land(A, 1004), 'url(#gSeaA)'));
  o.push(path(land(B, 1004, -3), '#5273BA', .7), path(land(B, 1004), 'url(#gSeaB)'));
  o.push(path(land(C, 1004, -3), '#3F5AA2', .65), path(land(C, 1004), 'url(#gSeaC)'));
  return grp('sea', o);
}

// 6 boat
function boat() {
  const ox = 520, oy = 704, P = (d) => shiftPath(d, ox, oy);
  const k = [
    // reflection first (the three light streaks come out of streak(): same pixels over the sea, visible on white)
    rect(ox - 40, oy + 13, 82, 5, NIGHT2, 2.5, .3),
    streak(ox - 34, oy + 21, 68, 4.5, '#FFE9B8', 2.2, .22),
    streak(ox - 24, oy + 29, 48, 4, '#FFE9B8', 2, .17),
    streak(ox - 14, oy + 36, 28, 3.5, '#F6C58B', 1.8, .15),
    // sails (the main one is a shade deeper than the sun cream #FFE9B8, which is too pale on white)
    path(P('M4 -118C14 -86 36 -50 54 -22L4 -22Z'), '#FCDA9E'),
    path(P('M-4 -108C-12 -78 -30 -48 -50 -22L-4 -22Z'), '#F6C58B'),
    rect(ox - 1.6, oy - 122, 3.2, 112, NIGHT2),
    rect(ox + 2, oy - 24, 54, 3, NIGHT2, 1.5),
    poly([[ox + 1.6, oy - 123], [ox + 19, oy - 118], [ox + 1.6, oy - 112]], '#FFD23F'),
    // hull
    path(P('M-56 -16C-20 -9 20 -9 58 -20L50 -4C28 8 -22 10 -42 2Z'), NIGHT2),
    rect(ox - 30, oy - 8, 56, 2.2, '#F28C6B', 1.1, .7),
  ];
  return grp('boat', k);
}

// 7 town
const win = (x, y, w, h, lit, arch) => {
  const f = lit ? LIT : NIGHT;
  const out = [];
  if (lit) out.push(arch ? path(`M${XY(x - 3, y + h + 3)}V${N(y + w / 2)}A${N(w / 2 + 3)} ${N(w / 2 + 3)} 0 0 1 ${XY(x + w + 3, y + w / 2)}V${N(y + h + 3)}Z`, LIT, .2) : rect(x - 3, y - 3, w + 6, h + 6, LIT, 5, .2));
  if (arch) { const r = w / 2; out.push(path(`M${XY(x, y + h)}V${N(y + r)}A${N(r)} ${N(r)} 0 0 1 ${XY(x + w, y + r)}V${N(y + h)}Z`, f)); }
  else out.push(rect(x, y, w, h, f, Math.min(4, w / 2.4)));
  return out;
};
// pattern rows: '1' lit, '0' dark, '.' none; upper-case A/a = arched lit/dark
function grid(xs, ys, w, h, rows) {
  const out = [];
  rows.forEach((row, ri) => [...row].forEach((c, ci) => {
    if (c === '.') return;
    out.push(...win(xs[ci], ys[ri], w, h, c === '1' || c === 'A', c === 'A' || c === 'a'));
  }));
  return out;
}
function block(x0, x1, top, color, base = 820) {
  return [rect(x0, top, x1 - x0, base - top, color), rect(x0, top, x1 - x0, base - top, 'url(#gShade)'), rect(x0 - 3, top - 2, x1 - x0 + 6, 7, '#FFE9B8', 2, .8)];
}
function town() {
  const o = [];
  // T1 cream, left of the alley
  o.push(...block(936, 1004, 676, '#F2E8CF'), ...grid([950, 977], [702, 744], 13, 21, ['01', '00']));
  o.push(path(`M${XY(960, 820)}V${N(796)}A11 11 0 0 1 ${XY(982, 796)}V${N(820)}Z`, NIGHT));
  // T2 rose
  o.push(...block(1114, 1198, 652, '#D98880'), ...grid([1125, 1150, 1175], [668, 698], 13, 21, ['101', '010']));
  o.push(rect(1126, 634, 28, 18, '#C06F68', 2));
  // T3 ochre with the teal dome
  o.push(...block(1198, 1296, 664, '#E9C46A'), ...grid([1216, 1263], [694, 742], 15, 28, ['Aa', 'aA']));
  o.push(rect(1216, 640, 58 + 4, 24, '#F2E8CF', 2), rect(1216, 640, 62, 24, 'url(#gShade)'));
  o.push(rect(1216, 655, 62, 4, '#F28C6B'));
  [1231, 1247, 1263].forEach((x) => o.push(circ(x, 647, 3, LIT)));
  o.push(path('M1213 640A34 34 0 0 1 1281 640Z', '#2A9D8F'), path('M1247 606A34 34 0 0 1 1281 640L1247 640Z', '#1F6F5C', .6));
  o.push(rect(1246, 586, 2.4, 20, NIGHT), circ(1247.2, 584, 3.6, '#FFD23F'));
  // T4 terracotta
  o.push(...block(1296, 1370, 616, '#E76F51'), ...grid([1311, 1345], [642, 684, 726, 768], 13, 21, ['01', '10', '01', '1.']));
  o.push(rect(1308, 598, 28, 18, '#C95A40', 2), rect(1352, 598, 9, 18, '#C95A40', 1.5));
  // T5 sand, the low one under the lighthouse
  o.push(...block(1370, 1452, 680, '#F4A261'), ...grid([1388, 1422], [706], 13, 21, ['10']));
  o.push(path(`M${XY(1398, 820)}V${N(792)}A11 11 0 0 1 ${XY(1420, 792)}V${N(820)}Z`, NIGHT));
  // tower: cream shaft, sand belfry with arched openings, terracotta roof (apex 330 above the base line)
  o.push(rect(1452, 576, 78, 244, '#F2E8CF'), rect(1452, 576, 78, 244, 'url(#gShade)'));
  o.push(rect(1446, 570, 90, 9, '#FFD9A0', 2));
  o.push(rect(1464, 528, 54, 44, '#F4A261'), rect(1464, 528, 54, 44, 'url(#gShade)'));
  o.push(...win(1471, 538, 14, 30, true, true), ...win(1497, 538, 14, 30, false, true));
  o.push(poly([[1457, 530], [1491, 490], [1525, 530]], '#E76F51'), poly([[1491, 490], [1525, 530], [1491, 530]], '#C95A40'));
  o.push(rect(1490, 472, 2, 20, NIGHT), circ(1491, 470, 3.6, '#FFD23F'));
  o.push(...win(1484, 606, 14, 28, true, true), ...win(1484, 656, 14, 28, false, true), ...win(1484, 706, 14, 28, true, true));
  // T7 rose, right edge
  o.push(...block(1530, 1600, 600, '#D98880'), ...grid([1545, 1572], [626, 668, 710, 752], 13, 21, ['10', '01', '11', '00']));
  // quay: dark strip under the houses
  o.push(rect(900, 820, 704, 44, NIGHT2), rect(900, 820, 704, 4, '#3A2C58', 0, .85));
  o.push(rect(1034, 806, 8, 15, NIGHT, 3), rect(1086, 806, 8, 15, NIGHT, 3));
  return grp('town', o);
}

// 8 palms
// one palm frond = ONE closed leaf shape: smooth convex back, combed (sawtooth) underside, pointed at both ends
function frond(bx, by, len, a0, a1, W, o = {}) {
  const n = o.n ?? Math.max(7, Math.round(len / 18)), bend = o.bend ?? 1.35, cl = [], ang = [];
  const r = rng(Math.round(len * 7 + a0));
  let x = bx, y = by;
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = (a0 + (a1 - a0) * Math.pow(t, bend)) * Math.PI / 180;
    cl.push([x, y]); ang.push(a);
    x += Math.cos(a) * len / n; y += Math.sin(a) * len / n;
  }
  const sgn = Math.sign(a1 - a0) || 1, back = [], teeth = [];
  const prof = (t) => Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.85);
  for (let i = 0; i <= n; i++) {
    const t = i / n, [px, py] = cl[i], a = ang[i], nx = -Math.sin(a), ny = Math.cos(a);
    back.push([px - sgn * nx * W * 0.5 * prof(t), py - sgn * ny * W * 0.5 * prof(t)]);
    if (i > 0 && i < n) {
      const tx = Math.cos(a), ty = Math.sin(a), step = len / n, k = 0.85 + r() * 0.3;
      // notch near the midrib, then the leaflet tip a little further out and forward
      teeth.push([px + sgn * nx * W * 0.22 * prof(t), py + sgn * ny * W * 0.22 * prof(t)]);
      teeth.push([px + sgn * nx * W * k * prof(t) + tx * step * 0.7, py + sgn * ny * W * k * prof(t) + ty * step * 0.7]);
    }
  }
  back[0] = cl[0]; back[n] = cl[n];
  const underside = teeth.reverse().map(([px, py]) => `L${XY(px, py)}`).join('');
  return `M${XY(...cl[0])}${through(back)}${underside}Z`;
}
function trunk(P, hBase, hTop, flare, color) {
  const n = 10, L = [], Rr = [], C = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, [x, y] = bez(P, t); let [tx, ty] = bezTan(P, t); const m = Math.hypot(tx, ty); tx /= m; ty /= m;
    const h = hTop + (hBase - hTop) * Math.pow(1 - t, flare);
    L.push([x + ty * h, y - tx * h]); Rr.push([x - ty * h, y + tx * h]); C.push({ x, y, tx, ty, h, t });
  }
  const d = `M${XY(...L[0])}${through(L)}L${XY(...Rr[n])}${through([...Rr].reverse())}Z`;
  return { shape: path(d, color), C, P };
}
function rings(P, h0, h1, flare, from, to, step, color) {
  const out = [];
  for (let t = from; t <= to; t += step) {
    const [x, y] = bez(P, t); let [tx, ty] = bezTan(P, t); const m = Math.hypot(tx, ty); tx /= m; ty /= m;
    const h = h1 + (h0 - h1) * Math.pow(1 - t, flare) - 0.5;
    const a = [x + ty * h, y - tx * h], b = [x - ty * h, y + tx * h];
    const cy = (a[1] + b[1]) / 2, cx = (a[0] + b[0]) / 2;
    out.push(path(`M${XY(...a)}Q${XY(cx, cy + 5)} ${XY(...b)}Q${XY(cx, cy + 1.5)} ${XY(...a)}Z`, color, .7));
  }
  return out;
}
function palms() {
  const o = [];
  const DK = '#1F6F5C', LG = '#2A9D8F';
  // tall palm
  const P1 = [[244, 884], [224, 700], [268, 520], [312, 352]];
  const t1 = trunk(P1, 22, 9, 1.9, NIGHT);
  o.push(t1.shape, ...rings(P1, 22, 9, 1.9, 0.08, 0.93, 0.05, '#4A3A6E'));
  const cx = 312, cy = 350;
  // [length, start angle, end angle, width, green, bend]  (back fronds first)
  const fr1 = [
    [196, 258, 204, 22, DK, 1.3], [104, -84, -58, 15, LG, 1.3], [214, 198, 106, 26, DK, 1.4], [212, -54, 30, 26, DK, 1.35],
    [224, 230, 146, 26, LG, 1.35], [236, -24, 62, 26, LG, 1.35], [198, 8, 88, 24, DK, 1.4],
  ];
  [circ(cx - 8, cy + 9, 7.5, NIGHT3), circ(cx + 6, cy + 11, 7.5, NIGHT3), circ(cx - 1, cy + 19, 7.5, NIGHT3)].forEach((e) => o.push(e));
  fr1.forEach(([len, a0, a1, W, c, b]) => o.push(path(frond(cx, cy, len, a0, a1, W, { bend: b }), c)));
  // small palm in front of the town's left edge
  const P2 = [[906, 884], [934, 790], [868, 704], [886, 616]];
  const t2 = trunk(P2, 13, 6, 1.9, NIGHT);
  o.push(t2.shape, ...rings(P2, 13, 6, 1.9, 0.1, 0.92, 0.07, '#4A3A6E'));
  const sx = 886, sy = 614;
  [circ(sx - 5, sy + 6, 5.5, NIGHT3), circ(sx + 4, sy + 8, 5.5, NIGHT3)].forEach((e) => o.push(e));
  const fr2 = [
    [92, 255, 212, 14, DK, 1.3], [60, -84, -60, 10, LG, 1.3], [122, 198, 112, 17, DK, 1.4], [124, -52, 20, 17, DK, 1.35],
    [128, 228, 152, 17, LG, 1.35], [138, -24, 58, 17, LG, 1.35], [112, 6, 82, 15, DK, 1.4],
  ];
  fr2.forEach(([len, a0, a1, W, c, b]) => o.push(path(frond(sx, sy, len, a0, a1, W, { bend: b, n: Math.round(len / 18) }), c)));
  return grp('palms', o);
}

// 9 wall
function wall() {
  const top = wavy(842, [4, -2, 5, 0, -4, 2, 6, -1, -5, 1, 4, -3, 2, 3], -4, 1604);
  const o = [path(land(top, 1004), '#3A2D60'), path(land(top, 1004, 9), 'url(#gWall)')];
  // three courses of stone: lighter joints, vertical joints staggered course by course
  const J = '#3A2D63';
  [896, 940].forEach((y) => o.push(rect(-4, y, 1608, 3, J, 1.5, .75)));
  const r = rng(11);
  [[857, 896, 0], [899, 940, 1], [943, 1004, 0]].forEach(([y0, y1, off]) => {
    let x = -20 + (off ? 105 : 0) + r() * 30;
    while (x < 1610) { if (x > 0) o.push(rect(x, y0, 3, y1 - y0, J, 1.5, .75)); x += 170 + r() * 90; }
  });
  return grp('wall', o);
}

// 10 bougainvillea
const PINK = ['#C2185B', '#E63973', '#FF5C8A'], LIGHTER = ['#E63973', '#FF5C8A', '#FF8FB0'];
const clampX = (x, rad) => Math.min(1603 - rad, Math.max(-3 + rad, x));
const leafRel = (x, y, len, ang, w) => {
  const dx = Math.cos(ang) * len, dy = Math.sin(ang) * len, nx = -Math.sin(ang) * w, ny = Math.cos(ang) * w;
  return `<path d="M${XY(x, y)}q${XY(dx / 2 + nx, dy / 2 + ny)} ${XY(dx, dy)}q${XY(-dx / 2 - nx, -dy / 2 - ny)} ${XY(-dx, -dy)}z"/>`;
};
const G = (attrs, kids) => (kids.length ? `<g ${attrs}>\n    ${kids.join('\n    ')}\n  </g>` : '');
function vines(stems, seed) {
  const r = rng(seed), stemEls = [], dk = [], lt = [], base = [[], [], []], hi = [[], [], []];
  const blooms = [];
  stems.forEach((S) => {
    stemEls.push(`<path d="M${XY(...S.P[0])}C${XY(...S.P[1])} ${XY(...S.P[2])} ${XY(...S.P[3])}" stroke-width="${S.w}"/>`);
    for (let i = 0; i < S.leaves; i++) {
      const [x, y] = bez(S.P, r()), a = r() * Math.PI * 2, len = 22 + r() * 16, w = 9 + r() * 3;
      const lx = x + (r() - .5) * S.spread * 1.4, ly = y + (r() - .5) * S.spread * 1.4, ex = lx + Math.cos(a) * len, ey = ly + Math.sin(a) * len;
      const pick = r() < .55;
      if (lx < -2 || lx > 1602 || ex < -2 || ex > 1602 || ey > 1002 || ly > 1002) continue;
      (pick ? dk : lt).push(leafRel(lx, ly, len, a, w));
    }
    for (let i = 0; i < S.blooms; i++) {
      const t = Math.pow(r(), 0.85), [x, y] = bez(S.P, t), [tx, ty] = bezTan(S.P, t), m = Math.hypot(tx, ty);
      const off = (r() + r() - 1) * S.spread, u2 = r(), rad = u2 < .22 ? 5 + r() * 3 : u2 < .8 ? 9 + r() * 4 : 14 + r() * 5, u = r();
      blooms.push({ x: clampX(x + (ty / m) * off, rad), y: Math.min(1003 - rad, y - (tx / m) * off), rad, c: u < .3 ? 0 : u < .72 ? 1 : 2 });
    }
  });
  blooms.sort((a, b) => a.y - b.y);
  blooms.forEach(({ x, y, rad, c }) => {
    base[c].push(`<circle cx="${N(x)}" cy="${N(y)}" r="${N(rad)}"/>`);
    hi[c].push(`<circle cx="${N(x - rad * .18)}" cy="${N(y - rad * .2)}" r="${N(rad * .52)}"/>`);
  });
  const out = [G('fill="none" stroke="#1F6F5C" stroke-linecap="round"', stemEls), G('fill="#1F6F5C"', dk), G('fill="#2A9D8F"', lt)];
  [0, 1, 2].forEach((c) => out.push(G(`fill="${PINK[c]}"`, base[c]), G(`fill="${LIGHTER[c]}"`, hi[c])));
  return out;
}
function bougainvillea() {
  const left = [
    { P: [[0, 786], [60, 770], [150, 790], [236, 836]], w: 6, leaves: 14, blooms: 21, spread: 20 },
    { P: [[0, 870], [50, 846], [130, 880], [170, 950]], w: 5, leaves: 12, blooms: 18, spread: 20 },
    { P: [[100, 812], [180, 850], [250, 870], [292, 928]], w: 4.5, leaves: 10, blooms: 12, spread: 18 },
    { P: [[0, 960], [60, 940], [110, 960], [150, 1000]], w: 4, leaves: 6, blooms: 8, spread: 18 },
  ];
  const right = [
    { P: [[1600, 792], [1540, 776], [1450, 800], [1380, 846]], w: 6, leaves: 14, blooms: 22, spread: 20 },
    { P: [[1600, 880], [1550, 856], [1490, 890], [1450, 956]], w: 5, leaves: 12, blooms: 18, spread: 20 },
    { P: [[1500, 812], [1430, 852], [1370, 872], [1330, 930]], w: 4.5, leaves: 10, blooms: 12, spread: 18 },
    { P: [[1600, 962], [1540, 942], [1490, 962], [1450, 1000]], w: 4, leaves: 6, blooms: 8, spread: 18 },
  ];
  return grp('bougainvillea', [...vines(left, 3), ...vines(right, 8)]);
}

// 11 cat
function cat() {
  const C = '#0E0A16', RIM = '#F28C6B';
  const shapes = (c, ox, oy) => [
    `<path d="${shiftPath('M24 -8C54 -4 68 -22 58 -40C54 -47 45 -45 45 -38', ox, oy)}" fill="none" stroke="${c}" stroke-width="8" stroke-linecap="round"/>`,
    path(shiftPath('M-44 0L30 0C42 -10 42 -34 30 -52C22 -66 8 -76 -6 -82L-14 -70C-30 -66 -38 -56 -36 -40C-36 -26 -36 -12 -38 -4Z', ox, oy), c),
    ell(ox - 26, oy - 86, 21, 17.5, c),
    poly([[ox - 38, oy - 96], [ox - 43, oy - 123], [ox - 21, oy - 103]], c), poly([[ox - 19, oy - 103], [ox - 6, oy - 123], [ox - 3, oy - 95]], c),
  ];
  return grp('cat', [
    `<g opacity=".75">\n    ${shapes(RIM, 1180, 846).join('\n    ')}\n  </g>`,
    ...shapes(C, 1182, 847.2),
    circ(1182 - 35, 847.2 - 88, 2.8, '#FFD23F'),
  ]);
}

// 12 birds
function birds() {
  const gull = (x, y, s, rot) => {
    const pts = [[-s, .05 * s], [-s / 2, -.72 * s], [0, .1 * s], [s / 2, -.72 * s], [s, .05 * s]].map(([px, py]) => {
      const c = Math.cos(rot), sn = Math.sin(rot); return [x + px * c - py * sn, y + px * sn + py * c];
    });
    const [a, c1, m, c2, b] = pts;
    return `<path d="M${XY(...a)}Q${XY(...c1)} ${XY(...m)}Q${XY(...c2)} ${XY(...b)}" fill="none" stroke="${NIGHT}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`;
  };
  return grp('birds', [gull(112, 214, 14, -.08), gull(630, 318, 30, -.1), gull(718, 366, 20, .08), gull(790, 402, 24, .1), gull(888, 326, 14, -.05)]);
}

// 13 title: the outline is the sky's own top indigo (#2B2F77), so on the flat picture it melts into the sky behind the
// letters, and on a white stage it carries the cream letters (paint-order puts the stroke under the fill)
const title = `<text id="title" x="80" y="130" font-family="Segoe UI, Arial, sans-serif" font-size="64" font-weight="700" fill="#FFF3E0" stroke="#2B2F77" stroke-width="10" stroke-linejoin="round" paint-order="stroke">Dusk, layer by layer</text>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="1600" height="1000">
${defs}
<!-- 1 sky: full frame, opaque -->
${sky()}
<!-- 2 sun: whole disc and halos; hills and sea hide its lower half -->
${sun()}
<!-- 3 clouds: capsule bands, one across the top of the sun -->
${clouds()}
<!-- 4 far-hills: two ridges, lighthouse, runs down to y=700 under the sea -->
${farHills()}
<!-- 5 sea: from y=650, glow, sun glitter, paper wave strips -->
${sea()}
<!-- 6 boat -->
${boat()}
<!-- 7 town: seven houses, alley for the glitter, quay -->
${town()}
<!-- 8 palms: tall one left, small one over the town's left edge -->
${palms()}
<!-- 9 wall -->
${wall()}
<!-- 10 bougainvillea -->
${bougainvillea()}
<!-- 11 cat -->
${cat()}
<!-- 12 birds -->
${birds()}
<!-- 13 title: live text -->
${title}
</svg>
`;
writeFileSync(OUT, svg);
const bytes = Buffer.byteLength(svg);
const ids = [...svg.matchAll(/^<(?:g|text) id="([^"]+)"/gm)].map((m) => m[1]);
console.log('bytes', bytes, 'ids', ids.length, ids.join(' '));
const bad = [...svg.matchAll(/\d+\.\d{2,}/g)].map((m) => m[0]);
console.log('numbers with 2+ decimals:', bad.length, bad.slice(0, 8).join(' '));

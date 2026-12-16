// QA-A dig 1: "all parts seen whole". Documents of n layers in five shapes, five stretches, fourteen orientations,
// four window sizes. Measured from the stage's own debugState() (pane corners in canvas px), no pixels guessed.
//   node QA-A-geom.mjs [windowIndex ...]      (default: all four windows)
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHAPES, resize, OVER_STAGE, round, writeFileSync, join, ASSETS } from './QA-A-lib.mjs';

const WINDOWS = [[1024, 700], [1280, 720], [1440, 900], [1536, 730], [1920, 1080]];
const COUNTS = [1, 2, 3, 5, 8, 13, 20, 40];
const STRETCHES = [0, 0.3, 0.6, 0.8, 1];
const VIEWS = [
  ['front', 0, 0, 0], ['threeQuarter', -14, -38, 0], ['right', 0, -90, 0], ['top', -90, 0, 0], ['back', 0, 180, 0], ['left', 0, 90, 0], ['bottom', 90, 0, 0],
  ['arb1', 30, 45, 10], ['arb2', -60, 120, -30], ['arb3', 80, -80, 45], ['arb4', 170, 10, -100], ['arb5', -25, 200, 60], ['arb6', 10, -10, 5], ['arb7', 45, 45, 45],
];
const pick = process.argv.slice(2).map(Number).filter((n) => Number.isInteger(n));
const windows = pick.length ? pick.map((i) => WINDOWS[i]) : WINDOWS;

// in-page: measure the current state without drawing
const MEASURE = `(() => {
  const over = ${OVER_STAGE};
  const { stage } = window.__nb3;
  const d = stage.debugState();
  const cr = stage.canvas.getBoundingClientRect();
  const W = d.size.w, H = d.size.h;
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
  const clip = (subj, rect) => { // subject polygon against an axis-aligned rect (Sutherland-Hodgman)
    let out = subj;
    const edges = [
      (p) => p.x >= rect.x0, (p) => p.x <= rect.x1, (p) => p.y >= rect.y0, (p) => p.y <= rect.y1,
    ];
    const cut = [
      (a, b) => { const t = (rect.x0 - a.x) / (b.x - a.x); return { x: rect.x0, y: a.y + t * (b.y - a.y) }; },
      (a, b) => { const t = (rect.x1 - a.x) / (b.x - a.x); return { x: rect.x1, y: a.y + t * (b.y - a.y) }; },
      (a, b) => { const t = (rect.y0 - a.y) / (b.y - a.y); return { x: a.x + t * (b.x - a.x), y: rect.y0 }; },
      (a, b) => { const t = (rect.y1 - a.y) / (b.y - a.y); return { x: a.x + t * (b.x - a.x), y: rect.y1 }; },
    ];
    for (let e = 0; e < 4 && out.length; e++) {
      const inp = out; out = [];
      for (let i = 0; i < inp.length; i++) {
        const p = inp[i], q = inp[(i + 1) % inp.length];
        const pi = edges[e](p), qi = edges[e](q);
        if (qi) { if (!pi) out.push(cut[e](p, q)); out.push(q); } else if (pi) out.push(cut[e](p, q));
      }
    }
    return out;
  };
  const floats = over.permanent.map((e) => ({ id: e.id, x0: e.x - cr.x, y0: e.y - cr.y, x1: e.r - cr.x, y1: e.b - cr.y }));
  const vis = d.sheets.filter((s) => s.visible && s.corners);
  let bad = 0, overshoot = 0, minArea = Infinity, minShort = Infinity, minLong = Infinity, tiny = 0;
  const hits = new Set();
  let worstHit = 0;
  const polys = [];
  for (const s of vis) {
    const c = s.corners;
    if (c.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.behind)) { bad++; polys.push(null); continue; }
    polys.push(c);
    for (const p of c) {
      overshoot = Math.max(overshoot, -p.x, p.x - W, -p.y, p.y - H);
    }
    const a = area(c);
    const e1 = Math.hypot(c[1].x - c[0].x, c[1].y - c[0].y), e2 = Math.hypot(c[3].x - c[0].x, c[3].y - c[0].y);
    const e3 = Math.hypot(c[2].x - c[3].x, c[2].y - c[3].y), e4 = Math.hypot(c[2].x - c[1].x, c[2].y - c[1].y);
    minArea = Math.min(minArea, a);
    minShort = Math.min(minShort, Math.min(e1, e2, e3, e4));
    minLong = Math.min(minLong, Math.max(e1, e2, e3, e4));
    if (a < 25) tiny++;
    for (const f of floats) {
      const fa = clip(c, f);
      const ar = fa.length >= 3 ? area(fa) : 0;
      if (ar > 1) { hits.add(f.id); worstHit = Math.max(worstHit, ar); }
    }
  }
  // overlap between sheets (polygon vs polygon through the rect clip is not general: use the pairwise convex clip)
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const convexClip = (subject, clipPoly) => {
    const orient = Math.sign(cross(clipPoly[0], clipPoly[1], clipPoly[2])) || 1;
    let out = subject.slice();
    for (let i = 0; i < clipPoly.length && out.length; i++) {
      const a = clipPoly[i], b = clipPoly[(i + 1) % clipPoly.length];
      const input = out; out = [];
      const inside = (p) => orient * cross(a, b, p) >= -1e-9;
      const meet = (p, q) => {
        const A1 = b.y - a.y, B1 = a.x - b.x, C1 = A1 * a.x + B1 * a.y;
        const A2 = q.y - p.y, B2 = p.x - q.x, C2 = A2 * p.x + B2 * p.y;
        const det = A1 * B2 - A2 * B1;
        return { x: (B2 * C1 - B1 * C2) / det, y: (A1 * C2 - A2 * C1) / det };
      };
      for (let k = 0; k < input.length; k++) {
        const p = input[k], q = input[(k + 1) % input.length];
        if (inside(q)) { if (!inside(p)) out.push(meet(p, q)); out.push(q); } else if (inside(p)) out.push(meet(p, q));
      }
    }
    return out;
  };
  let maxOverlapPct = 0, overlapPairs = 0;
  if (d.stretch >= 0.79) {
    for (let a = 0; a < polys.length; a++) for (let b = a + 1; b < polys.length; b++) {
      if (!polys[a] || !polys[b]) continue;
      const ar = (() => { const p = convexClip(polys[a], polys[b]); return p.length >= 3 ? area(p) : 0; })();
      if (ar > 1) { overlapPairs++; maxOverlapPct = Math.max(maxOverlapPct, (ar / Math.max(1, Math.min(area(polys[a]), area(polys[b])))) * 100); }
    }
  }
  // glide state: current position against target
  let lag = 0;
  for (const s of d.sheets) if (s.visible) lag = Math.max(lag, Math.hypot(s.pos[0] - s.target[0], s.pos[1] - s.target[1], s.pos[2] - s.target[2]));
  // tags
  let tagsOut = 0, tagsOnFloat = 0, tagsShown = 0;
  for (const t of document.querySelectorAll('#labels > *')) {
    const cs = getComputedStyle(t);
    if (cs.display === 'none' || Number(cs.opacity) < 0.05 || cs.visibility === 'hidden') continue;
    tagsShown++;
    const r = t.getBoundingClientRect();
    if (r.left < cr.left - 0.5 || r.top < cr.top - 0.5 || r.right > cr.right + 0.5 || r.bottom > cr.bottom + 0.5) tagsOut++;
    for (const f of over.permanent) if (r.left < f.r && r.right > f.x && r.top < f.b && r.bottom > f.y) { tagsOnFloat++; break; }
  }
  return {
    n: vis.length, bad, overshoot: Math.round(overshoot * 10) / 10, hits: [...hits], worstHit: Math.round(worstHit),
    minArea: Math.round(minArea), minShort: Math.round(minShort * 10) / 10, minLong: Math.round(minLong * 10) / 10, tiny,
    maxOverlapPct: Math.round(maxOverlapPct * 10) / 10, overlapPairs, lag: Math.round(lag * 1e5) / 1e5,
    stage: { w: W, h: H }, insets: d.insets, rot: d.rot, tagsShown, tagsOut, tagsOnFloat,
  };
})()`;

openOut('geom' + (pick.length ? '-' + pick.join('') : ''));
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&zoom=1' }); // zoom= puts the page in debug mode: instant, no autosave
const { b } = page;
await installOpenHelper(page);
const results = [];
const examples = [];
let states = 0;
for (const [ww, wh] of windows) {
  await resize(page, ww, wh);
  const dom = await b.eval(`(() => { const s = document.getElementById('stage').getBoundingClientRect(); const r = document.getElementById('toolRail').getBoundingClientRect(); const dk = document.getElementById('dock').getBoundingClientRect(); return { stage: [s.x, s.y, s.width, s.height], rail: [r.x, r.y, r.width, r.height], dock: [dk.x, dk.y, dk.width, dk.height] }; })()`);
  say(`\n=== window ${ww}x${wh}  stage ${j(dom.stage.map(Math.round))} rail ${j(dom.rail.map(Math.round))} dock ${j(dom.dock.map(Math.round))}`);
  for (const [shape, [fw, fh]] of Object.entries(SHAPES)) {
    for (const n of COUNTS) {
      await b.eval(`window.__nb3.stage.setInstant(true); window.__qaOpen({ n: ${n}, w: ${fw}, h: ${fh}, name: 'g${n}' })`);
      for (const stretch of STRETCHES) {
        for (const [vname, rx, ry, rz] of VIEWS) {
          const m = await b.eval(`(() => { window.__nb3.store.setView({ stretch: ${stretch}, rot: { x: ${rx}, y: ${ry}, z: ${rz} }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' }); return ${MEASURE}; })()`);
          states++;
          const r = { win: ww + 'x' + wh, shape, n, stretch, view: vname, ...m };
          results.push(r);
          const flagged = m.bad > 0 || m.overshoot > 0.5 || m.hits.length > 0 || m.lag > 1e-6 || m.tagsOnFloat > 0;
          if (flagged && examples.length < 400) examples.push(r);
        }
      }
    }
    say(`  shape ${shape} done (${states} states so far)`);
  }
}
writeFileSync(join(ASSETS, 'QA-A-geom-results' + (pick.length ? '-' + pick.join('') : '') + '.json'), JSON.stringify({ results, examples }));

// ---- summaries
const grp = (f) => { const m = new Map(); for (const r of results) { const k = f(r); if (!m.has(k)) m.set(k, []); m.get(k).push(r); } return m; };
say('\n--- states measured: ' + states);
const bad = results.filter((r) => r.bad > 0);
say('states with a corner behind the camera or not finite: ' + bad.length);
const over = results.filter((r) => r.overshoot > 0.5);
say('states with a sheet outside the canvas by more than 0.5 px: ' + over.length);
const onFloat = results.filter((r) => r.hits.length > 0);
say('states with a sheet under the rail or the dock: ' + onFloat.length);
const lag = results.filter((r) => r.lag > 1e-6);
say('states where a sheet had not reached its target (instant mode): ' + lag.length);
const tagFloat = results.filter((r) => r.tagsOnFloat > 0);
say('states with a name tag under the rail or the dock: ' + tagFloat.length);

const sumBy = (rows, label) => {
  say('\n' + label + ': ' + rows.length);
  const byWin = grp.call(null, () => 0);
  void byWin;
};
void sumBy;

function breakdown(rows, label) {
  if (!rows.length) return;
  say('\n' + label + ' - breakdown (count)');
  for (const key of ['win', 'shape', 'n', 'stretch', 'view']) {
    const m = new Map();
    for (const r of rows) m.set(r[key], (m.get(r[key]) || 0) + 1);
    say('  by ' + key + ': ' + [...m].map(([k, v]) => k + '=' + v).join('  '));
  }
}
breakdown(over, 'OUTSIDE CANVAS');
breakdown(onFloat, 'UNDER RAIL/DOCK');
breakdown(bad, 'BEHIND/NaN');
const worst = (rows, key, k = 8) => rows.slice().sort((a, c) => c[key] - a[key]).slice(0, k);
say('\nworst overshoot:');
for (const r of worst(over, 'overshoot')) say('  ' + j({ win: r.win, shape: r.shape, n: r.n, stretch: r.stretch, view: r.view, overshoot: r.overshoot, hits: r.hits }));
say('worst under float:');
for (const r of worst(onFloat, 'worstHit')) say('  ' + j({ win: r.win, shape: r.shape, n: r.n, stretch: r.stretch, view: r.view, worstHit: r.worstHit, hits: r.hits }));

// smallest sheet, front, stretch 1 and 0.8
say('\nsmallest on-screen sheet (short edge px / area px2), view=front, per window x shape x n');
for (const stretch of [1, 0.6]) {
  say('  stretch ' + stretch);
  for (const [ww, wh] of windows) {
    for (const shape of Object.keys(SHAPES)) {
      const row = COUNTS.map((n) => {
        const r = results.find((x) => x.win === ww + 'x' + wh && x.shape === shape && x.n === n && x.stretch === stretch && x.view === 'front');
        return r ? n + ':' + r.minShort + '/' + r.minArea : n + ':-';
      });
      say('    ' + ww + 'x' + wh + ' ' + shape.padEnd(5) + ' ' + row.join('  '));
    }
  }
}
// overlap at the wall from the front
const wall = results.filter((r) => r.stretch === 1 && r.view === 'front');
const wallOver = wall.filter((r) => r.overlapPairs > 0);
say('\nall the way, from the front: states with overlapping sheets: ' + wallOver.length + ' of ' + wall.length);
for (const r of worst(wallOver, 'maxOverlapPct', 6)) say('  ' + j({ win: r.win, shape: r.shape, n: r.n, pairs: r.overlapPairs, maxPct: r.maxOverlapPct }));
const tiny = results.filter((r) => r.tiny > 0 && ['front', 'threeQuarter'].includes(r.view));
say('front/threeQuarter states with a sheet smaller than 25 px2: ' + tiny.length);
const t = await page.close();
say('guard tally ' + j(t));

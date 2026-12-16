// QA-A area 1 (PLAN.md §5.1), the exact matrix: layer counts 1, 2, 3, 5, 8, 13, 20, 40; frames 1:1, 16:9, 9:16, 21:9, 1:4;
// windows 1920x1080, 1536x730, 1440x900, 1280x720, 1024x700.
//   At 100% from the front: all four corners of every sheet inside the free part of the stage (inside the canvas and not under
//   the dock, the tool rail or any other float drawn over the stage; the panel is beside the canvas) and no two sheets overlap.
//   At 60% in the three-quarter view: all four corners inside the free part.
// The deck is built with QA-A-lib's deterministic builder in the real studio page (app/dev/stage-test.html stops at 13 layers,
// so it cannot do 20 and 40). Measured from stage.debugState() (pane corners in canvas px). Debug mode (?zoom=1): instant.
//   node build/checks/QA-A-geom3.mjs
import { ensureServer, openPage, openOut, say, j, installOpenHelper, resize, OVER_STAGE, SHOTS, join, stopIfStarted, writeFileSync, ASSETS } from './QA-A-lib.mjs';

const WINDOWS = [[1920, 1080], [1536, 730], [1440, 900], [1280, 720], [1024, 700]];
const COUNTS = [1, 2, 3, 5, 8, 13, 20, 40];
const FRAMES = { '1:1': [1000, 1000], '16:9': [1200, 675], '9:16': [675, 1200], '21:9': [1260, 540], '1:4': [300, 1200] };
const CASES = [['wall-front', 1, [0, 0, 0], true], ['fan60-threeQuarter', 0.6, [-14, -38, 0], false]];

const MEASURE = (checkOverlap) => `(() => {
  const over = ${OVER_STAGE};
  const { stage } = window.__nb3;
  const d = stage.debugState();
  const cr = stage.canvas.getBoundingClientRect();
  const W = d.size.w, H = d.size.h;
  const floats = over.permanent.map((e) => ({ id: e.id, x0: e.x - cr.x, y0: e.y - cr.y, x1: e.r - cr.x, y1: e.b - cr.y }));
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; s += a.x * b.y - b.x * a.y; } return Math.abs(s) / 2; };
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const clip = (subject, cp) => {
    const orient = Math.sign(cross(cp[0], cp[1], cp[2])) || 1;
    let out = subject.slice();
    for (let i = 0; i < cp.length && out.length; i++) {
      const a = cp[i], b = cp[(i + 1) % cp.length];
      const input = out; out = [];
      const inside = (p) => orient * cross(a, b, p) >= -1e-9;
      const meet = (p, q) => { const A1 = b.y - a.y, B1 = a.x - b.x, C1 = A1 * a.x + B1 * a.y; const A2 = q.y - p.y, B2 = p.x - q.x, C2 = A2 * p.x + B2 * p.y; const det = A1 * B2 - A2 * B1; return { x: (B2 * C1 - B1 * C2) / det, y: (A1 * C2 - A2 * C1) / det }; };
      for (let k = 0; k < input.length; k++) { const p = input[k], q = input[(k + 1) % input.length]; if (inside(q)) { if (!inside(p)) out.push(meet(p, q)); out.push(q); } else if (inside(p)) out.push(meet(p, q)); }
    }
    return out;
  };
  const rect = (f) => [{ x: f.x0, y: f.y0 }, { x: f.x1, y: f.y0 }, { x: f.x1, y: f.y1 }, { x: f.x0, y: f.y1 }];
  const vis = d.sheets.filter((s) => s.visible);
  let covered = 0, missing = 0, bad = 0, cornersOut = 0, cornersUnder = 0, worstOut = 0, minMargin = Infinity, sheetUnder = 0;
  const under = new Set();
  const polys = [];
  for (const s of vis) {
    const c = s.corners;
    if (!c) { missing++; continue; }
    if (c.some((p) => !Number.isFinite(p.x) || !Number.isFinite(p.y) || p.behind)) { bad++; continue; }
    polys.push({ name: s.name, c });
    for (const p of c) {
      const out = Math.max(-p.x, p.x - W, -p.y, p.y - H);
      if (out > 0.5) { cornersOut++; worstOut = Math.max(worstOut, out); }
      minMargin = Math.min(minMargin, -out);
      for (const f of floats) if (p.x > f.x0 && p.x < f.x1 && p.y > f.y0 && p.y < f.y1) { cornersUnder++; under.add(f.id); }
    }
    for (const f of floats) { const k = clip(c, rect(f)); if (k.length >= 3 && area(k) > 1) { sheetUnder++; under.add(f.id); } }
    // whatever the page draws on top at each corner (1 px towards the sheet's centre): it must be the stage canvas or a tag
    const mx = (c[0].x + c[1].x + c[2].x + c[3].x) / 4, my = (c[0].y + c[1].y + c[2].y + c[3].y) / 4;
    for (const p of c) {
      const len = Math.hypot(mx - p.x, my - p.y) || 1;
      const x = cr.x + p.x + (mx - p.x) / len, y = cr.y + p.y + (my - p.y) / len;
      if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
      const e = document.elementFromPoint(x, y);
      if (e && e !== stage.canvas && !e.closest('#labels') && e.id !== 'stageMount' && e.id !== 'stage') { covered++; under.add('top:' + (e.id || e.className || e.tagName)); }
    }
  }
  let pairs = 0, worstPct = 0, worstPair = null;
  if (${checkOverlap}) {
    for (let a = 0; a < polys.length; a++) for (let b = a + 1; b < polys.length; b++) {
      const k = clip(polys[a].c, polys[b].c);
      const ar = k.length >= 3 ? area(k) : 0;
      if (ar > 1) { pairs++; const pct = 100 * ar / Math.min(area(polys[a].c), area(polys[b].c)); if (pct > worstPct) { worstPct = pct; worstPair = [polys[a].name, polys[b].name]; } }
    }
  }
  return { n: vis.length, covered, missing, bad, cornersOut, worstOut: Math.round(worstOut * 10) / 10, cornersUnder, sheetUnder, under: [...under], minMargin: Math.round(minMargin * 10) / 10, pairs, worstPct: Math.round(worstPct * 10) / 10, worstPair, size: d.size, floats: floats.map((f) => f.id) };
})()`;

openOut('geom3');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&zoom=1' });
const { b } = page;
await installOpenHelper(page);
const rows = [];
const fails = [];
let shots = 0;
for (const [ww, wh] of WINDOWS) {
  await resize(page, ww, wh);
  const dom = await b.eval(`(() => { const g = (id) => { const e = document.getElementById(id); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; }; return { stage: g('stage'), rail: g('toolRail'), dock: g('dock'), canvas: (() => { const r = window.__nb3.stage.canvas.getBoundingClientRect(); return [Math.round(r.x), Math.round(r.y), Math.round(r.width), Math.round(r.height)]; })() }; })()`);
  say(`window ${ww}x${wh}: ${j(dom)}`);
  for (const [shape, [fw, fh]] of Object.entries(FRAMES)) {
    for (const n of COUNTS) {
      await b.eval(`window.__nb3.stage.setInstant(true); window.__qaOpen({ n: ${n}, w: ${fw}, h: ${fh}, name: 'g3-${n}' })`);
      for (const [cname, stretch, rot, overlap] of CASES) {
        const m = await b.eval(`(() => { window.__nb3.store.setView({ stretch: ${stretch}, rot: { x: ${rot[0]}, y: ${rot[1]}, z: ${rot[2]} }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' }); return ${MEASURE(overlap)}; })()`);
        const pass = m.n === n && m.missing === 0 && m.bad === 0 && m.cornersOut === 0 && m.cornersUnder === 0 && m.sheetUnder === 0 && m.covered === 0 && (!overlap || m.pairs === 0);
        const r = { win: ww + 'x' + wh, shape, n, case: cname, pass, ...m };
        rows.push(r);
        if (!pass) {
          fails.push(r);
          if (shots < 4) {
            await b.eval('window.__nb3.stage.renderNow(); true');
            await b.screenshot(join(SHOTS, `QA-A-geom3-fail-${ww}x${wh}-${shape.replace(':', 'x')}-${n}-${cname}.png`));
            shots++;
          }
        }
      }
    }
  }
}
writeFileSync(join(ASSETS, 'QA-A-geom3-results.json'), JSON.stringify(rows));
for (const [cname] of CASES) {
  const rs = rows.filter((r) => r.case === cname);
  say(`\n${cname}: ${rs.filter((r) => r.pass).length} of ${rs.length} states pass`);
  say(`  corners outside the canvas: ${rs.filter((r) => r.cornersOut).length} states; corners or sheet area under a float: ${rs.filter((r) => r.cornersUnder || r.sheetUnder).length}; a corner covered by another element (elementFromPoint): ${rs.filter((r) => r.covered).length}; overlapping pairs: ${rs.filter((r) => r.pairs).length} states`);
  const m = rs.map((r) => r.minMargin).filter(Number.isFinite);
  say(`  smallest gap between a corner and the canvas edge: ${Math.min(...m)} px`);
}
say('\nfailures (up to 30):');
for (const f of fails.slice(0, 30)) say('  ' + j({ win: f.win, shape: f.shape, n: f.n, case: f.case, cornersOut: f.cornersOut, worstOut: f.worstOut, cornersUnder: f.cornersUnder, sheetUnder: f.sheetUnder, covered: f.covered, under: f.under, pairs: f.pairs, worstPct: f.worstPct, worstPair: f.worstPair, missing: f.missing, bad: f.bad, n2: f.n }));
say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));
say(`RESULT geom3: ${rows.filter((r) => r.pass).length} of ${rows.length} pass`);
stopIfStarted();

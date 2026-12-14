// QA-A dig 1, part 2: layers the user moved, scaled or turned, hidden layers, a layer edge-on.
// Question: is every part still seen whole? Measured with layerPointToScreen (the layer's own box corners after its transform).
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, OVER_STAGE, round } from './QA-A-lib.mjs';

openOut('geom2');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&zoom=1' });
const { b } = page;
await installOpenHelper(page);

const API = `(() => {
  const { stage, store } = window.__nb3;
  const cr = stage.canvas.getBoundingClientRect();
  const over = ${OVER_STAGE};
  const floats = over.permanent.map((e) => ({ x0: e.x - cr.x, y0: e.y - cr.y, x1: e.r - cr.x, y1: e.b - cr.y }));
  const W = stage.size.w, H = stage.size.h;
  const area = (p) => { let s = 0; for (let i = 0; i < p.length; i++) { const a = p[i], q = p[(i + 1) % p.length]; s += a.x * q.y - q.x * a.y; } return Math.abs(s) / 2; };
  const clipRect = (subj, r) => {
    let out = subj;
    const sides = [[(p) => p.x >= r.x0, (a, c) => ({ x: r.x0, y: a.y + ((r.x0 - a.x) / (c.x - a.x)) * (c.y - a.y) })],
      [(p) => p.x <= r.x1, (a, c) => ({ x: r.x1, y: a.y + ((r.x1 - a.x) / (c.x - a.x)) * (c.y - a.y) })],
      [(p) => p.y >= r.y0, (a, c) => ({ y: r.y0, x: a.x + ((r.y0 - a.y) / (c.y - a.y)) * (c.x - a.x) })],
      [(p) => p.y <= r.y1, (a, c) => ({ y: r.y1, x: a.x + ((r.y1 - a.y) / (c.y - a.y)) * (c.x - a.x) })]];
    for (const [inside, cut] of sides) {
      if (!out.length) break;
      const inp = out; out = [];
      for (let i = 0; i < inp.length; i++) {
        const p = inp[i], q = inp[(i + 1) % inp.length];
        if (inside(q)) { if (!inside(p)) out.push(cut(p, q)); out.push(q); } else if (inside(p)) out.push(cut(p, q));
      }
    }
    return out;
  };
  const layerQuad = (id) => {
    const l = store.layer(id); const b = l.box;
    return [[b.x, b.y], [b.x + b.w, b.y], [b.x + b.w, b.y + b.h], [b.x, b.y + b.h]].map(([x, y]) => stage.layerPointToScreen(id, x, y));
  };
  return { stage, store, cr, floats, W, H, area, clipRect, layerQuad };
})()`;

async function scenario(label, spec, mutate, views) {
  await b.eval(`window.__qaOpen(${JSON.stringify(spec)})`);
  const rows = [];
  for (const v of views) {
    const r = await b.eval(`(() => {
      const A = ${API};
      const layers = A.store.layers();
      ${mutate}
      A.store.setView({ stretch: ${v.stretch}, rot: { x: ${v.rot[0]}, y: ${v.rot[1]}, z: ${v.rot[2]} }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' });
      const d = A.stage.debugState();
      const id = layers[${v.layer ?? 2}].id;
      const q = A.layerQuad(id);
      const finite = q.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
      const total = finite ? A.area(q) : NaN;
      const free = finite ? (() => { // part inside the canvas and not under a float: canvas area minus floats, by clipping the quad to the canvas, then subtracting each float's overlap (floats do not overlap each other)
        const inCanvas = A.clipRect(q, { x0: 0, y0: 0, x1: A.W, y1: A.H });
        let a = inCanvas.length >= 3 ? A.area(inCanvas) : 0;
        for (const f of A.floats) { const c = inCanvas.length >= 3 ? A.clipRect(inCanvas, f) : []; if (c.length >= 3) a -= A.area(c); }
        return a;
      })() : NaN;
      const sheetsOk = d.sheets.filter((s) => s.visible).every((s) => s.corners && s.corners.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y)));
      const t = A.store.layer(id).t;
      return { finite, behind: q.some((p) => p.behind), total: Math.round(total), freePct: total > 0 ? Math.round((free / total) * 1000) / 10 : null, sheetsOk, n: d.n, depth: q.map((p) => Math.round(p.depth * 100) / 100), t };
    })()`);
    rows.push({ ...v, ...r });
  }
  say('\n## ' + label);
  for (const r of rows) say('  ' + j({ stretch: r.stretch, rot: r.rot, finite: r.finite, behind: r.behind, quadArea: r.total, visiblePct: r.freePct, sheetsOk: r.sheetsOk, n: r.n }));
  return rows;
}

const base = { n: 5, w: 1200, h: 675, name: 'g2' };
const FRONT = [{ stretch: 0, rot: [0, 0, 0] }, { stretch: 0.6, rot: [0, 0, 0] }, { stretch: 1, rot: [0, 0, 0] }, { stretch: 1, rot: [-14, -38, 0] }];
const mv = (x, y, extra = '') => `A.store.updateLayer(layers[2].id, { t: { x: ${x}, y: ${y}${extra} } }, { label: 'qa' });`;

await scenario('baseline (no edit), layer 2 content visible share', base, '', FRONT);
await scenario('layer 2 moved right by 300 px (a quarter of the picture)', base, mv(300, 0), FRONT);
await scenario('layer 2 moved right by 1500 px (more than the picture width)', base, mv(1500, 0), FRONT);
await scenario('layer 2 moved down-left by 4000 px', base, mv(-4000, 4000), FRONT);
await scenario('layer 2 moved 1,000,000 px right', base, mv(1000000, 0), FRONT);
await scenario('layer 2 scaled x6', base, `A.store.updateLayer(layers[2].id, { t: { sx: 6, sy: 6 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 scaled x0.02', base, `A.store.updateLayer(layers[2].id, { t: { sx: 0.02, sy: 0.02 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 depth z = +5000 px', base, `A.store.updateLayer(layers[2].id, { t: { z: 5000 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 depth z = -5000 px', base, `A.store.updateLayer(layers[2].id, { t: { z: -5000 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 depth z = 1e6 px', base, `A.store.updateLayer(layers[2].id, { t: { z: 1e6 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 rotated ry = 90 (edge-on)', base, `A.store.updateLayer(layers[2].id, { t: { ry: 90 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 rotated rx = 90 (edge-on)', base, `A.store.updateLayer(layers[2].id, { t: { rx: 90 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 rotated ry = 180 (back to camera)', base, `A.store.updateLayer(layers[2].id, { t: { ry: 180 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 rz = 1e9 deg', base, `A.store.updateLayer(layers[2].id, { t: { rz: 1e9 } }, { label: 'qa' });`, FRONT);
await scenario('layer 2 sx = -3 (mirrored, big)', base, `A.store.updateLayer(layers[2].id, { t: { sx: -3, sy: 3 } }, { label: 'qa' });`, FRONT);

// hidden layers
await b.eval(`window.__qaOpen(${JSON.stringify({ n: 5, w: 1200, h: 675, name: 'hidden' })})`);
const hid = await b.eval(`(() => {
  const { stage, store } = window.__nb3;
  const out = [];
  const take = (label) => { store.setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 } }, { source: 'qa' }); const d = stage.debugState(); out.push({ label, n: d.n, sheets: d.sheets.map((s) => ({ name: s.name, vis: s.visible, has: Boolean(s.corners) })), tags: [...document.querySelectorAll('#labels > *')].filter((t) => Number(getComputedStyle(t).opacity) > 0.05).map((t) => t.textContent) }); };
  const L = store.layers();
  take('all visible');
  store.updateLayer(L[1].id, { visible: false }, { label: 'hide' });
  store.updateLayer(L[3].id, { visible: false }, { label: 'hide' });
  take('layers 1 and 3 hidden');
  for (const l of L) store.updateLayer(l.id, { visible: false }, { label: 'hide' });
  take('all hidden');
  let err = null;
  try { stage.renderNow(); } catch (e) { err = String(e); }
  out.push({ renderAllHiddenError: err, empty: document.getElementById('empty') ? getComputedStyle(document.getElementById('empty')).display : null });
  for (let i = 0; i < 6; i++) store.undo();
  take('after 6 undos');
  return out;
})()`);
say('\n## hidden layers\n' + hid.map((h) => '  ' + j(h)).join('\n'));
say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));

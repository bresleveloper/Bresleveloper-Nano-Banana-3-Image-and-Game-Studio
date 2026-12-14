// QA-A: screenshots of the edited-layer cases so what the user sees can be read, plus the name-tag check with real drawing.
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, OVER_STAGE, SHAPES, resize } from './QA-A-lib.mjs';

openOut('shots1');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&zoom=1' });
const { b } = page;
await installOpenHelper(page);
const set = (stretch, rot) => b.eval(`window.__nb3.store.setView({ stretch: ${stretch}, rot: { x: ${rot[0]}, y: ${rot[1]}, z: ${rot[2]} }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' }); window.__nb3.stage.renderNow(); true`);
const shot = async (name) => { await b.sleep(120); return b.screenshot(join(SHOTS, 'QA-A-' + name + '.png')); };

await b.eval(`window.__nb3.stage.setInstant(true); window.__qaOpen({ n: 5, w: 1200, h: 675, name: 'shots' })`);
const edit = (code) => b.eval(`(() => { const { store } = window.__nb3; const L = store.layers(); ${code}; return true; })()`);
await set(1, [0, 0, 0]);
await shot('g2-baseline-wall');
await edit(`store.updateLayer(L[2].id, { t: { sx: 6, sy: 6 } }, { label: 'qa' })`);
await set(1, [0, 0, 0]);
await shot('g2-scale6-wall');
await set(0.6, [-14, -38, 0]);
await shot('g2-scale6-fan');
await edit(`store.updateLayer(L[2].id, { t: { sx: 1, sy: 1, x: 1500 } }, { label: 'qa' })`);
await set(0.6, [0, 0, 0]);
await shot('g2-moved1500-fan-front');
await set(1, [0, 0, 0]);
await shot('g2-moved1500-wall');
await edit(`for (const l of L) store.updateLayer(l.id, { visible: false }, { label: 'qa' })`);
await set(1, [0, 0, 0]);
await shot('g2-all-hidden');

// name tags with real drawing: shown, inside the canvas, not under the rail or dock
const TAGS = `(() => {
  const over = ${OVER_STAGE};
  const cr = window.__nb3.stage.canvas.getBoundingClientRect();
  let shown = 0, out = 0, onFloat = 0, overlapTags = 0; const rects = [];
  for (const t of document.querySelectorAll('#labels > *')) {
    const cs = getComputedStyle(t);
    if (cs.display === 'none' || Number(cs.opacity) < 0.05 || cs.visibility === 'hidden') continue;
    shown++;
    const r = t.getBoundingClientRect();
    rects.push(r);
    if (r.left < cr.left - 0.5 || r.top < cr.top - 0.5 || r.right > cr.right + 0.5 || r.bottom > cr.bottom + 0.5) out++;
    for (const f of over.permanent) if (r.left < f.r && r.right > f.x && r.top < f.b && r.bottom > f.y) { onFloat++; break; }
  }
  for (let a = 0; a < rects.length; a++) for (let c = a + 1; c < rects.length; c++) { const A = rects[a], B = rects[c]; if (A.left < B.right - 1 && A.right > B.left + 1 && A.top < B.bottom - 1 && A.bottom > B.top + 1) overlapTags++; }
  return { shown, out, onFloat, overlapTags };
})()`;
const tagRows = [];
for (const [ww, wh] of [[1040, 700], [1440, 900], [1920, 1080]]) {
  await resize(page, ww, wh);
  for (const shape of ['16:9', '9:16', '21:9']) {
    for (const n of [5, 13, 30]) {
      const [fw, fh] = SHAPES[shape];
      await b.eval(`window.__qaOpen({ n: ${n}, w: ${fw}, h: ${fh}, name: 't' })`);
      for (const [stretch, rot] of [[1, [0, 0, 0]], [0.6, [0, 0, 0]], [0.6, [-14, -38, 0]], [1, [-14, -38, 0]], [0.3, [0, 0, 0]]]) {
        await set(stretch, rot);
        await b.sleep(40);
        const t = await b.eval(TAGS);
        tagRows.push({ win: ww + 'x' + wh, shape, n, stretch, rot: rot.join(','), ...t });
      }
    }
  }
}
const badTags = tagRows.filter((r) => r.out > 0 || r.onFloat > 0);
say('tag states measured ' + tagRows.length + '; with a tag outside the canvas or under the rail/dock: ' + badTags.length);
for (const r of badTags.slice(0, 20)) say('  ' + j(r));
const overlapping = tagRows.filter((r) => r.overlapTags > 0);
say('states where two shown name tags overlap: ' + overlapping.length + ' of ' + tagRows.length);
for (const r of overlapping.slice(0, 12)) say('  ' + j(r));
say('tags shown per state, min/max by stretch=1 front: ' + j(tagRows.filter((r) => r.stretch === 1 && r.rot === '0,0,0').map((r) => r.n + ':' + r.shown)));
say('console errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));

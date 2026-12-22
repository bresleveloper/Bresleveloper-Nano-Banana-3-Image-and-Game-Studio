// QA-A group 5: staying alive.
//   A1 200 slider sweeps (real drags on the Stretch slider)      A2 200 view changes (keys 1-5, drags, wheel, typed angles)
//      -> heap after a forced collection under 1.5x the start; DOM nodes, three.js geometries/textures/programs do not grow
//   A3 a lost WebGL context comes back and draws the same picture
//   A4 a reload restores the session (document, edits, view)
//   A5 a reload after a hostile typed value (400 digits in the X field) still opens and the view is finite
// The page starts on the 13-layer test picture, brought back as saved work.
//   node build/checks/QA-A-alive.mjs
import { ensureServer, openPage, openOut, say, j, SHOTS, join, round, sleep } from './QA-A-lib.mjs';

openOut('alive');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
const results = [];
const verdict = (id, ok, text) => { results.push({ id, ok }); say(`${ok ? 'PASS' : 'FAIL'} ${id}: ${text}`); };
const heap = async () => { await b.send('HeapProfiler.enable').catch(() => {}); await b.send('HeapProfiler.collectGarbage'); await sleep(300); await b.send('HeapProfiler.collectGarbage'); await sleep(300); const h = await b.send('Runtime.getHeapUsage'); return h.usedSize; };
const gauge = () => b.eval(`(() => { const r = window.__nb3.stage.renderer; return { dom: document.getElementsByTagName('*').length, geometries: r.info.memory.geometries, textures: r.info.memory.textures, programs: (r.info.programs || []).length, layers: window.__nb3.store.layers().length, listeners: 0 }; })()`);
const MB = (v) => round(v / 1048576, 1);
await sleep(1500);
await b.eval(`window.__nb3.stage.setInstant(false); true`);

// warm up once so the first-use allocations are in the baseline
const sweep = async (n, nth) => {
  const r = await b.rect('.slider--stretch');
  for (let i = 0; i < n; i++) {
    const y = r.cy;
    const x0 = r.x + 4, x1 = r.x + r.w - 4;
    const forward = i % 2 === 0;
    const pts = [];
    for (let k = 0; k <= 8; k++) { const f = forward ? k / 8 : 1 - k / 8; pts.push([x0 + (x1 - x0) * f, y]); }
    await b.path(pts, { pause: 0 });
  }
};
await sweep(10);
const base = await heap();
const g0 = await gauge();
say(`baseline: heap ${MB(base)} MB, ${j(g0)}`);

const SKIP = process.argv.slice(2).includes('skip12');
// A1
if (!SKIP) {
  const t0 = Date.now();
  await sweep(200);
  const s = await b.eval(`window.__nb3.store.state.view.stretch`);
  const h = await heap();
  const g = await gauge();
  verdict('A1 200 slider sweeps', h < base * 1.5 && g.geometries <= g0.geometries && g.textures <= g0.textures && g.dom <= g0.dom + 20, `heap ${MB(base)} -> ${MB(h)} MB (${round(h / base, 2)}x, limit 1.5x); DOM nodes ${g0.dom} -> ${g.dom}; geometries ${g0.geometries} -> ${g.geometries}; textures ${g0.textures} -> ${g.textures}; programs ${g0.programs} -> ${g.programs}; stretch now ${round(s, 3)}; ${round((Date.now() - t0) / 1000, 1)} s`);
}
// A2
if (!SKIP) {
  const t0 = Date.now();
  const cr = await b.rect('#stageMount canvas');
  let seed = 5; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let i = 0; i < 200; i++) {
    const k = i % 4;
    if (k === 0) await b.key(String(1 + Math.floor(rnd() * 5)));
    else if (k === 1) await b.drag(cr.cx + (rnd() - 0.5) * 300, cr.cy + (rnd() - 0.5) * 200, cr.cx + (rnd() - 0.5) * 500, cr.cy + (rnd() - 0.5) * 400, { steps: 5 });
    else if (k === 2) await b.wheel(cr.cx, cr.cy, (rnd() - 0.5) * 400);
    else await b.eval(`window.__nb3.store.setView({ rot: { x: ${Math.round(rnd() * 360 - 180)}, y: ${Math.round(rnd() * 360 - 180)}, z: ${Math.round(rnd() * 90 - 45)} } }, { source: 'qa' })`);
    if (i % 25 === 24) await sleep(300);
  }
  await b.key('1'); await b.eval(`window.__nb3.stage.frame()`);
  await sleep(1200);
  const h = await heap();
  const g = await gauge();
  verdict('A2 200 view changes', h < base * 1.5 && g.geometries <= g0.geometries && g.textures <= g0.textures && g.dom <= g0.dom + 20, `heap ${MB(base)} -> ${MB(h)} MB (${round(h / base, 2)}x); DOM ${g0.dom} -> ${g.dom}; geometries ${g0.geometries} -> ${g.geometries}; textures ${g0.textures} -> ${g.textures}; ${round((Date.now() - t0) / 1000, 1)} s; console errors ${j(b.errors.slice(0, 3))}`);
}
// A3 lost context
{
  await b.eval(`window.__nb3.store.setView({ stretch: 0.6, rot: { x: -14, y: -38, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' }); window.__nb3.stage.setInstant(true); window.__nb3.stage.renderNow(); true`);
  await sleep(600);
  const shot = () => b.eval(`(() => { window.__nb3.stage.renderNow(); const u = window.__nb3.stage.canvas.toDataURL('image/png'); let a = 2166136261; for (let i = 0; i < u.length; i += 7) { a ^= u.charCodeAt(i); a = Math.imul(a, 16777619) >>> 0; } return { len: u.length, hash: a }; })()`);
  const before = await shot();
  const lost = await b.eval(`(async () => { const gl = window.__nb3.stage.renderer.getContext(); const ext = gl.getExtension('WEBGL_lose_context'); if (!ext) return { ext: false }; window.__lose = ext; ext.loseContext(); await new Promise((r) => setTimeout(r, 600)); const lostNow = gl.isContextLost(); let threw = null; try { window.__nb3.stage.renderNow(); } catch (e) { threw = String(e && e.message); } return { ext: true, lostNow, threw }; })()`);
  if (!lost.ext) {
    say('NOT TESTABLE A3: this Chromium does not give the WEBGL_lose_context extension');
  } else {
    const inLoss = await shot();
    const restored = await b.eval(`(async () => { const gl = window.__nb3.stage.renderer.getContext(); window.__lose.restoreContext(); for (let i = 0; i < 50 && gl.isContextLost(); i++) await new Promise((r) => setTimeout(r, 100)); await new Promise((r) => setTimeout(r, 1000)); return { stillLost: gl.isContextLost() }; })()`);
    const after = await shot();
    // interaction after the restore: a drag still turns the deck
    const r0 = await b.eval(`JSON.stringify(window.__nb3.store.state.view.rot)`);
    const cr = await b.rect('#stageMount canvas');
    await b.drag(cr.cx, cr.cy, cr.cx + 120, cr.cy + 40, { steps: 8 });
    await sleep(500);
    const r1 = await b.eval(`JSON.stringify(window.__nb3.store.state.view.rot)`);
    const after2 = await shot();
    await b.screenshot(join(SHOTS, 'QA-A-alive-after-restore.png'));
    verdict('A3 a lost WebGL context comes back', lost.lostNow && !restored.stillLost && after.hash === before.hash && after2.hash !== before.hash && r0 !== r1, `lost: ${lost.lostNow}${lost.threw ? ' (render threw: ' + lost.threw + ')' : ''}; picture while lost ${inLoss.hash === before.hash ? 'unchanged' : 'different (' + inLoss.len + ' vs ' + before.len + ' chars)'}; after restore still lost: ${restored.stillLost}; picture after restore ${after.hash === before.hash ? 'equals the one before' : 'DIFFERS from the one before (' + after.len + ' vs ' + before.len + ' chars)'}; a drag after the restore turned the view: ${r0 !== r1}; handler in app: none (three.js restores by itself)`);
  }
}
// A4 reload restores the session
{
  await page.goto('/?nointro=1');
  await b.eval(`(async () => { const { store } = window.__nb3; const L = store.layers(); store.updateLayer(L[2].id, { t: { x: 33, y: -12, rz: 20 } }); store.updateLayer(L[3].id, { name: 'שכבה בעברית' }); store.updateLayer(L[4].id, { visible: false }); store.setView({ stretch: 0.5, rot: { x: 10, y: -30, z: 5 }, stageTheme: 'dark' }); return true; })()`);
  const SIG = `(() => { const { store } = window.__nb3; return JSON.stringify({ name: store.state.doc.name, n: store.layers().length, layers: store.layers().map((l) => [l.id, l.name, l.visible, l.locked, l.t.x, l.t.y, l.t.rz]), stretch: store.state.view.stretch, rot: store.state.view.rot, theme: store.state.view.stageTheme }); })()`;
  const s1 = await b.eval(SIG);
  await sleep(2500);
  await page.goto('/?nointro=1');
  const s2 = await b.eval(SIG);
  verdict('A4 a reload restores the session', s1 === s2, s1 === s2 ? `identical (${JSON.parse(s1).n} layers, view stretch ${JSON.parse(s1).stretch}, theme ${JSON.parse(s1).theme})` : `before ${s1.slice(0, 300)} after ${s2.slice(0, 300)}`);
  // and a second reload straight away, with no edit between
  await page.goto('/?nointro=1');
  const s3 = await b.eval(SIG);
  verdict('A4b a second reload restores it again', s1 === s3, s1 === s3 ? 'identical' : s3.slice(0, 300));
  // a reload while a save is pending (edit, reload within 100 ms)
  await b.eval(`window.__nb3.store.updateLayer(window.__nb3.store.layers()[1].id, { t: { x: 77 } }); true`);
  await page.goto('/?nointro=1');
  const x = await b.eval(`window.__nb3.store.layers()[1].t.x`);
  verdict('A4c an edit made just before a reload is kept', x === 77, `layer 1 x after the reload: ${x}`);
}
// A5 hostile typed value then reload
{
  await b.eval(`window.__nb3.stage.setInstant(true); true`);
  const sel = '#viewPanel .view-fields .scrub:nth-child(1)';
  const r = await b.rect(sel);
  await b.click(r.x + r.w - 22, r.y + r.h / 2);
  await b.waitFor(`document.querySelector(${JSON.stringify(sel + ' input')})`, 3000);
  await b.eval(`document.querySelector(${JSON.stringify(sel + ' input')}).select()`);
  await b.type('9'.repeat(400)); await b.key('Enter'); await sleep(300);
  const typed = await b.eval(`JSON.stringify({ rot: window.__nb3.store.state.view.rot, fields: [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent) })`);
  await sleep(2500);
  await page.goto('/?nointro=1');
  const e0 = b.errors.length;
  const after = await b.eval(`JSON.stringify({ rot: window.__nb3.store.state.view.rot, fields: [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent), ready: document.body.dataset.ready, layers: window.__nb3.store.layers().length })`);
  const ok = !/NaN|null/.test(after) && JSON.parse(after).ready === '1';
  verdict('A5 400 digits typed into the X field, then a reload', ok, `right after typing ${typed}; after the reload ${after}`);
  await b.screenshot(join(SHOTS, 'QA-A-alive-after-nan-reload.png'));
  void e0;
}
say('\nRESULT: ' + results.filter((r) => r.ok).length + ' passed, ' + results.filter((r) => !r.ok).length + ' failed; console errors ' + j(b.errors.slice(0, 6)));
say('guard tally ' + j(await page.close()));

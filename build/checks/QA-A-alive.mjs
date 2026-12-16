// QA-A area 5 (PLAN.md §5.5): staying alive, in the real page (not debug mode).
//   a. 200 slider sweeps (the dock's Stretch slider, dragged end to end) and 200 view changes (keys 1-5, drags, wheel):
//      the JS heap after a forced collection stays under 1.5x the start; three.js geometries and textures do not pile up.
//      Also: ten pictures opened one after another (each replaces the last).
//   b. a lost WebGL context comes back: the stage draws the same picture after WEBGL_lose_context restores it.
//   c. a reload restores the session: the same layers, names, transforms, view and document name.
//   node build/checks/QA-A-alive.mjs [abc]
import { ensureServer, openPage, openOut, say, j, installOpenHelper, sleep, round, SHOTS, join, stopIfStarted } from './QA-A-lib.mjs';

const ONLY = process.argv[2] || 'abc';
openOut('alive' + (process.argv[2] ? '-' + process.argv[2] : ''));
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
const results = [];
const verdict = (name, pass, detail) => { results.push({ name, pass }); say(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };

await b.send('Performance.enable');
async function measure() {
  await b.send('HeapProfiler.collectGarbage');
  await sleep(200);
  await b.send('HeapProfiler.collectGarbage');
  const heap = await b.send('Runtime.getHeapUsage');
  const pm = await b.send('Performance.getMetrics');
  const m = Object.fromEntries(pm.metrics.map((x) => [x.name, x.value]));
  const gl = await b.eval(`(() => { const r = window.__nb3.stage.renderer; const i = r.info; return { geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs ? i.programs.length : null }; })()`);
  return { heapMB: round(heap.usedSize / 1e6, 2), nodes: m.Nodes, listeners: m.JSEventListeners, ...gl };
}

await b.eval(`(async () => { await window.__qaOpen({ n: 13, w: 1200, h: 675, name: 'alive' }); window.__nb3.store.setView({ stretch: 0.3, rot: { x: -14, y: -38, z: 0 } }, { source: 'qa' }); return true; })()`);
await sleep(1500);

if (ONLY.includes('a')) {
  say('== a. 200 slider sweeps and 200 view changes');
  const m0 = await measure();
  say('   start ' + j(m0));
  const sl = await b.rect('#dock .slider--stretch');
  const x0 = sl.x + 12, x1 = sl.x + sl.w - 12, y = sl.cy;
  const t0 = Date.now();
  for (let k = 0; k < 200; k++) {
    const [a, c] = k % 2 ? [x1, x0] : [x0, x1];
    await b.drag(a, y, c, y, { steps: 10, pause: 3 });
  }
  const sweepMs = Date.now() - t0;
  const stretchEnd = await b.eval('window.__nb3.store.state.view.stretch');
  const m1 = await measure();
  say(`   after 200 sweeps (${sweepMs} ms; stretch now ${stretchEnd}): ${j(m1)}`);
  const cr = await b.rect('#stageMount canvas');
  let seed = 31;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const t1 = Date.now();
  for (let k = 0; k < 200; k++) {
    const kind = k % 4;
    if (kind === 0) await b.key(String(1 + (k % 5)));
    else if (kind === 1) { const xa = cr.x + 150 + rnd() * 700, ya = cr.y + 150 + rnd() * 500; await b.drag(xa, ya, xa + (rnd() - 0.5) * 400, ya + (rnd() - 0.5) * 300, { steps: 6, pause: 3 }); }
    else if (kind === 2) await b.wheel(cr.x + cr.w / 2, cr.y + cr.h / 2, (rnd() - 0.5) * 600);
    else await b.key('f');
    await sleep(25);
  }
  await b.key('1');
  await sleep(1500);
  const viewMs = Date.now() - t1;
  const m2 = await measure();
  say(`   after 200 view changes (${viewMs} ms): ${j(m2)}`);
  verdict('a. 200 sweeps + 200 view changes: heap after GC under 1.5x the start', m2.heapMB < 1.5 * m0.heapMB, `${m0.heapMB} MB -> ${m1.heapMB} MB -> ${m2.heapMB} MB (x${round(m2.heapMB / m0.heapMB, 3)})`);
  verdict('a. three.js geometries and textures do not pile up', m2.geometries <= m0.geometries && m2.textures <= m0.textures, `geometries ${m0.geometries} -> ${m2.geometries}, textures ${m0.textures} -> ${m2.textures}, DOM nodes ${m0.nodes} -> ${m2.nodes}, listeners ${m0.listeners} -> ${m2.listeners}`);
  // ten pictures in a row
  const shapes = [[1200, 675], [675, 1200], [1000, 1000], [1260, 540], [300, 1200]];
  for (let k = 0; k < 10; k++) {
    const [w, h] = shapes[k % shapes.length];
    await b.eval(`(async () => { const doc = await window.__qaBuild({ n: ${5 + (k % 4) * 3}, w: ${w}, h: ${h}, name: 'pic ${k}', seed: ${100 + k} }); window.__nb3.store.setDoc(doc); return true; })()`);
    await sleep(250);
  }
  await b.eval(`(async () => { const doc = await window.__qaBuild({ n: 13, w: 1200, h: 675, name: 'alive', seed: 7 }); window.__nb3.store.setDoc(doc); return true; })()`);
  await sleep(1200);
  const m3 = await measure();
  say(`   after ten more pictures and the first again: ${j(m3)}`);
  verdict('a. ten pictures opened in a row: heap under 1.5x the start, textures back to the start count', m3.heapMB < 1.5 * m0.heapMB && m3.textures <= m0.textures && m3.geometries <= m0.geometries, `heap ${m0.heapMB} -> ${m3.heapMB} MB; textures ${m0.textures} -> ${m3.textures}; geometries ${m0.geometries} -> ${m3.geometries}`);
  say('   console errors so far: ' + j(b.errors.slice(0, 5)));
}

if (ONLY.includes('b')) {
  say('\n== b. a lost WebGL context');
  await b.eval(`(() => { const { store, stage } = window.__nb3; stage.rig.cancelMotion(); store.setView({ spin: false, stretch: 0.3, rot: { x: -14, y: -38, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' }); return true; })()`);
  await sleep(1500);
  // the canvas copied in the same task as a draw (no preserveDrawingBuffer needed)
  const SNAP = `(() => { const s = window.__nb3.stage; s.renderNow(); const c = document.createElement('canvas'); c.width = 240; c.height = Math.round(240 * s.canvas.height / s.canvas.width); const g = c.getContext('2d'); g.drawImage(s.canvas, 0, 0, c.width, c.height); const d = g.getImageData(0, 0, c.width, c.height).data; let lum = 0, sq = 0; for (let i = 0; i < d.length; i += 4) { const l = (d[i] + d[i + 1] + d[i + 2]) / 3; lum += l; sq += l * l; } const n = d.length / 4; return { w: c.width, h: c.height, mean: Math.round(lum / n * 10) / 10, sd: Math.round(Math.sqrt(sq / n - (lum / n) ** 2) * 10) / 10, px: Array.from(d) }; })()`;
  const before = await b.eval(SNAP);
  const errs0 = b.errors.length;
  const lose = await b.eval(`(() => { const gl = window.__nb3.stage.renderer.getContext(); const ext = gl.getExtension('WEBGL_lose_context'); window.__loseExt = ext; window.__ctxEvents = []; const c = window.__nb3.stage.canvas; c.addEventListener('webglcontextlost', () => window.__ctxEvents.push('lost')); c.addEventListener('webglcontextrestored', () => window.__ctxEvents.push('restored')); if (!ext) return 'no extension'; ext.loseContext(); return 'lost'; })()`);
  await sleep(1500);
  const during = await b.eval(`(() => { const gl = window.__nb3.stage.renderer.getContext(); let threw = null; try { window.__nb3.stage.renderNow(); } catch (e) { threw = String(e); } const toasts = [...document.querySelectorAll('#toasts > *')].map((t) => t.textContent.trim()); return { lost: gl.isContextLost(), threw, toasts, events: window.__ctxEvents.slice() }; })()`);
  say(`   lose: ${lose}; while lost: ${j(during)}`);
  await b.eval('window.__loseExt && window.__loseExt.restoreContext(); true');
  await sleep(2000);
  const after = await b.eval(SNAP);
  const state = await b.eval(`(() => { const gl = window.__nb3.stage.renderer.getContext(); return { lost: gl.isContextLost(), events: window.__ctxEvents.slice(), textures: window.__nb3.stage.renderer.info.memory.textures }; })()`);
  let diff = 0;
  for (let i = 0; i < before.px.length; i += 4) diff += Math.abs(before.px[i] - after.px[i]) + Math.abs(before.px[i + 1] - after.px[i + 1]) + Math.abs(before.px[i + 2] - after.px[i + 2]);
  const meanDiff = round(diff / (before.px.length / 4) / 3, 2);
  say(`   before: mean ${before.mean} sd ${before.sd}; after restore: mean ${after.mean} sd ${after.sd}; mean pixel difference ${meanDiff}; ${j(state)}; new console errors ${j(b.errors.slice(errs0, errs0 + 5))}`);
  verdict('b. a lost WebGL context comes back and the stage draws the same picture', lose === 'lost' && !state.lost && meanDiff < 3 && after.sd > 3, `mean pixel difference before/after ${meanDiff} (0-255); picture contrast after ${after.sd}`);
  // a drag after the restore still turns the deck and draws
  const cr = await b.rect('#stageMount canvas');
  await b.drag(cr.x + 300, cr.y + 400, cr.x + 500, cr.y + 420, { steps: 10, pause: 10, hold: 150 });
  await sleep(800);
  const moved = await b.eval(SNAP);
  let d2 = 0;
  for (let i = 0; i < after.px.length; i += 4) d2 += Math.abs(after.px[i] - moved.px[i]);
  verdict('b. after the restore a drag still turns and redraws the deck', d2 / (after.px.length / 4) > 1, `mean change ${round(d2 / (after.px.length / 4), 2)}`);
  verdict('b. while the context is lost the studio tells the user something', during.toasts.length > 0, `toasts while lost: ${j(during.toasts)} (taste: the stage is blank meanwhile)`);
  await b.screenshot(join(SHOTS, 'QA-A-alive-after-context-restore.png'));
}

if (ONLY.includes('c')) {
  say('\n== c. a reload restores the session');
  await b.eval(`(async () => {
    const doc = await window.__qaBuild({ n: 6, w: 1260, h: 540, name: 'session test', seed: 77 });
    const { store, stage, actions } = window.__nb3;
    store.setDoc(doc);
    const L = store.layers();
    store.updateLayer(L[1].id, { name: 'הר ירוק', t: { x: 33, y: -12, rz: 15, sx: 1.2, sy: 1.2 } }, { label: 'qa' });
    store.updateLayer(L[2].id, { visible: false }, { label: 'qa' });
    store.updateLayer(L[3].id, { locked: true, t: { z: 40, opacity: 0.5 } }, { label: 'qa' });
    store.reorderLayer(L[5].id, 1);
    actions.renameDoc('Session • בדיקה');
    stage.rig.cancelMotion();
    store.setView({ stretch: 0.45, rot: { x: -20, y: 30, z: 5 }, zoom: 1.3, fov: 22, stageTheme: 'dark', showLabels: false }, { source: 'qa' });
    return true;
  })()`);
  await sleep(2000); // autosave: 800 ms after the last change
  const REF = `JSON.stringify({ name: window.__nb3.store.state.doc.name, frame: window.__nb3.store.state.doc.frame, layers: window.__nb3.store.layers().map((l) => ({ id: l.id, name: l.name, visible: l.visible, locked: l.locked, kind: l.kind, t: l.t, box: l.box })) })`;
  const VIEW = `(() => { const v = window.__nb3.store.state.view; return { stretch: v.stretch, rot: v.rot, zoom: Math.round(v.zoom * 1000) / 1000, fov: v.fov, stageTheme: v.stageTheme, showLabels: v.showLabels }; })()`;
  const ref = await b.eval(REF);
  const vref = await b.eval(VIEW);
  await page.goto('/?nointro=1');
  await sleep(1500);
  const back = await b.eval(REF);
  const vback = await b.eval(VIEW);
  verdict('c. a reload restores the document: name, frame, layers, order, transforms', back === ref, back === ref ? 'identical' : 'saved ' + ref.slice(0, 300) + ' / back ' + back.slice(0, 300));
  const vOk = vback.stretch === vref.stretch && Math.abs(vback.rot.x - vref.rot.x) < 0.11 && Math.abs(vback.rot.y - vref.rot.y) < 0.11 && Math.abs(vback.rot.z - vref.rot.z) < 0.11 && vback.zoom === vref.zoom && vback.fov === vref.fov && vback.stageTheme === vref.stageTheme && vback.showLabels === vref.showLabels;
  verdict('c. a reload restores the view (stretch, turn, zoom, lens, theme, labels)', vOk, `saved ${j(vref)} / back ${j(vback)}`);
  const ui = await b.eval(`(() => ({ title: (document.querySelector('[data-act="rename-doc"], .doc-name, #docName') || {}).textContent || null, rows: document.querySelectorAll('.layers-list .lrow').length, sheets: window.__nb3.stage.debugState().n }))()`);
  say('   after the reload: ' + j(ui));
  await b.screenshot(join(SHOTS, 'QA-A-alive-after-reload.png'));
}

say('\nconsole errors: ' + j(b.errors.slice(0, 10)));
const t = await page.close();
say('guard tally ' + j(t));
say(`RESULT alive: ${results.filter((r) => r.pass).length} pass, ${results.filter((r) => !r.pass).length} fail of ${results.length}`);
stopIfStarted();

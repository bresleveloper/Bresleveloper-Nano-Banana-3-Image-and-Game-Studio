// QA-B2-4-white.mjs — PLAN §7 item 4: white parts on the white stage. Screenshots + the layer's screen quad in QA-B2-assets/white-quads.json;
// the contrast numbers come from QA-B2-4-measure.py (PIL), run afterwards. Pages mode, 1440x900.
import { startPagesServer, openPage, openOut, sleep, fs, path, ASSETS, callLines } from './QA-B2-lib.mjs';
const say = openOut('4-white');
const before = callLines();
const srv = await startPagesServer();
const p = await openPage({ width: 1440, height: 900, name: 'white', url: srv.base + 'nano-banana-studio/image-studio/index.html?fresh=1&nointro=1' });
const b = p.b; const ev = (s) => b.eval(s);
const quads = [];
async function grab(name, note, layerName) {
  await sleep(900);
  const f = await p.shot('white-' + name);
  const q = layerName ? JSON.parse(await ev(`(() => { const { store, stage } = window.__nb3; const l = store.state.doc.layers.find((x) => x.name === ${JSON.stringify(layerName)}); const m = document.querySelector('#stageMount').getBoundingClientRect(); const pt = (fx, fy) => { const s = stage.framePointToScreen(l.id, fx, fy); return [s.x + m.x, s.y + m.y]; }; return JSON.stringify({ tl: pt(0, 0), br: pt(store.state.doc.frame.w, store.state.doc.frame.h), tr: pt(store.state.doc.frame.w, 0), bl: pt(0, store.state.doc.frame.h) }); })()`)) : null;
  quads.push({ name, file: f, layer: layerName, quad: q });
  say(`## ${name}: ${note}\n   ${f}\n   quad ${JSON.stringify(q)}`);
}
const setView = (v) => ev(`window.__nb3.store.setView(${JSON.stringify(v)}, { source: 'qa' }); window.__nb3.stage.renderNow(); true`);
try {
  await ev('window.__nb3.stage.setInstant(true); true');
  // the demo: its clouds layer, wall layout, straight on
  await setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 } });
  await grab('demo-wall-light', 'demo, wall layout, straight on, Light table', 'Clouds');
  await ev(`window.__nb3.store.setView({ showSheets: false }); window.__nb3.stage.renderNow(); true`);
  await grab('demo-wall-light-nosheets', 'same with Sheets switched off in View options', 'Clouds');
  await ev(`window.__nb3.store.setView({ showSheets: true, stageTheme: 'dark' }); window.__nb3.stage.renderNow(); true`);
  await grab('demo-wall-dark', 'same on the Darkroom stage', 'Clouds');
  // a real picture with white parts: Lighthouse bay (split by Nano Banana 3): white clouds, white lighthouse
  await ev(`window.__nb3.store.setView({ stageTheme: 'light' }); true`);
  await ev(`window.__nb3.actions.openSample('lighthouse-layers')`); await sleep(2200);
  await ev('window.__nb3.stage.setInstant(true); true');
  await setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 } });
  await grab('lh-wall-light', 'Lighthouse bay layers, wall layout, Light table; white Clouds and Lighthouse parts', 'Clouds');
  say('layer names: ' + await ev('JSON.stringify(window.__nb3.store.state.doc.layers.map((l) => l.name))'));
  quads.push({ name: 'lh-wall-light', layer: 'Lighthouse', file: quads[quads.length - 1].file, quad: JSON.parse(await ev(`(() => { const { store, stage } = window.__nb3; const l = store.state.doc.layers.find((x) => x.name === 'Lighthouse'); const m = document.querySelector('#stageMount').getBoundingClientRect(); const pt = (fx, fy) => { const s = stage.framePointToScreen(l.id, fx, fy); return [s.x + m.x, s.y + m.y]; }; return JSON.stringify({ tl: pt(0, 0), br: pt(store.state.doc.frame.w, store.state.doc.frame.h) }); })()`)) });
  await ev(`window.__nb3.store.setView({ showSheets: false }); window.__nb3.stage.renderNow(); true`);
  await grab('lh-wall-light-nosheets', 'Lighthouse bay layers, Sheets off', 'Clouds');
  quads.push({ name: 'lh-wall-light-nosheets', layer: 'Lighthouse', file: quads[quads.length - 1].file, quad: JSON.parse(await ev(`(() => { const { store, stage } = window.__nb3; const l = store.state.doc.layers.find((x) => x.name === 'Lighthouse'); const m = document.querySelector('#stageMount').getBoundingClientRect(); const pt = (fx, fy) => { const s = stage.framePointToScreen(l.id, fx, fy); return [s.x + m.x, s.y + m.y]; }; return JSON.stringify({ tl: pt(0, 0), br: pt(store.state.doc.frame.w, store.state.doc.frame.h) }); })()`)) });
  // the same picture in the usual three-quarter pose with sheets on
  await ev(`window.__nb3.store.setView({ showSheets: true }); true`);
  await setView({ stretch: 0.6, rot: { x: -14, y: -38, z: 0 } });
  await grab('lh-3q-light', 'Lighthouse bay layers, 60 % three-quarter (the white parts over the blue background sheet)', null);
  // the dark stage
  await ev(`window.__nb3.store.setView({ stageTheme: 'dark' }); true`);
  await setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 } });
  await grab('lh-wall-dark', 'Lighthouse bay layers, wall, Darkroom', 'Clouds');
  say('stage bg css: ' + await ev(`getComputedStyle(document.querySelector('#stage')).backgroundColor`));
} catch (e) { say('!! ' + (e.stack || e)); }
fs.writeFileSync(path.join(ASSETS, 'white-quads.json'), JSON.stringify(quads, null, 1));
await p.sync();
say('GUARD white: ' + JSON.stringify(p.tally()));
await p.close(); await srv.close();
say('calls.jsonl before ' + before + ' after ' + callLines());
process.exit(0);

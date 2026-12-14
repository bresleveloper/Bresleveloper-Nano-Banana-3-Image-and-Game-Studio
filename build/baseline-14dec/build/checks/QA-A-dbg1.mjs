import { ensureServer, openPage, openOut, say, j, installOpenHelper, sleep } from './QA-A-lib.mjs';
openOut('dbg1');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
await b.eval(`(async () => { await window.__qaOpen({ n: 6, w: 1200, h: 675, name: 'dbg' }); const { store, stage } = window.__nb3; store.setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); stage.rig.cancelMotion(); store.select(store.layers()[2].id); store.setTool('move'); return true; })()`);
await sleep(600);
const info = await b.eval(`(() => { const { stage, store } = window.__nb3; const d = stage.debugState(); const cr = stage.canvas.getBoundingClientRect(); return { cr: [cr.x, cr.y, cr.width, cr.height], sel: store.state.selection, tool: store.state.tool, sheets: d.sheets.map((s) => ({ id: s.id, c: s.corners && s.corners.map((p) => [Math.round(p.x), Math.round(p.y)]), vis: s.visible })), gizmoVisible: stage.gizmo.visible, ids: store.layers().map((l) => l.id + ':' + l.box.x + ',' + l.box.y + ',' + l.box.w + 'x' + l.box.h) }; })()`);
say(j(info));
const s = info.sheets.find((x) => x.id === info.sel);
const cx = info.cr[0] + (s.c[0][0] + s.c[2][0]) / 2;
const cy = info.cr[1] + (s.c[0][1] + s.c[2][1]) / 2;
say('centre of the selected sheet in page px: ' + cx + ',' + cy);
// hover to find the axis and pick
await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx, y: cy, button: 'none', buttons: 0 });
await sleep(200);
say('hover: gizmo axis ' + (await b.eval('window.__nb3.stage.gizmo.axis')) + ' cursor ' + (await b.eval('window.__nb3.stage.canvas.style.cursor')) + ' hoverPick ' + (await b.eval('String(window.__nb3.stage._hoverPick)')));
await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: cx, y: cy, button: 'left', buttons: 1, clickCount: 1 });
for (let i = 1; i <= 8; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: cx + i * 8, y: cy + i * 4, button: 'left', buttons: 1 }); await sleep(20); }
say('during: sel ' + (await b.eval('window.__nb3.store.state.selection')) + ' g.mode ' + (await b.eval('window.__nb3.stage._g && window.__nb3.stage._g.mode')) + ' rot ' + j(await b.eval('window.__nb3.store.state.view.rot')) + ' tx ' + j(await b.eval('window.__nb3.store.layers().map((l) => [l.t.x, l.t.y])')));
await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: cx + 64, y: cy + 32, button: 'left', buttons: 0, clickCount: 1 });
await sleep(200);
say('after: sel ' + (await b.eval('window.__nb3.store.state.selection')) + ' tx ' + j(await b.eval('window.__nb3.store.layers().map((l) => [l.t.x, l.t.y])')));
await page.close();

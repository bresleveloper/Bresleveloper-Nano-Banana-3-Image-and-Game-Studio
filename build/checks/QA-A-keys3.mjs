// QA-A dig 3, part 3: a locked layer under the pointer, Ctrl+Z in the middle of a drag, the wheel behind a dialog, focus restored after a dialog.
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep } from './QA-A-lib.mjs';

openOut('keys3');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);

async function fresh(stretch = 1) {
  await b.eval(`(async () => { await window.__qaOpen({ n: 6, w: 1200, h: 675, name: 'keys3' }); const { store, stage } = window.__nb3; store.setView({ stretch: ${stretch}, rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); stage.rig.cancelMotion(); store.select(store.layers()[2].id); store.setTool('orbit'); return true; })()`);
  await sleep(500);
}
const T = () => b.eval(`window.__nb3.store.layers().map((l) => ({ id: l.id, t: l.t, locked: l.locked, visible: l.visible }))`);
const SEL = () => b.eval(`window.__nb3.store.state.selection`);
const centreOfSelected = () => b.eval(`(() => { const { stage, store } = window.__nb3; const d = stage.debugState(); const cr = stage.canvas.getBoundingClientRect(); const id = store.state.selection; const s = d.sheets.find((x) => x.id === id); const c = s.corners; const L = store.layer(id); const fw = store.state.doc.frame.w, fh = store.state.doc.frame.h; const K = 1.08; const u = (L.box.x + L.box.w / 2 - fw / 2) / (fw * K) + 0.5; const v = (L.box.y + L.box.h / 2 - fh / 2) / (fh * K) + 0.5; return { x: cr.x + c[0].x + (c[1].x - c[0].x) * u, y: cr.y + c[0].y + (c[3].y - c[0].y) * v }; })()`);

// ---- K7b: a locked layer under the pointer at All the way (no overlaps), every tool
say('== K7b: the selected layer is locked; each tool is dragged on its sheet at All the way');
for (const tool of ['move', 'rotate', 'scale', 'orbit']) {
  await fresh(1);
  await b.eval(`(() => { const { store } = window.__nb3; const id = store.layers()[2].id; store.updateLayer(id, { locked: true }); store.select(id); store.setTool(${JSON.stringify(tool)}); return true; })()`);
  await sleep(300);
  const before = await T();
  const sel0 = await SEL();
  const p = await centreOfSelected();
  await b.drag(p.x, p.y, p.x + 90, p.y + 50);
  await sleep(250);
  const after = await T();
  const changed = before.map((x, i) => (JSON.stringify(x.t) !== JSON.stringify(after[i].t) ? i : -1)).filter((i) => i >= 0);
  const gizmo = await b.eval('window.__nb3.stage.gizmo.visible');
  const rot = await b.eval('window.__nb3.store.state.view.rot');
  say(`  tool ${tool}: layers whose transform changed ${j(changed)}; selection kept ${(await SEL()) === sel0}; gizmo shown ${gizmo}; deck rot ${j(rot)}`);
}
{
  await fresh(1);
  await b.eval(`(() => { const { store } = window.__nb3; const id = store.layers()[2].id; store.updateLayer(id, { locked: true }); store.select(id); return true; })()`);
  await sleep(300);
  const info = await b.eval(`(() => { const note = document.querySelector('#inspector .insp-note'); const f = [...document.querySelectorAll('#inspector .scrub')].map((e) => e.getAttribute('aria-disabled') || e.classList.contains('is-disabled')); const btn = [...document.querySelectorAll('#inspector .insp-actions .btn')].map((e) => e.disabled || e.getAttribute('aria-disabled')); return { noteHidden: note.hidden, noteText: note.textContent, fieldsDisabled: f, buttonsDisabled: btn }; })()`);
  say('  inspector for a locked layer: ' + j(info));
  // typing into a disabled field
  const r = await b.rect('#inspector .irow__fields--pos .scrub:nth-child(1)');
  await b.click(r.x + r.w - 22, r.y + r.h / 2);
  await sleep(400);
  const editing = await b.eval(`Boolean(document.querySelector('#inspector .scrub.is-editing'))`);
  say('  clicking the Position X field of a locked layer starts an edit: ' + editing);
}

// ---- K11b: Ctrl+Z in the middle of a drag with the Move tool, at All the way
say('\n== K11b: Ctrl+Z in the middle of a Move-tool drag');
for (const ctrlKey of ['z', 'y']) {
  await fresh(1);
  await b.eval(`window.__nb3.store.setTool('move')`);
  await sleep(300);
  const p = await centreOfSelected();
  const before = (await T())[2].t;
  const ev = (type, x, y, buttons) => b.send('Input.dispatchMouseEvent', { type, x, y, button: buttons || type === 'mouseReleased' ? 'left' : 'none', buttons, clickCount: 1 });
  await ev('mousePressed', p.x, p.y, 1);
  for (let i = 1; i <= 10; i++) { await ev('mouseMoved', p.x + i * 6, p.y + i * 3, 1); await sleep(16); }
  const mid = (await T())[2].t;
  await b.key(ctrlKey, { ctrl: true });
  await sleep(80);
  const afterKey = (await T())[2].t;
  for (let i = 11; i <= 20; i++) { await ev('mouseMoved', p.x + i * 6, p.y + i * 3, 1); await sleep(16); }
  const beforeRelease = (await T())[2].t;
  await ev('mouseReleased', p.x + 120, p.y + 60, 0);
  await sleep(250);
  const end = (await T())[2].t;
  const stack = await b.eval(`(() => { const { store } = window.__nb3; let n = 0; const seen = []; while (store.canUndo() && n < 10) { store.undo(); n++; seen.push(JSON.stringify(store.layers()[2].t)); } return { depth: n, last: seen[seen.length - 1] }; })()`);
  say(`  Ctrl+${ctrlKey.toUpperCase()} mid-drag: x/y start ${before.x}/${before.y}; mid ${mid.x}/${mid.y}; right after the key ${afterKey.x}/${afterKey.y}; before release ${beforeRelease.x}/${beforeRelease.y}; after release ${end.x}/${end.y}; undo stack depth after ${stack.depth}, bottom state ${stack.last}`);
}

// ---- K9b: the wheel and the keyboard behind an open dialog
say('\n== K9b: the wheel, the arrow keys and the digits with the Generate dialog open (opened with its button)');
await fresh(0.6);
{
  const gen = await b.rect('[data-act="generate"]');
  await b.eval(`document.querySelector('[data-act="generate"]').focus()`);
  await b.click(gen.cx, gen.cy);
  await sleep(400);
  const modal = await b.eval(`document.body.classList.contains('has-modal')`);
  const cr = await b.rect('#stageMount canvas');
  const z0 = await b.eval('window.__nb3.store.state.view.zoom');
  await b.wheel(cr.x + 300, cr.y + 300, -800);
  await b.wheel(cr.x + 300, cr.y + 300, -800);
  await sleep(300);
  const z1 = await b.eval('window.__nb3.store.state.view.zoom');
  const rig = await b.eval('window.__nb3.stage.rig.zoom');
  const still = await b.eval(`document.body.classList.contains('has-modal')`);
  say(`  modal open ${modal}; wheel over the dimmed stage: store zoom ${z0} -> ${z1}, rig zoom ${round(rig, 3)}; modal still open ${still}`);
  await b.key('Escape');
  await sleep(300);
  const back = await b.eval(`(() => { const a = document.activeElement; return a ? (a.getAttribute('data-act') || a.tagName) : null; })()`);
  say(`  after Escape the focus is on: ${back} (it was on the Generate button when the dialog opened)`);
  // open with the keyboard: Enter on the focused button
  await b.eval(`document.querySelector('[data-act="split"]').focus()`);
  await b.key('Enter');
  await sleep(400);
  const m2 = await b.eval(`document.body.classList.contains('has-modal')`);
  await b.key('Escape');
  await sleep(300);
  const back2 = await b.eval(`(() => { const a = document.activeElement; return a ? (a.getAttribute('data-act') || a.tagName) : null; })()`);
  say(`  Split opened with Enter (modal ${m2}); after Escape the focus is on: ${back2}`);
}

await b.screenshot(join(SHOTS, 'QA-A-keys3-end.png'));
say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));

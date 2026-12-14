// QA-A dig 3, part 2: key auto-repeat, locked layers, focus on the inspector fields, the dialog's focus trap and what the stage does behind a dialog.
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep, stopIfStarted } from './QA-A-lib.mjs';

openOut('keys2');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);

async function fresh() {
  await b.eval(`(async () => { await window.__qaOpen({ n: 6, w: 1200, h: 675, name: 'keys2' }); const { store, stage } = window.__nb3; store.setView({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); stage.rig.cancelMotion(); store.select(store.layers()[2].id); store.setTool('orbit'); window.__hist = 0; window.__layersEv = 0; if (!window.__wired) { window.__wired = true; store.on('history', () => { window.__hist++; }); store.on('layers', () => { window.__layersEv++; }); } return true; })()`);
  await sleep(350);
}
const S = () => b.eval(`(() => { const { store } = window.__nb3; const s = store.state; return { tool: s.tool, sel: s.selection, n: store.layers().length, vis: store.layers().map((l) => l.visible), lock: store.layers().map((l) => l.locked), t: store.layers().map((l) => l.t), spin: s.view.spin, stretch: s.view.stretch, rot: s.view.rot, zoom: s.view.zoom, canUndo: store.canUndo(), hist: window.__hist, ev: window.__layersEv, dl: (window.__downloads || []).length }; })()`);
const jsonEq = (a, c) => JSON.stringify(a) === JSON.stringify(c);
async function repeatKey({ key, code, vk, text, mods = 0, n = 10 }) {
  const base = { key, code, windowsVirtualKeyCode: vk, nativeVirtualKeyCode: vk, modifiers: mods };
  await b.send('Input.dispatchKeyEvent', text ? { type: 'keyDown', ...base, text } : { type: 'rawKeyDown', ...base });
  for (let i = 0; i < n; i++) await b.send('Input.dispatchKeyEvent', text ? { type: 'keyDown', ...base, text, autoRepeat: true } : { type: 'rawKeyDown', ...base, autoRepeat: true });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...base });
  await sleep(150);
}

// ---- K10: Hebrew yod (physical H) on a fresh document (the earlier FAIL came from layer 2 being hidden by an earlier probe)
say('== K10: Hebrew yod (physical H) on a fresh document');
await fresh();
{
  const a = await S();
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'י', code: 'KeyH', windowsVirtualKeyCode: 72, nativeVirtualKeyCode: 72, text: 'י' });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'י', code: 'KeyH', windowsVirtualKeyCode: 72, nativeVirtualKeyCode: 72 });
  await sleep(150);
  const c = await S();
  say(`  layer 2 visible before ${a.vis[2]} after ${c.vis[2]} -> ${a.vis[2] && !c.vis[2] ? 'hidden as on a Latin layout' : 'NOT hidden'}`);
}

// ---- K6: auto-repeat (a key held down)
say('\n== K6: a key held down (keydown with repeat = true, 10 repeats after the first press)');
for (const [label, spec, what] of [
  ['H (hide)', { key: 'h', code: 'KeyH', vk: 72, text: 'h' }, (a, c) => `visible ${a.vis[2]} -> ${c.vis[2]}, undo entries added ~${c.hist - a.hist}, layers events ${c.ev - a.ev}`],
  ['L (lock)', { key: 'l', code: 'KeyL', vk: 76, text: 'l' }, (a, c) => `locked ${a.lock[2]} -> ${c.lock[2]}, undo entries added ~${c.hist - a.hist}`],
  ['T (spin)', { key: 't', code: 'KeyT', vk: 84, text: 't' }, (a, c) => `spin ${a.spin} -> ${c.spin}`],
  ['Ctrl+D (duplicate)', { key: 'd', code: 'KeyD', vk: 68, mods: 2 }, (a, c) => `layers ${a.n} -> ${c.n}`],
  ['Ctrl+E (export PNG)', { key: 'e', code: 'KeyE', vk: 69, mods: 2 }, (a, c) => `downloads ${a.dl} -> ${c.dl}`],
  ['Ctrl+S (project file)', { key: 's', code: 'KeyS', vk: 83, mods: 2 }, (a, c) => `downloads ${a.dl} -> ${c.dl}`],
  ['Ctrl+O (open picker)', { key: 'o', code: 'KeyO', vk: 79, mods: 2 }, (a, c) => `file pickers opened ${c.pk - a.pk}`],
  ['F (frame)', { key: 'f', code: 'KeyF', vk: 70, text: 'f' }, (a, c) => `zoom ${a.zoom} -> ${c.zoom}`],
  ['3 (Right view)', { key: '3', code: 'Digit3', vk: 51, text: '3' }, (a, c) => `rot ${j(c.rot)}`],
]) {
  await fresh();
  const pk = () => b.eval('(window.__pickers || []).length');
  const a = { ...(await S()), pk: await pk() };
  await repeatKey(spec);
  await sleep(label.startsWith('Ctrl+E') ? 900 : 100);
  const c = { ...(await S()), pk: await pk() };
  say(`  ${label}: ${what(a, c)}`);
}
// arrow keys held: nudge
await fresh();
{
  const a = await S();
  await repeatKey({ key: 'ArrowRight', code: 'ArrowRight', vk: 39, n: 20 });
  const c = await S();
  say(`  ArrowRight held (21 events): layer 2 x ${a.t[2].x} -> ${c.t[2].x}; undo entries added ${c.hist - a.hist}`);
}
// comma held
await fresh();
{
  const a = await S();
  await repeatKey({ key: ',', code: 'Comma', vk: 188, text: ',', n: 30 });
  const c = await S();
  say(`  "," held (31 events): stretch ${a.stretch} -> ${c.stretch}`);
}

// ---- K7: a locked layer
say('\n== K7: a locked layer, selected');
await fresh();
{
  await b.eval(`(() => { const { store } = window.__nb3; store.updateLayer(store.layers()[2].id, { locked: true }); return true; })()`);
  const a = await S();
  const rows = [];
  for (const [label, k, o] of [['ArrowRight', 'ArrowRight', {}], ['Shift+ArrowLeft', 'ArrowLeft', { shift: true }], ['Delete', 'Delete', {}], ['Backspace', 'Backspace', {}], ['[', '[', {}], [']', ']', {}], ['M then drag', 'm', {}]]) {
    const before = await S();
    await b.key(k, o);
    await sleep(100);
    const after = await S();
    rows.push(`${label}: ${jsonEq(before.t, after.t) && before.n === after.n ? 'no change' : 'CHANGED t/n'}`);
  }
  say('  ' + rows.join('; '));
  // drag with the move tool over the locked sheet
  await b.eval(`window.__nb3.store.setTool('move')`);
  const rect = await b.eval(`(() => { const d = window.__nb3.stage.debugState(); const s = d.sheets.find((x) => x.id === window.__nb3.store.state.selection); const c = s.corners; return { x: (c[0].x + c[2].x) / 2, y: (c[0].y + c[2].y) / 2 }; })()`);
  const cr = await b.rect('#stageMount canvas');
  const before = await S();
  await b.drag(cr.x + rect.x, cr.y + rect.y, cr.x + rect.x + 80, cr.y + rect.y + 40);
  const after = await S();
  // Review fix (step 4): this compared the transforms of ALL layers and printed layer 2's, so a drag that picked another
  // sheet in front read "LAYER MOVED" with layer 2 unchanged. It now names which layers moved and whether the selection changed.
  const movedIdx = before.t.map((t, i) => (JSON.stringify(t) !== JSON.stringify(after.t[i]) ? i : -1)).filter((i) => i >= 0);
  say(`  Move tool, drag on the centre of the locked sheet: layers moved ${j(movedIdx)} (locked layer 2 ${movedIdx.includes(2) ? 'MOVED' : 'did not move'}); selection ${after.sel === before.sel ? 'kept' : 'changed to another layer'}; gizmo visible: ${await b.eval('window.__nb3.stage.gizmo.visible')}`);
  const inspector = await b.eval(`(() => { const f = document.querySelector('#inspector .scrub'); return { disabled: f ? f.getAttribute('aria-disabled') : null, note: !document.querySelector('#inspector .insp-note').hidden }; })()`);
  say('  inspector shows the locked note and disabled fields: ' + j(inspector));
}

// ---- K8: focus on an inspector field
say('\n== K8: focus on an inspector field (Position X)');
await fresh();
{
  const fieldSel = '#inspector .irow__fields--pos .scrub:nth-child(1)';
  const sel = (suffix = '') => fieldSel + suffix;
  await b.eval(`document.querySelector(${JSON.stringify(fieldSel)}).focus()`);
  const a = await S();
  await b.key('h');
  await sleep(100);
  const afterH = await S();
  say(`  focus on the field, press H: layer 2 visible ${a.vis[2]} -> ${afterH.vis[2]} (a shortcut works from a field that is not being edited)`);
  await b.key('h');
  await b.key('ArrowUp');
  await b.key('ArrowUp', { shift: true });
  await sleep(100);
  const afterUp = await S();
  say(`  ArrowUp + Shift+ArrowUp on the field: x ${a.t[2].x} -> ${afterUp.t[2].x} (expected +1 then +10); undo entries ${afterUp.hist - a.hist}`);
  // digits start an edit
  await b.key('5');
  const editing = await b.eval(`Boolean(document.querySelector(${JSON.stringify(sel(' input'))})) && document.querySelector(${JSON.stringify(sel(' input'))}).value`);
  say('  key 5 starts an edit with the text: ' + j(editing));
  for (const k of ['h', 'l', 'Delete', 't', 'o', 'm', 'f', ',', '.']) await b.key(k);
  const typed = await b.eval(`document.querySelector(${JSON.stringify(sel(' input'))}) ? document.querySelector(${JSON.stringify(sel(' input'))}).value : null`);
  const mid = await S();
  say(`  while editing, keys h l Delete t o m f , . -> input text ${j(typed)}; layer 2 visible ${mid.vis[2]}, locked ${mid.lock[2]}, layers ${mid.n}, tool ${mid.tool}`);
  await b.key('Escape');
  await sleep(100);
  const after = await S();
  say(`  Escape cancels: x back to ${after.t[2].x} (before the edit ${afterUp.t[2].x}); selection ${after.sel === a.sel ? 'kept' : 'LOST'}`);
}

// ---- K9: the focus trap and the stage behind a dialog
say('\n== K9: Generate dialog open: focus trap and the stage behind it');
await fresh();
{
  await b.eval('window.__nb3.actions.showGenerate(); true');
  await sleep(350);
  const within = () => b.eval(`(() => { const a = document.activeElement; return { inside: Boolean(a && a.closest('#modalRoot')), tag: a && a.tagName, text: a && (a.textContent || a.getAttribute('aria-label') || '').slice(0, 24) }; })()`);
  const trail = [];
  for (let i = 0; i < 14; i++) { await b.key('Tab'); trail.push((await within()).inside); }
  for (let i = 0; i < 14; i++) { await b.key('Tab', { shift: true }); trail.push((await within()).inside); }
  say(`  28 Tab / Shift+Tab presses, focus stayed inside the dialog every time: ${trail.every(Boolean)} (${trail.filter(Boolean).length} of ${trail.length})`);
  // the stage behind the dialog
  const before = await S();
  const cr = await b.rect('#stageMount canvas');
  await b.drag(cr.x + 150, cr.y + 300, cr.x + 350, cr.y + 360);
  await b.wheel(cr.x + 300, cr.y + 300, -600);
  await sleep(200);
  const after = await S();
  say(`  drag + wheel on the stage behind the open dialog: rot ${j(before.rot)} -> ${j(after.rot)}, zoom ${before.zoom} -> ${after.zoom}`);
  const topEl = await b.eval(`(() => { const cr = document.querySelector('#stageMount canvas').getBoundingClientRect(); const e = document.elementFromPoint(cr.x + 150, cr.y + 300); return e ? e.tagName + '#' + e.id + '.' + e.className : null; })()`);
  say('  element under the pointer at that spot: ' + topEl);
  // keyboard focus: shift+Tab from the first element must not leave
  await b.key('Escape');
  await sleep(250);
  const closed = await b.eval(`document.body.classList.contains('has-modal')`);
  const back = await b.eval(`(() => { const a = document.activeElement; return a ? a.tagName + '.' + (a.className || '') + ' ' + (a.getAttribute('data-act') || '') : null; })()`);
  say(`  after Escape: modal closed ${!closed}; focus returned to ${back}`);
}

// ---- K11: Escape with a layer selected and nothing else open; Escape while a gizmo drag is held
say('\n== K11: Ctrl+Z pressed in the middle of a gizmo drag');
await fresh();
{
  await b.eval(`window.__nb3.store.setTool('move')`);
  await sleep(200);
  const cr = await b.rect('#stageMount canvas');
  // Review fix (step 4): the press was at the centre of the sheet's pane, which is transparent there (the layer's picture is
  // a small box), so the press orbited the deck and the layer never moved: the test proved nothing. It now presses on the
  // centre of the layer's own box (the same mapping as QA-A-keys3's centreOfSelected, pane = frame x 1.08).
  const info = await b.eval(`(() => { const { stage, store } = window.__nb3; const d = stage.debugState(); const id = store.state.selection; const s = d.sheets.find((x) => x.id === id); const c = s.corners; const L = store.layer(id); const fw = store.state.doc.frame.w, fh = store.state.doc.frame.h; const K = 1.08; const u = (L.box.x + L.box.w / 2 - fw / 2) / (fw * K) + 0.5; const v = (L.box.y + L.box.h / 2 - fh / 2) / (fh * K) + 0.5; return { cx: c[0].x + (c[1].x - c[0].x) * u, cy: c[0].y + (c[3].y - c[0].y) * v }; })()`);
  // press on the layer's picture (layer drag), move, undo, move more, release
  const x0 = cr.x + info.cx;
  const y0 = cr.y + info.cy;
  const a = await S();
  await b.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x0, y: y0, button: 'left', buttons: 1, clickCount: 1 });
  for (let i = 1; i <= 10; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + i * 6, y: y0 + i * 3, button: 'left', buttons: 1 }); await sleep(16); }
  const during = await S();
  await b.key('z', { ctrl: true });
  await sleep(60);
  const afterUndo = await S();
  for (let i = 11; i <= 20; i++) { await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x0 + i * 6, y: y0 + i * 3, button: 'left', buttons: 1 }); await sleep(16); }
  await b.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x0 + 120, y: y0 + 60, button: 'left', buttons: 0, clickCount: 1 });
  await sleep(200);
  const end = await S();
  say(`  layer 2 t.x/t.y: start ${a.t[2].x}/${a.t[2].y}; mid-drag ${during.t[2].x}/${during.t[2].y}; right after Ctrl+Z ${afterUndo.t[2].x}/${afterUndo.t[2].y}; after releasing ${end.t[2].x}/${end.t[2].y}; can undo now: ${end.canUndo}`);
  await b.key('z', { ctrl: true });
  await sleep(100);
  const endUndo = await S();
  say(`  one more Ctrl+Z gives x/y ${endUndo.t[2].x}/${endUndo.t[2].y} (the start was ${a.t[2].x}/${a.t[2].y})`);
}

await b.screenshot(join(SHOTS, 'QA-A-keys2-end.png'));
say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));
stopIfStarted();

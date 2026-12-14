// QA-A area 3 (PLAN.md §5.3): layer edits and undo, in the real page (not debug mode).
//   Part 1: each edit once through the interface: move / rotate / scale by the gizmo's own handles and by the inspector,
//           reorder (key and drag in the list), hide, lock, rename (Latin and Hebrew), duplicate, delete; each must change
//           the document as asked and add exactly one undo step.
//   Part 2: thirty seeded random edits (interface and store calls mixed); after each the document is recorded. Thirty undos
//           must walk back through every recorded state to the first document exactly; thirty redos must walk forward to the
//           last one exactly. The layers list on screen must match the store at the end.
//   Part 3: an overflowing number typed in the inspector (the view-field NaN of QA-A-rot.mjs, here on a layer).
//   node build/checks/QA-A-edit.mjs
import { ensureServer, openPage, openOut, say, j, installOpenHelper, sleep, round, SHOTS, join, stopIfStarted } from './QA-A-lib.mjs';

openOut('edit');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
const results = [];
const verdict = (name, pass, detail) => { results.push({ name, pass }); say(`${pass ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };

await b.eval(`(async () => { await window.__qaOpen({ n: 6, w: 1200, h: 675, name: 'edit', seed: 11 }); const { store, stage } = window.__nb3; store.setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); stage.rig.cancelMotion(); return true; })()`);
await sleep(900);

const DOC = `JSON.stringify(window.__nb3.store.layers().map((l) => ({ id: l.id, name: l.name, visible: l.visible, locked: l.locked, kind: l.kind, t: l.t, box: l.box })))`;
const doc = async () => JSON.parse(await b.eval(DOC));
const sel = () => b.eval('window.__nb3.store.state.selection');
// "Exactly one undo step": one undo must give the state before the edit, and one redo the state after it.
async function oneStep(before, after) {
  const u = await b.eval('window.__nb3.store.undo()');
  const backOnce = await doc();
  await b.eval('window.__nb3.store.redo()');
  const fwd = await doc();
  return u && j(backOnce) === j(before) && j(fwd) === j(after);
}
const canvasRect = await b.rect('#stageMount canvas');
const layerCentre = (id) => b.eval(`(() => { const { stage, store } = window.__nb3; const L = store.layer(${j(id)}); const p = stage.layerPointToScreen(${j(id)}, L.box.x + L.box.w / 2, L.box.y + L.box.h / 2); const cr = stage.canvas.getBoundingClientRect(); return { x: cr.x + p.x, y: cr.y + p.y }; })()`);
async function findHandle(id, accept) {
  const c = await layerCentre(id);
  for (let r = 14; r <= 150; r += 6) {
    for (let a = 0; a < 360; a += 12) {
      const x = c.x + r * Math.cos((a * Math.PI) / 180);
      const y = c.y + r * Math.sin((a * Math.PI) / 180);
      if (x < canvasRect.x + 2 || y < canvasRect.y + 2 || x > canvasRect.x + canvasRect.w - 2 || y > canvasRect.y + canvasRect.h - 2) continue;
      await b.move(x, y);
      const axis = await b.eval('window.__nb3.stage.gizmo.axis');
      if (axis && accept(axis)) return { x, y, axis };
    }
  }
  return null;
}
async function select(i) {
  return b.eval(`(() => { const { store } = window.__nb3; const id = store.layers()[${i}].id; store.select(id); document.activeElement && document.activeElement.blur(); return id; })()`);
}
async function typeField(selector, text) {
  const r = await b.rect(selector);
  if (!r) return false;
  await b.click(r.x + r.w - 22, r.y + r.h / 2);
  try { await b.waitFor(`document.querySelector(${j(selector + ' input')})`, 2000); } catch { return false; }
  await b.eval(`document.querySelector(${j(selector + ' input')}).select()`);
  await b.type(text);
  await b.key('Enter');
  await sleep(150);
  return true;
}
const rowSel = (id) => `.lrow[data-id="${id}"]`;
async function clickRow(id, part) {
  await b.eval(`document.querySelector(${j(rowSel(id))}).scrollIntoView({ block: 'center' })`);
  await sleep(80);
  return b.clickOn(rowSel(id) + ' ' + part);
}

// ============================== part 1
say('== part 1: each edit through the interface');
async function uiEdit(name, prep, act, expect) {
  await prep();
  const before = await doc();
  await act();
  await sleep(250);
  const after = await doc();
  const ok = expect(before, after);
  const step = ok ? await oneStep(before, after) : false;
  verdict('1. ' + name, ok && step, `changed as asked ${ok}; exactly one undo step (undo gives the state before, redo the state after) ${step}`);
  return { before, after };
}
const T = (d, id) => d.find((l) => l.id === id).t;
let id2 = null;

for (const [tool, accept, label, check] of [
  ['move', (a) => a === 'X', 'gizmo move (X arrow)', (bt, at) => Math.abs(at.x - bt.x) > 5 && Math.abs(at.y - bt.y) < 1],
  ['rotate', (a) => ['X', 'Y', 'Z', 'E'].includes(a), 'gizmo rotate (a ring)', (bt, at) => ['rx', 'ry', 'rz'].some((k) => Math.abs(at[k] - bt[k]) > 1)],
  ['scale', (a) => ['X', 'Y', 'XY', 'XYZ'].includes(a), 'gizmo scale (a handle)', (bt, at) => Math.abs(at.sx - bt.sx) > 0.01 || Math.abs(at.sy - bt.sy) > 0.01],
]) {
  let handle = null;
  await uiEdit(label, async () => {
    id2 = await select(2);
    await b.eval(`window.__nb3.store.setTool(${j(tool)}); true`);
    await sleep(300);
    handle = await findHandle(id2, accept);
    say(`   handle for ${tool}: ${j(handle)}`);
  }, async () => {
    if (!handle) return;
    await b.drag(handle.x, handle.y, handle.x + 70, handle.y + 35, { steps: 14, pause: 16 });
  }, (bd, ad) => Boolean(handle) && check(T(bd, id2), T(ad, id2)));
}
await uiEdit('move by dragging the layer itself (Move tool)', async () => {
  id2 = await select(2);
  await b.eval(`window.__nb3.store.setTool('move'); true`);
  await sleep(200);
}, async () => {
  const c = await layerCentre(id2);
  // the gizmo sits on the centre; press a little inside the picture, off the handles
  await b.drag(c.x - 18, c.y + 14, c.x + 60, c.y + 50, { steps: 12, pause: 16 });
}, (bd, ad) => Math.abs(T(ad, id2).x - T(bd, id2).x) > 5 && Math.abs(T(ad, id2).y - T(bd, id2).y) > 5);

for (const [label, selector, text, check] of [
  ['inspector Position X = 123', '#inspector .irow__fields--pos .scrub:nth-child(1)', '123', (t) => t.x === 123],
  ['inspector Rotation Z = 45', '#inspector .irow__fields--rot .scrub:nth-child(3)', '45', (t) => t.rz === 45],
  ['inspector Scale W = 150 (proportions linked)', '#inspector .irow__fields--scale .scrub:nth-child(1)', '150', (t) => Math.abs(t.sx - 1.5) < 1e-9 && Math.abs(t.sy - 1.5) < 1e-9],
  ['inspector Depth = -40', '#inspector .irow__fields--one .scrub', '-40', (t) => t.z === -40],
]) {
  await uiEdit(label, async () => { id2 = await select(3); await b.eval(`window.__nb3.store.setTool('orbit'); true`); await sleep(150); },
    () => typeField(selector, text), (bd, ad) => check(T(ad, id2)));
}
await uiEdit('reorder with ] (one place nearer)', async () => { id2 = await select(1); }, () => b.key(']'), (bd, ad) => ad.findIndex((l) => l.id === id2) === bd.findIndex((l) => l.id === id2) + 1);
await uiEdit('reorder with [ (one place farther)', async () => { id2 = await select(3); }, () => b.key('['), (bd, ad) => ad.findIndex((l) => l.id === id2) === bd.findIndex((l) => l.id === id2) - 1);
await uiEdit('reorder by dragging a row in the layers list (two rows down)', async () => { id2 = await select(4); }, async () => {
  await b.eval(`document.querySelector(${j(rowSel(id2))}).scrollIntoView({ block: 'center' })`);
  await sleep(80);
  const r = await b.rect(rowSel(id2) + ' .lrow__thumb');
  await b.drag(r.cx, r.cy, r.cx, r.cy + r.h * 2.6 + 8, { steps: 16, pause: 20, hold: 120 });
}, (bd, ad) => ad.findIndex((l) => l.id === id2) === bd.findIndex((l) => l.id === id2) - 2);
await uiEdit('hide with the eye button', async () => { id2 = await select(2); }, () => clickRow(id2, '.lrow__eye'), (bd, ad) => ad.find((l) => l.id === id2).visible === false);
await uiEdit('show again with the eye button', async () => {}, () => clickRow(id2, '.lrow__eye'), (bd, ad) => ad.find((l) => l.id === id2).visible === true);
await uiEdit('lock with the lock button', async () => { id2 = await select(2); }, () => clickRow(id2, '.lrow__lock'), (bd, ad) => ad.find((l) => l.id === id2).locked === true);
await uiEdit('unlock with the lock button', async () => {}, () => clickRow(id2, '.lrow__lock'), (bd, ad) => ad.find((l) => l.id === id2).locked === false);
await uiEdit('rename by double-click (Latin)', async () => { id2 = await select(2); }, async () => {
  await b.eval(`document.querySelector(${j(rowSel(id2))}).scrollIntoView({ block: 'center' })`);
  const r = await b.rect(rowSel(id2) + ' .lrow__name');
  await b.click(r.cx, r.cy, { count: 2 });
  await sleep(150);
  await b.eval(`document.querySelector('.lrow__rename') && document.querySelector('.lrow__rename').select()`);
  await b.type('Sky and hills');
  await b.key('Enter');
}, (bd, ad) => ad.find((l) => l.id === id2).name === 'Sky and hills');
const HEB = 'שמיים כחולים 2';
await uiEdit('rename with F2 (Hebrew)', async () => { id2 = await select(3); }, async () => {
  await b.key('F2');
  await sleep(120);
  await b.eval(`document.querySelector('.lrow__rename') && document.querySelector('.lrow__rename').select()`);
  await b.type(HEB);
  await b.key('Enter');
}, (bd, ad) => ad.find((l) => l.id === id2).name === HEB);
{
  const shown = await b.eval(`(() => { const id = ${j(id2)}; const row = document.querySelector('.lrow[data-id="' + id + '"] .lrow__name'); const tags = [...document.querySelectorAll('#labels > *')].map((t) => t.textContent); const insp = document.querySelector('#inspector .insp-name'); return { row: row && row.textContent, rowDir: row && getComputedStyle(row).direction, tag: tags.find((t) => t.includes('שמיים')) || null, insp: insp && insp.textContent }; })()`);
  verdict('1. the Hebrew name shows in the row, the inspector and the name tag', shown.row === HEB && shown.insp === HEB && shown.tag !== null, j(shown));
}
await uiEdit('duplicate with Ctrl+D', async () => { id2 = await select(2); }, () => b.key('d', { ctrl: true }), (bd, ad) => ad.length === bd.length + 1 && ad[bd.findIndex((l) => l.id === id2) + 1].name.endsWith(' copy'));
await uiEdit('duplicate from the row menu', async () => { id2 = await select(1); }, async () => {
  await clickRow(id2, '.lrow__more');
  await sleep(200);
  await b.eval(`[...document.querySelectorAll('.menu__item')].find((e) => e.textContent.trim() === 'Duplicate').click(); true`);
}, (bd, ad) => ad.length === bd.length + 1);
await uiEdit('delete with the Delete key', async () => { id2 = await select(2); }, () => b.key('Delete'), (bd, ad) => ad.length === bd.length - 1 && !ad.some((l) => l.id === id2));
await uiEdit('delete from the row menu', async () => { id2 = await select(1); }, async () => {
  await clickRow(id2, '.lrow__more');
  await sleep(200);
  await b.eval(`[...document.querySelectorAll('.menu__item')].find((e) => e.textContent.trim() === 'Delete').click(); true`);
}, (bd, ad) => ad.length === bd.length - 1 && !ad.some((l) => l.id === id2));

// ============================== part 2
say('\n== part 2: thirty random edits, thirty undos, thirty redos');
await b.eval(`(async () => { await window.__qaOpen({ n: 7, w: 1200, h: 675, name: 'undo30', seed: 23 }); const { store, stage } = window.__nb3; store.setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 } }, { source: 'qa' }); stage.rig.cancelMotion(); store.setTool('orbit'); return true; })()`);
await sleep(600);
let seed = 777;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
const pickInt = (n) => Math.floor(rnd() * n);
const NAMES = ['Sun', 'Moon', 'עץ', 'בית אדום', 'שמש', 'Hill 2', 'ענן לבן', 'Gate'];
const trail = [await doc()];
const ops = [];
const OPS = ['move', 'rot', 'scale', 'opacity', 'depth', 'rename', 'renameUi', 'hideKey', 'lockClick', 'reorderKey', 'reorderStore', 'duplicateKey', 'deleteKey', 'nudgeKey', 'inspectorX', 'gizmoMove'];
for (let k = 0; k < 30; k++) {
  const cur = trail[trail.length - 1];
  const unlocked = cur.map((l, i) => (l.locked ? -1 : i)).filter((i) => i >= 0);
  let op = OPS[pickInt(OPS.length)];
  if (op === 'deleteKey' && cur.length <= 4) op = 'move';
  if (op === 'duplicateKey' && cur.length >= 12) op = 'rot';
  const i = (op === 'lockClick' || op === 'hideKey' || op === 'rename' || op === 'renameUi' || op === 'reorderKey' || op === 'reorderStore') ? pickInt(cur.length) : unlocked[pickInt(unlocked.length)];
  const id = cur[i].id;
  const v = Math.round((rnd() - 0.5) * 600);
  await b.eval(`(() => { document.activeElement && document.activeElement.blur(); window.__nb3.store.setTool('orbit'); return true; })()`);
  switch (op) {
    case 'move': await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { t: { x: ${v}, y: ${Math.round(v / 3) + 1} } }, { label: 'qa move' })`); break;
    case 'rot': await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { t: { rz: ${(v % 170) + 3}, rx: ${(v % 40) + 1} } }, { label: 'qa rot' })`); break;
    case 'scale': await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { t: { sx: ${round(0.3 + rnd() * 2, 3)}, sy: ${round(0.3 + rnd() * 2, 3)} } }, { label: 'qa scale' })`); break;
    case 'opacity': await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { t: { opacity: ${round(0.1 + rnd() * 0.8, 3)} } }, { label: 'qa opacity' })`); break;
    case 'depth': await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { t: { z: ${v + 7} } }, { label: 'qa depth' })`); break;
    case 'rename': await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { name: ${j(NAMES[pickInt(NAMES.length)] + ' ' + k)} }, { label: 'qa rename' })`); break;
    case 'renameUi': {
      await b.eval(`window.__nb3.store.select(${j(id)}); true`);
      await b.key('F2'); await sleep(100);
      await b.eval(`document.querySelector('.lrow__rename') && document.querySelector('.lrow__rename').select()`);
      await b.type(NAMES[pickInt(NAMES.length)] + ' ' + k + ' ui'); await b.key('Enter');
      break;
    }
    case 'hideKey': await b.eval(`window.__nb3.store.select(${j(id)}); true`); await b.key('h'); break;
    case 'lockClick': await b.eval(`window.__nb3.store.select(${j(id)}); true`); await clickRow(id, '.lrow__lock'); break;
    case 'reorderKey': await b.eval(`window.__nb3.store.select(${j(id)}); true`); await b.key(i === cur.length - 1 ? '[' : ']'); break;
    case 'reorderStore': { const to = (i + 1 + pickInt(cur.length - 1)) % cur.length; await b.eval(`window.__nb3.store.reorderLayer(${j(id)}, ${to})`); break; }
    case 'duplicateKey': await b.eval(`window.__nb3.store.select(${j(id)}); true`); await b.key('d', { ctrl: true }); break;
    case 'deleteKey': await b.eval(`window.__nb3.store.select(${j(id)}); true`); await b.key('Delete'); break;
    case 'nudgeKey': await b.eval(`window.__nb3.store.select(${j(id)}); true`); await b.key(rnd() < 0.5 ? 'ArrowRight' : 'ArrowDown', { shift: rnd() < 0.5 }); break;
    case 'inspectorX': {
      await b.eval(`window.__nb3.store.select(${j(id)}); true`); await sleep(80);
      const cx = T(cur, id).x;
      await typeField('#inspector .irow__fields--pos .scrub:nth-child(1)', String(cx === v ? v + 1 : v));
      break;
    }
    case 'gizmoMove': {
      const visible = cur[i].visible;
      if (!visible) { await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { t: { y: ${v} } }, { label: 'qa move' })`); op = 'move(hidden)'; break; }
      await b.eval(`(() => { const { store } = window.__nb3; store.select(${j(id)}); store.setTool('move'); return true; })()`);
      await sleep(200);
      const h = await findHandle(id, (a) => a === 'X' || a === 'Y');
      if (h) await b.drag(h.x, h.y, h.x + 40 + pickInt(40), h.y + 20, { steps: 10, pause: 16 });
      else { await b.eval(`window.__nb3.store.updateLayer(${j(id)}, { t: { x: ${v} } }, { label: 'qa move' })`); op = 'move(no handle)'; }
      break;
    }
  }
  await sleep(120);
  const now = await doc();
  const changed = j(now) !== j(cur);
  ops.push(op + (changed ? '' : '(NO CHANGE)') + '@' + i);
  trail.push(now);
}
say('   ops: ' + ops.join(', '));
const noChange = ops.filter((o) => o.includes('NO CHANGE')).length;
let undoOk = 0;
const undoBad = [];
for (let k = 1; k <= 30; k++) {
  const r = await b.eval('window.__nb3.store.undo()');
  const now = await doc();
  if (r && j(now) === j(trail[30 - k])) undoOk++; else undoBad.push(k);
}
const firstBack = j(await doc()) === j(trail[0]);
const extra = await b.eval('window.__nb3.store.canUndo()');
let redoOk = 0;
const redoBad = [];
for (let k = 1; k <= 30; k++) {
  const r = await b.eval('window.__nb3.store.redo()');
  const now = await doc();
  if (r && j(now) === j(trail[k])) redoOk++; else redoBad.push(k);
}
const lastBack = j(await doc()) === j(trail[30]);
verdict('2. thirty random edits each changed the document', noChange === 0, `${30 - noChange} of 30 changed it`);
verdict('2. thirty undos walk back through every state to the first document exactly', undoOk === 30 && firstBack, `${undoOk} of 30 steps matched; first document back exactly ${firstBack}; mismatched steps ${j(undoBad)}; undo still possible after 30: ${extra} (the document was opened with setDoc, so expected false)`);
verdict('2. thirty redos walk forward to the last document exactly', redoOk === 30 && lastBack, `${redoOk} of 30 steps matched; last document exactly ${lastBack}; mismatched steps ${j(redoBad)}`);
const listOk = await b.eval(`(() => { const names = [...document.querySelectorAll('.layers-list .lrow')].map((r) => r.querySelector('.lrow__name') ? r.querySelector('.lrow__name').textContent : null); const store = window.__nb3.store.layers().map((l) => l.name).reverse(); return { same: JSON.stringify(names) === JSON.stringify(store), names: names.length, store: store.length }; })()`);
verdict('2. the layers list on screen matches the store after the redos', listOk.same, j(listOk));
const sheetsOk = await b.eval(`(() => { const d = window.__nb3.stage.debugState(); const L = window.__nb3.store.layers(); return d.sheets.length === L.length && d.sheets.every((s, i) => s.id === L[i].id && s.visible === L[i].visible); })()`);
verdict('2. the stage holds the same sheets, in order and visibility, as the store', sheetsOk, String(sheetsOk));

// ============================== part 3
say('\n== part 3: an overflowing number typed into the inspector');
for (const [label, selector, key] of [['Position X <- 400 nines', '#inspector .irow__fields--pos .scrub:nth-child(1)', 'x'], ['Rotation Z <- 400 nines', '#inspector .irow__fields--rot .scrub:nth-child(3)', 'rz'], ['Scale W <- 400 nines', '#inspector .irow__fields--scale .scrub:nth-child(1)', 'sx']]) {
  const id = await select(2);
  await b.eval(`(() => { const s = window.__nb3.store; s.updateLayer(${j(id)}, { locked: false, visible: true, t: { x: 0, rz: 0, sx: 1, sy: 1 } }); return true; })()`);
  await sleep(150);
  await typeField(selector, '9'.repeat(400));
  await sleep(150);
  const r = await b.eval(`(() => { const L = window.__nb3.store.layer(${j(id)}); const d = window.__nb3.stage.debugState(); const s = d.sheets.find((x) => x.id === L.id); return { v: L.t[${j(key)}], finite: Number.isFinite(L.t[${j(key)}]), cornersFinite: Boolean(s.corners) && s.corners.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y)), shown: document.querySelector(${j(selector + ' .scrub__value')}) ? document.querySelector(${j(selector + ' .scrub__value')}).textContent : null, json: JSON.stringify(L.t) }; })()`);
  verdict(`3. ${label}: the layer keeps a finite number`, r.finite, `t.${key} = ${r.v}; field shows ${j(r.shown)}; the sheet's corners finite ${r.cornersFinite}; as JSON ${r.json}`);
}
await b.screenshot(join(SHOTS, 'QA-A-edit-after-overflow.png'));

say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));
say(`RESULT edit: ${results.filter((r) => r.pass).length} pass, ${results.filter((r) => !r.pass).length} fail of ${results.length}`);
stopIfStarted();

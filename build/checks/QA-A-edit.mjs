// QA-A group 3: layer edits and undo.
//   E1  thirty seeded random edits through the store (move, rotate, scale, reorder, hide, lock, rename incl. Hebrew, duplicate, delete),
//       then thirty undos: every step equals the state recorded before that edit, the last equals the first document;
//       then thirty redos: every step equals the recorded state, the last equals the last document.
//   E2  the same by hand: gizmo drag (move, rotate, scale), inspector typed values, F2 rename (Hebrew), H, L, Ctrl+D, Delete,
//       a layer-row drag to reorder; each is undone with Ctrl+Z to exactly its "before", then all undone / all redone.
//   E3  junk typed into the inspector (NaN, text, huge, negative, Hebrew digits): the layer stays finite.
//   node build/checks/QA-A-edit.mjs
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep } from './QA-A-lib.mjs';

openOut('edit');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&zoom=1' });
const { b } = page;
await installOpenHelper(page);
const results = [];
const verdict = (id, ok, text) => { results.push({ id, ok }); say(`${ok ? 'PASS' : 'FAIL'} ${id}: ${text}`); };

await b.eval(`window.__DOC = () => { const { store } = window.__nb3; return JSON.stringify({ n: store.layers().length, layers: store.layers().map((l) => [l.id, l.name, l.visible, l.locked, l.kind, ['x','y','z','rx','ry','rz','sx','sy','opacity'].map((k) => l.t[k])]) }); };
  window.__HIST = () => { const { store } = window.__nb3; return { canUndo: store.canUndo(), canRedo: store.canRedo() }; }; true`);
const DOC = () => b.eval('window.__DOC()');
const diffDocs = (a, c) => { const A = JSON.parse(a), C = JSON.parse(c); const out = []; if (A.n !== C.n) out.push('count ' + A.n + '->' + C.n); const m = new Map(C.layers.map((l) => [l[0], l])); for (const l of A.layers) { const o = m.get(l[0]); if (!o) { out.push(l[0] + ' missing'); continue; } if (JSON.stringify(o) !== JSON.stringify(l)) out.push(l[0] + ' ' + JSON.stringify(l.slice(1)) + ' vs ' + JSON.stringify(o.slice(1))); } const ia = A.layers.map((l) => l[0]).join(), ic = C.layers.map((l) => l[0]).join(); if (ia !== ic) out.push('order ' + ia + ' vs ' + ic); return out; };

// ---------------------------------------------------------------- E1
await b.eval(`window.__nb3.stage.setInstant(true); window.__qaOpen({ n: 8, w: 1200, h: 675, name: 'edit' })`);
await sleep(400);
{
  let seed = 31337; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  const states = [await DOC()];
  const log = [];
  const NAMES = ['שכבה ראשונה', 'Cloud 2', 'עיר Night', 'x', 'דגל', 'Part ג'];
  for (let k = 0; k < 30; k++) {
    const kind = ['move', 'rotate', 'scale', 'reorder', 'hide', 'lock', 'rename', 'duplicate', 'delete'][Math.floor(rnd() * 9)];
    const r = await b.eval(`(() => {
      const { store } = window.__nb3; const ls = store.layers(); const pick = ls[Math.floor(${rnd()} * ls.length)];
      const kind = ${JSON.stringify(kind)}; let ok = true;
      if (kind === 'move') ok = store.updateLayer(pick.id, { t: { x: ${Math.round(rnd() * 400 - 200)}, y: ${Math.round(rnd() * 300 - 150)}, z: ${Math.round(rnd() * 60)} } }, { label: 'Move layer' });
      else if (kind === 'rotate') ok = store.updateLayer(pick.id, { t: { rx: ${Math.round(rnd() * 90 - 45)}, ry: ${Math.round(rnd() * 90 - 45)}, rz: ${Math.round(rnd() * 180 - 90)} } }, { label: 'Rotate layer' });
      else if (kind === 'scale') ok = store.updateLayer(pick.id, { t: { sx: ${round(0.3 + rnd() * 1.5, 3)}, sy: ${round(0.3 + rnd() * 1.5, 3)} } }, { label: 'Scale layer' });
      else if (kind === 'reorder') { const to = (ls.indexOf(pick) + 1 + ${Math.floor(rnd() * 7)}) % ls.length; ok = store.reorderLayer(pick.id, to); }
      else if (kind === 'hide') ok = store.updateLayer(pick.id, { visible: !pick.visible }, { label: 'Hide layer' });
      else if (kind === 'lock') ok = store.updateLayer(pick.id, { locked: !pick.locked }, { label: 'Lock layer' });
      else if (kind === 'rename') ok = store.updateLayer(pick.id, { name: ${JSON.stringify(NAMES[Math.floor(rnd() * NAMES.length)] + ' ' + k)} }, { label: 'Rename layer' });
      else if (kind === 'duplicate') ok = store.duplicateLayer(pick.id);
      else if (kind === 'delete') { if (ls.length > 3) ok = store.removeLayer(pick.id); else ok = store.updateLayer(pick.id, { t: { x: 7 + ${k} } }, { label: 'Move layer' }); }
      return { ok: ok !== false, doc: window.__DOC() };
    })()`);
    log.push(kind + (r.ok ? '' : '(refused)'));
    states.push(r.doc);
  }
  const changedSteps = states.slice(1).filter((s, i) => s !== states[i]).length;
  // an edit the store refused or that changed nothing makes no undo entry: only the distinct consecutive states count
  const eff = states.filter((s, i) => i === 0 || s !== states[i - 1]);
  const N = eff.length - 1;
  say('E1 edits: ' + log.join(' '));
  say('E1 states that differ from the one before: ' + changedSteps + ' of 30');
  // undo thirty
  const bad = [];
  let undone = 0;
  for (let i = 1; i <= N; i++) {
    const can = (await b.eval('window.__HIST()')).canUndo;
    if (!can) { bad.push('undo ' + i + ': nothing to undo'); break; }
    await b.eval('window.__nb3.store.undo()');
    undone++;
    const now = await DOC();
    const want = eff[N - i];
    const d = diffDocs(want, now);
    if (d.length) bad.push('undo ' + i + ' ' + d.slice(0, 2).join(' | '));
  }
  const afterUndo = await DOC();
  const firstDiff = diffDocs(eff[0], afterUndo);
  verdict('E1a thirty edits (' + N + ' effective) undone give the first document back', bad.length === 0 && firstDiff.length === 0, `${undone} undos done, ${bad.length} steps differed from the recorded state${bad.length ? ': ' + bad.slice(0, 3).join(' || ') : ''}; first document differs in ${firstDiff.length} places${firstDiff.length ? ': ' + firstDiff.slice(0, 2).join(' | ') : ''}; canUndo now ${(await b.eval('window.__HIST()')).canUndo}`);
  const bad2 = [];
  let redone = 0;
  for (let i = 1; i <= N; i++) {
    const can = (await b.eval('window.__HIST()')).canRedo;
    if (!can) { bad2.push('redo ' + i + ': nothing to redo'); break; }
    await b.eval('window.__nb3.store.redo()');
    redone++;
    const d = diffDocs(eff[i], await DOC());
    if (d.length) bad2.push('redo ' + i + ' ' + d.slice(0, 2).join(' | '));
  }
  const lastDiff = diffDocs(eff[N], await DOC());
  verdict('E1b thirty redos give the last document back', bad2.length === 0 && lastDiff.length === 0, `${redone} redos done, ${bad2.length} steps differed${bad2.length ? ': ' + bad2.slice(0, 3).join(' || ') : ''}; last document differs in ${lastDiff.length} places; canRedo now ${(await b.eval('window.__HIST()')).canRedo}`);
  // are the pictures still drawn after a delete was undone? (every sheet visible has a bitmap)
  const pics = await b.eval(`window.__nb3.store.layers().map((l) => Boolean(l.bitmap))`);
  verdict('E1c every layer still has its picture after the undo/redo round', pics.every(Boolean), `${pics.filter(Boolean).length} of ${pics.length} layers have a bitmap`);
}

// ---------------------------------------------------------------- E2: by hand
await b.eval(`(async () => { await window.__qaOpen({ n: 6, w: 1200, h: 675, name: 'edit2' }); const { store, stage } = window.__nb3; stage.setInstant(true); store.setView({ stretch: 1, rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); store.select(store.layers()[2].id); return true; })()`);
await sleep(600);
const centre = () => b.eval(`(() => { const { stage, store } = window.__nb3; const d = stage.debugState(); const cr = stage.canvas.getBoundingClientRect(); const s = d.sheets.find((x) => x.id === store.state.selection); const c = s.corners; return { x: cr.x + (c[0].x + c[2].x) / 2, y: cr.y + (c[0].y + c[2].y) / 2, w: Math.abs(c[1].x - c[0].x) }; })()`);
const selId = () => b.eval('window.__nb3.store.state.selection');
const focusBody = () => b.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur(); true');
const handleScan = async (tool) => {
  await b.eval(`window.__nb3.store.setTool(${JSON.stringify(tool)}); true`);
  await sleep(250);
  const c = await centre();
  for (let r = 6; r <= 150; r += 6) for (let a = 0; a < 360; a += 20) {
    const x = c.x + r * Math.cos((a * Math.PI) / 180), y = c.y + r * Math.sin((a * Math.PI) / 180);
    await b.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
    const ax = await b.eval('window.__nb3.stage.gizmo.axis');
    if (ax) return { x, y, axis: ax, c };
  }
  return null;
};
const ui = [];
const edits2 = [];
async function step(name, run, expectChange = true) {
  await focusBody();
  const before = await DOC();
  await run();
  await sleep(250);
  const after = await DOC();
  const changed = before !== after;
  let undoOk = null;
  if (changed) {
    await focusBody();
    await b.key('z', { ctrl: true });
    await sleep(250);
    const back = await DOC();
    undoOk = diffDocs(before, back).length === 0;
    await b.key('y', { ctrl: true });
    await sleep(250);
    const again = await DOC();
    var redoOk = diffDocs(after, again).length === 0;
    edits2.push({ name, before, after });
  }
  const ok = expectChange ? changed && undoOk && redoOk : true;
  verdict('E2 ' + name, ok, changed ? `changed; Ctrl+Z gives the before back exactly: ${undoOk}; Ctrl+Y gives the after back exactly: ${redoOk}` : 'NOTHING CHANGED (the edit did not happen)');
}
await b.eval(`window.__nb3.store.setTool('move'); true`);
await sleep(250);
for (const tool of ['move', 'rotate', 'scale']) {
  const h = await handleScan(tool);
  if (!h) { verdict('E2 gizmo ' + tool + ' drag', false, 'no gizmo handle found around the selected sheet (scan of 600 points)'); continue; }
  await step(`gizmo ${tool} drag (handle ${h.axis})`, async () => { await b.drag(h.x, h.y, h.x + 40, h.y + 25, { steps: 10 }); });
}
await b.eval(`window.__nb3.store.setTool('orbit'); true`);
// inspector typed values
const inspType = async (selector, text) => {
  const r = await b.rect(selector);
  if (!r) throw new Error('no ' + selector);
  await b.click(r.x + r.w - 22, r.y + r.h / 2);
  await b.waitFor(`document.querySelector(${JSON.stringify(selector + ' input')})`, 3000);
  await b.eval(`document.querySelector(${JSON.stringify(selector + ' input')}).select()`);
  if (text === '') await b.key('Backspace'); else await b.type(text);
  await b.key('Enter');
  await sleep(200);
};
const FIELDS = await b.eval(`[...document.querySelectorAll('#inspector .irow')].map((r) => r.querySelector('.irow__label').textContent + ':' + r.querySelectorAll('.scrub').length)`);
say('inspector rows: ' + j(FIELDS));
await step('inspector Position X typed 37', () => inspType('#inspector .irow__fields--pos .scrub:nth-child(1)', '37'));
await step('inspector Position Y typed -22', () => inspType('#inspector .irow__fields--pos .scrub:nth-child(2)', '-22'));
await step('inspector Scale W typed 150', () => inspType('#inspector .irow__fields--scale .scrub:nth-child(1)', '150'));
// rename in Hebrew with F2
await step('F2 rename to a Hebrew name', async () => { await b.key('F2'); await b.waitFor(`document.querySelector('.lrow__rename')`, 3000); await b.eval(`document.querySelector('.lrow__rename').select()`); await b.type('שכבה חדשה'); await b.key('Enter'); });
await step('H hides the layer', async () => { await b.key('h'); });
await step('L locks the layer', async () => { await b.key('l'); });
await b.eval(`(() => { const { store } = window.__nb3; store.updateLayer(store.state.selection, { locked: false, visible: true }); return true; })()`);
await step('Ctrl+D duplicates the layer', async () => { await b.key('d', { ctrl: true }); });
await step('Delete removes the selected layer', async () => { await b.key('Delete'); });
// layer row drag to reorder
await step('drag a layer row in the list to a new place', async () => {
  const rows = await b.eval(`[...document.querySelectorAll('.lrow')].map((e) => { const r = e.getBoundingClientRect(); return { id: e.dataset.id, x: r.x + 60, y: r.y + r.height / 2 }; })`);
  if (rows.length < 3) throw new Error('rows ' + rows.length);
  await b.drag(rows[1].x, rows[1].y, rows[rows.length - 1].x, rows[rows.length - 1].y + 10, { steps: 14 });
});
{
  // everything undone and redone once more, in one go
  const start = edits2.length ? edits2[0].before : null;
  let n = 0;
  while ((await b.eval('window.__HIST()')).canUndo && n < 60) { await focusBody(); await b.key('z', { ctrl: true }); await sleep(120); n++; }
  const atStart = await DOC();
  verdict('E2 all hand edits undone in a row give the opening document back', start !== null && diffDocs(start, atStart).length === 0, `${n} Ctrl+Z presses; ${start ? diffDocs(start, atStart).length : '?'} differences`);
  const last = edits2.length ? edits2[edits2.length - 1].after : null;
  let m = 0;
  while ((await b.eval('window.__HIST()')).canRedo && m < 60) { await focusBody(); await b.key('y', { ctrl: true }); await sleep(120); m++; }
  verdict('E2 all hand edits redone in a row give the last document back', last !== null && diffDocs(last, await DOC()).length === 0, `${m} Ctrl+Y presses`);
  await b.screenshot(join(SHOTS, 'QA-A-edit-end.png'));
}

// ---------------------------------------------------------------- E3: junk into the inspector
await b.eval(`(async () => { await window.__qaOpen({ n: 4, w: 1200, h: 675, name: 'edit3' }); const { store } = window.__nb3; store.select(store.layers()[2].id); return true; })()`);
await sleep(500);
{
  const junk = ['abc', '', '-', '1e999', '9'.repeat(400), '-9999999999', '٣٣', '０５', '1,5', '--5', '0', '0.0000001', 'NaN', 'Infinity', '12abc'];
  const sels = [['pos X', '#inspector .irow__fields--pos .scrub:nth-child(1)'], ['pos Y', '#inspector .irow__fields--pos .scrub:nth-child(2)'], ['scale W', '#inspector .irow__fields--scale .scrub:nth-child(1)']];
  const bad = [];
  let tries = 0;
  for (const [name, sel] of sels) for (const t of junk) {
    try { await inspType(sel, t); } catch (e) { bad.push(name + ' <- ' + t.slice(0, 10) + ': ' + e.message); continue; }
    tries++;
    const t2 = await b.eval(`(() => { const l = window.__nb3.store.layers()[2]; return { t: l.t, fields: [...document.querySelectorAll('#inspector .scrub__value')].map((e) => e.textContent) }; })()`);
    const vals = Object.values(t2.t);
    if (!vals.every((v) => typeof v === 'number' && Number.isFinite(v)) || t2.fields.some((f) => /NaN|Infinity|null|undefined/.test(f))) bad.push(`${name} <- "${t.length > 12 ? t.slice(0, 8) + '..(' + t.length + ')' : t}": t=${j(t2.t)} fields=${j(t2.fields)}`);
  }
  verdict('E3 junk typed into inspector fields', bad.length === 0, `${tries} entries; ${bad.length} left the layer or its fields not finite${bad.length ? ': ' + bad.slice(0, 4).join(' || ') : ''}`);
  await b.screenshot(join(SHOTS, 'QA-A-edit-junk.png'));
}
say('\nRESULT: ' + results.filter((r) => r.ok).length + ' passed, ' + results.filter((r) => !r.ok).length + ' failed; console errors ' + j(b.errors));
say('guard tally ' + j(await page.close()));

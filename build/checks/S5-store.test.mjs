// run: node build/checks/S5-store.test.mjs
// S5's store fix: a commit that leaves every layer exactly as the snapshot had it pushes NO undo entry
// and emits NO `history` (a click on a gizmo handle without moving must not clutter the undo list).
import assert from 'node:assert/strict';
import { createStore } from '../../nano-banana-studio/image-studio/js/store.js';
import { makeLayer, makeDoc } from '../../nano-banana-studio/image-studio/js/model.js';

let passed = 0;
const t = (name, fn) => { try { fn(); passed++; console.log('ok   ' + name); } catch (e) { console.log('FAIL ' + name + ' :: ' + e.message); process.exitCode = 1; } };

const fresh = () => {
  const store = createStore();
  const layers = ['A', 'B', 'C'].map((n, i) => makeLayer({ name: n, box: { x: i * 10, y: 0, w: 100, h: 50 } }));
  store.setDoc(makeDoc({ name: 'Test', frame: { w: 400, h: 300 }, layers }));
  const log = [];
  for (const ev of ['doc', 'layers', 'layer', 'selection', 'hover', 'tool', 'view', 'busy', 'spend', 'caps', 'history']) store.on(ev, (p) => log.push([ev, p]));
  return { store, layers, log, ids: layers.map((l) => l.id) };
};
const count = (log, ev) => log.filter((e) => e[0] === ev).length;

t('a committed updateLayer that changes nothing pushes no undo entry and emits no history', () => {
  const { store, log, ids } = fresh();
  // a real edit, undone, so a redo entry exists: a no-op commit must not wipe it
  store.updateLayer(ids[0], { t: { x: 7 } }, { label: 'Move layer' });
  assert.equal(store.undo(), true);
  assert.equal(store.canUndo(), false); assert.equal(store.canRedo(), true);
  log.length = 0;
  // same values as the layer already has: t.x 0, visible true, locked false, same name, same kind
  assert.equal(store.updateLayer(ids[0], { t: { x: 0 } }, { label: 'Move layer' }), true);
  assert.equal(store.updateLayer(ids[1], { visible: true, locked: false, name: 'B', kind: 'picture' }), true);
  assert.equal(store.updateLayer(ids[2], {}), true);
  assert.equal(store.canUndo(), false, 'no undo entry');
  assert.equal(store.canRedo(), true, 'the redo entry is still there');
  assert.equal(count(log, 'history'), 0, 'no history event');
  // the layer events still fire (the stage may want to redraw), only history stays quiet
  assert.ok(count(log, 'layer') >= 1);
  // a real change afterwards still makes exactly one entry, with the right before-state
  store.updateLayer(ids[0], { t: { x: 5 } }, { label: 'Move layer' });
  assert.equal(count(log, 'history'), 1);
  assert.equal(store.undo(), true); assert.equal(store.layer(ids[0]).t.x, 0); assert.equal(store.canUndo(), false);
});

t('a live gesture that ends exactly at the snapshot pushes no undo entry and emits no history', () => {
  const { store, log, ids } = fresh();
  store.updateLayer(ids[1], { t: { ry: 30 } }, { live: true });
  store.updateLayer(ids[1], { t: { ry: 55, x: 4 } }, { live: true });
  store.select(ids[2]); // the selection is not part of "a change"
  log.length = 0;
  store.updateLayer(ids[1], { t: { ry: 0, x: 0 } }, { live: false, label: 'Rotate layer' });
  assert.equal(store.layer(ids[1]).t.ry, 0); assert.equal(store.layer(ids[1]).t.x, 0);
  assert.equal(store.canUndo(), false, 'no undo entry');
  assert.equal(count(log, 'history'), 0, 'no history event');
  // undo and redo with nothing to do stay quiet too
  assert.equal(store.undo(), false); assert.equal(store.redo(), false);
  assert.equal(count(log, 'history'), 0);
  // the next gesture starts clean: one entry holding the state from before it
  store.updateLayer(ids[1], { t: { rz: 10 } }, { live: true });
  store.updateLayer(ids[1], { t: { rz: 20 } }, { live: false, label: 'Rotate layer' });
  assert.equal(count(log, 'history'), 1);
  assert.equal(store.undo(), true); assert.equal(store.layer(ids[1]).t.rz, 0);
});

console.log(passed + ' of 2 passed');
if (passed !== 2) process.exitCode = 1;

// run: node build/checks/F0-store.test.mjs
import assert from 'node:assert/strict';
import { createStore } from '../../nano-banana-studio/image-studio/js/store.js';
import { makeLayer, makeDoc, T0, isIdentity, serializeDoc, slug, uid } from '../../nano-banana-studio/image-studio/js/model.js';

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

t('model: T0 frozen identity, makeLayer defaults', () => {
  assert.ok(Object.isFrozen(T0));
  const l = makeLayer({ name: 'x' });
  assert.equal(l.visible, true); assert.equal(l.locked, false); assert.equal(l.kind, 'picture');
  assert.deepEqual(l.t, { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, sx: 1, sy: 1, opacity: 1 });
  assert.notEqual(l.t, T0); assert.ok(isIdentity(l.t)); assert.ok(!isIdentity({ ...T0, rz: 3 }));
  assert.match(uid('L'), /^L[0-9a-z]{8}$/);
  assert.equal(slug('Cactus pot'), 'cactus-pot'); assert.equal(slug(''), 'layer');
});
t('model: serializeDoc drops runtime fields', () => {
  const l = makeLayer({ name: 'x', src: { type: 'bitmap', dataURL: 'data:,' }, bitmap: {}, alphaMask: {}, thumb: {} });
  const s = serializeDoc(makeDoc({ name: 'D', frame: { w: 10, h: 20 }, layers: [l] }));
  assert.equal(s.app, 'nb3-studio'); assert.equal(s.version, 2); assert.deepEqual(s.frame, { w: 10, h: 20 });
  assert.deepEqual(Object.keys(s.layers[0]).sort(), ['box', 'id', 'kind', 'locked', 'name', 'src', 't', 'visible']);
  JSON.stringify(s);
});
t('setDoc: emits doc + history, clears state', () => {
  const store = createStore(); const log = [];
  store.on('doc', (d) => log.push(['doc', d && d.name])); store.on('history', (h) => log.push(['history', h.canUndo]));
  store.setDoc(makeDoc({ name: 'N', frame: { w: 1, h: 1 }, layers: [] }));
  assert.deepEqual(log[0], ['doc', 'N']); assert.equal(store.canUndo(), false); assert.equal(store.state.selection, null);
});
t('select / hover / tool: events, no-op when unchanged', () => {
  const { store, log, ids } = fresh();
  store.select(ids[1]); store.select(ids[1]); store.setHover(ids[0]); store.setHover(ids[0]); store.setTool('move'); store.setTool('move');
  assert.deepEqual(log.map((e) => e[0]), ['selection', 'hover', 'tool']);
  assert.equal(store.state.selection, ids[1]); assert.equal(store.state.tool, 'move');
});
t('setView: merge, clamp, source', () => {
  const { store, log } = fresh();
  store.setView({ stretch: 2, zoom: 100, fov: 1 }, { source: 'dock' });
  assert.equal(store.state.view.stretch, 1); assert.equal(store.state.view.zoom, 20); assert.equal(store.state.view.fov, 8);
  assert.equal(store.state.view.arrangement, 'depth');
  const ev = log.find((e) => e[0] === 'view'); assert.equal(ev[1].source, 'dock'); assert.ok('stretch' in ev[1].patch);
  store.setView({ rot: { x: 1, y: 2, z: 3 } }); assert.deepEqual(store.state.view.rot, { x: 1, y: 2, z: 3 });
  assert.equal(log.filter((e) => e[0] === 'view')[1][1].source, 'ui');
});
t('updateLayer: live gesture commits ONE undo step', () => {
  const { store, log, ids } = fresh();
  store.updateLayer(ids[0], { t: { x: 5 } }, { live: true });
  store.updateLayer(ids[0], { t: { x: 9 } }, { live: true });
  assert.equal(store.canUndo(), false);
  store.updateLayer(ids[0], { t: { x: 12, y: 3 } }, { live: false, label: 'Move layer' });
  assert.equal(store.layer(ids[0]).t.x, 12); assert.equal(store.canUndo(), true);
  const lay = log.filter((e) => e[0] === 'layer'); assert.equal(lay.length, 3); assert.equal(lay[0][1].live, true); assert.equal(lay[2][1].live, false);
  assert.deepEqual(lay[2][1].keys.sort(), ['x', 'y']);
  const h = log.filter((e) => e[0] === 'history').pop()[1]; assert.equal(h.undoLabel, 'Move layer');
  assert.equal(store.undo(), true); assert.equal(store.layer(ids[0]).t.x, 0); assert.equal(store.layer(ids[0]).t.y, 0);
  assert.equal(store.canUndo(), false); assert.equal(store.canRedo(), true);
  assert.equal(store.redo(), true); assert.equal(store.layer(ids[0]).t.x, 12);
});
t('updateLayer: props emit layers, unknown id false', () => {
  const { store, log, ids } = fresh();
  assert.equal(store.updateLayer('nope', { visible: false }), false);
  store.updateLayer(ids[2], { visible: false, name: 'Z' });
  assert.equal(store.layer(ids[2]).visible, false); assert.equal(store.layer(ids[2]).name, 'Z');
  assert.ok(log.some((e) => e[0] === 'layers' && e[1].reason === 'props' && e[1].id === ids[2]));
  store.undo(); assert.equal(store.layer(ids[2]).visible, true); assert.equal(store.layer(ids[2]).name, 'C');
});
t('undo commits a dangling live gesture first', () => {
  const { store, ids } = fresh();
  store.updateLayer(ids[1], { t: { rz: 40 } }, { live: true });
  assert.equal(store.undo(), true); assert.equal(store.layer(ids[1]).t.rz, 0);
  assert.equal(store.redo(), true); assert.equal(store.layer(ids[1]).t.rz, 40);
});
t('reorder / remove / add / duplicate / solo are undoable', () => {
  const { store, ids } = fresh();
  store.reorderLayer(ids[0], 2); assert.deepEqual(store.layers().map((l) => l.name), ['B', 'C', 'A']);
  store.reorderLayer(ids[0], 99); assert.deepEqual(store.layers().map((l) => l.name), ['B', 'C', 'A']);
  store.undo(); assert.deepEqual(store.layers().map((l) => l.name), ['A', 'B', 'C']);
  store.select(ids[1]); store.removeLayer(ids[1]);
  assert.deepEqual(store.layers().map((l) => l.name), ['A', 'C']); assert.equal(store.state.selection, null);
  store.undo(); assert.deepEqual(store.layers().map((l) => l.name), ['A', 'B', 'C']); assert.equal(store.indexOf(ids[1]), 1);
  const extra = makeLayer({ name: 'D' }); store.addLayers([extra], 1);
  assert.deepEqual(store.layers().map((l) => l.name), ['A', 'D', 'B', 'C']); assert.equal(store.state.selection, extra.id);
  store.undo(); assert.equal(store.layers().length, 3);
  const dup = store.duplicateLayer(ids[0]);
  assert.deepEqual(store.layers().map((l) => l.name), ['A', 'A copy', 'B', 'C']);
  assert.equal(store.layer(dup).t.x, 24); assert.equal(store.layer(dup).t.y, 24); assert.notEqual(dup, ids[0]); assert.equal(store.state.selection, dup);
  store.undo();
  store.soloLayer(ids[1]); assert.deepEqual(store.layers().map((l) => l.visible), [false, true, false]);
  store.soloLayer(ids[1]); assert.deepEqual(store.layers().map((l) => l.visible), [true, true, true]);
  store.undo(); assert.deepEqual(store.layers().map((l) => l.visible), [false, true, false]);
});
t('replaceLayers is undoable and keeps old layer objects', () => {
  const { store, layers } = fresh();
  const next = [makeLayer({ name: 'P' }), makeLayer({ name: 'Q' })];
  store.replaceLayers(next, { label: 'Split into layers', select: next[1].id });
  assert.deepEqual(store.layers().map((l) => l.name), ['P', 'Q']); assert.equal(store.state.selection, next[1].id);
  store.undo(); assert.deepEqual(store.layers().map((l) => l.name), ['A', 'B', 'C']); assert.equal(store.layers()[0], layers[0]);
  store.redo(); assert.deepEqual(store.layers().map((l) => l.name), ['P', 'Q']);
});
t('a new edit clears redo; a throwing listener does not break others', () => {
  const { store, ids } = fresh();
  store.updateLayer(ids[0], { t: { x: 1 } }); store.undo(); assert.equal(store.canRedo(), true);
  store.updateLayer(ids[0], { t: { x: 2 } }); assert.equal(store.canRedo(), false);
  let hit = 0; const err = console.error; console.error = () => {};
  store.on('tool', () => { throw new Error('boom'); }); store.on('tool', () => { hit++; });
  store.setTool('scale'); assert.equal(hit, 1);
  const off = store.on('tool', () => { hit += 10; }); off(); store.setTool('orbit'); console.error = err; assert.equal(hit, 2);
});
t('busy / spend / caps', () => {
  const { store, log } = fresh();
  store.setBusy({ label: 'x', done: 1, total: 3 }); store.addSpend(0.04); store.addSpend(NaN); store.addSpend(0.01); store.setCaps({ openrouter: true });
  assert.ok(Math.abs(store.state.spend - 0.05) < 1e-9); assert.equal(store.state.caps.openrouter, true); assert.equal('gemini' in store.state.caps, false);
  assert.equal(store.state.busy.total, 3); assert.ok(log.some((e) => e[0] === 'spend')); assert.ok(log.some((e) => e[0] === 'caps'));
});
t('caps: the key flags default to false and merge (docs/KEY.md section 5)', () => {
  const { store } = fresh();
  assert.deepEqual(store.state.caps, { openrouter: false, browserKey: false, previous: null });
  store.setCaps({ browserKey: true, openrouter: true });
  assert.equal(store.state.caps.browserKey, true); assert.equal('envKey' in store.state.caps, false); assert.equal('direct' in store.state.caps, false);
  assert.equal(store.state.caps.openrouter, true);
});
t('view: a new store opens with a 16 degree lens (L1, feature A)', () => {
  const { store } = fresh();
  assert.equal(store.state.view.fov, 16);
});
t('caps: previous is null by default and merges (L1, feature G0)', () => {
  const { store } = fresh();
  assert.equal(store.state.caps.previous, null);
  store.setCaps({ previous: 'x' });
  assert.equal(store.state.caps.previous, 'x');
});
console.log(`\n${passed} passed${process.exitCode ? ' -- FAILURES ABOVE' : ''}`);

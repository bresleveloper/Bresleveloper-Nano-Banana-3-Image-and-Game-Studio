// V01-centre-reset.mjs — V0.1, decisions 2 and 3: Centre and Reset (kavana/REVERSE-MAP-LOG.md 8.3 R2 to R5, 8.8 N2 and N3).
//   node build/checks/V01-centre-reset.mjs
// nano-banana-studio/image-studio/ through build/tools/static.mjs on port 4578, one hidden Chrome (build/tools/cdp.mjs), real mouse and keyboard.
// The pictures are the 13-layer fixture (fixture-lib.mjs) and the samples. The split of point 11 is answered by the in-page
// fake of S5-lib.mjs with its made-up key; a request that gets past the fake to openrouter.ai is stopped and fails point 11.
import { spawn } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { launch } from '../tools/cdp.mjs';
import { ROOT, sleep, installHooks } from './S5-lib.mjs';
import { FLAT_VIEW, navigateFresh, seedFixture, openFixture, openFixtureFile } from './fixture-lib.mjs';

const PORT = 4578;
const BASE = 'http://127.0.0.1:' + PORT;
const PAGE = BASE + '/?nointro=1';
// where a start rests: the open-up's three-quarter angle after two or more layers, straight on after one
const OPENED = { rot: { x: -14, y: -38, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } };
const FLAT = { rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } };
/** The view that point 7 saves with the work. */
const SAVED = { rot: { x: 10, y: 20, z: 0 }, zoom: 1.5, pan: { x: 12, y: -8 } };
const RESET = '#inspector [data-act="reset"]';
const CENTRE = '#inspector [data-act="centre"]';
const BRING_BACK = '#topbar [data-act="bring-back"]';
const IDLE = '!window.__nb3.stage.rig.busy && !window.__nb3.stage._tween';
const J = (v) => JSON.stringify(v);

const NAMES = [
  'the inspector has Reset and Centre with their tips, and the per-layer buttons are gone',
  'the Reset and Centre row is in the shown body, under Picture and under Layer',
  'the six stage hints read in order, Ctrl + drag among them',
  'Reset and Centre sleep with no picture, and are awake with one, also while a locked layer is chosen',
  'Centre after an opening of 13 layers: the view is -14,-38,0, zoom 1, no slide; Spin off; no layer and no undo step changes',
  'Centre after a one-layer opening: straight on, zoom 1, no slide',
  'Centre after the page brings work back: the saved view again',
  'Reset after an opening: the view and every start layer go back; the lock, the added layer and the choice stay',
  'Reset is one undo step named Reset',
  'one Undo puts the layers back as they were before Reset, and the view stays',
  "a split's layers get their start as they land",
  'Bring back takes its own start',
  'under reduced motion Centre is at the start with no frame waited',
  'the first load opens up by itself, and Reset goes back to where it came to rest',
];

// ---------------------------------------------------------------- report

let passed = 0;
let failed = 0;
let notRun = 0;
const reported = new Set();

function report(n, outcome, detail) {
  reported.add(n);
  if (outcome === 'ok') passed++;
  else if (outcome === 'FAIL') failed++;
  else notRun++;
  console.log(`${outcome === 'ok' ? 'ok  ' : outcome} ${n}. ${NAMES[n - 1]}${detail ? ' :: ' + detail : ''}`);
}

/** Runs point n. `run` resolves to { ok, got }, or to { skip: reason } when the point cannot run. */
async function point(n, run) {
  try {
    const r = await run();
    if (r.skip) report(n, 'NOT RUN', r.skip);
    else if (r.ok) report(n, 'ok');
    else report(n, 'FAIL', 'got ' + J(r.got));
  } catch (e) {
    report(n, 'FAIL', 'threw: ' + String((e && e.message) || e).split('\n').slice(0, 3).join(' | '));
  }
}

// ---------------------------------------------------------------- the static server (hidden)

/** True when the server on the port serves this repository's nano-banana-studio/image-studio/ (main.js, byte for byte). */
async function servesApp() {
  try {
    const res = await fetch(BASE + '/js/main.js');
    return res.ok && (await res.text()) === readFileSync(join(ROOT, 'nano-banana-studio', 'image-studio', 'js', 'main.js'), 'utf8');
  } catch {
    return false;
  }
}

/** Starts build/tools/static.mjs on the port. One that already serves this nano-banana-studio/image-studio/ there is used, and left running. */
async function startStatic() {
  if (await servesApp()) return { stop() {} };
  const child = spawn(process.execPath, [join(ROOT, 'build', 'tools', 'static.mjs'), String(PORT)], { cwd: ROOT, windowsHide: true, stdio: 'ignore' });
  let exited = false;
  child.once('exit', () => { exited = true; });
  const stop = () => { if (!exited) child.kill(); };
  process.once('exit', stop);
  for (let i = 0; i < 80 && !exited; i++) {
    if (await servesApp()) return { stop };
    await sleep(100);
  }
  stop();
  throw new Error('the static server did not start on port ' + PORT);
}

// ---------------------------------------------------------------- the page

let b = null;
const leaked = []; // requests to openrouter.ai that got past the in-page fake
const NB = (expr) => b.eval(`(() => { const { store, stage, actions } = window.__nb3; return (${expr}); })()`);

/** The view, the layers and the last history payload, read in one go. */
const table = () => NB(`(() => { const v = store.state.view; const h = window.__hist || { n: 0, label: null }; return {
  view: { rot: { ...v.rot }, zoom: v.zoom, pan: { ...v.pan } }, spin: v.spin, stretch: v.stretch, selection: store.state.selection,
  layers: store.layers().map((l) => ({ id: l.id, name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, t: { ...l.t } })),
  undoLabel: h.label, events: h.n,
}; })()`);

/** Keeps the undo label of the last `history` payload, and counts the payloads, from now on. */
const watchHistory = () => NB(`(() => { const h = { n: 0, label: null }; window.__hist = h; store.on('history', (p) => { h.n += 1; h.label = p.undoLabel; }); return true; })()`);

const move = (id, key, by) => NB(`store.updateLayer(${J(id)}, { t: { ${key}: store.layer(${J(id)}).t.${key} + ${by} } }, { label: 'Move layer' })`);

/** Opens a sample with the product's own action; resolves to the number of layers on the table. */
const openSample = (idExpr) => NB(`actions.openSample(${idExpr}).then(() => store.layers().length)`);
const ONE_LAYER_SAMPLE = J('example-2'); // points 6 and 12 need a one-layer opening

/**
 * Waits until no glide, spin or open-up runs; false when one still does. The limit is 60 s: the 13-layer open-up alone
 * takes 10-14 s under software WebGL (no GPU), so 15 s was too short.
 */
async function idle() {
  try {
    await b.waitFor(IDLE, 60000);
    return true;
  } catch {
    return false;
  }
}

/** A real click in the middle of an element that nothing covers. */
async function press(selector) {
  const at = await b.eval(`(() => { const e = document.querySelector(${J(selector)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); const x = r.x + r.width / 2; const y = r.y + r.height / 2; return e.contains(document.elementFromPoint(x, y)) ? { x, y } : null; })()`);
  if (!at) throw new Error('nothing to click at ' + selector);
  await b.click(at.x, at.y);
}

/** A point of the stage where the canvas itself is on top: no tool rail, dock, toast or name tag. */
async function canvasPoint() {
  const at = await NB(`(() => { const c = stage.canvas; const r = c.getBoundingClientRect(); for (const [fx, fy] of [[0.5, 0.5], [0.4, 0.6], [0.6, 0.6], [0.5, 0.7], [0.3, 0.4], [0.7, 0.4]]) { const x = r.x + r.width * fx; const y = r.y + r.height * fy; if (document.elementFromPoint(x, y) === c) return { x, y }; } return null; })()`);
  if (!at) throw new Error('no free point on the stage');
  return at;
}

/** Changes the view with real input: a Ctrl drag (slide), the wheel (zoom) and a plain drag (turn). */
async function changeView() {
  const p = await canvasPoint();
  await b.drag(p.x, p.y, p.x + 90, p.y + 40, { ctrl: true });
  const zoom = await NB('store.state.view.zoom');
  await b.wheel(p.x, p.y, -240);
  await b.waitFor(`window.__nb3.store.state.view.zoom !== ${zoom}`, 3000);
  const q = await canvasPoint();
  await b.drag(q.x, q.y, q.x - 120, q.y + 30);
}

/**
 * The hand edits of N2 on the fixture: layer 1 moved, layer 2 turned and scaled, layer 3 faded, layer 4 hidden, layer 5
 * moved and then locked, and one layer added by hand and moved. Resolves to the added layer's id.
 */
async function editLayers() {
  const added = await NB(`(async () => {
    const ids = store.layers().map((l) => l.id);
    const t = (i) => store.layer(ids[i]).t;
    store.updateLayer(ids[0], { t: { x: t(0).x + 40, z: t(0).z + 5 } }, { label: 'Move layer' });
    store.updateLayer(ids[1], { t: { ry: 20, sx: 1.3, sy: 1.3 } }, { label: 'Turn and scale layer' });
    store.updateLayer(ids[2], { t: { opacity: 0.5 } }, { label: 'Fade layer' });
    store.updateLayer(ids[3], { visible: false }, { label: 'Hide layer' });
    store.updateLayer(ids[4], { t: { y: t(4).y + 30 } }, { label: 'Move layer' });
    store.updateLayer(ids[4], { locked: true }, { label: 'Lock layer' });
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const g = c.getContext('2d');
    g.fillStyle = '#e0533d';
    g.fillRect(0, 0, 16, 16);
    const png = await new Promise((done) => c.toBlob(done, 'image/png'));
    await actions.addLayerFiles([new File([png], 'extra.png', { type: 'image/png' })]);
    const layer = store.layers().find((l) => !ids.includes(l.id));
    if (!layer) return null;
    store.updateLayer(layer.id, { t: { x: layer.t.x + 15 } }, { label: 'Move layer' });
    return layer.id;
  })()`);
  if (!added) throw new Error('no layer was added by hand');
  return added;
}

const sameView = (a, c) => a.rot.x === c.rot.x && a.rot.y === c.rot.y && a.rot.z === c.rot.z
  && a.zoom === c.zoom && a.pan.x === c.pan.x && a.pan.y === c.pan.y;
/** True when the view was turned, zoomed and slid away from `from`: without that a way back proves nothing. */
const changedFrom = (v, from) => (v.rot.x !== from.rot.x || v.rot.y !== from.rot.y || v.rot.z !== from.rot.z)
  && v.zoom !== from.zoom && (v.pan.x !== from.pan.x || v.pan.y !== from.pan.y);
const sameT = (a, c) => Object.keys({ ...a, ...c }).every((k) => a[k] === c[k]);
const byId = (tab, id) => tab.layers.find((l) => l.id === id);

// ---------------------------------------------------------------- the points

async function buttonPoints() {
  await point(1, async () => {
    await openFixture(b, PAGE);
    const got = await b.eval(`(() => {
      const read = (s) => { const e = document.querySelector(s); return e && { text: e.textContent.trim(), tip: e.getAttribute('data-tip') }; };
      return { reset: read(${J(RESET)}), centre: read(${J(CENTRE)}), old: document.querySelectorAll('[data-act="reset-layer"], [data-act="centre-layer"]').length };
    })()`);
    const ok = J(got.reset) === J({ text: 'Reset', tip: 'Back to the start: the view and the layers' })
      && J(got.centre) === J({ text: 'Centre', tip: 'Back to the start view' }) && got.old === 0;
    return { ok, got };
  });

  await point(2, async () => {
    await openFixture(b, PAGE);
    const row = () => b.eval(`(() => {
      const rows = document.querySelectorAll('#inspector .insp-actions');
      const row = rows[0];
      const body = row && row.closest('.insp-body');
      const r = row && row.getBoundingClientRect();
      return {
        rows: rows.length, body: body ? body.className : null, shown: Boolean(body) && !body.hidden && getComputedStyle(body).display !== 'none',
        w: r ? r.width : 0, h: r ? r.height : 0, buttons: row ? [...row.querySelectorAll('[data-act]')].map((e) => e.dataset.act) : [],
      };
    })()`);
    const fits = (m, kind) => m.rows === 1 && String(m.body).includes('insp-body--' + kind) && m.shown && m.w > 0 && m.h > 0 && J(m.buttons) === J(['reset', 'centre']);
    await NB('store.select(null)');
    const picture = await row();
    await NB('store.select(store.layers()[0].id)');
    const layer = await row();
    return { ok: fits(picture, 'picture') && fits(layer, 'layer'), got: { picture, layer } };
  });

  await point(3, async () => {
    await openFixture(b, PAGE);
    const got = await b.eval(`[...document.querySelectorAll('#inspector .hints li')].map((li) => li.textContent.replace(/\\s+/g, ' ').trim())`);
    const want = ['Drag: turn the deck', 'Shift + drag: roll it', 'Right-drag: slide the view', 'Ctrl + drag: slide the view', 'Scroll: zoom', 'Click a part: select its layer'];
    return { ok: J(got) === J(want), got };
  });

  await point(4, async () => {
    await openFixture(b, PAGE);
    const asleep = () => b.eval(`[${J(RESET)}, ${J(CENTRE)}].map((s) => document.querySelector(s).getAttribute('aria-disabled') === 'true')`);
    const picture = await asleep();
    const locked = await NB('(() => { const id = store.layers()[1].id; store.updateLayer(id, { locked: true }); store.select(id); return store.state.selection === id && store.layer(id).locked; })()');
    const lockedChosen = await asleep();
    await NB('store.setDoc(null)');
    const none = await asleep();
    const ok = J(picture) === J([false, false]) && locked === true && J(lockedChosen) === J([false, false]) && J(none) === J([true, true]);
    return { ok, got: { asleepWithPicture: picture, locked, asleepWithLockedChosen: lockedChosen, asleepWithNoPicture: none } };
  });
}

async function centrePoints() {
  await point(5, async () => {
    await openFixture(b, PAGE);
    await openFixtureFile(b);
    const opened = await idle();
    await watchHistory();
    await editLayers();
    await changeView();
    await b.key('t');
    await b.waitFor('window.__nb3.store.state.view.spin === true', 3000);
    const before = await table();
    await press(CENTRE);
    const settled = await idle();
    const after = await table();
    const toggle = await b.eval(`document.querySelector('#dock [data-act="spin"]').getAttribute('aria-pressed')`);
    const same = J(after.layers) === J(before.layers);
    const ok = opened && changedFrom(before.view, OPENED) && settled && sameView(after.view, OPENED) && after.spin === false && toggle === 'false'
      && after.stretch === before.stretch && same && after.undoLabel === before.undoLabel && before.undoLabel !== null && after.events === before.events;
    return {
      ok,
      got: {
        opened, settled, before: before.view, after: after.view, spin: after.spin, spinToggle: toggle, stretch: [before.stretch, after.stretch],
        layersUnchanged: same, undoLabel: [before.undoLabel, after.undoLabel], historyEvents: [before.events, after.events],
      },
    };
  });

  await point(6, async () => {
    // the fixture's open-up first, so that the start before the sample is the three-quarter one
    await openFixture(b, PAGE);
    await openFixtureFile(b);
    const opened = await idle();
    const n = await openSample(ONE_LAYER_SAMPLE);
    const sampled = await idle();
    await changeView();
    const before = await table();
    await press(CENTRE);
    const settled = await idle();
    const after = await table();
    const ok = opened && sampled && n === 1 && changedFrom(before.view, FLAT) && settled && sameView(after.view, FLAT);
    return { ok, got: { opened, sampled, layers: n, settled, before: before.view, after: after.view } };
  });

  await point(7, async () => {
    await seedFixture(b, PAGE, { ...FLAT_VIEW, ...SAVED });
    await navigateFresh(b, PAGE);
    const loaded = await table();
    await changeView();
    const before = await table();
    await press(CENTRE);
    const settled = await idle();
    const after = await table();
    const ok = loaded.layers.length === 13 && sameView(loaded.view, SAVED) && changedFrom(before.view, SAVED) && settled && sameView(after.view, SAVED);
    return { ok, got: { layers: loaded.layers.length, loaded: loaded.view, before: before.view, settled, after: after.view } };
  });
}

async function resetPoints() {
  let pressed = null; // what point 8 leaves for points 9 and 10: the table just before Reset and just after it
  let undone = null; // the table after point 9's one Undo

  await point(8, async () => {
    await openFixture(b, PAGE);
    await openFixtureFile(b);
    const opened = await idle();
    const start = await table();
    await watchHistory();
    const added = await editLayers();
    await changeView();
    await NB(`store.select(${J(start.layers[1].id)})`);
    const before = await table();
    await press(RESET);
    const settled = await idle();
    const after = await table();
    const five = start.layers.slice(0, 5);
    pressed = { before, after, ids: [...five.map((l) => l.id), added] };
    // each of the five was really edited, so that "back at its start" says something
    const edited = five.filter((s) => { const l = byId(before, s.id); return !sameT(l.t, s.t) || l.visible !== s.visible; }).length;
    const notBack = five.filter((s) => { const l = byId(after, s.id); return !l || !sameT(l.t, s.t) || l.visible !== s.visible; }).map((l) => l.name);
    const lock = byId(after, five[4].id).locked;
    const moved = byId(before, added).t;
    const kept = byId(after, added).t;
    const fixed = (tab) => J(tab.layers.map((l) => [l.id, l.name, l.locked])); // the order, the names and the locks
    const ok = opened && sameView(start.view, OPENED) && edited === 5 && changedFrom(before.view, OPENED) && settled && sameView(after.view, OPENED)
      && notBack.length === 0 && lock === true && sameT(kept, moved) && fixed(after) === fixed(before) && after.selection === five[1].id;
    return {
      ok,
      got: {
        opened, start: start.view, edited, before: before.view, settled, after: after.view, notBack, layer5Locked: lock,
        addedLayer: [moved, kept], orderNamesLocksKept: fixed(after) === fixed(before), chosen: after.selection === five[1].id,
      },
    };
  });

  await point(9, async () => {
    if (!pressed) return { skip: 'point 8 did not get to Reset' };
    await NB('actions.undo()');
    undone = await table();
    const had = pressed.before.undoLabel;
    const ok = pressed.after.undoLabel === 'Reset' && had !== null && had !== 'Reset' && undone.undoLabel === had;
    return { ok, got: { beforeReset: had, afterReset: pressed.after.undoLabel, afterOneUndo: undone.undoLabel } };
  });

  await point(10, async () => {
    if (!undone) return { skip: 'point 9 did not get to Undo' };
    const state = (tab, id) => { const l = byId(tab, id); return l ? J([l.t, l.visible, l.locked]) : null; };
    const wrong = pressed.ids.filter((id) => state(undone, id) !== state(pressed.before, id)).map((id) => byId(pressed.before, id).name);
    // Reset must have changed something for the Undo to bring back
    const reset = pressed.ids.filter((id) => state(pressed.after, id) !== state(pressed.before, id)).length;
    const ok = reset > 0 && wrong.length === 0 && sameView(undone.view, pressed.after.view);
    return { ok, got: { layersResetChanged: reset, notAsBeforeReset: wrong, view: [pressed.after.view, undone.view] } };
  });
}

async function startPoints() {
  await point(11, async () => {
    await openFixture(b, PAGE);
    const n = await openSample(J('example-2'));
    await idle();
    const parts = [{ name: 'Sun', description: 'the sun' }, { name: 'House', description: 'the house' }, { name: 'Tree', description: 'the tree' }];
    const split = await NB(`actions.split({ parts: ${J(parts)}, size: '1K', cutout: 'auto' }).then((r) => ({ layers: r.layers, failed: r.failed }))`);
    const opened = await idle();
    const placed = await table();
    const cut = placed.layers.find((l) => l.name === 'House' && l.kind === 'cutout');
    if (!cut) throw new Error('the split made no House cut-out: ' + J({ split, names: placed.layers.map((l) => l.name) }));
    await move(cut.id, 'x', 30);
    await press(RESET);
    const settled = await idle();
    const after = await table();
    const back = byId(after, cut.id);
    const ok = n === 1 && split.layers === 4 && placed.layers.length === 4 && opened && !sameView(placed.view, FLAT) && settled
      && Boolean(back) && sameT(back.t, cut.t) && back.visible === cut.visible && sameView(after.view, FLAT) && leaked.length === 0;
    return { ok, got: { sampleLayers: n, split, opened, placed: cut.t, after: back && back.t, settled, view: after.view, reachedOpenRouter: leaked } };
  });

  await point(12, async () => {
    await openFixture(b, PAGE);
    await openFixtureFile(b);
    await idle();
    const start = await table();
    const first = start.layers[0];
    await move(first.id, 'x', 50);
    const n = await openSample(ONE_LAYER_SAMPLE); // the fixture, with its moved layer, is put aside
    await idle();
    await press(BRING_BACK);
    await b.waitFor('window.__nb3.store.layers().length === 13', 8000);
    await sleep(200);
    const opened = await idle();
    const came = await table();
    const layer = came.layers[0];
    await move(layer.id, 'x', 20);
    await changeView();
    const before = await table();
    await press(RESET);
    const settled = await idle();
    const after = await table();
    const back = after.layers[0];
    const ok = n === 1 && opened && sameView(came.view, OPENED) && Math.abs(layer.t.x - (first.t.x + 50)) < 1e-9
      && changedFrom(before.view, OPENED) && settled && sameT(back.t, layer.t) && sameView(after.view, OPENED);
    return { ok, got: { sampleLayers: n, opened, startX: first.t.x, cameBackX: layer.t.x, afterResetX: back.t.x, cameBack: came.view, settled, view: after.view } };
  });

  await point(13, async () => {
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    try {
      await openFixture(b, PAGE);
      await openFixtureFile(b);
      await idle();
      await changeView();
      const before = await table();
      // one eval: Centre and the read, with no frame between them
      const now = await NB(`(() => { actions.centre(); const v = store.state.view; return { rot: { ...v.rot }, zoom: v.zoom, pan: { ...v.pan }, instant: stage.instant, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches }; })()`);
      const ok = now.reduce && now.instant && changedFrom(before.view, OPENED) && sameView(now, OPENED);
      return { ok, got: { before: before.view, atOnce: now } };
    } finally {
      await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    }
  });

  await point(14, async () => {
    await navigateFresh(b, BASE + '/?fresh=1');
    const opened = await idle();
    const start = await table();
    const first = start.layers[1];
    await move(first.id, 'x', 40);
    await changeView();
    const before = await table();
    await press(RESET);
    const settled = await idle();
    const after = await table();
    const back = byId(after, first.id);
    const ok = opened && start.layers.length === 13 && sameView(start.view, OPENED) && changedFrom(before.view, OPENED)
      && !sameT(byId(before, first.id).t, first.t) && settled && sameView(after.view, OPENED) && sameT(back.t, first.t);
    return { ok, got: { opened, layers: start.layers.length, start: start.view, before: before.view, settled, after: after.view, layer: [first.t, back.t] } };
  });
}

// ---------------------------------------------------------------- run

let server = null;
try {
  server = await startStatic();
  b = await launch({ width: 1440, height: 900 });
  await installHooks(b, { statusKey: true });
  // behind the in-page fake: nothing may reach openrouter.ai over the network
  b.on('Fetch.requestPaused', (p) => {
    leaked.push(p.request.url);
    b.send('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
  });
  await b.send('Fetch.enable', { patterns: [{ urlPattern: 'https://openrouter.ai/*' }] });
  await buttonPoints();
  await centrePoints();
  await resetPoints();
  await startPoints();
  if (b.errors.length) console.log('(info) console errors: ' + J(b.errors.slice(0, 6)));
} catch (e) {
  console.log('FATAL ' + (e && e.stack ? e.stack : e));
} finally {
  if (b) await b.close();
  if (server) server.stop();
}
for (let n = 1; n <= NAMES.length; n++) if (!reported.has(n)) report(n, 'NOT RUN', 'the check stopped before it');
console.log(`\nRESULT: ${passed} passed, ${failed} failed${notRun ? `, ${notRun} not run` : ''}`);
process.exit(failed || notRun ? 1 : 0);

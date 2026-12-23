// V01-ctrl-pan.mjs - N1, decision 1 (rule R1): Ctrl + drag slides the picture, and the other drags do what they did.
//   node build/checks/V01-ctrl-pan.mjs
// Starts build/tools/static.mjs on port 4578 and one hidden Chrome (build/tools/cdp.mjs), and stops both at the end.
// The fixture is open on a debug page (stretch=0), so motion is instant and has no inertia.
import { spawn } from 'node:child_process';
import { createConnection } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';
import { openFixture } from './fixture-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const PORT = 4578;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const POINTS = [
  'a Ctrl + left drag slides the picture the way the pointer went, and does not turn or zoom it',
  'a right drag along the same path gives the same view.pan',
  'a plain left drag along the same path turns the view and leaves view.pan at 0,0',
  'with the Move tool, a Ctrl drag that starts on a sheet slides the view and moves no layer',
  'a Ctrl click with no drag picks the layer that a plain click picks, and leaves the view as it was',
  'with the Rotate tool, a Ctrl drag of the Y ring turns the layer in 15 degree steps and does not turn the view',
];

// ---------------------------------------------------------------- report

let passed = 0;
let failed = 0;
let notRun = 0;
const seen = new Set();

function report(n, pass, got) {
  seen.add(n);
  if (pass) passed++;
  else failed++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${n}. ${POINTS[n - 1]}${pass ? '' : ' :: got ' + JSON.stringify(got)}`);
}

/** Runs one point. `fn` returns [pass, what was found]; a throw is that point's FAIL and the next point still runs. */
async function point(n, fn) {
  try {
    const [pass, got] = await fn();
    report(n, pass, got);
  } catch (e) {
    report(n, false, String((e && e.message) || e));
  }
}

// ---------------------------------------------------------------- the static server (ours, hidden, stopped at the end)

function portBusy(port) {
  return new Promise((resolve) => {
    const s = createConnection({ host: '127.0.0.1', port });
    s.once('connect', () => { s.destroy(); resolve(true); });
    s.once('error', () => resolve(false));
  });
}

async function startStatic() {
  if (await portBusy(PORT)) throw new Error(`port ${PORT} is busy`);
  const child = spawn(process.execPath, ['build/tools/static.mjs', String(PORT)], { cwd: ROOT, windowsHide: true, stdio: 'ignore' });
  process.once('exit', () => { try { child.kill(); } catch { /* gone */ } });
  for (let i = 0; i < 80 && child.exitCode === null; i++) {
    try {
      if ((await fetch(`${BASE}/index.html`)).ok) return child;
    } catch { /* not up yet */ }
    await sleep(100);
  }
  child.kill();
  throw new Error('the static server did not start');
}

async function stopStatic(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const gone = new Promise((resolve) => child.once('exit', resolve));
  child.kill();
  await Promise.race([gone, sleep(3000)]);
}

// ---------------------------------------------------------------- the points

const FROM = [700, 450];
const TO = [820, 510]; // right and down

/**
 * In the page: the Y ring of the selected layer's gizmo, found as nano-banana-studio/image-studio/dev/stage-test.js findHandle finds it (synthetic
 * pointer moves outward from the layer's pivot until the gizmo reports 'Y'). Only points where a real mouse reaches the
 * canvas count. Page px, or null.
 */
const FIND_Y_RING = `(() => {
  const { store, stage } = window.__nb3;
  const rec = stage.sheets.get(store.state.selection);
  const V = stage.deck.position.constructor;
  const c = stage.worldToScreen(rec.pivot.getWorldPosition(new V()));
  const r0 = stage.canvas.getBoundingClientRect();
  for (let r = 8; r <= 280; r += 4) {
    for (let a = 0; a < 360; a += 5) {
      const x = r0.left + c.x + r * Math.cos((a * Math.PI) / 180);
      const y = r0.top + c.y + r * Math.sin((a * Math.PI) / 180);
      if (document.elementFromPoint(x, y) !== stage.canvas) continue;
      stage.canvas.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y,
        pointerId: 1, pointerType: 'mouse', isPrimary: true, button: -1, buttons: 0 }));
      if (stage.gizmo.axis === 'Y') return { x, y };
    }
  }
  return null;
})()`;

let server = null;
let b = null;
try {
  server = await startStatic();
  b = await launch({ width: 1440, height: 900 });
  await openFixture(b, `${BASE}/?nointro=1&stretch=0`);
  await b.sleep(300);

  const E = (x) => b.eval(x);
  /** The view every drag starts from. */
  const resetView = () => E(`(() => { const { store, stage } = window.__nb3; store.setView({ rot: { x: -14, y: -38, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'restore' }); stage.renderNow(); return true; })()`);
  /** view.rot, view.zoom, view.pan and the deck's own quaternion (view.rot is rounded to 0.1 degrees). */
  const look = () => E(`(() => { const { store, stage } = window.__nb3; const v = store.state.view; return { rot: { x: v.rot.x, y: v.rot.y, z: v.rot.z }, zoom: v.zoom, pan: { x: v.pan.x, y: v.pan.y }, quat: stage.getQuat() }; })()`);
  const notTurned = (a, c) => JSON.stringify(a.rot) === JSON.stringify(c.rot) && a.quat.every((v, i) => Math.abs(v - c.quat[i]) < 1e-12);
  /** Right and down: the camera goes left and up, so the picture goes the way the pointer went. */
  const slidWithPointer = (v) => v.pan.x < -1e-6 && v.pan.y > 1e-6;
  const onCanvas = (x, y) => E(`document.elementFromPoint(${x}, ${y}) === window.__nb3.stage.canvas`);
  /** Page px of the frame point 1255,345 on layer 3's sheet: the middle of a cloud (at 330,230 only the locked Sky layer is). */
  const sheetPoint = () => E(`(() => { const { store, stage } = window.__nb3; const s = stage.framePointToScreen(store.layers()[2].id, 1255, 345); const r = stage.canvas.getBoundingClientRect(); return { x: r.left + s.x, y: r.top + s.y }; })()`);

  let ctrlPan = null;
  await point(1, async () => {
    await resetView();
    const reachable = await onCanvas(...FROM);
    const before = await look();
    await b.drag(...FROM, ...TO, { ctrl: true });
    const after = await look();
    ctrlPan = after.pan;
    return [reachable && slidWithPointer(after) && notTurned(before, after) && after.zoom === before.zoom, { reachable, before, after }];
  });

  await point(2, async () => {
    await resetView();
    await b.drag(...FROM, ...TO, { button: 'right' });
    const { pan } = await look();
    const same = ctrlPan !== null && Math.abs(pan.x - ctrlPan.x) < 1e-6 && Math.abs(pan.y - ctrlPan.y) < 1e-6;
    return [same && Math.hypot(pan.x, pan.y) > 1e-6, { rightDrag: pan, ctrlDrag: ctrlPan }];
  });

  await point(3, async () => {
    await resetView();
    const before = await look();
    await b.drag(...FROM, ...TO);
    const after = await look();
    return [JSON.stringify(after.rot) !== JSON.stringify(before.rot) && after.pan.x === 0 && after.pan.y === 0, { before, after }];
  });

  await point(4, async () => {
    await E(`(() => { const { store } = window.__nb3; store.select(null); store.setTool('move'); return true; })()`);
    await resetView();
    const p = await sheetPoint();
    await b.move(p.x, p.y);
    await b.sleep(60);
    const hover = await E('window.__nb3.store.state.hover'); // not null: the drag starts on a sheet
    const layersT = () => E('window.__nb3.store.layers().map((l) => ({ name: l.name, t: { ...l.t } }))');
    const before = await look();
    const t0 = await layersT();
    await b.drag(p.x, p.y, p.x + 120, p.y + 60, { ctrl: true });
    const after = await look();
    const t1 = await layersT();
    const moved = t1.filter((l, i) => JSON.stringify(l) !== JSON.stringify(t0[i]));
    return [hover !== null && slidWithPointer(after) && notTurned(before, after) && after.zoom === before.zoom && moved.length === 0,
      { hover, before, after, moved }];
  });

  await point(5, async () => {
    await E(`(() => { const { store } = window.__nb3; store.setTool('orbit'); store.select(null); return true; })()`);
    await resetView();
    const p = await sheetPoint();
    await b.click(p.x, p.y);
    await b.sleep(100);
    const plain = await E('window.__nb3.store.state.selection');
    await E('window.__nb3.store.select(null)');
    await b.sleep(100);
    const before = await look();
    await b.click(p.x, p.y, { ctrl: true });
    await b.sleep(100);
    const ctrl = await E('window.__nb3.store.state.selection');
    const after = await look();
    const viewKept = notTurned(before, after) && after.zoom === before.zoom && JSON.stringify(after.pan) === JSON.stringify(before.pan);
    return [plain !== null && ctrl === plain && viewKept, { plain, ctrl, before, after }];
  });

  await point(6, async () => {
    await E(`(() => { const { store } = window.__nb3; store.setTool('rotate'); store.select(store.layers()[2].id); return true; })()`);
    await resetView();
    const hit = await E(FIND_Y_RING);
    if (!hit) return [false, 'no Y ring found under any pointer position'];
    await b.move(hit.x, hit.y, { ctrl: true });
    await b.sleep(60);
    const axis = await E('window.__nb3.stage.gizmo.axis');
    const before = await look();
    await b.drag(hit.x, hit.y, hit.x + 140, hit.y, { ctrl: true, hold: 120 });
    await b.sleep(100);
    const t = await E('(() => { const { store } = window.__nb3; return { ...store.layer(store.state.selection).t }; })()');
    const after = await look();
    const steps = t.ry / 15;
    const snapped = Math.round(steps) !== 0 && Math.abs(steps - Math.round(steps)) < 1e-6;
    return [axis === 'Y' && snapped && Math.abs(t.rx) < 0.05 && Math.abs(t.rz) < 0.05 && notTurned(before, after),
      { axis, t, before, after }];
  });

  if (b.errors.length) console.log('note: page console errors: ' + b.errors.join(' | '));
} catch (e) {
  failed++;
  console.log('FAIL the check ran to the end :: got ' + JSON.stringify(String((e && e.stack) || e).slice(0, 600)));
} finally {
  if (b) await b.close().catch(() => {});
  await stopStatic(server);
}

POINTS.forEach((name, i) => {
  if (seen.has(i + 1)) return;
  notRun++;
  console.log(`NOT RUN ${i + 1}. ${name}`);
});
console.log(`RESULT: ${passed} passed, ${failed} failed${notRun ? `, ${notRun} not run` : ''}`);
process.exit(failed ? 1 : 0);

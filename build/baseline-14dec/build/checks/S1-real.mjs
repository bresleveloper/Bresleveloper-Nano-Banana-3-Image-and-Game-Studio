// S1-real.mjs — real input, real clock, real animation frames (build/tools/cdp.mjs) against the stage harness.
//   node build/checks/S1-real.mjs
// Real mouse drags (orbit, Shift roll, Space pan, gizmo handles), real wheel, real clicks and hover, inertia,
// spin, preset / frame glides, resize, and a screenshot mid-way through playOpen plus one after it settles;
// round 2 adds the stretch dragged 0 -> 1 in ten real steps (R18), a full spin turn at a steady distance (R19)
// and the gizmo's colours at rest, hovered and dragged (R20, with a screenshot mid-drag).
// Exit code = number of failures.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';
import { BASE } from './S1-urls.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const shotPath = (name) => join(here, 'S1-' + name + '.png');

// --- tiny quaternion helpers on [x, y, z, w]
const qAxis = (x, y, z, a) => { const s = Math.sin(a / 2); return [x * s, y * s, z * s, Math.cos(a / 2)]; };
const qMul = (a, b) => [
  a[0] * b[3] + a[3] * b[0] + a[1] * b[2] - a[2] * b[1],
  a[1] * b[3] + a[3] * b[1] + a[2] * b[0] - a[0] * b[2],
  a[2] * b[3] + a[3] * b[2] + a[0] * b[1] - a[1] * b[0],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const qAng = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));
const r4 = (v) => Math.round(v * 1e4) / 1e4;
const ORBIT = 0.0055;

let failures = 0;
const check = (name, pass, got, want) => {
  if (!pass) failures++;
  console.log((pass ? 'PASS ' : 'FAIL ') + name + '\n     got:  ' + got + '\n     want: ' + want);
};

const b = await launch({ width: 1440, height: 900 });
const E = (js) => b.eval(js);
const quat = () => E('nb3.stage.getQuat()');
const reset = (o) => E('nb3.reset(' + JSON.stringify(o || {}) + ')');

try {
  await b.goto(BASE, { waitFor: 'document.body.dataset.ready === "1"' });
  const info = await E('({ gl: nb3.stage.renderer.getContext().getParameter(nb3.stage.renderer.getContext().VERSION), size: nb3.stage.debugState().size, instant: nb3.stage.instant })');
  console.log('page ready: ' + JSON.stringify(info));

  // R1 real orbit drag (the pointer rests before release, so there is no fling)
  {
    await reset();
    const q0 = await quat();
    await b.drag(520, 450, 720, 450, { steps: 10, hold: 200 });
    await b.sleep(150);
    const err = qAng(await quat(), qMul(qAxis(0, 1, 0, 200 * ORBIT), q0));
    check('R1 real drag orbits', err < 0.002, 'angle error ' + r4(err) + ' rad for a 200 px drag', '< 0.002 rad vs qY(200*0.0055)*Q0');
  }

  // R2 fling: the deck keeps turning after release, then stops
  {
    await reset();
    await b.drag(500, 450, 620, 450, { steps: 6, pause: 14 });
    const s0 = await quat();
    await b.sleep(250);
    const s1 = await quat();
    await b.sleep(2600);
    const s2 = await quat();
    await b.sleep(400);
    const s3 = await quat();
    const moving = qAng(s0, s1);
    const settled = qAng(s2, s3);
    check('R2 fling keeps turning, then stops', moving > 0.05 && settled < 1e-4, 'turned ' + r4(moving) + ' rad in the 250 ms after release, ' + r4(settled) + ' rad in the last 400 ms',
      'moving after release (> 0.05 rad), at rest after 2.9 s (< 1e-4 rad)');
  }

  // R3 real Shift-drag rolls a quarter circle
  {
    await reset();
    const q0 = await quat();
    const pts = [];
    for (let i = 0; i <= 18; i++) pts.push([720 + 250 * Math.cos((i * 5 * Math.PI) / 180), 450 + 250 * Math.sin((i * 5 * Math.PI) / 180)]);
    await b.path(pts, { shift: true, hold: 200 });
    await b.sleep(100);
    const err = qAng(await quat(), qMul(qAxis(0, 0, 1, -Math.PI / 2), q0));
    const rz = await E('nb3.stage.debugState().rot.z');
    check('R3 real Shift-drag rolls', err < 0.02 && Math.abs(rz - 90) < 1, 'angle error ' + r4(err) + ' rad, rot.z ' + rz, '90 deg about Z (rot.z = +90)');
  }

  // R4 real wheel zoom, the point under the cursor stays put
  {
    await reset({ stretch: 0.4, rot: { x: -14, y: -38, z: 0 } });
    await E(`(() => { const T = nb3.THREE, st = nb3.stage, d = st.debugState(); const ray = new T.Raycaster();
      ray.setFromCamera(new T.Vector2(900 / d.size.w * 2 - 1, -(300 / d.size.h) * 2 + 1), st.camera);
      nb3.P = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 0, 1), 0), new T.Vector3()); return 1; })()`);
    await b.wheel(900, 300, -400);
    await b.sleep(200);
    const r = await E('(() => { const s = nb3.stage.worldToScreen(nb3.P); return { zoom: nb3.stage.debugState().zoom, x: s.x, y: s.y }; })()');
    const moved = Math.hypot(r.x - 900, r.y - 300);
    check('R4 real wheel zooms about the cursor', Math.abs(r.zoom - Math.exp(0.6)) < 1e-3 && moved < 1, 'zoom ' + r4(r.zoom) + ', point moved ' + r4(moved) + ' px', 'zoom exp(0.6) = ' + r4(Math.exp(0.6)) + ', point moved < 1 px');
  }

  // R5 real click selects a layer, real click on empty stage clears
  {
    await reset();
    const p = await E('nb3.stage.framePointToScreen(nb3.ids[3], 330, 230)');
    await b.click(p.x, p.y);
    await b.sleep(60);
    const sel = await E('nb3.store.state.selection');
    await b.click(40, 600);
    await b.sleep(60);
    const none = await E('nb3.store.state.selection');
    const want = await E('nb3.ids[3]');
    check('R5 real click selects', sel === want && none === null, 'click on the star -> ' + sel + ', click on empty -> ' + none, want + ' then null');
  }

  // R6 hover and cursor
  {
    await reset();
    const p = await E('nb3.stage.framePointToScreen(nb3.ids[3], 330, 230)');
    await b.move(p.x, p.y);
    await b.sleep(60);
    const h1 = await E('nb3.store.state.hover');
    await b.move(40, 600);
    await b.sleep(60);
    const h2 = await E('nb3.store.state.hover');
    const want = await E('nb3.ids[3]');
    check('R6 real hover', h1 === want && h2 === null, 'over the star -> ' + h1 + ', over empty -> ' + h2, want + ' then null');
  }

  // R7 real drag of a gizmo handle with the rotate tool
  {
    await reset({ tool: 'rotate', select: 3, stretch: 0.4, rot: { x: -14, y: -38, z: 0 } });
    const hit = await E("nb3.findHandle(nb3.ids[3], 'Y')");
    if (!hit) {
      check('R7 real rotate handle drag', false, 'no Y ring found', 'a Y ring under some pointer position');
    } else {
      await b.move(hit.x, hit.y);
      await b.sleep(60);
      const axis = await E('nb3.stage.gizmo.axis');
      const q0 = await quat();
      await b.drag(hit.x, hit.y, hit.x + 140, hit.y, { steps: 12, hold: 120 });
      await b.sleep(100);
      const t = await E('nb3.store.layer(nb3.ids[3]).t');
      const q1 = await quat();
      const undone = await E('nb3.store.undo()');
      const t2 = await E('nb3.store.layer(nb3.ids[3]).t');
      const can = await E('nb3.store.canUndo()');
      check('R7 real rotate handle drag', axis === 'Y' && Math.abs(t.ry) > 5 && Math.abs(t.rx) < 0.2 && Math.abs(t.rz) < 0.2 && qAng(q0, q1) < 1e-6 && undone && t2.rx === 0 && t2.ry === 0 && t2.rz === 0 && !can,
        'hover axis ' + axis + ', layer turned (' + t.rx + ', ' + t.ry + ', ' + t.rz + '), deck turned ' + r4(qAng(q0, q1)) + ' rad, one undo -> (' + t2.rx + ', ' + t2.ry + ', ' + t2.rz + ')',
        'the Y ring under the pointer; a turn about Y reads as ry only (rx = rz = 0, even past 90 degrees); the deck does not turn; one undo restores');
    }
  }

  // R8 real drag of a move-gizmo handle
  {
    await reset({ tool: 'move', select: 3 });
    const hit = await E("nb3.findHandle(nb3.ids[3], 'X')");
    if (!hit) {
      check('R8 real move handle drag', false, 'no X handle found', 'an X arrow under some pointer position');
    } else {
      await b.move(hit.x, hit.y);
      await b.sleep(60);
      const q0 = await quat();
      await b.drag(hit.x, hit.y, hit.x + 80, hit.y, { steps: 8, hold: 100 });
      await b.sleep(100);
      const t = await E('nb3.store.layer(nb3.ids[3]).t');
      const q1 = await quat();
      check('R8 real move handle drag', t.x > 20 && Math.abs(t.y) < 0.5 && Math.abs(t.z) < 0.5 && qAng(q0, q1) < 1e-6,
        't (' + t.x + ', ' + t.y + ', ' + t.z + '), deck turned ' + r4(qAng(q0, q1)) + ' rad', 'x moves along the arrow, y and z stay, the deck does not turn');
    }
  }

  // R9 Space + drag pans
  {
    await reset();
    const wpp = await E('nb3.stage.debugState().wpp');
    await b.keyDown(' ');
    await b.drag(600, 500, 700, 550, { steps: 6 });
    await b.keyUp(' ');
    await b.sleep(80);
    const pan = await E('nb3.stage.debugState().pan');
    check('R9 Space-drag pans', Math.abs(pan.x + 100 * wpp) < 1e-4 && Math.abs(pan.y - 50 * wpp) < 1e-4, 'pan (' + r4(pan.x) + ', ' + r4(pan.y) + ')', '(' + r4(-100 * wpp) + ', ' + r4(50 * wpp) + ') = (-100*wpp, +50*wpp)');
  }

  // R10 spin turns at 20 deg/s and stops when switched off
  {
    await reset();
    await E("nb3.store.setView({ spin: true }, { source: 'ui' })");
    await b.sleep(150);
    const a = await E('({ t: performance.now(), q: nb3.stage.getQuat() })');
    await b.sleep(1000);
    const c = await E('({ t: performance.now(), q: nb3.stage.getQuat() })');
    const rate = ((qAng(a.q, c.q) * 180) / Math.PI) / ((c.t - a.t) / 1000);
    await E("nb3.store.setView({ spin: false }, { source: 'ui' })");
    await b.sleep(150);
    const d = await quat();
    await b.sleep(300);
    const e = await quat();
    check('R10 spin', Math.abs(rate - 20) < 2 && qAng(d, e) < 1e-6, 'turned at ' + r4(rate) + ' deg/s, ' + r4(qAng(d, e)) + ' rad after switching off', '20 deg/s (+-2), stops when switched off');
  }

  // R11 preset glide and frame glide
  {
    await reset();
    await E("nb3.stage.setViewPreset('top')");
    await b.sleep(1500);
    const q = await quat();
    const want = await E("(() => { const T = nb3.THREE; const e = new T.Euler(Math.PI / 2, 0, 0, 'XYZ'); const q = new T.Quaternion().setFromEuler(e); return [q.x, q.y, q.z, q.w]; })()");
    const e1 = qAng(q, want);
    await b.wheel(900, 300, -300);
    await b.drag(600, 500, 680, 560, { steps: 6, button: 'right' });
    await b.sleep(100);
    const before = await E('({ zoom: nb3.stage.debugState().zoom, pan: nb3.stage.debugState().pan })');
    await E('nb3.stage.frame()');
    await b.sleep(1500);
    const after = await E('({ zoom: nb3.stage.debugState().zoom, pan: nb3.stage.debugState().pan })');
    check('R11 preset and frame glides', e1 < 0.002 && before.zoom > 1.2 && Math.abs(after.zoom - 1) < 1e-3 && Math.abs(after.pan.x) < 1e-4 && Math.abs(after.pan.y) < 1e-4,
      'top preset error ' + r4(e1) + ' rad; before frame zoom ' + r4(before.zoom) + ' pan (' + r4(before.pan.x) + ', ' + r4(before.pan.y) + '), after zoom ' + r4(after.zoom) + ' pan (' + r4(after.pan.x) + ', ' + r4(after.pan.y) + ')',
      'Q = rot -90,0,0 after the glide; frame() returns zoom to 1 and pan to 0');
  }

  // R12 double click on empty stage frames the view
  {
    await reset();
    await b.wheel(720, 450, 300);
    await b.sleep(100);
    const z0 = await E('nb3.stage.debugState().zoom');
    await b.click(40, 600, { count: 2 });
    await b.sleep(1500);
    const z1 = await E('nb3.stage.debugState().zoom');
    await b.wheel(720, 450, -300);
    await b.sleep(100);
    const p = await E('nb3.stage.framePointToScreen(nb3.ids[3], 330, 230)');
    await b.click(p.x, p.y, { count: 2 });
    await b.sleep(900);
    const z2 = await E('nb3.stage.debugState().zoom');
    check('R12 double click frames', z0 < 0.8 && Math.abs(z1 - 1) < 1e-3 && z2 > 1.2, 'zoomed out to ' + r4(z0) + ', double click on empty -> ' + r4(z1) + '; zoomed in to ' + r4(z2) + ' and a double click on a layer left it',
      'empty stage: back to 1; on a layer: no framing');
  }

  // R13 name tags: click selects, wheel over a tag zooms
  {
    await reset({ stretch: 0.5, rot: { x: -14, y: -38, z: 0 } });
    await b.sleep(100);
    const r = await b.rect('.sheet-tag[data-id="Lharness3"]');
    await b.click(r.cx, r.cy);
    await b.sleep(60);
    const sel = await E('nb3.store.state.selection');
    const z0 = await E('nb3.stage.debugState().zoom');
    await b.wheel(r.cx, r.cy, -200);
    await b.sleep(100);
    const z1 = await E('nb3.stage.debugState().zoom');
    check('R13 name tags', sel === 'Lharness3' && z1 > z0 * 1.2, 'tag click selected ' + sel + ', wheel over the tag zoomed ' + r4(z0) + ' -> ' + r4(z1), 'click selects its layer, wheel over a tag still zooms');
  }

  // R14 resize
  {
    await reset({ stretch: 0.4, rot: { x: -14, y: -38, z: 0 } });
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1000, height: 700, deviceScaleFactor: 1, mobile: false });
    await b.sleep(500);
    const d = await E('nb3.stage.debugState()');
    const inside = d.sheets.every((s) => s.corners.every((c) => c.x >= 0 && c.x <= d.size.w && c.y >= 0 && c.y <= d.size.h));
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await b.sleep(500);
    const d2 = await E('nb3.stage.debugState().size');
    check('R14 resize', d.size.w === 1000 && d.size.h === 700 && inside && d2.w === 1440 && d2.h === 900, 'size ' + d.size.w + 'x' + d.size.h + ', corners inside ' + inside + ', back to ' + d2.w + 'x' + d2.h, 'follows the window, keeps everything in view');
  }

  // R15 playOpen: a screenshot mid-way and one after it settles
  {
    await reset();
    await b.sleep(150);
    await E(`(() => { nb3.samples = []; nb3.frames0 = nb3.stage.renderer.info.render.frame;
      const f = () => { const v = nb3.store.state.view; nb3.samples.push([performance.now(), v.stretch].concat(nb3.stage.getQuat())); nb3.raf = requestAnimationFrame(f); }; f();
      nb3.p = nb3.stage.playOpen(); nb3.t0 = performance.now(); return 1; })()`);
    await b.sleep(620);
    const midA = await E('nb3.store.state.view.stretch');
    await b.screenshot(shotPath('playopen-mid'));
    const midB = await E('({ stretch: nb3.store.state.view.stretch, t: performance.now() - nb3.t0 })');
    const finished = await E('nb3.p');
    await b.sleep(600);
    await b.screenshot(shotPath('playopen-end'));
    const r = await E(`(() => { cancelAnimationFrame(nb3.raf); const s = nb3.samples, d = nb3.stage.debugState();
      return { stretch: nb3.store.state.view.stretch, rot: d.rot, fitD: d.fitD, settled: d.sheets.every((x) => Math.abs(x.pos[2] - x.target[2]) < 1e-6),
        n: s.length, frames: nb3.stage.renderer.info.render.frame - nb3.frames0, span: s[s.length - 1][0] - s[0][0], samples: s }; })()`);
    let mono = true;
    let maxGap = 0;
    for (let i = 1; i < r.samples.length; i++) {
      if (r.samples[i][1] < r.samples[i - 1][1] - 1e-9) mono = false;
      maxGap = Math.max(maxGap, r.samples[i][0] - r.samples[i - 1][0]);
    }
    const wantRot = await E("(() => { const T = nb3.THREE; const e = new T.Euler(-(-14) * Math.PI / 180, (-38) * Math.PI / 180, 0, 'XYZ'); const q = new T.Quaternion().setFromEuler(e); return [q.x, q.y, q.z, q.w]; })()");
    const lastQ = r.samples[r.samples.length - 1].slice(2);
    const rotErr = qAng(lastQ, wantRot);
    check('R15 playOpen', finished === true && Math.abs(r.stretch - 0.4) < 1e-6 && rotErr < 0.002 && r.settled && mono && midA > 0.02 && midA < 0.38,
      'mid-way stretch ' + r4(midA) + ' to ' + r4(midB.stretch) + ' at ' + Math.round(midB.t) + ' ms; promise ' + finished + '; end stretch ' + r4(r.stretch) + ', rot ' + JSON.stringify(r.rot) + ', rotation error ' + r4(rotErr)
        + ' rad, sheets settled ' + r.settled + '; stretch monotonic ' + mono + '; ' + r.frames + ' frames drawn over ' + Math.round(r.span) + ' ms (largest gap ' + Math.round(maxGap) + ' ms)',
      'stretch eases 0 -> 0.4 with the turn to rot -14,-38,0, mid-way screenshot at 0.02-0.38, then settled');
  }

  // R16 any pointer press cancels the open-up tween
  {
    await reset();
    await E('nb3.p = nb3.stage.playOpen({ ms: 2400 }); 1');
    await b.sleep(500);
    await b.drag(520, 450, 560, 450, { steps: 4, hold: 150 });
    const res = await E('nb3.p');
    const s0 = await E('nb3.store.state.view.stretch');
    await b.sleep(400);
    const s1 = await E('nb3.store.state.view.stretch');
    check('R16 input cancels playOpen', res === false && s0 === s1 && s1 < 0.4, 'promise ' + res + ', stretch stays ' + r4(s1), 'resolves false and stops where the user took over');
  }

  // R17 prefers-reduced-motion is followed live: every glide and tween jumps
  {
    await reset();
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await b.sleep(150);
    const on = await E('nb3.stage.instant');
    const r = await E(`(async () => { const t0 = performance.now(); const ok = await nb3.stage.playOpen();
      return { ok, ms: performance.now() - t0, stretch: nb3.store.state.view.stretch, rot: nb3.stage.debugState().rot }; })()`);
    await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
    await b.sleep(150);
    const off = await E('nb3.stage.instant');
    check('R17 reduced motion', on === true && r.ok === true && r.ms < 150 && r.stretch === 0.4 && r.rot.y === -38 && off === false,
      'instant with the preference on: ' + on + '; playOpen resolved ' + r.ok + ' after ' + Math.round(r.ms) + ' ms at stretch ' + r.stretch + ', rot ' + JSON.stringify(r.rot) + '; instant after switching it off: ' + off,
      'playOpen lands at once (0.4, rot -14,-38,0) while the preference is on, and smoothing returns when it is off');
  }

  // R18 the stretch slider, dragged 0 -> 1 in ten steps with real time between them, moves every sheet continuously
  {
    await reset({ stretch: 0, rot: { x: -14, y: -38, z: 0 } });
    await b.sleep(300);
    const marks = [];
    let allSettled = true;
    for (let i = 0; i <= 10; i++) {
      const s = Math.round(i * 10) / 100;
      await E(`nb3.store.setView({ stretch: ${s} }, { source: 'ui' })`);
      let settled = false;
      for (let w = 0; w < 40 && !settled; w++) {
        await b.sleep(100);
        settled = await E(`(() => { const st = nb3.stage; st.debugState(); return st.sheets.records.every((r) => !r.layer.visible || r.group.position.distanceTo(r.target) < 1e-4)
          && Math.abs(st.fitD - st._fitTarget) < 1e-3 * st._fitTarget && Math.abs(st.fitOff.x - st._offTarget.x) < 1e-3 * st._fitTarget && Math.abs(st.fitOff.y - st._offTarget.y) < 1e-3 * st._fitTarget; })()`);
      }
      allSettled = allSettled && settled;
      marks.push(await E('(() => { const d = nb3.stage.debugState(); return { stretch: d.stretch, size: d.size, c: d.sheets.map((x) => x.centre), k: d.sheets.map((x) => x.corners) }; })()'));
    }
    const W = marks[0].size.w;
    const H = marks[0].size.h;
    let worst = 0;
    let worstAt = '';
    let worstCorner = 0;
    const perStep = [];
    for (let i = 1; i < marks.length; i++) {
      let stepMax = 0;
      marks[i].c.forEach((c, j) => {
        const j2 = Math.hypot(c.x - marks[i - 1].c[j].x, c.y - marks[i - 1].c[j].y);
        stepMax = Math.max(stepMax, j2);
        if (j2 > worst) {
          worst = j2;
          worstAt = 'sheet ' + j + ' from stretch ' + marks[i - 1].stretch + ' to ' + marks[i].stretch;
        }
        marks[i].k[j].forEach((p, m) => { worstCorner = Math.max(worstCorner, Math.hypot(p.x - marks[i - 1].k[j][m].x, p.y - marks[i - 1].k[j][m].y)); });
      });
      perStep.push(Math.round(stepMax));
    }
    check('R18 stretch 0 -> 1 in ten real steps is continuous', allSettled && worst <= W / 6, 'every step settled ' + allSettled + '; largest move of any sheet centre between consecutive steps ' + r4(worst) + ' px ('
      + r4(worst / W) + ' of the canvas width, ' + r4(worst / H) + ' of its height; ' + worstAt + '), largest corner move ' + r4(worstCorner) + ' px; per step (px): ' + perStep.join(', '),
      'no sheet jumps more than a sixth of the canvas (' + r4(W / 6) + ' px) between consecutive settled steps');
  }

  // R19 a turntable keeps one steady distance over a full turn: from a front view (where the turn needs more room than the
  // still view, so the distance glides once when spin starts) and from the three-quarter view; the clock is advanced by hand
  // (0.1 s a step, after a 2 s settle), and once more on the real clock for 18.5 s
  for (const start of [{ name: 'front', rot: { x: 0, y: 0, z: 0 }, stretch: 0.6 }, { name: 'three-quarter', rot: { x: -14, y: -38, z: 0 }, stretch: 0.3 }]) {
    await reset({ stretch: start.stretch, rot: start.rot });
    await b.sleep(300);
    const r = await E(`(() => { const st = nb3.stage; const T = nb3.THREE; const still = st.fitD;
      nb3.store.setView({ spin: true }, { source: 'ui' });
      for (let i = 0; i < 20; i++) st.advance(0.1);
      const ds = [], xs = [], ys = [], wpp = st.debugState().wpp; let prev = st.getQuat().slice(), turned = 0; const qa = new T.Quaternion(), qb = new T.Quaternion();
      for (let i = 0; i < 190; i++) { st.advance(0.1); ds.push(st.fitD); xs.push(st.fitOff.x); ys.push(st.fitOff.y);
        const c = st.getQuat(); qa.set(prev[0], prev[1], prev[2], prev[3]); qb.set(c[0], c[1], c[2], c[3]); turned += qa.angleTo(qb); prev = c.slice(); }
      nb3.store.setView({ spin: false }, { source: 'ui' });
      const lo = Math.min(...ds), hi = Math.max(...ds);
      return { still, lo, hi, mean: ds.reduce((x, y) => x + y, 0) / ds.length, offX: (Math.max(...xs) - Math.min(...xs)) / wpp, offY: (Math.max(...ys) - Math.min(...ys)) / wpp, steps: ds.length, turned: turned * 180 / Math.PI }; })()`);
    const spread = (r.hi - r.lo) / r.mean;
    check('R19 turntable distance is steady over a full turn (' + start.name + ', stepped clock)', spread < 0.005 && r.turned > 360,
      'distance before spin ' + r4(r.still) + ', then over ' + r.steps + ' steps of 0.1 s (' + r4(r.turned) + ' deg turned) from ' + r4(r.lo) + ' to ' + r4(r.hi) + ' = ' + r4(spread * 100) + '% of its mean; the fit offset varied by ' + r4(r.offX) + ' px in x and ' + r4(r.offY) + ' px in y',
      'fit distance varies by less than 0.5% over more than 360 degrees');
  }
  {
    await reset({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 } });
    await b.sleep(300);
    await E("nb3.store.setView({ spin: true }, { source: 'ui' })");
    await b.sleep(2000);
    await E('(() => { const st = nb3.stage; nb3.sp = { d: [], x: [], y: [], t: [] }; const f = () => { nb3.sp.t.push(performance.now()); nb3.sp.d.push(st.fitD); nb3.sp.x.push(st.fitOff.x); nb3.sp.y.push(st.fitOff.y); nb3.sp.raf = requestAnimationFrame(f); }; f(); return 1; })()');
    await b.sleep(18500);
    const r = await E(`(() => { cancelAnimationFrame(nb3.sp.raf); nb3.store.setView({ spin: false }, { source: 'ui' }); const s = nb3.sp; const wpp = nb3.stage.debugState().wpp;
      const lo = Math.min(...s.d), hi = Math.max(...s.d); return { n: s.d.length, ms: s.t[s.t.length - 1] - s.t[0], lo, hi, mean: s.d.reduce((a, c) => a + c, 0) / s.d.length,
        offX: (Math.max(...s.x) - Math.min(...s.x)) / wpp, offY: (Math.max(...s.y) - Math.min(...s.y)) / wpp }; })()`);
    const spread = (r.hi - r.lo) / r.mean;
    check('R19 turntable distance is steady over a full turn (front, real clock)', spread < 0.005 && r.ms > 18000,
      r.n + ' frames over ' + Math.round(r.ms) + ' ms (' + r4((r.ms / 1000) * 20) + ' deg at 20 deg/s): fit distance from ' + r4(r.lo) + ' to ' + r4(r.hi) + ' = ' + r4(spread * 100) + '% of its mean; the fit offset varied by ' + r4(r.offX) + ' px in x and ' + r4(r.offY) + ' px in y',
      'fit distance varies by less than 0.5% over a full turn (18 s at 20 deg/s)');
  }

  // R20 gizmo colours: the studio's axis colours at rest, the highlight on hover and while dragging, faint plane handles
  {
    await reset({ tool: 'rotate', select: 3, stretch: 0.4, rot: { x: -14, y: -38, z: 0 } });
    await b.sleep(200);
    const read = (mode) => E(`(() => { const out = {}; for (const h of nb3.stage.gizmo.tc._gizmo.gizmo.${mode}.children) { if (!h.material) continue;
      out[h.name] = h.material.color.getHexString() + '@' + Math.round(h.material.opacity * 100) / 100; } return out; })()`);
    const rest = await read('rotate');
    const hit = await E("nb3.findHandle(nb3.ids[3], 'Y')");
    await b.move(hit.x, hit.y);
    await b.sleep(150);
    const hover = await read('rotate');
    const moving = b.drag(hit.x, hit.y, hit.x + 90, hit.y, { steps: 10, pause: 20, hold: 700 });
    await b.sleep(500);
    const dragging = await read('rotate');
    const wasDragging = await E('nb3.stage.gizmo.dragging');
    await b.screenshot(shotPath('gizmo-drag'));
    await moving;
    await b.sleep(150);
    await b.move(40, 600);
    await b.sleep(150);
    const after = await read('rotate');
    await reset({ tool: 'move', select: 3 });
    await b.sleep(200);
    const mv = await read('translate');
    const want = { X: 'f2555a@1', Y: '6fcf5a@1', Z: '4c8df6@1', E: 'a8adb7@0.5' };
    const restOk = Object.keys(want).every((k) => rest[k] === want[k]);
    const planesOk = mv.X === 'f2555a@1' && mv.Y === '6fcf5a@1' && mv.Z === '4c8df6@1' && mv.XY === '4c8df6@0.25' && mv.YZ === 'f2555a@0.25' && mv.XZ === '6fcf5a@0.25';
    check('R20 gizmo colours', restOk && planesOk && hover.Y === 'ffd23f@1' && hover.X === 'f2555a@1' && wasDragging && dragging.Y === 'ffd23f@1' && dragging.X === 'f2555a@1' && after.Y === '6fcf5a@1',
      'rotate at rest ' + JSON.stringify(rest) + '; hovering Y ' + JSON.stringify({ X: hover.X, Y: hover.Y, Z: hover.Z }) + '; dragging Y (' + wasDragging + ') ' + JSON.stringify({ X: dragging.X, Y: dragging.Y, Z: dragging.Z })
        + '; pointer away ' + JSON.stringify({ Y: after.Y }) + '; move at rest ' + JSON.stringify(mv),
      'X #F2555A, Y #6FCF5A, Z #4C8DF6, free-rotate ring #A8ADB7 at 0.5; the hovered and the dragged handle #FFD23F; plane handles at 0.25 in the colour of the axis they are perpendicular to');
  }

  // R22 round 3: an orientation set from numbers is reported as those numbers when the glide ends. Real key presses 1 to 5
  // (main.js PRESET_KEYS) on the real clock walk all 20 ordered pairs of the five presets: one closed walk of 21 presses in
  // which every ordered pair (a, b) is used exactly once. After each press the glide is waited out, then the reported
  // triple (store.state.view.rot, which the X / Y / Z fields show) and the stage's own read-back must be the preset's.
  {
    const names = ['front', 'threeQuarter', 'right', 'top', 'back'];
    const keys = { front: '1', threeQuarter: '2', right: '3', top: '4', back: '5' };
    const triple = { front: [0, 0, 0], threeQuarter: [-14, -38, 0], right: [0, -90, 0], top: [-90, 0, 0], back: [0, 180, 0] };
    // Hierholzer on the complete directed graph of the five presets: a closed walk using every ordered pair once
    const out = names.map((n) => names.filter((m) => m !== n));
    const stack = [0];
    const walk = [];
    while (stack.length) {
      const v = stack[stack.length - 1];
      if (out[v].length) stack.push(names.indexOf(out[v].shift()));
      else walk.push(stack.pop());
    }
    walk.reverse();
    await reset({ stretch: 0.4 });
    await b.sleep(200);
    const settle = async () => {
      await b.sleep(80);
      for (let i = 0; i < 80; i++) {
        if (!(await E('nb3.stage.rig.busy'))) break;
        await b.sleep(50);
      }
      await b.sleep(60);
    };
    const read = () => E('(() => { const r = nb3.store.state.view.rot; const d = nb3.stage.debugState().rot; return { store: [r.x, r.y, r.z], stage: [d.x, d.y, d.z], busy: nb3.stage.rig.busy }; })()');
    const same = (a, t) => a[0] === t[0] && a[1] === t[1] && a[2] === t[2];
    const bad = [];
    const seen = new Set();
    let presses = 0;
    for (let i = 0; i < walk.length; i++) {
      const to = names[walk[i]];
      if (i > 0) seen.add(names[walk[i - 1]] + '>' + to);
      await b.key(keys[to]);
      presses++;
      await settle();
      const r = await read();
      if (!same(r.store, triple[to]) || !same(r.stage, triple[to]) || r.busy) bad.push((i ? names[walk[i - 1]] : 'start') + ' > ' + to + ' read store ' + r.store.join(',') + ' stage ' + r.stage.join(',') + (r.busy ? ' (still busy)' : ''));
    }
    // a press that interrupts a running glide, 120 ms into it, still ends on the new preset's own numbers
    const cut = [];
    for (const [first, second] of [['top', 'back'], ['back', 'top'], ['right', 'back'], ['front', 'top']]) {
      await b.key(keys.front);
      await settle();
      await b.key(keys[first]);
      await b.sleep(120);
      await b.key(keys[second]);
      await settle();
      const r = await read();
      if (!same(r.store, triple[second]) || !same(r.stage, triple[second])) cut.push(first + ' cut by ' + second + ' read ' + r.store.join(','));
      else cut.push(first + ' cut by ' + second + ' ok');
    }
    const cutOk = cut.every((s) => s.endsWith(' ok'));
    check('R22 every ordered pair of presets ends on the second one\'s own triple', bad.length === 0 && seen.size === 20 && presses === 21 && cutOk,
      seen.size + ' distinct ordered pairs in ' + presses + ' real key presses (' + walk.map((v) => keys[names[v]]).join(' ') + '): ' + (bad.length ? bad.join('; ') : 'every landing read the preset\'s own triple on the store and on the stage')
        + '; glides cut by the next key: ' + cut.join(', '),
      'front 0,0,0 · threeQuarter -14,-38,0 · right 0,-90,0 · top -90,0,0 · back 0,180,0 exactly, for all 20 ordered pairs, also when the next key arrives mid-glide');
  }

  // R23 round 3: the orientation cube lives where its canvas lives. The canvas moved into a side panel outside the stage
  // (?navpanel=1, the 84x84 CSS canvas of the app) takes a real click on an axis end, a real orbit drag with the pointer leaving
  // the canvas, survives being hidden and shown, and at device pixel ratio 2 draws a bitmap of 2x its CSS size without growing.
  {
    await b.goto(BASE + '?navpanel=1', { waitFor: 'document.body.dataset.ready === "1"' });
    await b.sleep(300);
    await reset({ stretch: 0.4, rot: { x: -14, y: -38, z: 0 } });
    await E('nb3.stage.setInstant(true)');
    const inPanel = await E('(() => { const c = document.getElementById("navCanvas"); return !!c.closest("#sidePanel") && !document.getElementById("stageMount").contains(c); })()');
    await E('nb3.stage.renderNow()');
    const rc = await b.rect('#navCanvas');
    // the cube's own drawing data: the +Z end (the disc that looks down the deck's front) is found from it
    const ends = await E('nb3.stage.navcube.ends.map((e) => ({ key: e.key, x: e.x, y: e.y, z: e.z }))');
    const css0 = await E('({ w: document.getElementById("navCanvas").clientWidth, h: document.getElementById("navCanvas").clientHeight, bw: document.getElementById("navCanvas").width, bh: document.getElementById("navCanvas").height })');
    // 1. a real click on an axis end: the deck glides (real clock) to that preset's own numbers
    await E('nb3.stage.setInstant(false)');
    const hit = ends.find((e) => e.key === '+Z');
    await b.click(rc.x + hit.x, rc.y + hit.y);
    await b.sleep(150);
    for (let i = 0; i < 60 && (await E('nb3.stage.rig.busy')); i++) await b.sleep(50);
    const after1 = await E('({ rot: nb3.store.state.view.rot })');
    // 2. a real orbit drag that starts on the cube and runs far outside the canvas (pointer capture keeps it)
    const q0 = await quat();
    await b.drag(rc.x + 42, rc.y + 42, rc.x - 300, rc.y + 200, { steps: 12, hold: 150 });
    await b.sleep(150);
    const q1 = await quat();
    const turnedOutside = qAng(q0, q1);
    // 3. hide the panel and show it again: the cube redraws at its own size, the bitmap does not grow
    await E('document.getElementById("sidePanel").style.display = "none"');
    await b.sleep(150);
    await E('nb3.stage.renderNow()');
    const hidden = await E('({ w: document.getElementById("navCanvas").clientWidth, bw: document.getElementById("navCanvas").width })');
    await E('document.getElementById("sidePanel").style.display = ""');
    await b.sleep(200);
    const shown = await E('({ w: document.getElementById("navCanvas").clientWidth, bw: document.getElementById("navCanvas").width, bh: document.getElementById("navCanvas").height })');
    // 4. device pixel ratio 2: bitmap = 2 x CSS size, and stays so over many redraws, hide / show included
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false });
    await b.sleep(400);
    await E('(() => { for (let i = 0; i < 5; i++) nb3.stage.renderNow(); return 1; })()');
    const d2a = await E('({ bw: document.getElementById("navCanvas").width, bh: document.getElementById("navCanvas").height, dpr: window.devicePixelRatio })');
    await E('document.getElementById("sidePanel").style.display = "none"');
    await b.sleep(150);
    await E('(() => { for (let i = 0; i < 3; i++) nb3.stage.renderNow(); return 1; })()');
    await E('document.getElementById("sidePanel").style.display = ""');
    await b.sleep(250);
    await E('(() => { for (let i = 0; i < 5; i++) nb3.stage.renderNow(); return 1; })()');
    const d2b = await E('({ bw: document.getElementById("navCanvas").width, bh: document.getElementById("navCanvas").height, cw: document.getElementById("navCanvas").clientWidth })');
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
    await b.sleep(300);
    const clicked = after1.rot.x === 0 && after1.rot.y === 0 && after1.rot.z === 0;
    check('R23 the orientation cube works from a side panel', inPanel && css0.w === 84 && css0.h === 84 && clicked && turnedOutside > 0.3
      && hidden.w === 0 && hidden.bw === css0.bw && shown.w === 84 && shown.bw === css0.bw && d2a.bw === 168 && d2a.bh === 168 && d2b.bw === 168 && d2b.bh === 168 && d2b.cw === 84,
      'canvas in the side panel, outside the stage element: ' + inPanel + ', ' + css0.w + 'x' + css0.h + ' CSS px, bitmap ' + css0.bw + 'x' + css0.bh + '; a real click on the "' + hit.key + '" end -> rot ' + JSON.stringify(after1.rot)
        + '; a real drag from the cube to 340 px outside it turned the deck ' + r4(turnedOutside) + ' rad; hidden (' + hidden.w + ' CSS px, bitmap ' + hidden.bw + ') and shown again (' + shown.w + ' CSS px, bitmap ' + shown.bw + 'x' + shown.bh
        + '); at device pixel ratio ' + d2a.dpr + ': bitmap ' + d2a.bw + 'x' + d2a.bh + ', after five redraws, a hide and a show ' + d2b.bw + 'x' + d2b.bh + ' (CSS ' + d2b.cw + ')',
      'a click on the +Z end lands exactly on front (0, 0, 0); an orbit drag that leaves the canvas keeps turning the deck; hidden = no drawing and no growth; at DPR 2 the bitmap is 168x168 for the 84x84 canvas and never grows');
  }

  const errs = b.errors.slice();
  check('R21 no console errors during any of it', errs.length === 0, errs.length ? errs.join(' | ').slice(0, 600) : 'none', 'no console.error and no uncaught exception');
} catch (e) {
  failures++;
  console.log('SCRIPT ERROR ' + (e && e.stack ? e.stack : e));
} finally {
  await b.close();
}
console.log('\nFAILURES: ' + failures);
process.exit(failures);

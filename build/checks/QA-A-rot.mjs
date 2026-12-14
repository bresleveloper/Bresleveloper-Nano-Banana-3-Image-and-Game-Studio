// QA-A dig 2, parts A-F: rotate fully. Real mouse events, real clock, real inertia and glides (page NOT in debug mode).
// A: ten turns each way about screen Y.  B: ten turns each way about screen X.  C: ten rolls (Shift) each way.
// D: 80 random mixed strokes.  E: typed values in the X/Y/Z fields.  F: the orientation cube.
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep, stopIfStarted } from './QA-A-lib.mjs';

const ONLY = process.argv[2] || 'ABCDEF';
openOut('rot' + (process.argv[2] ? '-' + process.argv[2] : ''));
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
const ORBIT = 0.0055;
const TURN_PX = (2 * Math.PI) / ORBIT; // 1142.4 px per full turn

await b.eval(`(async () => { await window.__qaOpen({ n: 8, w: 1200, h: 675, name: 'rot' }); window.__nb3.store.setView({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 } }, { source: 'qa' }); return true; })()`);
await sleep(700);

// recorder: one sample per delivered pointermove, taken after the stage's own handler
await b.eval(`(() => {
  const { stage, store } = window.__nb3;
  const out = { events: [], tag: '', on: false, stroke: 0 };
  const vals = () => [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => Number(e.textContent.replace('\\u2212', '-')));
  const handler = (e) => {
    if (!out.on) return;
    const q = stage.rig.Q;
    out.events.push({ tag: out.tag, t: performance.now(), q: [q.x, q.y, q.z, q.w], rot: { ...store.state.view.rot }, f: vals(), cx: e.clientX, cy: e.clientY, shift: e.shiftKey, stroke: out.stroke });
  };
  window.addEventListener('pointerdown', () => { out.stroke++; window.addEventListener('pointermove', handler); }, false);
  window.addEventListener('pointerup', () => window.removeEventListener('pointermove', handler), false);
  window.__rec = out;
  const quatOf = (r) => { const rad = (d) => (d * Math.PI) / 180; const x = -rad(r.x) / 2, y = rad(r.y) / 2, z = -rad(r.z) / 2; const [c1, c2, c3] = [Math.cos(x), Math.cos(y), Math.cos(z)]; const [s1, s2, s3] = [Math.sin(x), Math.sin(y), Math.sin(z)]; return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]; };
  const ang = (a, c) => { const d = Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
  const wrap = (d) => { let w = d % 360; if (w > 180) w -= 360; if (w < -180) w += 360; return w; };
  window.__analyse = (tag, canvasCx, canvasCy) => {
    const ev = out.events.filter((e) => e.tag === tag);
    let bigReadout = 0, maxStep = 0, stops = 0, jumps = 0, worstJump = null, readoutJump = 0, worstReadout = null, agree = 0, fieldVsRot = 0, nanSeen = 0, rollBig = 0;
    let acc = 0; // expected rotation (deg) since the Q last changed
    let prev = null;
    for (const e of ev) {
      if (e.q.some((v) => !Number.isFinite(v)) || e.f.some((v) => !Number.isFinite(v))) nanSeen++;
      if (prev && prev.stroke !== e.stroke) { prev = null; acc = 0; }
      if (prev) {
        let exp;
        if (e.shift) {
          const a0 = Math.atan2(prev.cy - canvasCy, prev.cx - canvasCx), a1 = Math.atan2(e.cy - canvasCy, e.cx - canvasCx);
          let d = a1 - a0; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
          exp = Math.abs(d) * 180 / Math.PI;
          if (exp > 60) rollBig++;
        } else exp = Math.hypot(e.cx - prev.cx, e.cy - prev.cy) * ${ORBIT} * 180 / Math.PI;
        acc += exp;
        const step = ang(prev.q, e.q);
        maxStep = Math.max(maxStep, step);
        if (step < 0.02) { if (acc > 1.0 && prev.moved !== false) { /* pointer moved, deck did not (maybe under the 4 px threshold at the start) */ } }
        else {
          if (Math.abs(step - acc) > 1.5 + 0.06 * acc) { jumps++; if (!worstJump || Math.abs(step - acc) > worstJump.d) worstJump = { d: round2(Math.abs(step - acc)), step: round2(step), expected: round2(acc), i: ev.indexOf(e) }; }
          acc = 0;
        }
        const dr = Math.max(Math.abs(wrap(e.rot.x - prev.rot.x)), Math.abs(wrap(e.rot.y - prev.rot.y)), Math.abs(wrap(e.rot.z - prev.rot.z)));
        const rj = dr - Math.max(step, 0);
        if (rj > 10) bigReadout++;
        if (rj > readoutJump) { readoutJump = rj; worstReadout = { dRot: round2(dr), step: round2(step), rotFrom: prev.rot, rotTo: e.rot }; }
      }
      agree = Math.max(agree, ang(quatOf({ x: e.f[0], y: e.f[1], z: e.f[2] }), e.q));
      fieldVsRot = Math.max(fieldVsRot, ang(quatOf(e.rot), e.q));
      prev = e;
    }
    return { n: ev.length, maxStep: round2(maxStep), stops, jumps, worstJump, readoutJumpOverStep: round2(readoutJump), eventsWithReadoutJumpOver10deg: bigReadout, worstReadout, fieldsVsDrawingMaxDeg: round2(agree), storeRotVsDrawingMaxDeg: round2(fieldVsRot), nanSeen, rollBigSteps: rollBig };
  };
  function round2(v) { return Math.round(v * 100) / 100; }
  return true;
})()`);

const canvasRect = await b.rect('#stageMount canvas');
const CX = canvasRect.x + canvasRect.w / 2;
const CY = canvasRect.y + canvasRect.h / 2;
say('canvas ' + j(canvasRect));
const tag = (t) => b.eval(`(window.__rec.tag = ${JSON.stringify(t)}, window.__rec.on = true, true)`);
const untag = () => b.eval(`(window.__rec.on = false, true)`);
const state = () => b.eval(`(() => { const { stage, store } = window.__nb3; const q = stage.rig.Q; const d = stage.debugState(); return { q: [q.x, q.y, q.z, q.w], rot: store.state.view.rot, fields: [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent), busy: stage.rig.busy, size: d.size, zoom: d.zoom, pan: d.pan }; })()`);
const reset = async () => { await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' }); return true; })()`); await sleep(300); };
const settle = async () => { for (let i = 0; i < 40; i++) { const s = await state(); if (!s.busy) return s; await sleep(100); } return state(); };
const angleToIdentity = (q) => (2 * Math.acos(Math.min(1, Math.abs(q[3]))) * 180) / Math.PI;
const overshoot = () => b.eval(`(() => { const d = window.__nb3.stage.debugState(); let o = 0, behind = 0; for (const s of d.sheets) if (s.corners) for (const c of s.corners) { if (c.behind) behind++; o = Math.max(o, -c.x, c.x - d.size.w, -c.y, c.y - d.size.h); } return { overshoot: Math.round(o * 10) / 10, behind }; })()`);

async function strokes(label, pts, total, axis, sign, shift = false) {
  await reset();
  await tag(label);
  let done = 0;
  const startX = axis === 'x' ? 300 : 568;
  const startY = axis === 'x' ? 450 : 140;
  while (done < total - 0.001) {
    const len = Math.min(axis === 'x' ? 700 : 650, total - done);
    const n = Math.max(1, Math.round(len / 35));
    const points = [];
    for (let i = 0; i <= n; i++) {
      const d = (len * i) / n; // distance travelled so far; to the left or up the pointer starts at the far end
      const off = sign > 0 ? d : len - d;
      points.push(axis === 'x' ? [startX + off, startY] : [startX, startY + off]);
    }
    await b.path(points, { pause: 4, hold: 200 });
    done += len;
  }
  await untag();
  const s = await settle();
  const an = await b.eval(`window.__analyse(${JSON.stringify(label)}, ${CX}, ${CY})`);
  const ov = await overshoot();
  say(`${label}: strokes of up to ${axis === 'x' ? 700 : 650}px, total ${Math.round(total)} px = ${round(total / TURN_PX, 3)} turns -> final angle to identity ${round(angleToIdentity(s.q), 3)} deg, fields ${j(s.fields)}, store rot ${j(s.rot)}`);
  say('   ' + j(an));
  say('   deck outside canvas by ' + ov.overshoot + ' px; corners behind camera ' + ov.behind);
  return { s, an };
}

say('\n== A: ten full turns about screen Y (horizontal drags), each way');
if (ONLY.includes('A')) { await strokes('A-right', 0, 10 * TURN_PX, 'x', 1); await strokes('A-left', 0, 10 * TURN_PX, 'x', -1); }
say('\n== B: ten full turns about screen X (vertical drags), each way');
if (ONLY.includes('B')) { await strokes('B-down', 0, 10 * TURN_PX, 'y', 1); await strokes('B-up', 0, 10 * TURN_PX, 'y', -1); }

say('\n== C: ten rolls with Shift, each way (a circle of radius 280 px around the canvas centre)');
for (const sign of ONLY.includes('C') ? [1, -1] : []) {
  await reset();
  const label = 'C-roll' + (sign > 0 ? 'cw' : 'ccw');
  await tag(label);
  const R = 280;
  const pts = [];
  const perTurn = 120;
  for (let i = 0; i <= 10 * perTurn; i++) {
    const a = sign * (i / perTurn) * 2 * Math.PI;
    pts.push([CX + R * Math.cos(a), CY + R * Math.sin(a)]);
  }
  await b.path(pts, { shift: true, pause: 3, hold: 200 });
  await untag();
  const s = await settle();
  const an = await b.eval(`window.__analyse(${JSON.stringify(label)}, ${CX}, ${CY})`);
  say(`${label}: 10 revolutions -> final angle to identity ${round(angleToIdentity(s.q), 3)} deg, fields ${j(s.fields)}, store rot ${j(s.rot)}`);
  say('   ' + j(an));
}

say('\n== D: 80 random strokes (orbit, Shift = roll), seeded');
await reset();
let seed = 99;
const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
await tag('D-random');
for (let k = 0; k < (ONLY.includes('D') ? 80 : 0); k++) {
  const x0 = 120 + rnd() * 800, y0 = 120 + rnd() * 600;
  const x1 = Math.min(1100, Math.max(100, x0 + (rnd() - 0.5) * 700)), y1 = Math.min(780, Math.max(100, y0 + (rnd() - 0.5) * 500));
  const pts = [];
  const n = 8 + Math.floor(rnd() * 12);
  for (let i = 0; i <= n; i++) pts.push([x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n]);
  await b.path(pts, { shift: rnd() < 0.3, pause: 3, hold: rnd() < 0.5 ? 150 : 0 });
  if (k % 10 === 9) await sleep(120);
}
await untag();
const sD = await settle();
const anD = await b.eval(`window.__analyse('D-random', ${CX}, ${CY})`);
say('D-random final: fields ' + j(sD.fields) + ' store rot ' + j(sD.rot));
say('   ' + j(anD));
say('   ' + j(await overshoot()));

// ---- E: typed values
say('\n== E: typed into the X, Y, Z fields');
async function typeInto(axisIdx, text, { key = 'Enter' } = {}) {
  const sel = `#viewPanel .view-fields .scrub:nth-child(${axisIdx + 1})`;
  const r = await b.rect(sel);
  await b.click(r.x + r.w - 22, r.y + r.h / 2);
  await b.waitFor(`document.querySelector(${JSON.stringify(sel + ' input')})`, 3000);
  await b.eval(`document.querySelector(${JSON.stringify(sel + ' input')}).select()`);
  if (text === '') await b.key('Backspace'); else await b.type(text);
  await b.key(key);
  await sleep(120);
  return b.eval(`(() => { const { stage, store } = window.__nb3; const d = stage.debugState(); const el = document.querySelectorAll('#viewPanel .scrub__value'); return { fields: [...el].map((e) => e.textContent), rot: store.state.view.rot, dbgRot: d.rot, qFinite: d.quat.every(Number.isFinite), editing: Boolean(document.querySelector('#viewPanel .scrub.is-editing')), activeTag: document.activeElement && document.activeElement.tagName }; })()`);
}
await reset();
const typed = [
  [0, '720'], [0, '-1000'], [0, '1e9'], [0, 'abc'], [0, ''], [0, '12abc'], [0, '45.7'], [0, '−30'], [0, '1,5'], [0, '+90'], [0, '.5'], [0, '-'],
  [0, ' 77 '], [0, '٣٣'], [0, '３０'], [0, '9'.repeat(400)], [0, '1' + '0'.repeat(309)],
  [1, '90'], [1, '91'], [1, '-90'], [1, '180'], [1, '181'], [1, '360'], [1, '-180'], [2, '270'], [2, '1e3'],
];
const typedRows = [];
for (const [axis, text] of ONLY.includes('E') ? typed : []) {
  const r = await typeInto(axis, text);
  const shown = text.length > 20 ? text.slice(0, 8) + '...(' + text.length + ' chars)' : text;
  typedRows.push({ axis: 'XYZ'[axis], typed: shown, ...r });
  say(`  ${'XYZ'[axis]} <- "${shown}" => fields ${j(r.fields)} rot ${j(r.rot)} stage ${j(r.dbgRot)} qFinite=${r.qFinite} stillEditing=${r.editing}`);
}
// the fields against the drawing after every typed value
const agreeAfter = await b.eval(`(() => { const { stage, store } = window.__nb3; return stage.getQuat(); })()`);
say('  final quaternion finite: ' + agreeAfter.every(Number.isFinite));
await b.screenshot(join(SHOTS, 'QA-A-rot-typed.png'));

// ---- F: the orientation cube
say('\n== F: the orientation cube');
await reset();
const cubeRect = await b.rect('#navCanvas');
say('cube rect ' + j(cubeRect));
const ends = async () => b.eval(`window.__nb3.stage.navcube.ends.map((e) => ({ key: e.key, x: e.x, y: e.y, z: e.z }))`);
const startOrientations = [[0, 0, 0], [20, 130, 40], [-60, -30, 170], [80, 80, 80], [-10, 200, -90]];
const expectedPreset = { '+X': 'right', '-X': 'left', '+Y': 'top', '-Y': 'bottom', '+Z': 'front', '-Z': 'back' };
const PRESETS = { front: [0, 0, 0], back: [0, 180, 0], right: [0, -90, 0], left: [0, 90, 0], top: [-90, 0, 0], bottom: [90, 0, 0] };
let cubeClicks = 0, cubeOk = 0, cubeHidden = 0;
const cubeBad = [];
for (const o of ONLY.includes('F') ? startOrientations : []) {
  for (const key of ['+X', '-X', '+Y', '-Y', '+Z', '-Z']) {
    await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: ${o[0]}, y: ${o[1]}, z: ${o[2]} } }, { source: 'qa' }); stage.renderNow(); return true; })()`);
    await sleep(60);
    const all = await ends();
    const e = all.find((x) => x.key === key);
    // Review fix (step 4): an axis end that points away and sits under a nearer end (-Z seen from the front) cannot be
    // clicked by anyone; the click lands on the nearer end. It was counted as a MISMATCH; it is now skipped and counted.
    if (all.some((o) => o.key !== key && Math.hypot(o.x - e.x, o.y - e.y) < 6 && o.z > e.z)) { cubeHidden++; continue; }
    await b.click(cubeRect.x + e.x, cubeRect.y + e.y);
    const s = await settle();
    cubeClicks++;
    const want = PRESETS[expectedPreset[key]];
    const got = s.rot;
    const okAngles = Math.abs(got.x - want[0]) < 0.6 && Math.abs(got.y - want[1]) < 0.6 && Math.abs(got.z - want[2]) < 0.6;
    if (okAngles) cubeOk++; else cubeBad.push({ from: o, key, got, want, fields: s.fields });
  }
}
say(`  axis-end clicks: ${cubeClicks}; landed on the named view with exact numbers: ${cubeOk}; ends skipped as hidden under a nearer end: ${cubeHidden}`);
for (const c of cubeBad.slice(0, 10)) say('   MISMATCH ' + j(c));
// drag on the cube
await reset();
await tag('F-cube-drag');
await b.path([[cubeRect.x + 20, cubeRect.y + 20], [cubeRect.x + 40, cubeRect.y + 30], [cubeRect.x + 60, cubeRect.y + 40], [cubeRect.x + 70, cubeRect.y + 60]], { pause: 20, hold: 200 });
await untag();
const sF = await settle();
say('  cube drag: rot ' + j(sF.rot) + ' fields ' + j(sF.fields) + ' angle to identity ' + round(angleToIdentity(sF.q), 2));

say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));
stopIfStarted();

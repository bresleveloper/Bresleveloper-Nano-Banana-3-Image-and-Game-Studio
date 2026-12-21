// QA-A group 2, the parts of the plan the earlier scripts did not cover:
//   R1 one 3000 px horizontal drag (one press, one release) passes +-180 and goes on, no jump
//   R2 one 3000 px vertical drag passes the poles, no jump
//   R3 Shift + one drag that rolls through 360 degrees
//   R4 typed X 270, Y -450, Z 1080: accepted, finite, the view equals the same angles set through the store
//   R5 keys 1-5 land on the five presets exactly
//   R6 after ten random drags the reset button ("Straight on") gives exactly 0, 0, 0
//   R7 the turntable (T): two full turns (720 deg) in real time, no jump, no stop
//   R8 a 400-digit number typed into X (earlier script showed NaN in the field): what is left, and does a reload survive it
//   node build/checks/QA-A-rot3.mjs
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep } from './QA-A-lib.mjs';

openOut('rot3');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&zoom=1' });
const { b } = page;
await installOpenHelper(page);
await b.eval(`window.__nb3.stage.setInstant(false); window.__qaOpen({ n: 6, w: 1200, h: 675, name: 'rot3' })`);
await b.eval(`window.__nb3.store.setView({ stretch: 0.6 }, { source: 'qa' }); true`);
await sleep(600);
const cr = await b.rect('#stageMount canvas');
const CX = cr.x + cr.w / 2, CY = cr.y + cr.h / 2;
const state = () => b.eval(`(() => { const { stage, store } = window.__nb3; const q = stage.rig.Q; return { q: [q.x, q.y, q.z, q.w], rot: store.state.view.rot, fields: [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent), busy: stage.rig.busy, spin: store.state.view.spin }; })()`);
const reset = async () => { await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: 0, y: 0, z: 0 }, spin: false, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'qa' }); return true; })()`); await sleep(300); };
const qang = (a, c) => { const d = Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
// a recorder: the quaternion at every animation frame, with unwrapped total rotation
const REC = `(() => {
  const { stage } = window.__nb3;
  const rec = window.__r3 = { on: false, q0: null, prev: null, total: 0, maxStep: 0, steps: [], frames: 0, nan: 0, t0: 0, tags: [] };
  const ang = (a, c) => { const d = Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
  const tick = () => {
    if (rec.on) {
      const q = stage.rig.Q; const a = [q.x, q.y, q.z, q.w];
      if (a.some((v) => !Number.isFinite(v))) rec.nan++;
      if (rec.prev) { const s = ang(rec.prev, a); rec.total += s; rec.maxStep = Math.max(rec.maxStep, s); rec.steps.push(s); }
      rec.prev = a; rec.frames++;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  window.__r3start = () => { rec.on = true; rec.prev = null; rec.total = 0; rec.maxStep = 0; rec.steps = []; rec.frames = 0; rec.nan = 0; rec.t0 = performance.now(); };
  window.__r3stop = () => { rec.on = false; const s = rec.steps.slice().sort((x, y) => x - y); return { frames: rec.frames, total: Math.round(rec.total * 10) / 10, maxStep: Math.round(rec.maxStep * 100) / 100, medianStep: Math.round((s[Math.floor(s.length / 2)] || 0) * 100) / 100, nan: rec.nan, seconds: Math.round((performance.now() - rec.t0) / 100) / 10 }; };
  return true;
})()`;
await b.eval(REC);
const results = [];
const verdict = (id, ok, text) => { results.push({ id, ok }); say(`${ok ? 'PASS' : 'FAIL'} ${id}: ${text}`); };

// R1: a single 3000 px stroke. The pointer leaves the canvas; that is what a user's drag does.
{
  await reset();
  await b.eval('window.__r3start()');
  const pts2 = []; for (let i = 0; i <= 150; i++) pts2.push([cr.x + 40 + 20 * i, CY]); // x from 20 to 3020
  await b.path(pts2, { pause: 3, hold: 300 });
  const r = await b.eval('window.__r3stop()');
  const s = await state();
  verdict('R1 3000 px horizontal drag', r.total > 360 && r.maxStep < 25 && r.nan === 0, `rotated ${r.total} deg in total over ${r.frames} frames (>= 360 means it passed +-180 and went on), biggest step ${r.maxStep} deg (median ${r.medianStep}), NaN ${r.nan}; fields ${j(s.fields)}`);
}
// R2: vertical
{
  await reset();
  await b.eval('window.__r3start()');
  const pts = []; for (let i = 0; i <= 150; i++) pts.push([CX, cr.y + 40 + 20 * i]);
  await b.path(pts, { pause: 3, hold: 300 });
  const r = await b.eval('window.__r3stop()');
  const s = await state();
  verdict('R2 3000 px vertical drag', r.total > 360 && r.maxStep < 25 && r.nan === 0, `rotated ${r.total} deg in total, biggest step ${r.maxStep} deg (median ${r.medianStep}), NaN ${r.nan}; fields ${j(s.fields)}`);
}
// R3: Shift roll in one stroke, a spiral round the canvas centre
{
  await reset();
  await b.eval('window.__r3start()');
  const pts = []; for (let i = 0; i <= 240; i++) { const a = (i / 120) * 2 * Math.PI; pts.push([CX + 250 * Math.cos(a), CY + 250 * Math.sin(a)]); }
  await b.path(pts, { shift: true, pause: 3, hold: 300 });
  const r = await b.eval('window.__r3stop()');
  const s = await state();
  verdict('R3 Shift + drag, two roll revolutions in one stroke', r.total > 600 && r.maxStep < 12 && r.nan === 0, `rotated ${r.total} deg (about 720 expected), biggest step ${r.maxStep} deg, NaN ${r.nan}; fields ${j(s.fields)}`);
}
// R4: typed 270, -450, 1080
async function typeInto(axisIdx, text) {
  const sel = `#viewPanel .view-fields .scrub:nth-child(${axisIdx + 1})`;
  const r = await b.rect(sel);
  await b.click(r.x + r.w - 22, r.y + r.h / 2);
  await b.waitFor(`document.querySelector(${JSON.stringify(sel + ' input')})`, 3000);
  await b.eval(`document.querySelector(${JSON.stringify(sel + ' input')}).select()`);
  await b.type(text);
  await b.key('Enter');
  await sleep(150);
}
const CORNERS = `(() => { const d = window.__nb3.stage.debugState(); return d.sheets.filter((s) => s.corners).map((s) => s.corners.map((c) => [c.x, c.y])); })()`;
{
  await reset();
  await typeInto(0, '270'); await typeInto(1, '-450'); await typeInto(2, '1080');
  await sleep(1200);
  const s = await state();
  const typedCorners = await b.eval(CORNERS);
  const finite = s.q.every(Number.isFinite) && typedCorners.flat(2).every(Number.isFinite);
  await b.screenshot(join(SHOTS, 'QA-A-rot3-typed.png'));
  // the same angles set straight through the store
  await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: 270, y: -450, z: 1080 } }, { source: 'qa' }); return true; })()`);
  await sleep(1200);
  const s2 = await state();
  const storeCorners = await b.eval(CORNERS);
  let maxd = 0; typedCorners.forEach((c, i) => c.forEach((p, k) => { maxd = Math.max(maxd, Math.hypot(p[0] - storeCorners[i][k][0], p[1] - storeCorners[i][k][1])); }));
  verdict('R4 typed X 270, Y -450, Z 1080', finite && s.fields.every((f) => !/NaN/.test(f)) && qang(s.q, s2.q) < 0.5, `fields show ${j(s.fields)} store rot ${j(s.rot)}; same angles through the store give a view ${round(qang(s.q, s2.q), 3)} deg apart, largest corner difference ${round(maxd, 2)} px; the picture is in ${join('build/checks/QA-A-assets/shots', 'QA-A-rot3-typed.png')}`);
}
// R5: keys 1-5
{
  const want = { 1: [0, 0, 0], 2: [-14, -38, 0], 3: [0, -90, 0], 4: [-90, 0, 0], 5: [0, 180, 0] };
  const rows = [];
  for (const k of ['1', '2', '3', '4', '5']) {
    await reset();
    await b.eval('document.activeElement && document.activeElement.blur && document.activeElement.blur(); true');
    await b.key(k);
    for (let i = 0; i < 40; i++) { const s = await state(); if (!s.busy) break; await sleep(100); }
    await sleep(200);
    const s = await state();
    const num = s.fields.map((f) => Number(f.replace('\u2212', '-')));
    rows.push({ key: k, fields: s.fields, ok: num.every((v, i) => Math.abs(v - want[k][i]) < 0.51) });
  }
  verdict('R5 keys 1-5', rows.every((r) => r.ok), 'fields after each key: ' + j(rows.map((r) => r.key + '->' + r.fields.join(',') + (r.ok ? '' : ' WRONG'))) + '; wanted ' + j(want));
}
// R6: ten random drags, then the reset button
{
  await reset();
  let seed = 4242; const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (let k = 0; k < 10; k++) {
    const x0 = 200 + rnd() * 600, y0 = 150 + rnd() * 500;
    const pts = []; for (let i = 0; i <= 10; i++) pts.push([x0 + (rnd() - 0.2) * 40 * i, y0 + (rnd() - 0.3) * 30 * i]);
    await b.path(pts, { shift: k % 4 === 3, pause: 4, hold: 100 });
  }
  const before = await state();
  await b.clickOn('#viewPanel [data-act="straight"]');
  for (let i = 0; i < 40; i++) { const s = await state(); if (!s.busy) break; await sleep(100); }
  await sleep(300);
  const s = await state();
  verdict('R6 ten random drags, then reset', before.fields.join() !== '0,0,0' && s.rot.x === 0 && s.rot.y === 0 && s.rot.z === 0 && qang(s.q, [0, 0, 0, 1]) < 1e-6, `before ${j(before.fields)}, after: store rot ${j(s.rot)}, fields ${j(s.fields)}, angle to identity ${round(qang(s.q, [0, 0, 0, 1]), 8)} deg`);
}
// R7: turntable, two full turns in real time
{
  await reset();
  await b.eval(`window.__nb3.store.setView({ stretch: 0.6 }, { source: 'qa' }); true`);
  await sleep(500);
  await b.eval('window.__r3start()');
  await b.key('t');
  const t0 = Date.now();
  let r = null;
  for (;;) {
    await sleep(2000);
    const probe = await b.eval('({ total: window.__r3.total })');
    if (probe.total >= 725 || Date.now() - t0 > 80000) break;
  }
  await b.key('t');
  r = await b.eval('window.__r3stop()');
  verdict('R7 turntable, two full turns', r.total >= 720 && r.nan === 0 && r.maxStep < r.medianStep * 3 + 0.5, `${r.total} deg in ${r.seconds} s over ${r.frames} frames = ${round(r.total / r.seconds, 2)} deg/s, biggest frame step ${r.maxStep} deg against median ${r.medianStep}, NaN ${r.nan}`);
}
// R8: a huge number typed into X
{
  await reset();
  await typeInto(0, '9'.repeat(400));
  const s = await state();
  const sess = await b.eval(`JSON.stringify(window.__nb3.store.state.view.rot)`);
  say('   after 400 nines in X: fields ' + j(s.fields) + ' store rot ' + sess);
  const bad = s.fields.some((f) => /NaN/.test(f)) || s.rot.x === null || !Number.isFinite(s.rot.x);
  verdict('R8 a 400-digit number typed into X', !bad, `fields ${j(s.fields)}, store view.rot.x = ${sess} (a field must never read NaN, and the store must never hold null)`);
  await b.screenshot(join(SHOTS, 'QA-A-rot3-nan.png'));
}
say('\nRESULT: ' + results.filter((r) => r.ok).length + ' passed, ' + results.filter((r) => !r.ok).length + ' failed; console errors ' + j(b.errors));
say('guard tally ' + j(await page.close()));

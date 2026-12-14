// QA-A area 2 (PLAN.md §5.2): full rotation, measured per animation frame in the real page (not debug mode: real glides,
// real inertia, real clock).
//   a. one 3000 px horizontal drag passes ±180° and goes on      b. one vertical drag passes the poles
//   c. Shift+drag rolls through 360°                            d. typing X 270, Y −450, Z 1080 is accepted and the view matches
//   e. keys 1–5 land on their presets                           f. after ten random drags, reset gives exactly 0, 0, 0
//   g. the turntable makes two full turns with no jump          h. values that are not numbers typed in the view fields
//   node build/checks/QA-A-rot3.mjs [letters]   (default: abcdefgh)
import { ensureServer, openPage, openOut, say, j, installOpenHelper, sleep, round, SHOTS, join, stopIfStarted } from './QA-A-lib.mjs';

const ONLY = process.argv[2] || 'abcdefgh';
openOut('rot3' + (process.argv[2] ? '-' + process.argv[2] : ''));
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
const results = [];
const verdict = (name, pass, detail) => { results.push({ name, pass }); say(`${pass === null ? 'NOT RUN' : pass ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };

await b.eval(`(async () => { await window.__qaOpen({ n: 8, w: 1200, h: 675, name: 'rot3' }); window.__nb3.store.setView({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 } }, { source: 'qa' }); return true; })()`);
await sleep(700);

// per-frame recorder + helpers in the page
await b.eval(`(() => {
  const { stage, store } = window.__nb3;
  const R = window.__R = { on: false, rows: [], moves: 0, movesOutside: 0 };
  const fields = () => [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent);
  const loop = () => {
    if (R.on) { const q = stage.rig.Q; R.rows.push({ t: performance.now(), q: [q.x, q.y, q.z, q.w], rot: { ...store.state.view.rot }, f: fields() }); }
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  window.addEventListener('pointermove', (e) => { if (!R.on) return; R.moves++; if (e.clientX < 0 || e.clientY < 0 || e.clientX > innerWidth || e.clientY > innerHeight) R.movesOutside++; }, true);
  const rad = (d) => (d * Math.PI) / 180;
  // the UI convention (checked against the drawing by QA-A-rot.mjs: fields vs drawing <= 0.05 deg)
  window.__quatOf = (r) => { const x = -rad(r.x) / 2, y = rad(r.y) / 2, z = -rad(r.z) / 2; const [c1, c2, c3] = [Math.cos(x), Math.cos(y), Math.cos(z)]; const [s1, s2, s3] = [Math.sin(x), Math.sin(y), Math.sin(z)]; return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3]; };
  window.__ang = (a, c) => { const d = Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
  window.__num = (s) => Number(String(s).replace('\\u2212', '-'));
  window.__analyse = () => {
    const rows = R.rows; let total = 0, maxStep = 0, nan = 0, worstAgree = 0, crossings = 0; const steps = [];
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.q.some((v) => !Number.isFinite(v)) || r.f.some((v) => !Number.isFinite(window.__num(v)))) nan++;
      const fq = window.__quatOf({ x: window.__num(r.f[0]), y: window.__num(r.f[1]), z: window.__num(r.f[2]) });
      if (fq.every(Number.isFinite)) worstAgree = Math.max(worstAgree, window.__ang(fq, r.q));
      if (i) { const s = window.__ang(rows[i - 1].q, r.q); total += s; maxStep = Math.max(maxStep, s); steps.push(s); if (Math.abs(rows[i - 1].rot.y) > 150 && Math.abs(r.rot.y) > 150 && Math.sign(rows[i - 1].rot.y) !== Math.sign(r.rot.y)) crossings++; }
    }
    const moving = steps.filter((s) => s > 0.01).sort((a, c) => a - c);
    return { frames: rows.length, totalDeg: Math.round(total * 10) / 10, maxStep: Math.round(maxStep * 100) / 100, medianStep: moving.length ? Math.round(moving[Math.floor(moving.length / 2)] * 100) / 100 : 0, nan, fieldsVsDrawingMaxDeg: Math.round(worstAgree * 100) / 100, yCrossings180: crossings, movesOutsideWindow: R.movesOutside, moves: R.moves };
  };
  return true;
})()`);

const canvas = await b.rect('#stageMount canvas');
const CX = canvas.x + canvas.w / 2;
const CY = canvas.y + canvas.h / 2;
const state = () => b.eval(`(() => { const { stage, store } = window.__nb3; const q = stage.rig.Q; return { q: [q.x, q.y, q.z, q.w], rot: { ...store.state.view.rot }, fields: [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent), busy: stage.rig.busy, spin: store.state.view.spin }; })()`);
const settle = async (ms = 6000) => { const t0 = Date.now(); for (;;) { const s = await state(); if (!s.busy || Date.now() - t0 > ms) return s; await sleep(100); } };
const reset = async (rot = [0, 0, 0]) => { await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: ${rot[0]}, y: ${rot[1]}, z: ${rot[2]} }, zoom: 1, pan: { x: 0, y: 0 }, spin: false }, { source: 'qa' }); return true; })()`); await sleep(300); };
const rec = async (on) => b.eval(on ? 'window.__R.rows.length = 0; window.__R.moves = 0; window.__R.movesOutside = 0; window.__R.on = true; true' : 'window.__R.on = false; true');
const angleToIdentity = (q) => (2 * Math.acos(Math.min(1, Math.abs(q[3]))) * 180) / Math.PI;
const ORBIT = 0.0055;

// ---- a. one 3000 px horizontal drag
if (ONLY.includes('a')) {
  say('== a. one horizontal drag of 3000 px');
  await reset();
  await rec(true);
  const pts = [];
  for (let x = 100; x <= 3100; x += 25) pts.push([x, CY]);
  await b.path(pts, { pause: 8, hold: 250 });
  await sleep(200);
  await rec(false);
  const s = await settle();
  const an = await b.eval('window.__analyse()');
  const expected = 3000 * ORBIT * 180 / Math.PI;
  say(`   ${j(an)}; expected about ${round(expected, 1)} deg; end fields ${j(s.fields)}`);
  // the stroke inside the window alone is (1440 - 100) px = about 422 deg; anything past that came from moves outside the window
  verdict('a. 3000 px horizontal drag passes ±180° and goes on', an.yCrossings180 >= 2 && an.totalDeg > 0.95 * expected && an.nan === 0 && an.fieldsVsDrawingMaxDeg < 0.3,
    `turned ${an.totalDeg} deg of ${round(expected, 1)}; readout crossed ±180 ${an.yCrossings180}x; pointer moves outside the window delivered ${an.movesOutsideWindow} of ${an.moves}; fields vs drawing max ${an.fieldsVsDrawingMaxDeg} deg; NaN ${an.nan}`);
}

// ---- b. one vertical drag through the poles
if (ONLY.includes('b')) {
  say('\n== b. one vertical drag of 1740 px (from the front: passes the poles at 90 and 270 deg)');
  await reset();
  await rec(true);
  const pts = [];
  for (let y = 60; y <= 1800; y += 20) pts.push([CX, y]);
  await b.path(pts, { pause: 8, hold: 250 });
  await sleep(200);
  await rec(false);
  const s = await settle();
  const an = await b.eval('window.__analyse()');
  const expected = 1740 * ORBIT * 180 / Math.PI;
  const inWindow = (900 - 60) * ORBIT * 180 / Math.PI;
  say(`   ${j(an)}; expected about ${round(expected, 1)} deg (${round(inWindow, 1)} deg from the part inside the window); end fields ${j(s.fields)}`);
  verdict('b. vertical drag passes the poles', an.totalDeg > 180 && an.nan === 0 && an.fieldsVsDrawingMaxDeg < 0.3 && an.maxStep < 20,
    `turned ${an.totalDeg} deg (both poles need > 270 from the front; one pole > 90); max step per frame ${an.maxStep} deg; fields vs drawing max ${an.fieldsVsDrawingMaxDeg} deg; NaN ${an.nan}`);
  // a second, in-window check: two strokes of 650 px in a row = 409 deg, passing both poles without leaving the window
  await reset();
  await rec(true);
  for (let k = 0; k < 2; k++) { const p2 = []; for (let y = 120; y <= 770; y += 13) p2.push([CX, y]); await b.path(p2, { pause: 8, hold: 250 }); }
  await sleep(200);
  await rec(false);
  const s2 = await settle();
  const an2 = await b.eval('window.__analyse()');
  say(`   two in-window strokes: ${j(an2)}; end fields ${j(s2.fields)}`);
  verdict('b2. two vertical strokes inside the window pass both poles', an2.totalDeg > 270 && an2.nan === 0 && an2.fieldsVsDrawingMaxDeg < 0.3 && an2.maxStep < 20,
    `turned ${an2.totalDeg} deg; max step ${an2.maxStep}; fields vs drawing max ${an2.fieldsVsDrawingMaxDeg} deg`);
}

// ---- c. Shift+drag roll, one full circle
if (ONLY.includes('c')) {
  say('\n== c. Shift+drag around the canvas centre, one full circle');
  await reset();
  const s0 = await state();
  await rec(true);
  const pts = [];
  for (let i = 0; i <= 180; i++) { const a = (i / 180) * 2 * Math.PI; pts.push([CX + 260 * Math.cos(a), CY + 260 * Math.sin(a)]); }
  await b.path(pts, { shift: true, pause: 6, hold: 250 });
  await sleep(200);
  await rec(false);
  const s = await settle();
  const an = await b.eval('window.__analyse()');
  const back = await b.eval(`window.__ang(${j(s0.q)}, ${j(s.q)})`);
  say(`   ${j(an)}; end fields ${j(s.fields)}`);
  verdict('c. Shift+drag rolls through 360°', an.totalDeg > 355 && an.totalDeg < 365 && back < 0.5 && an.nan === 0,
    `rolled ${an.totalDeg} deg in total; end vs start ${round(back, 3)} deg; fields vs drawing max ${an.fieldsVsDrawingMaxDeg}`);
}

// ---- d. typed values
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
if (ONLY.includes('d')) {
  say('\n== d. typing X 270, Y -450, Z 1080');
  await reset();
  await typeInto(0, '270'); await settle();
  await typeInto(1, '-450'); await settle();
  await typeInto(2, '1080');
  const s = await settle();
  const d = await b.eval(`window.__ang(window.__quatOf({ x: 270, y: -450, z: 1080 }), ${j(s.q)})`);
  say(`   store rot ${j(s.rot)}; fields ${j(s.fields)}; drawing vs the typed triple ${round(d, 4)} deg`);
  verdict('d. X 270, Y −450, Z 1080 accepted and the view matches', d < 0.2 && s.fields.every((f) => Number.isFinite(Number(f.replace('−', '-')))), `angle between the drawing and the typed orientation ${round(d, 4)} deg; fields ${j(s.fields)}`);
}

// ---- e. keys 1-5
if (ONLY.includes('e')) {
  say('\n== e. keys 1 to 5 from a turned deck');
  const PRESETS = { 1: [0, 0, 0], 2: [-14, -38, 0], 3: [0, -90, 0], 4: [-90, 0, 0], 5: [0, 180, 0] };
  let ok = 0;
  const bad = [];
  for (const k of [1, 2, 3, 4, 5]) {
    await reset([33, -71, 120]);
    await b.key(String(k));
    const s = await settle();
    const want = PRESETS[k];
    const exact = s.rot.x === want[0] && s.rot.y === want[1] && s.rot.z === want[2];
    const fieldsOk = s.fields.map((f) => Number(f.replace('−', '-'))).every((v, i) => v === want[i]);
    const ang = await b.eval(`window.__ang(window.__quatOf({ x: ${want[0]}, y: ${want[1]}, z: ${want[2]} }), ${j(s.q)})`);
    if (exact && fieldsOk && ang < 0.01) ok++; else bad.push({ k, rot: s.rot, fields: s.fields, ang: round(ang, 4) });
  }
  verdict('e. keys 1–5 land exactly on their presets', ok === 5, `${ok} of 5 exact (store, fields and drawing); ${bad.length ? 'off: ' + j(bad) : ''}`);
}

// ---- f. ten random drags, then reset
if (ONLY.includes('f')) {
  say('\n== f. ten random drags (some with Shift), then reset');
  let seed = 4242;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
  for (const how of ['the Straight on button', 'key 1']) {
    await reset();
    for (let k = 0; k < 10; k++) {
      const x0 = 150 + rnd() * 800, y0 = 150 + rnd() * 600;
      const x1 = Math.min(1100, Math.max(80, x0 + (rnd() - 0.5) * 800)), y1 = Math.min(860, Math.max(80, y0 + (rnd() - 0.5) * 600));
      await b.drag(x0, y0, x1, y1, { steps: 14, shift: rnd() < 0.3, pause: 6 });
    }
    await sleep(100);
    const mid = await state();
    if (how === 'key 1') await b.key('1'); else await b.clickOn('[data-act="straight"]');
    const s = await settle(8000);
    const a = angleToIdentity(s.q);
    const exact = s.rot.x === 0 && s.rot.y === 0 && s.rot.z === 0 && s.fields.every((f) => f === '0') && a < 1e-4;
    verdict(`f. after ten random drags, reset by ${how} gives exactly 0, 0, 0`, exact, `before reset ${j(mid.fields)}; after: store ${j(s.rot)}, fields ${j(s.fields)}, drawing ${a.toExponential(2)} deg from identity`);
  }
}

// ---- g. turntable, two full turns
if (ONLY.includes('g')) {
  say('\n== g. the turntable (spin button), 37 s = two full turns at 20 deg/s');
  for (const start of [[-14, -38, 0], [-30, 20, 40]]) {
    await reset(start);
    await sleep(300);
    await b.clickOn('[data-act="spin"]');
    await rec(true);
    // sample the deck's place on the canvas every 30 frames while recording
    const over = await b.eval(`new Promise((res) => { let k = 0, worst = 0, behind = 0; const t0 = performance.now(); const f = () => { if (k++ % 30 === 0) { const d = window.__nb3.stage.debugState(); for (const s of d.sheets) if (s.corners) for (const c of s.corners) { if (c.behind) behind++; worst = Math.max(worst, -c.x, c.x - d.size.w, -c.y, c.y - d.size.h); } } if (performance.now() - t0 < 37000) requestAnimationFrame(f); else res({ worst: Math.round(worst * 10) / 10, behind }); }; requestAnimationFrame(f); })`);
    await rec(false);
    const an = await b.eval('window.__analyse()');
    const rows = await b.eval('(() => { const r = window.__R.rows; const dts = []; for (let i = 1; i < r.length; i++) dts.push(r[i].t - r[i - 1].t); dts.sort((a, c) => a - c); return { dtMed: dts[Math.floor(dts.length / 2)], dtMax: dts[dts.length - 1], xRange: [Math.min(...r.map((x) => x.rot.x)), Math.max(...r.map((x) => x.rot.x))] }; })()');
    await b.clickOn('[data-act="spin"]');
    const s = await settle();
    // a jump: a frame whose turn is more than 3 x the median plus 0.5 deg (the frame time is checked beside it)
    const jumpLimit = an.medianStep * 3 + 0.5;
    say(`   start ${j(start)}: ${j(an)}; frame ms median ${round(rows.dtMed, 1)} max ${round(rows.dtMax, 1)}; store rot.x range ${j(rows.xRange)}; deck outside canvas max ${over.worst} px, corners behind ${over.behind}; spin after the second press ${s.spin}`);
    verdict(`g. turntable from ${j(start)}: two full turns, no jump`, an.totalDeg >= 720 && an.maxStep <= jumpLimit && an.nan === 0 && over.worst <= 0.5,
      `turned ${an.totalDeg} deg in 37 s; max ${an.maxStep} deg per frame vs median ${an.medianStep} (limit ${round(jumpLimit, 2)}); fields vs drawing max ${an.fieldsVsDrawingMaxDeg}`);
  }
}

// ---- h. values that are not numbers in the view fields; what the session keeps
if (ONLY.includes('h')) {
  say('\n== h. typed values that overflow (400 nines, 1e309 written out) in the view fields');
  for (const [label, text] of [['400 nines', '9'.repeat(400)], ['1 followed by 309 zeros', '1' + '0'.repeat(309)], ['1e9 (scientific)', '1e9']]) {
    await reset([10, 20, 30]);
    await settle();
    await typeInto(0, text);
    const s = await settle();
    const quatFinite = s.q.every(Number.isFinite);
    const ok = Number.isFinite(s.rot.x) && s.fields.every((f) => Number.isFinite(Number(f.replace('−', '-'))));
    verdict(`h. X <- ${label}: the field and the store stay numbers`, ok, `store rot ${j(s.rot)}; fields ${j(s.fields)}; drawing quaternion finite ${quatFinite}`);
  }
  // does a NaN view reach the saved session, and what does a reload show?
  await reset([10, 20, 30]);
  await settle();
  await typeInto(0, '9'.repeat(400));
  await sleep(1500); // autosave runs 800 ms after a change (this page is not in debug mode)
  await page.goto('/?nointro=1');
  await sleep(800);
  const after = await state();
  const docName = await b.eval('window.__nb3.store.state.doc && window.__nb3.store.state.doc.name');
  say(`   after the reload: doc ${j(docName)}, store rot ${j(after.rot)}, fields ${j(after.fields)}`);
  verdict('h. reload after a NaN view: the session comes back with numbers', docName === 'rot3' && Number.isFinite(after.rot.x) && after.fields.every((f) => Number.isFinite(Number(f.replace('−', '-')))), `doc ${j(docName)}, fields ${j(after.fields)}`);
  await b.screenshot(join(SHOTS, 'QA-A-rot3-after-nan-reload.png'));
}

say('\nconsole errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));
say(`RESULT rot3: ${results.filter((r) => r.pass).length} pass, ${results.filter((r) => r.pass === false).length} fail of ${results.length}`);
stopIfStarted();

// QA-A dig 2, parts G-J: the poles (Y = +-90), spin, presets in the middle of a glide, resizing the window while it spins.
import { ensureServer, openPage, openOut, say, j, installOpenHelper, SHOTS, join, round, sleep, resize, OVER_STAGE } from './QA-A-lib.mjs';

openOut('rot2');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
await b.eval(`(async () => { await window.__qaOpen({ n: 8, w: 1200, h: 675, name: 'rot2' }); window.__nb3.store.setView({ stretch: 0.6, rot: { x: 0, y: 0, z: 0 } }, { source: 'qa' }); return true; })()`);
await sleep(700);

const state = () => b.eval(`(() => { const { stage, store } = window.__nb3; const q = stage.rig.Q; return { q: [q.x, q.y, q.z, q.w], rot: store.state.view.rot, fields: [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent), busy: stage.rig.busy, spin: store.state.view.spin, zoom: stage.rig.zoom, pan: { ...stage.rig.pan } }; })()`);
const settle = async (ms = 4000) => { const t0 = Date.now(); for (;;) { const s = await state(); if (!s.busy || Date.now() - t0 > ms) return s; await sleep(100); } };
const OVER = `(() => { const { stage } = window.__nb3; const d = stage.debugState(); const cr = stage.canvas.getBoundingClientRect(); const over = ${OVER_STAGE}; let o = 0, behind = 0, nan = 0, hit = 0; for (const s of d.sheets) if (s.corners) for (const c of s.corners) { if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) nan++; if (c.behind) behind++; o = Math.max(o, -c.x, c.x - d.size.w, -c.y, c.y - d.size.h); } return { overshoot: Math.round(o * 10) / 10, behind, nan }; })()`;

// ---- G: the poles. Start at the Right preset (Y = -90) and drag one pixel at a time.
say('== G: drags of 1 px per event at the Y = -90 pole (Right preset)');
await b.eval(`(() => { window.__fr = []; const { stage, store } = window.__nb3; const h = () => { const q = stage.rig.Q; window.__fr.push({ q: [q.x, q.y, q.z, q.w], rot: { ...store.state.view.rot } }); }; window.addEventListener('pointerdown', () => window.addEventListener('pointermove', h)); window.addEventListener('pointerup', () => window.removeEventListener('pointermove', h)); return true; })()`);
async function poleDrag(label, preset, dir) {
  await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); stage.setViewPreset(${JSON.stringify(preset)}); return true; })()`);
  await settle();
  await b.eval('window.__fr.length = 0; true');
  const pts = [];
  for (let i = 0; i <= 60; i++) pts.push(dir === 'x' ? [400 + i, 450] : [400, 300 + i]);
  await b.path(pts, { pause: 12, hold: 200 });
  const res = await b.eval(`(() => {
    const ang = (a, c) => { const d = Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
    const wrap = (d) => { let w = d % 360; if (w > 180) w -= 360; if (w < -180) w += 360; return w; };
    let maxRot = 0, maxStep = 0, worst = null;
    for (let i = 1; i < window.__fr.length; i++) {
      const a = window.__fr[i - 1], c = window.__fr[i];
      const step = ang(a.q, c.q);
      const dr = Math.max(Math.abs(wrap(c.rot.x - a.rot.x)), Math.abs(wrap(c.rot.y - a.rot.y)), Math.abs(wrap(c.rot.z - a.rot.z)));
      maxStep = Math.max(maxStep, step);
      if (dr - step > maxRot) { maxRot = dr - step; worst = { from: a.rot, to: c.rot, step: Math.round(step * 100) / 100 }; }
    }
    return { n: window.__fr.length, maxStepDeg: Math.round(maxStep * 100) / 100, maxReadoutJumpOverStep: Math.round(maxRot * 10) / 10, worst, first: window.__fr[0] && window.__fr[0].rot, last: window.__fr[window.__fr.length - 1] && window.__fr[window.__fr.length - 1].rot };
  })()`);
  say(`  ${label}: ${j(res)}`);
}
await poleDrag('Right preset, 1 px steps right', 'right', 'x');
await poleDrag('Right preset, 1 px steps down', 'right', 'y');
await poleDrag('Left preset, 1 px steps right', 'left', 'x');
await poleDrag('Top preset, 1 px steps right', 'top', 'x');
await poleDrag('Front preset, 1 px steps right (control)', 'front', 'x');

// ---- H: spin
say('\n== H: spin (T), 12 seconds, real frames');
const SAMPLER = (ms, withOver) => `new Promise((resolve) => {
  const { stage, store } = window.__nb3;
  const t0 = performance.now(); const out = []; let last = null; let k = 0;
  const loop = (t) => {
    const q = stage.rig.Q;
    const row = { t: t - t0, q: [q.x, q.y, q.z, q.w], rot: { ...store.state.view.rot }, fields: [...document.querySelectorAll('#viewPanel .scrub__value')].map((e) => e.textContent) };
    if (${withOver} && k % 6 === 0) { const d = stage.debugState(); let o = 0, nan = 0; for (const s of d.sheets) if (s.corners) for (const c of s.corners) { if (!Number.isFinite(c.x)) nan++; o = Math.max(o, -c.x, c.x - d.size.w, -c.y, c.y - d.size.h); } row.over = o; row.nan = nan; row.size = d.size; }
    out.push(row); k++;
    if (t - t0 < ${ms}) requestAnimationFrame(loop); else resolve(out);
  };
  requestAnimationFrame(loop);
})`;
function analyseSpin(rows, label) {
  const ang = (a, c) => { const d = Math.abs(a[0] * c[0] + a[1] * c[1] + a[2] * c[2] + a[3] * c[3]); return (2 * Math.acos(Math.min(1, d)) * 180) / Math.PI; };
  const rates = [];
  let nan = 0; let over = 0; let overN = 0;
  const dts = [];
  for (let i = 1; i < rows.length; i++) {
    const dt = (rows[i].t - rows[i - 1].t) / 1000;
    dts.push(dt * 1000);
    rates.push(ang(rows[i - 1].q, rows[i].q) / Math.max(dt, 1e-3));
  }
  for (const r of rows) {
    if (r.q.some((v) => !Number.isFinite(v))) nan++;
    if (r.over !== undefined) { over = Math.max(over, r.over); overN++; }
    if (r.nan) nan += r.nan;
  }
  rates.sort((a, c) => a - c);
  dts.sort((a, c) => a - c);
  const med = (a) => a[Math.floor(a.length / 2)];
  say(`  ${label}: frames ${rows.length}, frame ms median ${round(med(dts), 1)} p95 ${round(dts[Math.floor(dts.length * 0.95)], 1)} max ${round(dts[dts.length - 1], 1)}; deg/s median ${round(med(rates), 2)} min ${round(rates[0], 2)} p5 ${round(rates[Math.floor(rates.length * 0.05)], 2)} p95 ${round(rates[Math.floor(rates.length * 0.95)], 2)} max ${round(rates[rates.length - 1], 2)}; NaN ${nan}; deck outside canvas max ${round(over, 1)} px (${overN} samples)`);
}
for (const [label, start] of [['spin from the front', [0, 0, 0]], ['spin tilted (-30, 20, 40)', [-30, 20, 40]], ['spin from the Right preset', [0, -90, 0]], ['spin on its back', [90, 0, 0]]]) {
  await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: ${start[0]}, y: ${start[1]}, z: ${start[2]} }, spin: false }, { source: 'qa' }); return true; })()`);
  await sleep(500);
  await b.key('t');
  await sleep(300);
  const rows = await b.eval(SAMPLER(12000, true));
  analyseSpin(rows, label);
  const s = await state();
  say('     fields at the end ' + j(s.fields) + ' spin=' + s.spin);
  await b.key('t');
  await sleep(300);
}

// ---- I: presets in the middle of a glide, with and without spin
say('\n== I: presets pressed in the middle of a glide');
await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: 0, y: 0, z: 0 }, spin: false }, { source: 'qa' }); return true; })()`);
await sleep(400);
const PRESETS = { 1: [0, 0, 0], 2: [-14, -38, 0], 3: [0, -90, 0], 4: [-90, 0, 0], 5: [0, 180, 0] };
async function mash(label, keys, gapMs, spin) {
  await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: 25, y: 70, z: -40 }, spin: ${spin} }, { source: 'qa' }); return true; })()`);
  await sleep(400);
  for (const k of keys) { await b.key(String(k)); await sleep(gapMs); }
  const s = await settle(5000);
  const want = PRESETS[keys[keys.length - 1]];
  const ok = Math.abs(s.rot.x - want[0]) < 0.6 && Math.abs(s.rot.y - want[1]) < 0.6 && Math.abs(s.rot.z - want[2]) < 0.6;
  say(`  ${label}: keys ${keys.join('')} gap ${gapMs} ms spin=${spin} -> rot ${j(s.rot)} fields ${j(s.fields)} lastPresetExact=${ok} busy=${s.busy}`);
  const ov = await b.eval(OVER);
  if (ov.overshoot > 0.5 || ov.behind || ov.nan) say('     DECK PROBLEM ' + j(ov));
}
await mash('1 then 5 within 100 ms', [1, 5], 100, false);
await mash('five presets 60 ms apart', [1, 2, 3, 4, 5], 60, false);
await mash('five presets 250 ms apart', [5, 4, 3, 2, 1], 250, false);
await mash('3 then 1 (before the first lands)', [3, 1], 40, false);
await mash('spin on, 2 then 3 then 4', [2, 3, 4], 120, true);
await b.eval('window.__nb3.store.setView({ spin: false }, { source: "qa" }); true');

// ---- J: resize while spinning
say('\n== J: resize the window while it spins');
await b.eval(`(() => { const { stage, store } = window.__nb3; stage.rig.cancelMotion(); store.setView({ rot: { x: -20, y: 30, z: 10 }, spin: true }, { source: 'qa' }); return true; })()`);
await sleep(500);
const sizes = [[1040, 700], [1920, 1080], [1280, 720], [1100, 900], [1440, 900], [1040, 700], [1920, 1080], [1440, 900]];
for (const [w, h] of sizes) {
  await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  await sleep(180);
}
const sJ = await b.eval(SAMPLER(3000, true));
analyseSpin(sJ, 'after eight resizes, still spinning');
await b.eval('window.__nb3.store.setView({ spin: false }, { source: "qa" }); true');
await sleep(600);
say('  at rest after the resizes: ' + j(await b.eval(OVER)));
await b.screenshot(join(SHOTS, 'QA-A-rot2-after-resize.png'));
say('console errors: ' + j(b.errors));
const t = await page.close();
say('guard tally ' + j(t));

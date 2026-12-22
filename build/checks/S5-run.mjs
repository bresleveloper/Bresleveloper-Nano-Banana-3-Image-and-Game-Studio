// S5-run.mjs — the S5 integration check. Real mouse and keyboard through build/tools/cdp.mjs against the real studio
// server (started hidden, stopped at the end). The only stand-in is the in-page fake of OpenRouter (S5-lib.mjs), which
// the page calls itself with a made-up key: no paid call is made, and logs/calls.jsonl must not grow.
// The fake can also answer with the failures behind the studio's error sentences (401, 402, 403, 429, 502): section 16.
// Most sections work on the 13-layer paper theatre of the checks (fixture-lib.mjs). A point that cannot run prints
// NOT RUN and is not counted as passed.
//   node build/checks/S5-run.mjs            every section, transcript in S5-output.txt
//   node build/checks/S5-run.mjs 3 7        only sections 3 and 7 (transcript in S5-output-partial.txt)
import { launch } from '../tools/cdp.mjs';
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { writeFileSync, readFileSync, existsSync, readdirSync, rmSync } from 'node:fs';
import * as L from './S5-lib.mjs';
import { FIXTURE_PATH, openFixture, openFixtureFile } from './fixture-lib.mjs';

const { HERE, ROOT, sleep, say, check, overlapArea, openReport, startServer, installHooks, takeDownload, makeAssets, pngInfo, callLogLines, OVER_STAGE, panesUnderInterface, SENTENCES } = L;

const only = process.argv.slice(2).map(String);
const wanted = (n) => only.length === 0 || only.includes(String(n));
openReport(only.length ? 'S5-output-partial.txt' : 'S5-output.txt');

const W = 1440;
const H = 900;
const J = (v) => JSON.stringify(v);
const near = (a, b, tol) => Math.abs(a - b) <= tol;
/** MAIN.md section 1.3, written out again here on purpose: the check does not borrow main.js's own function. */
const openStretchRef = (n) => 0.6 * Math.min(1, Math.max(0.3, Math.pow((1.7 / Math.max(1, n - 1)) / 0.55, 1 / 1.7)));
const PRESETS = { front: [0, 0, 0], threeQuarter: [-14, -38, 0], right: [0, -90, 0], top: [-90, 0, 0], back: [0, 180, 0], left: [0, 90, 0], bottom: [90, 0, 0] };
/** ENGINE.md section 3: Q = quaternion(Euler(-rad(x), rad(y), -rad(z), 'XYZ')), as [x, y, z, w]. */
function quatFromUi(x, y, z) {
  const r = Math.PI / 180;
  const [a, bb, c] = [-x * r / 2, y * r / 2, -z * r / 2];
  const [c1, c2, c3] = [Math.cos(a), Math.cos(bb), Math.cos(c)];
  const [s1, s2, s3] = [Math.sin(a), Math.sin(bb), Math.sin(c)];
  return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
}
/** True when the stage's quaternion is the orientation of these view angles (a Euler triple and its wrap-around twin are the same turn). */
function sameOrientation(q, angles) {
  const e = quatFromUi(...angles);
  const dot = q[0] * e[0] + q[1] * e[1] + q[2] * e[2] + q[3] * e[3];
  return Math.abs(dot) > 0.99995;
}

let b = null;
let base = '';
const E = (expr) => b.eval(expr);
const NB = (expr) => b.eval(`(() => { const { store, stage, actions, shell } = window.__nb3; return (${expr}); })()`);

// ---------------------------------------------------------------- reading the page

const state = () => NB(`({ n: store.layers().length, selection: store.state.selection, hover: store.state.hover, tool: store.state.tool, canUndo: store.canUndo(), canRedo: store.canRedo(), name: store.state.doc ? store.state.doc.name : null, view: JSON.parse(JSON.stringify(store.state.view)), spend: store.state.spend, busy: store.state.busy })`);
const layers = () => NB(`store.layers().map((l) => ({ id: l.id, name: l.name, visible: l.visible, locked: l.locked, t: { ...l.t } }))`);
const dbg = () => NB('stage.debugState()');
const byName = async (name) => (await layers()).find((l) => l.name === name);
const names = async () => (await layers()).map((l) => l.name);
const toasts = () => E(`[...document.querySelectorAll('#toasts .toast')].map((t) => t.querySelector('.toast__msg').textContent)`);
const fieldValue = (aria) => E(`(() => { const e = document.querySelector('[aria-label=${J(aria)}]'); return e ? Number(e.getAttribute('aria-valuenow')) : null; })()`);
const r2 = (v) => Math.round(v * 100) / 100;
const roundT = (t) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, Math.round(v * 100) / 100]));
const sig = (ls) => J(ls.map((l) => ({ name: l.name, visible: l.visible, locked: l.locked, t: roundT(l.t) })));

/** Waits until the deck, the view and every sheet stop moving. */
async function settle(maxMs = 6000) {
  const t0 = Date.now();
  let last = null;
  let still = 0;
  while (Date.now() - t0 < maxMs) {
    const s = await NB(`(() => { const d = stage.debugState(); const q = (v) => Math.round(v * 1000) / 1000; return JSON.stringify([d.rot, q(d.zoom), q(d.pan.x), q(d.pan.y), q(d.stretch), q(d.distance), d.sheets.map((s) => s.pos.map(q))]); })()`);
    if (s === last) {
      if (++still >= 3) return true;
    } else {
      still = 0;
      last = s;
    }
    await sleep(80);
  }
  return false;
}

async function navigate(url) {
  let here = '';
  try { here = await b.eval('location.href'); } catch { /* nothing open yet */ }
  if (here && here.split('#')[0] === url.split('#')[0]) {
    // a change of the hash alone would be a same-document jump: go through a blank page so the studio really boots again
    await b.send('Page.navigate', { url: 'about:blank' });
    await b.waitFor('location.href === "about:blank" && document.readyState === "complete"', 10000);
  }
  try { await b.eval('window.__stale = true'); } catch { /* nothing open yet */ }
  await b.send('Page.navigate', { url });
  await b.waitFor('!window.__stale && document.readyState === "complete"', 20000);
}

/** True when a control is off, as the studio marks it (aria-disabled and the is-disabled class; the DOM property stays false so focus is kept). */
const offScript = (sel) => `(() => { const e = document.querySelector(${J(sel)}); return Boolean(e.disabled || e.getAttribute('aria-disabled') === 'true'); })()`;

/** A page with the fixture flat on the table and no intro (the starting point of most sections), settled. */
async function load(query = 'fresh=1&nointro=1') {
  await openFixture(b, base + '/?' + query);
  await settle();
}

async function shot(name) {
  const file = join(HERE, 'S5-' + name + '.png');
  await b.screenshot(file);
  say('     screenshot S5-' + name + '.png');
}

async function clickSel(sel, o) {
  const r = await b.rect(sel);
  if (!r) throw new Error('no element ' + sel);
  await b.click(r.cx, r.cy, o);
  return r;
}

async function menuClick(label) {
  const r = await E(`(() => { const it = [...document.querySelectorAll('#popRoot .menu__item')].find((e) => ((e.querySelector('.menu__label') || e).textContent || '').trim() === ${J(label)}); if (!it) return null; const r = it.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
  if (!r) throw new Error('no menu item ' + label);
  await b.click(r.cx, r.cy);
}

/** Rect of a part (or the whole row) of the layer row with this name; scrolls it into view first. */
const rowRect = (name, part = '') => E(`(() => { const row = [...document.querySelectorAll('#layersPanel .lrow')].find((r) => (r.querySelector('.lrow__name') || r.querySelector('.lrow__rename') || {}).textContent === ${J(name)}); if (!row) return null; row.scrollIntoView({ block: 'nearest' }); const e = ${part ? `row.querySelector(${J(part)})` : 'row'}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
async function clickRow(name, part = '.lrow__name', o) {
  const r = await rowRect(name, part);
  if (!r) throw new Error('no row ' + name + ' ' + part);
  await b.click(r.cx, r.cy, o);
  return r;
}
const rowOrder = () => E(`[...document.querySelectorAll('#layersPanel .lrow')].map((r) => r.querySelector('.lrow__name') ? r.querySelector('.lrow__name').textContent : '(renaming)')`);

/** Screen points (page px) on a layer's opaque pixels that are free of the floats, nearest the middle of its opaque part first. */
async function candidates(id, order = 'middle') {
  const pts = await NB(`(() => {
    const id = ${J(id)};
    const order = ${J(order)};
    const l = store.layer(id);
    const m = l.alphaMask;
    const box = l.box;
    const cr = stage.canvas.getBoundingClientRect();
    const mw = m ? m.w : 16;
    const mh = m ? m.h : 16;
    const sx = Math.max(1, Math.floor(mw / 28));
    const sy = Math.max(1, Math.floor(mh / 28));
    const pts = [];
    let cx = 0, cy = 0, c = 0;
    for (let r = sy >> 1; r < mh; r += sy) for (let col = sx >> 1; col < mw; col += sx) {
      const a = m ? m.data[r * mw + col] : 255;
      if (a < 200) continue;
      const fx = box.x + ((col + 0.5) / mw) * box.w;
      const fy = box.y + ((r + 0.5) / mh) * box.h;
      const p = stage.layerPointToScreen(id, fx, fy);
      if (!p || p.behind) continue;
      pts.push({ x: cr.left + p.x, y: cr.top + p.y, fx, fy });
      cx += fx; cy += fy; c++;
    }
    if (!c) return [];
    cx /= c; cy /= c;
    if (order === 'far') {
      // farthest from the layer's pivot (the middle of its box) first: where a gizmo's handles are not
      const px = box.x + box.w / 2, py = box.y + box.h / 2;
      pts.sort((a, b) => Math.hypot(b.fx - px, b.fy - py) - Math.hypot(a.fx - px, a.fy - py));
    } else {
      pts.sort((a, b) => Math.hypot(a.fx - cx, a.fy - cy) - Math.hypot(b.fx - cx, b.fy - cy));
    }
    return pts;
  })()`);
  const stageRect = await b.rect('#stage');
  const rail = await b.rect('#toolRail');
  const dock = await b.rect('#dock');
  const inside = (r, x, y, pad = 6) => r && x > r.x - pad && x < r.x + r.w + pad && y > r.y - pad && y < r.y + r.h + pad;
  const free = pts.filter((p) => p.x > stageRect.x + 8 && p.x < stageRect.x + stageRect.w - 8 && p.y > stageRect.y + 8 && p.y < stageRect.y + stageRect.h - 8
    && !inside(rail, p.x, p.y) && !inside(dock, p.x, p.y));
  // and where the page itself says the pointer reaches the canvas: nothing drawn over the stage is in the way (the orientation
  // cube is no longer one of those, it lives in the View panel of the side panel)
  const reach = await NB(`${J(free.map((p) => [p.x, p.y]))}.map(([x, y]) => document.elementFromPoint(x, y) === stage.canvas)`);
  return free.filter((_, i) => reach[i]);
}

/** A screen point where this layer is really picked: found by real hovers (`store.state.hover` follows the pointer). */
async function hitPoint(id, order = 'middle') {
  const free = await candidates(id, order);
  for (const p of free.slice(0, 60)) {
    await b.move(p.x, p.y);
    await sleep(25);
    if ((await NB('store.state.hover')) === id) return p;
  }
  return null;
}

/** Clicks a part of the layer on the stage (real hover first, then a real click) and returns the layer. */
async function selectOnStage(name) {
  await settle(); // a layout that is still gliding moves the sheet away from the point that was found
  const l = await byName(name);
  const p = await hitPoint(l.id);
  if (!p) throw new Error('no pickable point on ' + name);
  await b.click(p.x, p.y);
  await sleep(80);
  return { ...l, p };
}

/** The ring or handle of the gizmo under a point of a scan around the selected layer's pivot (found with synthetic moves, then used with real input). */
const findHandle = (wanted) => NB(`(() => {
  const id = store.state.selection;
  const rec = stage.sheets.get(id);
  if (!rec) return null;
  const V = stage.deck.position.constructor;
  const cr = stage.canvas.getBoundingClientRect();
  const c = stage.worldToScreen(rec.pivot.getWorldPosition(new V()));
  const want = ${J(wanted)};
  for (let r = 8; r <= 300; r += 4) {
    for (let a = 0; a < 360; a += 5) {
      const x = c.x + r * Math.cos((a * Math.PI) / 180);
      const y = c.y + r * Math.sin((a * Math.PI) / 180);
      stage.canvas.dispatchEvent(new PointerEvent('pointermove', { clientX: cr.left + x, clientY: cr.top + y, pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true }));
      const ax = stage.gizmo.axis;
      if (ax && want.includes(ax)) return { x: cr.left + x, y: cr.top + y, axis: ax, cx: cr.left + c.x, cy: cr.top + c.y };
    }
  }
  return null;
})()`);

const inspectorText = () => E(`document.getElementById('inspector').innerText`);

function paneReport(d) {
  const vis = d.sheets.filter((s) => s.visible && s.corners);
  let maxOverlap = 0;
  let worst = '';
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const a = overlapArea(vis[i].corners, vis[j].corners);
      if (a > maxOverlap) { maxOverlap = a; worst = vis[i].name + ' and ' + vis[j].name; }
    }
  }
  const off = vis.filter((s) => s.corners.some((c) => c.x < -0.5 || c.y < -0.5 || c.x > d.size.w + 0.5 || c.y > d.size.h + 0.5)).map((s) => s.name);
  const behind = vis.filter((s) => s.corners.some((c) => c.behind)).map((s) => s.name);
  const ins = d.insets;
  const outsideFree = vis.filter((s) => s.corners.some((c) => c.x < ins.left - 0.5 || c.x > d.size.w - ins.right + 0.5 || c.y < ins.top - 0.5 || c.y > d.size.h - ins.bottom + 0.5)).map((s) => s.name);
  return { n: vis.length, maxOverlap: Math.round(maxOverlap * 100) / 100, worst, off, behind, outsideFree };
}

/**
 * The hard layout check of round 2, taken in every FRAMED state this run reaches (zoom 1, no pan; a zoomed-in deck is the user's own
 * framing and may go under the floats): no pane of the deck lies under any interface element drawn over the stage. The elements
 * are read from the page (everything in #stage that is not the canvas or the name tags): the tool rail and the dock always, the busy
 * chip and a toast when one is on screen. Waits for toasts to leave first (a toast is a few seconds of top-centre overlay, not layout).
 */
async function clearOfInterface(label) {
  for (let i = 0; i < 100 && (await E(`document.querySelectorAll('#toasts .toast').length`)) > 0; i++) await sleep(100);
  await settle();
  const d = await dbg();
  const cr = await b.rect('#stageMount canvas');
  const over = await E(OVER_STAGE);
  const r = panesUnderInterface(d, cr, over);
  const both = r.checked.includes('toolRail') && r.checked.includes('dock');
  const framed = near(d.zoom, 1, 0.002) && Math.hypot(d.pan.x, d.pan.y) < 0.002;
  check(label + ': no pane lies under any interface element over the stage (' + r.checked.join(', ') + ')', r.hits.length === 0 && both && framed, J({ ...r, panes: d.sheets.filter((s) => s.visible).length, zoom: d.zoom, pan: d.pan }), 'no pane under the tool rail, the dock or any other element over the stage (a framed view: zoom 1, no pan)');
  return r;
}

const errorsNow = () => b.errors.length;

let notRun = 0;
/** A point that cannot run in this release: printed in place of its verdict, and not counted as passed. */
function skip(name) {
  notRun++;
  say('NOT RUN: removed in V0.1 (decision 4)  ' + name);
}

async function section(n, title, fn) {
  if (!wanted(n)) return;
  say('\n== ' + n + '. ' + title + ' ==');
  const e0 = errorsNow();
  try {
    await fn();
  } catch (e) {
    check(n + ' ran to the end', false, 'threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e), 'no exception');
  }
  check(n + ' no console error during this section', errorsNow() === e0, J(b.errors.slice(e0)), '[]');
}

// ---------------------------------------------------------------- the sections

/** Samples the page every 40 ms until `done(sample)` (400 samples at most); `t` is the ms since `t0`. */
async function sampleOpening(t0, done) {
  const series = [];
  for (let i = 0; i < 400; i++) {
    let s = null;
    try {
      s = await E(`(() => { const n = window.__nb3; const pv = document.querySelector('[aria-label="Stretch in percent"] .scrub__value'); return { ready: document.body.dataset.ready === '1', stretch: n ? n.store.state.view.stretch : null, layers: n && n.store.state.doc ? n.store.layers().length : 0, busy: n ? n.stage.rig.busy : null, error: document.body.dataset.error || null, pct: pv ? pv.textContent : null }; })()`);
    } catch { s = null; }
    if (s) {
      series.push({ t: Date.now() - t0, ...s });
      if (done(s)) break;
    }
    await sleep(40);
  }
  return series;
}

async function s1() {
  await navigate(base + '/?fresh=1');
  const t0 = Date.now();
  const series = await sampleOpening(t0, (s) => s.ready);
  const last = series[series.length - 1];
  check('1.1 the page reached ready', Boolean(last && last.ready), J(last), 'ready: true (' + (Date.now() - t0) + ' ms)');
  // ready comes after 6 s at most: a slow machine is still opening up then. 1.6 to 1.7b count the open-up, so it is sampled to its end.
  series.push(...await sampleOpening(t0, (s) => !s.busy && s.stretch > 0.03));
  await b.waitFor('!window.__nb3.stage.rig.busy', 60000);
  await settle();
  const st = await state();
  const d = await dbg();
  check('1.2 the demo is open', st.n === 13 && st.name === 'Paper theatre', st.n + ' layers, "' + st.name + '"', '13 layers, "Paper theatre"');
  const source = await NB('store.state.doc.meta.source');
  check('1.2b the picture on the table is the demo', source === 'demo', String(source), 'source demo');
  const want = openStretchRef(13);
  check('1.3 the deck settled at the stretch for 13 layers', near(st.view.stretch, want, 0.002) && near(d.stretch, want, 0.002), 'stretch ' + st.view.stretch.toFixed(4), want.toFixed(4) + ' (MAIN.md formula)');
  check('1.4 three-quarter view', near(d.rot.x, -14, 0.05) && near(d.rot.y, -38, 0.05) && near(d.rot.z, 0, 0.05), J(d.rot), '{"x":-14,"y":-38,"z":0}');
  const withDoc = series.filter((s) => s.layers > 0);
  const first = withDoc[0];
  check('1.5 the picture first appears flat', first && first.stretch < 0.05, 'first stretch with the document: ' + (first && first.stretch), '< 0.05');
  const mid = series.filter((s) => s.stretch > 0.03 && s.stretch < want - 0.03);
  check('1.6 the open-up animation was seen on the real clock', mid.length >= 3, mid.length + ' samples between 0.03 and ' + (want - 0.03).toFixed(2) + ' (' + series.map((s) => s.stretch === null ? '-' : s.stretch.toFixed(2)).filter((_, i) => i % 6 === 0).join(' ') + ')', '>= 3 samples');
  let mono = true;
  for (let i = 1; i < withDoc.length; i++) if (withDoc[i].stretch < withDoc[i - 1].stretch - 1e-6) mono = false;
  check('1.7 the stretch only ever rises during the intro', mono, mono ? 'rising' : 'went down', 'rising');
  const pcts = series.map((s) => s.pct).filter((v) => v !== null);
  check('1.7b the percent field read a whole number at every sample of the open-up (never 12.3 or 0.27)', pcts.length >= 3 && pcts.every((v) => /^\d+$/.test(v)) && new Set(pcts).size >= 3, pcts.length + ' samples: ' + J([...new Set(pcts)]), 'only whole numbers, at least three different');
  const settleMs = (series.find((s) => s.ready) || last).t;
  check('1.8 ready within the 6 s limit plus load', settleMs < 9000, settleMs + ' ms', '< 9000 ms');
  check('1.9 no error flag on the page', !(await E('document.body.dataset.error || ""')), await E('document.body.dataset.error || ""'), '""');
  const sel = await state();
  check('1.10 nothing selected, orbit tool', sel.selection === null && sel.tool === 'orbit', J({ selection: sel.selection, tool: sel.tool }), '{"selection":null,"tool":"orbit"}');
  const insets = d.insets;
  check('1.11 safe insets measured from the floats (not the defaults)', insets.left > 40 && insets.bottom > 60 && insets.top === 16 && insets.right === 16, J(insets), 'top 16, right 16, left and bottom from the tool rail and dock');
  await clearOfInterface('1.12 first screen');
  const pct = await E(`(() => { const e = document.querySelector('[aria-label="Stretch in percent"]'); return { text: e.querySelector('.scrub__value').textContent, unit: e.querySelector('.scrub__unit').textContent, valuetext: e.getAttribute('aria-valuetext'), now: e.getAttribute('aria-valuenow') }; })()`);
  check('1.13 the dock\'s percent field reads a whole number, 27 %, not 27.02', pct.text === '27' && pct.unit === '%' && pct.valuetext === '27%' && pct.now === '27', J(pct), '"27", unit "%", "27%"');
  await shot('01-first-screen');
}

async function s2() {
  // the first section left a session behind (autosave, 800 ms after the last change)
  await sleep(1500);
  const before = { layers: await layers(), view: (await state()).view, name: (await state()).name };
  const t0 = Date.now();
  await navigate(base + '/');
  const series = [];
  for (let i = 0; i < 300; i++) {
    let s = null;
    try {
      s = await E(`(() => { const n = window.__nb3; return { ready: document.body.dataset.ready === '1', stretch: n && n.store.state.doc ? n.store.state.view.stretch : null, layers: n && n.store.state.doc ? n.store.layers().length : 0 }; })()`);
    } catch { s = null; }
    if (s) {
      series.push({ t: Date.now() - t0, ...s });
      if (s.ready) break;
    }
    await sleep(30);
  }
  await sleep(500);
  const end = await E(`(() => ({ stretch: window.__nb3.store.state.view.stretch }))()`);
  series.push({ t: Date.now() - t0, stretch: end.stretch, layers: 13 });
  const after = { layers: await layers(), view: (await state()).view, name: (await state()).name };
  check('2.1 same document: names, order, visibility, transforms', sig(before.layers) === sig(after.layers) && before.name === after.name, after.layers.length + ' layers "' + after.name + '"', sig(before.layers).length + ' chars equal');
  const keys = ['stretch', 'arrangement', 'zoom', 'fov', 'stageTheme', 'showSheets', 'showLabels', 'spin'];
  const same = keys.every((k) => J(before.view[k]) === J(after.view[k])) && J(roundT(before.view.rot)) === J(roundT(after.view.rot)) && J(before.view.pan) === J(after.view.pan);
  check('2.2 same view: stretch, rotation, zoom, pan, lens, theme', same, J({ stretch: after.view.stretch, rot: after.view.rot, zoom: after.view.zoom }), J({ stretch: before.view.stretch, rot: before.view.rot, zoom: before.view.zoom }));
  const withDoc = series.filter((s) => s.layers > 0 && s.stretch !== null);
  const spread = Math.max(...withDoc.map((s) => s.stretch)) - Math.min(...withDoc.map((s) => s.stretch));
  check('2.3 no intro: the stretch never moves after the document appears', spread < 1e-6, 'spread ' + spread.toExponential(2) + ' over ' + withDoc.length + ' samples', '< 1e-6');
  await settle();
  const d = await dbg();
  check('2.4 sheets laid out in place (no glide to wait for)', near(d.stretch, before.view.stretch, 1e-6), 'stretch ' + d.stretch, String(before.view.stretch));
}

async function s3() {
  await load();
  await b.key('2');
  await settle();
  const track = await b.rect('#dock .slider');
  const thumb = await b.rect('#dock .slider__thumb');
  check('3.0 the stretch slider is there and starts flat', Boolean(track && thumb) && (await state()).view.stretch === 0, J({ track: track && Math.round(track.w), thumb: thumb && Math.round(thumb.cx) }), 'a track and a thumb at 0');
  await b.drag(thumb.cx, thumb.cy, track.x + track.w + 40, thumb.cy, { steps: 28, pause: 14 });
  await settle();
  let st = await state();
  check('3.1 the real drag took the stretch to the end', st.view.stretch >= 0.9999, 'stretch ' + st.view.stretch, '1');
  check('3.2 the percent field reads 100', (await fieldValue('Stretch in percent')) === 100, String(await fieldValue('Stretch in percent')), '100');
  let d = await dbg();
  let rep = paneReport(d);
  check('3.3 three-quarter, all the way: every pane on screen', rep.n === 13 && rep.off.length === 0 && rep.behind.length === 0, J(rep), '13 panes, none off the canvas');
  check('3.4 three-quarter, all the way: no two panes overlap', rep.maxOverlap <= 1, 'largest overlap ' + rep.maxOverlap + ' px2 (' + rep.worst + ')', '<= 1 px2');
  check('3.5 three-quarter, all the way: inside the free area (insets)', rep.outsideFree.length === 0, J(rep.outsideFree), '[]');
  await clearOfInterface('3.5b three-quarter, all the way');
  await shot('02-all-the-way-three-quarter');
  await b.key('1');
  await settle();
  d = await dbg();
  rep = paneReport(d);
  check('3.6 front, all the way: every pane on screen', rep.n === 13 && rep.off.length === 0 && rep.behind.length === 0 && d.rot.x === 0 && d.rot.y === 0, J({ rot: d.rot, ...rep }), '13 panes on screen, rot 0,0,0');
  check('3.7 front, all the way: no two panes overlap', rep.maxOverlap <= 1, 'largest overlap ' + rep.maxOverlap + ' px2 (' + rep.worst + ')', '<= 1 px2');
  check('3.8 front, all the way: inside the free area (insets)', rep.outsideFree.length === 0, J(rep.outsideFree), '[]');
  await clearOfInterface('3.8b front, all the way');
  await shot('03-all-the-way-front');
  // back down by the "Flat" end and the opened fan
  await clickSel('#dock [data-act="flat"]');
  await settle();
  st = await state();
  check('3.9 the Flat end brings it back to 0', st.view.stretch === 0, String(st.view.stretch), '0');
  d = await dbg();
  rep = paneReport(d);
  check('3.10 flat front: one stack inside the free area', rep.outsideFree.length === 0 && rep.off.length === 0, J(rep), 'no pane outside the free area');
  await clearOfInterface('3.10b flat front');
  await shot('04-flat-front');
  // the percent field always reads a whole number: typing 33.7 keeps 0.337 as the stretch and shows 34
  await clickSel('[aria-label="Stretch in percent"]');
  await sleep(120);
  await b.type('33.7');
  await b.key('Enter');
  await settle();
  st = await state();
  const typed = await E(`(() => { const e = document.querySelector('[aria-label="Stretch in percent"]'); return { text: e.querySelector('.scrub__value').textContent, valuetext: e.getAttribute('aria-valuetext') }; })()`);
  check('3.11 typing 33.7 into the percent field keeps 0.337 as the stretch and shows the whole number 34 %', near(st.view.stretch, 0.337, 1e-6) && typed.text === '34' && typed.valuetext === '34%', J({ stretch: st.view.stretch, ...typed }), 'stretch 0.337, field "34", "34%"');
}

async function s4() {
  await load();
  await NB(`store.setView({ stretch: 0.27 }, { source: 'restore' })`);
  await b.key('2');
  await settle();
  const stageBox = await b.rect('#stage');
  // 4.0 where the cube and the angles live: the View panel of the side panel, nothing of it over the stage
  const lay = await E(`(() => {
    const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), r: Math.round(r.right), b: Math.round(r.bottom) }; };
    const orient = document.getElementById('orient');
    const vp = document.getElementById('viewPanel');
    const f = ['X', 'Y', 'Z'].map((a) => document.querySelector('[aria-label="Turn the view around ' + a + '"]'));
    const nav = document.getElementById('navCanvas');
    return {
      orientInViewPanel: Boolean(vp && orient && vp.contains(orient)),
      viewPanelInSide: Boolean(vp && document.getElementById('side').contains(vp)),
      orientOutsideStage: Boolean(orient && !document.getElementById('stage').contains(orient)),
      navCanvasInOrient: Boolean(nav && orient && orient.contains(nav)),
      orient: R(orient), fields: f.map(R), fieldsInPanel: f.every((e) => e && vp.contains(e)),
      labels: f.map((e) => (e.querySelector('.scrub__label') || {}).textContent),
      angleLabel: /\\bAngle\\b/i.test(vp ? vp.innerText : ''),
    };
  })()`);
  check('4.0a the orientation cube is in the View panel of the side panel, and not in the stage', lay.orientInViewPanel && lay.viewPanelInSide && lay.orientOutsideStage && lay.navCanvasInOrient, J({ orientInViewPanel: lay.orientInViewPanel, viewPanelInSide: lay.viewPanelInSide, orientOutsideStage: lay.orientOutsideStage, navCanvasInOrient: lay.navCanvasInOrient }), 'all four true');
  const fl = lay.fields;
  const stacked = fl.every(Boolean) && fl[0].y < fl[1].y && fl[1].y < fl[2].y && fl.every((r) => r.x >= lay.orient.r - 1 && r.y >= lay.orient.y - 1 && r.b <= lay.orient.b + 1);
  check('4.0b the X, Y and Z fields stand in one column beside the cube (to its right, top to bottom), with no "Angle" label', lay.fieldsInPanel && stacked && J(lay.labels) === J(['X', 'Y', 'Z']) && lay.angleLabel === false, J({ orient: lay.orient, fields: fl, labels: lay.labels, angleLabel: lay.angleLabel }), 'three fields in the panel, right of the cube, stacked X Y Z, no "Angle"');
  const over0 = await E(OVER_STAGE);
  check('4.0c nothing floats over the stage except the tool rail and the dock', J(over0.permanent.map((e) => e.id).sort()) === J(['dock', 'toolRail']), J(over0.permanent.map((e) => e.id)), '["dock","toolRail"]');
  // 4.1 orbit by a real drag
  const r0 = (await state()).view.rot;
  const cx = stageBox.x + stageBox.w * 0.5;
  const cy = stageBox.y + stageBox.h * 0.62;
  await b.drag(cx, cy, cx + 170, cy + 70, { steps: 18, pause: 14 });
  await settle();
  const r1 = (await state()).view.rot;
  check('4.1 a real drag on the stage turns the deck', Math.abs(r1.y - r0.y) > 3 && Math.abs(r1.x - r0.x) > 1, J(r2(r0.x)) + ',' + J(r2(r0.y)) + ' -> ' + J(r2(r1.x)) + ',' + J(r2(r1.y)), 'both angles changed');
  const fx = await fieldValue('Turn the view around X');
  const fy = await fieldValue('Turn the view around Y');
  const fz = await fieldValue('Turn the view around Z');
  check('4.2 the X, Y, Z fields follow the drag', near(fx, r1.x, 0.2) && near(fy, r1.y, 0.2) && near(fz, r1.z, 0.2), J({ fx, fy, fz }), J({ x: r2(r1.x), y: r2(r1.y), z: r2(r1.z) }));
  await clearOfInterface('4.2b after the drag (a framed view)');
  await shot('05-orbited');
  // 4.3 typing an angle
  await clickSel('[aria-label="Turn the view around Y"]');
  await sleep(120);
  const editing = await E(`(() => { const a = document.activeElement; return { tag: a && a.tagName, value: a && a.value, selected: a && a.selectionStart === 0 && a.selectionEnd === (a.value || '').length }; })()`);
  check('4.3 a click on the field opens it for typing with the text selected', editing.tag === 'INPUT' && editing.selected, J(editing), 'INPUT with its text selected');
  await b.type('30');
  await b.key('Enter');
  await settle();
  let d = await dbg();
  check('4.4 typing 30 in the Y field turns the deck to 30', near(d.rot.y, 30, 0.1), 'rot.y ' + d.rot.y, '30');
  await clickSel('[aria-label="Turn the view around X"]');
  await sleep(120);
  await b.type('-25');
  await b.key('Enter');
  await settle();
  d = await dbg();
  check('4.5 typing -25 in the X field turns the deck to -25 (Y stays 30)', near(d.rot.x, -25, 0.1) && near(d.rot.y, 30, 0.1), J(d.rot), '{"x":-25,"y":30,...}');
  // 4.5b-d typed past 90 degrees: the numbers typed stay on the fields (never read back as an equal turn), also through a zoom of the
  // stage (which makes the stage publish the angles again); and a view preset pressed afterwards still shows its own triple
  const fieldTriple = async () => [await fieldValue('Turn the view around X'), await fieldValue('Turn the view around Y'), await fieldValue('Turn the view around Z')];
  const zBefore = await fieldValue('Turn the view around Z');
  await clickSel('[aria-label="Turn the view around Y"]');
  await sleep(120);
  await b.type('120');
  await b.key('Enter');
  await settle();
  d = await dbg();
  const typed1 = await fieldTriple();
  check('4.5b typing 120 in the Y field (past 90 degrees) leaves 120 on the field and X, Z as they were, and the deck is turned to that orientation', typed1[1] === 120 && near(typed1[0], -25, 0.5) && near(typed1[2], zBefore, 0.5) && sameOrientation(d.quat, typed1), J({ fields: typed1, stage: d.rot }), 'X -25, Y 120, Z ' + zBefore + ', deck at that orientation');
  await b.wheel(cx, cy, -300);
  await sleep(250);
  await settle();
  const typed2 = await fieldTriple();
  check('4.5c a zoom of the stage afterwards leaves the typed numbers on the fields exactly as they were', J(typed2) === J(typed1) && (await dbg()).zoom > 1.1, J({ before: typed1, after: typed2, zoom: (await dbg()).zoom }), J(typed1));
  await b.key('f');
  await settle();
  await b.key('5');
  await settle();
  const typed3 = await fieldTriple();
  check('4.5d a view preset pressed after typing (key 5, Back) shows its own triple, 0, 180, 0', J(typed3) === J([0, 180, 0]), J({ fields: typed3, storeViewRot: await NB('store.state.view.rot') }), '[0,180,0]');
  // 4.6 the orientation cube (in the View panel): click the +X disc, then the +Y disc
  const cubeAt = async (key) => {
    const rect = await b.rect('#orient canvas');
    const end = await NB(`stage.navcube.ends.find((e) => e.key === ${J(key)})`);
    return { x: rect.x + end.x, y: rect.y + end.y };
  };
  await b.key('2'); // the three-quarter view keeps the +X disc well clear of the +Z one that sits in front of it
  await settle();
  let p = await cubeAt('+X');
  await b.click(p.x, p.y);
  await settle();
  d = await dbg();
  check('4.6 the orientation cube: its +X disc looks down the X axis (Side view 0,-90,0)', near(d.rot.x, 0, 0.1) && near(d.rot.y, -90, 0.1), J(d.rot), '{"x":0,"y":-90,"z":0}');
  p = await cubeAt('+Y');
  await b.click(p.x, p.y);
  await settle();
  d = await dbg();
  check('4.7 the orientation cube: its +Y disc gives the Top view (-90,0,0)', near(d.rot.x, -90, 0.1) && near(d.rot.y, 0, 0.1), J(d.rot), '{"x":-90,"y":0,"z":0}');
  // the cube also orbits when dragged
  const cube = await b.rect('#orient canvas');
  const beforeCube = (await state()).view.rot;
  await b.drag(cube.cx + 20, cube.cy + 20, cube.cx - 10, cube.cy - 5, { steps: 10, pause: 14 });
  await settle();
  const afterCube = (await state()).view.rot;
  check('4.8 dragging the orientation cube orbits too', Math.abs(afterCube.x - beforeCube.x) + Math.abs(afterCube.y - beforeCube.y) + Math.abs(afterCube.z - beforeCube.z) > 3, J(roundT(beforeCube)) + ' -> ' + J(roundT(afterCube)), 'changed');
  const fieldsNow = [await fieldValue('Turn the view around X'), await fieldValue('Turn the view around Y'), await fieldValue('Turn the view around Z')];
  const rotNow = (await state()).view.rot;
  check('4.8b the X, Y, Z fields beside the cube follow a drag on the cube', near(fieldsNow[0], rotNow.x, 0.5) && near(fieldsNow[1], rotNow.y, 0.5) && near(fieldsNow[2], rotNow.z, 0.5), J(fieldsNow) + ' vs ' + J(roundT(rotNow)), 'equal to the view angles (whole degrees)');
  await shot('31-view-panel-cube-dragged');
  // the View panel's own button: Straight on = the Front view
  await clickSel('#viewPanel [data-act="straight"]');
  await b.waitFor('!window.__nb3.stage.rig.busy', 60000); // the turn glides over several frames: slow ones can outlast settle()
  await settle();
  d = await dbg();
  const straight = [await fieldValue('Turn the view around X'), await fieldValue('Turn the view around Y'), await fieldValue('Turn the view around Z')];
  check('4.8c the View panel\'s "Straight on" button turns the deck to the Front view and the fields read 0, 0, 0', sameOrientation(d.quat, PRESETS.front) && J(straight) === J([0, 0, 0]), J({ stage: d.rot, fields: straight }), '0,0,0');
  // 4.9 the Views menu
  for (const [label, key] of [['Front', 'front'], ['Three-quarter', 'threeQuarter'], ['Side', 'right'], ['Top', 'top'], ['Back', 'back']]) {
    await clickSel('#dock [data-act="views"]');
    await sleep(120);
    await menuClick(label);
    await settle();
    d = await dbg();
    const w = PRESETS[key];
    check('4.9 Views menu: ' + label + ' gives the ' + w.join(',') + ' orientation', sameOrientation(d.quat, w), 'fields ' + J(d.rot), w.join(',') + ' (or its equal under Euler wrap-around)');
    const shown = [await fieldValue('Turn the view around X'), await fieldValue('Turn the view around Y'), await fieldValue('Turn the view around Z')];
    const held = await NB('store.state.view.rot');
    check('4.9a Views menu: ' + label + ' - the X, Y, Z fields read exactly the preset\'s own triple', J(shown) === J(w), J({ fields: shown, storeViewRot: held }), J(w));
    await clearOfInterface('4.9b ' + label + ' view');
  }
  // 4.10 wheel zoom, then Fit
  await b.wheel(cx, cy, -500);
  await sleep(150);
  await settle();
  d = await dbg();
  check('4.10 the wheel zooms in', d.zoom > 1.3, 'zoom ' + d.zoom.toFixed(3), '> 1.3');
  await b.drag(cx, cy, cx - 80, cy + 40, { button: 'right', steps: 10, pause: 14 });
  await settle();
  d = await dbg();
  check('4.11 right-drag pans', Math.hypot(d.pan.x, d.pan.y) > 0.01, J(d.pan), 'not 0,0');
  await clickSel('#dock [data-act="fit"]');
  await b.waitFor('!window.__nb3.stage.rig.busy', 60000); // the glide moves once a frame: on a slow machine it outlasts settle()'s 6 s
  await settle();
  d = await dbg();
  check('4.12 Fit brings zoom to 1 and pan to 0', near(d.zoom, 1, 0.002) && near(d.pan.x, 0, 0.002) && near(d.pan.y, 0, 0.002), 'zoom ' + d.zoom.toFixed(3) + ' pan ' + J(d.pan), 'zoom 1, pan 0,0');
  await clearOfInterface('4.12b after Fit');
  // 4.13 spin
  await b.key('2');
  await settle();
  const spinY0 = (await dbg()).rot.y;
  await clickSel('#dock [data-act="spin"]');
  await sleep(700);
  const spinning = (await state()).view.spin;
  const spinY1 = (await dbg()).rot.y;
  check('4.13 Spin turns the deck on its own', spinning === true && Math.abs(spinY1 - spinY0) > 3, 'spin ' + spinning + ', rot.y ' + r2(spinY0) + ' -> ' + r2(spinY1), 'spin true and Y changed');
  await clickSel('#dock [data-act="spin"]');
  await sleep(250);
  const stopY0 = (await dbg()).rot.y;
  await sleep(450);
  const stopY1 = (await dbg()).rot.y;
  check('4.14 and Spin again stops it', (await state()).view.spin === false && near(stopY0, stopY1, 0.05), 'spin ' + (await state()).view.spin + ', rot.y ' + r2(stopY0) + ' -> ' + r2(stopY1), 'spin false, no more change');
}

async function s5() {
  await load();
  await clickSel('#dock [data-act="all"]');
  await b.key('2');
  await settle();
  const stageRect = await b.rect('#stage');
  const town = await byName('Town');
  const p = await hitPoint(town.id);
  check('5.1 a real hover over a part of Town makes Town the hovered layer', Boolean(p), J(p && { x: Math.round(p.x), y: Math.round(p.y) }), 'a point where store.state.hover is Town');
  await b.click(p.x, p.y);
  await sleep(120);
  const st = await state();
  const selRow = await E(`(() => { const r = document.querySelector('#layersPanel .lrow.is-selected'); return r ? r.dataset.id : null; })()`);
  const insp = await inspectorText();
  check('5.2 a click on the part selects its layer in the store, the list and the inspector', st.selection === town.id && selRow === town.id && insp.includes('Town'), J({ store: st.selection === town.id, list: selRow === town.id, inspector: insp.slice(0, 70).replace(/\n/g, ' | ') }), 'all three show Town');
  const emptyAt = { x: stageRect.x + stageRect.w - 36, y: stageRect.y + stageRect.h - 120 };
  await b.click(emptyAt.x, emptyAt.y);
  await sleep(100);
  check('5.3 a click on empty stage clears the selection', (await state()).selection === null, String((await state()).selection), 'null');

  // ---- move
  await b.click(p.x, p.y);
  await b.key('m');
  await sleep(100);
  const dm = await dbg();
  check('5.4 move tool: the rail shows Move and the selected layer carries the translate handles', (await state()).tool === 'move' && (await E(`document.querySelector('#toolRail .is-active').dataset.tool`)) === 'move' && dm.gizmo.visible && dm.gizmo.mode === 'translate', J({ tool: (await state()).tool, gizmo: dm.gizmo }), 'move active, translate handles');
  await shot('06-tool-move');
  // a point on the layer itself, clear of the handles (the hover only reaches the layer where no handle is under the pointer)
  const pm = await hitPoint(town.id, 'far');
  check('5.4b move tool: there is a point on the layer clear of the handles', Boolean(pm), J(pm && { x: Math.round(pm.x), y: Math.round(pm.y) }), 'a point where hover is Town');
  const t0 = (await byName('Town')).t;
  const end = { x: pm.x + 80, y: pm.y + 40 };
  await b.drag(pm.x, pm.y, end.x, end.y, { steps: 16, pause: 16 });
  await settle();
  const t1 = (await byName('Town')).t;
  const now = await NB(`(() => { const q = stage.layerPointToScreen(${J(town.id)}, ${pm.fx}, ${pm.fy}); const cr = stage.canvas.getBoundingClientRect(); return { x: cr.left + q.x, y: cr.top + q.y }; })()`);
  check('5.5 move tool: dragging the layer moves it and the grabbed point stays under the pointer', t1.x - t0.x > 5 && t1.y - t0.y > 2 && Math.hypot(now.x - end.x, now.y - end.y) < 4, 't ' + J(roundT({ x: t0.x, y: t0.y })) + ' -> ' + J(roundT({ x: t1.x, y: t1.y })) + ', the grabbed point ends ' + Math.hypot(now.x - end.x, now.y - end.y).toFixed(1) + ' px from the pointer', 'moved in x and y, within 4 px of the pointer');
  await b.key('z', { ctrl: true });
  await sleep(150);
  const tU = (await byName('Town')).t;
  check('5.6 move tool: one Ctrl+Z puts it all the way back', J(roundT(tU)) === J(roundT(t0)), J(roundT({ x: tU.x, y: tU.y })), J(roundT({ x: t0.x, y: t0.y })));
  await b.key('z', { ctrl: true, shift: true });
  await sleep(150);
  const tR = (await byName('Town')).t;
  check('5.7 move tool: Ctrl+Shift+Z puts it forward again', J(roundT(tR)) === J(roundT(t1)), J(roundT({ x: tR.x, y: tR.y })), J(roundT({ x: t1.x, y: t1.y })));
  await b.key('z', { ctrl: true });
  await sleep(150);

  // ---- rotate
  await b.key('r');
  await settle();
  let d = await dbg();
  check('5.8 rotate tool: the gizmo shows its rings on the selected layer', d.gizmo.visible && d.gizmo.mode === 'rotate' && d.selection === town.id, J(d.gizmo), 'visible, rotate');
  await shot('07-tool-rotate');
  const ring = (await findHandle(['Y'])) || (await findHandle(['X']));
  check('5.9 rotate tool: a ring is found under the pointer', Boolean(ring), J(ring), 'a Y or X ring');
  if (ring) {
    await b.move(ring.x, ring.y);
    await sleep(80);
    const axisNow = await NB('stage.gizmo.axis');
    check('5.10 rotate tool: a real mouse move over it picks the ring', axisNow === ring.axis, String(axisNow), ring.axis);
    const key = ring.axis === 'Y' ? 'ry' : 'rx';
    const before = (await byName('Town')).t;
    await b.drag(ring.x, ring.y, ring.x + (ring.axis === 'Y' ? 80 : 0), ring.y + (ring.axis === 'Y' ? 0 : 80), { steps: 16, pause: 16 });
    await settle();
    const after = (await byName('Town')).t;
    const field = await fieldValue(ring.axis === 'Y' ? 'Rotation Y' : 'Rotation X');
    check('5.11 rotate tool: dragging the ' + ring.axis + ' ring turns the layer and the inspector field shows it', Math.abs(after[key] - before[key]) > 3 && near(field, after[key], 0.2), key + ' ' + before[key] + ' -> ' + after[key] + ', inspector ' + field, 'changed by more than 3 degrees and equal to the field');
    await b.key('z', { ctrl: true });
    await sleep(150);
    const un = (await byName('Town')).t;
    check('5.12 rotate tool: one Ctrl+Z undoes the whole drag', J(roundT(un)) === J(roundT(before)), J(roundT(un)), J(roundT(before)));
    await b.key('z', { ctrl: true, shift: true });
    await sleep(150);
    const re = (await byName('Town')).t;
    check('5.13 rotate tool: Ctrl+Shift+Z brings it back', J(roundT(re)) === J(roundT(after)), J(roundT(re)), J(roundT(after)));
    await b.key('z', { ctrl: true });
    await sleep(150);
  }

  // ---- scale
  await b.key('s');
  await settle();
  d = await dbg();
  check('5.14 scale tool: the gizmo shows its handles on the selected layer', d.gizmo.visible && d.gizmo.mode === 'scale', J(d.gizmo), 'visible, scale');
  await shot('08-tool-scale');
  const handle = (await findHandle(['X'])) || (await findHandle(['Y'])) || (await findHandle(['XY']));
  check('5.15 scale tool: a handle is found under the pointer', Boolean(handle), J(handle), 'an X, Y or XY handle');
  if (handle) {
    await b.move(handle.x, handle.y);
    await sleep(80);
    const before = (await byName('Town')).t;
    const dx = handle.x - handle.cx;
    const dy = handle.y - handle.cy;
    const len = Math.hypot(dx, dy) || 1;
    await b.drag(handle.x, handle.y, handle.x + (dx / len) * 60, handle.y + (dy / len) * 60, { steps: 14, pause: 16 });
    await settle();
    const after = (await byName('Town')).t;
    const fw = await fieldValue('Scale width');
    const fh = await fieldValue('Scale height');
    check('5.16 scale tool: dragging the ' + handle.axis + ' handle outward scales the layer and the inspector shows it', (Math.abs(after.sx - before.sx) > 0.03 || Math.abs(after.sy - before.sy) > 0.03) && near(fw, after.sx * 100, 0.6) && near(fh, after.sy * 100, 0.6), 'sx ' + before.sx + ' -> ' + after.sx + ', sy ' + before.sy + ' -> ' + after.sy + ', fields ' + fw + '% x ' + fh + '%', 'a scale changed, fields equal');
    await b.key('z', { ctrl: true });
    await sleep(150);
    const un = (await byName('Town')).t;
    check('5.17 scale tool: one Ctrl+Z undoes the whole drag', J(roundT(un)) === J(roundT(before)), J(roundT(un)), J(roundT(before)));
  }
  await b.key('o');
  await b.click(emptyAt.x, emptyAt.y);
}

async function s6() {
  await load();
  await clickSel('#dock [data-act="all"]');
  await settle();
  const sig0 = sig(await layers());
  const order0 = await names();
  const undo = async () => { await b.key('z', { ctrl: true }); await sleep(150); };
  const rowCls = (name) => E(`(() => { const r = [...document.querySelectorAll('#layersPanel .lrow')].find((x) => (x.querySelector('.lrow__name') || {}).textContent === ${J(name)}); return r ? [...r.classList] : null; })()`);

  // hide
  await clickRow('Boat', '.lrow__eye');
  await settle();
  let ls = await layers();
  let d = await dbg();
  let boat = ls.find((l) => l.name === 'Boat');
  let sheet = d.sheets.find((s) => s.name === 'Boat');
  check('6.1 hide: the layer is hidden in the store, the row and the deck', boat.visible === false && (await rowCls('Boat')).includes('is-hidden') && sheet.visible === false && sheet.corners === null && d.n === 12, J({ visible: boat.visible, row: (await rowCls('Boat')).includes('is-hidden'), sheet: sheet.visible, panes: d.n }), 'hidden everywhere, 12 panes');
  await undo();
  await settle();
  check('6.2 hide: undo shows it again', sig(await layers()) === sig0 && (await dbg()).n === 13, 'panes ' + (await dbg()).n, 'the same layers as before, 13 panes');

  // lock
  await clickRow('Palms', '.lrow__lock');
  ls = await layers();
  const palms = ls.find((l) => l.name === 'Palms');
  check('6.3 lock: the layer is locked in the store and the row', palms.locked === true && (await rowCls('Palms')).includes('is-locked'), J({ locked: palms.locked, row: (await rowCls('Palms')).includes('is-locked') }), 'locked, row marked');
  const cand = await candidates(palms.id);
  check('6.4 lock: candidate points on the locked layer exist', cand.length > 0, String(cand.length), '> 0');
  await b.move(cand[0].x, cand[0].y);
  await sleep(60);
  const hov = await NB('store.state.hover');
  await b.click(cand[0].x, cand[0].y);
  await sleep(100);
  const selNow = await NB('store.state.selection');
  check('6.5 lock: a locked layer cannot be hovered or picked on the stage', hov !== palms.id && selNow !== palms.id, 'hover ' + hov + ', selection ' + selNow, 'neither is Palms');
  await clickRow('Palms', '.lrow__more');
  await sleep(150);
  const delState = await E(`(() => { const it = [...document.querySelectorAll('#popRoot .menu__item')].find((e) => (e.querySelector('.menu__label') || e).textContent.trim() === 'Delete'); return it ? { disabled: it.disabled || it.getAttribute('aria-disabled') === 'true' } : null; })()`);
  check('6.6 lock: the layer menu cannot Delete a locked layer', delState && delState.disabled === true, J(delState), '{"disabled":true}');
  await b.key('Escape');
  await sleep(100);
  await undo();
  check('6.7 lock: undo unlocks it', (await layers()).find((l) => l.name === 'Palms').locked === false && sig(await layers()) === sig0, 'locked ' + (await layers()).find((l) => l.name === 'Palms').locked, 'false, document as before');

  // rename
  await clickRow('Sea', '.lrow__name', { count: 2 });
  await sleep(150);
  const ren = await E(`(() => { const a = document.activeElement; return { cls: a && a.className, value: a && a.value }; })()`);
  check('6.8 rename: a double click on the name opens the name field with the text', ren.cls === 'lrow__rename' && ren.value === 'Sea', J(ren), 'lrow__rename with "Sea"');
  await b.type('Harbour sea');
  await b.key('Enter');
  await sleep(150);
  check('6.9 rename: Enter keeps the new name in the store and the list', (await names()).includes('Harbour sea') && !(await names()).includes('Sea') && (await rowOrder()).includes('Harbour sea'), J((await rowOrder()).slice(7, 10)), 'Harbour sea in place of Sea');
  await undo();
  check('6.10 rename: undo brings the old name back', sig(await layers()) === sig0, (await names()).join(','), order0.join(','));
  await clickRow('Sea', '.lrow__name', { count: 2 });
  await sleep(150);
  await b.type('Throw away');
  await b.key('Escape');
  await sleep(150);
  check('6.11 rename: Escape leaves the name as it was', sig(await layers()) === sig0, (await names()).join(','), 'unchanged');

  // reorder by drag
  const from = await rowRect('Title', '.lrow__name');
  const into = await rowRect('Palms');
  await b.drag(from.cx, from.cy, from.cx, into.y + 4, { steps: 18, pause: 20 });
  await sleep(250);
  const title = (await layers()).find((l) => l.name === 'Title');
  const idx = await NB(`store.indexOf(${J(title.id)})`);
  const listNow = await rowOrder();
  check('6.12 reorder: dragging Title down four rows puts it between Wall and Palms', idx === 8 && listNow.indexOf('Title') === 4 && listNow[3] === 'Wall' && listNow[5] === 'Palms', 'index ' + idx + ', list ' + listNow.slice(0, 7).join(' > '), 'index 8, Wall > Title > Palms');
  const dd = await dbg();
  const rankTitle = dd.sheets.find((s) => s.name === 'Title').index;
  check('6.13 reorder: the deck follows (Title is the ninth sheet from the back)', rankTitle === 8, 'sheet index ' + rankTitle, '8');
  await undo();
  check('6.14 reorder: undo restores the order', J(await names()) === J(order0), (await names()).join(','), order0.join(','));

  // duplicate
  await clickRow('Cat', '.lrow__name');
  await clickRow('Cat', '.lrow__more');
  await sleep(150);
  await menuClick('Duplicate');
  await sleep(150);
  ls = await layers();
  const copies = ls.filter((l) => l.name.startsWith('Cat'));
  check('6.15 duplicate: the menu adds one layer next to the original', ls.length === 14 && copies.length === 2, ls.length + ' layers, ' + J(copies.map((c) => c.name)), '14 layers, Cat and its copy');
  await undo();
  check('6.16 duplicate: undo removes it', sig(await layers()) === sig0, (await layers()).length + ' layers', '13, as before');

  // delete
  await clickRow('Wall', '.lrow__more');
  await sleep(150);
  await menuClick('Delete');
  await sleep(150);
  ls = await layers();
  check('6.17 delete: the menu removes the layer from the list and the deck', ls.length === 12 && !ls.some((l) => l.name === 'Wall') && (await dbg()).n === 12, ls.length + ' layers', '12 without Wall');
  await undo();
  check('6.18 delete: undo puts it back where it was', sig(await layers()) === sig0, (await names()).join(','), order0.join(','));

  // row selection and keys inside the list
  await clickRow('Town', '.lrow__name');
  await sleep(100);
  check('6.19 clicking a row selects its layer', (await state()).selection === (await byName('Town')).id, String((await state()).selection), 'Town');
  await b.key('ArrowDown');
  await sleep(80);
  const selAfter = (await state()).selection;
  const selName = ((await layers()).find((l) => l.id === selAfter) || {}).name;
  check('6.20 the list keeps the arrow keys: ArrowDown selects the next layer down and nothing is nudged', selName === 'Boat' && sig(await layers()) === sig0, 'selection ' + selName, 'Boat, no transform changed');
}

async function s7() {
  await load();
  await clickSel('#dock [data-act="all"]');
  await b.key('2');
  await settle();
  const stageRect = await b.rect('#stage');
  const cx = stageRect.x + stageRect.w / 2;
  const cy = stageRect.y + stageRect.h * 0.6;
  await E(`window.__kp = []; window.addEventListener('keydown', (e) => window.__kp.push({ key: e.key, prevented: e.defaultPrevented }));`);
  const press = async (k, o) => { await b.key(k, o); await sleep(70); };
  const undo = async () => { await b.key('z', { ctrl: true }); await sleep(120); };
  const idxOf = (id) => NB(`store.indexOf(${J(id)})`);

  for (const [k, tool] of [['m', 'move'], ['r', 'rotate'], ['s', 'scale'], ['o', 'orbit']]) {
    await press(k);
    const st = await state();
    const active = await E(`document.querySelector('#toolRail .is-active').dataset.tool`);
    check('7.1 key ' + k.toUpperCase() + ' picks the ' + tool + ' tool', st.tool === tool && active === tool, J({ tool: st.tool, rail: active }), tool);
  }
  await b.wheel(cx, cy, -500);
  await sleep(200);
  const zoomed = (await dbg()).zoom;
  await press('f');
  await settle();
  const fd = await dbg();
  check('7.2 key F frames the deck (zoom back to 1, pan to 0)', zoomed > 1.3 && near(fd.zoom, 1, 0.002) && near(fd.pan.x, 0, 0.002) && near(fd.pan.y, 0, 0.002), 'zoom ' + zoomed.toFixed(2) + ' -> ' + fd.zoom.toFixed(3), 'zoom 1, pan 0');
  for (const [k, key] of [['1', 'front'], ['2', 'threeQuarter'], ['3', 'right'], ['4', 'top'], ['5', 'back']]) {
    await press(k);
    await settle();
    const d = await dbg();
    check('7.3 key ' + k + ' turns the deck to the ' + key + ' view', sameOrientation(d.quat, PRESETS[key]), 'fields ' + J(d.rot), PRESETS[key].join(','));
    const triple = [await fieldValue('Turn the view around X'), await fieldValue('Turn the view around Y'), await fieldValue('Turn the view around Z')];
    const held = await NB('store.state.view.rot');
    check('7.3b key ' + k + ': the X, Y, Z fields show exactly the ' + key + ' preset\'s own triple (not an equal turn written another way)', J(triple) === J(PRESETS[key]) && near(d.rot.x, PRESETS[key][0], 0.05) && near(d.rot.y, PRESETS[key][1], 0.05) && near(d.rot.z, PRESETS[key][2], 0.05), J({ fields: triple, stage: d.rot, storeViewRot: held }), J(PRESETS[key]));
  }
  // the finding of round 1: Top, then Back used to leave 180, 0, 180 in the fields
  await press('4');
  await settle();
  await press('5');
  await settle();
  const backTriple = [await fieldValue('Turn the view around X'), await fieldValue('Turn the view around Y'), await fieldValue('Turn the view around Z')];
  check('7.3c pressing 4 and then 5 (Top, then Back) leaves the fields at 0, 180, 0', J(backTriple) === J([0, 180, 0]), J({ fields: backTriple, storeViewRot: await NB('store.state.view.rot') }), '[0,180,0]');
  await press('2');
  await settle();
  const y0 = (await dbg()).rot.y;
  await press('t');
  await sleep(600);
  const spin1 = await state();
  const y1 = (await dbg()).rot.y;
  await press('t');
  await sleep(250);
  const y2 = (await dbg()).rot.y;
  await sleep(400);
  const y3 = (await dbg()).rot.y;
  check('7.4 key T starts the spin and T again stops it', spin1.view.spin === true && Math.abs(y1 - y0) > 2 && (await state()).view.spin === false && near(y2, y3, 0.05), 'rot.y ' + r2(y0) + ' -> ' + r2(y1) + ', after stop ' + r2(y2) + ' -> ' + r2(y3), 'spins, then still');
  await clickSel('[aria-label="Stretch in percent"]');
  await sleep(100);
  await b.type('50');
  await b.key('Enter');
  await settle();
  await press('.');
  const s1 = (await state()).view.stretch;
  await press(',');
  await press(',');
  const s2 = (await state()).view.stretch;
  for (let i = 0; i < 3; i++) await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: '.', code: 'Period', windowsVirtualKeyCode: 190, nativeVirtualKeyCode: 190, text: '.', autoRepeat: true });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: '.', code: 'Period', windowsVirtualKeyCode: 190, nativeVirtualKeyCode: 190 });
  await sleep(100);
  const s3 = (await state()).view.stretch;
  check('7.5 keys . and , move the stretch by 0.05 (a held key keeps going)', near(s1, 0.55, 1e-9) && near(s2, 0.45, 1e-9) && near(s3, 0.6, 1e-9), s1 + ', ' + s2 + ', ' + s3, '0.55, 0.45, 0.6');
  await settle();

  // the selected layer's keys
  const cat = await selectOnStage('Cat');
  check('7.6 setup: Cat is selected by a click on the stage', (await state()).selection === cat.id, String((await state()).selection === cat.id), 'true');
  const i0 = await idxOf(cat.id);
  await press(']');
  const i1 = await idxOf(cat.id);
  await undo();
  const i2 = await idxOf(cat.id);
  await press(']');
  await press('[');
  const i3 = await idxOf(cat.id);
  check('7.7 keys ] and [ bring the layer forward and send it back, one undo step each', i1 === i0 + 1 && i2 === i0 && i3 === i0, 'index ' + [i0, i1, i2, i3].join(' > '), i0 + ' > ' + (i0 + 1) + ' > ' + i0 + ' > ' + i0);
  await undo();
  await undo();
  await press('h');
  let ls = await layers();
  const hid = ls.find((l) => l.id === cat.id).visible;
  const nHid = (await dbg()).n;
  await press('h');
  const vis = (await layers()).find((l) => l.id === cat.id).visible;
  check('7.8 key H hides the selected layer and shows it again', hid === false && nHid === 12 && vis === true, J({ hidden: hid === false, panes: nHid, shownAgain: vis }), 'hidden with 12 panes, then visible');
  await press('l');
  const locked = (await layers()).find((l) => l.id === cat.id).locked;
  const count0 = (await layers()).length;
  const tX0 = (await layers()).find((l) => l.id === cat.id).t.x;
  await press('Delete');
  await press('ArrowRight');
  const afterLocked = await layers();
  check('7.9 key L locks the layer; while locked Delete and the arrows do nothing', locked === true && afterLocked.length === count0 && afterLocked.find((l) => l.id === cat.id).t.x === tX0, J({ locked, count: afterLocked.length, x: afterLocked.find((l) => l.id === cat.id).t.x }), 'locked, 13 layers, x unchanged');
  await press('l');
  check('7.10 key L unlocks it again', (await layers()).find((l) => l.id === cat.id).locked === false, 'locked ' + (await layers()).find((l) => l.id === cat.id).locked, 'false');
  const sigBefore = sig(await layers());
  await press('Delete');
  const afterDel = await layers();
  await undo();
  check('7.11 key Delete removes the selected layer and Ctrl+Z puts it back', afterDel.length === 12 && !afterDel.some((l) => l.id === cat.id) && sig(await layers()) === sigBefore, afterDel.length + ' layers after, ' + (await layers()).length + ' after undo', '12, then 13 as before');
  await selectOnStage('Cat');
  await press('Backspace');
  check('7.12 key Backspace removes it too', (await layers()).length === 12, String((await layers()).length), '12');
  await undo();
  await selectOnStage('Cat');
  await press('d', { ctrl: true });
  ls = await layers();
  check('7.13 Ctrl+D duplicates the selected layer', ls.length === 14 && ls.filter((l) => l.name.startsWith('Cat')).length === 2, ls.length + ' layers', '14');
  await undo();
  await selectOnStage('Cat');

  // arrows
  const a0 = (await layers()).find((l) => l.id === cat.id).t;
  await press('ArrowRight');
  await press('ArrowRight');
  await press('ArrowRight');
  const a1 = (await layers()).find((l) => l.id === cat.id).t;
  await press('ArrowDown', { shift: true });
  const a2 = (await layers()).find((l) => l.id === cat.id).t;
  check('7.14 arrows nudge the layer 1 px, Shift+arrow 10 px', a1.x === a0.x + 3 && a2.y === a1.y + 10, 'x ' + a0.x + ' > ' + a1.x + ', y ' + a1.y + ' > ' + a2.y, 'x +3, y +10');
  await undo();
  const a3 = (await layers()).find((l) => l.id === cat.id).t;
  await undo();
  const a4 = (await layers()).find((l) => l.id === cat.id).t;
  check('7.15 each arrow press is one undo step', a3.y === a1.y && a3.x === a1.x && a4.x === a0.x + 2, 'after 1 undo ' + J({ x: a3.x, y: a3.y }) + ', after 2 ' + J({ x: a4.x, y: a4.y }), 'y first, then one x step');
  await undo();
  await undo();
  const base1 = (await layers()).find((l) => l.id === cat.id).t;
  const k = { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39, nativeVirtualKeyCode: 39 };
  await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k });
  for (let i = 0; i < 4; i++) await b.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...k, autoRepeat: true });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  await sleep(120);
  const h1 = (await layers()).find((l) => l.id === cat.id).t;
  await undo();
  const h2 = (await layers()).find((l) => l.id === cat.id).t;
  await undo();
  const h3 = (await layers()).find((l) => l.id === cat.id).t;
  check('7.16 a held arrow moves on and is one undo step (plus the first press)', h1.x === base1.x + 5 && h2.x === base1.x + 1 && h3.x === base1.x, 'x ' + [base1.x, h1.x, h2.x, h3.x].join(' > '), 'x ' + [base1.x, base1.x + 5, base1.x + 1, base1.x].join(' > '));

  // undo and redo keys
  await press('ArrowLeft');
  const u0 = (await layers()).find((l) => l.id === cat.id).t.x;
  await b.key('z', { ctrl: true });
  await sleep(100);
  const u1 = (await layers()).find((l) => l.id === cat.id).t.x;
  await b.key('y', { ctrl: true });
  await sleep(100);
  const u2 = (await layers()).find((l) => l.id === cat.id).t.x;
  await b.key('z', { ctrl: true });
  await sleep(100);
  await b.key('z', { ctrl: true, shift: true });
  await sleep(100);
  const u3 = (await layers()).find((l) => l.id === cat.id).t.x;
  await undo();
  check('7.17 Ctrl+Z undoes, Ctrl+Y and Ctrl+Shift+Z both redo', u1 === u0 + 1 && u2 === u0 && u3 === u0, 'x ' + [u0, u1, u2, u3].join(' > '), 'x ' + [u0, u0 + 1, u0, u0].join(' > '));

  // preventDefault on every handled key, none on others
  const kp = await E('window.__kp');
  const handled = new Set(['m', 'r', 's', 'o', 'f', '1', '2', '3', '4', '5', 't', '.', ',', ']', '[', 'h', 'l', 'delete', 'backspace', 'd', 'arrowright', 'arrowleft', 'arrowdown', 'z', 'y']);
  const loose = kp.filter((e) => handled.has(e.key.toLowerCase()) && !e.prevented);
  check('7.18 every key the studio handles is preventDefault-ed', kp.length > 40 && loose.length === 0, kp.length + ' keys seen, not prevented: ' + J(loose.map((e) => e.key)), 'none');
  await E('window.__kp = []');
  for (const k2 of ['x', 'q', 'w']) await press(k2);
  const kp2 = await E('window.__kp');
  check('7.19 keys the studio does not use are left alone', kp2.length === 3 && kp2.every((e) => e.prevented === false), J(kp2), 'three keys, none prevented');
  const sigNow = sig(await layers());
  check('7.20 and they changed nothing', (await state()).tool === 'orbit', (await state()).tool, 'orbit');

  // files and exports by key
  const picks0 = await E('window.__pickers.length');
  await press('o', { ctrl: true });
  const picks1 = await E('window.__pickers.length');
  const pk = await E(`(() => { const e = window.__pickers[window.__pickers.length - 1]; return { type: e.type, multiple: e.multiple, accept: e.accept }; })()`);
  check('7.21 Ctrl+O opens the file picker (a multi-file input for pictures)', picks1 === picks0 + 1 && pk.type === 'file' && pk.multiple === true && /\.svg/.test(pk.accept) && /\.json/.test(pk.accept), J(pk), 'a file input, multiple, accepting svg, png, json');
  const dl0 = await E('window.__downloads.length');
  await press('s', { ctrl: true });
  await sleep(400);
  const dlS = await takeDownload(b);
  check('7.22 Ctrl+S downloads the project file', (await E('window.__downloads.length')) === dl0 + 1 && /^paper-theatre-\d{8}-\d{6}\.nb3\.json$/.test(dlS.name), dlS.name + ' ' + dlS.size + ' bytes', 'paper-theatre-<stamp>.nb3.json');
  await press('e', { ctrl: true });
  await b.waitFor(`window.__downloads.length === ${dl0 + 2}`, 8000);
  const dlE = await takeDownload(b);
  check('7.23 Ctrl+E downloads the view as a PNG', /^paper-theatre-\d{8}-\d{6}\.png$/.test(dlE.name) && pngInfo(dlE.bytes) !== null, dlE.name + ' ' + J(pngInfo(dlE.bytes)), 'paper-theatre-<stamp>.png, a PNG');

  // question mark, Esc
  await press('?', { shift: true });
  await sleep(200);
  const dlg = await E(`({ modal: document.body.classList.contains('has-modal'), title: (document.querySelector('#modalRoot [class*=title], #modalRoot h2') || {}).textContent })`);
  check('7.24 ? opens the shortcuts dialog', dlg.modal && dlg.title === 'Shortcuts', J(dlg), 'a modal titled Shortcuts');
  await shot('16-dialog-shortcuts');
  await press('m');
  check('7.25 with a dialog open the studio keys are ignored', (await state()).tool === 'orbit', (await state()).tool, 'orbit');
  const selBefore = (await state()).selection;
  await press('Escape');
  await sleep(250);
  check('7.26 Esc closes the dialog first and keeps the selection', !(await E(`document.body.classList.contains('has-modal')`)) && (await state()).selection === selBefore && selBefore !== null, J({ modal: await E(`document.body.classList.contains('has-modal')`), selection: (await state()).selection === selBefore }), 'dialog closed, selection kept');
  await clickSel('#topbar [data-act="export"]');
  await sleep(150);
  await press('Escape');
  await sleep(150);
  check('7.27 Esc closes an open menu first and keeps the selection', !(await E(`document.body.classList.contains('has-pop')`)) && (await state()).selection === selBefore, J({ pop: await E(`document.body.classList.contains('has-pop')`), selection: (await state()).selection === selBefore }), 'menu closed, selection kept');
  await press('Escape');
  check('7.28 Esc with nothing open clears the selection', (await state()).selection === null, String((await state()).selection), 'null');
  // typing in a field: the keys belong to the field
  await selectOnStage('Cat');
  await clickSel('#topbar .docname');
  await sleep(150);
  const typing = await E(`(() => { const a = document.activeElement; return a && a.className; })()`);
  for (const c of ['h', 'm', 'l']) await b.key(c);
  await b.key('Escape');
  await sleep(150);
  const catNow = (await layers()).find((l) => l.id === cat.id);
  check('7.29 while a text field has the focus H, M and L change nothing', typing === 'docname__input' && catNow.visible === true && catNow.locked === false && (await state()).tool === 'orbit', J({ focus: typing, visible: catNow.visible, locked: catNow.locked, tool: (await state()).tool }), 'field focused, nothing changed');
  // a Hebrew keyboard: the letter comes from the physical key
  await b.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ר', code: 'KeyR', windowsVirtualKeyCode: 82, text: 'ר' });
  await b.send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ר', code: 'KeyR', windowsVirtualKeyCode: 82 });
  await sleep(100);
  check('7.30 on a Hebrew keyboard the R key still picks the rotate tool', (await state()).tool === 'rotate', (await state()).tool, 'rotate');
  await press('o');
}

/** Drops files from the desktop onto a page point (real drag events from the protocol). */
async function dropFiles(files, x = 500, y = 400) {
  const data = { items: [], files, dragOperationsMask: 1 };
  await b.send('Input.dispatchDragEvent', { type: 'dragEnter', x, y, data });
  await b.send('Input.dispatchDragEvent', { type: 'dragOver', x: x + 8, y: y + 4, data });
  await sleep(80);
  await b.send('Input.dispatchDragEvent', { type: 'drop', x: x + 8, y: y + 4, data });
}

/** Hands files to the hidden file input the app just opened (what the OS dialog would do), so its own change handler runs. */
async function feedPicker(files) {
  const r = await b.send('Runtime.evaluate', { expression: 'window.__pickers[window.__pickers.length - 1]', returnByValue: false });
  if (!r.result || !r.result.objectId) throw new Error('no file input was opened');
  await b.send('DOM.setFileInputFiles', { files, objectId: r.result.objectId });
}

async function waitToast(re, ms = 8000) {
  const t0 = Date.now();
  for (;;) {
    const list = await toasts();
    const hit = list.find((t) => re.test(t));
    if (hit) return hit;
    if (Date.now() - t0 > ms) throw new Error('no toast matching ' + re + ' (saw ' + J(list) + ')');
    await sleep(60);
  }
}

async function s8() {
  const assets = makeAssets();
  await load();
  await clickSel('#dock [data-act="all"]');
  await settle();
  const fresh0 = sig(await layers()); // the fixture, unedited (its full-frame Sky comes in locked: it is a background)
  // an edited document: Birds hidden, Cat locked, Sea renamed, Town nudged
  await clickRow('Birds', '.lrow__eye');
  await clickRow('Cat', '.lrow__lock');
  await clickRow('Sea', '.lrow__name', { count: 2 });
  await sleep(150);
  await b.type('Harbour');
  await b.key('Enter');
  await sleep(100);
  await clickRow('Town', '.lrow__name');
  for (let i = 0; i < 3; i++) { await b.key('ArrowRight'); await sleep(40); }
  const A = await layers();
  check('8.0 setup: an edited demo (Birds hidden, Cat locked, Sea renamed, Town nudged 3 px)', A.find((l) => l.name === 'Birds').visible === false && A.find((l) => l.name === 'Cat').locked && A.some((l) => l.name === 'Harbour') && A.find((l) => l.name === 'Town').t.x === 3, J(A.filter((l) => ['Birds', 'Cat', 'Harbour', 'Town'].includes(l.name)).map((l) => [l.name, l.visible, l.locked, l.t.x])), 'all four edits in place');

  // 8.1 the paper theatre SVG (the fixture's file) dropped on the stage
  // The toast lasts 4 s and the open-up can take longer on a slow machine. It is held as a resting pointer holds it
  // (ui/toast.js stops its clock on pointerenter), so that 8.3 and the click before 8.4 still find it.
  await E(`(() => { const o = new MutationObserver((list) => { for (const r of list) for (const n of r.addedNodes) if (/^Opened /.test(n.textContent)) { n.dispatchEvent(new PointerEvent('pointerenter')); o.disconnect(); } }); o.observe(document.getElementById('toasts'), { childList: true }); return true; })()`);
  await dropFiles([FIXTURE_PATH], 500, 400);
  const toast1 = await waitToast(/^Opened /);
  await b.waitFor('!window.__nb3.stage.rig.busy', 60000); // 8.2 reads the picture when the open-up is over
  await sleep(300);
  await settle();
  const B = await layers();
  const st = await state();
  check('8.1 dropping the demo SVG opens it as a new picture with its 13 layers, as a fresh open gives them', B.length === 13 && sig(B) === fresh0 && sig(B) !== sig(A), J({ toast: toast1, layers: B.length, name: st.name }), '13 fresh layers (no Harbour, Birds shown, Cat unlocked), toast "Opened ..."');
  check('8.2 the new picture opens up (stretch for 13 layers, three-quarter view)', near(st.view.stretch, openStretchRef(13), 0.002), 'stretch ' + st.view.stretch.toFixed(4), openStretchRef(13).toFixed(4));
  const action = await E(`(() => { const a = document.querySelector('#toasts .toast__action'); return a ? a.textContent : null; })()`);
  check('8.3 the toast offers "Bring back the last picture"', action === 'Bring back the last picture', J(action), '"Bring back the last picture"');
  await shot('17-toast-bring-back');
  await clickSel('#toasts .toast__action');
  await waitToast(/^Brought back /);
  await sleep(300);
  await settle();
  const C = await layers();
  check('8.4 "Bring back the last picture" restores the edited document exactly (names, order, visibility, locks, transforms)', sig(C) === sig(A), J(C.filter((l) => ['Birds', 'Cat', 'Harbour', 'Town'].includes(l.name)).map((l) => [l.name, l.visible, l.locked, l.t.x])), 'the same as before the drop');

  // 8.5 a PNG through Ctrl+O and the picker
  await b.key('o', { ctrl: true });
  await sleep(150);
  await feedPicker([assets.photo]);
  await waitToast(/^Opened S5 photo/);
  await sleep(300);
  await settle();
  let d = await dbg();
  const fr = await NB('store.state.doc.frame');
  const stP = await state();
  check('8.5 a PNG from the file picker opens as one layer, flat, at its own size', stP.n === 1 && fr.w === 480 && fr.h === 320 && stP.view.stretch === 0 && d.rot.x === 0 && d.rot.y === 0, J({ name: stP.name, layers: stP.n, frame: fr, stretch: stP.view.stretch }), '1 layer, 480x320, stretch 0, front');
  check('8.6 one layer: the stretch group is switched off with its hint', await E(`document.querySelector('#dock .dock__stretch').classList.contains('is-off')`), 'is-off ' + (await E(`document.querySelector('#dock .dock__stretch').classList.contains('is-off')`)), 'true');
  await shot('18-one-layer-png');
  // 8.7 a transparent PNG added as a layer with the + button
  await clickSel('#layersPanel [data-act="add-layer"]');
  await sleep(100);
  await feedPicker([assets.sticker]);
  await waitToast(/layer added/);
  await sleep(300);
  const ls2 = await layers();
  const sticker = ls2.find((l) => l.name === 'S5 sticker');
  const mask = await NB(`(() => { const l = store.layers().find((x) => x.name === 'S5 sticker'); return l && l.alphaMask ? { w: l.alphaMask.w, h: l.alphaMask.h, corner: l.alphaMask.data[0], middle: l.alphaMask.data[(l.alphaMask.h >> 1) * l.alphaMask.w + (l.alphaMask.w >> 1)] } : null; })()`);
  check('8.7 the + button adds a PNG as a new layer on top, transparent where the PNG is', ls2.length === 2 && Boolean(sticker) && ls2[1].name === 'S5 sticker' && mask && mask.corner === 0 && mask.middle === 255, J({ layers: ls2.map((l) => l.name), mask }), '2 layers, S5 sticker on top with a transparent corner and an opaque middle');
  // 8.8 the sticker dropped on the stage opens alone
  await dropFiles([assets.sticker], 500, 400);
  await waitToast(/^Opened S5 sticker/);
  await sleep(200);
  check('8.8 a PNG dropped on the stage opens it as its own picture', (await state()).n === 1 && (await state()).name === 'S5 sticker', J({ n: (await state()).n, name: (await state()).name }), '1 layer named S5 sticker');

  // 8.9 project round trip
  await load();
  await clickSel('#dock [data-act="all"]');
  await settle();
  await clickRow('Birds', '.lrow__eye');
  await clickRow('Cat', '.lrow__lock');
  await clickRow('Sea', '.lrow__name', { count: 2 });
  await sleep(150);
  await b.type('Harbour');
  await b.key('Enter');
  await sleep(100);
  await clickRow('Palms', '.lrow__name');
  for (let i = 0; i < 4; i++) { await b.key('ArrowRight', { shift: true }); await sleep(40); }
  await clickSel('[aria-label="Rotation Z"]');
  await sleep(100);
  await b.type('12');
  await b.key('Enter');
  await sleep(150);
  await clickRow('Town', '.lrow__name');
  await clickSel('[aria-label="Scale width"]');
  await sleep(100);
  await b.type('130');
  await b.key('Enter');
  await sleep(150);
  const P = await layers();
  const nameBefore = (await state()).name;
  const frameBefore = await NB('store.state.doc.frame');
  const palmsT = P.find((l) => l.name === 'Palms').t;
  check('8.9 setup: edits for the project file (hidden, locked, renamed, moved, rotated, scaled)', palmsT.x === 40 && palmsT.rz === 12 && P.find((l) => l.name === 'Town').t.sx !== 1, J({ palms: roundT(palmsT), town: roundT(P.find((l) => l.name === 'Town').t) }), 'Palms x 40 rz 12, Town scaled');
  const dl0 = await E('window.__downloads.length');
  await b.key('s', { ctrl: true });
  await b.waitFor(`window.__downloads.length === ${dl0 + 1}`, 5000);
  const proj = await takeDownload(b);
  const projFile = join(L.HERE, 'S5-assets', 'S5-roundtrip.nb3.json');
  writeFileSync(projFile, proj.bytes);
  let parsed = null;
  try { parsed = JSON.parse(proj.bytes.toString('utf8')); } catch { /* reported below */ }
  check('8.10 Ctrl+S gives a real JSON project file', Boolean(parsed) && proj.type === 'application/json' && proj.size > 1000, proj.name + ', ' + proj.size + ' bytes, keys ' + J(parsed && Object.keys(parsed)), 'valid JSON, application/json');
  await load('fresh=1&nointro=1&demo=1');
  await dropFiles([projFile], 500, 400);
  await waitToast(/^Opened /);
  await sleep(300);
  await settle();
  const Q = await layers();
  const st2 = await state();
  const frameAfter = await NB('store.state.doc.frame');
  check('8.11 dropping the saved project brings back the same names, order, visibility, locks and transforms', sig(Q) === sig(P) && J(frameAfter) === J(frameBefore), Q.length + ' layers, name "' + st2.name + '" (was "' + nameBefore + '")', 'same ' + P.length + ' layers as saved');
}

async function s9() {
  await load();
  await NB(`store.setView({ stretch: 0.27 }, { source: 'restore' })`);
  await b.key('2');
  await settle();
  const stageSize = (await dbg()).size;
  const n0 = () => E('window.__downloads.length');
  const getPx = (idx) => E(`(async () => { const d = window.__downloads[${idx}]; const bmp = await createImageBitmap(d.blob); const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height; const g = c.getContext('2d'); g.drawImage(bmp, 0, 0); const at = (x, y) => [...g.getImageData(x, y, 1, 1).data]; return { w: bmp.width, h: bmp.height, tl: at(2, 2), br: at(bmp.width - 3, bmp.height - 3), mid: at(bmp.width >> 1, bmp.height >> 1) }; })()`);
  const choose = async (label) => {
    const before = await n0();
    await clickSel('#topbar [data-act="export"]');
    await sleep(150);
    await menuClick(label);
    await b.waitFor(`window.__downloads.length === ${before + 1}`, 10000);
    return before;
  };

  let i = await choose('View as PNG');
  let dl = await takeDownload(b, i);
  let px = await getPx(i);
  let info = pngInfo(dl.bytes);
  check('9.1 View as PNG: a real PNG of the stage at twice its size, opaque background', Boolean(info) && info.w === px.w && Math.abs(px.w / px.h - stageSize.w / stageSize.h) < 0.01 && px.w >= stageSize.w * 1.9 && px.tl[3] === 255 && px.br[3] === 255, dl.name + ' ' + J({ w: px.w, h: px.h, tl: px.tl, stage: stageSize }), 'PNG ~2x ' + J(stageSize) + ', corner alpha 255');
  await shot('19-menu-after-export');
  i = await choose('View as PNG, no background');
  dl = await takeDownload(b, i);
  px = await getPx(i);
  check('9.2 View as PNG, no background: transparent corners, picture in the middle', pngInfo(dl.bytes) !== null && px.tl[3] === 0 && px.br[3] === 0, dl.name + ' ' + J({ w: px.w, h: px.h, tl: px.tl, br: px.br, mid: px.mid }), 'PNG with corner alpha 0');
  i = await choose('Flat picture as PNG');
  dl = await takeDownload(b, i);
  px = await getPx(i);
  const frame = await NB('store.state.doc.frame');
  check('9.3 Flat picture as PNG: exactly the frame size', pngInfo(dl.bytes) !== null && px.w === frame.w && px.h === frame.h, dl.name + ' ' + px.w + 'x' + px.h, frame.w + 'x' + frame.h);
  // hide the sky, then the flat export must leave it out (transparent corner)
  await clickRow('Sky', '.lrow__eye');
  await sleep(100);
  i = await choose('Flat picture as PNG');
  px = await getPx(i);
  check('9.4 Flat picture as PNG leaves hidden layers out (hiding Sky makes the corner transparent)', px.tl[3] === 0 && px.mid[3] > 0 || px.tl[3] === 0, J({ tl: px.tl, mid: px.mid }), 'corner alpha 0');
  await b.key('z', { ctrl: true });
  await sleep(120);
  i = await choose('Layered SVG');
  dl = await takeDownload(b, i);
  const svgText = dl.bytes.toString('utf8');
  const reimport = await E(`(async () => { const m = await import('./js/io/import.js'); const doc = await m.docFromSvgText(${J(svgText)}, 'again'); return { n: doc.layers.length, names: doc.layers.map((l) => l.name), frame: doc.frame }; })()`);
  const orig = await names();
  check('9.5 Layered SVG: a real SVG that opens again with the same 13 layers in the same order', /^image\/svg\+xml/.test(dl.type) && /<svg[\s>]/.test(svgText) && reimport.n === 13 && J(reimport.names) === J(orig) && /\.svg$/.test(dl.name), dl.name + ', ' + dl.size + ' bytes, ' + reimport.n + ' layers on re-import', '13 layers, same names and order');
  i = await choose('Project file');
  dl = await takeDownload(b, i);
  const pj = JSON.parse(dl.bytes.toString('utf8'));
  const re2 = await E(`(async () => { const m = await import('./js/io/import.js'); const doc = await m.docFromProjectText(${J(dl.bytes.toString('utf8'))}); return { n: doc.layers.length, names: doc.layers.map((l) => l.name) }; })()`);
  check('9.6 Project file: valid JSON that opens again with the same layers', /\.nb3\.json$/.test(dl.name) && re2.n === 13 && J(re2.names) === J(orig), dl.name + ', keys ' + J(Object.keys(pj)) + ', ' + re2.n + ' layers on re-import', '13 layers, same names');
  // a single layer from its menu
  await clickRow('Cat', '.lrow__more');
  await sleep(150);
  const before = await n0();
  await menuClick('Save as PNG');
  await b.waitFor(`window.__downloads.length === ${before + 1}`, 8000);
  dl = await takeDownload(b, before);
  px = await getPx(before);
  check('9.7 a layer\'s own menu saves it as cat.png with transparent corners', dl.name === 'cat.png' && pngInfo(dl.bytes) !== null && px.tl[3] === 0, dl.name + ' ' + px.w + 'x' + px.h + ' tl alpha ' + px.tl[3], 'cat.png, a PNG, transparent corner');
  const toastsNow = await toasts();
  check('9.8 every save raises a "Saved <file>" toast', toastsNow.some((t) => /^Saved /.test(t)), J(toastsNow.slice(-3)), 'a Saved toast');
}

async function clickByText(sel, text) {
  const r = await E(`(() => { const e = [...document.querySelectorAll(${J(sel)})].find((x) => x.textContent.trim() === ${J(text)}); if (!e) return null; const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
  if (!r) throw new Error('no ' + sel + ' with text ' + text);
  await b.click(r.cx, r.cy);
}
const spendText = () => E(`document.getElementById('spendBtn').textContent.trim()`);
const moneyOf = (n) => E(`(async () => { const m = await import('./js/ui/dom.js'); return m.money(${n}); })()`);
const modalOpen = () => E(`document.body.classList.contains('has-modal')`);
/** The size the open dialog's Size control has selected, and the price line of the dialog ("... about $0.05."). */
const dlgSize = () => E(`(() => { const on = document.querySelector('#modalRoot [aria-label="Size"] .seg__item[aria-checked="true"]'); return on ? on.textContent.trim() : null; })()`);
const dlgNote = () => E(`(() => { const n = document.querySelector('#modalRoot .dlg-info .note'); return n ? n.textContent.trim() : null; })()`);
const storedSize = () => E(`localStorage.getItem('nb3.size')`);

async function s10() {
  await load();
  const caps = await NB('({ ...store.state.caps })');
  const enabled = await E(`['generate', 'split', 'rebuild'].map((a) => { const e = document.querySelector('#topbar [data-act="' + a + '"]'); return !(e.disabled || e.getAttribute('aria-disabled') === 'true'); })`);
  check('10.0 the paid buttons are enabled (this browser holds an OpenRouter key)', caps.openrouter === true && enabled.every(Boolean), J({ caps, enabled }), 'openrouter true, three buttons enabled');
  const logLines = callLogLines();

  // ---- Generate
  await clickSel('#topbar [data-act="generate"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(200);
  const emptyDisabled = await E(offScript('#modalRoot [data-act="submit"]'));
  await shot('10-dialog-generate');
  const gSize = { size: await dlgSize(), note: await dlgNote(), stored: await storedSize() };
  check('10.0a Generate opens on the default size 1K (nothing stored yet) and its price line is the 1K price', gSize.size === '1K' && gSize.note === 'One Nano Banana 3 call, about $0.05.' && gSize.stored === null, J(gSize), '1K, "One Nano Banana 3 call, about $0.05.", nothing stored');
  await b.type('A small red house under a yellow sun, a green tree on the right');
  await clickByText('#modalRoot [aria-label="Shape"] .seg__item', 'Wide');
  await sleep(100);
  const enabledNow = !(await E(offScript('#modalRoot [data-act="submit"]')));
  check('10.1 Generate: the button waits for a prompt and then enables', emptyDisabled === true && enabledNow === true, J({ emptyDisabled, enabledNow }), 'disabled when empty, enabled after typing');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 20000);
  await sleep(500);
  await settle();
  let st = await state();
  let fr = await NB('store.state.doc.frame');
  check('10.2 Generate: the picture arrives as a one-layer document in the asked shape', st.n === 1 && Math.abs(fr.w / fr.h - 16 / 9) < 0.02, J({ layers: st.n, name: st.name, frame: fr }), '1 layer, 16:9');
  let calls = await E('window.__fake.calls');
  const spent1 = calls.reduce((a, c) => a + c.cost, 0);
  check('10.3 Generate: one call went out, the spend meter shows its cost', calls.length === 1 && calls[0].purpose === 'generate' && near(st.spend, spent1, 1e-9) && (await spendText()) === (await moneyOf(spent1)), J({ calls: calls.map((c) => c.purpose), spend: st.spend, meter: await spendText() }), 'one generate call, meter ' + (await moneyOf(spent1)));
  check('10.3b Generate: the request carried size 1K (and so cost the 1K price)', calls[0].size === '1K' && near(calls[0].cost, 0.05, 1e-9), J({ size: calls[0].size, cost: calls[0].cost }), '1K, 0.05');
  const tg = await toasts();
  check('10.4 Generate: the toast says "Picture ready" with the cost and offers the previous picture back', tg.some((t) => /^Picture ready · /.test(t)) && (await E(`Boolean(document.querySelector('#toasts .toast__action'))`)), J(tg), 'Picture ready · $…, with the bring-back action');
  await clearOfInterface('10.4b one-layer picture');

  // ---- Find the parts, Split
  await clickSel('#topbar [data-act="split"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(200);
  await clickSel('#modalRoot [data-act="detect"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .part').length === 3`, 8000);
  const rows = await E(`[...document.querySelectorAll('#modalRoot .part')].map((r) => r.querySelector('.part__name').value)`);
  check('10.5 Find the parts for me fills the list', J(rows) === J(['Sun', 'House', 'Tree']), J(rows), '["Sun","House","Tree"]');
  const sSize = { size: await dlgSize(), note: await dlgNote() };
  check('10.5b Split opens on the same 1K and its price line is 4 calls at the 1K price', sSize.size === '1K' && sSize.note === '4 calls, about $0.20.', J(sSize), '1K, "4 calls, about $0.20."');
  await shot('11-dialog-split-form');
  await E('window.__fake.opts.delay = 500');
  // The "Split into" toast lasts 4 s, less than the open-up can take before 10.9 reads it: each one raised is held, as a
  // resting pointer holds it (ui/toast.js stops its clock on pointerenter), and let go after the read (pointerleave).
  await E(`(() => { const held = []; const o = new MutationObserver((list) => { for (const r of list) for (const n of r.addedNodes) if (/^Split into /.test(n.textContent)) { n.dispatchEvent(new PointerEvent('pointerenter')); held.push(n); } }); o.observe(document.getElementById('toasts'), { childList: true }); window.__release = () => { o.disconnect(); for (const n of held) n.dispatchEvent(new PointerEvent('pointerleave')); }; return true; })()`);
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelector('#modalRoot .progress')`, 4000);
  await sleep(350);
  const busyMid = await E(`(() => { const e = document.getElementById('busy'); return { shown: !e.hidden && getComputedStyle(e).display !== 'none', text: e.innerText.replace(/\\s+/g, ' ').trim() }; })()`);
  await shot('12-dialog-split-running');
  check('10.6 Split: a progress list runs and the busy chip counts it', busyMid.shown && /Cutting out/.test(busyMid.text), J(busyMid), 'busy chip "Cutting out…"');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 30000);
  await E('window.__fake.opts.delay = 0');
  await sleep(300);
  await b.waitFor('!window.__nb3.stage.rig.busy', 60000); // 10.7 reads the stretch when the open-up is over
  await settle();
  st = await state();
  const ls = await layers();
  calls = await E('window.__fake.calls');
  const purposes = calls.map((c) => c.purpose || c.route);
  const spentAll = calls.reduce((a, c) => a + c.cost, 0);
  check('10.7 Split: the picture became a plate and three cut-outs (four layers), the deck opens up', st.n === 4 && ['Sun', 'House', 'Tree'].every((n) => ls.some((l) => l.name === n)) && near(st.view.stretch, openStretchRef(4), 0.002), J({ layers: ls.map((l) => l.name), stretch: st.view.stretch }), '4 layers, stretch ' + openStretchRef(4).toFixed(3));
  check('10.8 Split: the calls were one detect, three cut-outs and one plate', purposes.filter((p) => p === '/api/detect').length === 1 && purposes.filter((p) => p === 'cutout').length === 3 && purposes.filter((p) => p === 'plate').length === 1, J(purposes), 'detect, 3 cutout, plate');
  const splitCalls = calls.filter((c) => c.purpose === 'cutout' || c.purpose === 'plate');
  check('10.8b Split: all four picture calls carried size 1K', splitCalls.length === 4 && splitCalls.every((c) => c.size === '1K'), J(splitCalls.map((c) => c.size)), '["1K","1K","1K","1K"]');
  const toastsS = await toasts();
  await E('window.__release()');
  check('10.9 Split: the toast and the spend meter show the cost', toastsS.some((t) => /^Split into 4 layers · \$/.test(t)) && near(st.spend, spentAll, 1e-9) && (await spendText()) === (await moneyOf(spentAll)), J({ toasts: toastsS.slice(-2), spend: st.spend, meter: await spendText() }), 'Split into 4 layers · $…, meter ' + (await moneyOf(spentAll)));
  await shot('13-after-split');
  await clearOfInterface('10.9b split deck (4 layers)');
  await b.key('z', { ctrl: true });
  await sleep(300);
  await settle();
  const un = await layers();
  check('10.10 Split: Ctrl+Z brings the single picture back', un.length === 1, un.map((l) => l.name).join(','), 'one layer');
  await b.key('z', { ctrl: true, shift: true });
  await sleep(300);
  await settle();
  check('10.11 Split: Ctrl+Shift+Z splits it again', (await layers()).length === 4, String((await layers()).length), '4');

  // ---- Rebuild
  await clickRow('House', '.lrow__name');
  for (let i = 0; i < 3; i++) { await b.key('ArrowRight', { shift: true }); await sleep(40); }
  await clickRow('Tree', '.lrow__eye');
  await sleep(150);
  await clickSel('#topbar [data-act="rebuild"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(500);
  const sheetRows = await E(`[...document.querySelectorAll('#modalRoot ul.changes .changes__row')].map((r) => ({ name: (r.querySelector('.changes__name') || {}).textContent, what: (r.querySelector('.changes__what') || {}).textContent }))`);
  const houseRow = sheetRows.find((r) => r.name === 'House');
  const treeRow = sheetRows.find((r) => r.name === 'Tree');
  check('10.12 Rebuild: "What changed" is a list with a row for the moved layer (House) and one for the hidden one (Tree)', sheetRows.length === 2 && !!houseRow && /mov/i.test(houseRow.what) && !!treeRow && treeRow.what === 'hidden', J(sheetRows), 'House: moved…, Tree: hidden');
  check('10.12b Rebuild: the list is read-only text (no textarea in the dialog, no field inside the list)', await E(`document.querySelectorAll('#modalRoot textarea').length === 0 && document.querySelectorAll('#modalRoot ul.changes input, #modalRoot ul.changes textarea, #modalRoot ul.changes [contenteditable]').length === 0`), 'a textarea or a field inside the list', 'no textarea, no field in the list');
  const prevOk = await E(`(() => { const i = document.querySelector('#modalRoot .rebuild__preview img'); return Boolean(i) && i.naturalWidth > 0; })()`);
  check('10.13 Rebuild: the flat picture it will see is shown', prevOk === true, String(prevOk), 'an image');
  const rSize = { size: await dlgSize(), note: await dlgNote() };
  check('10.13b Rebuild has the Size control, on 1K, and its own price line', rSize.size === '1K' && rSize.note === '1 call, about $0.05. The result opens as a new picture.', J(rSize), '1K, "1 call, about $0.05. The result opens as a new picture."');
  await shot('14-dialog-rebuild-form');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .ba img').length === 2`, 15000);
  await b.waitFor(`[...document.querySelectorAll('#modalRoot .ba img')].every((i) => i.complete && i.naturalWidth > 0)`, 8000);
  const caps2 = await E(`[...document.querySelectorAll('#modalRoot .ba__cap')].map((c) => c.textContent)`);
  check('10.14 Rebuild: Before and After are shown', J(caps2) === J(['Before', 'After']), J(caps2), '["Before","After"]');
  await shot('15-dialog-rebuild-result');
  const nameBefore = (await state()).name;
  await clickSel('#modalRoot [data-act="open-result"]');
  await sleep(500);
  await settle();
  st = await state();
  check('10.15 Rebuild: "Open the result" opens it as a new one-layer picture named "... rebuilt"', st.n === 1 && st.name === nameBefore + ' rebuilt' && !(await modalOpen()), J({ layers: st.n, name: st.name }), '1 layer, "' + nameBefore + ' rebuilt"');
  calls = await E('window.__fake.calls');
  check('10.16 Rebuild: the rebuild call went out once and the spend grew by its cost', calls.filter((c) => c.purpose === 'rebuild').length === 1 && near(st.spend, calls.reduce((a, c) => a + c.cost, 0), 1e-9), 'spend ' + st.spend, String(calls.reduce((a, c) => a + c.cost, 0)));
  const rc = calls.find((c) => c.purpose === 'rebuild');
  check('10.16b Rebuild: the request carried size 1K (the edit in main.js passes it on)', Boolean(rc) && rc.size === '1K', J(rc && { size: rc.size, cost: rc.cost }), '1K');
  // feature C: the words are names only, never a direction or an amount, so the model cannot move a moved part again
  const rp = (rc && rc.promptFull) || '';
  check('10.16c Rebuild: the prompt starts with "Edit this picture." and holds no percent, no direction word, no "Redraw"', rp.startsWith('Edit this picture.') && !/Redraw/.test(rp) && !/\d\s*%/.test(rp) && !/\b(moved|rotated|scaled|right|left|up|down)\b/.test(rp), rp.replace(/\n/g, ' | ').slice(0, 400), 'Edit this picture. … no % and no direction word');
  check('10.16d Rebuild: the prompt names the moved House and the hidden Tree each in its own line, and not the Sun', /^Parts placed by hand[^\n]*: "House"\.$/m.test(rp) && /^Parts taken out[^\n]*: "Tree"\.$/m.test(rp) && !/Sun/.test(rp), rp.replace(/\n/g, ' | ').slice(-300), 'placed … "House"; taken out … "Tree"');

  // ---- the call log
  await clickSel('#spendBtn');
  await b.waitFor(`document.querySelector('#popRoot .log__table, #popRoot .log__empty, #popRoot .log__body')`, 4000);
  await sleep(500);
  const log = await E(`(() => { const p = document.querySelector('#popRoot .pop--log'); return p ? { title: (p.querySelector('.log__title') || {}).textContent, rows: p.querySelectorAll('.log__table tbody tr').length, foot: (p.querySelector('.log__foot') || {}).textContent } : null; })()`);
  check('10.17 the spend meter opens the call log with this browser\'s records', log && log.title === 'Nano Banana 3 calls' && /^All time /.test(log.foot || ''), J(log), 'a popover "Nano Banana 3 calls" with an "All time" footer');
  await shot('21-call-log');
  await b.key('Escape');
  await sleep(150);
  check('10.18 Esc closes the call log', !(await E(`document.body.classList.contains('has-pop')`)), 'closed', 'closed');
  // none of the fake calls were the server's: the server's own log has not grown
  check('10.19 the server saw none of it (logs/calls.jsonl unchanged)', callLogLines() === logLines, callLogLines() + ' lines', logLines + ' lines');
}

async function s11() {
  // the demo cannot be loaded: the studio still starts, with its empty state and a toast
  await navigate(base + '/?fresh=1&nointro=1#nodemo');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  await sleep(500);
  const e = await E(`(() => { const el = document.getElementById('empty'); return { shown: !el.hidden && getComputedStyle(el).display !== 'none', title: (el.querySelector('.empty__title') || {}).textContent, doc: window.__nb3.store.state.doc, buttons: [...el.querySelectorAll('[data-act]')].map((b) => b.textContent), visible: [...el.querySelectorAll('[data-act]')].filter((b) => !b.hidden && b.offsetParent !== null).map((b) => b.textContent) }; })()`);
  // 15 Dec (docs/SAMPLES.md): "Open a sample" is a fourth way in (was 3). The key button of docs/KEY.md is in the page but hidden while a key is usable.
  check('11.1 with no document the empty state shows its four ways in', e.shown && e.doc === null && e.visible.length === 4, J(e), 'shown, no document, 4 visible buttons');
  check('11.2 and an error toast says why', (await toasts()).some((t) => /demo picture could not be loaded/.test(t)), J(await toasts()), 'The demo picture could not be loaded.');
  await shot('20-empty-state');
  const topDisabled = await E(`['split', 'rebuild'].map((a) => { const e = document.querySelector('#topbar [data-act="' + a + '"]'); return Boolean(e.disabled || e.getAttribute('aria-disabled') === 'true'); })`);
  check('11.3 Split and Rebuild are off with no picture', topDisabled.every(Boolean), J(topDisabled), '[true,true]');
  const vpEmpty = await E(`(() => { const vp = document.getElementById('viewPanel'); const body = vp.querySelector('.view-body'); const reset = vp.querySelector('[data-act="straight"]'); return { cls: vp.classList.contains('is-empty'), inert: body.inert === true, opacity: Number(getComputedStyle(body).opacity), resetOff: Boolean(reset.disabled || reset.getAttribute('aria-disabled') === 'true') }; })()`);
  const rotEmpty0 = await NB('({ ...store.state.view.rot })');
  const cubeEmpty = await b.rect('#orient canvas');
  await b.click(cubeEmpty.cx + 12, cubeEmpty.cy + 12);
  await sleep(120);
  const rotEmpty1 = await NB('({ ...store.state.view.rot })');
  check('11.3b with no picture the View panel is dimmed and out of reach: inert, reset off, a click on the cube changes nothing', vpEmpty.cls && vpEmpty.inert && vpEmpty.opacity < 0.7 && vpEmpty.resetOff && J(rotEmpty0) === J(rotEmpty1), J({ ...vpEmpty, rotBefore: rotEmpty0, rotAfter: rotEmpty1 }), 'is-empty, inert, dimmed, reset off, view unchanged');
  await b.key('d', { ctrl: true });
  await b.key('Delete');
  await b.key('h');
  await sleep(100);
  check('11.4 keys that need a picture do nothing and raise no error', (await E('window.__nb3.store.state.doc')) === null && !(await E('document.body.dataset.error')), 'no document, no error', 'no document, no error');
  const p0 = await E('window.__pickers.length');
  await clickSel('#empty [data-act="open-file"]');
  await sleep(100);
  check('11.5 "Open a file" opens the file picker', (await E('window.__pickers.length')) === p0 + 1, String(await E('window.__pickers.length')), String(p0 + 1));
  await clickSel('#empty [data-act="generate"]');
  await sleep(250);
  check('11.6 "Generate a picture" opens the Generate dialog', (await modalOpen()) === true, String(await modalOpen()), 'true');
  await b.key('Escape');
  await sleep(250);
  await E(`location.hash = ''`);
  await clickSel('#empty [data-act="load-demo"]');
  await b.waitFor(`window.__nb3.store.state.doc !== null`, 10000);
  await sleep(300);
  const t0 = Date.now();
  const rising = [];
  for (let i = 0; i < 40; i++) {
    rising.push(await NB('store.state.view.stretch'));
    await sleep(60);
  }
  await b.waitFor('!window.__nb3.stage.rig.busy', 60000);
  await settle();
  const stD = await state();
  check('11.7 "Load the demo" opens the demo and plays the open-up', stD.n === 13 && near(stD.view.stretch, openStretchRef(13), 0.002) && rising.some((v) => v > 0.03 && v < 0.24), J({ layers: stD.n, stretch: stD.view.stretch }), '13 layers, stretch ' + openStretchRef(13).toFixed(3) + ', seen rising');
  const vpLive = await E(`(() => { const vp = document.getElementById('viewPanel'); const body = vp.querySelector('.view-body'); const reset = vp.querySelector('[data-act="straight"]'); return { cls: vp.classList.contains('is-empty'), inert: body.inert === true, resetOff: Boolean(reset.disabled || reset.getAttribute('aria-disabled') === 'true') }; })()`);
  check('11.8 and with the demo open the View panel is live again', vpLive.cls === false && vpLive.inert === false && vpLive.resetOff === false, J(vpLive), 'not empty, not inert, reset on');
}

async function s12() {
  await load();
  await NB(`store.setView({ stretch: 0.27 }, { source: 'restore' })`);
  await b.key('2');
  await settle();
  await selectOnStage('Town').catch(async () => { await clickRow('Town', '.lrow__name'); });
  await clickSel('#dock [data-act="options"]');
  await sleep(200);
  await shot('22-options-popover');
  await clickByText('#popRoot .seg__item', 'Darkroom');
  await sleep(300);
  check('12.1 Options: the Darkroom switch turns the stage dark', (await state()).view.stageTheme === 'dark', (await state()).view.stageTheme, 'dark');
  const shownTags = () => E(`[...document.querySelectorAll('#labels .sheet-tag')].filter((t) => t.style.visibility !== 'hidden' && Number(t.style.opacity || 0) > 0.01).length`);
  const tagsOn = await shownTags();
  await clickSel('#popRoot .switch[aria-label="Names"]');
  await sleep(300);
  const labelsOff = await NB('store.state.view.showLabels');
  const tagsOff = await shownTags();
  check('12.2 Options: the Names switch hides the sheet names', labelsOff === false && tagsOn > 0 && tagsOff === 0, J({ showLabels: labelsOff, tagsShownBefore: tagsOn, tagsShownNow: tagsOff }), 'showLabels false, name tags shown before and none now');
  await clickSel('#popRoot .switch[aria-label="Names"]');
  await sleep(300);
  check('12.2b and the Names switch brings them back', (await shownTags()) === tagsOn, String(await shownTags()), String(tagsOn));
  await b.key('Escape');
  await sleep(150);
  await b.key('m');
  await settle();
  await shot('09-dark-stage');
  await clearOfInterface('12.2c dark stage');
  await clickSel('#dock [data-act="options"]');
  await sleep(200);
  await clickSel('#popRoot .switch[aria-label="Sheets"]');
  await sleep(150);
  check('12.3 Options: the Sheets switch removes the outlines', (await state()).view.showSheets === false, String((await state()).view.showSheets), 'false');
  await clickSel('#popRoot .switch[aria-label="Sheets"]');
  await clickByText('#popRoot .seg__item', 'Light table');
  await sleep(200);
  await b.key('Escape');
  check('12.4 Options: the Light table switch brings the light stage back', (await state()).view.stageTheme === 'light' && (await state()).view.showSheets === true, J({ theme: (await state()).view.stageTheme, sheets: (await state()).view.showSheets }), 'light, sheets on');
  // the More popover: the dock folds its tools into it below 1180 px wide (below the designed range)
  const wide = await E(`getComputedStyle(document.querySelector('#dock [data-act="more"]')).display`);
  check('12.5a at 1440 px the dock shows its tools themselves and not the More button', wide === 'none', wide, 'none');
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1100, height: 700, deviceScaleFactor: 1, mobile: false });
  await sleep(500);
  await settle();
  const narrow = await E(`({ more: getComputedStyle(document.querySelector('#dock [data-act="more"]')).display, tools: getComputedStyle(document.querySelector('#dock .dock__tools')).display })`);
  check('12.5b at 1100 px wide the dock folds its tools into a More button', narrow.more !== 'none' && narrow.tools === 'none', J(narrow), 'More shown, tools hidden');
  await clickSel('#dock [data-act="more"]');
  await sleep(250);
  const more = await E(`[...document.querySelectorAll('#popRoot .menu__label')].map((e) => e.textContent)`);
  const moreSw = await E(`[...document.querySelectorAll('#popRoot .switch')].map((e) => e.getAttribute('aria-label'))`);
  check('12.5 More: the five views, Spin, Fit and the options (Sheets, Names) in one popover', ['Front', 'Three-quarter', 'Side', 'Top', 'Back', 'Spin', 'Fit to the stage'].every((l) => more.includes(l)) && moreSw.includes('Sheets') && moreSw.includes('Names'), J({ more, switches: moreSw }), 'the five views, Spin and Fit, the Sheets and Names switches');
  await shot('23-more-popover');
  await menuClick('Top');
  await sleep(500);
  await b.waitFor('!window.__nb3.stage.rig.busy', 30000); // the glide moves once a frame: a slow machine needs longer than 500 ms
  const dTop = await dbg();
  check('12.6 More: a view chosen there turns the deck (Top is -90, 0, 0)', sameOrientation(dTop.quat, [-90, 0, 0]), 'fields ' + J(dTop.rot), '-90,0,0 (or its equal under Euler wrap-around)');
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await sleep(400);
}

async function s13() {
  await load();
  await NB(`store.setView({ stretch: 0.27 }, { source: 'restore' })`);
  await b.key('2');
  await settle();
  await clickSel('#topbar [data-act="export"]');
  await sleep(150);
  const items = await E(`[...document.querySelectorAll('#popRoot .menu__item')].map((e) => ({ label: e.textContent.replace(/\\s+/g, ' ').trim(), disabled: e.disabled || e.getAttribute('aria-disabled') === 'true' }))`);
  check('13.1 no item of the Export menu starts with "Video" (video is removed)', items.length > 0 && !items.some((i) => /^Video/.test(i.label)), J(items), 'the export items, none starting with "Video"');
  await b.key('Escape');
  await sleep(150);
  skip('13.2 recording: the dialog counts frames, the busy chip shows "Recording…", Stop is there');
  skip('13.3 Stop returns to the form with no error and the busy chip gone');
  skip('13.4 a full recording ends in a real MP4 the dialog can play');
  skip('13.5 the recording left no busy chip behind');
}

/** The code of 13.2 to 13.5. It needs the video dialog, which is removed, so nothing calls it; it is kept, not run. */
async function s13Recording() {
  await menuClick('Video of a move…');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(250);
  await shot('24-dialog-video');
  await clickByText('#modalRoot [aria-label="Length"] .seg__item', '4 s');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`/Frame \\d+ of 120/.test((document.querySelector('#modalRoot .frames') || {}).textContent || '') && Number(/Frame (\\d+)/.exec(document.querySelector('#modalRoot .frames').textContent)[1]) >= 3`, 60000);
  const mid = await E(`({ frames: document.querySelector('#modalRoot .frames').textContent, busy: document.getElementById('busy').innerText.replace(/\\s+/g, ' ').trim(), has: Boolean(document.querySelector('#modalRoot [data-act="stop"]')) })`);
  check('13.2 recording: the dialog counts frames, the busy chip shows "Recording…", Stop is there', /Frame \d+ of 120/.test(mid.frames) && /Recording/.test(mid.busy) && mid.has, J(mid), 'Frame n of 120, Recording…, a Stop button');
  await shot('25-dialog-video-running');
  await clickSel('#modalRoot [data-act="stop"]');
  await b.waitFor(`document.querySelector('#modalRoot [data-act="submit"]')`, 15000);
  await sleep(300);
  const stopped = await E(`({ error: Boolean(document.querySelector('#modalRoot .error, #modalRoot [role="alert"]')), busy: window.__nb3.store.state.busy })`);
  check('13.3 Stop returns to the form with no error and the busy chip gone', stopped.error === false && stopped.busy === null, J(stopped), '{"error":false,"busy":null}');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelector('#modalRoot video')`, 240000);
  const done = await E(`({ src: document.querySelector('#modalRoot video').src, file: (document.querySelector('#modalRoot .saved__path') || {}).textContent })`);
  const head = await E(`(async () => { const r = await fetch(${J(done.src)}, { method: 'HEAD' }); return { status: r.status, type: r.headers.get('content-type'), length: Number(r.headers.get('content-length')) }; })()`);
  check('13.4 a full recording ends in a real MP4 the dialog can play', head.status === 200 && /video\/mp4/.test(head.type) && head.length > 5000 && /\.mp4$/.test(done.file || ''), J({ ...done, ...head }), 'status 200, video/mp4, > 5 KB');
  await shot('26-dialog-video-done');
  await b.key('Escape');
  await sleep(200);
  check('13.5 the recording left no busy chip behind', (await state()).busy === null, J((await state()).busy), 'null');
  if (done.file && existsSync(done.file) && done.file.toLowerCase().startsWith(join(ROOT, 'exports').toLowerCase())) {
    rmSync(done.file, { force: true });
    say('     removed the recording ' + done.file + ' (made by this check)');
  }
}

async function s14() {
  // ---- a normal page leaves a session behind; a state-parameter page must never overwrite it (MAIN.md sections 1 and 5)
  await load();
  await clickRow('Birds', '.lrow__eye'); // an edit, so that this page saves a session (800 ms after the last change)
  await sleep(1400);
  const sessionBefore = sig(await layers());
  const params = 'stretch=0.5&rot=-20,30,10&zoom=1.5&fov=40&theme=dark&sheets=0&labels=0&select=3&tool=rotate&t=10,20,0,0,15,0,1.2,1.2';
  await navigate(base + '/?' + params);
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  const marker = await E('document.body.dataset.debug || ""');
  let ds = null;
  try { ds = JSON.parse(marker); } catch { ds = null; }
  check('14.1 a state-parameter page sets the ready marker and the stage numbers (instant, no animation needed)', Boolean(ds) && ds.ready === true && ds.instant === true && ds.n === 12, ds ? J({ ready: ds.ready, instant: ds.instant, n: ds.n, stretch: ds.stretch, rot: ds.rot }) : 'no data-debug', 'ready, instant, 12 shown sheets (the saved session has Birds hidden)');
  const st = await state();
  const v = st.view;
  check('14.2 stretch, rot, zoom, lens, theme, sheets and names come from the address', near(v.stretch, 0.5, 1e-9) && near(v.rot.x, -20, 0.05) && near(v.rot.y, 30, 0.05) && near(v.rot.z, 10, 0.05) && near(v.zoom, 1.5, 0.01) && near(v.fov, 40, 1e-9) && v.stageTheme === 'dark' && v.showSheets === false && v.showLabels === false, J({ stretch: v.stretch, rot: v.rot, zoom: v.zoom, fov: v.fov, theme: v.stageTheme, sheets: v.showSheets, labels: v.showLabels }), 'stretch 0.5, rot -20,30,10, zoom 1.5, fov 40, dark, no sheets, no names');
  const ls = await layers();
  const sel = ls.find((l) => l.id === st.selection);
  check('14.3 select=3 picks the fourth layer from the back and tool=rotate the rotate tool', Boolean(sel) && sel.name === ls[3].name && st.tool === 'rotate', J({ selected: sel && sel.name, tool: st.tool }), '"' + ls[3].name + '", rotate');
  const want4 = { x: 10, y: 20, z: 0, rx: 0, ry: 15, rz: 0, sx: 1.2, sy: 1.2 };
  check('14.4 t= sets the selected layer\'s transform', Boolean(sel) && Object.entries(want4).every(([k, val]) => near(sel.t[k], val, 1e-9)), J(sel && roundT(sel.t)), J(want4));
  await sleep(1400);
  await navigate(base + '/');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  const back = await layers();
  const v2 = (await state()).view;
  check('14.5 the parameter page saved nothing: a plain reload shows the session from before it (Birds hidden, no transform, flat, light)', sig(back) === sessionBefore && v2.stretch === 0 && v2.stageTheme === 'light' && back.find((l) => l.name === 'Birds').visible === false, J({ stretch: v2.stretch, theme: v2.stageTheme, sameLayers: sig(back) === sessionBefore }), 'the saved session, unchanged');
  await navigate(base + '/?dialog=shortcuts');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  await sleep(200);
  check('14.6 dialog=shortcuts opens the Shortcuts dialog', (await E(`document.body.classList.contains('has-modal') && (document.querySelector('#modalRoot .modal__title') || {}).textContent === 'Shortcuts'`)) === true, String(await E(`(document.querySelector('#modalRoot .modal__title') || {}).textContent`)), 'Shortcuts');
  await navigate(base + '/?menu=export');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  await sleep(250);
  const exp = await E(`[...document.querySelectorAll('#popRoot .menu__label')].map((e) => e.textContent)`);
  check('14.7 menu=export opens the Export menu', exp.includes('Project file') && exp.includes('Layered SVG'), J(exp), 'the export items');
  await navigate(base + '/?select=2&menu=layer');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  await sleep(250);
  const lm = await E(`[...document.querySelectorAll('#popRoot .menu__label')].map((e) => e.textContent)`);
  check('14.8 select=2 with menu=layer opens that layer\'s row menu', lm.includes('Rename') && lm.includes('Duplicate') && lm.includes('Delete'), J(lm), 'Rename, Duplicate, ... Delete');
  await navigate(base + '/?spin=1');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  const spin = await NB('store.state.view.spin');
  check('14.9 spin=1 starts the spin', spin === true, String(spin), 'true');

  // ---- demo=1 opens the pristine demo even when a session with edits is saved
  await load();
  await clickRow('Birds', '.lrow__eye');
  await sleep(1400);
  await navigate(base + '/?demo=1&nointro=1');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  const birds = (await layers()).find((l) => l.name === 'Birds');
  check('14.10 demo=1 opens the untouched demo (Birds shown again) in place of the saved session', Boolean(birds) && birds.visible === true && (await NB('store.state.doc.meta.source')) === 'demo', J(birds && { visible: birds.visible }), 'Birds visible, source demo');

  // ---- reduced motion: the first load, and then an opened file, appear opened up at once (no tween)
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await navigate(base + '/?fresh=1');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  const reduced = () => NB('({ stretch: store.state.view.stretch, rot: stage.debugState().rot, n: store.layers().length })');
  const rm = await reduced();
  check('14.11a with reduced motion the demo is opened up the moment the page is ready (no animation)', near(rm.stretch, openStretchRef(13), 0.002) && near(rm.rot.x, -14, 0.1) && near(rm.rot.y, -38, 0.1), J(rm), 'stretch ' + openStretchRef(13).toFixed(3) + ', rot -14,-38');
  await openFixtureFile(b);
  await E('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
  const rm13 = await reduced();
  check('14.11b with reduced motion an opened file is opened up at once (no animation)', near(rm13.stretch, openStretchRef(13), 0.002) && near(rm13.rot.x, -14, 0.1) && near(rm13.rot.y, -38, 0.1) && near(rm13.rot.z, 0, 0.1), J(rm13), 'stretch ' + openStretchRef(13).toFixed(3) + ', rot -14,-38,0');
  await b.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });

  // ---- the error hooks: a script error or a lost promise lands on the page's error flag (synthetic events: no real console error)
  await load();
  await E(`window.dispatchEvent(new ErrorEvent('error', { message: 'S5 probe error' })); window.dispatchEvent(new PromiseRejectionEvent('unhandledrejection', { promise: Promise.resolve(), reason: new Error('S5 probe rejection') }));`);
  await sleep(100);
  const flagText = await E('document.body.dataset.error || ""');
  check('14.12 an error event and an unhandled rejection both leave their text on body[data-error]', /S5 probe error/.test(flagText) && /S5 probe rejection/.test(flagText), flagText, 'both texts');
  await E('delete document.body.dataset.error');
}

// ---------------------------------------------------------------- 15. one size for the three picture dialogs

const r6 = (v) => Math.round(v * 1e6) / 1e6;
const parseMoney = (t) => Number(String(t).replace(/[^0-9.]/g, '')) || 0;
const fakeCalls = () => E('window.__fake.calls');
const fakeLog = () => E('window.__fake.log.map((e) => ({ route: e.route, purpose: e.purpose, part: e.part, size: e.size, status: e.status }))');
const setRules = (rules) => E(`(() => { window.__fake.rules = ${J(rules)}; return true; })()`);
const bannerTexts = () => E(`[...document.querySelectorAll('#modalRoot .msg--error')].map((e) => e.textContent.trim())`);
const footerActs = () => E(`[...document.querySelectorAll('#modalRoot .modal__footer button')].map((e) => e.dataset.act)`);
const modalText = () => E(`document.getElementById('modalRoot').innerText`);
const partNames = () => E(`[...document.querySelectorAll('#modalRoot .part__name')].map((e) => e.value)`);
const progressRows = () => E(`[...document.querySelectorAll('#modalRoot .prow')].map((r) => ({ name: r.querySelector('.prow__name').textContent, state: [...r.classList].find((c) => c.startsWith('is-')).slice(3), word: r.querySelector('.prow__state').textContent, err: (r.querySelector('.prow__err') || {}).textContent || '' }))`);
const countOf = (text, sub) => text.split(sub).length - 1;

/** The meter text must be the app's own money() of the app's own spend, and within a cent of what the fake billed. */
async function meterIs(expected) {
  const t = await spendText();
  const st = await state();
  return t === (await moneyOf(st.spend)) && Math.abs(parseMoney(t) - expected) <= 0.0051;
}

/** A one-layer picture, made through the fake with the real Generate dialog (typed and clicked). */
async function generatePicture() {
  await clickSel('#topbar [data-act="generate"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(200);
  if (!(await E(`document.querySelector('#modalRoot textarea').value`))) await b.type('A small red house under a yellow sun, a green tree on the right');
  await clickByText('#modalRoot [aria-label="Shape"] .seg__item', 'Wide');
  await sleep(100);
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`!document.body.classList.contains('has-modal') && window.__nb3.store.layers().length === 1`, 20000);
  await sleep(400);
  await settle();
}

async function openDialog(act, waitMs = 250) {
  await clickSel('#topbar [data-act="' + act + '"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(waitMs);
}

async function s15() {
  await load();
  await E(`localStorage.removeItem('nb3.size')`);

  // ---- Generate: opens on 1K, the three prices, the pick is remembered
  await openDialog('generate');
  const prices = {};
  const opened = { size: await dlgSize(), note: await dlgNote(), stored: await storedSize() };
  for (const s of ['4K', '2K']) {
    await clickByText('#modalRoot [aria-label="Size"] .seg__item', s);
    await sleep(80);
    prices[s] = await dlgNote();
  }
  const picked = { size: await dlgSize(), stored: await storedSize() };
  check('15.1 Generate opens on 1K ("about $0.05", nothing stored); 4K reads "about $0.14", 2K "about $0.07"; the last pick, 2K, is stored under nb3.size',
    opened.size === '1K' && opened.note === 'One Nano Banana 3 call, about $0.05.' && opened.stored === null
    && prices['4K'] === 'One Nano Banana 3 call, about $0.14.' && prices['2K'] === 'One Nano Banana 3 call, about $0.07.' && picked.size === '2K' && picked.stored === '2K',
    J({ opened, prices, picked }), '1K / $0.05 / nothing stored; 4K $0.14; 2K $0.07; stored "2K"');
  await b.key('Escape');
  await sleep(250);

  // ---- Split: carries 2K over, 4 calls at the 2K price; pick 4K
  await openDialog('split');
  await clickSel('#modalRoot [data-act="detect"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .part').length === 3`, 8000);
  const s0 = { size: await dlgSize(), note: await dlgNote() };
  await clickByText('#modalRoot [aria-label="Size"] .seg__item', '4K');
  await sleep(80);
  const s1 = { size: await dlgSize(), note: await dlgNote(), stored: await storedSize() };
  check('15.2 Split opens on the 2K picked in the Generate dialog ("4 calls, about $0.28"); picking 4K reads "4 calls, about $0.54" and is stored',
    s0.size === '2K' && s0.note === '4 calls, about $0.28.' && s1.size === '4K' && s1.note === '4 calls, about $0.54.' && s1.stored === '4K', J({ opened: s0, picked: s1 }), '2K / 4 calls $0.28; then 4K / 4 calls $0.54; stored "4K"');
  await b.key('Escape');
  await sleep(250);

  // ---- Rebuild: carries 4K over, has the Size control and its own price line; pick 2K and rebuild
  await openDialog('rebuild', 500);
  const r0 = { size: await dlgSize(), note: await dlgNote() };
  await clickByText('#modalRoot [aria-label="Size"] .seg__item', '2K');
  await sleep(80);
  const r1 = { size: await dlgSize(), note: await dlgNote(), stored: await storedSize() };
  check('15.3 Rebuild opens on the 4K picked in the Split dialog ("1 call, about $0.14"); picking 2K reads "about $0.07" and is stored',
    r0.size === '4K' && r0.note === '1 call, about $0.14. The result opens as a new picture.' && r1.size === '2K' && r1.note === '1 call, about $0.07. The result opens as a new picture.' && r1.stored === '2K',
    J({ opened: r0, picked: r1 }), '4K / $0.14; then 2K / $0.07; stored "2K"');
  await shot('32-dialog-rebuild-size-2k');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .ba img').length === 2`, 15000);
  const reb = (await fakeCalls()).filter((c) => c.purpose === 'rebuild');
  check('15.4 the Rebuild request my fake received says size 2K and was billed at the 2K price (the edit in main.js passes it on)', reb.length === 1 && reb[0].size === '2K' && near(reb[0].cost, 0.07, 1e-9), J(reb.map((c) => ({ size: c.size, cost: c.cost }))), 'one call, size 2K, 0.07');
  await clickSel('#modalRoot [data-act="close"]');
  await sleep(250);

  // ---- Generate again: still 2K, and the request says 2K
  await openDialog('generate');
  const g0 = await dlgSize();
  await b.type('A small red house under a yellow sun, a green tree on the right');
  await clickByText('#modalRoot [aria-label="Shape"] .seg__item', 'Wide');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`!document.body.classList.contains('has-modal') && window.__nb3.store.layers().length === 1`, 20000);
  await sleep(300);
  await settle();
  const gen = (await fakeCalls()).filter((c) => c.purpose === 'generate');
  check('15.5 Generate opens on 2K again and the request my fake received says size 2K', g0 === '2K' && gen.length === 1 && gen[0].size === '2K' && near(gen[0].cost, 0.07, 1e-9), J({ dialog: g0, requests: gen.map((c) => ({ size: c.size, cost: c.cost })) }), 'dialog 2K, one request, size 2K, 0.07');

  // ---- Split with 2K: every picture call says 2K
  await openDialog('split');
  await clickSel('#modalRoot [data-act="detect"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .part').length === 3`, 8000);
  const s2 = await dlgSize();
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 30000);
  await sleep(300);
  await settle();
  const calls = await fakeCalls();
  const picCalls = calls.filter((c) => c.purpose === 'cutout' || c.purpose === 'plate');
  const st = await state();
  check('15.6 Split opens on 2K and its four picture calls (three cut-outs, the plate) all say size 2K', s2 === '2K' && picCalls.length === 4 && picCalls.every((c) => c.size === '2K' && near(c.cost, 0.07, 1e-9)), J({ dialog: s2, sizes: picCalls.map((c) => c.size) }), 'dialog 2K, four calls, all 2K');
  const total = r6(calls.reduce((a, c) => a + c.cost, 0));
  check('15.6b the spend meter adds the 2K prices: rebuild, generate, the part finder and the four split calls', near(st.spend, total, 1e-6) && (await meterIs(total)), J({ spend: st.spend, billed: total, meter: await spendText() }), 'spend ' + total);

  // ---- a reload keeps it, and ?fresh=1 does not reset it
  await navigate(base + '/?fresh=1&nointro=1');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  await settle();
  await openDialog('generate');
  const f0 = { size: await dlgSize(), note: await dlgNote(), stored: await storedSize() };
  check('15.7 after a reload with ?fresh=1 the Generate dialog still opens on 2K', f0.size === '2K' && f0.stored === '2K' && f0.note === 'One Nano Banana 3 call, about $0.07.', J(f0), '2K, stored "2K", $0.07');
  await b.key('Escape');
  await sleep(250);

  // ---- anything else in storage means the default 1K; the profile is left as it was found
  await E(`localStorage.setItem('nb3.size', '8K')`);
  await openDialog('generate');
  const bad = { size: await dlgSize(), note: await dlgNote() };
  check('15.8 a stored value that is not 1K, 2K or 4K opens the dialog on the default 1K', bad.size === '1K' && bad.note === 'One Nano Banana 3 call, about $0.05.', J(bad), '1K, $0.05');
  await b.key('Escape');
  await sleep(250);
  await E(`localStorage.removeItem('nb3.size')`);
  check('15.9 the profile is left as found (no stored size)', (await storedSize()) === null, String(await storedSize()), 'null');
}

// ---------------------------------------------------------------- 16. the server's own error sentences, through the fake

/** The Split dialog with five parts: the three the fake finds, plus Cloud and Fence typed in. Returns the part names. */
async function openSplitFive() {
  await openDialog('split');
  if ((await E(`document.querySelectorAll('#modalRoot .part').length`)) === 0) {
    await clickSel('#modalRoot [data-act="detect"]');
    await b.waitFor(`document.querySelectorAll('#modalRoot .part').length === 3`, 8000);
  }
  for (const name of ['Cloud', 'Fence']) {
    if ((await partNames()).includes(name)) continue;
    await clickSel('#modalRoot [data-act="add-part"]');
    await sleep(120);
    await b.type(name);
    await sleep(120);
  }
  return partNames();
}

/** Presses "Split into n layers" with these rules in force; returns what the page shows once the run has ended. */
async function splitRun(rules, delay) {
  await setRules(rules);
  await E(`window.__fake.opts.delay = ${delay}`);
  const mark = await E('window.__fake.log.length');
  const before = (await state()).spend; // the spend at the moment of the click: the part finder's own call is not this job's
  // The "Split into" toast lasts 4 s, and the reads below can take longer on a slow machine: it is held as 10.9 holds it and let
  // go after them. One still on screen from an earlier run is taken away first, so that the toast that is read is this run's.
  await E(`(() => { const box = document.getElementById('toasts'); box.querySelectorAll('.toast').forEach((t) => { if (/^Split into /.test(t.textContent)) t.remove(); }); const held = []; const o = new MutationObserver((list) => { for (const r of list) for (const n of r.addedNodes) if (/^Split into /.test(n.textContent)) { n.dispatchEvent(new PointerEvent('pointerenter')); held.push(n); } }); o.observe(box, { childList: true }); window.__release = () => { o.disconnect(); for (const n of held) n.dispatchEvent(new PointerEvent('pointerleave')); }; return true; })()`);
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelector('#modalRoot .progress') || !document.body.classList.contains('has-modal')`, 4000);
  await b.waitFor(`!document.body.classList.contains('has-modal') || !document.querySelector('#modalRoot [data-act="stop"]')`, 30000);
  await sleep(300);
  await E('window.__fake.opts.delay = 0');
  await setRules([]);
  const st = await state();
  const seen = {
    log: (await fakeLog()).slice(mark), st, before, spent: r6(st.spend - before), open: await modalOpen(), errs: await bannerTexts(), rows: await progressRows(),
    acts: await footerActs(), text: await modalText(), toasts: await toasts(),
  };
  await E('window.__release()');
  return seen;
}

const entries = (log) => J(log.map((e) => [e.purpose, e.part, e.status]));
const asked = (log, ...names) => log.filter((e) => names.includes(e.part)).length;

async function s16() {
  await load();
  await E(`localStorage.removeItem('nb3.size')`);
  await generatePicture();
  const one = sig(await layers());
  let spendBase = (await state()).spend;
  const spentSince = async () => r6((await state()).spend - spendBase);

  const names5 = await openSplitFive();
  check('16.0 set-up: the Split dialog holds five parts (three found, two typed in)', J(names5) === J(['Sun', 'House', 'Tree', 'Cloud', 'Fence']), J(names5), '["Sun","House","Tree","Cloud","Fence"]');

  // ---- 16.1 / 16.3: a 401 and a 403 (every call in flight is refused at once): the whole job stops, one sentence
  for (const [code, tag, shotName] of [[401, '16.1', '33-split-401-every-call'], [403, '16.3', null]]) {
    if (code !== 401) await openSplitFive();
    const sentence = SENTENCES[code];
    const r = await splitRun([{ route: '/api/image', status: code, error: sentence, delay: 100 }], 0);
    check(`${tag}a ${code}: two calls went out (the background and the first part alone, the probe of feature H), both answered ${code}; no second try, nothing for House, Tree, Cloud or Fence`, r.log.length === 2 && r.log.every((e) => e.status === code) && asked(r.log, 'House', 'Tree', 'Cloud', 'Fence') === 0, entries(r.log), `2 requests, both ${code}, none for the other four parts`);
    check(`${tag}b ${code}: the dialog stays open and shows the server's sentence once, as its banner`, r.open && J(r.errs) === J([sentence]) && countOf(r.text, sentence) === 1, J({ errs: r.errs, times: countOf(r.text, sentence) }), J([sentence]) + ' once');
    check(`${tag}c ${code}: no part row carries a sentence of its own, and none is left spinning`, r.rows.every((x) => x.err === '') && r.rows.every((x) => x.state !== 'working'), J(r.rows.map((x) => x.name + ': ' + x.word)), 'no .prow__err, no working row');
    check(`${tag}d ${code}: Close and Try again are offered`, J(r.acts) === J(['close', 'retry']), J(r.acts), '["close","retry"]');
    check(`${tag}e ${code}: the picture is untouched, nothing was spent by this job, the busy chip is gone and no toast repeats the sentence`, sig(await layers()) === one && r.spent === 0 && r.st.busy === null && !r.toasts.some((t) => t.includes(sentence)), J({ layers: r.st.n, spentByTheJob: r.spent, busy: r.st.busy, toasts: r.toasts }), 'same layers, job spent 0, busy null, no toast with the sentence');
    if (shotName) await shot(shotName);
    await clickSel('#modalRoot [data-act="retry"]');
    await sleep(250);
    const back = { names: await partNames(), note: await dlgNote(), acts: await footerActs() };
    check(`${tag}f ${code}: Try again returns to the form with the five parts kept and the price line`, J(back.names) === J(names5) && back.note === '6 calls, about $0.30.' && J(back.acts) === J(['cancel', 'submit']), J(back), 'the five parts, "6 calls, about $0.30.", Cancel and Split');
    await clickSel('#modalRoot [data-act="cancel"]');
    await sleep(250);
  }

  // ---- 16.2 a 402 in the middle of the job: the first calls went through and were paid, then the balance ran out
  {
    await openSplitFive();
    const sentence = SENTENCES[402];
    const r = await splitRun([{ route: '/api/image', purpose: 'cutout', part: 'House', status: 402, error: sentence, delay: 150 }], 700);
    check('16.2a 402: the background and Sun (the probe) went through, then House got the 402 while Tree and Cloud were already asked; nothing was asked after it (no Fence, no second try)', r.log.length === 5 && r.log.filter((e) => e.status === 200).length === 4 && r.log.filter((e) => e.status === 402).length === 1 && asked(r.log, 'Fence') === 0 && asked(r.log, 'House') === 1, entries(r.log), '5 requests: 4 answered, House 402, none after it');
    check('16.2b 402: the dialog stays open with the server\'s sentence and "The finished parts were kept." in its banner, once', r.open && r.errs.length === 1 && r.errs[0].startsWith(sentence) && /The finished parts were kept\.$/.test(r.errs[0]) && countOf(r.text, sentence) === 1, J({ errs: r.errs, times: countOf(r.text, sentence) }), J(sentence + ' The finished parts were kept.') + ' once');
    const want = { Sun: 'done', House: 'stopped', Tree: 'done', Cloud: 'done', Fence: 'stopped', Background: 'done' };
    const got = Object.fromEntries(r.rows.map((x) => [x.name, x.state]));
    check('16.2c 402: the rows that finished read Done, House (which got the 402) and Fence (never asked) read Stopped, and no row has a sentence', J(got) === J(want) && r.rows.every((x) => x.err === ''), J(r.rows.map((x) => x.name + ': ' + x.word)), J(want));
    check('16.2d 402: the list stays with Close and "Try the failed parts again" (feature I, U2\'s dialog)', J(r.acts) === J(['close', 'retry-failed']), J(r.acts), '["close","retry-failed"]');
    const layerNames402 = await E('window.__nb3.store.layers().map((l) => l.name)');
    check('16.2e 402: the paid work is kept: the background and the three cut-outs that finished are in the document (it was thrown away before), the four billed calls are on the spend meter, the busy chip is gone, no toast repeats the sentence', J([...layerNames402].sort()) === J(['Background', 'Cloud', 'Sun', 'Tree']) && near(r.spent, 0.2, 1e-6) && (await meterIs(r6(r.before + 0.2))) && r.st.busy === null && !r.toasts.some((t) => t.includes(sentence)), J({ layers: layerNames402, spentByTheJob: r.spent, meter: await spendText(), busy: r.st.busy, toasts: r.toasts }), 'Background, Cloud, Sun, Tree in the document; job spent 0.20 (4 x 0.05)');
    await shot('34-split-402-mid-job');
    await clickSel('#modalRoot [data-act="close"]');
    await sleep(250);
    await b.key('z', { ctrl: true });
    await sleep(300);
    await settle();
    check('16.2f 402: Ctrl+Z brings the single picture back', sig(await layers()) === one, String((await layers()).length) + ' layers', 'the one layer, as before');
    spendBase = (await state()).spend;
  }

  // ---- 16.4 / 16.5: one part gets a 429 or a 502 (both tries): only that part fails
  for (const [code, part, tag, shotName] of [[429, 'House', '16.4', '35-split-429-one-part'], [502, 'Tree', '16.5', '36-split-502-one-part']]) {
    await openSplitFive();
    const sentence = SENTENCES[code];
    const r = await splitRun([{ route: '/api/image', purpose: 'cutout', part, status: code, error: sentence, delay: 100 }], 300);
    check(`${tag}a ${code} on ${part}: ${part} was asked twice (both ${code}), the other four parts and the background once each`, r.log.length === 7 && asked(r.log, part) === 2 && r.log.filter((e) => e.part === part).every((e) => e.status === code) && r.log.filter((e) => e.part !== part).every((e) => e.status === 200), entries(r.log), '7 requests, two for ' + part);
    const row = r.rows.find((x) => x.name === part);
    const others = r.rows.filter((x) => x.name !== part);
    check(`${tag}b ${code} on ${part}: its row reads Failed with the server's sentence; the other four parts and the Background read Done`, Boolean(row) && row.state === 'failed' && row.err === sentence && others.length === 5 && others.every((x) => x.state === 'done' && x.err === ''), J(r.rows), part + ' failed with ' + J(sentence));
    check(`${tag}c ${code} on ${part}: the split went through (no banner), the list stays with Close and "Try the failed parts again" (feature I replaced CONTRACT 7.2's Close only)`, r.open && r.errs.length === 0 && J(r.acts) === J(['close', 'retry-failed']), J({ errs: r.errs, acts: r.acts }), 'no banner, ["close","retry-failed"]');
    const layerNames = await E('window.__nb3.store.layers().map((l) => l.name)');
    const billed = r6(5 * 0.05);
    check(`${tag}d ${code} on ${part}: the deck is the background and the four other parts, the toast and the meter show what was billed`, layerNames.length === 5 && !layerNames.includes(part) && r.toasts.some((t) => /^Split into 5 layers · \$/.test(t)) && near(r.spent, billed, 1e-6) && (await meterIs(r6(r.before + billed))), J({ layers: layerNames, toasts: r.toasts, spentByTheJob: r.spent }), '5 layers without ' + part + ', job spent 0.25');
    await shot(shotName);
    await clickSel('#modalRoot [data-act="close"]');
    await sleep(250);
    await b.key('z', { ctrl: true });
    await sleep(300);
    await settle();
    check(`${tag}e ${code} on ${part}: Ctrl+Z brings the single picture back`, sig(await layers()) === one, String((await layers()).length) + ' layers', 'the one layer, as before');
    spendBase = (await state()).spend;
  }

  // ---- 16.6 every part fails with a 502: the whole split is rejected, each row keeps its own sentence, Try again works
  {
    await openSplitFive();
    const sentence = SENTENCES[502];
    const all = 'Nano Banana 3 could not cut the parts out. Try again, or describe them differently.';
    const r = await splitRun([{ route: '/api/image', purpose: 'cutout', status: 502, error: sentence, delay: 100 }], 0);
    check('16.6a 502 on every part: the background once, each of the five parts twice (11 requests), all the cut-outs answered 502', r.log.length === 11 && r.log.filter((e) => e.status === 502).length === 10 && r.log.filter((e) => e.purpose === 'plate').length === 1, entries(r.log), '11 requests: plate 200, ten cut-outs 502');
    const parts = r.rows.filter((x) => x.name !== 'Background');
    check('16.6b 502 on every part: the dialog shows "could not cut the parts out" once as its banner; each part row reads Failed with the server\'s sentence; the Background reads Done', r.open && J(r.errs) === J([all]) && parts.length === 5 && parts.every((x) => x.state === 'failed' && x.err === sentence) && r.rows.find((x) => x.name === 'Background').state === 'done', J({ errs: r.errs, rows: r.rows.map((x) => x.name + ': ' + x.word + (x.err ? ' (' + x.err.slice(0, 30) + '...)' : '')) }), 'one banner, five failed rows with the sentence');
    check('16.6c 502 on every part: Close and Try again are offered, the picture is untouched, the one billed call (the background) is on the meter', J(r.acts) === J(['close', 'retry']) && sig(await layers()) === one && near(r.spent, 0.05, 1e-6) && r.st.busy === null, J({ acts: r.acts, layers: r.st.n, spentByTheJob: r.spent }), '["close","retry"], same layers, job spent 0.05');
    await shot('37-split-502-every-part');
    await clickSel('#modalRoot [data-act="retry"]');
    await sleep(250);
    const back = { names: await partNames(), note: await dlgNote() };
    check('16.6d 502 on every part: Try again returns to the form with the five parts kept', J(back.names) === J(names5) && back.note === '6 calls, about $0.30.', J(back), 'five parts, "6 calls, about $0.30."');
    const ok = await splitRun([], 0);
    check('16.6e and with the fault gone the same form splits: the dialog closes, six layers (background and five parts), the toast says so', !ok.open && ok.st.n === 6 && ok.toasts.some((t) => /^Split into 6 layers · \$/.test(t)), J({ open: ok.open, layers: ok.st.n, toasts: ok.toasts }), 'closed, 6 layers, "Split into 6 layers · $0.30"');
    await b.key('z', { ctrl: true });
    await sleep(300);
    await settle();
    spendBase = (await state()).spend;
  }

  // ---- 16.7 the part finder fails: its sentence sits in the dialog, the parts are kept
  {
    await openSplitFive();
    await setRules([{ route: '/api/detect', status: 502, error: SENTENCES.detect502, delay: 50 }]);
    await clickSel('#modalRoot [data-act="detect"]');
    await b.waitFor(`document.querySelector('#modalRoot .dlg-info .msg--error')`, 6000);
    await sleep(150);
    const errs = await bannerTexts();
    const findOn = !(await E(offScript('#modalRoot [data-act="detect"]')));
    check('16.7 "Find the parts for me" answered 502: its sentence shows once in the dialog, the five parts are kept, the button works again', J(errs) === J([SENTENCES.detect502]) && J(await partNames()) === J(names5) && findOn, J({ errs, names: await partNames(), findOn }), J([SENTENCES.detect502]) + ', five parts, button on');
    await setRules([]);
    await b.key('Escape');
    await sleep(250);
  }

  // ---- 16.8 Generate fails: the dialog stays open with the sentence; a new failure replaces it; then it works
  {
    const before = { layers: sig(await layers()), name: (await state()).name };
    await setRules([{ route: '/api/image', purpose: 'generate', status: 402, error: SENTENCES[402], delay: 100 }]);
    await openDialog('generate');
    const had = await E(`document.querySelector('#modalRoot textarea').value`);
    if (!had) await b.type('A small red house under a yellow sun, a green tree on the right');
    const typed = await E(`document.querySelector('#modalRoot textarea').value`);
    await clickSel('#modalRoot [data-act="submit"]');
    await b.waitFor(`document.querySelector('#modalRoot .msg--error')`, 8000);
    await sleep(200);
    const g = { open: await modalOpen(), errs: await bannerTexts(), prompt: await E(`document.querySelector('#modalRoot textarea').value`), goOff: await E(offScript('#modalRoot [data-act="submit"]')), note: await dlgNote(), st: await state(), toasts: await toasts() };
    check('16.8a Generate answered 402: the dialog stays open with the sentence once in its banner, the prompt is kept and the button is ready again', g.open && J(g.errs) === J([SENTENCES[402]]) && g.prompt === typed && g.goOff === false && g.note === 'One Nano Banana 3 call, about $0.05.', J({ errs: g.errs, prompt: g.prompt.slice(0, 30), goOff: g.goOff, note: g.note }), 'open, one banner ' + J(SENTENCES[402]) + ', prompt kept, button on');
    check('16.8b Generate answered 402: the picture is untouched, the busy chip is gone, nothing was spent, no toast repeats the sentence', sig(await layers()) === before.layers && g.st.name === before.name && g.st.busy === null && (await spentSince()) === 0 && !g.toasts.some((t) => t.includes(SENTENCES[402])), J({ same: sig(await layers()) === before.layers, busy: g.st.busy, spent: await spentSince(), toasts: g.toasts }), 'same picture, busy null, spent 0, no toast');
    await shot('38-generate-402');
    for (const code of [401, 429, 502]) {
      await setRules([{ route: '/api/image', purpose: 'generate', status: code, error: SENTENCES[code], delay: 50 }]);
      await clickSel('#modalRoot [data-act="submit"]');
      await b.waitFor(`document.querySelector('#modalRoot .msg--error') && document.querySelector('#modalRoot .msg--error').textContent.trim() === ${J(SENTENCES[code])}`, 8000);
      const errs = await bannerTexts();
      check(`16.8c Generate answered ${code}: the banner now holds that sentence, replacing the last one (never two at once)`, J(errs) === J([SENTENCES[code]]) && (await modalOpen()), J(errs), J([SENTENCES[code]]));
    }
    await setRules([]);
    await clickSel('#modalRoot [data-act="submit"]');
    await b.waitFor(`!document.body.classList.contains('has-modal')`, 20000);
    await sleep(400);
    await settle();
    const done = await state();
    check('16.8d with the fault gone the same dialog generates: it closes and a new one-layer picture is open', done.n === 1 && !(await modalOpen()), J({ layers: done.n }), 'closed, one layer');
    spendBase = (await state()).spend;
  }

  // ---- 16.9 Rebuild fails: the dialog stays open on its form with the sentence; a new failure replaces it; then it works
  {
    const before = sig(await layers());
    await setRules([{ route: '/api/image', purpose: 'rebuild', status: 429, error: SENTENCES[429], delay: 100 }]);
    await openDialog('rebuild', 500);
    await clickSel('#modalRoot [data-act="submit"]');
    await b.waitFor(`document.querySelector('#modalRoot .msg--error')`, 8000);
    await sleep(200);
    const rb = { open: await modalOpen(), errs: await bannerTexts(), form: await E(`Boolean(document.querySelector('#modalRoot [data-act="submit"]')) && !document.querySelector('#modalRoot .ba')`), size: await dlgSize(), note: await dlgNote(), goOff: await E(offScript('#modalRoot [data-act="submit"]')), st: await state(), toasts: await toasts() };
    check('16.9a Rebuild answered 429: the dialog stays open on its form with the sentence once in its banner, the size and price line are still there, the button is ready again', rb.open && rb.form && J(rb.errs) === J([SENTENCES[429]]) && rb.size === '1K' && rb.note === '1 call, about $0.05. The result opens as a new picture.' && rb.goOff === false, J({ errs: rb.errs, form: rb.form, size: rb.size, note: rb.note, goOff: rb.goOff }), 'open, form, one banner ' + J(SENTENCES[429]) + ', 1K, $0.05, button on');
    check('16.9b Rebuild answered 429: the picture is untouched, the busy chip is gone, nothing was spent, no toast repeats the sentence', sig(await layers()) === before && rb.st.busy === null && (await spentSince()) === 0 && !rb.toasts.some((t) => t.includes(SENTENCES[429])), J({ busy: rb.st.busy, spent: await spentSince(), toasts: rb.toasts }), 'same picture, busy null, spent 0, no toast');
    await shot('39-rebuild-429');
    await setRules([{ route: '/api/image', purpose: 'rebuild', status: 502, error: SENTENCES[502], delay: 50 }]);
    await clickSel('#modalRoot [data-act="submit"]');
    await b.waitFor(`document.querySelector('#modalRoot .msg--error') && document.querySelector('#modalRoot .msg--error').textContent.trim() === ${J(SENTENCES[502])}`, 8000);
    check('16.9c Rebuild answered 502: the banner holds that sentence, replacing the last one (never two at once)', J(await bannerTexts()) === J([SENTENCES[502]]) && (await modalOpen()), J(await bannerTexts()), J([SENTENCES[502]]));
    await setRules([]);
    await clickSel('#modalRoot [data-act="submit"]');
    await b.waitFor(`document.querySelectorAll('#modalRoot .ba img').length === 2`, 15000);
    const caps = await E(`[...document.querySelectorAll('#modalRoot .ba__cap')].map((c) => c.textContent)`);
    check('16.9d with the fault gone the same dialog rebuilds: Before and After are shown', J(caps) === J(['Before', 'After']), J(caps), '["Before","After"]');
    await clickSel('#modalRoot [data-act="close"]');
    await sleep(250);
  }
}


// ---------------------------------------------------------------- 17. the key (docs/KEY.md), 18. the samples (docs/SAMPLES.md)

const KEY_GOOD = 'sk-or-v1-' + 'abcdef0123456789'.repeat(3);
const storedKey = () => E(`localStorage.getItem('nb3.openrouterKey')`);
const capsNow = () => NB('({ ...store.state.caps })');
const keyBtnPrimary = () => E(`document.querySelector('#topbar [data-act="key"]').classList.contains('btn--primary')`);
const paidOff = () => E(`['generate', 'split', 'rebuild'].map((a) => { const e = document.querySelector('#topbar [data-act="' + a + '"]'); return Boolean(e.disabled || e.getAttribute('aria-disabled') === 'true'); })`);
const bannerNow = () => E(`(() => { const m = document.querySelector('#modalRoot .msg'); return m ? m.textContent.trim() : null; })()`);
const SPORT = 4585; // the static test server of 17.8
const KEY_TIP = 'Add your OpenRouter key first: the Key button in the top bar.';
const CAP_KEYS = J(['browserKey', 'openrouter', 'previous']);
const capKeys = (caps) => J(Object.keys(caps).sort());

async function s17() {
  // These pages hold no made-up key: only what is really stored in this browser counts.
  const hook = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__fake.opts.statusKey = 'none';` });
  try {
    await load();
    await E(`localStorage.removeItem('nb3.openrouterKey')`);
    await load();
    const caps0 = await capsNow();
    const off0 = await paidOff();
    const tips0 = await E(`['generate', 'split', 'rebuild'].map((a) => document.querySelector('#topbar [data-act="' + a + '"]').dataset.tip || null)`);
    check('17.0 a fresh start with no key anywhere: caps.openrouter false, Generate, Split and Rebuild off with the new tip, the Key button primary',
      capKeys(caps0) === CAP_KEYS && caps0.openrouter === false && caps0.browserKey === false && off0.every(Boolean) && tips0.every((t) => t === KEY_TIP) && (await keyBtnPrimary()),
      J({ caps0, off0, tips0 }), 'caps ' + CAP_KEYS + ', openrouter and browserKey false, three buttons off, tip "' + KEY_TIP + '", Key primary');
    await shot('40-key-fresh');

    await clickSel('#topbar [data-act="key"]');
    await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
    await sleep(200);
    const title = await E(`document.querySelector('#modalRoot .modal__title').textContent`);
    const focusType = await E(`document.activeElement && document.activeElement.type`);
    check('17.1 the Key button opens the dialog "OpenRouter key" with the focus in the password field', title === 'OpenRouter key' && focusType === 'password', J({ title, focusType }), 'OpenRouter key, password');
    await shot('41-key-dialog');
    await b.type('not a key');
    await b.key('Enter');
    await sleep(250);
    check('17.2 a malformed key is refused with the sentence, nothing is stored, the dialog stays open',
      (await bannerNow()) === 'That OpenRouter key does not look right. Paste it again.' && (await storedKey()) === null && (await modalOpen()) === true && (await capsNow()).openrouter === false,
      J({ banner: await bannerNow(), stored: await storedKey() }), 'the sentence, nothing stored');
    await b.key('a', { ctrl: true });
    await b.type(KEY_GOOD);
    await b.key('Enter');
    await b.waitFor(`!document.body.classList.contains('has-modal')`, 4000);
    await sleep(300);
    const caps1 = await capsNow();
    const off1 = await paidOff();
    check('17.3 a well-formed key through the dialog: stored in localStorage, caps.openrouter and browserKey true, the three buttons on, the Key button plain, a toast says so',
      (await storedKey()) === KEY_GOOD && capKeys(caps1) === CAP_KEYS && caps1.openrouter === true && caps1.browserKey === true && off1.every((x) => !x) && !(await keyBtnPrimary()) && (await toasts()).includes('Key saved in this browser.'),
      J({ caps1, off1, toasts: await toasts() }), 'stored, caps ' + CAP_KEYS + ' with openrouter and browserKey true, buttons on, Key plain, toast "Key saved in this browser."');

    // the fake of OpenRouter sees the key of a Generate
    const mark = await E('window.__fake.log.length');
    await clickSel('#topbar [data-act="generate"]');
    await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
    await sleep(200);
    await b.type('A small red house under a yellow sun');
    await clickSel('#modalRoot [data-act="submit"]');
    await b.waitFor(`!document.body.classList.contains('has-modal')`, 20000);
    const seen = await E(`window.__fake.log.slice(${mark}).map((e) => ({ url: e.url, route: e.route, keyHeader: e.keyHeader }))`);
    check('17.4 a Generate goes to openrouter.ai with exactly the saved key in its Authorization header', seen.length === 1 && seen[0].url === 'https://openrouter.ai/api/v1/images' && seen[0].route === '/api/image' && seen[0].keyHeader === KEY_GOOD, J(seen), 'one picture request to https://openrouter.ai/api/v1/images carrying the key');

    await navigate(base + '/?fresh=1&nointro=1');
    await b.waitFor('document.body.dataset.ready === "1"', 20000);
    await sleep(500);
    const caps2 = await capsNow();
    const off2 = await paidOff();
    check('17.5 after a reload the key is still there: caps.openrouter true, Generate on, the Key button plain', (await storedKey()) === KEY_GOOD && caps2.openrouter === true && caps2.browserKey === true && !off2[0] && !(await keyBtnPrimary()), J({ caps2, off2 }), 'key kept, caps true, Generate on');

    await clickSel('#topbar [data-act="key"]');
    await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
    await sleep(200);
    const savedLine = await E(`(document.querySelector('#modalRoot .keystored__text') || {}).textContent || null`);
    await clickSel('#modalRoot [data-act="forget"]');
    await sleep(300);
    const caps3 = await capsNow();
    const off3 = await paidOff();
    check('17.6 Forget the key: the masked key was shown, then localStorage is empty, caps.openrouter false, Generate off again, the Key button primary',
      savedLine === 'Saved key: sk-or-v1-…' + KEY_GOOD.slice(-4) && (await storedKey()) === null && caps3.openrouter === false && caps3.browserKey === false && off3.every(Boolean) && (await keyBtnPrimary()) && (await toasts()).includes('Key removed from this browser.'),
      J({ savedLine, caps3, off3, toasts: await toasts() }), 'masked line, nothing stored, caps false, buttons off, Key primary, toast');
    await b.key('Escape');
    await sleep(200);

    // checkKey with no key anywhere: nothing is asked upstream, and the no-key sentence comes back
    const r = await NB(`actions.checkKey().then(() => 'resolved', (e) => e.message)`);
    check('17.7 checkKey with no key rejects with the no-key sentence (no upstream call)', r === 'No OpenRouter key. Add yours with the Key button in the top bar.', J(r), 'No OpenRouter key. Add yours with the Key button in the top bar.');
    await E(`localStorage.removeItem('nb3.openrouterKey')`);
  } finally {
    await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: hook.identifier });
  }

  // the same app from the static test server (there is no /api/* there, and the page asks for none)
  const st = spawn(process.execPath, ['build/tools/static.mjs', String(SPORT)], { cwd: ROOT, windowsHide: true, stdio: 'ignore' });
  try {
    let up = false;
    for (let i = 0; i < 60 && !up; i++) {
      try { up = (await fetch('http://127.0.0.1:' + SPORT + '/index.html')).ok; } catch { await sleep(100); }
    }
    check('17.8 the static test server started', up, String(up), 'true');
    const hook2 = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__fake.opts.statusKey = false;` });
    try {
      await navigate('http://127.0.0.1:' + SPORT + '/?fresh=1&nointro=1');
      await b.waitFor('document.body.dataset.ready === "1"', 20000);
      await sleep(600);
      const capsD = await capsNow();
      const errToasts = await E(`[...document.querySelectorAll('#toasts .toast--error')].map((t) => t.textContent)`);
      check('17.9 opened from a static host the studio boots with no key: openrouter false, no error toast, the Key button primary',
        capKeys(capsD) === CAP_KEYS && capsD.openrouter === false && errToasts.length === 0 && (await keyBtnPrimary()), J({ capsD, errToasts }), 'caps ' + CAP_KEYS + ', openrouter false, no error toast, Key primary');
      await shot('42-no-server-mode');
      await clickSel('#topbar [data-act="key"]');
      await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
      await sleep(200);
      const intro = await E(`document.querySelector('#modalRoot .dlg-intro').textContent`);
      check('17.10 and its key dialog says the key goes straight to openrouter.ai', intro === 'For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.', J(intro), 'the no-server line');
      await b.key('Escape');
      await sleep(200);
    } finally {
      await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: hook2.identifier });
    }
  } finally {
    try { st.kill(); } catch { /* gone */ }
  }
  await sleep(300); // a late console line of the static page is counted in this section
  await navigate(base + '/?fresh=1&nointro=1');
}

async function s18() {
  await load();
  // the top bar's Open menu, then the dialog, then the card of the demo
  await clickSel('#topbar [data-act="open-menu"]');
  await sleep(200);
  const items = await E(`[...document.querySelectorAll('#popRoot .pop [role="menuitem"]')].map((e) => e.textContent.trim())`);
  check('18.1 the chevron beside Open opens a menu with "Open a file…" and "Samples…"', items.length === 2 && items[0].startsWith('Open a file…') && items[1] === 'Samples…', J(items), 'two items');
  await menuClick('Samples…');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(300);
  const title = await E(`document.querySelector('#modalRoot .modal__title').textContent`);
  const ids = await NB('actions.listSamples().map((s) => s.id)');
  const cards = await E(`[...document.querySelectorAll('#modalRoot [data-sample]')].map((c) => c.dataset.sample)`);
  check('18.2 "Samples…" opens the Samples dialog with one card for every sample listed', title === 'Samples' && J(cards) === J(ids) && ids.length >= 4, J({ title, ids, cards }), 'Samples, a card per id, at least 4');
  await shot('43-samples-dialog');
  await NB(`store.setDoc(null)`);
  await clickSel('#modalRoot [data-sample="paper-theatre"]');
  await b.waitFor(`window.__nb3.store.state.doc !== null && !document.body.classList.contains('has-modal')`, 15000);
  await sleep(500);
  const n13 = await NB('store.layers().length');
  check('18.3 the card "paper-theatre" puts a 13-layer document on the table and closes the dialog', n13 === 13, String(n13), '13');
  // every sample, by the same action the cards call
  const results = [];
  for (const id of ids) {
    await NB(`store.setDoc(null)`);
    const r = await b.eval(`(async () => { const { store, actions } = window.__nb3; document.querySelectorAll('#toasts .toast').forEach((t) => t.remove());
      await actions.openSample(${J(id)}); const errs = [...document.querySelectorAll('#toasts .toast--error')].map((t) => t.textContent);
      return { id: ${J(id)}, layers: store.layers().length, name: store.state.doc ? store.state.doc.name : null, errs }; })()`);
    results.push(r);
    await sleep(150);
  }
  say('     samples opened: ' + results.map((r) => r.id + '=' + r.layers).join(', '));
  check('18.4 every sample listed opens with at least one layer and no error toast', results.length === ids.length && results.every((r) => r.layers >= 1 && r.errs.length === 0), J(results), 'each id: layers >= 1, no error toast');
}

// ---------------------------------------------------------------- 19. FIX-A2: a malformed stored key, a sample opened while a job runs

async function s19() {
  const hook = await b.send('Page.addScriptToEvaluateOnNewDocument', { source: `window.__fake.opts.statusKey = 'none';` });
  try {
    // A9: a value written straight into localStorage that is not a key must not enable the paid buttons
    await load();
    await E(`localStorage.setItem('nb3.openrouterKey', 'has a space inside the key 123456')`);
    await load();
    const capsBad = await capsNow();
    const offBad = await paidOff();
    check('19.1 a malformed value in localStorage["nb3.openrouterKey"] before boot: browserKey and openrouter false, Generate, Split and Rebuild stay off, the Key button primary',
      capsBad.browserKey === false && capsBad.openrouter === false && offBad.every(Boolean) && (await keyBtnPrimary()), J({ capsBad, offBad }), 'both false, three buttons off, Key primary');

    // A8: with a well-formed key, start a slow faked Generate and try to open a sample: the document stays as it is
    await E(`localStorage.setItem('nb3.openrouterKey', ${J(KEY_GOOD)})`);
    await load();
    await NB('actions.loadDemo()');
    await b.waitFor(`window.__nb3.store.state.doc !== null && window.__nb3.store.state.busy === null`, 15000);
    // the demo opens up, and on a slow machine its frames hold back every read below for longer than the Generate is held
    await b.waitFor('!window.__nb3.stage.rig.busy', 60000);
    await settle();
    const before = await NB('({ name: store.state.doc.name, n: store.layers().length })');
    await E('window.__fake.opts.delay = 2500');
    await E(`window.__nb3.actions.generate({ prompt: 'a slow lighthouse' }).catch(() => {}); 1`);
    await b.waitFor(`window.__nb3.store.state.busy !== null`, 4000);
    await E(`document.querySelectorAll('#toasts .toast').forEach((t) => t.remove()); 1`);
    await NB(`actions.openSample('lighthouse-layers')`);
    await sleep(300);
    const during = await NB('({ name: store.state.doc.name, n: store.layers().length, busy: store.state.busy && store.state.busy.label })');
    const toasts = await E(`[...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent.trim() + '|' + (t.className.match(/toast--(\\w+)/) || [])[1])`);
    check('19.2 openSample while a Generate runs changes nothing and toasts "Wait for the running job to finish." (info)',
      during.name === before.name && during.n === before.n && during.busy === 'Generating the picture…' && toasts.some((t) => t.startsWith('Wait for the running job to finish.')),
      J({ before, during, toasts }), 'same document, the busy chip still Generating, one info toast');
    await NB('actions.showSamples()');
    await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
    const cardsOff = await E(`[...document.querySelectorAll('#modalRoot [data-sample]')].map((c) => c.getAttribute('aria-disabled'))`);
    await clickSel('#modalRoot [data-sample="lighthouse-layers"]');
    await sleep(300);
    const after = await NB('({ name: store.state.doc.name, n: store.layers().length })');
    const listed = await NB('actions.listSamples().length');
    check('19.3 while the job runs every Samples card is disabled and a click on one opens nothing',
      cardsOff.length === listed && cardsOff.every((v) => v === 'true') && after.name === before.name && after.n === before.n, J({ cardsOff, after }), 'one card per listed sample, all aria-disabled, document unchanged');
    await b.key('Escape');
    await b.waitFor(`window.__nb3.store.state.busy === null`, 20000);
    await E('window.__fake.opts.delay = 0');
    await sleep(300);
  } finally {
    await E(`localStorage.removeItem('nb3.openrouterKey'); 1`).catch(() => {});
    await b.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: hook.identifier });
  }
}

// ---------------------------------------------------------------- 20. L2: Stop (feature F) and the Rebuild words (feature C)

/** Calls an action with an AbortController that aborts after `after` ms; returns what came back and how long it took. */
const stoppable = (call, after) => E(`(async () => {
  const { actions } = window.__nb3;
  const ctl = new AbortController();
  const t0 = performance.now();
  setTimeout(() => ctl.abort(), ${after});
  try { await ${call}; return { ok: true, ms: performance.now() - t0 }; }
  catch (e) { return { ok: false, message: e.message, status: e.status === undefined ? null : e.status, ms: performance.now() - t0 }; }
})()`);

async function s20() {
  await load();
  await generatePicture();
  await settle();
  const STOP_TOAST = 'Stopped. The call that was running may still be charged.';
  const one = sig(await layers());
  const nameBefore = (await state()).name;
  const countBefore = (await fakeLog()).length;

  // an already-aborted signal: nothing is sent
  const dead = await E(`(async () => { const { actions } = window.__nb3; const ctl = new AbortController(); ctl.abort(); try { await actions.generate({ prompt: 'a lighthouse', aspect: '1:1', size: '1K', signal: ctl.signal }); return { ok: true }; } catch (e) { return { ok: false, message: e.message, status: e.status === undefined ? null : e.status }; } })()`);
  check('20.1 Generate with an already-aborted signal rejects "Stopped." (no status) and sends nothing', dead.ok === false && dead.message === 'Stopped.' && dead.status === null && (await fakeLog()).length === countBefore, J({ dead, sent: (await fakeLog()).length - countBefore }), 'Stopped., status null, 0 requests');

  // Stop during a slow Generate
  await E('window.__fake.opts.delay = 1500');
  const spend0 = (await state()).spend;
  const g = await stoppable(`actions.generate({ prompt: 'a lighthouse at dusk', aspect: '1:1', size: '1K', signal: ctl.signal })`, 200);
  const stG = await state();
  const tG = await toasts();
  check('20.2 Stop during a slow Generate: it rejects "Stopped." (no status) at once, not after the slow answer', g.ok === false && g.message === 'Stopped.' && g.status === null && g.ms < 1200, J(g), 'Stopped., status null, well under 1500 ms');
  check('20.3 Stop during Generate: the busy chip is gone, the picture and its name are unchanged, nothing was added to the spend', stG.busy === null && sig(await layers()) === one && stG.name === nameBefore && stG.spend === spend0, J({ busy: stG.busy, same: sig(await layers()) === one, name: stG.name, spend: stG.spend - spend0 }), 'busy null, same picture, spend unchanged');
  check('20.4 Stop during Generate: the toast is the plain "Stopped." sentence, not a red error', tG.includes(STOP_TOAST) && (await E(`[...document.querySelectorAll('#toasts .toast')].every((t) => !t.classList.contains('toast--error') || !t.textContent.includes('Stopped'))`)), J(tG), J(STOP_TOAST));
  await E('window.__fake.opts.delay = 0');
  await sleep(1600); // let the fake finish the call it was holding, as a real server would
  check('20.5 after the held call finished, the document is still the old picture (the late answer is not opened)', sig(await layers()) === one && (await state()).name === nameBefore, J({ name: (await state()).name }), 'same picture');

  // Stop during a slow Rebuild
  await E('window.__fake.opts.delay = 1500');
  const spend1 = (await state()).spend;
  const r = await stoppable(`actions.rebuild({ extra: '', size: '1K', signal: ctl.signal })`, 200);
  const stR = await state();
  const tR = await toasts();
  check('20.6 Stop during a slow Rebuild: it rejects "Stopped." (no status) at once; the busy chip is gone; the document and the spend are unchanged', r.ok === false && r.message === 'Stopped.' && r.status === null && r.ms < 1200 && stR.busy === null && sig(await layers()) === one && stR.spend === spend1, J({ r, busy: stR.busy, spend: stR.spend - spend1 }), 'Stopped., busy null, same picture, spend unchanged');
  check('20.7 Stop during Rebuild: the toast is the plain "Stopped." sentence', tR.includes(STOP_TOAST), J(tR), J(STOP_TOAST));
  await E('window.__fake.opts.delay = 0');
  await sleep(1600);

  // feature C through the real action: the body posted by Rebuild
  const mark = (await E('window.__fake.calls.length'));
  await E(`window.__nb3.actions.rebuild({ extra: 'make it evening', size: '1K' })`);
  const rcall = (await E('window.__fake.calls')).slice(mark).find((c) => c.purpose === 'rebuild');
  const pr = (rcall && rcall.promptFull) || '';
  check('20.8 Rebuild without any change: the prompt is the two fixed lines and the wish ("Edit this picture." first, "Also: make it evening" last, no sheet lines)', pr.startsWith('Edit this picture.') && pr.endsWith('\nAlso: make it evening') && pr.split('\n').length === 3 && !/Parts (placed|added|taken|made)/.test(pr), pr.replace(/\n/g, ' | ').slice(0, 300), '3 lines');
}

// ---------------------------------------------------------------- 21. L3: the way back (G), retry of failed parts (I), "added" layers (K), Stop through the dialogs (F)

const layerPics = () => NB(`store.layers().map((l) => { const t = (l.src && l.src.dataURL) || ''; let h = 0; for (let i = 0; i < t.length; i += 7) h = (h * 31 + t.charCodeAt(i)) | 0; return { id: l.id, name: l.name, pic: t.length + ':' + h }; })`);
const panelNames = () => E(`[...document.querySelectorAll('#layersPanel .lrow')].map((r) => (r.querySelector('.lrow__name') || r.querySelector('.lrow__rename') || {}).textContent)`);
const backState = () => E(`(() => { const e = document.querySelector('#topbar [data-act="bring-back"]'); if (!e) return { exists: false }; const r = e.getBoundingClientRect(); return { exists: true, hidden: e.hidden || getComputedStyle(e).display === 'none' || r.width === 0 }; })()`);

/** Opens Split, finds Sun, House and Tree, runs it with these rules; returns what splitRun returns. */
async function splitThree(rules, delay = 0) {
  await openDialog('split');
  await clickSel('#modalRoot [data-act="detect"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .part').length === 3`, 8000);
  return splitRun(rules, delay);
}

async function s21() {
  const STOP_TOAST = 'Stopped. The call that was running may still be charged.';
  // ---------------- G: the way back
  await load();
  await generatePicture();
  const demoName = await NB('store.state.caps.previous');
  const r0 = await splitThree([], 0);
  await sleep(200);
  check('21.0 set-up: the split made four layers (Background, Tree, House, Sun)', !r0.open && r0.st.n === 4, J({ open: r0.open, n: r0.st.n }), 'closed, 4 layers');
  await clickRow('House', '.lrow__name');
  for (let i = 0; i < 3; i++) { await b.key('ArrowRight', { shift: true }); await sleep(40); }
  await sleep(150);
  const layered = sig(await layers());
  const layeredName = (await state()).name;
  const gBefore = await backState();
  check('21.1 G: after Generate over the demo the saved picture is the demo (caps.previous is its name) and the way-back button is shown', typeof demoName === 'string' && demoName.length > 0 && gBefore.exists && !gBefore.hidden, J({ demoName, button: gBefore }), 'caps.previous a name, button shown');
  await openDialog('rebuild', 500);
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .ba img').length === 2`, 15000);
  await clickSel('#modalRoot [data-act="open-result"]');
  await sleep(500);
  await settle();
  const rebuiltName = (await state()).name;
  await sleep(6000); // the toast with the bring-back action is gone by now
  const noToast = !(await E(`Boolean(document.querySelector('#toasts .toast__action'))`));
  const prevName = await NB('store.state.caps.previous');
  const b1 = await backState();
  check('21.2 G: Rebuild, Open the result, wait 6 s: the toast is gone, the way-back button is there and names the layered picture', (await state()).n === 1 && noToast && prevName === layeredName && b1.exists && !b1.hidden, J({ n: (await state()).n, noToast, prevName, layeredName, button: b1 }), 'one layer, no toast, caps.previous = "' + layeredName + '", button shown');
  await shot('42-way-back-button');
  await clickSel('#topbar [data-act="bring-back"]');
  await b.waitFor(`window.__nb3.store.layers().length === 4`, 6000);
  await sleep(400);
  await settle();
  const back1 = sig(await layers());
  const prev2 = await NB('store.state.caps.previous');
  check('21.3 G: a click brings the layered picture back with its four layers, their names and the move of House', back1 === layered && (await state()).name === layeredName, J({ same: back1 === layered, name: (await state()).name }), 'same layers, moves and name as before the rebuild');
  check('21.4 G: the button toggles: the rebuilt picture is now the saved one and the button is still there', prev2 === rebuiltName && !(await backState()).hidden, J({ prev2, rebuiltName, button: await backState() }), 'caps.previous = "' + rebuiltName + '", shown');
  await clickSel('#topbar [data-act="bring-back"]');
  await b.waitFor(`window.__nb3.store.layers().length === 1`, 6000);
  await sleep(400);
  await settle();
  check('21.5 G: a second click brings the rebuilt one back (one layer, "... rebuilt")', (await state()).n === 1 && (await state()).name === rebuiltName && (await NB('store.state.caps.previous')) === layeredName, J({ n: (await state()).n, name: (await state()).name, previous: await NB('store.state.caps.previous') }), 'one layer, "' + rebuiltName + '"');
  await NB(`store.setCaps({ previous: null })`);
  await sleep(150);
  const bNone = await backState();
  await NB(`store.setCaps({ previous: ${J(layeredName)} })`);
  await sleep(150);
  const bBack = await backState();
  check('21.6 G: the button hides when caps.previous is null and shows again with a name', bNone.hidden === true && bBack.hidden === false, J({ none: bNone, again: bBack }), 'hidden, then shown');

  // ---------------- I: one part fails, retry sends exactly one call
  await load();
  await generatePicture();
  const failHouse = [{ route: '/api/image', purpose: 'cutout', part: 'House', status: 502, error: SENTENCES[502], delay: 50 }];
  const r1 = await splitThree(failHouse, 0);
  const namesA = await names();
  check('21.7 I: 3 parts, the middle one (House) fails: the dialog stays with Close and "Try the failed parts again"; the deck is Background, Tree, Sun', r1.open && J(r1.acts) === J(['close', 'retry-failed']) && J([...namesA].sort()) === J(['Background', 'Sun', 'Tree']), J({ acts: r1.acts, layers: namesA }), 'retry-failed offered, 3 layers without House');
  await setRules([]);
  const markI = await E('window.__fake.log.length');
  const spendI = (await state()).spend;
  // every "Added" toast the retry raises is held the same way (see 10.9) until 21.10 has read them
  await E(`(() => { const held = []; const o = new MutationObserver((list) => { for (const r of list) for (const n of r.addedNodes) if (/^Added /.test(n.textContent)) { n.dispatchEvent(new PointerEvent('pointerenter')); held.push(n); } }); o.observe(document.getElementById('toasts'), { childList: true }); window.__release = () => { o.disconnect(); for (const n of held) n.dispatchEvent(new PointerEvent('pointerleave')); }; return true; })()`);
  await clickSel('#modalRoot [data-act="retry-failed"]');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 15000);
  await sleep(500);
  await settle();
  const logI = (await fakeLog()).slice(markI);
  const namesB = await names();
  const toastsI = await toasts();
  await E('window.__release()');
  check('21.8 I: the retry sent exactly one call (House, answered 200) and the dialog closed', logI.length === 1 && logI[0].part === 'House' && logI[0].status === 200, entries(logI), '1 request, House, 200');
  check('21.9 I: the new House sits between the other two (back to front: Background, Tree, House, Sun), in the store and in the Layers panel', J(namesB) === J(['Background', 'Tree', 'House', 'Sun']) && J(await panelNames()) === J(['Sun', 'House', 'Tree', 'Background']), J({ store: namesB, panel: await panelNames() }), 'store Background, Tree, House, Sun; panel Sun, House, Tree, Background');
  const added1 = toastsI.filter((t) => /^Added /.test(t));
  check('21.10 I: exactly one "Added" toast, "Added 1 layer · $0.05" (the dialog raises it, the action does not), and the spend grew by one call', added1.length === 1 && added1[0] === 'Added 1 layer · $0.05' && near((await state()).spend - spendI, 0.05, 1e-6) && (await state()).busy === null, J({ toasts: toastsI, spent: (await state()).spend - spendI }), '"Added 1 layer · $0.05", +0.05');
  await shot('43-retry-added-house');
  await b.key('z', { ctrl: true });
  await sleep(300);
  await settle();
  check('21.11 I: one Ctrl+Z removes the added layer (and only it)', J(await names()) === J(['Background', 'Tree', 'Sun']), J(await names()), 'Background, Tree, Sun');
  await b.key('z', { ctrl: true, shift: true });
  await sleep(300);
  check('21.11b I: Ctrl+Shift+Z puts it back in the same place', J(await names()) === J(['Background', 'Tree', 'House', 'Sun']), J(await names()), 'Background, Tree, House, Sun');
  const nothingLeft = await E(`(async () => { try { await window.__nb3.actions.splitRetry({}); return 'resolved'; } catch (e) { return e.message; } })()`);
  check('21.12 I: with nothing left to retry the action rejects "Nothing to try again." and sends nothing', nothingLeft === 'Nothing to try again.' && (await fakeLog()).length === markI + 1, nothingLeft, 'Nothing to try again.');

  // ---------------- K: added layers, baseIds
  await clickRow('House', '.lrow__name');
  await b.key('d', { ctrl: true });
  await sleep(400);
  await settle();
  const nK = (await layers()).length;
  const sheet = await NB('actions.changeSheet()');
  const baseIds = await NB('store.state.doc.meta.baseIds');
  const ids = await NB('store.layers().map((l) => l.id)');
  check('21.13 K: after the split and the retry baseIds holds the four layers and the id of the one-layer picture that was split (kept so Undo of the split keeps it a base layer); the duplicate made afterwards is not in it', Array.isArray(baseIds) && baseIds.length === 5 && ids.filter((i) => baseIds.includes(i)).length === 4 && nK === 5 && ids.filter((i) => !baseIds.includes(i)).length === 1, J({ base: baseIds && baseIds.length, layers: nK }), '5 base ids (4 present), 5 layers, 1 outside');
  check('21.14 K: the duplicate is the one layer listed as added in the Rebuild words (the split\'s own layers are not)', sheet.filter((r) => /added/i.test(r.what)).length === 1 && sheet.length === 1, J(sheet), 'one row, "added"');
  await openDialog('rebuild', 500);
  const rowsDlg = await E(`[...document.querySelectorAll('#modalRoot ul.changes .changes__row')].map((r) => ({ name: (r.querySelector('.changes__name') || {}).textContent, what: (r.querySelector('.changes__what') || {}).textContent }))`);
  const markK = await E('window.__fake.calls.length');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .ba img').length === 2`, 15000);
  const rcall = (await E('window.__fake.calls')).slice(markK).find((c) => c.purpose === 'rebuild');
  const prK = (rcall && rcall.promptFull) || '';
  const addedName = sheet.length ? sheet[0].name : '?';
  check('21.15 K: the Rebuild dialog lists the added layer and the prompt has a "Parts added" line naming it', rowsDlg.length === 1 && /added/i.test(rowsDlg[0].what) && new RegExp('^Parts added[^\\n]*: "' + addedName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '"\\.$', 'm').test(prK), J({ rows: rowsDlg, prompt: prK.replace(/\n/g, ' | ').slice(0, 300) }), 'one "added" row; "Parts added …: \"' + addedName + '\"."');
  await clickSel('#modalRoot [data-act="close"]');
  await sleep(1500); // the autosave
  await navigate(base + '/?nointro=1');
  await b.waitFor('document.body.dataset.ready === "1"', 20000);
  await settle();
  const baseAfter = await NB('store.state.doc.meta.baseIds');
  const sheetAfter = await NB('actions.changeSheet()');
  check('21.16 K: baseIds survive a reload (the saved session): the same ids, the duplicate still read as added', J(baseAfter) === J(baseIds) && sheetAfter.filter((r) => /added/i.test(r.what)).length === 1, J({ same: J(baseAfter) === J(baseIds), sheet: sheetAfter.map((r) => r.what) }), 'same 5 ids, one added');
  const exp = await E(`(async () => { const ex = await import('./js/io/export.js'); const im = await import('./js/io/import.js'); const doc = window.__nb3.store.state.doc; const back = await im.docFromProjectText(ex.projectText(doc)); return { base: back.meta.baseIds, n: back.layers.length }; })()`);
  check('21.17 K: baseIds survive a project export and import', J(exp.base) === J(baseIds) && exp.n === nK, J(exp), 'same 5 ids, ' + nK + ' layers');

  // ---------------- I: the plate fails
  await load();
  await generatePicture();
  const failPlate = [{ route: '/api/image', purpose: 'plate', status: 502, error: SENTENCES[502], delay: 50 }];
  const r2 = await splitThree(failPlate, 0);
  const picsBefore = await layerPics();
  const bgBefore = picsBefore[0];
  check('21.18 I: the plate fails: three cut-outs and the original as Background; the dialog offers "Try the failed parts again"', r2.open && J(r2.acts) === J(['close', 'retry-failed']) && picsBefore.length === 4 && bgBefore.name === 'Background', J({ acts: r2.acts, layers: picsBefore.map((l) => l.name) }), 'retry-failed, 4 layers, Background first');
  await setRules([]);
  const markP = await E('window.__fake.log.length');
  await clickSel('#modalRoot [data-act="retry-failed"]');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 15000);
  await sleep(500);
  await settle();
  const logP = (await fakeLog()).slice(markP);
  const picsAfter = await layerPics();
  check('21.19 I: the retry sent exactly one call (the plate) and the Background picture changed, still first', logP.length === 1 && logP[0].purpose === 'plate' && logP[0].status === 200 && picsAfter.length === 4 && picsAfter[0].name === 'Background' && picsAfter[0].pic !== bgBefore.pic && picsAfter[0].id !== bgBefore.id, J({ log: entries(logP), before: bgBefore.pic, after: picsAfter[0].pic, order: picsAfter.map((l) => l.name) }), '1 plate request, a new Background picture at index 0, 4 layers');
  await b.key('z', { ctrl: true });
  await sleep(300);
  await settle();
  check('21.19b I: one Ctrl+Z puts the original Background back', (await layerPics())[0].pic === bgBefore.pic, J((await layerPics())[0]), bgBefore.pic);

  // ---------------- I: the document was replaced
  await load();
  await generatePicture();
  const r3 = await splitThree(failHouse, 0);
  await clickSel('#modalRoot [data-act="close"]');
  await sleep(250);
  await setRules([]);
  await E(`window.__nb3.actions.generate({ prompt: 'a lighthouse', aspect: '1:1', size: '1K' })`);
  await sleep(500);
  const markR = await E('window.__fake.log.length');
  const gone = await E(`(async () => { try { await window.__nb3.actions.splitRetry({}); return 'resolved'; } catch (e) { return e.message; } })()`);
  check('21.20 I: a retry after the picture was replaced rejects "Nothing to try again." and sends nothing', r3.open && gone === 'Nothing to try again.' && (await fakeLog()).length === markR, J({ gone, sent: (await fakeLog()).length - markR }), 'Nothing to try again., 0 requests');

  // ---------------- F: Stop through the dialogs' own Stop buttons
  await load();
  await generatePicture();
  const oneP = sig(await layers());
  const nameP = (await state()).name;
  const spendP = (await state()).spend;
  await E('window.__fake.opts.delay = 1500');
  await openDialog('generate');
  await b.type('A lighthouse at dusk, with a small boat');
  await sleep(100);
  const typedG = await E(`document.querySelector('#modalRoot textarea').value`);
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelector('#modalRoot [data-act="stop"]')`, 3000);
  const runningActs = await footerActs();
  await shot('44-generate-running-stop');
  const t0 = Date.now();
  await clickSel('#modalRoot [data-act="stop"]');
  await b.waitFor(`document.querySelector('#modalRoot [data-act="submit"]') && !document.querySelector('#modalRoot [data-act="stop"]')`, 1200);
  const msStop = Date.now() - t0;
  const afterG = { open: await modalOpen(), prompt: await E(`document.querySelector('#modalRoot textarea').value`), errs: await bannerTexts(), acts: await footerActs(), st: await state(), toasts: await toasts() };
  check('21.21 F: Generate dialog, Stop: while it ran the footer held only Stop; after Stop the form is back at once with the typed text kept, no error banner, the button ready', J(runningActs) === J(['stop']) && afterG.open && afterG.prompt === typedG && typedG.length > 10 && afterG.errs.length === 0 && J(afterG.acts) === J(['cancel', 'submit']) && msStop < 1200, J({ runningActs, msStop, prompt: afterG.prompt, errs: afterG.errs, acts: afterG.acts }), 'Stop only; then Cancel + Generate, text kept, no banner, under 1.2 s');
  check('21.22 F: Generate dialog, Stop: the toast is the plain Stopped sentence, the busy chip is gone, the document and the spend are unchanged', afterG.toasts.includes(STOP_TOAST) && afterG.st.busy === null && sig(await layers()) === oneP && afterG.st.name === nameP && afterG.st.spend === spendP, J({ toasts: afterG.toasts, busy: afterG.st.busy, same: sig(await layers()) === oneP, spend: afterG.st.spend - spendP }), STOP_TOAST + ', busy null, same document, spend unchanged');
  await clickSel('#modalRoot [data-act="cancel"]');
  await sleep(1700);
  await E('window.__fake.opts.delay = 0');
  check('21.23 F: after the held call ended the late answer is not opened', sig(await layers()) === oneP && (await state()).name === nameP, J({ name: (await state()).name }), 'same picture');
  // Rebuild
  await E('window.__fake.opts.delay = 1500');
  await openDialog('rebuild', 500);
  await clickSel('#modalRoot input.input');
  await b.type('make it evening');
  await sleep(100);
  const typedR = await E(`document.querySelector('#modalRoot input.input').value`);
  const spendR = (await state()).spend;
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelector('#modalRoot [data-act="stop"]')`, 3000);
  const runningR = await footerActs();
  const t1 = Date.now();
  await clickSel('#modalRoot [data-act="stop"]');
  await b.waitFor(`document.querySelector('#modalRoot [data-act="submit"]') && !document.querySelector('#modalRoot [data-act="stop"]')`, 1200);
  const msR = Date.now() - t1;
  const afterR = { open: await modalOpen(), extra: await E(`document.querySelector('#modalRoot input.input').value`), errs: await bannerTexts(), acts: await footerActs(), st: await state(), toasts: await toasts() };
  check('21.24 F: Rebuild dialog, Stop: Stop alone while it ran; then the form is back at once with "Anything else?" kept, no error banner', J(runningR) === J(['stop']) && afterR.open && afterR.extra === typedR && typedR === 'make it evening' && afterR.errs.length === 0 && J(afterR.acts) === J(['cancel', 'submit']) && msR < 1200, J({ runningR, msR, extra: afterR.extra, errs: afterR.errs, acts: afterR.acts }), 'Stop only; Cancel + Rebuild, text kept, no banner');
  check('21.25 F: Rebuild dialog, Stop: the plain Stopped toast, busy chip gone, the document and the spend unchanged', afterR.toasts.includes(STOP_TOAST) && afterR.st.busy === null && sig(await layers()) === oneP && afterR.st.spend === spendR, J({ toasts: afterR.toasts, busy: afterR.st.busy, spend: afterR.st.spend - spendR }), STOP_TOAST + ', busy null, same document');
  await clickSel('#modalRoot [data-act="cancel"]');
  await sleep(1700);
  await E('window.__fake.opts.delay = 0');
}

// ---------------------------------------------------------------- 22. FIX-B: the user's Stop during a split says what it dropped (B4)

async function s22() {
  await load();
  await generatePicture();
  await settle();
  const STOP_SPLIT = 'Stopped. Parts already made were not kept, and the call that was running may still be charged.';
  const STOP_PLAIN = 'Stopped. The call that was running may still be charged.';
  const one = sig(await layers());
  const spend0 = (await state()).spend;
  await E('window.__fake.opts.delay = 250');
  const mark = await E('window.__fake.log.length');
  const res = await E(`(async () => {
    const { actions } = window.__nb3;
    const ctl = new AbortController();
    const events = [];
    let cutDone = 0;
    const parts = [{ name: 'Sun', description: 'the sun' }, { name: 'House', description: 'the house' }, { name: 'Tree', description: 'the tree' }];
    try {
      await actions.split({ parts, size: '1K', cutout: 'auto', signal: ctl.signal, onProgress: (e) => {
        if (!e || !e.state) return;
        events.push(e.part + ':' + e.state);
        if (e.state === 'done' && typeof e.part === 'number' && !cutDone++) ctl.abort();
      } });
      return { ok: true, events };
    } catch (e) { return { ok: false, message: e.message, status: e.status === undefined ? null : e.status, events }; }
  })()`);
  await sleep(700); // the fake finishes the calls it was holding; the page must ignore them
  await E('window.__fake.opts.delay = 0');
  const st = await state();
  const tt = await toasts();
  const sent = (await fakeLog()).slice(mark);
  check('22.1 B4: Stop after one part was cut out: split rejects "Stopped." with no status, one part had finished', res.ok === false && res.message === 'Stopped.' && res.status === null && res.events.some((e) => /^\d+:done$/.test(e)), J(res), 'Stopped., status null, a part done first');
  check('22.2 B4: the toast says the finished parts were not kept and the call may still be charged (the new sentence, not a red error)', tt.includes(STOP_SPLIT) && !tt.includes(STOP_PLAIN) && (await E(`[...document.querySelectorAll('#toasts .toast')].every((t) => !t.classList.contains('toast--error') || !t.textContent.includes('Stopped'))`)), J(tt), J(STOP_SPLIT));
  check('22.3 B4: no layers were added (the picture is the one before), the busy chip is gone', sig(await layers()) === one && st.busy === null, J({ same: sig(await layers()) === one, busy: st.busy }), 'same picture, busy null');
  check('22.4 B4: the money for the calls that finished is counted in the spend', st.spend > spend0 && sent.length >= 2, J({ spent: r6(st.spend - spend0), sent: sent.length }), 'spend grew; at least 2 requests were sent');
}

// ---------------------------------------------------------------- run

const hooks = { statusKey: false };
const logBefore = callLogLines();
let server = null;
const sections = [
  [1, 'Fresh start (?fresh=1)', s1],
  [2, 'Reload without parameters', s2],
  [3, 'Stretch slider to the end', s3],
  [4, 'Orbit, the View panel (angle fields, orientation cube), Views, Fit, Spin', s4],
  [5, 'Selecting and the move, rotate and scale tools', s5],
  [6, 'The layers list', s6],
  [7, 'Keyboard shortcuts', s7],
  [8, 'Opening: dropped file, picker, add layer, saved project, bring back', s8],
  [9, 'Exports', s9],
  [10, 'Generate, find the parts, split, rebuild, call log (fake paid routes)', s10],
  [11, 'Empty state and the demo button', s11],
  [12, 'Options: dark stage, names, sheets, More', s12],
  [13, 'The Export menu without a video item', s13],
  [14, 'Page switches: state parameters, demo=1, reduced motion, error hooks', s14],
  [15, 'One Nano Banana 3 size for Generate, Split and Rebuild (remembered, priced, sent)', s15],
  [16, 'Failures: the server\'s own statuses and sentences (401, 402, 403, 429, 502) through the fake', s16],
  [17, 'The OpenRouter key: dialog, Authorization header, reload, forget, a static host (docs/KEY.md)', s17],
  [18, 'Samples: the Open menu, the dialog, every listed sample opens (docs/SAMPLES.md)', s18],
  [19, 'FIX-A2: a malformed stored key, a sample opened while a job runs', s19],
  [20, 'Stop in Generate and Rebuild (feature F), the Rebuild words reach the server (feature C)', s20],
  [21, 'L3: the way back (G), retry of failed parts (I), added layers (K), Stop through the dialogs (F)', s21],
  [22, 'FIX-B: Stop during a split says the finished parts were not kept (B4)', s22],
];

try {
  server = await startServer();
  base = server.base;
  say('S5-run: server ' + base + ', status ' + J(server.status) + ', calls.jsonl lines before: ' + logBefore);
  hooks.statusKey = true;
  b = await launch({ width: W, height: H });
  await installHooks(b, hooks);
  for (const [n, title, fn] of sections) await section(n, title, fn);
  const after = callLogLines();
  check('no paid call reached the server (logs/calls.jsonl did not grow)', after === logBefore, after + ' lines', logBefore + ' lines');
  check('zero console errors across the whole run', b.errors.length === 0, J(b.errors.slice(0, 6)), '[]');
} catch (e) {
  say('FATAL ' + (e && e.stack ? e.stack : e));
} finally {
  if (b) await b.close();
  if (server) await server.stop();
}
const t = L.tally();
say('\nRESULT: ' + t.passes + ' passed, ' + t.failures + ' failed, ' + notRun + ' not run');
process.exit(t.failures ? 1 : 0);

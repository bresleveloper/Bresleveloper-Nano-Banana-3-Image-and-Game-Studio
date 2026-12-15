// video-test.js — harness for js/video.js (MAIN.md §6). It builds the real store, the 13-layer demo and a real
// Stage in a 960x600 box, runs recordVideo and measures what the recorder drew, frame by frame:
//   `ink`  — the box of every pixel of the frame that is not the stage colour (what the video really holds);
//   `content` — the same box with the glass outlines hidden (the pictures alone);
//   `pane` — the deck's bounding box: every glass pane's four corners projected through the very camera the
//            still was drawn with (captured when the stage calls renderer.render), in px of the video frame.
// Params: move=turntable|open|openTurn · seconds=2 · w=640 · h=360 · fps=30 · stretch=0..1 · rot=x,y,z ·
// abortAt=<frame> (stops the run after that frame) · keep=0,6 (show only those layers, by index from the back) ·
// name=<document name, so each run has its own file> ·
// theme=light|dark · sheets=0|1 · arr=depth|grid · loop=0 (skip the turntable loop test) · dense=8 (samples per
// frame for the continuity pass, 0 = skip) · peek=22.5,23 (draw those frames only, nothing is recorded).
// Markers on <body>: data-ready, data-result (JSON {url, file} or {error}), data-done, data-error.
// window.__vt = { stage, store, P, report } with the full measurement.
import * as THREE from 'three';
import { createStore } from '../js/store.js';
import { docFromSvgText } from '../js/io/import.js';
import { Stage } from '../js/stage/stage.js';
import { recordVideo, prepareRecording, THREE_QUARTER } from '../js/video.js';

const qs = new URLSearchParams(location.search);
const num = (k, d) => (qs.has(k) && qs.get(k) !== '' ? Number(qs.get(k)) : d);
const P = {
  move: qs.get('move') || 'turntable',
  seconds: num('seconds', 2),
  w: num('w', 640),
  h: num('h', 360),
  fps: num('fps', 30),
  stretch: qs.has('stretch') ? num('stretch', 0) : null,
  rot: qs.get('rot') ? qs.get('rot').split(',').map(Number) : null,
  abortAt: num('abortAt', 0),
  keep: qs.get('keep') ? qs.get('keep').split(',').map(Number) : null,
  name: qs.get('name') || 'Paper theatre',
  theme: qs.get('theme') === 'dark' ? 'dark' : 'light',
  sheets: qs.get('sheets') !== '0',
  arr: qs.get('arr') === 'grid' ? 'grid' : 'depth',
  loop: qs.get('loop') !== '0',
  dense: num('dense', 8),
};

const STAGE_BG = { light: [255, 255, 255], dark: [16, 17, 20] }; // the stage colours of ENGINE §11
const NOT_BG = 3; // a pixel is part of the deck when a channel is off the stage colour by more than this
const body = document.body;

// ------------------------------------------------------------------ pixels

function pixelsOf(canvas) {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
}

/** Bounding box of every pixel that is not the stage colour, or null when the frame is empty. */
function boxOf(data, W, H, bg) {
  let x0 = W;
  let x1 = -1;
  let y0 = H;
  let y1 = -1;
  for (let y = 0; y < H; y++) {
    const row = y * W * 4;
    let any = false;
    for (let x = 0; x < W; x++) {
      const o = row + x * 4;
      if (Math.abs(data[o] - bg[0]) > NOT_BG || Math.abs(data[o + 1] - bg[1]) > NOT_BG || Math.abs(data[o + 2] - bg[2]) > NOT_BG) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        any = true;
      }
    }
    if (any) {
      if (y < y0) y0 = y;
      y1 = y;
    }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

/** How two frames differ: the largest channel difference, how many pixels differ at all and by more than 2, the mean difference. */
function diffStats(a, b) {
  let max = 0;
  let any = 0;
  let over = 0;
  let sum = 0;
  const pixels = a.length / 4;
  for (let p = 0; p < a.length; p += 4) {
    const dr = Math.abs(a[p] - b[p]);
    const dg = Math.abs(a[p + 1] - b[p + 1]);
    const db = Math.abs(a[p + 2] - b[p + 2]);
    const d = Math.max(dr, dg, db);
    if (d > max) max = d;
    if (d > 0) any++;
    if (d > 2) over++;
    sum += dr + dg + db;
  }
  return { max, any, over, overFraction: over / pixels, mean: sum / (3 * pixels) };
}

const quatAngle = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3])));

// ------------------------------------------------------------------ the deck's box, from the camera itself

/** Every visible pane's four corners, projected with `camera` to px of a W x H frame: [x0, y0, x1, y1]. */
function projectPanes(stage, camera, W, H) {
  const v = new THREE.Vector3();
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const rec of stage.sheets.visible()) {
    for (const corner of stage.sheets.paneCornersWorld(rec)) {
      v.copy(corner).project(camera);
      const x = ((v.x + 1) / 2) * W;
      const y = ((1 - v.y) / 2) * H;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return [x0, y0, x1, y1];
}

// ------------------------------------------------------------------ what the page records about a run

const sink = { on: false, boxes: [], steps: [], prev: null, first: null, last: null, bg: STAGE_BG[P.theme] };

/**
 * Calls stage.renderStill and also returns the deck's projected box. The first renderer.render call inside it is the
 * still's own (the second is the stage drawing the live view again): that is where the camera is read. With
 * `skipDraw` that first call is not drawn at all, which makes a measurement-only pass cheap.
 */
function drawStill(stage, original, spec, skipDraw) {
  const renderer = stage.renderer;
  const real = renderer.render;
  let pane = null;
  renderer.render = function hooked(scene, camera) {
    if (pane === null) {
      const size = renderer.getSize(new THREE.Vector2());
      pane = projectPanes(stage, camera, size.x, size.y);
      if (skipDraw) return undefined;
    }
    return real.call(this, scene, camera);
  };
  try {
    const canvas = original.call(stage, spec);
    return { canvas, pane };
  } finally {
    renderer.render = real; // three sets `render` on the instance itself, so put the original back rather than delete
  }
}

/** Wraps stage.renderStill on this one instance: every still the recorder draws is measured as it passes. */
function instrument(stage) {
  const original = stage.renderStill;
  stage.renderStill = function measured(spec) {
    const t0 = performance.now();
    const { canvas, pane } = drawStill(stage, original, spec, false);
    const ms = performance.now() - t0;
    if (sink.on) {
      const W = canvas.width;
      const H = canvas.height;
      const data = pixelsOf(canvas);
      const box = boxOf(data, W, H, sink.bg);
      // the same frame once more with the glass outlines hidden: the pictures alone
      const plain = original.call(stage, { ...spec, showSheets: false });
      const content = boxOf(pixelsOf(plain), plain.width, plain.height, sink.bg);
      plain.width = 0;
      plain.height = 0;
      sink.boxes.push({
        i: sink.boxes.length, ...(box || { x0: -1, y0: -1, x1: -1, y1: -1 }), empty: !box, pane,
        content: content ? [content.x0, content.y0, content.x1, content.y1] : null, fitD: canvas.fitD, ms: Math.round(ms * 10) / 10,
      });
      if (sink.prev) sink.steps.push(diffStats(sink.prev, data).mean);
      const copy = new Uint8ClampedArray(data);
      if (!sink.first) sink.first = copy;
      sink.last = copy;
      sink.prev = copy;
    }
    return canvas;
  };
  return { original, restore: () => { delete stage.renderStill; } };
}

/** Logs the recorder's calls to the video routes: what it started, how many frames it sent, what it cancelled or finished. */
function watchServer() {
  const log = { start: [], frames: 0, lastFrame: 0, cancel: [], finish: [], other: [] };
  const real = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = typeof input === 'string' ? input : input.url;
    const res = await real(input, init);
    const m = /\/api\/video\/(\w+)/.exec(url);
    if (m) {
      const entry = { status: res.status };
      if (m[1] === 'frame') {
        log.frames++;
        log.lastFrame = Number(new URL(url, location.href).searchParams.get('n'));
      } else {
        try {
          entry.json = await res.clone().json();
        } catch { /* not JSON */ }
        if (init && typeof init.body === 'string') {
          try {
            entry.sent = JSON.parse(init.body);
          } catch { /* not JSON */ }
        }
        (log[m[1]] || log.other).push(entry);
      }
    }
    return res;
  };
  return log;
}

function liveState(stage) {
  const d = stage.debugState();
  return { stretch: d.stretch, rot: d.rot, zoom: d.zoom, pan: d.pan, quat: d.quat, fov: d.fov, arrangement: d.arrangement, fitD: d.fitD, size: d.size };
}

// ------------------------------------------------------------------ the run

async function main() {
  const server = watchServer();
  const store = createStore();
  const stage = new Stage({ container: document.getElementById('stageMount'), store });
  const doc = await docFromSvgText(await (await fetch('../demo/paper-theatre.svg')).text(), 'Paper theatre');
  doc.name = P.name;
  if (P.keep) doc.layers.forEach((layer, i) => { layer.visible = P.keep.includes(i); }); // a deck of few layers
  store.setDoc(doc);
  stage.setInstant(true);
  const patch = { stageTheme: P.theme, showSheets: P.sheets, arrangement: P.arr };
  if (P.stretch !== null) patch.stretch = P.stretch;
  if (P.rot) patch.rot = { x: P.rot[0], y: P.rot[1], z: P.rot[2] };
  store.setView(patch, { source: 'debug' });
  stage.renderNow();
  window.__vt = { stage, store, P, report: null };
  body.dataset.ready = '1';
  const size = { w: P.w, h: P.h };

  // peek=22.625,23 : draw those frames of the plan (no recording, nothing sent) and keep them as data URLs
  if (qs.has('peek')) {
    const plan = prepareRecording({ stage, store, move: P.move, seconds: P.seconds, size, fps: P.fps });
    window.__vt.peeks = qs.get('peek').split(',').map(Number).map((at) => {
      const { canvas, pane } = drawStill(stage, stage.renderStill, plan.spec(at), false);
      const box = boxOf(pixelsOf(canvas), canvas.width, canvas.height, sink.bg);
      return { at, box, pane, fitD: canvas.fitD, url: canvas.toDataURL('image/png') };
    });
    stage.renderNow();
    body.dataset.done = '1';
    return;
  }

  // what the recorder will use: the orientation and stretch the move ends at (the live ones, or the three-quarter view
  // for a straight-on live view) and the orientation of the frame at u = 1
  let plan0 = null;
  try {
    plan0 = prepareRecording({ stage, store, move: P.move, seconds: P.seconds, size, fps: P.fps });
  } catch { /* recordVideo will report the same error */ }
  const report = {
    params: P, layers: doc.layers.length, visible: stage.debugState().n, live: { w: stage.debugState().size.w, h: stage.debugState().size.h },
    liveQuat: stage.getQuat(), threeQuarter: [...THREE_QUARTER],
    plan: plan0 ? { q0: plan0.q0, s0: plan0.s0, endQuat: plan0.spec(plan0.total).quat } : null,
    total: Math.round(P.seconds * P.fps), width: P.w, height: P.h, fps: P.fps,
    before: liveState(stage), after: null, unchanged: null, boxes: sink.boxes, steps: sink.steps, server, loop: null, dense: null, result: null, ms: 0,
  };
  window.__vt.report = report;

  const controller = new AbortController();
  const wrapped = instrument(stage);
  sink.on = true;
  const t0 = performance.now();
  try {
    const { url, file } = await recordVideo({
      stage, store, move: P.move, seconds: P.seconds, size, fps: P.fps, signal: controller.signal,
      onProgress: (e) => {
        if (P.abortAt && e.frame === P.abortAt) controller.abort();
      },
    });
    report.result = { url, file };
  } catch (err) {
    report.result = { error: err.message };
  }
  sink.on = false;
  report.ms = Math.round(performance.now() - t0);

  // The loop test: a turntable draws u = i / total, so the frame at u = 1 (never drawn) must equal frame 0, which
  // makes the last frame exactly one step short of the first.
  if (P.move === 'turntable' && P.loop && report.result.file && sink.first) {
    const plan = prepareRecording({ stage, store, move: P.move, seconds: P.seconds, size, fps: P.fps });
    const one = stage.renderStill(plan.spec(plan.total));
    const oneData = pixelsOf(one);
    const again = stage.renderStill(plan.spec(0)); // the renderer's own repeatability: frame 0 drawn a second time
    const againData = pixelsOf(again);
    const angles = [];
    for (let i = 0; i < plan.total; i++) angles.push(quatAngle(plan.spec(i).quat, plan.spec(i + 1).quat));
    report.loop = {
      frame1VsFrame0: diffStats(oneData, sink.first), // must be 0: the loop point
      frame0Again: diffStats(againData, sink.first), // the noise floor: how much the renderer differs from itself
      lastVsFrame0: diffStats(sink.last, sink.first), // must not be 0: the last frame is not a duplicate of the first
      lastStepAngleDeg: (angles[angles.length - 1] * 180) / Math.PI,
      stepAngleDeg: { min: (Math.min(...angles) * 180) / Math.PI, max: (Math.max(...angles) * 180) / Math.PI, want: 360 / plan.total },
      median: [...sink.steps].sort((a, b) => a - b)[Math.floor(sink.steps.length / 2)],
    };
    one.width = 0;
    one.height = 0;
    again.width = 0;
    again.height = 0;
  }

  // The dense pass: the same plan sampled `K` times as often (u = (i + j / K) / total) and only measured (nothing is
  // drawn), so the check can tell a jump in the motion (a step between two samples a K-th of a frame apart) from plain
  // speed (a turn at 6 deg a frame).
  if (P.dense > 0 && report.result.file) {
    const plan = prepareRecording({ stage, store, move: P.move, seconds: P.seconds, size, fps: P.fps });
    const panes = [];
    for (let i = 0; i < plan.total; i++) {
      for (let j = 0; j < P.dense; j++) {
        const { canvas, pane } = drawStill(stage, wrapped.original, plan.spec(i + j / P.dense), true);
        canvas.width = 0;
        canvas.height = 0;
        panes.push(pane);
      }
    }
    report.dense = { K: P.dense, panes };
  }
  wrapped.restore();
  stage.renderNow();
  report.after = liveState(stage); // after the run and every extra still
  report.unchanged = JSON.stringify(report.before) === JSON.stringify(report.after);
  sink.first = null;
  sink.last = null;
  sink.prev = null;

  body.dataset.result = JSON.stringify(report.result);
  body.dataset.done = '1';
}

main().catch((err) => {
  body.dataset.result = JSON.stringify({ error: 'harness: ' + (err && err.message ? err.message : err) });
  body.dataset.done = '1';
});

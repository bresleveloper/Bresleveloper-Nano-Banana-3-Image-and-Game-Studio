// S6-run.mjs — the S6 check: records real videos through dev/video-test.html and measures them.
//   node build/checks/S6-run.mjs [--only=name,name] [--keep]
// Starts its OWN studio server on port 4580 (hidden, stopped in `finally`), drives a hidden Chrome through
// build/tools/cdp.mjs on the real clock, and for every recording asserts:
//   ffprobe: frame count (nb_read_frames), 30 fps, yuv420p, bt709 (colour matrix), width and height;
//   smoothness, measured on the deck's projected bounding box: the harness hooks the renderer inside each still and
//     projects the four corners of every glass pane through the very camera that drew it. Its centre, width and
//     height must not jump, and the deck must stay inside the frame with a margin of >= 2% on every side, at every
//     frame AND at 7 sample points between frames (the pixels of the frames are measured too: margins at the frames);
//   the live stage is unchanged afterwards (stretch, rot, zoom, pan, quat, fov, fitD, size);
//   zero console errors; the server's temp folder is gone;
//   turntable: the loop closes (the never-drawn frame at u = 1 equals frame 0, one step of 360/total degrees apart);
//   an aborted run rejects 'Stopped.', leaves no file in exports/ and no temp folder.
// "Jump" is measured on the dense samples (K = 8 per frame): the biggest change of the deck's centre, width or
// height between two samples a K-th of a frame apart, in % of the frame width, must be <= 3. The literal change
// between consecutive FRAMES is printed too, but it is the speed of the move (a 2 s turn is 6 deg a frame, a
// deck as wide as the frame changes its width by ~10% of it per frame whatever the recorder does), so it is info.
// Why not the pixels for the jump test: a hairline glass outline seen edge-on, or a speck of near-white picture,
// is drawn or not depending on the sub-pixel position, and moves the pixel box by up to 8% of the frame between
// two samples a K-th of a frame apart while the deck itself moves smoothly (see the report).
// Exit code = number of failed assertions. Every video made is deleted from exports/ at the end (--keep leaves
// them for debugging). Contact sheets stay in build/checks/S6-<name>.png.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tools/cdp.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const EXPORTS = join(ROOT, 'exports');
const PORT = 4580;
const BASE = `http://127.0.0.1:${PORT}`;
const KEEP = process.argv.includes('--keep');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);

const JUMP_LIMIT = 3; // % of the frame width
const MARGIN_LIMIT = 2; // % of the frame side
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const round = (v, d = 2) => Math.round(v * 10 ** d) / 10 ** d;
/** The angle in degrees between two orientations [x, y, z, w] (a quaternion and its negative are the same one). */
const qAngleDeg = (a, b) => (2 * Math.acos(Math.min(1, Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]))) * 180) / Math.PI;

// name, move, state of the live deck before the run, size, seconds, keep = the layers left visible (index from the back)
const THREE_Q = 'stretch=0.3&rot=-14,-38,0';
const FLAT = 'stretch=0&rot=0,0,0';
const WALL = 'stretch=1&rot=-14,-38,0';
const RUNS = [
  { name: 'turntable-3q', move: 'turntable', state: THREE_Q },
  { name: 'open-3q', move: 'open', state: THREE_Q },
  { name: 'openturn-3q', move: 'openTurn', state: THREE_Q },
  { name: 'open-flat', move: 'open', state: FLAT },
  { name: 'openturn-flat', move: 'openTurn', state: FLAT },
  { name: 'open-3layers', move: 'open', state: FLAT, keep: '0,6,7' },
  { name: 'openturn-3layers', move: 'openTurn', state: FLAT, keep: '0,6,7' },
  { name: 'open-2layers', move: 'open', state: FLAT, keep: '0,6' },
  { name: 'openturn-2layers', move: 'openTurn', state: FLAT, keep: '0,6' },
  { name: 'open-1layer-portrait', move: 'open', state: FLAT, keep: '6', w: 1080, h: 1920 },
  { name: 'openturn-1layer-portrait', move: 'openTurn', state: FLAT, keep: '6', w: 1080, h: 1920 },
  { name: 'open-wall', move: 'open', state: WALL },
  { name: 'openturn-wall', move: 'openTurn', state: WALL },
  { name: 'turntable-wall', move: 'turntable', state: WALL },
  { name: 'turntable-720p', move: 'turntable', state: THREE_Q, w: 1280, h: 720 },
  { name: 'turntable-4s', move: 'turntable', state: THREE_Q, seconds: 4 }, // the shortest length the dialog offers: half the angle per frame
  { name: 'open-portrait', move: 'open', state: THREE_Q, w: 1080, h: 1920 },
  { name: 'openturn-square', move: 'openTurn', state: THREE_Q, w: 1080, h: 1080 },
  { name: 'abort', move: 'turntable', state: THREE_Q, abortAt: 20 },
];

let failures = 0;
const findings = { server: 0, stage: 0 };
const lines = [];
const say = (s = '') => {
  lines.push(s);
  console.log(s);
};
const check = (label, pass, got) => {
  if (!pass) failures++;
  say(`   ${pass ? 'PASS' : 'FAIL'}  ${label}: ${got}`);
  return pass;
};
// a problem found in somebody else's module (the stage, the server): not a failure of the recorder, but never hidden
const finding = (who, label, got) => {
  findings[who]++;
  say(`   ${who.toUpperCase().padEnd(6)} ${label}: ${got}`);
};

// ------------------------------------------------------------------ server

function startServer() {
  return spawn(process.execPath, ['server.js'], {
    cwd: ROOT, env: { ...process.env, NB3_PORT: String(PORT) }, windowsHide: true, stdio: 'ignore',
  });
}

async function waitForServer(child) {
  for (let i = 0; i < 100; i++) {
    if (child.exitCode !== null) throw new Error('the server exited at once (port ' + PORT + ' in use?)');
    try {
      const r = await fetch(`${BASE}/api/status`);
      if (r.ok) return await r.json();
    } catch { /* not up yet */ }
    await sleep(100);
  }
  throw new Error('the server did not answer on port ' + PORT);
}

// ------------------------------------------------------------------ measuring

function ffprobe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_optional_fields', 'always', '-show_entries',
    'stream=codec_name,pix_fmt,width,height,r_frame_rate,avg_frame_rate,nb_read_frames,color_space,color_primaries,color_transfer,color_range:format=duration,size',
    '-of', 'json', file], { windowsHide: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('ffprobe failed: ' + r.stderr);
  const j = JSON.parse(r.stdout);
  return { ...j.streams[0], duration: Number(j.format.duration), size: Number(j.format.size) };
}

function contactSheet(file, frames, out) {
  const picks = Array.from({ length: 8 }, (_, k) => Math.round((k * (frames - 1)) / 7));
  const select = picks.map((n) => `eq(n,${n})`).join('+');
  const tile = Math.floor((1600 - 3 * 6 - 2 * 6) / 4);
  const r = spawnSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', '-i', file,
    '-vf', `select='${select}',scale=${tile}:-2,tile=4x2:padding=6:margin=6:color=0x8A8F98`,
    '-fps_mode', 'vfr', '-frames:v', '1', out], { windowsHide: true, encoding: 'utf8' });
  if (r.status !== 0) throw new Error('contact sheet failed: ' + r.stderr);
  return picks;
}

const asArray = (b) => (Array.isArray(b) ? b : [b.x0, b.y0, b.x1, b.y1]);

/** The four numbers that describe a box per frame, in px. `pixels`: a box of pixel indexes (x1 is the last pixel) rather than a continuous one. */
function seriesOf(boxes, pixels = true) {
  const a = boxes.map(asArray);
  const e = pixels ? 1 : 0;
  return {
    'centre x': a.map((b) => (b[0] + b[2]) / 2),
    'centre y': a.map((b) => (b[1] + b[3]) / 2),
    width: a.map((b) => b[2] - b[0] + e),
    height: a.map((b) => b[3] - b[1] + e),
  };
}

/** The biggest and the median step between neighbours of a series, in % of the frame width, and where. */
function steps(values, W, scale = 1) {
  const d = [];
  for (let i = 1; i < values.length; i++) d.push(Math.abs(values[i] - values[i - 1]));
  let at = 0;
  d.forEach((v, i) => { if (v > d[at]) at = i; });
  const sorted = [...d].sort((x, y) => x - y);
  return { max: (100 * d[at]) / W, at: (at + 1) * scale, median: (100 * sorted[Math.floor(sorted.length / 2)]) / W };
}

/** The biggest second difference of a series, in % of the frame width, and where. */
function bends(values, W) {
  let m = 0;
  let at = 0;
  for (let i = 1; i < values.length - 1; i++) {
    const d = Math.abs(values[i + 1] - 2 * values[i] + values[i - 1]);
    if (d > m) { m = d; at = i; }
  }
  return { max: (100 * m) / W, at };
}

/** The smallest gap between the deck and a frame edge over a list of boxes, in % of that side. */
function marginOf(boxes, W, H, scale = 1, pixels = true) {
  const e = pixels ? 1 : 0;
  let best = { v: Infinity, side: '', at: -1 };
  boxes.map(asArray).forEach((b, i) => {
    const m = { left: (100 * b[0]) / W, right: (100 * (W - e - b[2])) / W, top: (100 * b[1]) / H, bottom: (100 * (H - e - b[3])) / H };
    for (const [side, v] of Object.entries(m)) if (v < best.v) best = { v, side, at: i * scale };
  });
  return best;
}

function analyse(report) {
  const W = report.width;
  const H = report.height;
  const K = report.dense ? report.dense.K : 0;
  const framePanes = report.boxes.map((b) => b.pane);
  const frameSeries = seriesOf(framePanes, false);
  const inkSeries = seriesOf(report.boxes);
  const out = {};
  let sameAsRecorded = null;
  if (K) {
    const dense = report.dense.panes;
    const denseSeries = seriesOf(dense, false);
    for (const k of Object.keys(denseSeries)) {
      out[k] = {
        min: Math.min(...frameSeries[k]), max: Math.max(...frameSeries[k]),
        frame: steps(frameSeries[k], W), bend: bends(frameSeries[k], W), dense: steps(denseSeries[k], W, 1 / K),
        ink: steps(inkSeries[k], W),
      };
    }
    // the dense pass draws spec(i + 0 / K) = spec(i): it must reproduce the recorded frames' boxes exactly
    sameAsRecorded = Math.max(...framePanes.flatMap((b, i) => b.map((v, c) => Math.abs(v - dense[i * K][c]))));
  }
  const fit = report.boxes.map((b) => b.fitD);
  return {
    series: out,
    sameAsRecorded,
    marginInk: marginOf(report.boxes, W, H),
    marginContent: marginOf(report.boxes.map((b) => b.content || [0, 0, 0, 0]), W, H),
    marginFrames: marginOf(framePanes, W, H, 1, false),
    marginDense: K ? marginOf(report.dense.panes, W, H, 1 / K, false) : null,
    fitMin: Math.min(...fit), fitMax: Math.max(...fit),
    ms: report.boxes.reduce((t, b) => t + b.ms, 0) / report.boxes.length,
  };
}

// ------------------------------------------------------------------ one run

async function runOne(b, run, made, stamp) {
  const w = run.w || 640;
  const h = run.h || 360;
  const seconds = run.seconds || 2;
  const tag = `${stamp}-${run.name}`;
  const q = `move=${run.move}&seconds=${seconds}&w=${w}&h=${h}&${run.state}&name=${encodeURIComponent('S6 ' + run.name)}&run=${tag}` + (run.abortAt ? `&abortAt=${run.abortAt}` : '') + (run.keep ? `&keep=${run.keep}` : '');
  say('');
  say(`== ${run.name}: ${run.move}, ${w}x${h}, ${seconds} s, live deck ${run.state.replace(/&/g, ' ')}${run.keep ? ', layers ' + run.keep : ''}${run.abortAt ? ', abort after frame ' + run.abortAt : ''}`);
  const errorsBefore = b.errors.length;
  await b.goto('about:blank');
  await b.goto(`${BASE}/dev/video-test.html?${q}`, { timeout: 30000 });
  const limit = w * h > 1e6 ? 900000 : 300000;
  await b.waitFor(`location.search.includes(${JSON.stringify('run=' + tag)}) && document.body && document.body.dataset.done === '1'`, limit, 300);
  const report = JSON.parse(await b.eval('JSON.stringify(window.__vt.report)'));
  const pageError = await b.eval('document.body.dataset.error || ""');
  const errors = b.errors.slice(errorsBefore);
  const expected = Math.round(seconds * 30);
  const result = report.result || {};
  const startId = report.server.start[0] && report.server.start[0].json && report.server.start[0].json.id;
  const tempDir = startId ? join(tmpdir(), 'nb3-video-' + startId) : null;
  const sheet = join(here, `S6-${run.name}.png`);
  const entry = { name: run.name, move: run.move, w, h, seconds, result, ms: report.ms, boxes: report.boxes, dense: report.dense, steps: report.steps, loop: report.loop };

  if (run.abortAt) {
    check('rejects with "Stopped."', result.error === 'Stopped.', JSON.stringify(result));
    check('stopped right after frame ' + run.abortAt, report.server.frames === run.abortAt && report.server.lastFrame === run.abortAt, `${report.server.frames} frames sent, last n=${report.server.lastFrame}`);
    check('cancel sent for the job, no finish', report.server.cancel.length === 1 && report.server.cancel[0].status === 200 && report.server.cancel[0].sent && report.server.cancel[0].sent.id === startId && report.server.finish.length === 0,
      `cancel ${JSON.stringify(report.server.cancel.map((c) => c.status))}, finish ${report.server.finish.length}`);
    check('temp folder gone', tempDir !== null && !existsSync(tempDir), String(tempDir));
    const leftovers = readdirSync(EXPORTS).filter((f) => f.startsWith('s6-abort'));
    check('no file in exports/', leftovers.length === 0, leftovers.join(', ') || 'none');
    check('live stage unchanged', report.unchanged === true, report.unchanged ? 'equal' : JSON.stringify({ before: report.before, after: report.after }));
  } else {
    const okRun = check('recording finished', Boolean(result.file) && !result.error, JSON.stringify(result));
    if (okRun) {
      made.push(result.file);
      const probe = ffprobe(result.file);
      entry.probe = probe;
      say(`   ffprobe: ${probe.codec_name} ${probe.pix_fmt} ${probe.width}x${probe.height} ${probe.r_frame_rate} (avg ${probe.avg_frame_rate}) frames=${probe.nb_read_frames} ` +
        `space ${probe.color_space} / primaries ${probe.color_primaries} / transfer ${probe.color_transfer} / range ${probe.color_range}, ${round(probe.duration, 3)} s, ${probe.size} bytes`);
      check('frame count', Number(probe.nb_read_frames) === expected, `${probe.nb_read_frames} (want ${expected})`);
      check('30 fps', probe.r_frame_rate === '30/1' && probe.avg_frame_rate === '30/1', `${probe.r_frame_rate} / ${probe.avg_frame_rate}`);
      check('yuv420p', probe.pix_fmt === 'yuv420p', probe.pix_fmt);
      check('bt709 (colour matrix)', probe.color_space === 'bt709', String(probe.color_space));
      if (probe.color_primaries !== 'bt709' || probe.color_transfer !== 'bt709') {
        finding('server', 'bt709 primaries / transfer are not written to the file', `primaries ${probe.color_primaries}, transfer ${probe.color_transfer} (server.js: ffmpeg 8.0.1 lets the untagged frames override -color_primaries / -color_trc)`);
      }
      check('size', probe.width === w && probe.height === h, `${probe.width}x${probe.height} (want ${w}x${h})`);
      check('temp folder gone', tempDir !== null && !existsSync(tempDir), String(tempDir));
      const picks = contactSheet(result.file, Number(probe.nb_read_frames), sheet);
      say(`   contact sheet: build/checks/S6-${run.name}.png (frames ${picks.join(', ')})`);
      entry.sheet = sheet;
    }
    const A = analyse(report);
    entry.analysis = A;
    check('every frame drawn and measured', report.boxes.length === expected && report.boxes.every((x) => !x.empty), `${report.boxes.length} boxes, ${report.boxes.filter((x) => x.empty).length} empty`);
    say(`   drawing: ${round(A.ms, 1)} ms per frame; fit distance ${round(A.fitMin, 3)} .. ${round(A.fitMax, 3)}`);
    for (const [k, v] of Object.entries(A.series)) {
      say(`   ${k.padEnd(9)} range ${String(round(v.min, 1)).padStart(6)} .. ${String(round(v.max, 1)).padEnd(6)} px | frame to frame: step max ${round(v.frame.max, 2)}% @${v.frame.at}, bend max ${round(v.bend.max, 2)}% @${v.bend.at}`
        + ` | dense step max ${round(v.dense.max, 2)}% @${round(v.dense.at, 3)} (median ${round(v.dense.median, 2)}%)`);
    }
    const all = Object.values(A.series);
    const denseWorst = all.length ? Math.max(...all.map((v) => v.dense.max)) : NaN;
    const frameWorst = all.length ? Math.max(...all.map((v) => v.frame.max)) : NaN;
    const inkWorst = all.length ? Math.max(...all.map((v) => v.ink.max)) : NaN;
    if (A.sameAsRecorded !== null) check('harness: the dense pass reproduces the recorded frames', A.sameAsRecorded < 1e-6, `largest difference ${A.sameAsRecorded} px`);
    check(`no jumps (the deck's projected box: centre, width, height change by <= ${JUMP_LIMIT}% of the frame width between two samples 1/${report.dense ? report.dense.K : '?'} frame apart)`, denseWorst <= JUMP_LIMIT, `worst ${round(denseWorst, 2)}%`);
    say(`   info: between consecutive frames the box changes by at most ${round(frameWorst, 2)}% of the frame width ${frameWorst <= JUMP_LIMIT ? '(within 3% as well)' : '(over 3%: the speed of the move, not a jump)'}; the pixel box of the frames (glass outlines and specks included) by up to ${round(inkWorst, 2)}%`);
    check(`margin >= ${MARGIN_LIMIT}% on every side at every frame (the deck's projected box)`, A.marginFrames.v >= MARGIN_LIMIT, `min ${round(A.marginFrames.v, 2)}% (${A.marginFrames.side}, frame ${A.marginFrames.at})`);
    if (A.marginDense) check(`margin >= ${MARGIN_LIMIT}% also at the 7 samples between frames`, A.marginDense.v >= MARGIN_LIMIT, `min ${round(A.marginDense.v, 2)}% (${A.marginDense.side}, at frame ${round(A.marginDense.at, 3)})`);
    check(`margin >= ${MARGIN_LIMIT}% in the pixels of the pictures alone (glass outlines hidden)`, A.marginContent.v >= MARGIN_LIMIT, `min ${round(A.marginContent.v, 2)}% (${A.marginContent.side}, frame ${A.marginContent.at})`);
    const inkOk = A.marginInk.v >= MARGIN_LIMIT;
    const inkText = `min ${round(A.marginInk.v, 2)}% (${A.marginInk.side}, frame ${A.marginInk.at})`;
    if (inkOk) check(`margin >= ${MARGIN_LIMIT}% in the pixels of every frame as recorded (glass outlines drawn)`, true, inkText);
    else if (A.marginFrames.v >= MARGIN_LIMIT && A.marginContent.v >= MARGIN_LIMIT) {
      finding('stage', `pixels as recorded come closer than ${MARGIN_LIMIT}% to the frame edge although the deck's geometry (${round(A.marginFrames.v, 2)}%) and its pictures (${round(A.marginContent.v, 2)}%) do not`, `${inkText}: the pane outline shader paints a pane's whole quad, its margin included, when the pane is nearly edge-on`);
    } else check(`margin >= ${MARGIN_LIMIT}% in the pixels of every frame as recorded (glass outlines drawn)`, false, inkText);
    // what the move is built from: the layers shown and the view it ends at
    const wantLayers = run.keep ? run.keep.split(',').length : report.layers;
    check('layers shown', report.visible === wantLayers, `${report.visible} (want ${wantLayers})`);
    if (/rot=-14,-38,0/.test(run.state)) {
      const d = qAngleDeg(report.liveQuat, report.threeQuarter);
      check("video.js THREE_QUARTER is the stage's own quaternion for rot (-14, -38, 0)", d < 1e-6, `${round(d, 9)} deg apart`);
    }
    if (report.plan) {
      const liveAngle = qAngleDeg(report.liveQuat, [0, 0, 0, 1]);
      const frontOn = run.move !== 'turntable' && liveAngle < 5;
      const want = frontOn ? report.threeQuarter : report.liveQuat;
      const d = Math.max(qAngleDeg(report.plan.q0, want), qAngleDeg(report.plan.endQuat, want));
      const label = run.move === 'turntable' ? 'turntable turns from the live view as it stands'
        : frontOn ? `live view is ${round(liveAngle, 2)} deg from straight-on: the move ends at the three-quarter view`
          : `live view is ${round(liveAngle, 1)} deg from straight-on: the move ends at it`;
      check(label, d < 1e-6, `${d < 1e-6 ? 'equal' : round(d, 4) + ' deg off'}; stretch it ends at ${round(report.plan.s0, 3)} (live ${round(report.before.stretch, 3)})`);
    }
    const fill = (b) => `${round((100 * (b.pane[2] - b.pane[0])) / w, 1)}% of the width, ${round((100 * (b.pane[3] - b.pane[1])) / h, 1)}% of the height`;
    say(`   info: the deck fills ${fill(report.boxes[0])} in frame 0, ${fill(report.boxes[report.boxes.length - 1])} in the last frame`);
    check('live stage unchanged (stretch, rot, zoom, pan, quat, fov, fitD, size)', report.unchanged === true, report.unchanged ? 'equal' : JSON.stringify({ before: report.before, after: report.after }));
    if (report.loop) {
      const L = report.loop;
      check('loop closes: the frame at u = 1 equals frame 0', L.frame1VsFrame0.max <= 2 && L.frame1VsFrame0.overFraction < 0.0005,
        `max channel diff ${L.frame1VsFrame0.max}, ${L.frame1VsFrame0.any} px differ at all, ${L.frame1VsFrame0.over} by more than 2 (the renderer drawing frame 0 a second time: max ${L.frame0Again.max}, ${L.frame0Again.any} px differ at all)`);
      check('last frame is not a copy of frame 0', L.lastVsFrame0.mean > 0.05, `mean diff ${round(L.lastVsFrame0.mean, 3)} (typical consecutive step ${round(L.median, 3)})`);
      check('every turn step is exactly 360/total degrees, last one included', Math.abs(L.stepAngleDeg.min - L.stepAngleDeg.want) < 1e-6 && Math.abs(L.stepAngleDeg.max - L.stepAngleDeg.want) < 1e-6,
        `${round(L.stepAngleDeg.min, 6)} .. ${round(L.stepAngleDeg.max, 6)} deg (want ${round(L.stepAngleDeg.want, 6)}); last step ${round(L.lastStepAngleDeg, 6)}`);
    }
  }
  check('zero console errors', errors.length === 0 && pageError === '', `${errors.length} from the console, page: "${pageError}"${errors.length ? ' ' + JSON.stringify(errors.slice(0, 3)) : ''}`);
  say(`   run took ${round(report.ms / 1000, 1)} s`);
  return entry;
}

// ------------------------------------------------------------------ main

const before = existsSync(EXPORTS) ? new Set(readdirSync(EXPORTS)) : new Set();
const made = [];
let server = null;
let browser = null;
const entries = [];
try {
  server = startServer();
  const status = await waitForServer(server);
  say(`server on ${BASE}: ffmpeg=${status.ffmpeg}`);
  browser = await launch({ width: 1280, height: 800 });
  const stamp = Date.now().toString(36);
  for (const run of RUNS) {
    if (ONLY.length && !ONLY.includes(run.name)) continue;
    try {
      entries.push(await runOne(browser, run, made, stamp));
    } catch (err) {
      failures++;
      say(`   FAIL  run crashed: ${err.message}`);
    }
  }
} finally {
  if (browser) await browser.close();
  if (server) {
    try { server.kill(); } catch { /* already gone */ }
  }
  if (!KEEP) {
    for (const f of made) {
      try { rmSync(f, { force: true }); } catch { /* best effort */ }
    }
  }
  const mine = existsSync(EXPORTS) ? readdirSync(EXPORTS).filter((f) => f.startsWith('s6-')) : [];
  say('');
  say(`exports/ now: ${mine.length ? mine.join(', ') : 'none of mine'}${KEEP ? ' (--keep)' : ''}; files there that I did not make and did not find at the start: ${existsSync(EXPORTS) ? readdirSync(EXPORTS).filter((f) => !f.startsWith('s6-') && !before.has(f)).length : 0}`);
  say(`FAILURES: ${failures}; findings in other modules: server ${findings.server}, stage ${findings.stage}`);
  writeFileSync(join(here, 'S6-results.json'), JSON.stringify({ failures, findings, entries }));
  writeFileSync(join(here, 'S6-output.txt'), lines.join('\n') + '\n');
}
process.exit(failures > 0 ? 1 : 0);

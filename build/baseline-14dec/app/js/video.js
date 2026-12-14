// video.js — "Record a move" (MAIN.md §6). The studio draws a camera move frame by frame with
// stage.renderStill(), sends every frame to its own server, and the server makes the MP4 with ffmpeg
// (NB3.md §2, "Video"). Orientations are plain arrays [x, y, z, w], the order stage.getQuat() gives.
import { slug } from './model.js';

const TAU = Math.PI * 2;
const RAD = Math.PI / 180;
const FRONT = Object.freeze([0, 0, 0, 1]);
const FRONT_ON = 5 * RAD; // a live view this close to straight-on has nothing to swing open to: `open` and `openTurn` use the three-quarter view
const OPEN_ENDS_AT = 0.85; // `open`: the move takes the first 85% of the frames, the last 15% holds the end pose
const OPEN_SHARE = 0.4; // `openTurn`: the opening takes the first 40%, the turn the other 60%
const YIELD_EVERY = 4; // frames between two breaths for the page
const MIN_SIDE = 16;
const MAX_SIDE = 4096;
const MAX_FRAMES = 3600;
const DOWN = 'The studio server is not answering. Start it with start-studio.bat.';

/** The three moves `recordVideo` knows. */
export const MOVES = Object.freeze(['turntable', 'open', 'openTurn']);

// ------------------------------------------------------------------ small maths

const easeInOutCubic = (k) => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const lerp = (a, b, k) => a + (b - a) * k;

/** Hamilton product a·b of two [x, y, z, w] quaternions (b is applied first, as three.js does). */
function qMul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] + a[1] * b[3] + a[2] * b[0] - a[0] * b[2],
    a[3] * b[2] + a[2] * b[3] + a[0] * b[1] - a[1] * b[0],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

/** Unit quaternion for a turn of `angle` radians about the axis (x, y, z). */
function qAxisAngle(x, y, z, angle) {
  const s = Math.sin(angle / 2);
  return [x * s, y * s, z * s, Math.cos(angle / 2)];
}

function qNormalize(q) {
  const len = Math.hypot(q[0], q[1], q[2], q[3]) || 1;
  return [q[0] / len, q[1] / len, q[2] / len, q[3] / len];
}

/** The angle in radians between an orientation and straight-on (the identity), 0 to π. */
function qAngleFromFront(q) {
  return 2 * Math.acos(Math.min(1, Math.abs(q[3])));
}

/**
 * UI angles in degrees (the studio's rot.x, rot.y, rot.z) to the stage's quaternion [x, y, z, w]:
 * Euler(-x, y, -z, 'XYZ'), i.e. Rx(-x) · Ry(y) · Rz(-z) (ENGINE.md §3, rig.js `uiToQuat`).
 */
function qFromUi(x, y, z) {
  return qNormalize(qMul(qMul(qAxisAngle(1, 0, 0, -x * RAD), qAxisAngle(0, 1, 0, y * RAD)), qAxisAngle(0, 0, 1, -z * RAD)));
}

/** The three-quarter view preset, UI angles (-14, -38, 0) (rig.js PRESETS.threeQuarter), as the stage's quaternion. */
export const THREE_QUARTER = Object.freeze(qFromUi(-14, -38, 0));

/** Spherical interpolation from a to b along the shorter arc. */
function qSlerp(a, b, k) {
  let cos = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const sign = cos < 0 ? -1 : 1;
  cos *= sign;
  let ka = 1 - k;
  let kb = k;
  if (cos < 0.9995) {
    const omega = Math.acos(cos);
    const sin = Math.sin(omega);
    ka = Math.sin((1 - k) * omega) / sin;
    kb = Math.sin(k * omega) / sin;
  }
  kb *= sign;
  return qNormalize([ka * a[0] + kb * b[0], ka * a[1] + kb * b[1], ka * a[2] + kb * b[2], ka * a[3] + kb * b[3]]);
}

// ------------------------------------------------------------------ the moves

/**
 * How far the deck opens when nothing better is known: a fan about 1.7 pictures deep whatever the layer
 * count (MAIN §1.3; 0.6 and 0.55 are ENGINE §4's FAN_END and GAP_FAN). 13 layers → 0.27, 4 and fewer → 0.6.
 * @param {number} n number of visible layers.
 * @returns {number} a stretch from 0.18 to 0.6.
 */
export function openStretch(n) {
  const k = Math.pow(1.7 / Math.max(1, n - 1) / 0.55, 1 / 1.7);
  return 0.6 * Math.min(1, Math.max(0.3, k));
}

/**
 * The deck's state at progress u of a move, as a function. Pure: the only thing it asks the stage is
 * how far the camera must stand, through `dist`.
 * @param {object} p
 * @param {string} p.move 'turntable', 'open' or 'openTurn'.
 * @param {number[]} p.q0 the orientation the move ends at (turntable: starts at).
 * @param {number} p.s0 the stretch the move ends at (turntable: has all along).
 * @param {(quat: number[], stretch: number, fit?: string) => number} p.dist the camera fit distance of a state.
 * @returns {(u: number) => {quat: number[], stretch: number, fit: string|undefined, fitD: number}} the state at u (0…1).
 */
export function planMove({ move, q0, s0, dist }) {
  if (move === 'turntable') {
    // about the deck's own vertical axis (post-multiply), one steady distance for the whole turn
    const dTurn = dist(q0, s0, 'turn');
    return (u) => ({ quat: qMul(q0, qAxisAngle(0, 1, 0, TAU * u)), stretch: s0, fit: 'turn', fitD: dTurn });
  }
  const dFlat = dist(FRONT, 0);
  const dOpen = dist(q0, s0);
  if (move === 'open') {
    return (u) => {
      const e = easeInOutCubic(Math.min(1, u / OPEN_ENDS_AT));
      const quat = qSlerp(FRONT, q0, e);
      const stretch = s0 * e;
      // the eased distance, never closer than the exact fit of the state being drawn: a straight blend of the two end
      // distances can fall short in between (a wall, or a deck of one to three layers) and the deck would poke out
      return { quat, stretch, fit: undefined, fitD: Math.max(lerp(dFlat, dOpen, e), dist(quat, stretch)) };
    };
  }
  if (move === 'openTurn') {
    const dTurn = dist(q0, s0, 'turn');
    return (u) => {
      if (u < OPEN_SHARE) {
        const e = easeInOutCubic(u / OPEN_SHARE);
        const quat = qSlerp(FRONT, q0, e);
        const stretch = s0 * e;
        // The opening's own distance, eased on to the turn's steady one across the whole opening. The camera's
        // sideways offset is not ours to set: the stage computes it for the state it draws, one way for a still
        // pose and another (the middle of the whole turn) for fit 'turn'. Switching between the two at the end of
        // the opening moves the deck sideways by several percent of the frame in one frame (measured), so the
        // opening asks for the turn's offset from its first frame: one continuous function all the way. As in `open`
        // the distance is never closer than the exact fit of the state being drawn (here: its turn fit).
        const own = lerp(dFlat, dOpen, e);
        return { quat, stretch, fit: 'turn', fitD: Math.max(lerp(own, dTurn, e), dist(quat, stretch, 'turn')) };
      }
      const v = (u - OPEN_SHARE) / (1 - OPEN_SHARE);
      return { quat: qMul(q0, qAxisAngle(0, 1, 0, TAU * v)), stretch: s0, fit: 'turn', fitD: dTurn };
    };
  }
  throw new Error('Unknown move "' + move + '". Use turntable, open or openTurn.');
}

// ------------------------------------------------------------------ the recording

function stopped() {
  return new Error('Stopped.');
}

function whole(v, lo, hi) {
  return typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
}

/**
 * Reads the live stage once and plans every frame of a move. Nothing is drawn or sent.
 * @param {object} p
 * @param {object} p.stage the Stage.
 * @param {object} p.store the store.
 * @param {string} p.move 'turntable', 'open' or 'openTurn'.
 * @param {number} p.seconds length of the video.
 * @param {{w: number, h: number}} p.size video size in px.
 * @param {number} [p.fps] frames per second (default 30).
 * @returns {{total: number, fps: number, width: number, height: number, name: string, q0: number[], s0: number, spec: (i: number) => object}}
 *   `spec(i)` is what `stage.renderStill` is given for frame i (0-based; `spec(total)` is the frame at u = 1,
 *   which a turntable does not draw because it equals frame 0). `q0` and `s0` are the orientation and stretch the
 *   move ends at (a turntable: has all along); for `open` and `openTurn` a live view within 5 degrees of straight-on
 *   is swapped for the three-quarter view, since there is nothing to swing open to.
 */
export function prepareRecording({ stage, store, move, seconds, size, fps = 30 }) {
  if (!MOVES.includes(move)) throw new Error('Unknown move "' + move + '". Use turntable, open or openTurn.');
  const width = size && size.w;
  const height = size && size.h;
  if (!whole(width, MIN_SIDE, MAX_SIDE) || !whole(height, MIN_SIDE, MAX_SIDE)) {
    throw new Error('The width and height must be from ' + MIN_SIDE + ' to ' + MAX_SIDE + ' pixels.');
  }
  if (!whole(fps, 1, 60)) throw new Error('The frame rate must be from 1 to 60.');
  const total = Math.round(Number(seconds) * fps);
  if (!whole(total, 1, MAX_FRAMES)) throw new Error('The video must be at least one frame and at most ' + MAX_FRAMES + ' frames long.');
  const { doc, view } = store.state;
  if (!doc) throw new Error('Open a picture first.');
  const n = doc.layers.filter((layer) => layer.visible).length;
  if (n === 0) throw new Error('Show at least one layer to record a move.');

  // the live state, taken once
  let q0 = qNormalize(stage.getQuat());
  const arrangement = view.arrangement;
  const fov = view.fov;
  const showSheets = view.showSheets;
  let s0 = view.stretch;
  if (move !== 'turntable') {
    if (s0 < 0.05) s0 = openStretch(n); // a flat deck still has to open up
    if (qAngleFromFront(q0) < FRONT_ON) q0 = THREE_QUARTER; // straight-on: swing open to the three-quarter view instead
  }

  const dist = (quat, stretch, fit) => stage.fitDistance({ stretch, arrangement, quat, fov, width, height, fit });
  const frameAt = planMove({ move, q0, s0, dist });
  const spec = (i) => {
    const f = frameAt(i / total);
    return {
      width, height, stretch: f.stretch, arrangement, quat: f.quat, zoom: 1, pan: { x: 0, y: 0 }, fov,
      background: 'stage', showSheets, fit: f.fit, fitD: f.fitD,
    };
  };
  return { total, fps, width, height, name: slug(doc.name), q0, s0, spec };
}

/** One call to the studio server. Throws the server's own sentence, or the "not answering" one. */
async function call(url, init) {
  let res;
  try {
    res = await fetch(url, init);
  } catch {
    throw new Error(DOWN);
  }
  let json = null;
  try {
    json = await res.json();
  } catch { /* an answer that is not JSON is handled below */ }
  if (!res.ok) {
    throw new Error((json && typeof json.error === 'string' && json.error) || 'The studio server answered with an error (' + res.status + ').');
  }
  if (json === null || typeof json !== 'object') throw new Error('The studio server sent an answer the studio cannot read. Try again.');
  return json;
}

const postJson = (url, body) => call(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

function toPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('A frame could not be saved as a picture. Try a smaller size.'))), 'image/png');
  });
}

const breathe = () => new Promise((resolve) => setTimeout(resolve, 0));

/**
 * Records a camera move of the live deck as an MP4 (MAIN.md §6): draws every frame with `stage.renderStill`,
 * sends it to `/api/video/frame`, then asks the server to make the video. The live stage is left as it was.
 * Aborting `signal` stops the run at the next frame, cancels the job on the server and throws Error('Stopped.').
 * Any server error cancels the job and is thrown as the server's own sentence.
 * @param {object} o
 * @param {object} o.stage the Stage.
 * @param {object} o.store the store.
 * @param {string} o.move 'turntable' (one full turn as it stands), 'open' (flat to the live view, or to the three-quarter view
 *   when the live view is straight-on) or 'openTurn' (open, then one turn).
 * @param {number} o.seconds length of the video.
 * @param {{w: number, h: number}} o.size video size in px.
 * @param {number} [o.fps] frames per second (default 30).
 * @param {(e: {frame: number, total: number}) => void} [o.onProgress] called after every frame is sent.
 * @param {AbortSignal} [o.signal] aborts the recording.
 * @returns {Promise<{url: string, file: string}>} where the video can be played, and the file on disk.
 */
export async function recordVideo({ stage, store, move, seconds, size, fps = 30, onProgress, signal }) {
  const plan = prepareRecording({ stage, store, move, seconds, size, fps });
  if (signal && signal.aborted) throw stopped();
  const { total, width, height } = plan;
  let id = null;
  try {
    ({ id } = await postJson('/api/video/start', { fps: plan.fps, width, height, frames: total, name: plan.name }));
    for (let i = 0; i < total; i++) {
      if (signal && signal.aborted) throw stopped();
      const canvas = stage.renderStill(plan.spec(i));
      if (canvas.width !== width || canvas.height !== height) {
        throw new Error('This computer cannot draw ' + width + ' × ' + height + ' pixels. Pick a smaller size.');
      }
      const blob = await toPng(canvas);
      canvas.width = 0; // lets the browser free the picture now
      canvas.height = 0;
      await call('/api/video/frame?id=' + encodeURIComponent(id) + '&n=' + (i + 1), { method: 'POST', headers: { 'Content-Type': 'image/png' }, body: blob });
      if (onProgress) {
        try {
          onProgress({ frame: i + 1, total });
        } catch { /* a progress display must not stop a recording */ }
      }
      if (i % YIELD_EVERY === YIELD_EVERY - 1) await breathe();
    }
    if (signal && signal.aborted) throw stopped();
    const done = await postJson('/api/video/finish', { id });
    id = null; // the server forgets a finished job
    if (typeof done.file !== 'string' || typeof done.url !== 'string') throw new Error('The studio server sent an answer the studio cannot read. Try again.');
    return { url: done.url, file: done.file };
  } catch (err) {
    if (id) {
      try {
        await postJson('/api/video/cancel', { id });
      } catch { /* the job may already be gone; the temp folder is the server's to clean */ }
    }
    throw err;
  } finally {
    try {
      stage.renderNow();
    } catch { /* nothing more to do for the live view */ }
  }
}

// rig.js — the deck's orientation, zoom and pan, and the camera fit (ENGINE.md §5, §6).
// Pure helpers (angle conversion, fit distance, camera pose, zoom about a point) plus the Rig
// class that holds the state and the glides (presets, framing, inertia, spin). No DOM, no store.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

export const ORBIT_SPEED = 0.0055; // rad per CSS px of drag
export const SPIN_DEG_PER_S = 20;
export const SMOOTH = 12; // 1/s, layout and fit smoothing
export const FIT_MARGIN = 1.06;
export const ZOOM_MIN = 0.2;
export const ZOOM_MAX = 20;
export const FOV_MIN = 8;
export const FOV_MAX = 80;
export const DRAG_THRESHOLD = 4; // px of travel before a press becomes a drag (and stops being a click)
export const DEFAULT_INSETS = Object.freeze({ top: 16, right: 16, bottom: 96, left: 64 });
export const NO_INSETS = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });
/** View presets in the UI angle convention [x, y, z] degrees. */
export const PRESETS = Object.freeze({
  front: [0, 0, 0],
  back: [0, 180, 0],
  right: [0, -90, 0],
  left: [0, 90, 0],
  top: [-90, 0, 0],
  bottom: [90, 0, 0],
  threeQuarter: [-14, -38, 0],
});

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const AX = new THREE.Vector3(1, 0, 0);
const AY = new THREE.Vector3(0, 1, 0);
const AZ = new THREE.Vector3(0, 0, 1);
const _euler = new THREE.Euler();
const _qa = new THREE.Quaternion();
const _qb = new THREE.Quaternion();
const _qc = new THREE.Quaternion();

/**
 * Limits a number to a range.
 * @param {number} v the value.
 * @param {number} lo the lowest result.
 * @param {number} hi the highest result.
 * @returns {number} v, or the nearer limit.
 */
export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Ease in and out, cubic.
 * @param {number} k progress 0…1.
 * @returns {number} eased progress 0…1.
 */
export function easeInOutCubic(k) {
  return k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
}

/**
 * Rounds to a number of decimals and turns -0 into 0.
 * @param {number} v the value.
 * @param {number} digits decimals to keep.
 * @returns {number} the rounded value.
 */
export function roundTo(v, digits) {
  const k = 10 ** digits;
  return Math.round(v * k) / k + 0;
}

/**
 * UI angles (degrees, CSS convention seen from the front) to a quaternion: Euler(-x, y, -z, 'XYZ').
 * @param {{x: number, y: number, z: number}} rot angles in degrees.
 * @param {THREE.Quaternion} [out] receives the result.
 * @returns {THREE.Quaternion} out.
 */
export function uiToQuat(rot, out = new THREE.Quaternion()) {
  _euler.set(-RAD * (rot.x || 0), RAD * (rot.y || 0), -RAD * (rot.z || 0), 'XYZ');
  return out.setFromEuler(_euler);
}

// -180 < result <= 180, so a half turn reads +180 (the back preset is 0,180,0), never -180
const wrap180 = (a) => {
  const w = a - 360 * Math.round(a / 360);
  return w <= -180 + 1e-9 ? w + 360 : w;
};
const angleGap = (a, b) => Math.abs(wrap180(a - b));

/**
 * One orientation has two Euler triples in XYZ order: the canonical one (|ry| <= 90) and its twin
 * (rx + 180, 180 - ry, rz + 180). The canonical triple alone makes a turn of 95 degrees about Y read
 * (180, 85, 180), so an always-visible angle field would jump by 180 as the turn passes 90. With the
 * previous values known, this picks whichever of the two is nearest to them, so the numbers carry on
 * (0, 95, 0). The orientation is exactly the same either way. All three angles come back wrapped to
 * -180…180.
 * @param {number} rx canonical rx in degrees (UI convention).
 * @param {number} ry canonical ry in degrees.
 * @param {number} rz canonical rz in degrees.
 * @param {{rx: number, ry: number, rz: number}|{x: number, y: number, z: number}|null} [prev] the values stored
 *   before this reading, as rx/ry/rz (layers) or x/y/z (the deck).
 * @returns {{rx: number, ry: number, rz: number}} the chosen triple.
 */
export function compatibleAngles(rx, ry, rz, prev) {
  const canon = { rx: wrap180(rx), ry: wrap180(ry), rz: wrap180(rz) };
  if (!prev) return canon;
  const p = 'rx' in prev ? prev : { rx: prev.x, ry: prev.y, rz: prev.z };
  if (!Number.isFinite(p.rx + p.ry + p.rz)) return canon;
  const twin = { rx: wrap180(rx + 180), ry: wrap180(180 - ry), rz: wrap180(rz + 180) };
  const away = (a) => angleGap(a.rx, p.rx) + angleGap(a.ry, p.ry) + angleGap(a.rz, p.rz);
  return away(twin) < away(canon) - 1e-9 ? twin : canon;
}

/**
 * Quaternion back to UI angles in degrees: the 'XYZ' Euler split (y within ±90), or with `prev` the
 * equivalent triple nearest the previous values (see compatibleAngles).
 * @param {THREE.Quaternion} q a unit quaternion.
 * @param {{x: number, y: number, z: number}} [out] receives the result.
 * @param {{x: number, y: number, z: number}|null} [prev] the angles stored before this reading.
 * @returns {{x: number, y: number, z: number}} out.
 */
export function quatToUi(q, out = { x: 0, y: 0, z: 0 }, prev = null) {
  _euler.setFromQuaternion(q, 'XYZ');
  const x = -DEG * _euler.x || 0;
  const y = DEG * _euler.y || 0;
  const z = -DEG * _euler.z || 0;
  if (!prev) {
    out.x = x;
    out.y = y;
    out.z = z;
    return out;
  }
  const a = compatibleAngles(x, y, z, prev);
  out.x = a.rx;
  out.y = a.ry;
  out.z = a.rz;
  return out;
}

let _pts = new Float64Array(36 * 4 * 16 * 3); // the rotated pane corners as x, y, z triples (36 = one turntable turn)

/**
 * Writes the 4 corners of every sheet's pane (the sheet's target plus (±hw, ±hh, 0)), rotated by q, into
 * the point buffer. (ENGINE §5 fits the deck's box; the pane corners are the box corners whenever the
 * layout fills its box, as the fan and a full grid do, and they are exact when it does not: a last row
 * with fewer sheets, or sheets part way through the slide.)
 * @param {number[][]} targets the layout targets [x, y, z] of the visible sheets.
 * @param {number} hw pane half width.
 * @param {number} hh pane half height.
 * @param {{x: number, y: number, z: number, w: number}} q the deck orientation.
 * @param {number} at index of the first free point in the buffer.
 * @returns {number} the next free point index.
 */
function rotatedPanes(targets, hw, hh, q, at) {
  const { x, y, z, w } = q;
  const xx = x * x;
  const yy = y * y;
  const zz = z * z;
  const r00 = 1 - 2 * (yy + zz);
  const r01 = 2 * (x * y - w * z);
  const r02 = 2 * (x * z + w * y);
  const r10 = 2 * (x * y + w * z);
  const r11 = 1 - 2 * (xx + zz);
  const r12 = 2 * (y * z - w * x);
  const r20 = 2 * (x * z - w * y);
  const r21 = 2 * (y * z + w * x);
  const r22 = 1 - 2 * (xx + yy);
  let o = at * 3;
  for (let k = 0; k < targets.length; k++) {
    const t = targets[k];
    for (let c = 0; c < 4; c++) {
      const cx = t[0] + (c & 1 ? hw : -hw);
      const cy = t[1] + (c & 2 ? hh : -hh);
      const cz = t[2];
      _pts[o] = r00 * cx + r01 * cy + r02 * cz;
      _pts[o + 1] = r10 * cx + r11 * cy + r12 * cz;
      _pts[o + 2] = r20 * cx + r21 * cy + r22 * cz;
      o += 3;
    }
  }
  return at + targets.length * 4;
}

/**
 * The closed form of ENGINE §5 over the buffered points p: Ap = max(p.z + p.x/th), Am = max(p.z - p.x/th),
 * Bp = max(p.z + p.y/ts), Bm = max(p.z - p.y/ts). The smallest distance at which they all fit the safe
 * area is need = max((Ap + Am)/2, (Bp + Bm)/2); with the camera axis at off = (th(Ap - Am)/2, ts(Bp - Bm)/2)
 * the extents touch both sides of the limiting axis at that distance.
 * @param {number} count number of points in the buffer.
 * @param {number} th half-angle tangent of the safe area, horizontal.
 * @param {number} ts half-angle tangent of the safe area, vertical.
 * @returns {{need: number, x: number, y: number}} the distance and the closed-form axis position.
 */
function closedForm(count, th, ts) {
  let ap = -Infinity;
  let am = -Infinity;
  let bp = -Infinity;
  let bm = -Infinity;
  for (let i = 0; i < count; i++) {
    const px = _pts[i * 3];
    const py = _pts[i * 3 + 1];
    const pz = _pts[i * 3 + 2];
    ap = Math.max(ap, pz + px / th);
    am = Math.max(am, pz - px / th);
    bp = Math.max(bp, pz + py / ts);
    bm = Math.max(bm, pz - py / ts);
  }
  return { need: Math.max((ap + am) / 2, (bp + bm) / 2), x: (th * (ap - am)) / 2, y: (ts * (bp - bm)) / 2 };
}

/**
 * The camera-axis position along one axis that centres the projected points at distance D: the position
 * where the extent on one side equals the extent on the other (bisection on the exact perspective
 * projection; the difference falls steadily as the axis moves toward +).
 * @param {number} count number of points in the buffer.
 * @param {number} D camera distance.
 * @param {number} tan half-angle tangent of the safe area along this axis.
 * @param {number} axis 0 = x, 1 = y.
 * @returns {number} the axis position in world units.
 */
function centreAt(count, D, tan, axis) {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i < count; i++) {
    const v = _pts[i * 3 + axis];
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  for (let it = 0; it < 28; it++) {
    const mid = (lo + hi) / 2;
    let a = -Infinity;
    let b = -Infinity;
    for (let i = 0; i < count; i++) {
      const v = ((_pts[i * 3 + axis] - mid) / (Math.max(D - _pts[i * 3 + 2], 1e-6) * tan));
      if (v > a) a = v;
      if (-v > b) b = -v;
    }
    if (a > b) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

const ORIGIN = [[0, 0, 0]]; // an empty deck is fitted as one sheet in the middle

/**
 * The camera fit of ENGINE §5: the smallest distance at which the deck fits the safe area shrunk by FIT_MARGIN
 * (the margin is on the extent, so the limiting side fills 1/FIT_MARGIN of the safe area in every state, straight
 * on or turned, one layer or thirteen), and the sideways position of the camera axis that centres the deck's
 * picture there. In perspective the near end of a turned deck is bigger than the far end, so the picture's centre
 * is not the deck's centre. The distance is the closed form of §5 over the corners of every sheet's pane. The
 * position is the closed form refined at the distance actually used: on the axis with slack the closed-form
 * centre is off by tens of px in a deep deck (measured, see the report). With `turn` the points of the deck at
 * Q·qY(k·10°), k = 0…35, are all taken in, so a turntable keeps one steady distance and centre.
 * @param {object} p
 * @param {number[][]} p.targets the layout targets [x, y, z] of the visible sheets.
 * @param {number} p.hw pane half width in world units.
 * @param {number} p.hh pane half height in world units.
 * @param {THREE.Quaternion} p.quat deck orientation.
 * @param {number} p.fov vertical field of view in degrees.
 * @param {number} p.width canvas width in CSS px.
 * @param {number} p.height canvas height in CSS px.
 * @param {{top: number, right: number, bottom: number, left: number}} [p.insets] px covered by overlays.
 * @param {boolean} [p.turn] take the points of a full turn.
 * @param {boolean} [p.closedOnly] skip the refinement and return the closed-form position (for comparison).
 * @returns {{D: number, x: number, y: number, need: number, closed: {x: number, y: number}}} the distance
 *   before the zoom factor, the axis position, the closed-form distance (the same number as D) and the
 *   closed-form position.
 */
export function fitFor({ targets, hw, hh, quat, fov, width, height, insets = NO_INSETS, turn = false, closedOnly = false }) {
  const tv = Math.tan((fov * RAD) / 2);
  const safeW = Math.max(1, width - insets.left - insets.right);
  const safeH = Math.max(1, height - insets.top - insets.bottom);
  const th = (tv * safeW) / height;
  const ts = (tv * safeH) / height;
  const sheets = targets.length ? targets : ORIGIN;
  const room = sheets.length * 4 * (turn ? 36 : 1) * 3;
  if (_pts.length < room) _pts = new Float64Array(room);
  let count = rotatedPanes(sheets, hw, hh, quat, 0);
  if (turn) {
    for (let k = 1; k < 36; k++) {
      _qa.setFromAxisAngle(AY, k * 10 * RAD);
      _qb.copy(quat).multiply(_qa);
      count = rotatedPanes(sheets, hw, hh, _qb, count);
    }
  }
  // The margin acts on the extent: the closed form is solved for a safe area FIT_MARGIN times smaller, so the limiting
  // side ends up at 1/FIT_MARGIN of the real one wherever its corner stands (a margin on the distance would leave the
  // nearest pane of a deep deck with less room than the farthest).
  const c = closedForm(count, th / FIT_MARGIN, ts / FIT_MARGIN);
  const D = Math.max(c.need, 1e-3);
  return {
    D,
    x: closedOnly ? c.x : centreAt(count, D, th, 0),
    y: closedOnly ? c.y : centreAt(count, D, ts, 1),
    need: c.need,
    closed: { x: c.x, y: c.y },
  };
}

/**
 * The fit distance of ENGINE §5 alone (see fitFor).
 * @param {object} p the same fields as fitFor.
 * @returns {number} the fit distance, in world units, before the zoom factor.
 */
export function fitDistanceFor(p) {
  return fitFor({ ...p, closedOnly: true }).D;
}

/**
 * How far the safe area's centre sits from the canvas centre, in CSS px (x to the right, y down). The
 * stage shifts the camera's lens by this much instead of moving the camera, so the picture is centred
 * in the safe area at every depth (moving the camera sideways would be right only for the plane through
 * the deck's centre).
 * @param {{top: number, right: number, bottom: number, left: number}} insets px covered by overlays.
 * @returns {{x: number, y: number}} the shift.
 */
export function safeShift(insets) {
  return { x: (insets.left - insets.right) / 2, y: (insets.top - insets.bottom) / 2 };
}

/**
 * Camera position for a fit distance, fit offset, zoom and pan (ENGINE §5).
 * @param {object} p
 * @param {number} p.D camera distance, fitD / zoom.
 * @param {{x: number, y: number}} p.pan world-unit pan.
 * @param {{x: number, y: number}} p.off where the camera axis must sit to centre the deck's picture (fitFor).
 * @param {number} p.fov vertical field of view in degrees.
 * @param {number} p.height canvas height in CSS px.
 * @returns {{x: number, y: number, z: number, wpp: number}} camera position and world units per CSS px at the deck centre.
 */
export function cameraPose({ D, pan, off, fov, height }) {
  const wpp = (2 * D * Math.tan((fov * RAD) / 2)) / height;
  return { x: pan.x + off.x, y: pan.y + off.y, z: D, wpp };
}

/**
 * New zoom and pan after zooming by a factor with the point under the cursor held still (on the plane
 * through the deck's centre). The camera axis sits at pan + the fit offset and, through the lens shift,
 * appears at the safe area's centre; the cursor's world offset `o` is measured from there. The fit
 * offset does not change with zoom, so only pan moves: pan += o · (1 - D1/D0).
 * @param {object} p
 * @param {number} p.zoom current zoom.
 * @param {number} p.zoomNew wanted zoom (already clamped).
 * @param {{x: number, y: number}} p.pan current pan.
 * @param {{x: number, y: number}} p.cursor cursor in CSS px from the canvas top-left.
 * @param {number} p.fitD the fit distance in use.
 * @param {number} p.fov field of view in degrees.
 * @param {number} p.width canvas width in CSS px.
 * @param {number} p.height canvas height in CSS px.
 * @param {{top: number, right: number, bottom: number, left: number}} p.insets overlay insets in px.
 * @returns {{zoom: number, pan: {x: number, y: number}}} the new state.
 */
export function zoomAbout({ zoom, zoomNew, pan, cursor, fitD, fov, width, height, insets }) {
  const D0 = fitD / zoom;
  const D1 = fitD / zoomNew;
  const wpp0 = (2 * D0 * Math.tan((fov * RAD) / 2)) / height;
  const sh = safeShift(insets);
  const ox = wpp0 * (cursor.x - width / 2 - sh.x);
  const oy = wpp0 * (sh.y - (cursor.y - height / 2));
  const k = 1 - D1 / D0;
  return { zoom: zoomNew, pan: { x: pan.x + ox * k, y: pan.y + oy * k } };
}

/** Where the framing glide lands when no goal is given: pan 0,0 and zoom 1. */
const HOME = Object.freeze({ zoom: 1, x: 0, y: 0 });

/** Holds the deck orientation and view state, and moves it: drags, glides, inertia, spin. */
export class Rig {
  /** Starts at the front view, zoom 1, no pan. */
  constructor() {
    this.Q = new THREE.Quaternion();
    this.zoom = 1;
    this.pan = { x: 0, y: 0 };
    this.spin = false;
    this.pointerDown = false; // a pointer gesture is active: spin pauses
    this.target = null; // preset quaternion while gliding
    this.timed = null; // {q0, q1, t, ms}: a preset turn that takes a fixed time (the open-up move)
    this.framing = false; // pan and zoom glide to this.goal while true
    this.goal = { ...HOME }; // where the framing glide lands (frame)
    this.wx = 0; // inertia, rad/s about the screen x axis
    this.wy = 0; // inertia, rad/s about the screen y axis
    this.asked = null; // the UI angles a running preset glide was asked to land on
    this.landed = null; // set for one read when a glide lands: the exact UI angles that were asked for
    this._samples = [];
  }

  /** @returns {boolean} true while anything keeps moving by itself (glides, inertia, spin). */
  get busy() {
    return Boolean(this.target || this.timed || this.framing || this.wx !== 0 || this.wy !== 0 || (this.spin && !this.pointerDown));
  }

  /** Stops inertia, preset and framing glides. */
  cancelMotion() {
    this.target = null;
    this.timed = null;
    this.framing = false;
    this.wx = 0;
    this.wy = 0;
    this.asked = null;
    this.landed = null;
  }

  /**
   * Sets the orientation at once.
   * @param {THREE.Quaternion|number[]} q a quaternion or [x, y, z, w].
   */
  setQuat(q) {
    if (Array.isArray(q)) this.Q.set(q[0], q[1], q[2], q[3]);
    else this.Q.copy(q);
    this.Q.normalize();
  }

  /**
   * Sets the orientation from UI angles at once and cancels inertia and glides.
   * @param {{x: number, y: number, z: number}} rot angles in degrees.
   */
  setRot(rot) {
    uiToQuat(rot, this.Q);
    this.target = null;
    this.timed = null;
    this.wx = 0;
    this.wy = 0;
    this.asked = null;
    this.landed = null;
  }

  /**
   * @param {{x: number, y: number, z: number}} [out] receives the angles.
   * @returns {{x: number, y: number, z: number}} the orientation as UI angles in degrees.
   */
  getRot(out) {
    return quatToUi(this.Q, out);
  }

  /**
   * Turns about the fixed screen axes: Q = qY(ay) · qX(ax) · Q.
   * @param {number} ay radians about the screen y axis.
   * @param {number} ax radians about the screen x axis.
   */
  turn(ay, ax) {
    _qa.setFromAxisAngle(AX, ax);
    _qb.setFromAxisAngle(AY, ay);
    this.Q.premultiply(_qa).premultiply(_qb).normalize();
  }

  /**
   * Orbit drag: drag right turns the near face right, drag down turns it down.
   * @param {number} dx CSS px dragged to the right.
   * @param {number} dy CSS px dragged down.
   */
  orbit(dx, dy) {
    this.turn(dx * ORBIT_SPEED, dy * ORBIT_SPEED);
  }

  /**
   * Roll about the view axis: Q = qZ(-delta) · Q, so a clockwise drag turns the deck clockwise.
   * @param {number} delta screen-angle change in radians (clockwise positive).
   */
  roll(delta) {
    _qa.setFromAxisAngle(AZ, -delta);
    this.Q.premultiply(_qa).normalize();
  }

  /** A pointer gesture starts: stop everything that moves by itself and start sampling. */
  beginGesture() {
    this.pointerDown = true;
    this.cancelMotion();
    this._samples.length = 0;
  }

  /**
   * Records a drag step for the inertia estimate.
   * @param {number} dx CSS px moved in x.
   * @param {number} dy CSS px moved in y.
   * @param {number} now performance.now() in ms.
   */
  sample(dx, dy, now) {
    this._samples.push({ t: now, dx, dy });
    while (this._samples.length > 24 || (this._samples.length > 1 && now - this._samples[0].t > 400)) this._samples.shift();
  }

  /**
   * The gesture ends. When the pointer moved in the last 80 ms faster than 0.6 rad/s the deck keeps
   * turning with that angular velocity (never in instant mode).
   * @param {number} now performance.now() in ms.
   * @param {boolean} instant true = no inertia.
   */
  endGesture(now, instant) {
    this.pointerDown = false;
    this.wx = 0;
    this.wy = 0;
    if (instant) return;
    const recent = this._samples.filter((s) => now - s.t <= 80);
    this._samples.length = 0;
    if (recent.length === 0) return;
    const first = recent[0].t;
    const tPrev = Math.min(first - 8, now - 8);
    const dur = Math.max(now - tPrev, 8) / 1000;
    let sx = 0;
    let sy = 0;
    for (const s of recent) {
      sx += s.dx;
      sy += s.dy;
    }
    let wy = (sx * ORBIT_SPEED) / dur;
    let wx = (sy * ORBIT_SPEED) / dur;
    const speed = Math.hypot(wx, wy);
    if (speed <= 0.6) return;
    const cap = 20;
    if (speed > cap) {
      wx *= cap / speed;
      wy *= cap / speed;
    }
    this.wx = wx;
    this.wy = wy;
  }

  /**
   * Glides (or jumps) to a view preset. The orientation is SET from numbers here, so when the glide lands
   * `landed` holds exactly the preset's own angles, whatever route the glide took (the stage publishes them
   * as they are; the nearest-equivalent reading is for a deck turned by hand).
   * @param {string} name a key of PRESETS.
   * @param {boolean} instant true = jump.
   * @param {number} [ms] when above 0 the turn takes exactly this long with an ease in and out, instead
   *   of the open-ended exponential glide (the open-up move uses this to turn as the stack opens).
   * @returns {boolean} false for an unknown name.
   */
  toPreset(name, instant, ms = 0) {
    const p = PRESETS[name];
    if (!p) return false;
    this.wx = 0;
    this.wy = 0;
    this.target = null;
    this.timed = null;
    this.asked = { x: p[0], y: p[1], z: p[2] };
    this.landed = null;
    const q = uiToQuat(this.asked, new THREE.Quaternion());
    if (instant) {
      this.Q.copy(q);
      this.landed = this.asked;
    } else if (ms > 0) this.timed = { q0: this.Q.clone(), q1: q, t: 0, ms };
    else this.target = q;
    return true;
  }

  /**
   * Glides (or jumps) to UI angles, as toPreset does for a preset; `landed` then holds exactly these angles.
   * @param {{x: number, y: number, z: number}} rot angles in degrees.
   * @param {boolean} instant true = jump.
   */
  toRot(rot, instant) {
    this.wx = 0;
    this.wy = 0;
    this.target = null;
    this.timed = null;
    this.asked = { x: rot.x, y: rot.y, z: rot.z };
    this.landed = null;
    const q = uiToQuat(this.asked, new THREE.Quaternion());
    if (instant) {
      this.Q.copy(q);
      this.landed = this.asked;
    } else this.target = q;
  }

  /**
   * Glides (or jumps) pan and zoom to a goal: by default pan 0,0 and zoom 1.
   * @param {boolean} instant true = jump.
   * @param {{zoom: number, x: number, y: number}} [goal] the zoom and the pan to land on.
   */
  frame(instant, goal = HOME) {
    this.goal = { zoom: clamp(goal.zoom, ZOOM_MIN, ZOOM_MAX), x: goal.x, y: goal.y };
    if (instant) {
      this.pan.x = this.goal.x;
      this.pan.y = this.goal.y;
      this.zoom = this.goal.zoom;
      this.framing = false;
    } else {
      this.framing = true;
    }
  }

  /**
   * Advances inertia, the preset glide, spin and the framing glide.
   * @param {number} dt seconds.
   * @param {boolean} instant true = glides jump to their end, no inertia.
   * @returns {boolean} true when the orientation, zoom or pan changed.
   */
  step(dt, instant) {
    let changed = false;
    if (this.timed) {
      const tm = this.timed;
      tm.t += dt * 1000;
      const k = instant ? 1 : Math.min(1, tm.t / tm.ms);
      this.Q.slerpQuaternions(tm.q0, tm.q1, easeInOutCubic(k)).normalize();
      if (k >= 1) {
        this.Q.copy(tm.q1);
        this.timed = null;
        this.landed = this.asked;
      }
      changed = true;
    } else if (this.target) {
      const a = instant ? 1 : 1 - Math.exp(-dt * 10);
      this.Q.slerp(this.target, a);
      if (instant || this.Q.angleTo(this.target) < 0.0005) {
        this.Q.copy(this.target);
        this.target = null;
        this.landed = this.asked;
      }
      changed = true;
    } else if (!this.pointerDown) {
      if (this.wx !== 0 || this.wy !== 0) {
        if (instant || Math.hypot(this.wx, this.wy) < 0.02) {
          this.wx = 0;
          this.wy = 0;
        } else {
          this.turn(this.wy * dt, this.wx * dt);
          const k = Math.exp(-dt * 5);
          this.wx *= k;
          this.wy *= k;
          changed = true;
        }
      }
      if (this.spin && dt > 0) {
        _qc.setFromAxisAngle(AY, SPIN_DEG_PER_S * RAD * dt);
        this.Q.multiply(_qc).normalize();
        changed = true;
      }
    }
    if (this.framing) {
      const G = this.goal;
      const a = instant ? 1 : 1 - Math.exp(-dt * 10);
      this.pan.x += (G.x - this.pan.x) * a;
      this.pan.y += (G.y - this.pan.y) * a;
      this.zoom = G.zoom * Math.exp(Math.log(this.zoom / G.zoom) * (1 - a));
      const near = Math.abs(this.pan.x - G.x) < 1e-5 && Math.abs(this.pan.y - G.y) < 1e-5
        && Math.abs(Math.log(this.zoom / G.zoom)) < 1e-4;
      if (instant || near) {
        this.pan.x = G.x;
        this.pan.y = G.y;
        this.zoom = G.zoom;
        this.framing = false;
      }
      changed = true;
    }
    return changed;
  }
}

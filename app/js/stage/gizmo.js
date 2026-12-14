// gizmo.js — TransformControls on the selected layer's pivot: full X, Y, Z (ENGINE.md §10).
import * as THREE from 'three';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { clamp } from './rig.js';

const MODES = { move: 'translate', rotate: 'rotate', scale: 'scale' };
const LABELS = { translate: 'Move layer', rotate: 'Rotate layer', scale: 'Scale layer' };
const KEYS = { translate: ['x', 'y', 'z'], rotate: ['rx', 'ry', 'rz'], scale: ['sx', 'sy'] };
const DRAW_LAST = 100000;
const SCALE_MIN = 0.01;
const SCALE_MAX = 10;
const SNAP_DEG = 15;

// The studio's axis colours (the nav cube uses the same), the neutral grey and the highlight.
const AXIS_COLOR = { X: 0xf2555a, Y: 0x6fcf5a, Z: 0x4c8df6 };
const NEUTRAL = 0xa8adb7;
const ACTIVE = 0xffd23f;
const STOCK_HIGHLIGHT = 0xffff00; // what TransformControls paints a hovered or dragged handle
const PLANE_NORMAL = { XY: 'Z', YZ: 'X', XZ: 'Y' }; // a plane handle takes the colour of the axis it is perpendicular to
const PLANE_OPACITY = 0.25;
const RING_OPACITY = 0.5;
const HELPER_OPACITY = 0.6;

function pickKeys(t, keys) {
  const out = {};
  for (const k of keys) out[k] = t[k];
  return out;
}

/**
 * The colour and opacity a handle gets, by its name; null leaves it as it is.
 * @param {string} name the handle's name in TransformControls ('X', 'XY', 'E', 'XYZE', ...).
 * @param {boolean} helper true for the long guide lines and dots shown while hovering or dragging.
 * @returns {{color: number, opacity: number}|null} the style.
 */
function styleFor(name, helper) {
  if (helper) return { color: AXIS_COLOR[name] ?? NEUTRAL, opacity: HELPER_OPACITY };
  if (AXIS_COLOR[name] !== undefined) return { color: AXIS_COLOR[name], opacity: 1 };
  if (PLANE_NORMAL[name]) return { color: AXIS_COLOR[PLANE_NORMAL[name]], opacity: PLANE_OPACITY };
  if (name === 'E' || name === 'XYZE' || name === 'XYZ') return { color: NEUTRAL, opacity: RING_OPACITY };
  return null;
}

/**
 * Paints the handles of a TransformControls in the studio's colours without touching the vendored file:
 * walks the visible handle sets (not the invisible pickers) by name and sets each material's colour and
 * opacity. TransformControls caches a handle's colour on its first draw and restores it every frame
 * (`_color`, `_opacity`), so those are set too. Safe to run again at any time.
 * @param {object} tc the TransformControls.
 */
function paintHandles(tc) {
  const g = tc._gizmo;
  if (!g || !g.gizmo || !g.helper) return;
  const seen = new Set();
  for (const sets of [g.gizmo, g.helper]) {
    for (const mode of Object.keys(sets)) {
      for (const h of sets[mode].children) {
        const mat = h.material;
        if (!mat || seen.has(mat)) continue;
        const st = styleFor(h.name, h.tag === 'helper');
        if (!st) continue;
        seen.add(mat);
        mat.color.setHex(st.color);
        mat.opacity = st.opacity;
        mat._color = mat.color.clone();
        mat._opacity = mat.opacity;
      }
    }
  }
}

const TUBE = 0.0075; // radius of the stock axis shafts and rotation rings, in handle units
const BOLD = 1.5; // the stock tubes come out about 2 px wide at 1x; this makes them about 3 px
const BOLDENED = new WeakSet(); // geometries already thickened (cloned geometries may share their userData)
const UNIT = { X: [1, 0, 0], Y: [0, 1, 0], Z: [0, 0, 1], E: [0, 0, 1], XYZE: [0, 0, 1] };

/**
 * Thickens the stock shaft and ring tubes (their geometry only; the invisible pickers are separate): every
 * vertex moves away from the tube's centre line by BOLD. A shaft's centre line is its axis; a ring's is the
 * circle of its radius around the axis (the view-aligned rings are baked facing +Z).
 * @param {object} tc the TransformControls.
 */
function boldenTubes(tc) {
  const g = tc._gizmo;
  if (!g || !g.gizmo) return;
  for (const mode of Object.keys(g.gizmo)) {
    for (const h of g.gizmo[mode].children) {
      const geo = h.geometry;
      const p = geo && geo.parameters;
      const n = UNIT[h.name];
      if (!p || !n || BOLDENED.has(geo)) continue;
      const shaft = geo.type === 'CylinderGeometry' && p.radiusTop === TUBE && p.radiusBottom === TUBE;
      const ring = geo.type === 'TorusGeometry' && p.tube === TUBE;
      if (!shaft && !ring) continue;
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const along = x * n[0] + y * n[1] + z * n[2];
        let cx; // the nearest point of the tube's centre line
        let cy;
        let cz;
        if (shaft) {
          cx = along * n[0];
          cy = along * n[1];
          cz = along * n[2];
        } else {
          const px = x - along * n[0];
          const py = y - along * n[1];
          const pz = z - along * n[2];
          const k = p.radius / (Math.hypot(px, py, pz) || 1);
          cx = px * k;
          cy = py * k;
          cz = pz * k;
        }
        pos.setXYZ(i, cx + BOLD * (x - cx), cy + BOLD * (y - cy), cz + BOLD * (z - cz));
      }
      pos.needsUpdate = true;
      geo.boundingSphere = null;
      geo.boundingBox = null;
      BOLDENED.add(geo);
    }
  }
}

/**
 * Makes the hovered or dragged handle come out in the studio's highlight instead of pure yellow: after each
 * update of the handles, any handle TransformControls has just painted yellow is repainted.
 * @param {object} tc the TransformControls.
 */
function paintHighlight(tc) {
  const g = tc._gizmo;
  if (!g || !g.updateMatrixWorld) return;
  const stock = g.updateMatrixWorld.bind(g);
  g.updateMatrixWorld = (force) => {
    stock(force);
    for (const sets of [g.gizmo, g.helper]) {
      const set = sets[g.mode];
      if (!set) continue;
      for (const h of set.children) {
        if (h.material && h.material.color.getHex() === STOCK_HIGHLIGHT) h.material.color.setHex(ACTIVE);
      }
    }
  };
}

/**
 * TransformControls calls setPointerCapture / releasePointerCapture without a guard. Synthetic test
 * events (and a pointer that has just left the window) have nothing to capture, so wrap both once.
 * @param {HTMLElement} el the canvas.
 */
function guardPointerCapture(el) {
  if (el.__nb3Guarded) return;
  el.__nb3Guarded = true;
  const set = el.setPointerCapture.bind(el);
  const release = el.releasePointerCapture.bind(el);
  el.setPointerCapture = (id) => {
    try {
      set(id);
    } catch {
      /* no live pointer with that id */
    }
  };
  el.releasePointerCapture = (id) => {
    try {
      release(id);
    } catch {
      /* nothing was captured */
    }
  };
}

/** The move / rotate / scale handles on one layer, writing its transform into the store. */
export class Gizmo {
  /**
   * @param {object} p
   * @param {THREE.Camera} p.camera the stage camera.
   * @param {HTMLCanvasElement} p.dom the canvas that receives the pointer events.
   * @param {THREE.Scene} p.scene the scene the controls are added to.
   * @param {object} p.store the store.
   * @param {object} p.sheets the Sheets (records and transform read-back).
   * @param {Function} [p.onChange] called when the gizmo needs a redraw.
   */
  constructor({ camera, dom, scene, store, sheets, onChange }) {
    this.store = store;
    this.sheets = sheets;
    this.scene = scene;
    this.onChange = onChange || (() => {});
    guardPointerCapture(dom);
    const tc = new TransformControls(camera, dom);
    tc.setSpace('local');
    tc.setSize(0.9);
    tc.traverse((o) => {
      o.renderOrder = DRAW_LAST;
    });
    paintHandles(tc);
    paintHighlight(tc);
    boldenTubes(tc);
    scene.add(tc);
    this.tc = tc;
    this.id = null;
    this.mode = null;
    this._drag = null;
    tc.addEventListener('change', () => this.onChange());
    tc.addEventListener('objectChange', () => this._onObjectChange());
    tc.addEventListener('dragging-changed', (e) => this._onDragging(e.value));
  }

  /** @returns {string|null} the handle under the pointer ('X', 'Y', 'Z', 'XY', 'E', ...), or null. */
  get axis() {
    return this.tc.axis;
  }

  /** @returns {boolean} true while a handle is being dragged. */
  get dragging() {
    return this._drag !== null;
  }

  /** @returns {boolean} true when handles are shown. */
  get visible() {
    return Boolean(this.tc.visible && this.tc.object);
  }

  /**
   * @param {string} id a layer id.
   * @returns {boolean} true while the gizmo is dragging that layer (its `t` must not be written back).
   */
  isEditing(id) {
    return this._drag !== null && this._drag.id === id;
  }

  /**
   * Attaches or detaches for the selected sheet and the active tool.
   * @param {object|null} rec the selected sheet record, or null.
   * @param {string} tool 'orbit', 'move', 'rotate' or 'scale'.
   */
  sync(rec, tool) {
    if (this._drag) return;
    const mode = MODES[tool];
    const ok = rec && mode && !rec.layer.locked && rec.layer.visible && rec.group.visible;
    if (!ok) {
      if (this.tc.object) this.tc.detach();
      this.id = null;
      this.mode = null;
      this.onChange();
      return;
    }
    if (this.tc.object !== rec.pivot) this.tc.attach(rec.pivot);
    if (this.tc.mode !== mode) {
      this.tc.setMode(mode);
      paintHandles(this.tc);
    }
    this.tc.showZ = mode !== 'scale';
    this.id = rec.id;
    this.mode = mode;
    this.onChange();
  }

  /**
   * Ctrl held snaps rotation to 15 degrees.
   * @param {boolean} on true while Ctrl is down.
   */
  setCtrl(on) {
    this.tc.setRotationSnap(on ? THREE.MathUtils.degToRad(SNAP_DEG) : null);
  }

  /** Hides the handles without forgetting what is attached (used while capturing). @param {boolean} on true = hidden. */
  setHidden(on) {
    this.tc.visible = !on && Boolean(this.tc.object);
  }

  /** Removes the controls and their listeners. */
  dispose() {
    this.tc.detach();
    this.scene.remove(this.tc);
    this.tc.dispose();
  }

  _onDragging(value) {
    if (value) {
      const layer = this.id ? this.store.layer(this.id) : null;
      const t = layer ? layer.t : null;
      this._drag = { id: this.id, mode: this.mode, changed: false, prev: t ? { rx: t.rx, ry: t.ry, rz: t.rz } : null };
      return;
    }
    const d = this._drag;
    this._drag = null;
    if (d && d.changed) {
      const rec = this.sheets.get(d.id);
      if (rec) {
        const t = pickKeys(this.sheets.readT(rec, d.prev), KEYS[d.mode]);
        this.store.updateLayer(d.id, { t }, { live: false, label: LABELS[d.mode] });
      }
    }
    this.onChange();
  }

  _onObjectChange() {
    const d = this._drag;
    if (!d) return;
    const rec = this.sheets.get(d.id);
    if (!rec) return;
    if (d.mode === 'scale') {
      const s = rec.pivot.scale;
      s.set(clamp(s.x, SCALE_MIN, SCALE_MAX), clamp(s.y, SCALE_MIN, SCALE_MAX), 1);
    }
    d.changed = true;
    const full = this.sheets.readT(rec, d.prev);
    d.prev = { rx: full.rx, ry: full.ry, rz: full.rz };
    this.store.updateLayer(d.id, { t: pickKeys(full, KEYS[d.mode]) }, { live: true });
  }
}

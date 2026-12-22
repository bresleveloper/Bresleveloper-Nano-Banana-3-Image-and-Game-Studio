// stage.js — the 3D stage: a layered picture as a deck of glass sheets (ENGINE.md, CONTRACT.md §7.1).
// This file wires the pieces: renderer and camera, the Rig (turning, zoom, pan), the Sheets (scene
// graph, layout, picking), the Gizmo, the nav cube and the name tags, and the store.
import * as THREE from 'three';
import {
  Rig, SMOOTH, ZOOM_MIN, ZOOM_MAX, DRAG_THRESHOLD, DEFAULT_INSETS, NO_INSETS,
  clamp, roundTo, quatToUi, fitFor, fitDistanceFor, cameraPose, safeShift, zoomAbout, easeInOutCubic,
} from './rig.js';
import { Sheets, computeLayout } from './sheets.js';
import { Gizmo } from './gizmo.js';
import { NavCube } from './navcube.js';
import { Labels, smoothstep } from './labels.js';

THREE.ColorManagement.enabled = false;

const STAGE_BG = { light: '#FFFFFF', dark: '#101114' };
const MAX_SIDE = 8192;
const STILL_REF_H = 800; // a still draws its lines as the live view does at this height, whatever the window is

function isTyping(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

/** The 3D stage. Owns a canvas inside `container`, reads and writes only through the store. */
export class Stage {
  /**
   * @param {object} p
   * @param {HTMLElement} p.container element the canvas is appended to (fills it).
   * @param {object} p.store the shared store (CONTRACT §6).
   * @param {HTMLCanvasElement} [p.navCanvas] the 84x84 canvas for the axis widget.
   * @param {HTMLElement} [p.labelsEl] element that receives the layer name tags.
   */
  constructor({ container, store, navCanvas = null, labelsEl = null }) {
    THREE.ColorManagement.enabled = false;
    this.store = store;
    this.container = container;
    if (getComputedStyle(container).position === 'static') container.style.position = 'relative';

    const canvas = document.createElement('canvas');
    canvas.className = 'stage-canvas';
    Object.assign(canvas.style, {
      position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', display: 'block',
      touchAction: 'none', userSelect: 'none', outline: 'none', cursor: 'grab',
    });
    container.appendChild(canvas);
    this.canvas = canvas;

    const renderer = new THREE.WebGLRenderer({
      canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.sortObjects = true;
    this.renderer = renderer;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
    this.rig = new Rig();
    this.sheets = new Sheets(renderer);
    this.deck = this.sheets.deck;
    this.scene.add(this.deck);

    this.size = { w: 1, h: 1 };
    this.insets = { ...DEFAULT_INSETS };
    this.instant = Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    this.fitD = 1;
    this.fitOff = { x: 0, y: 0 }; // where the camera axis sits to centre the deck's picture (ENGINE §5)
    this.D = 1;
    this.wpp = 0.001;
    this.layout = computeLayout({ n: 0, stretch: 0, arrangement: 'depth', fw: 1, fh: 1, aspect: 1 });
    this._snapFit = true;
    this._tween = null;
    this._needsRender = true;
    this._raf = 0;
    this._running = false;
    this._last = 0;
    this._ready = false;
    this._disposed = false;
    this._g = null;
    this._space = false;
    this._hoverPick = null;
    this._pubSig = '';
    this._labelOffset = { x: 0, y: 0 };
    this._ray = new THREE.Raycaster();
    this._ndc = new THREE.Vector2();
    this._tmp = new THREE.Vector3();
    this._tmp2 = new THREE.Vector3();

    // The gizmo registers its pointer listeners first; ours come after (ENGINE §9).
    this.gizmo = new Gizmo({ camera: this.camera, dom: canvas, scene: this.scene, store, sheets: this.sheets, onChange: () => this._touch() });

    this.labels = labelsEl
      ? new Labels({ el: labelsEl, onSelect: (id) => store.select(id), onHover: (id) => store.setHover(id) })
      : null;
    this.labelsEl = labelsEl;
    this.navcube = navCanvas
      ? new NavCube({
        canvas: navCanvas,
        getQuat: () => this.rig.Q,
        onOrbitStart: () => { this._cancelTween(); this.rig.beginGesture(); },
        onOrbit: (dx, dy) => { this.rig.orbit(dx, dy); this.rig.sample(dx, dy, performance.now()); this._rigChanged(); },
        onOrbitEnd: () => { this.rig.endGesture(performance.now(), this.instant); this._touch(); },
        onPreset: (name) => this.setViewPreset(name),
      })
      : null;

    this._bind();
    this._measure();
    this._applyViewPatch(store.state.view);
    this._onDoc();
    this._pubSig = this._sig();
    this._touch();
  }

  // ---------------------------------------------------------------- public API

  /** Animates pan to 0,0 and zoom to 1. */
  frame() {
    this.rig.frame(this.instant);
    this._rigChanged();
  }

  /**
   * Glides the view to an angle, a zoom and a slide, or jumps there under reduced motion (Centre and Reset).
   * Inertia and every glide stop first; the stretch, the lens and the switches stay as they are.
   * @param {{rot: {x: number, y: number, z: number}, zoom: number, pan: {x: number, y: number}}} v the view.
   */
  glideTo(v) {
    this.rig.cancelMotion();
    this.rig.toRot(v.rot, this.instant);
    this.rig.frame(this.instant, { zoom: v.zoom, x: v.pan.x, y: v.pan.y });
    this._rigChanged();
  }

  /**
   * Turns the deck to a view preset.
   * @param {string} name 'front'|'back'|'left'|'right'|'top'|'bottom'|'threeQuarter'.
   */
  setViewPreset(name) {
    if (this.rig.toPreset(name, this.instant)) this._rigChanged();
  }

  /**
   * The "open up" move: glide to a preset while the stretch eases open.
   * @param {{stretch?: number, preset?: string, ms?: number}} [o] target stretch, preset and duration.
   * @returns {Promise<boolean>} resolves true when it finished, false when input cancelled it.
   */
  playOpen({ stretch = 0.4, preset = 'threeQuarter', ms = 1400 } = {}) {
    this._cancelTween();
    this.rig.toPreset(preset, this.instant, ms);
    this._rigChanged();
    return this.animateStretch(stretch, ms);
  }

  /**
   * Eases the stretch to a value, writing it to the store each frame.
   * @param {number} to target stretch 0…1.
   * @param {number} [ms] duration.
   * @returns {Promise<boolean>} resolves true when it finished, false when input cancelled it.
   */
  animateStretch(to, ms = 600) {
    const target = clamp(to, 0, 1);
    this._cancelTween();
    const from = this.store.state.view.stretch;
    if (this.instant || ms <= 0 || from === target) {
      this._setStretch(target);
      return Promise.resolve(true);
    }
    return new Promise((resolve) => {
      this._tween = { from, to: target, ms, t: 0, resolve };
      this._touch();
    });
  }

  /**
   * The current view as a canvas, `scale` times the stage's CSS size.
   * @param {{scale?: number, background?: string}} [o] 'stage', 'transparent' or '#rrggbb'.
   * @returns {HTMLCanvasElement} a new canvas.
   */
  captureView({ scale = 2, background = 'stage' } = {}) {
    const view = this.store.state.view;
    const [W, H] = this._clampSize(this.size.w * scale, this.size.h * scale);
    return this._renderTo({
      width: W, height: H, quat: this.rig.Q.clone(), stretch: view.stretch, arrangement: view.arrangement,
      fov: view.fov, zoom: this.rig.zoom, pan: { ...this.rig.pan }, fitD: null, turn: this.rig.spin,
      showSheets: view.showSheets, background, pixelScale: W / this.size.w,
    });
  }

  /**
   * The assembled picture straight on, exactly the frame, panes hidden, layers as moved.
   * @param {{maxSide?: number, background?: string}} [o] long side in px and background.
   * @returns {HTMLCanvasElement} a new canvas with the frame's aspect ratio.
   */
  captureFlat({ maxSide = 2048, background = 'transparent' } = {}) {
    const frame = this.sheets.frame;
    const k = Math.min(maxSide, MAX_SIDE) / Math.max(frame.w, frame.h, 1);
    const [W, H] = this._clampSize(frame.w * k, frame.h * k);
    return this._renderFlat(W, H, background);
  }

  /**
   * One deterministic still frame (the stage tests use it). Unspecified fields take the live value. Everything sized in screen
   * pixels (line weight, the room around each outline) is the live look at a window 800 px tall, scaled to
   * the still's height, so the still does not depend on how big the window is.
   * @param {object} spec
   * @param {number} [spec.width] output width in px.
   * @param {number} [spec.height] output height in px.
   * @param {number} [spec.stretch] 0…1.
   * @param {string} [spec.arrangement] 'depth' or 'grid'.
   * @param {number[]} [spec.quat] deck orientation [x, y, z, w].
   * @param {number} [spec.zoom] zoom factor.
   * @param {{x: number, y: number}} [spec.pan] pan in world units.
   * @param {number} [spec.fov] field of view in degrees.
   * @param {string} [spec.background] 'stage', 'transparent' or '#rrggbb'.
   * @param {boolean} [spec.showSheets] draw the glass outlines.
   * @param {string} [spec.fit] 'turn' uses the steady turntable fit distance.
   * @param {number} [spec.fitD] overrides the fit distance outright.
   * @returns {HTMLCanvasElement} a new canvas; `canvas.fitD` is the fit distance used.
   */
  renderStill(spec = {}) {
    const view = this.store.state.view;
    const [W, H] = this._clampSize(spec.width ?? this.size.w, spec.height ?? this.size.h);
    const quat = spec.quat ? new THREE.Quaternion(spec.quat[0], spec.quat[1], spec.quat[2], spec.quat[3]).normalize() : this.rig.Q.clone();
    return this._renderTo({
      width: W, height: H, quat,
      stretch: spec.stretch ?? view.stretch, arrangement: spec.arrangement ?? view.arrangement,
      fov: spec.fov ?? view.fov, zoom: spec.zoom ?? this.rig.zoom, pan: spec.pan ?? { ...this.rig.pan },
      fitD: Number.isFinite(spec.fitD) ? spec.fitD : null, turn: spec.fit === 'turn',
      showSheets: spec.showSheets ?? view.showSheets, background: spec.background ?? 'stage',
      pixelScale: H / STILL_REF_H,
    });
  }

  /**
   * Plain numbers for checks (ENGINE §12). Brings matrices up to date; draws nothing.
   * @returns {object} the stage state.
   */
  debugState() {
    this._measure();
    this._update(0);
    this._syncPose();
    const st = this.store.state;
    const q = this.rig.Q;
    const rot = quatToUi(q, undefined, st.view.rot);
    const sheets = this.sheets.records.map((rec) => {
      const vis = rec.layer.visible;
      let centre = null;
      let corners = null;
      if (vis) {
        centre = this._screenOf(rec.group.localToWorld(new THREE.Vector3(0, 0, 0)));
        corners = this.sheets.paneCornersWorld(rec).map((c) => this._screenOf(c));
      }
      return {
        id: rec.id, name: rec.layer.name, index: rec.index, visible: vis,
        pos: rec.group.position.toArray(), target: rec.target.toArray(), rank: rec.rank, centre, corners,
      };
    });
    return {
      ready: this._ready, n: this.sheets.visible().length, stretch: st.view.stretch, arrangement: st.view.arrangement,
      rot: { x: roundTo(rot.x, 2), y: roundTo(rot.y, 2), z: roundTo(rot.z, 2) },
      quat: [q.x, q.y, q.z, q.w], zoom: this.rig.zoom, pan: { x: this.rig.pan.x, y: this.rig.pan.y }, fov: st.view.fov,
      distance: this.D, fitD: this.fitD, fitOff: { x: this.fitOff.x, y: this.fitOff.y }, radius: Math.hypot(...this.layout.B),
      B: [...this.layout.B], wpp: this.wpp, instant: this.instant,
      insets: { ...this.insets }, size: { w: this.size.w, h: this.size.h },
      selection: st.selection, hover: st.hover, tool: st.tool,
      gizmo: { visible: this.gizmo.visible, mode: this.gizmo.visible ? this.gizmo.tc.mode : null },
      sheets,
    };
  }

  /**
   * True = no smoothing: layout, fit, presets and framing jump to their targets; no inertia.
   * @param {boolean} on instant mode.
   */
  setInstant(on) {
    this.instant = Boolean(on);
    if (this.instant) {
      if (this._tween) {
        const tw = this._tween;
        this._tween = null;
        this._setStretch(tw.to);
        tw.resolve(true);
      }
      if (this.rig.step(0, true)) this._rigChanged();
      this._snapFit = true;
      this._update(1);
    }
    this._touch();
  }

  /** Draws one frame now, without waiting for an animation frame. */
  renderNow() {
    this._measure();
    this._update(0);
    this._render();
  }

  /**
   * Sets the px at the stage edges that floating controls cover; the deck is framed in what is left.
   * @param {{top?: number, right?: number, bottom?: number, left?: number}} insets pixels per side.
   */
  setSafeInsets(insets) {
    this.insets = {
      top: insets.top ?? this.insets.top, right: insets.right ?? this.insets.right,
      bottom: insets.bottom ?? this.insets.bottom, left: insets.left ?? this.insets.left,
    };
    this._snapFit = true;
    this._touch();
  }

  /** @returns {number[]} the deck's orientation as [x, y, z, w]. */
  getQuat() {
    const q = this.rig.Q;
    return [q.x, q.y, q.z, q.w];
  }

  /**
   * The camera fit distance (ENGINE §5) for a state, insets 0. Pure: nothing is drawn or changed.
   * @param {object} [spec] stretch, arrangement, quat [x,y,z,w], fov, width, height, fit ('turn').
   * @returns {number} the fit distance in world units, before zoom.
   */
  fitDistance({ stretch, arrangement, quat, fov, width, height, fit } = {}) {
    const view = this.store.state.view;
    const w = width ?? this.size.w;
    const h = height ?? this.size.h;
    const n = this.sheets.visible().length;
    const layout = computeLayout({
      n, stretch: stretch ?? view.stretch, arrangement: arrangement ?? view.arrangement,
      fw: this.sheets.fw, fh: this.sheets.fh, aspect: w / h,
    });
    const q = quat ? new THREE.Quaternion(quat[0], quat[1], quat[2], quat[3]).normalize() : this.rig.Q;
    return fitDistanceFor({
      targets: layout.targets, hw: layout.hw, hh: layout.hh, quat: q, fov: fov ?? view.fov, width: w, height: h, insets: NO_INSETS, turn: fit === 'turn',
    });
  }

  /**
   * Advances smoothing and glides by `dt` seconds, as an animation frame would. For checks that must
   * not wait on the clock. Does not draw.
   * @param {number} dt seconds.
   * @returns {boolean} true while something is still moving.
   */
  advance(dt) {
    let busy = this._stepTween(dt);
    if (this.rig.step(dt, this.instant)) this._rigChanged();
    if (this.rig.busy) busy = true;
    if (this._update(1 - Math.exp(-dt * SMOOTH))) busy = true;
    return busy;
  }

  /**
   * Projects a world point to the canvas, in CSS px.
   * @param {number[]|THREE.Vector3} v a world position.
   * @returns {{x: number, y: number, behind: boolean}} the screen point.
   */
  worldToScreen(v) {
    this._syncPose();
    const p = Array.isArray(v) ? new THREE.Vector3(v[0], v[1], v[2]) : v.clone();
    return this._screenOf(p);
  }

  /**
   * Screen position of a point of the picture (frame px) on a layer's sheet plane.
   * @param {string} id layer id.
   * @param {number} fx x in frame px.
   * @param {number} fy y in frame px, down.
   * @returns {{x: number, y: number, behind: boolean}|null} the screen point, or null for an unknown layer.
   */
  framePointToScreen(id, fx, fy) {
    const rec = this.sheets.get(id);
    if (!rec) return null;
    this._syncPose();
    const f = this.sheets.frame;
    const local = new THREE.Vector3((fx - f.w / 2) / this.sheets.U, -(fy - f.h / 2) / this.sheets.U, 0);
    return this._screenOf(rec.group.localToWorld(local));
  }

  /**
   * Screen position of a point of a layer's own picture, after the layer's transform: (fx, fy) is where
   * that point sits in the frame while the layer is untouched.
   * @param {string} id layer id.
   * @param {number} fx x in frame px.
   * @param {number} fy y in frame px, down.
   * @returns {{x: number, y: number, behind: boolean}|null} the screen point, or null for an unknown layer.
   */
  layerPointToScreen(id, fx, fy) {
    const rec = this.sheets.get(id);
    if (!rec) return null;
    this._syncPose();
    const b = rec.layer.box;
    const local = new THREE.Vector3((fx - (b.x + b.w / 2)) / this.sheets.U, -(fy - (b.y + b.h / 2)) / this.sheets.U, 0);
    return this._screenOf(rec.pivot.localToWorld(local));
  }

  /** Removes everything the stage added and stops listening. */
  dispose() {
    this._disposed = true;
    if (this._raf) cancelAnimationFrame(this._raf);
    this._raf = 0;
    this._cancelTween();
    this._unbind();
    for (const off of this._offs) off();
    if (this.labels) this.labels.dispose();
    if (this.navcube) this.navcube.dispose();
    this.gizmo.dispose();
    this.sheets.dispose();
    this.renderer.dispose();
    this.canvas.remove();
  }

  // ---------------------------------------------------------------- store events

  _bind() {
    const s = this.store;
    this._offs = [
      s.on('doc', () => this._onDoc()),
      s.on('layers', () => this._onLayers()),
      s.on('layer', (p) => this._onLayer(p)),
      s.on('selection', () => this._onSelection()),
      s.on('hover', () => this._onHover()),
      s.on('tool', () => this._onTool()),
      s.on('view', (p) => {
        if (p.source !== 'stage') this._applyViewPatch(p.patch);
      }),
    ];
    const c = this.canvas;
    this._h = {
      down: (e) => this._onPointerDown(e),
      move: (e) => this._onPointerMove(e),
      up: (e) => this._onPointerUp(e),
      hover: (e) => this._onHoverMove(e),
      leave: () => {
        if (!this._g) this.store.setHover(null);
      },
      wheel: (e) => this._onWheel(e),
      menu: (e) => e.preventDefault(),
      dbl: (e) => this._onDouble(e),
      mouseDown: (e) => {
        if (e.button === 1) e.preventDefault();
      },
      keyDown: (e) => this._onKey(e, true),
      keyUp: (e) => this._onKey(e, false),
      blur: () => {
        this._space = false;
        this.gizmo.setCtrl(false);
        this._updateCursor();
      },
    };
    c.addEventListener('pointerdown', this._h.down);
    c.addEventListener('pointermove', this._h.hover);
    c.addEventListener('pointerleave', this._h.leave);
    c.addEventListener('wheel', this._h.wheel, { passive: false });
    c.addEventListener('contextmenu', this._h.menu);
    c.addEventListener('dblclick', this._h.dbl);
    c.addEventListener('mousedown', this._h.mouseDown);
    if (this.labelsEl) this.labelsEl.addEventListener('wheel', this._h.wheel, { passive: false });
    window.addEventListener('keydown', this._h.keyDown);
    window.addEventListener('keyup', this._h.keyUp);
    window.addEventListener('blur', this._h.blur);
    this._ro = new ResizeObserver(() => {
      if (this._measure()) {
        this._snapFit = true;
        this._touch();
      }
    });
    this._ro.observe(this.container);
    this._mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    this._mqFn = (ev) => this.setInstant(ev.matches);
    if (this._mq && this._mq.addEventListener) this._mq.addEventListener('change', this._mqFn);
  }

  _unbind() {
    const c = this.canvas;
    c.removeEventListener('pointerdown', this._h.down);
    c.removeEventListener('pointermove', this._h.hover);
    c.removeEventListener('pointerleave', this._h.leave);
    c.removeEventListener('wheel', this._h.wheel);
    c.removeEventListener('contextmenu', this._h.menu);
    c.removeEventListener('dblclick', this._h.dbl);
    c.removeEventListener('mousedown', this._h.mouseDown);
    if (this.labelsEl) this.labelsEl.removeEventListener('wheel', this._h.wheel);
    window.removeEventListener('keydown', this._h.keyDown);
    window.removeEventListener('keyup', this._h.keyUp);
    window.removeEventListener('blur', this._h.blur);
    window.removeEventListener('pointermove', this._h.move);
    window.removeEventListener('pointerup', this._h.up);
    window.removeEventListener('pointercancel', this._h.up);
    this._ro.disconnect();
    if (this._mq && this._mq.removeEventListener) this._mq.removeEventListener('change', this._mqFn);
  }

  _onDoc() {
    this.sheets.setDoc(this.store.state.doc);
    this._snapFit = true;
    this._syncLabels();
    this._applyStyles();
    this._syncGizmo();
    this._update(1);
    this._touch();
  }

  _onLayers() {
    this.sheets.sync(this.store.layers());
    this._syncLabels();
    this._applyStyles();
    this._syncGizmo();
    this._touch();
  }

  _onLayer({ id }) {
    const rec = this.sheets.get(id);
    if (!rec || this.gizmo.isEditing(id)) return;
    this.sheets.applyT(rec);
    this._touch();
  }

  _onSelection() {
    this._applyStyles();
    this._syncGizmo();
  }

  _onHover() {
    this._applyStyles();
  }

  _onTool() {
    this._syncGizmo();
    this._updateCursor();
  }

  /** Applies a (partial) view patch from the store to the rig and the look. */
  _applyViewPatch(patch) {
    const rig = this.rig;
    if (patch.rot) rig.setRot(patch.rot);
    if (patch.zoom !== undefined) {
      rig.zoom = clamp(patch.zoom, ZOOM_MIN, ZOOM_MAX);
      rig.framing = false;
    }
    if (patch.pan) {
      rig.pan.x = patch.pan.x;
      rig.pan.y = patch.pan.y;
      rig.framing = false;
    }
    if (patch.spin !== undefined) rig.spin = Boolean(patch.spin);
    if (patch.stretch !== undefined) {
      if (this._tween) rig.timed = null;
      this._cancelTween();
    }
    if (patch.stageTheme !== undefined || patch.showSheets !== undefined) this._applyStyles();
    this._pubSig = this._sig();
    this._touch();
  }

  _syncLabels() {
    if (!this.labels) return;
    this.labels.setLayers(this.sheets.visible().map((r) => ({ id: r.id, name: r.layer.name })));
  }

  _applyStyles() {
    const st = this.store.state;
    this.sheets.setStyles({ selection: st.selection, hover: st.hover, showSheets: st.view.showSheets, theme: st.view.stageTheme });
    if (this.labels) this.labels.setState({ selection: st.selection, hover: st.hover });
    this._touch();
  }

  _syncGizmo() {
    const st = this.store.state;
    this.gizmo.sync(st.selection ? this.sheets.get(st.selection) || null : null, st.tool);
  }

  _setStretch(v) {
    this.store.setView({ stretch: v }, { source: 'stage' });
    this._touch();
  }

  // ---------------------------------------------------------------- state → pixels

  _measure() {
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    const pr = Math.min(window.devicePixelRatio || 1, 2);
    let changed = false;
    if (w !== this.size.w || h !== this.size.h || pr !== this.renderer.getPixelRatio()) {
      this.size.w = w;
      this.size.h = h;
      this.renderer.setPixelRatio(pr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      changed = true;
    }
    if (this.labelsEl) {
      const cr = this.canvas.getBoundingClientRect();
      const lr = this.labelsEl.getBoundingClientRect();
      this._labelOffset = { x: cr.left - lr.left, y: cr.top - lr.top };
    }
    return changed;
  }

  /** Layout targets, sheet glide and fit-distance glide. `a` is the smoothing factor for this step. */
  _update(a) {
    const view = this.store.state.view;
    const a1 = this.instant ? 1 : a;
    const n = this.sheets.visible().length;
    const layout = computeLayout({
      n, stretch: view.stretch, arrangement: view.arrangement,
      fw: this.sheets.fw, fh: this.sheets.fh, aspect: this.size.w / this.size.h,
    });
    this.layout = layout;
    let moving = this.sheets.applyLayout(layout, a1);
    const fit = fitFor({
      targets: layout.targets, hw: layout.hw, hh: layout.hh, quat: this.rig.Q, fov: view.fov, width: this.size.w, height: this.size.h,
      insets: this.insets, turn: this.rig.spin,
    });
    this._fitTarget = fit.D;
    this._offTarget = { x: fit.x, y: fit.y };
    if (this._snapFit || a1 >= 1) {
      this.fitD = fit.D;
      this.fitOff.x = fit.x;
      this.fitOff.y = fit.y;
      this._snapFit = false;
    } else {
      this.fitD += (fit.D - this.fitD) * a1;
      this.fitOff.x += (fit.x - this.fitOff.x) * a1;
      this.fitOff.y += (fit.y - this.fitOff.y) * a1;
      const tol = 1e-4 * fit.D;
      if (Math.abs(fit.D - this.fitD) < tol && Math.abs(fit.x - this.fitOff.x) < tol && Math.abs(fit.y - this.fitOff.y) < tol) {
        this.fitD = fit.D;
        this.fitOff.x = fit.x;
        this.fitOff.y = fit.y;
      } else {
        moving = true;
      }
    }
    return moving;
  }

  /**
   * Shifts the camera's lens so the safe area, not the canvas, is what the camera axis looks at; with no
   * insets the shift is cleared. (Moving the camera sideways instead would be right only for the plane
   * through the deck's centre.)
   * @param {THREE.PerspectiveCamera} cam the camera (its projection matrix is rebuilt).
   * @param {number} w canvas width in CSS px.
   * @param {number} h canvas height in CSS px.
   * @param {{top: number, right: number, bottom: number, left: number}} insets overlay insets in px.
   */
  _lens(cam, w, h, insets) {
    const sh = safeShift(insets);
    if (sh.x === 0 && sh.y === 0) cam.clearViewOffset();
    else cam.setViewOffset(w, h, -sh.x, -sh.y, w, h);
  }

  /** Brings the camera, deck and draw order up to date with the current state. */
  _syncPose() {
    const view = this.store.state.view;
    const D = this.fitD / this.rig.zoom;
    const pose = cameraPose({ D, pan: this.rig.pan, off: this.fitOff, fov: view.fov, height: this.size.h });
    const cam = this.camera;
    cam.fov = view.fov;
    cam.aspect = this.size.w / this.size.h;
    cam.position.set(pose.x, pose.y, pose.z);
    cam.near = Math.max(0.001, D * 0.02);
    cam.far = D * 3 + 4 * Math.hypot(...this.layout.B) + 10;
    this._lens(cam, this.size.w, this.size.h, this.insets); // also rebuilds the projection matrix
    cam.updateMatrixWorld(true);
    this.deck.quaternion.copy(this.rig.Q);
    this.scene.updateMatrixWorld(true);
    this.sheets.updateOrder(cam);
    this.D = D;
    this.wpp = pose.wpp;
  }

  _render() {
    this._needsRender = false;
    this._syncPose();
    this.sheets.updateUniforms(0, this.renderer.getPixelRatio());
    this.renderer.render(this.scene, this.camera);
    if (this.navcube) this.navcube.draw();
    this._drawLabels();
    this._ready = true;
  }

  _drawLabels() {
    if (!this.labels) return;
    const view = this.store.state.view;
    const opacity = view.showLabels ? smoothstep(0.06, 0.18, view.stretch) : 0;
    const pts = new Map();
    if (opacity > 0.01) {
      const hw = this.sheets.paneW / 2;
      const hh = this.sheets.paneH / 2;
      for (const rec of this.sheets.visible()) {
        const s = this._screenOf(rec.group.localToWorld(new THREE.Vector3(-hw, hh, 0)));
        const ok = !s.behind && s.x >= 0 && s.x <= this.size.w && s.y >= 0 && s.y <= this.size.h;
        pts.set(rec.id, { x: s.x + this._labelOffset.x, y: s.y + this._labelOffset.y, show: ok, depth: s.depth });
      }
    }
    this.labels.update(pts, opacity);
  }

  _screenOf(worldPoint) {
    const cam = this.camera;
    const p = this._tmp.copy(worldPoint).applyMatrix4(cam.matrixWorldInverse);
    const behind = p.z >= -cam.near;
    const depth = -p.z;
    p.applyMatrix4(cam.projectionMatrix);
    return { x: ((p.x + 1) / 2) * this.size.w, y: ((1 - p.y) / 2) * this.size.h, behind, depth };
  }

  _sig() {
    const r = quatToUi(this.rig.Q);
    return [roundTo(r.x, 1), roundTo(r.y, 1), roundTo(r.z, 1), this.rig.zoom, this.rig.pan.x, this.rig.pan.y].join('|');
  }

  /** Orientation, zoom or pan changed by the stage itself: tell the store (source 'stage') and redraw. */
  _rigChanged() {
    const landed = this.rig.landed;
    this.rig.landed = null;
    const sig = this._sig();
    if (landed || sig !== this._pubSig) {
      this._pubSig = sig;
      let rot;
      if (landed) {
        // a preset glide has landed: the orientation was set from numbers, so those exact numbers are what is reported,
        // whatever route the glide took
        rot = { x: landed.x, y: landed.y, z: landed.z };
      } else {
        // a deck turned by hand: continuity with what the store holds, so the always-visible angle fields do not
        // jump by 180 past 90 on Y
        const r = quatToUi(this.rig.Q, undefined, this.store.state.view.rot);
        rot = { x: roundTo(r.x, 1), y: roundTo(r.y, 1), z: roundTo(r.z, 1) };
      }
      this.store.setView({ rot, zoom: this.rig.zoom, pan: { x: this.rig.pan.x, y: this.rig.pan.y } }, { source: 'stage' });
    }
    this._touch();
  }

  // ---------------------------------------------------------------- frame loop

  _touch() {
    this._needsRender = true;
    this._schedule();
  }

  _schedule() {
    if (this._raf || this._disposed) return;
    if (!this._running) {
      this._running = true;
      this._last = performance.now();
    }
    this._raf = requestAnimationFrame((t) => this._frame(t));
  }

  _frame(now) {
    this._raf = 0;
    if (this._disposed) return;
    const dt = clamp((now - this._last) / 1000, 0, 0.1);
    this._last = now;
    const busy = this.advance(dt);
    if (this._needsRender || busy) this._render();
    if (busy || this._needsRender) this._schedule();
    else this._running = false;
  }

  _stepTween(dt) {
    const tw = this._tween;
    if (!tw) return false;
    tw.t += dt * 1000;
    const k = Math.min(1, tw.t / tw.ms);
    this._setStretch(tw.from + (tw.to - tw.from) * easeInOutCubic(k));
    if (k >= 1) {
      this._tween = null;
      tw.resolve(true);
      return false;
    }
    return true;
  }

  _cancelTween() {
    const tw = this._tween;
    if (!tw) return;
    this._tween = null;
    tw.resolve(false);
  }

  // ---------------------------------------------------------------- pointer input

  _local(e) {
    const r = this.canvas.getBoundingClientRect();
    const sx = r.width > 0 ? this.size.w / r.width : 1;
    const sy = r.height > 0 ? this.size.h / r.height : 1;
    return { x: (e.clientX - r.left) * sx, y: (e.clientY - r.top) * sy };
  }

  _aim(x, y) {
    this._ndc.set((x / this.size.w) * 2 - 1, -(y / this.size.h) * 2 + 1);
    this._ray.setFromCamera(this._ndc, this.camera);
  }

  _pickAt(x, y) {
    this._syncPose();
    this._aim(x, y);
    return this.sheets.pick(this._ray);
  }

  _planeHit(x, y, plane) {
    this._aim(x, y);
    const ray = this._ray.ray;
    if (Math.abs(ray.direction.dot(plane.normal)) < 0.05) return null;
    return ray.intersectPlane(plane, new THREE.Vector3());
  }

  _onHoverMove(e) {
    if (this._g) return;
    if (this.gizmo.axis !== null) {
      this._hoverPick = null;
      this.store.setHover(null);
      this._updateCursor();
      return;
    }
    const p = this._local(e);
    this._update(0);
    const pick = this._pickAt(p.x, p.y);
    this._hoverPick = pick;
    this.store.setHover(pick);
    this.gizmo.setCtrl(e.ctrlKey);
    this._updateCursor();
  }

  _onPointerDown(e) {
    if (this._disposed) return;
    if (this._g) {
      if (e.isPrimary === false) return; // a second finger does not take over the gesture
      this._onPointerUp(null); // a lost release: close the old gesture first
    }
    this._cancelTween();
    this.rig.timed = null;
    const p = this._local(e);
    this._update(0);
    this._syncPose();
    this.rig.beginGesture();
    this.gizmo.setCtrl(e.ctrlKey);
    const now = performance.now();
    const g = {
      id: e.pointerId, mode: 'none', button: e.button, x0: p.x, y0: p.y, lx: p.x, ly: p.y,
      moved: false, pick: null, t0: now, ctrlClick: false,
    };
    if (e.button === 0 && this.gizmo.axis !== null) {
      g.mode = 'gizmo';
    } else if (e.button === 1 || e.button === 2) {
      g.mode = 'pan';
    } else if (e.button === 0) {
      g.pick = this._pickAt(p.x, p.y);
      if (this._space) g.mode = 'pan';
      else if (e.ctrlKey) {
        g.mode = 'pan'; // decision 1: Ctrl + drag slides the picture
        g.ctrlClick = true; // and a Ctrl click with no drag still picks, where the drag ends
      } else if (e.shiftKey) {
        g.mode = 'roll';
        g.angle = Math.atan2(p.y - this.size.h / 2, p.x - this.size.w / 2);
      } else if (e.altKey) g.mode = 'orbit';
      else if (this.store.state.tool === 'move' && g.pick) {
        g.mode = this._beginLayerDrag(g, p) ? 'layer' : 'orbit';
      } else g.mode = 'orbit';
    }
    this._g = g;
    try {
      this.canvas.setPointerCapture(e.pointerId);
    } catch {
      /* synthetic pointer: nothing to capture */
    }
    window.addEventListener('pointermove', this._h.move);
    window.addEventListener('pointerup', this._h.up);
    window.addEventListener('pointercancel', this._h.up);
    this._updateCursor();
  }

  _beginLayerDrag(g, p) {
    const rec = this.sheets.get(g.pick);
    if (!rec) return false;
    this.store.select(g.pick);
    this._syncPose();
    const origin = rec.pivot.getWorldPosition(new THREE.Vector3());
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(this.deck.quaternion);
    const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(normal, origin);
    const hit0 = this._planeHit(p.x, p.y, plane);
    if (!hit0) return false;
    g.layer = { id: rec.id, plane, hit0, x0: rec.layer.t.x, y0: rec.layer.t.y, last: null };
    return true;
  }

  _onPointerMove(e) {
    const g = this._g;
    if (!g || e.pointerId !== g.id) return;
    if (g.mode === 'gizmo') {
      this.gizmo.setCtrl(e.ctrlKey);
      return;
    }
    const p = this._local(e);
    if (!g.moved) {
      if (Math.hypot(p.x - g.x0, p.y - g.y0) < DRAG_THRESHOLD) return;
      g.moved = true;
    }
    const dx = p.x - g.lx;
    const dy = p.y - g.ly;
    const now = performance.now();
    this._update(0);
    this._syncPose();
    if (g.mode === 'orbit') {
      this.rig.orbit(dx, dy);
      this.rig.sample(dx, dy, now);
      this._rigChanged();
    } else if (g.mode === 'roll') {
      const ang = Math.atan2(p.y - this.size.h / 2, p.x - this.size.w / 2);
      let d = ang - g.angle;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      g.angle = ang;
      this.rig.roll(d);
      this._rigChanged();
    } else if (g.mode === 'pan') {
      this.rig.pan.x -= dx * this.wpp;
      this.rig.pan.y += dy * this.wpp;
      this._rigChanged();
    } else if (g.mode === 'layer') {
      this._dragLayer(g, p, e.shiftKey);
    }
    g.lx = p.x;
    g.ly = p.y;
    this._updateCursor();
  }

  _dragLayer(g, p, lockAxis) {
    const L = g.layer;
    const hit = this._planeHit(p.x, p.y, L.plane);
    if (!hit) return;
    const a = this.deck.worldToLocal(hit.clone());
    const b = this.deck.worldToLocal(L.hit0.clone());
    const U = this.sheets.U;
    let dx = (a.x - b.x) * U;
    let dy = (a.y - b.y) * U;
    if (lockAxis) {
      if (Math.abs(dx) >= Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    const t = { x: roundTo(L.x0 + dx, 1), y: roundTo(L.y0 - dy, 1) };
    L.last = t;
    this.store.updateLayer(L.id, { t }, { live: true });
  }

  _onPointerUp(e) {
    const g = this._g;
    if (!g || (e && e.pointerId !== g.id)) return;
    this._g = null;
    window.removeEventListener('pointermove', this._h.move);
    window.removeEventListener('pointerup', this._h.up);
    window.removeEventListener('pointercancel', this._h.up);
    try {
      this.canvas.releasePointerCapture(g.id);
    } catch {
      /* synthetic pointer */
    }
    this.rig.endGesture(performance.now(), this.instant);
    if (g.mode === 'layer' && g.moved && g.layer.last) {
      this.store.updateLayer(g.layer.id, { t: g.layer.last }, { live: false, label: 'Move layer' });
    } else if (!g.moved && g.button === 0 && (g.mode === 'orbit' || g.mode === 'layer' || g.ctrlClick) && e && e.type !== 'pointercancel') {
      this.store.select(g.pick);
    }
    if (e && e.type !== 'pointercancel') this._hoverPick = g.pick;
    this._updateCursor();
    this._touch();
  }

  _onDouble(e) {
    const p = this._local(e);
    this._update(0);
    if (!this._pickAt(p.x, p.y)) this.frame();
  }

  _onWheel(e) {
    e.preventDefault();
    if (this._tween) this.rig.timed = null;
    this._cancelTween();
    this.rig.wx = 0;
    this.rig.wy = 0;
    this.rig.framing = false;
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? this.size.h : 1;
    const k = e.ctrlKey ? 0.01 : 0.0015;
    const zoomNew = clamp(this.rig.zoom * Math.exp(-e.deltaY * unit * k), ZOOM_MIN, ZOOM_MAX);
    if (zoomNew === this.rig.zoom) return;
    this._update(0);
    const r = zoomAbout({
      zoom: this.rig.zoom, zoomNew, pan: this.rig.pan, cursor: this._local(e), fitD: this.fitD,
      fov: this.store.state.view.fov, width: this.size.w, height: this.size.h, insets: this.insets,
    });
    this.rig.zoom = r.zoom;
    this.rig.pan.x = r.pan.x;
    this.rig.pan.y = r.pan.y;
    this._rigChanged();
  }

  _onKey(e, down) {
    if (e.code === 'Space') {
      if (down && isTyping(e.target)) return;
      this._space = down;
      this._updateCursor();
    }
    if (e.key === 'Control') this.gizmo.setCtrl(down);
  }

  _updateCursor() {
    const g = this._g;
    let c = 'grab';
    if (g) c = g.mode === 'layer' ? 'move' : g.mode === 'gizmo' ? 'pointer' : 'grabbing';
    else if (this.gizmo.axis !== null) c = 'pointer';
    else if (this._space) c = 'grab';
    else if (this.store.state.tool === 'move' && this._hoverPick) c = 'move';
    if (this.canvas.style.cursor !== c) this.canvas.style.cursor = c;
  }

  // ---------------------------------------------------------------- captures

  _clampSize(w, h) {
    const gl = this.renderer.getContext();
    const cap = Math.min(MAX_SIDE, gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || MAX_SIDE);
    const k = Math.min(1, cap / Math.max(w, h, 1));
    return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
  }

  _saveLive() {
    return {
      pr: this.renderer.getPixelRatio(),
      size: this.renderer.getSize(new THREE.Vector2()),
      pos: this.sheets.records.map((r) => ({ p: r.group.position.clone(), t: r.target.clone(), placed: r.placed })),
    };
  }

  _restoreLive(s) {
    this.renderer.setPixelRatio(s.pr);
    this.renderer.setSize(s.size.x, s.size.y, false);
    this.sheets.records.forEach((r, i) => {
      r.group.position.copy(s.pos[i].p);
      r.target.copy(s.pos[i].t);
      r.placed = s.pos[i].placed;
    });
    this.gizmo.setHidden(false);
    this._applyStyles();
    this.renderNow();
  }

  _toCanvas(W, H, background) {
    const out = document.createElement('canvas');
    out.width = W;
    out.height = H;
    const ctx = out.getContext('2d');
    if (background !== 'transparent') {
      ctx.fillStyle = background === 'stage' ? STAGE_BG[this.store.state.view.stageTheme === 'dark' ? 'dark' : 'light'] : background;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.drawImage(this.renderer.domElement, 0, 0);
    return out;
  }

  _renderTo(o) {
    const live = this._saveLive();
    const view = this.store.state.view;
    try {
      this.gizmo.setHidden(true);
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(o.width, o.height, false);
      const n = this.sheets.visible().length;
      const layout = computeLayout({
        n, stretch: o.stretch, arrangement: o.arrangement, fw: this.sheets.fw, fh: this.sheets.fh, aspect: o.width / o.height,
      });
      this.sheets.applyLayout(layout, 1);
      // the offset is always that of the state being drawn, even when the caller passes its own distance
      const fit = fitFor({
        targets: layout.targets, hw: layout.hw, hh: layout.hh, quat: o.quat, fov: o.fov, width: o.width, height: o.height, insets: NO_INSETS, turn: o.turn,
      });
      const fitD = o.fitD ?? fit.D;
      const D = fitD / o.zoom;
      const pose = cameraPose({ D, pan: o.pan, off: fit, fov: o.fov, height: o.height });
      const cam = this.camera;
      cam.fov = o.fov;
      cam.aspect = o.width / o.height;
      cam.position.set(pose.x, pose.y, pose.z);
      cam.near = Math.max(0.001, D * 0.02);
      cam.far = D * 3 + 4 * Math.hypot(...layout.B) + 10;
      this._lens(cam, o.width, o.height, NO_INSETS);
      cam.updateMatrixWorld(true);
      this.deck.quaternion.copy(o.quat);
      this.scene.updateMatrixWorld(true);
      this.sheets.updateOrder(cam);
      this.sheets.setStyles({ selection: null, hover: null, showSheets: o.showSheets, theme: view.stageTheme });
      this.sheets.updateUniforms(0, o.pixelScale);
      this.renderer.render(this.scene, cam);
      const out = this._toCanvas(o.width, o.height, o.background);
      out.fitD = fitD;
      return out;
    } finally {
      this._restoreLive(live);
    }
  }

  _renderFlat(W, H, background) {
    const live = this._saveLive();
    const view = this.store.state.view;
    try {
      this.gizmo.setHidden(true);
      this.renderer.setPixelRatio(1);
      this.renderer.setSize(W, H, false);
      const { fw, fh } = this.sheets;
      const cam = new THREE.OrthographicCamera(-fw / 2, fw / 2, fh / 2, -fh / 2, 0.01, 5000);
      cam.position.set(0, 0, 1000);
      cam.updateMatrixWorld(true);
      this.sheets.setStyles({ selection: null, hover: null, showSheets: false, theme: view.stageTheme });
      for (const rec of this.sheets.records) {
        rec.group.position.set(0, 0, 0);
        rec.pane.visible = false;
      }
      this.deck.quaternion.identity();
      this.scene.updateMatrixWorld(true);
      this.sheets.visible().forEach((rec, i) => {
        if (rec.image) rec.image.renderOrder = i;
        rec.boxLine.renderOrder = i;
        rec.pane.renderOrder = i;
      });
      this.renderer.render(this.scene, cam);
      return this._toCanvas(W, H, background);
    } finally {
      this._restoreLive(live);
    }
  }
}

// navcube.js — the orientation widget (ENGINE.md §13): the deck's local X, Y, Z axes drawn from the
// centre of a small canvas, far ends first. Click an end to look down that axis; drag to orbit.
import * as THREE from 'three';
import { DRAG_THRESHOLD } from './rig.js';

const AXES = [
  { name: 'X', vec: new THREE.Vector3(1, 0, 0), color: '#F2555A', plus: 'right', minus: 'left' },
  { name: 'Y', vec: new THREE.Vector3(0, 1, 0), color: '#6FCF5A', plus: 'top', minus: 'bottom' },
  { name: 'Z', vec: new THREE.Vector3(0, 0, 1), color: '#4C8DF6', plus: 'front', minus: 'back' },
];
const FONT = '700 10px Archivo, "Segoe UI", system-ui, sans-serif';
const DISC_R = 9;
const RING_R = 5;
const HOVER_GROW = 1.15;
const _v = new THREE.Vector3();

/** Draws and handles the axis widget on one canvas. */
export class NavCube {
  /**
   * @param {object} p
   * @param {HTMLCanvasElement} p.canvas the 84x84 CSS px canvas.
   * @param {Function} p.getQuat returns the deck's THREE.Quaternion.
   * @param {Function} p.onOrbitStart called when a drag on the cube starts.
   * @param {Function} p.onOrbit called with (dx, dy) CSS px while dragging.
   * @param {Function} p.onOrbitEnd called when the drag ends.
   * @param {Function} p.onPreset called with a preset name when an axis end is clicked.
   */
  constructor({ canvas, getQuat, onOrbitStart, onOrbit, onOrbitEnd, onPreset }) {
    this.canvas = canvas;
    this.getQuat = getQuat;
    this.cb = { onOrbitStart, onOrbit, onOrbitEnd, onPreset };
    this.ends = [];
    this.hover = null;
    this._press = null;
    // The widget's size in CSS px as laid out (it may sit anywhere on the page, in the stage or in a panel, shown or
    // hidden). Read from the layout while it is shown; the width/height attributes are the first guess only, since
    // drawing rewrites them to device px.
    this._css = { w: canvas.clientWidth || Number(canvas.getAttribute('width')) || 84, h: canvas.clientHeight || Number(canvas.getAttribute('height')) || 84 };
    this._down = (e) => this._onDown(e);
    this._move = (e) => this._onMove(e);
    this._up = (e) => this._onUp(e);
    this._leave = () => this._setHover(null);
    canvas.addEventListener('pointerdown', this._down);
    canvas.addEventListener('pointermove', this._move);
    canvas.addEventListener('pointerup', this._up);
    canvas.addEventListener('pointercancel', this._up);
    canvas.addEventListener('pointerleave', this._leave);
    canvas.style.touchAction = 'none';
    canvas.style.cursor = 'grab';
    // redraw when the element is shown, hidden or resized on its own (the stage only draws it while the stage draws)
    this._ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.draw()) : null;
    if (this._ro) this._ro.observe(canvas);
  }

  /** Redraws the widget for the deck's current orientation. Draws nothing while the canvas is hidden. */
  draw() {
    const c = this.canvas;
    if (c.clientWidth > 0 && c.clientHeight > 0) {
      this._css.w = c.clientWidth;
      this._css.h = c.clientHeight;
    } else if (!c.isConnected || c.getClientRects().length === 0) {
      return;
    }
    const cssW = this._css.w;
    const cssH = this._css.h;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);
    if (c.width !== pw || c.height !== ph) {
      c.width = pw;
      c.height = ph;
    }
    const ctx = c.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const cx = cssW / 2;
    const cy = cssH / 2;
    const arm = Math.min(cssW, cssH) * 0.33;
    const q = this.getQuat();
    const ends = [];
    for (const ax of AXES) {
      for (const sign of [1, -1]) {
        _v.copy(ax.vec).multiplyScalar(sign).applyQuaternion(q);
        ends.push({ ax, sign, x: cx + _v.x * arm, y: cy - _v.y * arm, z: _v.z, key: (sign > 0 ? '+' : '-') + ax.name });
      }
    }
    ends.sort((a, b) => a.z - b.z);
    this.ends = ends;
    ctx.lineCap = 'round';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const e of ends) this._drawEnd(ctx, e, cx, cy);
  }

  /** Removes the listeners. */
  dispose() {
    const c = this.canvas;
    if (this._ro) this._ro.disconnect();
    c.removeEventListener('pointerdown', this._down);
    c.removeEventListener('pointermove', this._move);
    c.removeEventListener('pointerup', this._up);
    c.removeEventListener('pointercancel', this._up);
    c.removeEventListener('pointerleave', this._leave);
  }

  _drawEnd(ctx, e, cx, cy) {
    const grow = this.hover === e.key ? HOVER_GROW : 1;
    const depth = 0.62 + 0.38 * ((e.z + 1) / 2);
    ctx.globalAlpha = depth;
    ctx.strokeStyle = e.ax.color;
    ctx.lineWidth = 2;
    let sx = e.x;
    let sy = e.y;
    if (e.sign < 0) {
      const len = Math.hypot(e.x - cx, e.y - cy);
      if (len > 0.001) {
        const k = Math.max(0, len - RING_R * grow) / len;
        sx = cx + (e.x - cx) * k;
        sy = cy + (e.y - cy) * k;
      }
    }
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(sx, sy);
    ctx.stroke();
    if (e.sign > 0) {
      ctx.fillStyle = e.ax.color;
      ctx.beginPath();
      ctx.arc(e.x, e.y, DISC_R * grow, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#16171A';
      ctx.font = grow > 1 ? FONT.replace('10px', (10 * grow).toFixed(1) + 'px') : FONT;
      ctx.fillText(e.ax.name, e.x, e.y + 0.5);
    } else {
      ctx.beginPath();
      ctx.arc(e.x, e.y, RING_R * grow, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  _hit(px, py) {
    for (let i = this.ends.length - 1; i >= 0; i--) {
      const e = this.ends[i];
      const r = (e.sign > 0 ? DISC_R : RING_R + 2) + 2;
      if (Math.hypot(px - e.x, py - e.y) <= r) return e;
    }
    return null;
  }

  _local(ev) {
    const r = this.canvas.getBoundingClientRect();
    // in the widget's own CSS px, also when a parent scales it (a zoomed or transformed panel)
    const kx = r.width > 0 ? this._css.w / r.width : 1;
    const ky = r.height > 0 ? this._css.h / r.height : 1;
    return { x: (ev.clientX - r.left) * kx, y: (ev.clientY - r.top) * ky };
  }

  _setHover(key) {
    if (this.hover === key) return;
    this.hover = key;
    this.canvas.style.cursor = key ? 'pointer' : 'grab';
    this.draw();
  }

  _onDown(ev) {
    if (ev.button !== 0) return;
    const p = this._local(ev);
    this._press = { x0: p.x, y0: p.y, lx: p.x, ly: p.y, dragging: false, hit: this._hit(p.x, p.y), id: ev.pointerId };
    try {
      this.canvas.setPointerCapture(ev.pointerId);
    } catch {
      /* synthetic pointer */
    }
  }

  _onMove(ev) {
    const p = this._local(ev);
    const pr = this._press;
    if (!pr) {
      const h = this._hit(p.x, p.y);
      this._setHover(h ? h.key : null);
      return;
    }
    if (!pr.dragging && Math.hypot(p.x - pr.x0, p.y - pr.y0) >= DRAG_THRESHOLD) {
      pr.dragging = true;
      this.canvas.style.cursor = 'grabbing';
      this.cb.onOrbitStart();
    }
    if (pr.dragging) {
      this.cb.onOrbit(p.x - pr.lx, p.y - pr.ly);
      pr.lx = p.x;
      pr.ly = p.y;
    }
  }

  _onUp() {
    const pr = this._press;
    if (!pr) return;
    this._press = null;
    try {
      this.canvas.releasePointerCapture(pr.id);
    } catch {
      /* synthetic pointer */
    }
    if (pr.dragging) {
      this.cb.onOrbitEnd();
      this.canvas.style.cursor = this.hover ? 'pointer' : 'grab';
      return;
    }
    if (pr.hit) this.cb.onPreset(pr.hit.sign > 0 ? pr.hit.ax.plus : pr.hit.ax.minus);
  }
}

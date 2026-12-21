// labels.js — one name tag per visible layer, hung on the top-left corner of its glass sheet (ENGINE.md §13).
// Colours, size and borders belong to `.sheet-tag` in app.css; only layout is set inline here.

const FADE_FROM = 0.02; // share of a tag a nearer tag covers where it starts to fade
const FADE_TO = 0.10; // ... and where it is gone
const FALLBACK = { w: 64, h: 22 }; // CSS px, used until a tag has been measured

/**
 * Smooth step between two edges.
 * @param {number} a lower edge.
 * @param {number} b upper edge.
 * @param {number} x the value.
 * @returns {number} 0…1.
 */
export function smoothstep(a, b, x) {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** The name tags of the stage. */
export class Labels {
  /**
   * @param {object} p
   * @param {HTMLElement} p.el container the tags are appended to (same box as the canvas).
   * @param {Function} p.onSelect called with a layer id when a tag is clicked.
   * @param {Function} p.onHover called with a layer id or null as the pointer enters or leaves a tag.
   */
  constructor({ el, onSelect, onHover }) {
    this.el = el;
    el.style.isolation = 'isolate'; // the tags' z-index (nearest on top) stays inside this box, never above the panels
    this.onSelect = onSelect;
    this.onHover = onHover;
    this.tags = new Map();
    this.shown = new Map();
    this.sizes = new Map();
    this.state = { selection: null, hover: null };
    this._ro = typeof ResizeObserver === 'function' ? new ResizeObserver((list) => this._measured(list)) : null;
  }

  /**
   * Makes the tags match the visible layers, back to front.
   * @param {{id: string, name: string}[]} layers the visible layers.
   */
  setLayers(layers) {
    const want = new Set(layers.map((l) => l.id));
    for (const [id, tag] of this.tags) {
      if (!want.has(id)) {
        if (this._ro) this._ro.unobserve(tag);
        tag.remove();
        this.tags.delete(id);
        this.shown.delete(id);
        this.sizes.delete(id);
      }
    }
    for (const l of layers) {
      let tag = this.tags.get(l.id);
      if (!tag) tag = this._make(l.id);
      if (tag.textContent !== l.name) {
        tag.textContent = l.name;
        tag.title = l.name; // the tag shows one short line (app.css); the full name is in the tooltip
        this.sizes.delete(l.id);
      }
      this.el.appendChild(tag);
    }
    this._paintState();
  }

  /**
   * Updates the selected and hovered tag.
   * @param {{selection: string|null, hover: string|null}} state the store state.
   */
  setState(state) {
    this.state = state;
    this._paintState();
  }

  /**
   * Moves the tags. A tag that a nearer tag would cover fades out (the selected and the hovered tag never
   * do), so the names read one by one as the sheets pull apart instead of piling up.
   * @param {Map<string, {x: number, y: number, show: boolean, depth?: number}>} points projected top-left pane
   *   corners, CSS px, and their distance in front of the camera.
   * @param {number} opacity 0…1 for every tag.
   */
  update(points, opacity) {
    const clear = this._clearance(points, opacity);
    for (const [id, tag] of this.tags) {
      const p = points.get(id);
      const f = clear.keep.get(id) ?? 0;
      const vis = Boolean(p && p.show) && opacity * f > 0.01;
      const prev = this.shown.get(id) || {};
      const op = vis ? (opacity * f).toFixed(3) : '0';
      if (prev.op !== op) tag.style.opacity = op;
      const v = vis ? 'visible' : 'hidden';
      if (prev.v !== v) tag.style.visibility = v;
      const pe = vis && opacity * f > 0.3 ? 'auto' : 'none';
      if (prev.pe !== pe) tag.style.pointerEvents = pe;
      const zi = String(clear.rank.get(id) ?? 1);
      if (prev.zi !== zi) tag.style.zIndex = zi;
      let tr = prev.tr;
      if (vis) {
        tr = 'translate3d(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px,0) translateY(-100%)';
        if (tr !== prev.tr) tag.style.transform = tr;
      }
      this.shown.set(id, { op, v, pe, tr, zi });
    }
  }

  /** Removes every tag. */
  dispose() {
    if (this._ro) this._ro.disconnect();
    for (const tag of this.tags.values()) tag.remove();
    this.tags.clear();
    this.shown.clear();
    this.sizes.clear();
  }

  /**
   * How much of each tag stays after the nearer tags have taken their room (`keep`, 0…1 per id), and its
   * z-index (`rank`, nearest on top). Selected first, then hovered, then by distance from the camera.
   */
  _clearance(points, opacity) {
    const keep = new Map();
    const rank = new Map();
    const items = [];
    for (const id of this.tags.keys()) {
      const p = points.get(id);
      if (!p || !p.show || !(opacity > 0.01)) continue;
      const pri = id === this.state.selection ? 0 : id === this.state.hover ? 1 : 2;
      items.push({ id, p, pri, depth: Number.isFinite(p.depth) ? p.depth : 0 });
    }
    items.sort((a, b) => a.pri - b.pri || a.depth - b.depth);
    const placed = [];
    items.forEach((it, i) => {
      const s = this._size(it.id);
      const r = { x0: it.p.x, x1: it.p.x + s.w, y0: it.p.y - s.h, y1: it.p.y, area: s.w * s.h, f: 1 };
      if (it.pri > 1) {
        for (const o of placed) {
          const w = Math.min(r.x1, o.x1) - Math.max(r.x0, o.x0);
          const h = Math.min(r.y1, o.y1) - Math.max(r.y0, o.y0);
          if (w <= 0 || h <= 0) continue;
          // a nearer tag that is itself fading out only takes room in proportion to how much of it is there
          const there = smoothstep(0.1, 0.6, o.f);
          r.f = Math.min(r.f, 1 - there * smoothstep(FADE_FROM, FADE_TO, (w * h) / r.area));
        }
      }
      placed.push(r);
      keep.set(it.id, r.f);
      rank.set(it.id, 1000 - i);
    });
    return { keep, rank };
  }

  _size(id) {
    let s = this.sizes.get(id);
    if (!s) {
      const tag = this.tags.get(id);
      const w = tag ? tag.offsetWidth : 0;
      const h = tag ? tag.offsetHeight : 0;
      if (w > 0 && h > 0) {
        s = { w, h };
        this.sizes.set(id, s);
      } else s = FALLBACK;
    }
    return s;
  }

  _measured(list) {
    for (const en of list) {
      const el = en.target;
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      if (w > 0 && h > 0) this.sizes.set(el.dataset.id, { w, h });
    }
  }

  _make(id) {
    const tag = document.createElement('button');
    tag.type = 'button';
    tag.className = 'sheet-tag';
    tag.dir = 'auto'; // a long Hebrew name keeps its start and is cut at its own end, like the layers row
    tag.dataset.id = id;
    tag.style.position = 'absolute';
    tag.style.left = '0';
    tag.style.top = '0';
    tag.style.transformOrigin = '0 100%';
    tag.style.willChange = 'transform, opacity';
    tag.style.visibility = 'hidden';
    tag.style.opacity = '0';
    tag.style.pointerEvents = 'none';
    tag.addEventListener('click', () => this.onSelect(id));
    tag.addEventListener('pointerenter', () => this.onHover(id));
    tag.addEventListener('pointerleave', () => this.onHover(null));
    this.tags.set(id, tag);
    if (this._ro) this._ro.observe(tag);
    return tag;
  }

  _paintState() {
    const { selection, hover } = this.state;
    for (const [id, tag] of this.tags) {
      const sel = id === selection;
      tag.setAttribute('aria-pressed', sel ? 'true' : 'false');
      tag.classList.toggle('is-selected', sel);
      tag.classList.toggle('is-hover', id === hover && !sel);
    }
  }
}

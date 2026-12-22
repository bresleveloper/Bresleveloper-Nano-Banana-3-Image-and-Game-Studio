// ui-test-stage.js - a stand-in for the 3D stage, used only by the shell harness.
// The deck is real CSS 3D (perspective + preserve-3d), so the screenshots look like the app; the real stage is S1's.

const AXES = [
  { v: [1, 0, 0], color: '#F2555A', name: 'X' },
  { v: [0, -1, 0], color: '#6FCF5A', name: 'Y' },
  { v: [0, 0, 1], color: '#4C8DF6', name: 'Z' },
];

function el(tag, cls) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  return e;
}

/** CSS order rotateX(a) rotateY(b) rotateZ(c): the same convention as CONTRACT §4 (rx + tips the top away). */
function rotate([x, y, z], { x: a, y: b, z: c }) {
  const [ca, sa, cb, sb, cc, sc] = [a, b, c].flatMap((d) => [Math.cos((d * Math.PI) / 180), Math.sin((d * Math.PI) / 180)]);
  let X = x * cc - y * sc;
  let Y = x * sc + y * cc;
  let Z = z;
  const X2 = X * cb + Z * sb;
  const Z2 = -X * sb + Z * cb;
  X = X2;
  Z = Z2;
  const Y2 = Y * ca - Z * sa;
  const Z3 = Y * sa + Z * ca;
  Y = Y2;
  return [X, Y, Z3];
}

/**
 * Builds the mock stage inside the shell's stage mount.
 * @param {{store: object, mount: HTMLElement, labelsEl: HTMLElement, navCanvas: HTMLCanvasElement}} args shell pieces.
 * @returns {{update: Function, animateStretch: Function, setViewPreset: Function, toggleSpin: Function}} actions the harness uses.
 */
export function createMockStage({ store, mount, labelsEl, navCanvas }) {
  const root = el('div', 'mock');
  const deck = el('div', 'mock__deck');
  root.append(deck);
  mount.append(root);
  const parts = new Map();
  const urls = new Map();
  let spinning = 0;

  function build() {
    deck.replaceChildren();
    labelsEl.replaceChildren();
    parts.clear();
    const doc = store.state.doc;
    if (!doc) return;
    for (const layer of doc.layers) {
      if (!urls.has(layer.id)) urls.set(layer.id, layer.bitmap.toDataURL());
      const pane = el('div', 'mock__pane');
      pane.style.backgroundImage = 'url(' + urls.get(layer.id) + ')';
      pane.dataset.id = layer.id;
      const corner = el('i', 'mock__corner');
      pane.append(corner);
      const tag = el('button', 'sheet-tag');
      tag.type = 'button';
      tag.textContent = layer.name;
      tag.addEventListener('click', () => store.select(layer.id));
      tag.addEventListener('pointerenter', () => store.setHover(layer.id));
      tag.addEventListener('pointerleave', () => store.setHover(null));
      deck.append(pane);
      labelsEl.append(tag);
      parts.set(layer.id, { pane, corner, tag });
    }
    update();
  }

  function update() {
    const s = store.state;
    const doc = s.doc;
    root.hidden = !doc;
    if (!doc) {
      drawNav();
      return;
    }
    const v = s.view;
    const rect = mount.getBoundingClientRect();
    const k = Math.min((rect.width * 0.6) / doc.frame.w, (rect.height * 0.62) / doc.frame.h) * v.zoom;
    root.style.perspective = (rect.height / 2) / Math.tan((v.fov * Math.PI) / 360) + 'px';
    deck.style.transform = 'translate(' + v.pan.x + 'px,' + v.pan.y + 'px) rotateX(' + v.rot.x + 'deg) rotateY(' + v.rot.y + 'deg) rotateZ(' + v.rot.z + 'deg)';
    const n = doc.layers.length;
    // ENGINE.md section 4, roughly: 0 to 60 % pulls the deck apart in depth, 60 to 100 % lays every sheet out side by side.
    const d = Math.min(1, v.stretch / 0.6);
    const g = Math.pow(Math.max(0, (v.stretch - 0.6) / 0.4), 1.25);
    const gap = doc.frame.w * 0.104 * k * Math.pow(d, 1.7) * (1 - g);
    const cols = Math.max(1, Math.min(n, 4));
    const rows = Math.ceil(n / cols);
    doc.layers.forEach((layer, i) => {
      const p = parts.get(layer.id);
      if (!p) return;
      const { box, t } = layer;
      const w = box.w * k;
      const hgt = box.h * k;
      const cx = (box.x + box.w / 2 - doc.frame.w / 2) * k;
      const cy = (box.y + box.h / 2 - doc.frame.h / 2) * k;
      let gx = 0;
      let gy = 0;
      let sc = 1;
      const z = (i - (n - 1) / 2) * gap;
      if (g > 0) {
        const j = n - 1 - i;                               // reading order: the front layer is top-left
        const col = j % cols;
        const row = Math.floor(j / cols);
        const inRow = row < rows - 1 ? cols : n - cols * (rows - 1);
        gx = ((col - (inRow - 1) / 2) * doc.frame.w * k * 0.52 - cx) * g;
        gy = ((row - (rows - 1) / 2) * doc.frame.h * k * 0.56 - cy) * g;
        sc = 1 - 0.52 * g;
      }
      const e = p.pane;
      e.style.width = w + 'px';
      e.style.height = hgt + 'px';
      e.style.left = -w / 2 + 'px';
      e.style.top = -hgt / 2 + 'px';
      e.style.transform = 'translate3d(' + (cx + t.x * k + gx) + 'px,' + (cy + t.y * k + gy) + 'px,' + (z + t.z * k) + 'px) rotateX(' + t.rx + 'deg) rotateY(' + t.ry + 'deg) rotateZ(' + t.rz + 'deg) scale(' + t.sx * sc + ',' + t.sy * sc + ')';
      e.style.opacity = String(t.opacity);
      e.style.display = layer.visible && v.showSheets ? '' : 'none';
      e.classList.toggle('is-selected', s.selection === layer.id);
      e.classList.toggle('is-hover', s.hover === layer.id);
    });
    placeTags();
    drawNav();
  }

  function placeTags() {
    const s = store.state;
    const base = labelsEl.getBoundingClientRect();
    const show = s.view.showLabels && s.view.stretch > 0.12;
    for (const layer of s.doc.layers) {
      const p = parts.get(layer.id);
      if (!p) continue;
      const on = show && layer.visible;
      p.tag.style.display = on ? '' : 'none';
      if (!on) continue;
      const r = p.corner.getBoundingClientRect();
      const x = Math.round(r.left - base.left + 6);
      const y = Math.round(r.top - base.top - p.tag.offsetHeight - 4);
      p.tag.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
      p.tag.classList.toggle('is-selected', s.selection === layer.id);
      p.tag.classList.toggle('is-hover', s.hover === layer.id);
    }
  }

  function drawNav() {
    const g = navCanvas.getContext('2d');
    const S = navCanvas.width;
    g.clearRect(0, 0, S, S);
    const rot = store.state.view.rot;
    const c = S / 2;
    const sz = S * 0.26;
    const proj = (p) => {
      const q = rotate(p, rot);
      return [c + q[0] * sz, c + q[1] * sz, q[2]];
    };
    const corners = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) corners.push(proj([x * 0.9, y * 0.9, z * 0.9]));
    g.strokeStyle = 'rgba(120,125,138,.55)';
    g.lineWidth = 1;
    for (let i = 0; i < 8; i++) {
      for (const j of [1, 2, 4]) {
        if (i & j) continue;
        g.beginPath();
        g.moveTo(corners[i][0], corners[i][1]);
        g.lineTo(corners[i | j][0], corners[i | j][1]);
        g.stroke();
      }
    }
    const axes = AXES.map((a) => ({ ...a, p: proj(a.v.map((n) => n * 1.5)) })).sort((a, b) => a.p[2] - b.p[2]);
    g.font = '700 11px Archivo, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const a of axes) {
      g.strokeStyle = a.color;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(c, c);
      g.lineTo(a.p[0], a.p[1]);
      g.stroke();
      g.fillStyle = a.color;
      g.beginPath();
      g.arc(a.p[0], a.p[1], 8, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#1C1700';
      g.fillText(a.name, a.p[0], a.p[1] + 0.5);
    }
  }

  let drag = null;
  root.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    drag = { x: e.clientX, y: e.clientY, moved: false, target: e.target };
    root.setPointerCapture(e.pointerId);
  });
  root.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    drag.x = e.clientX;
    drag.y = e.clientY;
    const r = store.state.view.rot;
    store.setView({ rot: e.shiftKey ? { ...r, z: r.z + dx * 0.4 } : { x: r.x - dy * 0.4, y: r.y + dx * 0.4, z: r.z } }, { source: 'stage' });
  });
  root.addEventListener('pointerup', () => {
    if (drag && !drag.moved) {
      const pane = drag.target.closest && drag.target.closest('.mock__pane');
      store.select(pane ? pane.dataset.id : null);
    }
    drag = null;
  });
  root.addEventListener('wheel', (e) => {
    e.preventDefault();
    store.setView({ zoom: store.state.view.zoom * Math.exp(-e.deltaY * 0.0015) }, { source: 'stage' });
  }, { passive: false });

  let anim = 0;
  function animateStretch(to, ms = 600) {
    cancelAnimationFrame(anim);
    const from = store.state.view.stretch;
    if (document.documentElement.dataset.motion === 'off' || !window.requestAnimationFrame) {
      store.setView({ stretch: to }, { source: 'stage' });
      return;
    }
    const t0 = performance.now();
    const step = (now) => {
      const u = Math.min(1, (now - t0) / ms);
      const e = 1 - Math.pow(1 - u, 3);
      store.setView({ stretch: from + (to - from) * e }, { source: 'stage' });
      if (u < 1) anim = requestAnimationFrame(step);
    };
    anim = requestAnimationFrame(step);
  }

  const PRESETS = {
    front: { x: 0, y: 0, z: 0 }, back: { x: 0, y: 180, z: 0 }, left: { x: 0, y: 90, z: 0 }, right: { x: 0, y: -90, z: 0 },
    top: { x: -90, y: 0, z: 0 }, bottom: { x: 90, y: 0, z: 0 }, threeQuarter: { x: -10, y: 28, z: 0 },
  };
  function setViewPreset(name) {
    store.setView({ rot: { ...(PRESETS[name] || PRESETS.front) } }, { source: 'stage' });
  }

  function toggleSpin() {
    const on = !store.state.view.spin;
    store.setView({ spin: on }, { source: 'stage' });
    cancelAnimationFrame(spinning);
    if (!on || !window.requestAnimationFrame) return;
    const tick = () => {
      const r = store.state.view.rot;
      store.setView({ rot: { ...r, y: r.y + 0.35 } }, { source: 'stage' });
      if (store.state.view.spin) spinning = requestAnimationFrame(tick);
    };
    spinning = requestAnimationFrame(tick);
  }

  // A hand on the stretch slider stops a running glide, as it does on the real stage.
  store.on('view', (e) => {
    if (e.source === 'dock' && e.patch.stretch !== undefined) cancelAnimationFrame(anim);
  });
  store.on('doc', build);
  store.on('layers', (e) => (['add', 'remove', 'reorder', 'replace', 'undo'].includes(e.reason) ? build() : update()));
  for (const ev of ['view', 'layer', 'selection', 'hover']) store.on(ev, update);
  window.addEventListener('resize', update);
  build();
  return { update, animateStretch, setViewPreset, toggleSpin };
}

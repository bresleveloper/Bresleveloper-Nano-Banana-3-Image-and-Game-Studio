// inspector.js — position, rotation, scale and opacity of the selected layer; picture facts when none is (DESIGN.md §5).
import { h, onPress, setDisabled, roundTo } from './dom.js';
import { icon } from './icons.js';
import { createScrub } from './scrub.js';
import { T0 } from '../model.js';

const HINTS = [
  ['Drag:', 'turn the deck'],
  ['Shift + drag:', 'roll it'],
  ['Right-drag:', 'slide the view'],
  ['Scroll:', 'zoom'],
  ['Click a part:', 'select its layer'],
];

/**
 * Builds the inspector and keeps it in step with the selection.
 * @param {object} args
 * @param {HTMLElement} args.root the #inspector element.
 * @param {{store: object}} args.ctx the shell context.
 * @returns {{refresh: Function}} handle.
 */
export function mountInspector({ root, ctx }) {
  const { store } = ctx;
  let linked = true;

  const title = h('h2', { class: 'panel-title' }, 'Layer');
  const layerName = h('span', { class: 'insp-name', dir: 'auto' });
  const note = h('p', { class: 'insp-note', hidden: true }, 'Locked. Unlock it in the layers list to edit.');

  /** Writes a transform patch to the selected layer; `live` marks a mid-gesture change. */
  function write(patch, live) {
    const id = store.state.selection;
    if (!id || !patch) return;
    if (live) store.updateLayer(id, { t: patch }, { live: true });
    else store.updateLayer(id, { t: patch }, { live: false, label: 'Edit layer' });
  }

  const scaleDef = { min: 1, max: 1000, step: 1, decimals: 0, unit: '%', reset: 100 };
  function scalePatch(axis, v) {
    const layer = store.layer(store.state.selection);
    if (!layer) return null;
    const next = v / 100;
    const patch = { [axis]: next };
    if (linked) {
      const other = axis === 'sx' ? 'sy' : 'sx';
      const ratio = layer.t[other] / layer.t[axis];
      patch[other] = Number.isFinite(ratio) ? roundTo(Math.min(10, Math.max(0.01, next * ratio)), 4) : next;
    }
    return patch;
  }

  const defs = [
    { key: 'x', label: 'X', unit: 'px', aria: 'Position X', get: (t) => t.x, patch: (v) => ({ x: v }), opts: { step: 1, decimals: 0, whole: true, reset: 0 } },
    { key: 'y', label: 'Y', unit: 'px', aria: 'Position Y', get: (t) => t.y, patch: (v) => ({ y: v }), opts: { step: 1, decimals: 0, whole: true, reset: 0 } },
    { key: 'z', label: 'Depth', unit: 'px', aria: 'Depth', get: (t) => t.z, patch: (v) => ({ z: v }), opts: { step: 1, decimals: 0, whole: true, reset: 0 } },
    { key: 'rx', label: 'X', unit: '°', aria: 'Rotation X', color: 'var(--c-x)', get: (t) => t.rx, patch: (v) => ({ rx: v }), opts: { step: 1, wrap: true, reset: 0 } },
    { key: 'ry', label: 'Y', unit: '°', aria: 'Rotation Y', color: 'var(--c-y)', get: (t) => t.ry, patch: (v) => ({ ry: v }), opts: { step: 1, wrap: true, reset: 0 } },
    { key: 'rz', label: 'Z', unit: '°', aria: 'Rotation Z', color: 'var(--c-z)', get: (t) => t.rz, patch: (v) => ({ rz: v }), opts: { step: 1, wrap: true, reset: 0 } },
    { key: 'sx', label: 'W', unit: '%', aria: 'Scale width', get: (t) => t.sx * 100, patch: (v) => scalePatch('sx', v), opts: scaleDef },
    { key: 'sy', label: 'H', unit: '%', aria: 'Scale height', get: (t) => t.sy * 100, patch: (v) => scalePatch('sy', v), opts: scaleDef },
    {
      key: 'opacity', label: '', unit: '%', aria: 'Opacity', get: (t) => t.opacity * 100, patch: (v) => ({ opacity: roundTo(v / 100, 4) }),
      opts: { min: 0, max: 100, step: 1, decimals: 0, fill: true, reset: 100 },
    },
  ];
  const fields = {};
  for (const d of defs) {
    fields[d.key] = createScrub({
      label: d.label, unit: d.unit, color: d.color, ariaLabel: d.aria, ...d.opts,
      onInput: (v) => write(d.patch(v), true),
      onChange: (v) => write(d.patch(v), false),
    });
  }

  const link = h('button', {
    class: 'iconbtn iconbtn--field', type: 'button', 'data-act': 'link', 'aria-label': 'Keep proportions', 'aria-pressed': 'true',
    tip: 'Keep proportions', html: icon('link'),
  });
  onPress(link, () => {
    linked = !linked;
    paintLink();
  });
  function paintLink() {
    link.innerHTML = icon(linked ? 'link' : 'unlink');
    link.setAttribute('aria-pressed', String(linked));
  }

  const btnReset = h('button', { class: 'btn', type: 'button', 'data-act': 'reset-layer' }, 'Reset');
  const btnCentre = h('button', { class: 'btn', type: 'button', 'data-act': 'centre-layer' }, 'Centre');
  onPress(btnReset, () => {
    const id = store.state.selection;
    if (id) store.updateLayer(id, { t: { ...T0 } }, { label: 'Reset layer' });
  });
  onPress(btnCentre, () => {
    const id = store.state.selection;
    const layer = id ? store.layer(id) : null;
    const doc = store.state.doc;
    if (!layer || !doc) return;
    store.updateLayer(id, {
      t: {
        x: roundTo(doc.frame.w / 2 - (layer.box.x + layer.box.w / 2), 1),
        y: roundTo(doc.frame.h / 2 - (layer.box.y + layer.box.h / 2), 1),
      },
    }, { label: 'Centre layer' });
  });

  const irow = (label, cls, ...kids) => h('div', { class: 'irow' }, h('span', { class: 'irow__label' }, label), h('div', { class: 'irow__fields ' + cls }, ...kids));
  const layerBody = h('div', { class: 'insp-body insp-body--layer' },
    note,
    // Position is X and Y only, two half-width fields like Scale; Depth has its own row (PLAN.md B: 4-digit numbers fit).
    irow('Position', 'irow__fields--pos', fields.x.el, fields.y.el),
    irow('Depth', 'irow__fields--one', fields.z.el),
    irow('Rotation', 'irow__fields--rot', fields.rx.el, fields.ry.el, fields.rz.el),
    irow('Scale', 'irow__fields--scale', fields.sx.el, link, fields.sy.el),
    irow('Opacity', 'irow__fields--one', fields.opacity.el),
    h('div', { class: 'insp-actions' }, btnReset, btnCentre));

  const sizeEl = h('dd', null);
  const countEl = h('dd', null);
  const pictureBody = h('div', { class: 'insp-body insp-body--picture' },
    h('dl', { class: 'kv' }, h('dt', null, 'Size'), sizeEl, h('dt', null, 'Layers'), countEl),
    h('h3', { class: 'insp-sub' }, 'On the stage'),
    h('ul', { class: 'hints' }, HINTS.map(([k, v]) => h('li', null, h('span', { class: 'hints__key' }, k), ' ', v))));

  root.replaceChildren(h('header', { class: 'insp-head' }, title, layerName), layerBody, pictureBody);
  paintLink();

  function refresh() {
    const { doc, selection } = store.state;
    const layer = selection ? store.layer(selection) : null;
    root.classList.toggle('is-layer', Boolean(layer));
    layerBody.hidden = !layer;
    pictureBody.hidden = Boolean(layer);
    const word = layer ? 'Layer' : 'Picture';
    if (title.textContent !== word) title.textContent = word;
    layerName.textContent = layer ? layer.name : '';
    if (!layer) {
      const frame = doc ? doc.frame : null;
      sizeEl.textContent = frame ? frame.w + ' × ' + frame.h + ' px' : '–';
      countEl.textContent = doc ? String(doc.layers.length) : '–';
      return;
    }
    for (const d of defs) fields[d.key].set(d.get(layer.t));
    const locked = Boolean(layer.locked);
    note.hidden = !locked;
    for (const f of Object.values(fields)) f.setDisabled(locked);
    setDisabled(link, locked);
    setDisabled(btnReset, locked);
    setDisabled(btnCentre, locked);
  }

  store.on('selection', refresh);
  store.on('doc', refresh);
  store.on('layers', refresh);
  store.on('layer', (e) => {
    if (e.id === store.state.selection) refresh();
  });
  refresh();
  return { refresh };
}

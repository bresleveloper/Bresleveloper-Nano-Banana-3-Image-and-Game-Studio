// layers.js — the layers panel: front layer on top, eye / thumbnail / name / lock / more (DESIGN.md §5 "Layers").
import { h, onPress, isTyping, uniq } from './dom.js';
import { icon } from './icons.js';
import { openMenu } from './menus.js';
import { enableSortable } from './sortable.js';
import { T0 } from '../model.js';

/** Puts `desired` children into `parent` in order, moving only the nodes that are out of place. */
function syncChildren(parent, desired, keep) {
  let ref = parent.firstChild;
  for (const el of desired) {
    if (el === ref) {
      ref = ref.nextSibling;
    } else {
      parent.insertBefore(el, ref);
    }
  }
  while (ref) {
    const next = ref.nextSibling;
    if (ref !== keep) ref.remove();
    ref = next;
  }
}

function drawThumb(canvas, thumb) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  if (!thumb || !thumb.width || !thumb.height) return;
  const s = Math.min(canvas.width / thumb.width, canvas.height / thumb.height);
  const w = thumb.width * s;
  const hgt = thumb.height * s;
  g.imageSmoothingQuality = 'high';
  g.drawImage(thumb, (canvas.width - w) / 2, (canvas.height - hgt) / 2, w, hgt);
}

/**
 * Builds the layers panel and keeps it in step with the store.
 * @param {object} args
 * @param {HTMLElement} args.root the #layersPanel element.
 * @param {{store: object, actions: object}} args.ctx the shell context.
 * @returns {{openMenuFor: (id: string) => void, startRename: (id: string) => void}} handle (used by the harness).
 */
export function mountLayers({ root, ctx }) {
  const { store, actions } = ctx;
  const rows = new Map();

  const countEl = h('span', { class: 'panel-count' }, '0');
  const addBtn = h('button', {
    class: 'iconbtn', type: 'button', 'data-act': 'add-layer', 'aria-label': 'Add pictures as layers',
    tip: 'Add pictures as layers', html: icon('plus'),
  });
  const fileInput = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, tabindex: '-1' });
  const list = h('div', { class: 'layers-list', role: 'listbox', tabindex: '0', 'aria-label': 'Layers' });
  const emptyEl = h('div', { class: 'layers-empty' }, 'No layers yet.');
  const dropHint = h('div', { class: 'drop-hint', 'aria-hidden': 'true' }, h('span', null, 'Drop pictures here to add them as layers'));

  root.replaceChildren(
    h('header', { class: 'panel-head' }, h('h2', { class: 'panel-title' }, 'Layers'), countEl, h('span', { class: 'tb-spacer' }), addBtn),
    emptyEl, list, dropHint, fileInput,
  );

  onPress(addBtn, () => fileInput.click());
  fileInput.addEventListener('change', () => {
    const files = [...fileInput.files];
    fileInput.value = '';
    if (files.length) actions.addLayerFiles(files);
  });

  // ---- rows ----

  function makeRow(layer) {
    const eye = h('button', { class: 'iconbtn iconbtn--row lrow__eye', type: 'button', tabindex: '-1' });
    const thumb = h('canvas', { width: 64, height: 64 });
    const name = h('span', { class: 'lrow__name', dir: 'auto' });
    const lock = h('button', { class: 'iconbtn iconbtn--row lrow__lock', type: 'button', tabindex: '-1' });
    const more = h('button', {
      class: 'iconbtn iconbtn--row lrow__more', type: 'button', tabindex: '-1', 'aria-label': 'More', 'aria-haspopup': 'menu',
      html: icon('more'),
    });
    const el = h('div', { class: 'lrow', role: 'option', id: uniq('lr'), dataset: { id: layer.id } },
      eye, h('span', { class: 'lrow__thumb' }, thumb), name, lock, more);
    return { el, eye, thumb, name, lock, more, shown: {}, renaming: false };
  }

  function paintRow(r, layer) {
    const s = r.shown;
    const vis = layer.visible;
    if (s.vis !== vis) {
      s.vis = vis;
      r.eye.innerHTML = icon(vis ? 'eye' : 'eyeOff');
      r.eye.setAttribute('aria-label', vis ? 'Hide' : 'Show');
      r.eye.dataset.tip = vis ? 'Hide' : 'Show';
      r.el.classList.toggle('is-hidden', !vis);
    }
    if (s.locked !== layer.locked) {
      s.locked = layer.locked;
      r.lock.innerHTML = icon(layer.locked ? 'lock' : 'unlock');
      r.lock.setAttribute('aria-label', layer.locked ? 'Unlock' : 'Lock');
      r.lock.dataset.tip = layer.locked ? 'Unlock' : 'Lock';
      r.el.classList.toggle('is-locked', layer.locked);
    }
    if (s.name !== layer.name) {
      s.name = layer.name;
      r.name.textContent = layer.name;
    }
    if (s.thumb !== layer.thumb) {
      s.thumb = layer.thumb;
      drawThumb(r.thumb, layer.thumb);
    }
  }

  function syncSelection() {
    const { selection, hover } = store.state;
    for (const [id, r] of rows) {
      r.el.classList.toggle('is-selected', id === selection);
      r.el.setAttribute('aria-selected', String(id === selection));
      r.el.classList.toggle('is-hover', id === hover);
    }
    const cur = selection ? rows.get(selection) : null;
    if (cur) list.setAttribute('aria-activedescendant', cur.el.id);
    else list.removeAttribute('aria-activedescendant');
  }

  function render() {
    const layers = store.layers();
    countEl.textContent = String(layers.length);
    emptyEl.hidden = layers.length > 0;
    const seen = new Set();
    const order = [];
    for (let i = layers.length - 1; i >= 0; i -= 1) {
      const layer = layers[i];
      let r = rows.get(layer.id);
      if (!r) {
        r = makeRow(layer);
        rows.set(layer.id, r);
      }
      paintRow(r, layer);
      seen.add(layer.id);
      order.push(r.el);
    }
    for (const id of [...rows.keys()]) if (!seen.has(id)) rows.delete(id);
    syncChildren(list, order);
    syncSelection();
  }

  // ---- actions on one layer ----

  function startRename(id) {
    const r = rows.get(id);
    const layer = store.layer(id);
    if (!r || !layer || r.renaming) return;
    r.renaming = true;
    const input = h('input', {
      class: 'lrow__rename', type: 'text', value: layer.name, 'aria-label': 'Layer name', spellcheck: 'false', autocomplete: 'off', dir: 'auto',
    });
    r.name.replaceWith(input);
    input.focus();
    input.select();
    function finish(commit) {
      if (!r.renaming) return;
      r.renaming = false;
      const text = input.value.trim();
      input.replaceWith(r.name);
      list.focus({ preventScroll: true });
      if (commit && text && text !== layer.name) store.updateLayer(id, { name: text }, { label: 'Rename layer' });
    }
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') {
        e.preventDefault();
        finish(true);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finish(false);
      }
    });
    input.addEventListener('blur', () => finish(true));
  }

  function resetPosition(id) {
    const layer = store.layer(id);
    if (layer) store.updateLayer(id, { t: { ...T0, opacity: layer.t.opacity } }, { label: 'Reset layer' });
  }

  function openMenuFor(id, { anchor, point } = {}) {
    const layer = store.layer(id);
    const r = rows.get(id);
    if (!layer || !r) return;
    openMenu({
      anchor: point ? undefined : anchor || r.more, point, placement: 'bottom-end', label: 'Layer',
      items: [
        { label: 'Rename', onSelect: () => startRename(id) },
        { label: 'Duplicate', onSelect: () => store.duplicateLayer(id) },
        { label: 'Reset position', disabled: layer.locked, onSelect: () => resetPosition(id) },
        { label: 'Save as PNG', onSelect: () => actions.exportLayer(id) },
        { separator: true },
        { label: 'Delete', danger: true, disabled: layer.locked, onSelect: () => store.removeLayer(id) },
      ],
    });
  }

  // ---- pointer ----

  list.addEventListener('click', (e) => {
    const row = e.target.closest('.lrow');
    if (!row || e.target.closest('.lrow__rename')) return;
    const id = row.dataset.id;
    const layer = store.layer(id);
    if (!layer) return;
    if (e.target.closest('.lrow__eye')) {
      if (e.altKey) store.soloLayer(id);
      else store.updateLayer(id, { visible: !layer.visible }, { label: layer.visible ? 'Hide layer' : 'Show layer' });
    } else if (e.target.closest('.lrow__lock')) {
      store.updateLayer(id, { locked: !layer.locked }, { label: layer.locked ? 'Unlock layer' : 'Lock layer' });
    } else if (e.target.closest('.lrow__more')) {
      store.select(id);
      openMenuFor(id, { anchor: e.target.closest('.lrow__more') });
    } else {
      store.select(id);
      list.focus({ preventScroll: true });
    }
  });
  list.addEventListener('dblclick', (e) => {
    const name = e.target.closest('.lrow__name');
    if (name) startRename(name.closest('.lrow').dataset.id);
  });
  list.addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.lrow');
    if (!row) return;
    e.preventDefault();
    store.select(row.dataset.id);
    openMenuFor(row.dataset.id, { point: { x: e.clientX, y: e.clientY } });
  });
  list.addEventListener('pointerover', (e) => {
    const row = e.target.closest('.lrow');
    store.setHover(row ? row.dataset.id : null);
  });
  list.addEventListener('pointerleave', () => store.setHover(null));

  enableSortable(list, {
    itemSel: '.lrow',
    onReorder: (from, to, item) => store.reorderLayer(item.dataset.id, store.layers().length - 1 - to),
  });

  // ---- keyboard ----

  function selectIndex(i) {
    const layers = store.layers();
    if (!layers.length) return;
    store.select(layers[Math.min(layers.length - 1, Math.max(0, i))].id);
  }

  list.addEventListener('keydown', (e) => {
    if (isTyping(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
    const layers = store.layers();
    const at = store.state.selection ? store.indexOf(store.state.selection) : -1;
    let handled = true;
    if (e.key === 'ArrowUp') selectIndex(at < 0 ? layers.length - 1 : at + 1);
    else if (e.key === 'ArrowDown') selectIndex(at < 0 ? layers.length - 1 : at - 1);
    else if (e.key === 'Home') selectIndex(layers.length - 1);
    else if (e.key === 'End') selectIndex(0);
    else if (e.key === 'Delete' && at >= 0) {
      if (!layers[at].locked) store.removeLayer(layers[at].id);
    } else if (e.key === 'F2' && at >= 0) startRename(layers[at].id);
    else if ((e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) && at >= 0) openMenuFor(layers[at].id);
    else handled = false;
    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  });

  // F2 renames the selected layer wherever the focus is (unless it is in a text field).
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'F2' || isTyping(e.target) || e.defaultPrevented) return;
    if (document.body.classList.contains('has-modal') || document.body.classList.contains('has-pop')) return;
    const id = store.state.selection;
    if (id) {
      e.preventDefault();
      startRename(id);
    }
  });

  for (const ev of ['doc', 'layers']) store.on(ev, render);
  store.on('selection', () => {
    syncSelection();
    const cur = store.state.selection ? rows.get(store.state.selection) : null;
    if (cur) cur.el.scrollIntoView({ block: 'nearest' });
  });
  store.on('hover', syncSelection);
  render();
  return { openMenuFor, startRename };
}

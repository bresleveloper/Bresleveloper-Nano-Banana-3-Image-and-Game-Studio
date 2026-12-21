// store.js — the only shared state (CONTRACT.md §6). Plain ES module with no DOM use:
// it runs in the browser and in Node. Read `store.state`; change it only through these calls.
import { makeLayer } from './model.js';

const UNDO_DEPTH = 100;
const LAYER_PROPS = ['name', 'visible', 'locked', 'kind'];
const VIEW_LIMITS = new Map([['stretch', [0, 1]], ['zoom', [0.2, 20]], ['fov', [8, 80]]]);

/**
 * Limits a number to a range.
 * @param {number} v the value.
 * @param {number} lo the lowest result.
 * @param {number} hi the highest result.
 * @returns {number} v, or the nearer limit.
 */
function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Creates the store. `state` is what modules read; the methods are the only way to change it.
 * Each change emits its event (CONTRACT.md §6). A listener that throws is reported with console.error.
 * @returns {object} the store: `state`, `on(event, fn)` and the methods below.
 */
export function createStore() {
  const state = {
    doc: null,
    selection: null,
    hover: null,
    tool: 'orbit',
    view: {
      stretch: 0,
      arrangement: 'depth',
      rot: { x: 0, y: 0, z: 0 },
      zoom: 1,
      pan: { x: 0, y: 0 },
      fov: 16,
      spin: false,
      showSheets: true,
      showLabels: true,
      stageTheme: 'light',
    },
    busy: null,
    spend: 0,
    caps: { openrouter: false, gemini: false, ffmpeg: false, envKey: false, browserKey: false, direct: false, previous: null },
  };
  const listeners = new Map();
  const undoStack = [];
  const redoStack = [];
  let pending = null; // snapshot taken at the start of a live gesture, not yet committed

  function emit(event, payload) {
    const list = listeners.get(event);
    if (!list || list.length === 0) return;
    for (const entry of list.slice()) {
      try {
        entry.fn(payload);
      } catch (err) {
        console.error('nb3 store: a "' + event + '" listener threw', err);
      }
    }
  }

  function findLayer(id) {
    if (!state.doc) return null;
    return state.doc.layers.find((l) => l.id === id) ?? null;
  }

  function indexOfLayer(id) {
    return state.doc ? state.doc.layers.findIndex((l) => l.id === id) : -1;
  }

  /** Copies what undo needs: layer order (object refs), each layer's props and the selection. */
  function snapshot() {
    const layers = state.doc.layers;
    return {
      layers: layers.slice(),
      props: layers.map((l) => ({ name: l.name, visible: l.visible, locked: l.locked, kind: l.kind, t: { ...l.t } })),
      selection: state.selection,
    };
  }

  /** Puts the snapshot's layer objects back in order, restores their props and the selection. */
  function restore(snap) {
    const doc = state.doc;
    doc.layers = snap.layers.slice();
    snap.layers.forEach((layer, i) => {
      const p = snap.props[i];
      layer.name = p.name;
      layer.visible = p.visible;
      layer.locked = p.locked;
      layer.kind = p.kind;
      layer.t = { ...p.t };
    });
    const present = snap.selection !== null && doc.layers.some((l) => l.id === snap.selection);
    state.selection = present ? snap.selection : null;
  }

  /** Records a new undoable edit and clears the redo stack. */
  function pushUndo(snap, label) {
    undoStack.push({ snap, label });
    if (undoStack.length > UNDO_DEPTH) undoStack.shift();
    redoStack.length = 0;
  }

  /** True when every layer is exactly as the snapshot had it: same order, same name/visible/locked/kind, same `t`. */
  function sameAsSnapshot(snap) {
    const layers = state.doc ? state.doc.layers : [];
    if (layers.length !== snap.layers.length) return false;
    for (let i = 0; i < layers.length; i++) {
      const layer = layers[i];
      const p = snap.props[i];
      if (layer !== snap.layers[i]) return false;
      if (layer.name !== p.name || layer.visible !== p.visible || layer.locked !== p.locked || layer.kind !== p.kind) return false;
      const keys = new Set([...Object.keys(layer.t), ...Object.keys(p.t)]);
      for (const k of keys) if (layer.t[k] !== p.t[k]) return false;
    }
    return true;
  }

  /**
   * Commits an open live gesture as one undo entry. Does nothing when no gesture is open, and also when the
   * gesture ended with every layer exactly as it began (nothing changed, so nothing to undo).
   * @returns {boolean} true when an undo entry was pushed.
   */
  function commitPending(label = 'Edit layer') {
    if (!pending) return false;
    const snap = pending;
    pending = null;
    if (sameAsSnapshot(snap)) return false;
    pushUndo(snap, label);
    return true;
  }

  function historyPayload() {
    const u = undoStack[undoStack.length - 1];
    const r = redoStack[redoStack.length - 1];
    return {
      canUndo: undoStack.length > 0,
      canRedo: redoStack.length > 0,
      undoLabel: u ? u.label : null,
      redoLabel: r ? r.label : null,
    };
  }

  function emitHistory() {
    emit('history', historyPayload());
  }

  const store = {
    state,

    /**
     * Subscribes to an event.
     * @param {string} event doc, layers, layer, selection, hover, tool, view, busy, spend, caps or history.
     * @param {Function} fn called with the event payload.
     * @returns {Function} off(): removes this one subscription.
     */
    on(event, fn) {
      if (typeof fn !== 'function') return () => {};
      const entry = { fn };
      if (!listeners.has(event)) listeners.set(event, []);
      listeners.get(event).push(entry);
      return () => {
        const list = listeners.get(event);
        const i = list ? list.indexOf(entry) : -1;
        if (i >= 0) list.splice(i, 1);
      };
    },

    /**
     * Replaces the document, or clears it with null. Clears selection, hover, undo and redo.
     * @param {object|null} doc a Doc.
     */
    setDoc(doc) {
      state.doc = doc ?? null;
      undoStack.length = 0;
      redoStack.length = 0;
      pending = null;
      state.selection = null;
      const hadHover = state.hover !== null;
      state.hover = null;
      emit('doc', state.doc);
      emit('selection', null);
      if (hadHover) emit('hover', null);
      emitHistory();
    },

    /**
     * Undoable swap of the whole layer list.
     * @param {object[]} layers the new list, back to front.
     * @param {{label?: string, select?: string|null}} [opts] undo label, and the layer id to select.
     * @returns {boolean} false when there is no document.
     */
    replaceLayers(layers, { label = 'Change layers', select = null } = {}) {
      if (!state.doc) return false;
      commitPending();
      const before = snapshot();
      state.doc.layers = layers.slice();
      state.selection = select !== null && state.doc.layers.some((l) => l.id === select) ? select : null;
      pushUndo(before, label);
      emit('layers', { reason: 'replace' });
      emit('selection', state.selection);
      emitHistory();
      return true;
    },

    /**
     * Selects a layer, or nothing. No event when unchanged.
     * @param {string|null} id layer id.
     */
    select(id) {
      const next = id ?? null;
      if (state.selection === next) return;
      state.selection = next;
      emit('selection', next);
    },

    /**
     * Sets the hovered layer, or nothing. No event when unchanged.
     * @param {string|null} id layer id.
     */
    setHover(id) {
      const next = id ?? null;
      if (state.hover === next) return;
      state.hover = next;
      emit('hover', next);
    },

    /**
     * Sets the active tool. No event when unchanged.
     * @param {string} tool 'orbit', 'move', 'rotate' or 'scale'.
     */
    setTool(tool) {
      if (state.tool === tool) return;
      state.tool = tool;
      emit('tool', tool);
    },

    /**
     * Shallow-merges into state.view. `rot` and `pan` are replaced whole. stretch is clamped to 0-1,
     * zoom to 0.2-20 and fov to 8-80. A clamped key whose value is not a finite number is ignored.
     * @param {object} patch the view fields to set.
     * @param {{source?: string}} [opts] who made the change; a module ignores events carrying its own source.
     */
    setView(patch = {}, { source = 'ui' } = {}) {
      const clean = {};
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined) continue;
        const limit = VIEW_LIMITS.get(k);
        if (limit) {
          if (!Number.isFinite(v)) continue;
          clean[k] = clamp(v, limit[0], limit[1]);
        } else if (k === 'rot' || k === 'pan') {
          clean[k] = { ...v };
        } else {
          clean[k] = v;
        }
      }
      state.view = { ...state.view, ...clean };
      emit('view', { patch: clean, source });
    },

    /**
     * Changes one layer. `patch.t` merges into its transform; name, visible, locked and kind are assigned.
     * `live: true` marks a mid-gesture change with no undo entry. The next `live: false` call, or a lone one,
     * commits ONE undo entry that holds the state from before the gesture.
     * @param {string} id layer id.
     * @param {object} patch the fields to change.
     * @param {{live?: boolean, label?: string}} [opts] live gesture flag, and the undo label used at commit.
     * @returns {boolean} false for an unknown id.
     */
    updateLayer(id, patch = {}, { live = false, label = 'Edit layer' } = {}) {
      const layer = findLayer(id);
      if (!layer) return false;
      if (!pending) pending = snapshot();
      if (patch.t) layer.t = { ...layer.t, ...patch.t };
      let propsChanged = false;
      for (const key of LAYER_PROPS) {
        if (patch[key] !== undefined) {
          layer[key] = patch[key];
          propsChanged = true;
        }
      }
      if (patch.t) emit('layer', { id, keys: Object.keys(patch.t), live: Boolean(live) });
      if (propsChanged) emit('layers', { reason: 'props', id });
      if (!live && commitPending(label)) emitHistory();
      return true;
    },

    /**
     * Undoable. Adds layers at `index` (default: the end) and selects the last one added.
     * @param {object[]} layers the layers to add.
     * @param {number} [index] final position, 0 = back. Clamped to the list.
     * @param {{label?: string}} [opts] undo label.
     * @returns {boolean} false when nothing was added.
     */
    addLayers(layers, index, { label = 'Add layer' } = {}) {
      if (!state.doc || !layers || layers.length === 0) return false;
      commitPending();
      const before = snapshot();
      const list = state.doc.layers.slice();
      const at = Number.isFinite(index) ? clamp(Math.trunc(index), 0, list.length) : list.length;
      list.splice(at, 0, ...layers);
      state.doc.layers = list;
      state.selection = layers[layers.length - 1].id;
      pushUndo(before, label);
      emit('layers', { reason: 'add' });
      emit('selection', state.selection);
      emitHistory();
      return true;
    },

    /**
     * Undoable ('Delete layer'). Removes a layer and clears the selection if it was selected.
     * @param {string} id layer id.
     * @returns {boolean} false for an unknown id.
     */
    removeLayer(id) {
      if (!findLayer(id)) return false;
      commitPending();
      const before = snapshot();
      state.doc.layers = state.doc.layers.filter((l) => l.id !== id);
      if (state.selection === id) state.selection = null;
      pushUndo(before, 'Delete layer');
      emit('layers', { reason: 'remove' });
      emit('selection', state.selection);
      emitHistory();
      return true;
    },

    /**
     * Undoable ('Reorder layer'). Moves a layer to a final index (0 = back). The index is clamped.
     * @param {string} id layer id.
     * @param {number} toIndex final index in layers().
     * @returns {boolean} false when the layer is unknown or stays where it is.
     */
    reorderLayer(id, toIndex) {
      const from = indexOfLayer(id);
      const want = Number(toIndex);
      if (from < 0 || Number.isNaN(want)) return false;
      const last = state.doc.layers.length - 1;
      const to = clamp(Math.round(want), 0, last);
      if (to === from) return false;
      commitPending();
      const before = snapshot();
      const list = state.doc.layers.slice();
      const [moved] = list.splice(from, 1);
      list.splice(to, 0, moved);
      state.doc.layers = list;
      pushUndo(before, 'Reorder layer');
      emit('layers', { reason: 'reorder' });
      emitHistory();
      return true;
    },

    /**
     * Undoable ('Duplicate layer'). The copy sits just in front of the original, offset by 24 px,
     * shares its source and bitmaps, and becomes the selection.
     * @param {string} id layer id to copy.
     * @returns {string|null} the new layer's id, or null for an unknown id.
     */
    duplicateLayer(id) {
      const index = indexOfLayer(id);
      if (index < 0) return null;
      const src = state.doc.layers[index];
      commitPending();
      const before = snapshot();
      const copy = makeLayer({
        name: src.name + ' copy',
        kind: src.kind,
        visible: src.visible,
        locked: src.locked,
        box: { ...src.box },
        src: src.src,
        t: { ...src.t, x: src.t.x + 24, y: src.t.y + 24 },
        bitmap: src.bitmap,
        alphaMask: src.alphaMask,
        thumb: src.thumb,
      });
      const list = state.doc.layers.slice();
      list.splice(index + 1, 0, copy);
      state.doc.layers = list;
      state.selection = copy.id;
      pushUndo(before, 'Duplicate layer');
      emit('layers', { reason: 'add' });
      emit('selection', copy.id);
      emitHistory();
      return copy.id;
    },

    /**
     * Undoable ('Solo layer'). If every other layer is hidden, shows all layers; otherwise hides the
     * other layers and shows this one.
     * @param {string} id layer id.
     * @returns {boolean} false for an unknown id or when nothing would change.
     */
    soloLayer(id) {
      if (!findLayer(id)) return false;
      const current = state.doc.layers;
      const showAll = current.every((l) => l.id === id || !l.visible);
      const next = current.map((l) => (showAll ? true : l.id === id));
      if (next.every((v, i) => v === current[i].visible)) return false;
      commitPending();
      const before = snapshot();
      current.forEach((l, i) => {
        l.visible = next[i];
      });
      pushUndo(before, 'Solo layer');
      emit('layers', { reason: 'visibility' });
      emitHistory();
      return true;
    },

    /**
     * Steps back one undoable change. An open live gesture is committed first.
     * @returns {boolean} false when there is nothing to undo.
     */
    undo() {
      commitPending();
      const entry = undoStack.pop();
      if (!entry) return false;
      redoStack.push({ snap: snapshot(), label: entry.label });
      restore(entry.snap);
      emit('layers', { reason: 'undo' });
      emit('selection', state.selection);
      emitHistory();
      return true;
    },

    /**
     * Steps forward one undone change. An open live gesture is committed first, which clears the redo stack.
     * @returns {boolean} false when there is nothing to redo.
     */
    redo() {
      const committing = commitPending();
      const entry = redoStack.pop();
      if (!entry) {
        if (committing) emitHistory();
        return false;
      }
      undoStack.push({ snap: snapshot(), label: entry.label });
      if (undoStack.length > UNDO_DEPTH) undoStack.shift();
      restore(entry.snap);
      emit('layers', { reason: 'undo' });
      emit('selection', state.selection);
      emitHistory();
      return true;
    },

    /** @returns {boolean} true when the undo stack has an entry. An open live gesture alone does not count. */
    canUndo() {
      return undoStack.length > 0;
    },

    /** @returns {boolean} true when the redo stack has an entry. */
    canRedo() {
      return redoStack.length > 0;
    },

    /**
     * @param {string} id layer id.
     * @returns {object|null} the layer, or null.
     */
    layer(id) {
      return findLayer(id);
    },

    /** @returns {object[]} the live layer array, back to front. Do not mutate it. */
    layers() {
      return state.doc ? state.doc.layers : [];
    },

    /**
     * @param {string} id layer id.
     * @returns {number} index in layers() (0 = back), or -1 when absent.
     */
    indexOf(id) {
      return indexOfLayer(id);
    },

    /**
     * Sets the busy state, or clears it with null.
     * @param {{label: string, done?: number, total?: number}|null} busy the busy state.
     */
    setBusy(busy = null) {
      state.busy = busy ?? null;
      emit('busy', state.busy);
    },

    /**
     * Adds to the session spend in dollars. Anything that is not a finite number is ignored.
     * @param {number} n the amount to add.
     */
    addSpend(n) {
      if (!Number.isFinite(n)) return;
      state.spend += n;
      emit('spend', state.spend);
    },

    /**
     * Merges into the capability flags.
     * @param {{openrouter?: boolean, gemini?: boolean, ffmpeg?: boolean, envKey?: boolean, browserKey?: boolean, direct?: boolean}} patch flags to set.
     */
    setCaps(patch = {}) {
      state.caps = { ...state.caps, ...patch };
      emit('caps', state.caps);
    },
  };

  return store;
}

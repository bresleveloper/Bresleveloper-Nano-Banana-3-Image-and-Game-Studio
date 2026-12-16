// main.js — boots NB3 Studio and implements ctx.actions (MAIN.md).
// Order: store -> shell -> stage -> document (session or demo) -> debug params -> keyboard, autosave, drag and drop.
// The UI only ever calls `ctx.actions.*`; this file is the one place that knows the stage, the io and the nb3 modules together.
import { createStore } from './store.js';
import { isIdentity, slug } from './model.js';
import { mountShell } from './ui/shell.js';
import { Stage } from './stage/stage.js';
import { isTyping, money, sentence } from './ui/dom.js';
import { docFromFiles, docFromSvgText, docFromImageDataURL, layersFromFiles } from './io/import.js';
import { download, canvasToBlob, layeredSvgText, projectText, layerPngBlob } from './io/export.js';
import { saveSession, loadSession, clearSession, sessionName } from './io/persist.js';
import { getStatus, requestLog } from './nb3/api.js';
import * as pipeline from './nb3/pipeline.js';

const DEMO_URL = './demo/paper-theatre.svg';
const DEMO_NAME = 'Paper theatre';
const SAVE_DELAY_MS = 800;
const INTRO_DELAY_MS = 350;
const READY_LIMIT_MS = 6000;
const VIDEO_MISSING = 'Video recording is not installed yet.';
const NEEDS_PICTURE = 'Open a picture first.';
const STOPPED_NOTE = 'Stopped. The call that was running may still be charged.';
const NOTHING_TO_RETRY = 'Nothing to try again.';
const STATE_PARAMS = ['stretch', 'arr', 'rot', 'zoom', 'fov', 'select', 'tool', 'theme', 'sheets', 'labels', 'dialog', 'menu', 't', 'spin'];
const TOOL_KEYS = { o: 'orbit', m: 'move', r: 'rotate', s: 'scale' };
const PRESET_KEYS = { 1: 'front', 2: 'threeQuarter', 3: 'right', 4: 'top', 5: 'back' };
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
// ENGINE.md section 4: the fan ends at FAN_END, a gap in the fan is GAP_FAN, the fan grows as FAN_POW.
const FAN_END = 0.6;
const GAP_FAN = 0.55;
const FAN_POW = 1.7;
const FAN_DEPTH = 1.7;

// ---------------------------------------------------------------- the page's switches (CONTRACT.md section 9)

const P = new URLSearchParams(location.search);
const flag = (name) => (P.has(name) ? !['0', 'false', 'off', 'no'].includes(P.get(name).trim().toLowerCase()) : undefined);
const number = (name) => {
  if (!P.has(name) || P.get(name).trim() === '') return undefined;
  const v = Number(P.get(name));
  return Number.isFinite(v) ? v : undefined;
};
// A state parameter puts the page in debug mode: instant motion, no autosave, a ready marker with the stage's numbers.
// fresh, demo and nointro only choose what is opened and whether the intro plays, so `?fresh=1` is the real first run.
const debug = STATE_PARAMS.some((k) => P.has(k));

// ---------------------------------------------------------------- shared objects

const store = createStore();
const actions = {};
const ctx = { store, actions, stage: null };
let shell = null;
let stage = null;

// ---------------------------------------------------------------- small helpers

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Resolves on the next animation frame, or after 250 ms when the tab is hidden and gives none. */
function nextFrame() {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    requestAnimationFrame(finish);
    setTimeout(finish, 250);
  });
}

/** yyyymmdd-hhmmss in local time, for file names. */
function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}

/** A file name for the open document: its slug, a time stamp and the extension. */
function fileName(ext) {
  return slug(store.state.doc.name) + '-' + stamp() + ext;
}

/** Windows file names cannot hold these characters. */
function safeFileName(name) {
  return String(name ?? '').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'picture.png';
}

function visibleCount() {
  return store.layers().filter((l) => l.visible).length;
}

/**
 * The stretch at which the opened deck is a fan about 1.7 pictures deep, whatever the layer count.
 * @param {number} n visible layers.
 * @returns {number} 0.6 for 4 layers and fewer, 0.27 for 13.
 */
function openStretch(n) {
  const k = Math.pow(FAN_DEPTH / Math.max(1, n - 1) / GAP_FAN, 1 / FAN_POW);
  return FAN_END * Math.min(1, Math.max(0.3, k));
}

function dialogOpen() {
  return document.body.classList.contains('has-modal');
}

function needDoc() {
  const doc = store.state.doc;
  if (!doc) throw new Error(NEEDS_PICTURE);
  return doc;
}

/** The busy chip for one job; a newer job takes the chip over and an older one then leaves it alone. */
let busySeq = 0;
function beginBusy(label, done, total) {
  const mine = ++busySeq;
  const show = (text, d, t) => {
    if (mine === busySeq) store.setBusy(Number.isFinite(t) ? { label: text, done: d, total: t } : { label: text });
  };
  show(label, done, total);
  return {
    update: (d, t) => show(label, d, t),
    end: () => {
      if (mine === busySeq) store.setBusy(null);
    },
  };
}

/** True for the error of the user's own Stop (api.js / pipeline.js): message `Stopped.` and no `status`. */
function isStop(e) {
  return !!e && e.message === 'Stopped.' && e.status === undefined;
}

/**
 * Runs a job that takes time: busy chip on, errors become a toast. With `rethrow` the error also goes on to the dialog
 * that started the job; that dialog shows it itself, so the toast is skipped while a dialog is open. The user's Stop is
 * not an error: it always gets the quiet note that the call in flight may still be charged (MAIN.md §3, `generate`).
 */
async function run(label, fn, { rethrow = false } = {}) {
  const job = beginBusy(label);
  try {
    return await fn();
  } catch (e) {
    if (isStop(e)) actions.toast(STOPPED_NOTE, { kind: 'info' });
    else if (!rethrow || !dialogOpen()) actions.toast(sentence(e), { kind: 'error' });
    if (rethrow) throw e;
    return undefined;
  } finally {
    job.end();
  }
}

/** Runs a quick job without the busy chip; an error becomes a toast. */
async function attempt(fn) {
  try {
    return await fn();
  } catch (e) {
    actions.toast(sentence(e), { kind: 'error' });
    return undefined;
  }
}

/** What Nano Banana 3 should see of the document: the layers as moved, hidden ones left out, on white. */
function pictureCanvas() {
  if (visibleCount() === 0) throw new Error('Show at least one layer first.');
  return stage.captureFlat({ maxSide: 2048, background: '#FFFFFF' });
}

/** True when losing this document would lose work: layers, or a layer that was moved or hidden. */
function worthKeeping(doc) {
  return doc.layers.length >= 2 || doc.layers.some((l) => !l.visible || !isIdentity(l.t));
}

/** Straight on and unstretched; the theme, lens and switches stay as they are. */
function flatView() {
  store.setView({ stretch: 0, rot: { x: 0, y: 0, z: 0 }, zoom: 1, pan: { x: 0, y: 0 } }, { source: 'restore' });
}

/**
 * The one way a new picture takes the table. A document worth keeping is put aside first, and the toast
 * offers to bring it back.
 * @param {object} doc the new document.
 * @param {string} message the toast text.
 * @param {'info'|'ok'} [kind] the toast kind.
 */
async function replaceDocument(doc, message, kind = 'info', { swap = false } = {}) {
  const old = store.state.doc;
  let stashed = false;
  // A swap (bringBack) always puts the current picture aside, so the way-back button can swap the two pictures back.
  if (old && (swap || worthKeeping(old))) {
    try {
      await saveSession(old, store.state.view, 'previous');
      stashed = true;
    } catch {
      stashed = false;
    }
  } else if (swap) {
    try { await clearSession('previous'); } catch { /* nothing kept: the caps below say so either way */ }
  }
  markBase(doc);
  lastSplit = null; // a retry only ever belongs to the document that was split
  flatView(); // before the document: the new sheets then appear at once, flat, and do not glide in from the old stretch
  store.setDoc(doc);
  if (stashed) store.setCaps({ previous: old.name || 'Picture' });
  else if (swap) store.setCaps({ previous: null });
  if (message) actions.toast(message, stashed ? { kind, action: { label: 'Bring back the last picture', run: bringBack } } : { kind });
}

/**
 * PLAN.md feature K: the layer ids a document had when it took the table. A layer added later (file, paste, duplicate)
 * is not in the list and reads `added` in the Rebuild words. A document that already has its list (a saved session,
 * a project file, a picture brought back) keeps it.
 */
function markBase(doc) {
  if (!doc || !doc.meta) return;
  if (!Array.isArray(doc.meta.baseIds)) doc.meta.baseIds = doc.layers.map((l) => l.id);
}

/** Adds layer ids to the open document's base list (after a split or a retry made them). */
function addBase(ids) {
  const doc = store.state.doc;
  if (!doc || !doc.meta) return;
  const base = new Set(Array.isArray(doc.meta.baseIds) ? doc.meta.baseIds : []);
  for (const id of ids) if (id) base.add(id);
  doc.meta.baseIds = [...base];
}

/** Keeps `caps.previous` = the name of the picture in the 'previous' slot, or null (MAIN.md §2, 14 Dec amendment). */
async function readPrevious() {
  const name = await sessionName('previous');
  store.setCaps({ previous: name });
}

/** Puts the picture that was replaced back; the current one is put aside in turn, so a second press swaps back. */
async function bringBack() {
  const previous = await loadSession('previous');
  if (!previous) {
    store.setCaps({ previous: null });
    actions.toast('The last picture is no longer saved.', { kind: 'error' });
    return;
  }
  await showDocument(previous.doc, 'Brought back ' + previous.doc.name, 'info', { swap: true });
}

/** replaceDocument, then the deck opens up when there is more than one layer to see. */
async function showDocument(doc, message, kind, opts) {
  await replaceDocument(doc, message, kind, opts);
  const n = visibleCount();
  if (n >= 2) stage.playOpen({ stretch: openStretch(n) }).catch(() => {});
}

async function fetchDemo() {
  let text;
  try {
    const res = await fetch(DEMO_URL);
    if (!res.ok) throw new Error('bad status');
    text = await res.text();
  } catch {
    throw new Error('The demo picture could not be loaded.');
  }
  const doc = await docFromSvgText(text, DEMO_NAME);
  doc.meta.source = 'demo';
  return doc;
}

function saveBlob(blob, filename) {
  download(blob, filename);
  actions.toast('Saved ' + filename, { kind: 'ok' });
}

// ---------------------------------------------------------------- autosave (MAIN.md section 1)

/**
 * The last split, kept for "Try the failed parts again" (PLAN.md feature I): the picture that was sent, the parts, the
 * user's choices, and per part the id of the layer it made (null = not made). Dropped when another document takes
 * the table or a new split starts.
 */
let lastSplit = null;

let saveTimer = 0;
let saveDirty = false;

function scheduleSave() {
  if (debug) return;
  saveDirty = true;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

/** Writes the session now. Never throws: the studio works without a saved session. */
async function flushSave() {
  clearTimeout(saveTimer);
  saveTimer = 0;
  if (!saveDirty) return;
  saveDirty = false;
  try {
    const { doc, view } = store.state;
    if (doc) await saveSession(doc, view);
    else await clearSession();
  } catch {
    /* no storage, or it is full: nothing to do */
  }
}

function installAutosave() {
  store.on('doc', scheduleSave);
  store.on('layers', scheduleSave);
  store.on('layer', (e) => {
    if (!e.live) scheduleSave();
  });
  store.on('view', scheduleSave);
  window.addEventListener('beforeunload', flushSave);
  window.addEventListener('pagehide', flushSave);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSave();
  });
}

/**
 * One run of the split pipeline for `split` and `splitRetry`: busy count from the progress events (done, failed and
 * stopped all count), the money spent added also when it rejects.
 */
async function runSplit(picture, frame, opts, job, total, onProgress) {
  let finished = 0;
  let spent = 0;
  const progress = (e) => {
    if (e && Number.isFinite(e.spent)) {
      spent = e.spent; // reported just before a rejection: this money is gone either way
      return;
    }
    if (e && (e.state === 'done' || e.state === 'failed' || e.state === 'stopped')) job.update(Math.min(total, ++finished), total);
    if (typeof onProgress === 'function') onProgress(e);
  };
  let result;
  try {
    result = await pipeline.splitPicture(picture, frame, { ...opts, onProgress: progress });
  } catch (e) {
    if (spent > 0) store.addSpend(spent);
    throw e;
  }
  store.addSpend(result.cost);
  return result;
}

// ---------------------------------------------------------------- actions (MAIN.md section 3)

Object.assign(actions, {
  openFilePicker() {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = '.svg,.png,.jpg,.jpeg,.webp,.json,image/*';
    input.style.display = 'none';
    input.addEventListener('change', () => {
      const files = [...input.files];
      input.remove();
      if (files.length) actions.openFiles(files);
    });
    input.addEventListener('cancel', () => input.remove());
    document.body.append(input);
    input.click();
  },

  async openFiles(files) {
    await run('Opening…', async () => {
      const doc = await docFromFiles(files);
      await showDocument(doc, 'Opened ' + doc.name);
    });
  },

  async addLayerFiles(files) {
    if (!store.state.doc) {
      await actions.openFiles(files);
      return;
    }
    await run('Adding layers…', async () => {
      const doc = store.state.doc;
      const layers = await layersFromFiles(files, doc.frame);
      if (store.state.doc !== doc) return; // another picture was opened while these were read
      store.addLayers(layers);
      actions.toast(layers.length === 1 ? '1 layer added' : layers.length + ' layers added', { kind: 'ok' });
    });
  },

  async loadDemo() {
    await run('Opening the demo…', async () => {
      await showDocument(await fetchDemo(), 'Opened ' + DEMO_NAME);
    });
  },

  async newFromDataURL(dataURL, name) {
    await run('Opening…', async () => {
      const doc = await docFromImageDataURL(dataURL, name);
      await showDocument(doc, 'Opened ' + doc.name);
    });
  },

  showGenerate() {
    shell.dialogs.generate.open();
  },
  showSplit() {
    if (store.state.doc) shell.dialogs.split.open();
  },
  showRebuild() {
    if (store.state.doc) shell.dialogs.rebuild.open();
  },
  showVideo() {
    if (store.state.doc) shell.dialogs.video.open();
  },
  showShortcuts() {
    shell.dialogs.shortcuts.open();
  },

  async generate({ prompt, aspect, size, signal } = {}) {
    await run('Generating the picture…', async () => {
      let made;
      try {
        made = await pipeline.generateDoc({ prompt, aspect, size, signal });
      } catch (e) {
        if (e && e.cost) store.addSpend(e.cost); // stopped after the answer came: it was paid for (QA-B2)
        throw e;
      }
      const { doc, cost } = made;
      store.addSpend(cost); // paid for even if Stop comes now
      if (signal && signal.aborted) throw new Error('Stopped.'); // stopped while the answer was decoded: the picture stays
      await replaceDocument(doc, 'Picture ready · ' + money(cost), 'ok');
    }, { rethrow: true });
  },

  async detectParts() {
    needDoc();
    return run('Looking for the parts…', async () => {
      const { parts, cost } = await pipeline.detectParts(pictureCanvas());
      store.addSpend(cost);
      return parts;
    }, { rethrow: true });
  },

  /**
   * Cuts the picture into layers. The dialog raises the "Split into n layers" toast itself, so this does not.
   * Resolves also after a fatal answer that ended the run once some parts were made (NB3.md §3.2 item 12).
   */
  async split({ parts, size, cutout, onProgress, signal } = {}) {
    const doc = needDoc();
    lastSplit = null;
    const total = (parts || []).length + 1;
    const job = beginBusy('Cutting out…', 0, total);
    try {
      const picture = pictureCanvas();
      const result = await runSplit(picture, doc.frame, { parts, size, cutout, signal }, job, total, onProgress);
      if (store.state.doc !== doc) throw new Error('The picture was replaced while it was being split, so the layers were not used.');
      store.replaceLayers(result.layers, { label: 'Split into layers' });
      addBase(result.layers.map((l) => l.id));
      const clean = (parts || []).map((p) => ({ name: String((p && p.name) || '').trim(), description: String((p && p.description) || '').trim() }))
        .filter((p) => p.name);
      lastSplit = {
        doc, picture, frame: { ...doc.frame }, parts: clean, size, cutout,
        cutIds: result.pieces.cuts.map((l) => (l ? l.id : null)),
        plateId: result.layers[0].id,
        plateFailed: result.plateFailed,
      };
      stage.playOpen({ stretch: openStretch(visibleCount()) }).catch(() => {});
      return { layers: result.layers.length, cost: result.cost, failed: result.failed, plateFailed: result.plateFailed, stopped: result.stopped };
    } catch (e) {
      if (isStop(e)) actions.toast(STOPPED_NOTE, { kind: 'info' });
      else if (!dialogOpen()) actions.toast(sentence(e), { kind: 'error' });
      throw e;
    } finally {
      job.end();
    }
  },

  /**
   * Asks again for only the pieces of the last split that failed (PLAN.md feature I) and puts each new cut-out in its
   * place in ONE undo step `Add the missing parts`. Resolves the same shape as `split`, with `layers` = pieces added.
   */
  async splitRetry({ onProgress, signal } = {}) {
    const ls = lastSplit;
    const doc = store.state.doc;
    const ids = new Set(doc ? doc.layers.map((l) => l.id) : []);
    const missing = ls ? ls.cutIds.map((id, i) => (id ? -1 : i)).filter((i) => i >= 0) : [];
    const known = ls ? [ls.plateId, ...ls.cutIds].filter(Boolean) : [];
    if (!ls || ls.doc !== doc || (!missing.length && !ls.plateFailed) || !known.some((id) => ids.has(id))) {
      throw new Error(NOTHING_TO_RETRY);
    }
    const total = missing.length + (ls.plateFailed ? 1 : 0);
    const job = beginBusy('Cutting out…', 0, total);
    try {
      const result = await runSplit(ls.picture, ls.frame, {
        parts: ls.parts, size: ls.size, cutout: ls.cutout, signal, only: { parts: missing, plate: ls.plateFailed },
      }, job, total, onProgress);
      if (store.state.doc !== doc) throw new Error('The picture was replaced while it was being split, so the layers were not used.');
      const list = store.layers().slice();
      const added = [];
      // Farthest part first (largest index): each new cut-out goes just in front of the nearest existing layer behind it.
      for (let i = ls.parts.length - 1; i >= 0; i--) {
        const layer = result.pieces.cuts[i];
        if (!layer) continue;
        let at = -1;
        for (let j = i + 1; j < ls.cutIds.length && at < 0; j++) {
          if (ls.cutIds[j]) at = list.findIndex((l) => l.id === ls.cutIds[j]);
        }
        if (at < 0) at = list.findIndex((l) => l.id === ls.plateId);
        list.splice(at + 1, 0, layer); // at = -1 (nothing behind is left) puts it at the very back
        ls.cutIds[i] = layer.id;
        added.push(layer.id);
      }
      if (result.pieces.plate) {
        const at = list.findIndex((l) => l.id === ls.plateId);
        if (at >= 0) list[at] = result.pieces.plate; else list.unshift(result.pieces.plate);
        ls.plateId = result.pieces.plate.id;
        ls.plateFailed = false;
        added.push(result.pieces.plate.id);
      }
      if (added.length) {
        store.replaceLayers(list, { label: 'Add the missing parts' });
        addBase(added);
      }
      return { layers: added.length, cost: result.cost, failed: result.failed, plateFailed: ls.plateFailed, stopped: result.stopped };
    } catch (e) {
      if (isStop(e)) actions.toast(STOPPED_NOTE, { kind: 'info' });
      else if (!dialogOpen()) actions.toast(sentence(e), { kind: 'error' });
      throw e;
    } finally {
      job.end();
    }
  },

  /** True while the last split has pieces that "Try the failed parts again" could still ask for. */
  canRetrySplit() {
    const ls = lastSplit;
    if (!ls || ls.doc !== store.state.doc) return false;
    return ls.cutIds.some((id) => !id) || ls.plateFailed;
  },

  changeSheet() {
    return store.state.doc ? pipeline.changeSheet(store.state.doc) : [];
  },

  bringBack() {
    return run('Bringing back the last picture…', () => bringBack());
  },

  async flatPreview(maxSide = 640) {
    if (!store.state.doc) return '';
    return stage.captureFlat({ maxSide, background: '#FFFFFF' }).toDataURL('image/jpeg', 0.9);
  },

  async rebuild({ extra, size, signal } = {}) {
    needDoc();
    return run('Rebuilding the picture…', async () => {
      const flat = pictureCanvas();
      let made;
      try {
        made = await pipeline.rebuildPicture(flat, { doc: store.state.doc, extra, size, signal });
      } catch (e) {
        if (e && e.cost) store.addSpend(e.cost); // stopped after the answer came: it was paid for
        throw e;
      }
      const { image, cost } = made;
      store.addSpend(cost);
      if (signal && signal.aborted) throw new Error('Stopped.');
      return { before: flat.toDataURL('image/jpeg', 0.9), after: image, cost };
    }, { rethrow: true });
  },

  async exportView({ scale = 2, transparent = false } = {}) {
    if (!store.state.doc) return;
    await attempt(async () => {
      const canvas = stage.captureView({ scale, background: transparent ? 'transparent' : 'stage' });
      saveBlob(await canvasToBlob(canvas, 'image/png'), fileName('.png'));
    });
  },

  async exportFlat() {
    const doc = store.state.doc;
    if (!doc) return;
    await attempt(async () => {
      const canvas = stage.captureFlat({ maxSide: Math.max(doc.frame.w, doc.frame.h), background: 'transparent' });
      saveBlob(await canvasToBlob(canvas, 'image/png'), fileName('.png'));
    });
  },

  async exportSvg() {
    if (!store.state.doc) return;
    await attempt(async () => {
      saveBlob(new Blob([layeredSvgText(store.state.doc)], { type: 'image/svg+xml' }), fileName('.svg'));
    });
  },

  async exportProject() {
    if (!store.state.doc) return;
    await attempt(async () => {
      saveBlob(new Blob([projectText(store.state.doc)], { type: 'application/json' }), fileName('.nb3.json'));
    });
  },

  async exportLayer(id) {
    const layer = store.layer(id);
    if (!layer) return;
    await attempt(async () => {
      saveBlob(await layerPngBlob(layer), slug(layer.name) + '.png');
    });
  },

  saveDataURL(dataURL, filename) {
    return attempt(async () => {
      const name = safeFileName(filename);
      download(dataURL, name);
      actions.toast('Saved ' + name, { kind: 'ok' });
    });
  },

  async exportVideo(opts = {}) {
    needDoc();
    let recordVideo;
    try {
      ({ recordVideo } = await import('./video.js'));
    } catch {
      throw new Error(VIDEO_MISSING);
    }
    if (typeof recordVideo !== 'function') throw new Error(VIDEO_MISSING);
    const job = beginBusy('Recording…');
    try {
      return await recordVideo({
        stage,
        store,
        ...opts,
        onProgress: (e) => {
          if (e && Number.isFinite(e.total)) job.update(e.frame, e.total);
          if (typeof opts.onProgress === 'function') opts.onProgress(e);
        },
      });
    } catch (e) {
      if (!dialogOpen()) actions.toast(sentence(e), { kind: 'error' });
      throw e;
    } finally {
      job.end();
    }
  },

  callLog() {
    return requestLog(30);
  },

  estimate(kind, o) {
    return pipeline.estimate(kind, o);
  },

  undo() {
    return store.undo();
  },
  redo() {
    return store.redo();
  },

  frame() {
    stage.frame();
  },
  setViewPreset(name) {
    stage.setViewPreset(name);
  },
  playOpen() {
    if (!store.state.doc) return Promise.resolve(false);
    return stage.playOpen({ stretch: openStretch(visibleCount()) });
  },
  animateStretch(to) {
    return stage.animateStretch(to);
  },
  toggleSpin() {
    store.setView({ spin: !store.state.view.spin });
  },

  renameDoc(name) {
    const doc = store.state.doc;
    if (!doc) return;
    const text = String(name ?? '').trim().slice(0, 60);
    if (!text || text === doc.name) return;
    doc.name = text; // the one sanctioned direct write: the store has no event for it, the top bar shows it itself
    scheduleSave();
  },

  toast(message, opts) {
    return shell ? shell.toast(message, opts) : undefined;
  },
});

// ---------------------------------------------------------------- the shell and the stage

shell = mountShell(ctx);
stage = new Stage({ container: shell.stageMount, store, navCanvas: shell.navCanvas, labelsEl: shell.labelsEl });
ctx.stage = stage;
window.__nb3 = { store, stage, actions, shell };

// The tool rail and the dock float over the stage: the deck is framed in what they leave free.
let lastInsets = '';
function measureInsets() {
  const stageEl = document.getElementById('stage');
  if (!stageEl) return;
  const s = stageEl.getBoundingClientRect();
  if (s.width <= 0 || s.height <= 0) return;
  const rail = document.getElementById('toolRail')?.getBoundingClientRect();
  const dock = document.getElementById('dock')?.getBoundingClientRect();
  const insets = {
    top: 16,
    right: 16,
    bottom: dock && dock.height > 0 ? Math.round(s.bottom - dock.top + 12) : 96,
    left: rail && rail.width > 0 ? Math.round(rail.right - s.left + 12) : 64,
  };
  const sig = [insets.top, insets.right, insets.bottom, insets.left].join();
  if (sig === lastInsets) return;
  lastInsets = sig;
  stage.setSafeInsets(insets);
}
measureInsets();
if (typeof ResizeObserver === 'function') {
  const watch = new ResizeObserver(measureInsets);
  for (const id of ['stage', 'toolRail', 'dock']) {
    const el = document.getElementById(id);
    if (el) watch.observe(el);
  }
}
window.addEventListener('resize', measureInsets);

// ---------------------------------------------------------------- keyboard (MAIN.md section 4)

let nudgeId = null; // a held arrow key moves the layer as one live gesture

/** Ends a held-arrow nudge with one undo entry for the whole hold. */
function endNudge() {
  if (!nudgeId) return;
  const id = nudgeId;
  nudgeId = null;
  const layer = store.layer(id);
  if (layer) store.updateLayer(id, { t: { x: layer.t.x, y: layer.t.y } }, { live: false, label: 'Nudge layer' });
}

/** The key as the studio names it, also on keyboards whose letters are not Latin (Hebrew, ...). */
function keyOf(e) {
  const k = e.key;
  if (typeof k === 'string' && k.length === 1) {
    if (/[a-z0-9]/i.test(k)) return k.toLowerCase();
    if (',.[]?'.includes(k)) return k;
  }
  const c = e.code || '';
  if (/^Key[A-Z]$/.test(c)) return c.slice(3).toLowerCase();
  if (/^Digit[0-9]$/.test(c) && !e.shiftKey) return c.slice(5);
  if (c === 'Comma') return ',';
  if (c === 'Period') return '.';
  if (c === 'BracketLeft') return '[';
  if (c === 'BracketRight') return ']';
  if (c === 'Slash' && e.shiftKey) return '?';
  return k;
}

const MOD_KEYS = new Set(['z', 'y', 'd', 'o', 's', 'e']);
const PLAIN_KEYS = new Set([...Object.keys(TOOL_KEYS), ...Object.keys(PRESET_KEYS), 'f', 't', ',', '.', '[', ']', 'h', 'l', 'Delete', 'Backspace', '?']);

/** Moves the selected layer one step; a held key keeps moving it as one live gesture. */
function nudge(sel, key, e) {
  const step = e.shiftKey ? 10 : 1;
  const t = { x: sel.t.x + ARROWS[key][0] * step, y: sel.t.y + ARROWS[key][1] * step };
  if (e.repeat) {
    nudgeId = sel.id;
    store.updateLayer(sel.id, { t }, { live: true });
  } else {
    endNudge();
    store.updateLayer(sel.id, { t }, { label: 'Nudge layer' });
  }
}

function onKeyDown(e) {
  if (e.defaultPrevented || e.isComposing || e.altKey) return;
  if (isTyping(e.target) || isTyping(document.activeElement)) return;
  const body = document.body.classList;
  if (body.contains('has-modal') || body.contains('has-pop')) return; // the dialog or menu owns the keys, Esc included
  const mod = e.ctrlKey || e.metaKey;
  const key = keyOf(e);
  const sel = store.state.selection ? store.layer(store.state.selection) : null;
  const known = mod ? MOD_KEYS.has(key) : PLAIN_KEYS.has(key) || (Boolean(sel) && (key === 'Escape' || key in ARROWS));
  if (!known) return;
  e.preventDefault();
  if (e.repeat && !(key in ARROWS || key === ',' || key === '.')) return; // a held key acts once, except stretch and arrows
  if (mod) {
    if (key === 'z') (e.shiftKey ? actions.redo() : actions.undo());
    else if (key === 'y') actions.redo();
    else if (key === 'd') {
      if (sel) store.duplicateLayer(sel.id);
    } else if (key === 'o') actions.openFilePicker();
    else if (key === 's') actions.exportProject();
    else actions.exportView({ scale: 2, transparent: false });
  } else if (key in TOOL_KEYS) {
    store.setTool(TOOL_KEYS[key]);
  } else if (key in PRESET_KEYS) {
    stage.setViewPreset(PRESET_KEYS[key]);
  } else if (key === 'f') {
    actions.frame();
  } else if (key === 't') {
    actions.toggleSpin();
  } else if (key === ',' || key === '.') {
    const next = Math.round((store.state.view.stretch + (key === '.' ? 0.05 : -0.05)) * 100) / 100;
    store.setView({ stretch: next }, { source: 'key' });
  } else if (key === '[' || key === ']') {
    if (sel) store.reorderLayer(sel.id, store.indexOf(sel.id) + (key === ']' ? 1 : -1));
  } else if (key === 'h') {
    if (sel) store.updateLayer(sel.id, { visible: !sel.visible }, { label: sel.visible ? 'Hide layer' : 'Show layer' });
  } else if (key === 'l') {
    if (sel) store.updateLayer(sel.id, { locked: !sel.locked }, { label: sel.locked ? 'Unlock layer' : 'Lock layer' });
  } else if (key === 'Delete' || key === 'Backspace') {
    if (sel && !sel.locked) store.removeLayer(sel.id);
  } else if (key in ARROWS) {
    if (!sel.locked) nudge(sel, key, e); // a locked layer takes no nudge, and the arrow is still not passed on
  } else if (key === '?') {
    actions.showShortcuts();
  } else if (key === 'Escape') {
    store.select(null);
  }
}

window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', (e) => {
  if (e.key in ARROWS) endNudge();
});
window.addEventListener('blur', endNudge);

// ---------------------------------------------------------------- drag and drop, error hooks

// The shell shows the veil and opens what is dropped; here the browser is only kept from navigating to a dropped file.
for (const type of ['dragover', 'drop']) {
  window.addEventListener(type, (e) => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
  });
}

function noteError(text) {
  const body = document.body;
  body.dataset.error = body.dataset.error ? body.dataset.error + ' | ' + text : text;
}
window.addEventListener('error', (e) => noteError(String(e.message || e.error || 'error')));
window.addEventListener('unhandledrejection', (e) => noteError(sentence(e.reason, 'unhandled rejection')));

// ---------------------------------------------------------------- boot (MAIN.md section 1)

/** A saved view, kept to the keys and ranges the store knows. */
function cleanView(v) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  const finite = (x) => typeof x === 'number' && Number.isFinite(x);
  const point = (p, keys) => p && typeof p === 'object' && keys.every((k) => finite(p[k]));
  if (finite(v.stretch)) out.stretch = v.stretch;
  if (v.arrangement === 'depth' || v.arrangement === 'grid') out.arrangement = v.arrangement;
  if (point(v.rot, ['x', 'y', 'z'])) out.rot = { x: v.rot.x, y: v.rot.y, z: v.rot.z };
  if (finite(v.zoom)) out.zoom = v.zoom;
  if (point(v.pan, ['x', 'y'])) out.pan = { x: v.pan.x, y: v.pan.y };
  if (finite(v.fov)) out.fov = v.fov;
  for (const k of ['spin', 'showSheets', 'showLabels']) if (typeof v[k] === 'boolean') out[k] = v[k];
  if (v.stageTheme === 'light' || v.stageTheme === 'dark') out.stageTheme = v.stageTheme;
  return out;
}

/** Puts the first document on the table: the saved session, or the demo. Returns true when a session came back. */
async function openFirstDocument() {
  if (flag('demo') !== true && flag('fresh') !== true) {
    const session = await loadSession();
    if (session) {
      // View first: the stage lays the sheets out when the document arrives, so they appear in place and do not glide in.
      store.setView(cleanView(session.view), { source: 'restore' });
      markBase(session.doc); // a session saved before feature K has no list: what is there now counts as the picture
      store.setDoc(session.doc);
      return true;
    }
  }
  try {
    const demo = await fetchDemo();
    markBase(demo);
    store.setDoc(demo);
  } catch (e) {
    actions.toast(sentence(e), { kind: 'error' });
  }
  return false;
}

/** The one orchestrated moment: after the first frame the flat picture opens up into the three-quarter view. */
async function playIntro() {
  const doc = store.state.doc;
  if (!doc || visibleCount() < 2) return;
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const was = stage.instant;
    stage.setInstant(true);
    store.setView({ stretch: openStretch(visibleCount()) }, { source: 'restore' });
    stage.setViewPreset('threeQuarter');
    stage.renderNow();
    stage.setInstant(was);
    return;
  }
  await nextFrame();
  await nextFrame();
  await sleep(INTRO_DELAY_MS);
  if (store.state.doc !== doc) return; // something else was opened meanwhile
  await stage.playOpen({ stretch: openStretch(visibleCount()) });
}

/** Applies the URL's state parameters (CONTRACT.md section 9) to the freshly opened document. */
function applyDebugParams() {
  const patch = {};
  const stretch = number('stretch');
  if (stretch !== undefined) patch.stretch = stretch;
  if (P.get('arr') === 'depth' || P.get('arr') === 'grid') patch.arrangement = P.get('arr');
  if (P.has('rot')) {
    const [x, y, z] = P.get('rot').split(',').map(Number);
    if ([x, y, z].every(Number.isFinite)) patch.rot = { x, y, z };
  }
  if (number('zoom') !== undefined) patch.zoom = number('zoom');
  if (number('fov') !== undefined) patch.fov = number('fov');
  if (P.get('theme') === 'light' || P.get('theme') === 'dark') patch.stageTheme = P.get('theme');
  if (flag('sheets') !== undefined) patch.showSheets = flag('sheets');
  if (flag('labels') !== undefined) patch.showLabels = flag('labels');
  if (flag('spin') !== undefined) patch.spin = flag('spin');
  if (Object.keys(patch).length) store.setView(patch, { source: 'debug' });

  const index = number('select');
  const layers = store.layers();
  if (index !== undefined && Number.isInteger(index) && layers[index]) store.select(layers[index].id);
  if (['orbit', 'move', 'rotate', 'scale'].includes(P.get('tool'))) store.setTool(P.get('tool'));
  if (P.has('t') && store.state.selection) {
    const names = ['x', 'y', 'z', 'rx', 'ry', 'rz', 'sx', 'sy'];
    const t = {};
    P.get('t').split(',').forEach((v, i) => {
      if (names[i] && v.trim() !== '' && Number.isFinite(Number(v))) t[names[i]] = Number(v);
    });
    if (Object.keys(t).length) store.updateLayer(store.state.selection, { t }, { label: 'Set transform' });
  }
  const dialog = P.get('dialog');
  if (dialog && shell.dialogs[dialog] && typeof shell.dialogs[dialog].open === 'function') shell.dialogs[dialog].open();
}

/**
 * menu=<name>. `select=` makes the layers list scroll its row into view, and any scroll closes an open menu, so a menu opened
 * in the same breath is gone again one frame later: it is opened after that frame (nextFrame gives up after 250 ms in a hidden tab).
 */
async function openDebugMenu(name) {
  if (typeof shell.openMenu !== 'function') return;
  await nextFrame();
  shell.openMenu(name);
}

function markReady() {
  document.body.dataset.ready = '1';
}

async function boot() {
  if (debug) {
    document.documentElement.dataset.motion = 'off'; // CSS animations and transitions off: a still can be taken at once
    stage.setInstant(true);
  }
  getStatus()
    .then((s) => store.setCaps({ openrouter: s.openrouter, gemini: s.gemini, ffmpeg: s.ffmpeg }))
    .catch((e) => actions.toast(sentence(e), { kind: 'error' }));
  readPrevious().catch(() => {});

  let restored = false;
  try {
    restored = await openFirstDocument();
  } catch (e) {
    actions.toast(sentence(e), { kind: 'error' });
  }
  installAutosave(); // in debug mode scheduleSave does nothing, so a check never overwrites the saved session

  if (debug) {
    applyDebugParams();
    stage.renderNow();
    if (P.has('menu')) await openDebugMenu(P.get('menu'));
    setTimeout(() => {
      document.body.dataset.ready = '1';
      document.body.dataset.debug = JSON.stringify(stage.debugState());
    }, 0);
    return;
  }

  const isDemo = Boolean(store.state.doc) && store.state.doc.meta && store.state.doc.meta.source === 'demo';
  if (!restored && isDemo && flag('nointro') !== true) {
    await Promise.race([playIntro().catch(() => {}), sleep(READY_LIMIT_MS)]);
  } else {
    await nextFrame();
    await nextFrame();
  }
  markReady();
}

boot().catch((e) => {
  actions.toast(sentence(e), { kind: 'error' });
  markReady();
});

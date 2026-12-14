// ui-test.js - shell harness: the real store and the real interface around a mock stage and mock actions.
// Params (CONTRACT section 9 names where they apply):
//   state=empty|doc  w1=1  select=<index from the back>  tool=orbit|move|rotate|scale  theme=light|dark
//   stretch=0..1  rot=x,y,z  zoom=n  fov=n  sheets=0|1  labels=0|1  spend=<dollars>
//   busy=1  toast=1|ok|error|info  nokey=1  noffmpeg=1  menu=export|views|options|more|log|layer
//   dialog=generate|split|rebuild|video|shortcuts  phase=progress|result|done|partial|stopped|plate|error  empty=1  fail=1
//   changes=0|3|9|he  (entries of the mock changeSheet)  previous=<name>  (caps.previous: the way-back button)
//   stage=real  mounts S1's real Stage (WebGL) in place of the mock deck, to prove the shell against it
// With any param present the page sets <html data-motion="off"> (see the inline script) and applies the state at once.
import { createStore } from '../js/store.js';
import { mountShell } from '../js/ui/shell.js';
import { buildDoc, buildSingleDoc, compose, makeCanvas } from './ui-test-art.js';
import { createMockStage } from './ui-test-stage.js';

const q = new URLSearchParams(location.search);
const has = (k) => q.has(k);
const str = (k, d = null) => (q.has(k) ? q.get(k) : d);
const num = (k, d) => {
  const v = Number(q.get(k));
  return q.has(k) && Number.isFinite(v) ? v : d;
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const phase = str('phase');
const REAL = str('stage') === 'real';
// The exact sentence of the user's own Stop (api.js / pipeline.js), and the note main.js raises for it.
const STOPPED = 'Stopped.';
const STOPPED_NOTE = 'Stopped. The call that was running may still be charged.';
// The real per-call prices (app/js/nb3/pipeline.js PRICE, 14 Dec): 1K $0.05, 2K $0.07, 4K $0.135.
const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135 };
const FILE_DIR = 'C:\\Users\\Ariel\\source\\GENERAL\\Nano Banana 3 Studio\\';

function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal && signal.aborted) {
      reject(new Error(STOPPED));
      return;
    }
    const t = setTimeout(resolve, ms);
    if (signal) signal.addEventListener('abort', () => { clearTimeout(t); reject(new Error(STOPPED)); }, { once: true });
  });
}
const never = (signal) => wait(2147483000, signal);

async function until(test, ms = 4000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if (test()) return true;
    await sleep(30);
  }
  return false;
}

function summarize(args) {
  return JSON.parse(JSON.stringify(args, (k, v) => {
    if (typeof v === 'function') return '[fn]';
    if (typeof AbortSignal !== 'undefined' && v instanceof AbortSignal) return '[signal]';
    if (typeof File !== 'undefined' && v instanceof File) return v.name;
    if (typeof v === 'string' && v.length > 60) return v.slice(0, 40) + '...';
    return v;
  }));
}

/** The mock "What changed" entries: changes=0 none, 9 nine (the list scrolls), he a Hebrew name, else three. */
function mockChanges(kind) {
  const all = [
    { id: 'l-palm', name: 'Palm', what: 'moved, turned' },
    { id: 'l-birds', name: 'Birds', what: 'hidden' },
    { id: 'l-moon', name: 'Moon', what: 'faded to 60%' },
    { id: 'l-lant', name: 'Lanterns', what: 'resized' },
    { id: 'l-title', name: 'Title', what: 'moved' },
    { id: 'l-curt', name: 'Curtain', what: 'turned' },
    { id: 'l-cloud', name: 'Cloud 2', what: 'added' },
    { id: 'l-boat', name: 'A very long layer name that has to end with an ellipsis', what: 'moved, resized, faded to 40%' },
    { id: 'l-sun', name: 'Sun', what: 'moved' },
  ];
  if (kind === '0') return [];
  if (kind === '9') return all;
  if (kind === 'he') return [{ id: 'l-he', name: 'סירה אדומה', what: 'moved' }, ...all.slice(0, 2)];
  return all.slice(0, 3);
}

function logEntries() {
  const now = Date.now();
  const e = (agoMin, what, ms, cost, ok = true) => ({ ts: new Date(now - agoMin * 60000).toISOString(), what, ms, cost, ok });
  return [
    e(2, 'Split: Palm', 21400, 0.07), e(3, 'Split: Lanterns', 18900, 0.07), e(4, 'Split: Title', 17200, 0.07),
    e(5, 'Split: background', 24100, 0.07), e(6, 'Find the parts', 6800, 0.01), e(9, 'Generate a picture', 31200, 0.15),
    e(41, 'Rebuild', 28800, 0.07), e(58, 'Split: Birds', 19500, null, false), e(26 * 60, 'Generate a picture', 27600, 0.07),
    e(27 * 60, 'Find the parts', 5900, 0.01), e(50 * 60, 'Rebuild', 30100, 0.07),
  ];
}

/** Records a short clip of the flat picture, so the video dialog has something to play. Returns '' when the browser cannot. */
async function makeClip(doc, size) {
  try {
    const w = 640;
    const hh = Math.max(2, Math.round((w * size.h) / size.w));
    const c = makeCanvas(w, hh);
    const g = c.getContext('2d');
    const flat = compose(doc, 640);
    const rec = new MediaRecorder(c.captureStream(15), { mimeType: 'video/webm' });
    const chunks = [];
    rec.ondataavailable = (ev) => chunks.push(ev.data);
    const stopped = new Promise((r) => { rec.onstop = r; });
    rec.start();
    for (let i = 0; i < 8; i++) {
      g.fillStyle = '#16171A';
      g.fillRect(0, 0, w, hh);
      const s = Math.min(w / flat.width, hh / flat.height);
      g.drawImage(flat, (w - flat.width * s) / 2, (hh - flat.height * s) / 2, flat.width * s, flat.height * s);
      await sleep(70);
    }
    rec.stop();
    await stopped;
    return URL.createObjectURL(new Blob(chunks, { type: 'video/webm' }));
  } catch {
    return '';
  }
}

async function loadFonts() {
  try {
    await Promise.race([document.fonts.load('430 13px Archivo'), sleep(3000)]);
    await Promise.race([document.fonts.load('780 15px Archivo'), sleep(1000)]);
  } catch { /* the status line below says whether it worked */ }
  return [...document.fonts].filter((f) => f.family.includes('Archivo')).map((f) => f.family + ' ' + f.status).join(', ') || 'no Archivo face';
}

async function main() {
  const fontStatus = await loadFonts();
  const store = createStore();
  const calls = [];
  const ctx = { store, actions: null, stage: null };
  let shell = null;
  let lastSplit = null; // the mock split's missing pieces, for splitRetry
  let stage = null;
  const toast = (m, o) => shell.toast(m, o);
  const dialogs = () => shell.dialogs;
  // Like pipeline.estimate: the price of the size asked for (1K when none), rounded to four decimals.
  const est = (kind, { size = '1K', parts = 0 } = {}) => {
    if (kind === 'detect') return 0.01;
    const p = PRICE[size] ?? PRICE['1K'];
    return Math.round((kind === 'split' ? (parts + 1) * p : p) * 10000) / 10000;
  };
  const rec = (name, fn) => (...args) => {
    calls.push({ name, args: summarize(args) });
    return fn(...args);
  };
  const saved = (file) => toast('Saved ' + file, { kind: 'ok' });
  const failing = () => { if (has('fail')) throw new Error('The picture could not be made. The request timed out.'); };

  const actions = {
    openFilePicker: rec('openFilePicker', () => toast('The file picker opens here.')),
    openFiles: rec('openFiles', (files) => toast('Opened ' + (files[0] ? files[0].name : 'the file'), { kind: 'ok' })),
    addLayerFiles: rec('addLayerFiles', (files) => toast(files.length + ' layers added', { kind: 'ok' })),
    loadDemo: rec('loadDemo', () => {
      store.setDoc(buildDoc());
      store.setView({ stretch: 0.4, rot: { x: -10, y: 28, z: 0 } }, { source: 'harness' });
      toast('Opened Paper theatre', { kind: 'ok' });
    }),
    newFromDataURL: rec('newFromDataURL', (url, name) => {
      if (store.state.doc) store.setCaps({ previous: store.state.doc.name });
      const d = buildSingleDoc();
      d.name = name;
      store.setDoc(d);
      toast('Opened ' + name, { kind: 'ok' });
    }),
    showGenerate: rec('showGenerate', () => dialogs().generate.open()),
    showSplit: rec('showSplit', () => dialogs().split.open()),
    showRebuild: rec('showRebuild', () => dialogs().rebuild.open()),
    showVideo: rec('showVideo', () => dialogs().video.open()),
    showShortcuts: rec('showShortcuts', () => dialogs().shortcuts.open()),
    generate: rec('generate', async ({ size, signal } = {}) => {
      try {
        if (phase === 'progress') await never(signal);
        await wait(700, signal);
      } catch (e) {
        if (e.message === STOPPED) toast(STOPPED_NOTE, { kind: 'info' });
        throw e;
      }
      failing();
      store.addSpend(est('generate', { size }));
      toast('Opened Generated picture', { kind: 'ok' });
    }),
    detectParts: rec('detectParts', async () => {
      await wait(350);
      return [
        { name: 'Title', description: 'The big white title at the bottom' },
        { name: 'Palm', description: 'The palm tree on the left, in front of the curtain' },
        { name: 'Lanterns', description: 'Three paper lanterns hanging from the top' },
        { name: 'Moon', description: 'The pale moon, top right' },
        { name: 'Curtain', description: 'The red stage curtains on both sides' },
      ];
    }),
    // phase=partial: the second part fails · phase=stopped: the service stops the run (402) after the first part, the
    // rest read Stopped · phase=plate: the background fails · then splitRetry asks again for just the missing pieces.
    split: rec('split', async ({ parts, size, onProgress, signal }) => {
      const order = [...parts.map((p, i) => i), 'background'];
      const missing = new Set();
      let asked = 0;
      for (let k = 0; k < order.length; k++) {
        if (phase === 'stopped' && k >= 1) {
          onProgress({ part: order[k], state: 'stopped' });
          missing.add(order[k]);
          continue;
        }
        onProgress({ part: order[k], state: 'working' });
        if (phase === 'progress' && k === 2) await never(signal);
        await wait(420, signal);
        asked++;
        if (phase === 'error' && k === 0) throw new Error('Nothing could be cut out. Try a larger size or a different cut-out colour.');
        const failedHere = (phase === 'partial' && k === 1) || (phase === 'plate' && order[k] === 'background');
        if (failedHere) missing.add(order[k]);
        onProgress(failedHere
          ? { part: order[k], state: 'failed', error: 'The picture came back without a cut-out.' }
          : { part: order[k], state: 'done' });
      }
      const failed = parts.filter((p, i) => missing.has(i)).map((p) => p.name);
      const plateFailed = missing.has('background');
      const cost = Math.round(asked * (PRICE[size] || PRICE['1K']) * 10000) / 10000;
      store.addSpend(cost);
      lastSplit = { missing, size };
      return {
        layers: parts.length + 1 - failed.length, cost, failed, plateFailed,
        stopped: phase === 'stopped' ? 'You are out of OpenRouter credits. Add credits at openrouter.ai, then try again.' : null,
      };
    }),
    splitRetry: rec('splitRetry', async ({ onProgress, signal } = {}) => {
      if (!lastSplit || !lastSplit.missing.size) throw new Error('Nothing to try again.');
      const keys = [...lastSplit.missing];
      keys.forEach((k) => onProgress({ part: k, state: 'waiting' }));
      for (const k of keys) {
        onProgress({ part: k, state: 'working' });
        try {
          await wait(has('retryslow') ? 2147483000 : 380, signal);
        } catch (e) {
          keys.forEach((x) => { if (lastSplit.missing.has(x)) onProgress({ part: x, state: 'stopped' }); });
          toast(STOPPED_NOTE, { kind: 'info' });
          throw e;
        }
        lastSplit.missing.delete(k);
        onProgress({ part: k, state: 'done' });
      }
      const cost = Math.round(keys.length * (PRICE[lastSplit.size] || PRICE['1K']) * 10000) / 10000;
      store.addSpend(cost);
      return { layers: keys.length, cost, failed: [], plateFailed: false, stopped: null };
    }),
    canRetrySplit: () => Boolean(lastSplit && lastSplit.missing.size),
    // The read-only "What changed" list (CONTRACT.md §7): [{ id, name, what }]; nothing in it is ever sent.
    changeSheet: rec('changeSheet', () => mockChanges(str('changes'))),
    bringBack: rec('bringBack', () => {
      const name = store.state.caps.previous;
      if (!name) return;
      const was = store.state.doc ? store.state.doc.name : null;
      const d = buildDoc();
      d.name = name;
      store.setDoc(d);
      store.setCaps({ previous: was });
      toast('Opened ' + name, { kind: 'ok' });
    }),
    flatPreview: rec('flatPreview', async () => {
      await wait(150);
      return compose(store.state.doc, 640).toDataURL('image/jpeg', 0.85);
    }),
    rebuild: rec('rebuild', async ({ size, signal } = {}) => {
      try {
        if (phase === 'progress') await never(signal);
        await wait(600, signal);
      } catch (e) {
        if (e.message === STOPPED) toast(STOPPED_NOTE, { kind: 'info' });
        throw e;
      }
      failing();
      store.addSpend(est('rebuild', { size }));
      return {
        before: compose(store.state.doc, 640).toDataURL('image/jpeg', 0.85),
        after: compose(store.state.doc, 640, 0.35).toDataURL('image/jpeg', 0.85),
        cost: est('rebuild', { size }),
      };
    }),
    exportView: rec('exportView', () => saved('paper-theatre.png')),
    exportFlat: rec('exportFlat', () => saved('paper-theatre-flat.png')),
    exportSvg: rec('exportSvg', () => saved('paper-theatre.svg')),
    exportProject: rec('exportProject', () => saved('paper-theatre.nb3.json')),
    exportLayer: rec('exportLayer', (id) => saved(store.layer(id).name.toLowerCase().replace(/\s+/g, '-') + '.png')),
    exportVideo: rec('exportVideo', async ({ move, seconds, size, onProgress, signal }) => {
      const total = seconds * 30;
      const upto = phase === 'progress' ? 47 : total;
      const step = Math.max(1, Math.round(total / 24));
      for (let f = 0; f < upto; f += step) {
        onProgress({ frame: f, total });
        await wait(40, signal);
      }
      onProgress({ frame: upto, total });
      if (phase === 'progress') await never(signal);
      return { url: await makeClip(store.state.doc, size), file: FILE_DIR + 'exports\\paper-theatre-' + move + '.mp4' };
    }),
    callLog: rec('callLog', async () => {
      await wait(120);
      return { entries: logEntries(), total: 1.14 };
    }),
    estimate: (kind, o) => est(kind, o),
    undo: rec('undo', () => store.undo()),
    redo: rec('redo', () => store.redo()),
    frame: rec('frame', () => (REAL ? stage.frame() : store.setView({ zoom: 1, pan: { x: 0, y: 0 } }, { source: 'stage' }))),
    setViewPreset: rec('setViewPreset', (name) => stage.setViewPreset(name)),
    toggleSpin: rec('toggleSpin', () => (REAL ? store.setView({ spin: !store.state.view.spin }, { source: 'harness' }) : stage.toggleSpin())),
    playOpen: rec('playOpen', () => (REAL ? stage.playOpen({ stretch: 0.4 }) : stage.animateStretch(0.4))),
    animateStretch: rec('animateStretch', (to) => stage.animateStretch(to)),
    toast: (m, o) => toast(m, o),
    renameDoc: rec('renameDoc', (name) => {
      const n = String(name).trim();
      if (n && store.state.doc) store.state.doc.name = n;
    }),
    saveDataURL: rec('saveDataURL', (url, file) => saved(file)),
  };
  ctx.actions = actions;

  // state before the shell mounts, so the first render is the real first render
  store.setCaps({ openrouter: !has('nokey'), gemini: false, ffmpeg: !has('noffmpeg'), previous: str('previous') || null });
  const empty = str('state') === 'empty';
  const single = has('w1');
  if (!empty) store.setDoc(single ? buildSingleDoc() : buildDoc());
  const rotParam = str('rot') ? str('rot').split(',').map(Number) : null;
  store.setView({
    stretch: num('stretch', empty || single ? 0 : 0.4),
    rot: rotParam ? { x: rotParam[0] || 0, y: rotParam[1] || 0, z: rotParam[2] || 0 } : (empty || single ? { x: 0, y: 0, z: 0 } : { x: -10, y: 28, z: 0 }),
    zoom: num('zoom', 1),
    fov: num('fov', 16),
    showSheets: str('sheets') !== '0',
    showLabels: str('labels') !== '0',
    stageTheme: str('theme') === 'dark' ? 'dark' : 'light',
  }, { source: 'harness' });
  if (str('tool')) store.setTool(str('tool'));
  store.addSpend(num('spend', empty ? 0 : 0.42));

  shell = mountShell(ctx);
  if (REAL) {
    const { Stage } = await import('../js/stage/stage.js');
    stage = new Stage({ container: shell.stageMount, store, navCanvas: shell.navCanvas, labelsEl: shell.labelsEl });
    if (location.search) stage.setInstant(true);
    // The floats cover part of the stage: tell it what (MAIN.md section 1).
    const setInsets = () => {
      const area = document.getElementById('stage').getBoundingClientRect();
      const rail = document.getElementById('toolRail').getBoundingClientRect();
      const dock = document.getElementById('dock').getBoundingClientRect();
      stage.setSafeInsets({ top: 16, right: 16, left: Math.round(rail.right - area.left + 12), bottom: Math.round(area.bottom - dock.top + 12) });
    };
    setInsets();
    window.addEventListener('resize', setInsets);
  } else {
    stage = createMockStage({ store, mount: shell.stageMount, labelsEl: shell.labelsEl, navCanvas: shell.navCanvas });
  }
  ctx.stage = stage;
  window.__ui = { store, actions, calls, shell, ctx, stage, dialogs: shell.dialogs };

  // state after the shell mounts, so the event paths are exercised too
  if (has('select') && store.state.doc) {
    const layer = store.state.doc.layers[num('select', 0)];
    if (layer) store.select(layer.id);
  }
  if (has('busy')) store.setBusy({ label: 'Cutting out…', done: 3, total: 8 });
  const t = str('toast');
  if (t === 'error') toast('The studio server is not answering. Start it with start-studio.bat.', { kind: 'error' });
  else if (t === 'info') toast('Opened Paper theatre');
  else if (t) toast('Split into 6 layers · $0.42', { kind: 'ok', action: { label: 'Undo', run: () => store.undo() } });
  await sleep(60);

  const menu = str('menu');
  if (menu) shell.openMenu(menu);

  const d = str('dialog');
  if (d && shell.dialogs[d]) {
    shell.dialogs[d].open();
    await sleep(60);
    const click = (sel) => {
      const b = document.querySelector('.modal ' + sel);
      if (b) b.click();
    };
    if (d === 'generate' && !has('empty')) {
      const ta = document.querySelector('.modal textarea');
      ta.value = 'A paper theatre stage at dusk: red curtains, a palm tree on the left, three paper lanterns, a pale moon.';
      ta.dispatchEvent(new Event('input', { bubbles: true }));
      if (phase === 'progress' || phase === 'error') click('[data-act="submit"]');
    }
    if (d === 'split') {
      if (!has('empty')) {
        click('[data-act="detect"]');
        await until(() => document.querySelectorAll('.modal .part').length > 0);
      }
      if (phase) click('[data-act="submit"]');
    }
    if (d === 'rebuild') {
      await until(() => document.querySelector('.modal .rebuild__preview img'));
      if (phase === 'result' || phase === 'progress' || phase === 'error') click('[data-act="submit"]');
    }
    if (d === 'video' && phase) click('[data-act="submit"]');
  }

  if (phase && d) await sleep(phase === 'progress' ? 1600 : 3600);
  await sleep(250);
  if (REAL) stage.renderNow();
  document.body.dataset.fonts = fontStatus;
  document.body.dataset.errors = String((window.__errors || []).length);
  document.body.dataset.ready = '1';
}

main().catch((err) => {
  (window.__errors = window.__errors || []).push(String(err && err.stack ? err.stack : err));
  document.body.dataset.error = String(err && err.message ? err.message : err);
  document.body.dataset.ready = '1';
});

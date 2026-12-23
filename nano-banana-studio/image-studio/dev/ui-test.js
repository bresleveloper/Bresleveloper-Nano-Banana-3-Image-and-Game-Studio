// ui-test.js - shell harness: the real store and the real interface around a mock stage and mock actions.
// Params (CONTRACT section 9 names where they apply):
//   state=empty|doc  w1=1  select=<index from the back>  tool=orbit|move|rotate|scale  theme=light|dark
//   stretch=0..1  rot=x,y,z  zoom=n  fov=n  sheets=0|1  labels=0|1  spend=<dollars>
//   previous=<name> (a saved picture to bring back: caps.previous)  busy=1  toast=1|ok|error|info  nokey=1  haskey=1 (a key saved in the browser)
//   envkey=1, direct=1, noffmpeg=1: still accepted, they change nothing (V0.1: browser only, no video), except that
//   nokey=1&envkey=1 together still count as a usable key
//   keycheck=fail|nolimit (what Check the key answers)  menu=export|views|options|more|log|layer
//   dialog=generate|split|rebuild|video|shortcuts|key|samples (video opens nothing since V0.1)  phase=progress|result|done|partial|stopfatal|error
//   retry=again|slow|nothing (what Split's "Try the failed parts again" does: fail the first piece once more | never answer | reject)  empty=1  fail=1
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
const STOPPED = 'Stopped.';
// The real per-call prices (app/js/nb3/pipeline.js PRICE): 1K $0.05, 2K $0.07, 4K $0.135.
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
  let stage = null;
  let lastSplit = null;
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

  // changeSheet() returns [{ id, name, what }] (empty = nothing moved). sheet=<n> gives n entries, sheet=0 none,
  // sheet=old the old string (what the real app answers until its logic half is built), hebrew=1 puts a Hebrew name first.
  const changeList = () => {
    const mode = str('sheet');
    if (mode === 'old') return 'Palm: moved right 36 px, turned 4 degrees.\nBirds: hidden.';
    const base = [
      { id: 'l1', name: 'Palm', what: 'moved 36 px to the right; turned 4 degrees' },
      { id: 'l2', name: 'Birds', what: 'hidden' },
    ];
    const n = mode === null ? 2 : Math.max(0, Math.floor(Number(mode)) || 0);
    const out = [];
    for (let i = 0; i < n; i++) {
      out.push(base[i] || { id: 'l' + (i + 1), name: 'Lantern ' + (i + 1) + ' with a very long layer name that cannot fit in one line', what: 'moved 12% to the left, 8% up; scaled to 120% of its width; turned 15 degrees; faded to 60%' });
    }
    if (has('hebrew') && out.length) out[0] = { ...out[0], name: 'דקל על החוף' };
    return out;
  };

  // The key actions of docs/KEY.md section 5, on a fake key store (nothing is stored anywhere).
  const KEY_OK = /^[\x21-\x7e]{20,300}$/;
  const mask = (k) => (k ? k.slice(0, 9) + '…' + k.slice(-4) : '');
  const keyMode = { stored: has('haskey') ? 'sk-or-v1-0123456789abcdefa1b2' : '' };
  const syncCaps = () => store.setCaps({ browserKey: Boolean(keyMode.stored), openrouter: Boolean(keyMode.stored) });
  const SAMPLE_LIST = [
    { id: 'paper-theatre', name: 'Paper theatre', note: '13 layers', file: '../demo/paper-theatre.svg', thumb: '../samples/thumbs/paper-theatre.webp' },
    { id: 'lighthouse-layers', name: 'Lighthouse bay, split by Nano Banana 3', note: '4 layers', file: '../samples/lighthouse-layers.nb3.json', thumb: '../samples/thumbs/lighthouse-layers.webp' },
  ];

  const actions = {
    showKey: rec('showKey', () => dialogs().key.open()),
    keyInfo: () => ({ stored: mask(keyMode.stored) }),
    saveKey: rec('saveKey', async (key) => {
      await wait(80);
      if (!KEY_OK.test(String(key).trim())) throw new Error('That OpenRouter key does not look right. Paste it again.');
      keyMode.stored = String(key).trim();
      syncCaps();
      toast('Key saved in this browser.', { kind: 'ok' });
      return { stored: mask(keyMode.stored) };
    }),
    forgetKey: rec('forgetKey', () => {
      keyMode.stored = '';
      syncCaps();
      toast('Key removed from this browser.');
    }),
    checkKey: rec('checkKey', async () => {
      await wait(300);
      if (str('keycheck') === 'fail') throw new Error('OpenRouter refused this key.');
      return { ok: true, source: 'page', label: 'My test key', limit: 10, limitRemaining: str('keycheck') === 'nolimit' ? null : 4.2, usage: 5.8, isFreeTier: false };
    }),
    showSamples: rec('showSamples', () => dialogs().samples.open()),
    listSamples: () => SAMPLE_LIST,
    openSample: rec('openSample', (id) => toast('Opened ' + id, { kind: 'ok' })),
    openFilePicker: rec('openFilePicker', () => toast('The file picker opens here.')),
    openFiles: rec('openFiles', (files) => toast('Opened ' + (files[0] ? files[0].name : 'the file'), { kind: 'ok' })),
    addLayerFiles: rec('addLayerFiles', (files) => toast(files.length + ' layers added', { kind: 'ok' })),
    loadDemo: rec('loadDemo', () => {
      store.setDoc(buildDoc());
      store.setView({ stretch: 0.4, rot: { x: -10, y: 28, z: 0 } }, { source: 'harness' });
      toast('Opened Paper theatre', { kind: 'ok' });
    }),
    newFromDataURL: rec('newFromDataURL', (url, name) => {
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
      if (phase === 'progress') await never(signal);
      await wait(700, signal);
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
    split: rec('split', async ({ parts, size, onProgress, signal }) => {
      const order = [...parts.map((p, i) => i), 'background'];
      const failedIdx = [];
      let plate = false;
      let stopped = null;
      let calls = 0;
      for (let k = 0; k < order.length; k++) {
        // phase=stopfatal: the service stops answering at the third piece; every piece after it never runs
        if (phase === 'stopfatal' && k === 2) {
          stopped = 'OpenRouter says the credits are used up.';
          for (let j = k; j < order.length; j++) {
            onProgress({ part: order[j], state: 'stopped' });
            if (order[j] === 'background') plate = true;
            else failedIdx.push(order[j]);
          }
          break;
        }
        onProgress({ part: order[k], state: 'working' });
        if (phase === 'progress' && k === 2) await never(signal);
        await wait(420, signal);
        if (phase === 'error' && k === 0) throw new Error('Nothing could be cut out. Try a larger size or a different cut-out colour.');
        calls += 1;
        const failedHere = phase === 'partial' && k === 1;
        if (failedHere) failedIdx.push(order[k]);
        onProgress(failedHere
          ? { part: order[k], state: 'failed', error: 'The picture came back without a cut-out.' }
          : { part: order[k], state: 'done' });
      }
      const failed = failedIdx.map((i) => parts[i].name);
      const cost = Math.round(calls * PRICE[size] * 10000) / 10000;
      store.addSpend(cost);
      lastSplit = { parts, size, failedIdx, plate, round: 0 };
      return { layers: parts.length + 1 - failed.length - (plate ? 1 : 0), cost, failed, failedIdx: failedIdx.filter((i) => i !== 'background'), plateFailed: plate, stopped };
    }),
    splitRetry: rec('splitRetry', async ({ onProgress, signal }) => {
      if (!lastSplit || str('retry') === 'nothing') throw new Error('Nothing to try again.');
      const L = lastSplit;
      const keys = [...L.failedIdx, ...(L.plate ? ['background'] : [])];
      const stillIdx = [];
      let stillPlate = false;
      let calls = 0;
      for (let k = 0; k < keys.length; k++) {
        onProgress({ part: keys[k], state: 'working' });
        if (str('retry') === 'slow') await never(signal);
        await wait(420, signal);
        calls += 1;
        const again = str('retry') === 'again' && L.round === 0 && k === 0;
        if (again) {
          if (keys[k] === 'background') stillPlate = true; else stillIdx.push(keys[k]);
          onProgress({ part: keys[k], state: 'failed', error: 'The picture came back without a cut-out.' });
        } else {
          onProgress({ part: keys[k], state: 'done' });
        }
      }
      const cost = Math.round(calls * PRICE[L.size] * 10000) / 10000;
      store.addSpend(cost);
      L.round += 1;
      L.failedIdx = stillIdx;
      L.plate = stillPlate;
      return { layers: keys.length - stillIdx.length - (stillPlate ? 1 : 0), cost, failed: stillIdx.map((i) => L.parts[i].name), failedIdx: stillIdx.filter((i) => i !== 'background'), plateFailed: stillPlate, stopped: null };
    }),
    bringBack: rec('bringBack', () => toast('Brought back "' + (store.state.caps.previous || 'the last picture') + '".', { kind: 'ok' })),
    changeSheet: rec('changeSheet', () => changeList()),
    flatPreview: rec('flatPreview', async () => {
      await wait(150);
      return compose(store.state.doc, 640).toDataURL('image/jpeg', 0.85);
    }),
    rebuild: rec('rebuild', async ({ size, signal } = {}) => {
      if (phase === 'progress') await never(signal);
      await wait(600, signal);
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
    centre: rec('centre', () => {}),
    reset: rec('reset', () => {}),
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
  store.setCaps({
    openrouter: !has('nokey') || has('haskey') || has('envkey'),
    browserKey: has('haskey'), previous: str('previous'),
  });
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

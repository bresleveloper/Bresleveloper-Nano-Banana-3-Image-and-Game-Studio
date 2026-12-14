// SMOKE-run.mjs - the one real, paid test of NB3 Studio v2. A long-lived runner: it owns our own hidden studio server
// (port 4585) and a hidden Chrome driven through build/tools/cdp.mjs, and does one step at a time when it is sent a
// command (SMOKE-cmd.mjs). Nothing here changes a product file. Every paid call goes through the studio's own code and
// the REAL server; the page hook (SMOKE-hook.js) only records, and refuses any paid call beyond the allowance a step set.
//   node build/checks/SMOKE-run.mjs            (leave it running in the background; stop it with the `shutdown` command)
import { launch } from '../tools/cdp.mjs';
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import * as L from './SMOKE-lib.mjs';

const { HERE, BASE, PICS, SHOTS, sleep } = L;
const INBOX = join(HERE, 'SMOKE-inbox');
const OUTBOX = join(HERE, 'SMOKE-outbox');
const STATE_FILE = join(HERE, 'SMOKE-state.json');
const LOG_FILE = join(HERE, 'SMOKE-run.log');
for (const d of [INBOX, OUTBOX]) mkdirSync(d, { recursive: true });
for (const f of readdirSync(INBOX)) rmSync(join(INBOX, f), { force: true });

const HARD = 1.0;          // the owner's hard stop, in dollars
const PLAN = 0.5;          // the planned ceiling
const CALL_WORST = 0.05;   // worst case of one 1K picture call, for the pre-check
const DETECT_WORST = 0.003;
const J = JSON.stringify;
const log = (line) => { const s = new Date().toISOString().slice(11, 23) + ' ' + line; console.log(s); appendFileSync(LOG_FILE, s + '\n'); };

// ---------------------------------------------------------------- state that survives between commands

const prev = L.readJson(STATE_FILE, null);
const S = prev || { baseline: null, done: {}, failed: {}, parts: [], kept: [], notes: {}, steps: {} };
let b = null;
let srv = null;
const save = () => L.writeJson(STATE_FILE, S);

// ---------------------------------------------------------------- page helpers

const E = (expr) => b.eval(expr);
const NB = (expr) => b.eval(`(() => { const { store, stage, actions } = window.__nb3; return (${expr}); })()`);
const offScript = (sel) => `(() => { const e = document.querySelector(${J(sel)}); return Boolean(!e || e.disabled || e.getAttribute('aria-disabled') === 'true'); })()`;

async function settle(maxMs = 8000) {
  const t0 = Date.now();
  let last = null;
  let still = 0;
  while (Date.now() - t0 < maxMs) {
    const s = await NB(`(() => { const d = stage.debugState(); const q = (v) => Math.round(v * 1000) / 1000; return JSON.stringify([d.rot, q(d.zoom), q(d.pan.x), q(d.pan.y), q(d.stretch), q(d.distance), d.sheets.map((s) => s.pos.map(q))]); })()`);
    if (s === last) { if (++still >= 3) return true; } else { still = 0; last = s; }
    await sleep(80);
  }
  return false;
}

async function shot(name) {
  const file = join(SHOTS, 'SMOKE-' + name + '.png');
  await b.screenshot(file);
  return file;
}

async function clickSel(sel, o) {
  const r = await b.rect(sel);
  if (!r) throw new Error('no element ' + sel);
  await b.click(r.cx, r.cy, o);
  return r;
}

async function clickByText(sel, text) {
  const r = await E(`(() => { const e = [...document.querySelectorAll(${J(sel)})].find((x) => x.textContent.trim() === ${J(text)}); if (!e) return null; const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
  if (!r) throw new Error('no ' + sel + ' with text ' + text);
  await b.click(r.cx, r.cy);
}

const rowRect = (name, part = '') => E(`(() => { const row = [...document.querySelectorAll('#layersPanel .lrow')].find((r) => (r.querySelector('.lrow__name') || r.querySelector('.lrow__rename') || {}).textContent === ${J(name)}); if (!row) return null; row.scrollIntoView({ block: 'nearest' }); const e = ${part ? `row.querySelector(${J(part)})` : 'row'}; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
async function clickRow(name, part = '.lrow__name', o) {
  const r = await rowRect(name, part);
  if (!r) throw new Error('no row ' + name + ' ' + part);
  await b.click(r.cx, r.cy, o);
  return r;
}

const modalOpen = () => E(`document.body.classList.contains('has-modal')`);
const dlgSize = () => E(`(() => { const on = document.querySelector('#modalRoot [aria-label="Size"] .seg__item[aria-checked="true"]'); return on ? on.textContent.trim() : null; })()`);
const dlgNote = () => E(`(() => { const n = document.querySelector('#modalRoot .dlg-info .note'); return n ? n.textContent.trim() : null; })()`);
const dlgTitle = () => E(`(() => { const n = document.querySelector('#modalRoot .modal__title'); return n ? n.textContent.trim() : null; })()`);
const bannerTexts = () => E(`[...document.querySelectorAll('#modalRoot .msg--error')].map((e) => e.innerText.replace(/\\s+/g, ' ').trim())`);
const toastsNow = () => E(`[...document.querySelectorAll('#toasts .toast')].map((t) => { const m = t.querySelector('.toast__msg'); const a = t.querySelector('.toast__action'); return (m ? m.textContent : '') + (a ? ' [button: ' + a.textContent + ']' : ''); })`);
const spendMeter = () => E(`document.getElementById('spendBtn').textContent.trim()`);
const segChecked = (label) => E(`(() => { const on = document.querySelector('#modalRoot [aria-label=${J(label)}] .seg__item[aria-checked="true"]'); return on ? on.textContent.trim() : null; })()`);

async function openDialog(act) {
  await clickSel(`#topbar [data-act="${act}"]`);
  await b.waitFor(`document.body.classList.contains('has-modal')`, 4000);
  await sleep(350);
}

async function waitEither(a, other, ms) {
  const t0 = Date.now();
  for (;;) {
    if (await E(`Boolean(${a})`)) return 'a';
    if (other && (await E(`Boolean(${other})`))) return 'b';
    if (Date.now() - t0 > ms) return 'timeout';
    await sleep(150);
  }
}

const allow = (image, detect) => E(`(() => { window.__rec.allow.image = ${image}; window.__rec.allow.detect = ${detect}; return true; })()`);
const callsNow = () => E('JSON.parse(JSON.stringify(window.__rec.calls))');

const layersInfo = () => NB(`store.layers().map((l) => ({ id: l.id, name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, box: { ...l.box }, t: { ...l.t }, bmp: l.bitmap ? [l.bitmap.width, l.bitmap.height] : null, srcType: l.src && l.src.type }))`);
const docInfo = () => NB(`store.state.doc ? { name: store.state.doc.name, frame: { ...store.state.doc.frame }, source: store.state.doc.meta && store.state.doc.meta.source, prompt: store.state.doc.meta && store.state.doc.meta.prompt, n: store.layers().length, spend: store.state.spend, view: JSON.parse(JSON.stringify(store.state.view)), canUndo: store.canUndo() } : null`);

function once(step) {
  if (S.done[step]) throw new Error(`SMOKE: step "${step}" already succeeded. A paid step that succeeded is never repeated.`);
}

function guardBudget(label, imageCalls, detectCalls = 0, limit = HARD) {
  const spent = L.spentSince(S.baseline);
  const worst = imageCalls * CALL_WORST + detectCalls * DETECT_WORST;
  if (spent + worst > limit + 1e-9) {
    throw new Error(`SMOKE budget stop before ${label}: spent $${spent.toFixed(4)} + worst case $${worst.toFixed(3)} would pass $${limit.toFixed(2)}.`);
  }
  return { spent, worst, limit };
}

/** Saves answer number n of the page's call record (raw bytes, true extension) and, when it is not a PNG, a PNG made by the page too. */
async function savePic(n, name) {
  const url = await E(`window.__rec.pics[${n}] || null`);
  if (!url) return null;
  const r = L.saveDataURL(url, name);
  if (r.mediaType !== 'image/png') {
    const png = await E(`(async () => { const im = new Image(); im.src = window.__rec.pics[${n}]; await im.decode(); const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight; c.getContext('2d').drawImage(im, 0, 0); return c.toDataURL('image/png'); })()`);
    r.png = L.saveDataURL(png, name).file;
  }
  return r;
}

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'x';
const partOfPrompt = (p) => {
  const m = /Keep only one thing: ([^\n]*?)(?: \(([^)]*)\))?\.\n/.exec(p || '');
  if (m) return m[1];
  if (/Remove these things completely/.test(p || '')) return 'plate';
  return null;
};

// ---------------------------------------------------------------- the steps

const H = {};

H.status = async () => ({
  server: { port: L.PORT, pid: srv && srv.pid },
  baseline: S.baseline, ledgerLines: L.ledgerLines().length, spent: L.spentSince(S.baseline),
  done: S.done, failed: S.failed, errors: b.errors.length, doc: await docInfo(),
  allow: await E('window.__rec.allow'), calls: (await callsNow()).length,
});

H.eval = async ({ expr }) => ({ value: await E(expr) });
H.shot = async ({ name }) => ({ file: await shot(name || 'adhoc') });
H.ledger = async () => ({ baseline: S.baseline, spent: L.spentSince(S.baseline), rows: L.ledgerSince(S.baseline) });
H.ui = async () => ({ ui: await E('window.__rec.ui'), errors: b.errors });

// ---- step 1: Generate through the real dialog (1 call)
H.generate = async ({ prompt, dry }) => {
  if (!dry) once('generate');
  const text = prompt || S.notes.prompt;
  const chk = guardBudget('Generate', 1);
  const e0 = b.errors.length;
  await openDialog('generate');
  const pre = { title: await dlgTitle(), size: await dlgSize(), note: await dlgNote(), focus: await E('document.activeElement && document.activeElement.tagName'), placeholder: await E(`document.querySelector('#modalRoot textarea').placeholder`) };
  await shot('01a-generate-dialog-empty');
  await E(`document.querySelector('#modalRoot textarea').select()`); // a dry run may have left its text in the dialog's memory
  await b.type(text);
  await clickByText('#modalRoot [aria-label="Shape"] .seg__item', 'Landscape');
  await sleep(200);
  const form = {
    size: await dlgSize(), note: await dlgNote(), shape: await segChecked('Shape'),
    prompt: await E(`document.querySelector('#modalRoot textarea').value`), submitOff: await E(offScript('#modalRoot [data-act="submit"]')),
  };
  if (form.prompt !== text) throw new Error('SMOKE: the prompt did not arrive in the dialog: ' + form.prompt.slice(0, 80));
  if (form.size !== '1K') throw new Error('SMOKE: the Size control is not on 1K: ' + form.size);
  const shotForm = await shot('01b-generate-dialog-filled');
  if (dry) {
    await E(`document.body.classList.contains('has-modal') && document.querySelector('#modalRoot [data-act="cancel"]').click()`);
    await sleep(300);
    return { dry: true, pre, form };
  }
  await allow(1, 0);
  const t0 = Date.now();
  await clickSel('#modalRoot [data-act="submit"]');
  S.notes.generateClickedAt = new Date().toISOString();
  const outcome = await waitEither(`!document.body.classList.contains('has-modal')`, `document.querySelector('#modalRoot .msg--error')`, 240000);
  const wallMs = Date.now() - t0;
  const shotAfterOpen = outcome === 'a' ? await shot('01c-after-generate-toast') : null;
  await allow(0, 0);
  const calls = await callsNow();
  const call = calls[calls.length - 1];
  if (outcome !== 'a') {
    S.failed.generate = (S.failed.generate || 0) + 1;
    const res = { ok: false, outcome, banners: await bannerTexts(), call, wallMs };
    save();
    return res;
  }
  await settle();
  const toasts = await toastsNow();
  const pic = await savePic(call.n, '01-generate');
  const res = {
    ok: true, wallMs, budget: chk, pre, form, call, picture: pic, doc: await docInfo(), layers: await layersInfo(), toasts, spendMeter: await spendMeter(),
    shots: { shotForm, shotAfterOpen }, newErrors: b.errors.slice(e0),
  };
  S.done.generate = true;
  S.steps.generate = res;
  save();
  return res;
};

// ---- step 2: find the parts (Split dialog, 1 small call)
H.find = async ({ dry } = {}) => {
  if (!dry) once('find');
  const chk = guardBudget('Find the parts', 0, 1);
  const e0 = b.errors.length;
  await openDialog('split');
  const pre = { title: await dlgTitle(), size: await dlgSize(), note: await dlgNote(), cutout: await segChecked('Cut-out'), rows: await E(`document.querySelectorAll('#modalRoot .part').length`) };
  await shot('02a-split-dialog-empty');
  if (dry) {
    await E(`document.querySelector('#modalRoot [data-act="cancel"]').click()`);
    await sleep(300);
    return { dry: true, pre };
  }
  await allow(0, 1);
  const t0 = Date.now();
  await clickSel('#modalRoot [data-act="detect"]');
  const midNote = await E(`(document.querySelector('#modalRoot .dlg-info') || {}).innerText`);
  const outcome = await waitEither(`document.querySelectorAll('#modalRoot .part').length > 0`, `document.querySelector('#modalRoot .msg--error')`, 90000);
  const wallMs = Date.now() - t0;
  await sleep(300);
  await allow(0, 0);
  const calls = await callsNow();
  const call = calls[calls.length - 1];
  if (outcome !== 'a') {
    S.failed.find = (S.failed.find || 0) + 1;
    const res = { ok: false, outcome, banners: await bannerTexts(), call, wallMs, midNote };
    await shot('02b-split-dialog-detect-failed');
    save();
    return res;
  }
  const rows = await E(`[...document.querySelectorAll('#modalRoot .part')].map((r) => ({ name: r.querySelector('.part__name').value, description: r.querySelector('.part__desc').value }))`);
  const info = { note: await dlgNote(), submitLabel: await E(`document.querySelector('#modalRoot [data-act="submit"]').textContent.trim()`), size: await dlgSize() };
  const shotFound = await shot('02b-split-dialog-found');
  const res = { ok: true, wallMs, budget: chk, pre, midNote, rows, info, call, detectBackground: call.detect && call.detect.background, newErrors: b.errors.slice(e0), shotFound };
  S.parts = rows;
  S.done.find = true;
  S.steps.find = res;
  save();
  return res;
};

// ---- step 2b: type the three parts by hand (only when "Find the parts" fails), free
H.typeParts = async ({ parts }) => {
  if (!(await modalOpen())) await openDialog('split');
  for (const p of parts) {
    await clickSel('#modalRoot [data-act="add-part"]');
    await sleep(200);
    await b.type(p.name);
    await b.key('Enter');
    await sleep(150);
    await b.type(p.description || '');
    await sleep(150);
  }
  const rows = await E(`[...document.querySelectorAll('#modalRoot .part')].map((r) => ({ name: r.querySelector('.part__name').value, description: r.querySelector('.part__desc').value }))`);
  await shot('02b-split-dialog-typed');
  S.parts = rows;
  S.kept = rows;
  save();
  return { rows, note: await dlgNote() };
};

// ---- step 2c: keep exactly the chosen parts (remove the others in the dialog), then leave the dialog, free
H.trim = async ({ keep }) => {
  if (!(await modalOpen())) await openDialog('split');
  let rows = await E(`[...document.querySelectorAll('#modalRoot .part')].map((r) => r.querySelector('.part__name').value)`);
  const drop = rows.map((n, i) => ({ n, i })).filter((r) => !keep.includes(r.n)).map((r) => r.i).sort((x, y) => y - x);
  for (const i of drop) {
    await clickSel(`#modalRoot .part:nth-child(${i + 1}) .part__remove`);
    await sleep(200);
  }
  rows = await E(`[...document.querySelectorAll('#modalRoot .part')].map((r) => ({ name: r.querySelector('.part__name').value, description: r.querySelector('.part__desc').value }))`);
  const note = await dlgNote();
  const label = await E(`document.querySelector('#modalRoot [data-act="submit"]').textContent.trim()`);
  const file = await shot('02c-split-dialog-three-parts');
  await clickSel('#modalRoot [data-act="cancel"]');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 3000);
  S.kept = rows;
  save();
  return { kept: rows, note, label, file };
};

// ---- step 3: the probe, one cut-out with a transparent background, made in the page exactly as splitPicture makes it
const PAGE_ANALYZE = `
function analyzeAlpha(canvas, K, R) {
  const w = canvas.width, h = canvas.height, n = w * h;
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  let a0 = 0, lt128 = 0, lt250 = 0, a255 = 0, mid = 0;
  for (let i = 3; i < d.length; i += 4) { const a = d[i]; if (a === 0) a0++; if (a < 128) lt128++; if (a < 250) lt250++; if (a === 255) a255++; else if (a > 0) mid++; }
  const g = R.sampleImageData(canvas, 256, 'nearest').data;
  let soft = 0;
  for (let i = 3; i < g.length; i += 4) if (g[i] < 250) soft++;
  const gn = g.length / 4;
  const clear = lt128 / n, solid = (n - lt250) / n;
  return {
    w, h, pixels: n, alphaEq0: a0 / n, alphaLt128: clear, alphaLt250: lt250 / n, alphaEq255: a255 / n, alphaPartial: mid / n,
    gridSamples: gn, gridSoftShare: soft / gn, hasRealAlpha: K.hasRealAlpha(canvas),
    usableAlpha: clear >= 0.05 && solid >= 0.0002, clearShare: clear, solidShare: solid,
    box16: R.alphaBox(canvas, 16), box8: R.alphaBox(canvas, 8),
  };
}
function cropMarginsLike(canvas, margins, R) {
  if (!margins) return canvas;
  const w = canvas.width, h = canvas.height;
  const x = Math.round(margins.l * w), y = Math.round(margins.t * h);
  return R.cropCanvas(canvas, { x, y, w: w - x - Math.round(margins.r * w), h: h - y - Math.round(margins.b * h) });
}
`;

H.probe = async ({ part }) => {
  once('probe');
  const chk = guardBudget('the probe', 1);
  const e0 = b.errors.length;
  await allow(1, 0);
  const t0 = Date.now();
  const r = await E(`(async () => {
    ${PAGE_ANALYZE}
    const P = await import('/js/nb3/pipeline.js');
    const A = await import('/js/nb3/api.js');
    const K = await import('/js/nb3/keying.js');
    const R = await import('/js/io/raster.js');
    const part = ${J(part)};
    const picture = window.__nb3.stage.captureFlat({ maxSide: 2048, background: '#FFFFFF' });
    const sent = P.prepareForModel(picture, 2048);
    window.__smoke = { picture, sent, part };
    const t0 = performance.now();
    let res = null, err = null;
    const prompt = P.alphaPrompt(part);
    try {
      res = await A.requestImage({ prompt, aspect: sent.aspect, size: '1K', images: [sent.dataURL], purpose: 'cutout', background: 'transparent' });
    } catch (e) { err = { message: String(e.message), status: e.status }; }
    const out = { prompt, ms: Math.round(performance.now() - t0), err, pictureSize: [picture.width, picture.height], sentAspect: sent.aspect, sentMargins: sent.margins, sentChars: sent.dataURL.length, sentHead: sent.dataURL.slice(0, 24) };
    if (res) {
      out.mediaType = res.mediaType; out.cost = res.cost; out.usage = res.usage; out.serverMs = res.ms; out.imageChars = res.image.length;
      const d = await R.decodeImage(res.image, 4096);
      out.decoded = { w: d.canvas.width, h: d.canvas.height, naturalW: d.naturalW, naturalH: d.naturalH, resized: d.resized };
      out.alpha = analyzeAlpha(d.canvas, K, R);
    }
    return out;
  })()`);
  const wallMs = Date.now() - t0;
  await allow(0, 0);
  const calls = await callsNow();
  const call = calls[calls.length - 1];
  const res = { ok: !r.err, wallMs, budget: chk, probe: r, call, newErrors: b.errors.slice(e0) };
  if (call && !call.refused) {
    // the sent picture is saved once: the compare step reuses these exact bytes
    const sentUrl = await E('window.__smoke.sent.dataURL');
    res.sentPicture = L.saveDataURL(sentUrl, '03-sent-to-model');
  }
  if (r.err) {
    S.failed.probe = (S.failed.probe || 0) + 1;
    S.steps.probeFailed = res;
    save();
    return res;
  }
  res.picture = await savePic(call.n, '03-probe-alpha-answer');
  S.done.probe = true;
  S.steps.probe = res;
  save();
  return res;
};

// ---- step 4: Split through the real dialog
H.split = async ({ mode, allowCalls = 6, dry }) => {
  if (!dry) once('split');
  const chk = guardBudget('the Split', allowCalls);
  const e0 = b.errors.length;
  await openDialog('split');
  const rows = await E(`[...document.querySelectorAll('#modalRoot .part')].map((r) => ({ name: r.querySelector('.part__name').value, description: r.querySelector('.part__desc').value }))`);
  if (rows.length !== 3) throw new Error('SMOKE: the Split dialog holds ' + rows.length + ' parts, expected 3');
  await clickByText('#modalRoot [aria-label="Cut-out"] .seg__item', mode);
  await sleep(200);
  const form = { rows, size: await dlgSize(), cutout: await segChecked('Cut-out'), note: await dlgNote(), submitLabel: await E(`document.querySelector('#modalRoot [data-act="submit"]').textContent.trim()`) };
  if (form.size !== '1K') throw new Error('SMOKE: the Size control is not on 1K: ' + form.size);
  if (form.cutout !== mode) throw new Error('SMOKE: the Cut-out control is not on ' + mode + ': ' + form.cutout);
  const shotForm = await shot('04a-split-dialog-form');
  if (dry) {
    await E(`document.querySelector('#modalRoot [data-act="cancel"]').click()`);
    await sleep(300);
    return { dry: true, form };
  }
  const nCalls0 = (await callsNow()).length;
  await allow(allowCalls, 0);
  const t0 = Date.now();
  await clickSel('#modalRoot [data-act="submit"]');
  // watch the progress list; take a few screenshots on the way
  const shots = [];
  const seen = [];
  let lastText = '';
  let tShot = 0;
  let outcome = 'timeout';
  while (Date.now() - t0 < 300000) {
    const st = await E(`(() => ({ open: document.body.classList.contains('has-modal'), progress: (document.querySelector('#modalRoot .progress') || {}).innerText || '', close: Boolean(document.querySelector('#modalRoot [data-act="close"]')), retry: Boolean(document.querySelector('#modalRoot [data-act="retry"]')), stop: Boolean(document.querySelector('#modalRoot [data-act="stop"]')), busy: (() => { const e = document.getElementById('busy'); return e && !e.hidden ? e.innerText.replace(/\\s+/g, ' ').trim() : ''; })() }))()`);
    const flat = st.progress.replace(/\s+/g, ' ');
    if (flat && flat !== lastText) {
      lastText = flat;
      seen.push({ t: Date.now() - t0, text: flat, busy: st.busy });
      if (shots.length < 4 && Date.now() - tShot > 2500) {
        shots.push(await shot('04b-split-running-' + (shots.length + 1)));
        tShot = Date.now();
      }
    }
    if (!st.open) { outcome = 'closed'; break; }
    if (st.close && !st.stop) { outcome = 'done-with-failures'; break; }
    if (st.retry) { outcome = 'error'; break; }
    await sleep(250);
  }
  const wallMs = Date.now() - t0;
  const shotAfterDialog = await shot('04c-after-split-dialog');
  const toastsAfter = await toastsNow();
  const banners = await bannerTexts();
  const progressFinal = await E(`(document.querySelector('#modalRoot .progress') || {}).innerText || null`);
  await allow(0, 0);
  const calls = (await callsNow()).slice(nCalls0);
  const res = { ok: outcome === 'closed', outcome, wallMs, budget: chk, form, seen, shots, shotForm, shotAfterDialog, toastsAfter, banners, progressFinal, calls, newErrors: b.errors.slice(e0) };
  // every picture the run got back
  res.pics = [];
  for (const c of calls) {
    if (c.refused) continue;
    const part = partOfPrompt(c.prompt);
    const name = '04-split-answer-' + String(c.n).padStart(2, '0') + '-' + slug(part || 'x') + (c.background ? '-' + c.background : '');
    const pic = await savePic(c.n, name);
    res.pics.push({ n: c.n, part, background: c.background, status: c.status, pic });
  }
  if (outcome === 'done-with-failures' || outcome === 'closed') {
    await clickSel('#modalRoot [data-act="close"]').catch(() => {});
    await b.waitFor(`!document.body.classList.contains('has-modal')`, 3000).catch(() => {});
  }
  await settle();
  res.doc = await docInfo();
  res.layers = await layersInfo();
  res.spendMeter = await spendMeter();
  await shot('04d-deck-after-split-as-left');
  S.steps.split = res;
  if (outcome === 'closed') S.done.split = true; else S.failed.split = (S.failed.split || 0) + 1;
  save();
  return res;
};

// ---- the deck after the split: flat, fanned, all the way; the recomposition capture; the layer pictures (all free)
H.deck = async () => {
  const out = { shots: {} };
  const frame = (await docInfo()).frame;
  await b.key('2');
  await settle();
  out.shots.fanned = await shot('05a-deck-fanned-threeQuarter');
  await clickSel('#dock [data-act="all"]');
  await settle(10000);
  out.shots.allTheWay3q = await shot('05b-deck-all-the-way-threeQuarter');
  await b.key('1');
  await settle();
  out.shots.allTheWayFront = await shot('05c-deck-all-the-way-front');
  await clickSel('#dock [data-act="flat"]');
  await settle(10000);
  out.shots.flatFront = await shot('05d-deck-flat-front');
  out.stage = await NB(`({ rot: stage.debugState().rot, stretch: stage.debugState().stretch })`);
  // the flat, face-on capture at the frame's own size, on white and on transparent
  for (const [tag, bg] of [['white', '#FFFFFF'], ['transparent', 'transparent']]) {
    const url = await E(`window.__nb3.stage.captureFlat({ maxSide: ${Math.max(frame.w, frame.h)}, background: ${J(bg)} }).toDataURL('image/png')`);
    out['flat_' + tag] = L.saveDataURL(url, '05-recomposed-flat-' + tag);
  }
  const view = await E(`window.__nb3.stage.captureView({ scale: 1, background: 'stage' }).toDataURL('image/png')`);
  out.stageView = L.saveDataURL(view, '05-stage-view-flat-front');
  // the layer pictures as the studio holds them
  const ls = await NB(`store.layers().map((l) => ({ name: l.name, kind: l.kind, url: l.bitmap.toDataURL('image/png'), box: { ...l.box }, bmp: [l.bitmap.width, l.bitmap.height] }))`);
  out.layers = [];
  for (const l of ls) {
    const f = L.saveDataURL(l.url, '05-layer-' + slug(l.name));
    out.layers.push({ name: l.name, kind: l.kind, box: l.box, bmp: l.bmp, file: f.file });
  }
  S.steps.deck = out;
  save();
  return out;
};

// ---- step 5: the key-colour cut-out of the same first part, made in the page like splitPicture's key mode, then keyed
H.compare = async ({ key }) => {
  once('compare');
  const chk = guardBudget('the key-colour compare', 1);
  const e0 = b.errors.length;
  await allow(1, 0);
  const t0 = Date.now();
  const r = await E(`(async () => {
    ${PAGE_ANALYZE}
    const P = await import('/js/nb3/pipeline.js');
    const A = await import('/js/nb3/api.js');
    const K = await import('/js/nb3/keying.js');
    const R = await import('/js/io/raster.js');
    const { sent, picture, part } = window.__smoke;
    const picked = K.pickKey(picture);
    const keyObj = ${J(key || null)} ? K.KEYS[${J(key || '')}] : picked;
    const prompt = P.isolatePrompt(part, keyObj);
    const t0 = performance.now();
    let res = null, err = null;
    try {
      res = await A.requestImage({ prompt, aspect: sent.aspect, size: '1K', images: [sent.dataURL], purpose: 'cutout' });
    } catch (e) { err = { message: String(e.message), status: e.status }; }
    const out = { prompt, pickKeyChose: picked.name, keyUsed: keyObj.name, ms: Math.round(performance.now() - t0), err, sentHash: null };
    if (res) {
      out.mediaType = res.mediaType; out.cost = res.cost; out.usage = res.usage; out.serverMs = res.ms;
      const d = await R.decodeImage(res.image, 4096);
      const canvas = cropMarginsLike(d.canvas, sent.margins, R);
      out.decoded = { w: canvas.width, h: canvas.height, naturalW: d.naturalW, naturalH: d.naturalH, resized: d.resized };
      const t1 = performance.now();
      const keyed = K.keyOut(canvas, keyObj);
      out.keyOutMs = Math.round(performance.now() - t1);
      out.backdrop = K.measureBackdrop(canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, keyObj.rgb);
      out.alpha = analyzeAlpha(keyed, K, R);
      out.keyedPNG = keyed.toDataURL('image/png');
    }
    return out;
  })()`);
  const wallMs = Date.now() - t0;
  await allow(0, 0);
  const calls = await callsNow();
  const call = calls[calls.length - 1];
  const keyedPNG = r.keyedPNG;
  delete r.keyedPNG;
  const res = { ok: !r.err, wallMs, budget: chk, compare: r, call, newErrors: b.errors.slice(e0) };
  if (r.err) {
    S.failed.compare = (S.failed.compare || 0) + 1;
    S.steps.compareFailed = res;
    save();
    return res;
  }
  res.picture = await savePic(call.n, '06-compare-key-answer');
  res.keyed = L.saveDataURL(keyedPNG, '06-compare-key-keyed-pull0.35');
  res.callN = call.n;
  S.done.compare = true;
  S.steps.compare = res;
  save();
  return res;
};

// ---- free: run the studio's own keyOut again on a saved answer, with other pull values (and another low/high)
H.keyvariants = async ({ call, key, pulls, name, low, high }) => {
  const out = await E(`(async () => {
    ${PAGE_ANALYZE}
    const K = await import('/js/nb3/keying.js');
    const R = await import('/js/io/raster.js');
    const url = window.__rec.pics[${call}];
    if (!url) return { error: 'no picture for call ${call}' };
    const d = await R.decodeImage(url, 4096);
    const sent = window.__smoke && window.__smoke.sent;
    const canvas = cropMarginsLike(d.canvas, sent && sent.margins, R);
    const keyObj = K.KEYS[${J(key)}];
    const res = [];
    for (const pull of ${J(pulls)}) {
      const t1 = performance.now();
      const opts = { pull };
      ${low !== undefined ? `opts.low = ${low};` : ''}
      ${high !== undefined ? `opts.high = ${high};` : ''}
      const keyed = K.keyOut(canvas, keyObj, opts);
      res.push({ pull, ms: Math.round(performance.now() - t1), alpha: analyzeAlpha(keyed, K, R), url: keyed.toDataURL('image/png') });
    }
    return { size: [canvas.width, canvas.height], res };
  })()`);
  if (out.error) return out;
  const files = [];
  for (const r of out.res) {
    const f = L.saveDataURL(r.url, `${name}-pull${r.pull}${low !== undefined ? '-low' + low : ''}${high !== undefined ? '-high' + high : ''}`);
    files.push({ pull: r.pull, ms: r.ms, alpha: r.alpha, file: f.file });
  }
  return { size: out.size, files };
};

// ---- step 6a: move one layer, hide another, through the real UI (free)
H.rearrange = async ({ move, hide, percent = 15, direction = 'right' }) => {
  const e0 = b.errors.length;
  await b.key('1');
  await clickSel('#dock [data-act="flat"]');
  await settle(10000);
  const doc = await docInfo();
  const frame = doc.frame;
  await clickRow(move, '.lrow__name');
  await sleep(150);
  const sel = await NB(`store.state.selection && store.layer(store.state.selection).name`);
  if (sel !== move) throw new Error('SMOKE: selected "' + sel + '" instead of "' + move + '"');
  const presses = Math.round((frame.w * percent) / 100 / 10);
  const key = direction === 'left' ? 'ArrowLeft' : 'ArrowRight';
  for (let i = 0; i < presses; i++) {
    await b.key(key, { shift: true });
    await sleep(30);
  }
  await settle();
  const moved = (await layersInfo()).find((l) => l.name === move);
  await clickRow(hide, '.lrow__eye');
  await sleep(250);
  await settle();
  const layers = await layersInfo();
  const sheet = await NB('actions.changeSheet()');
  const file = await shot('07a-rearranged-flat-front');
  const res = { frame, presses, moved: { name: move, t: moved.t, percentOfWidth: Math.round((moved.t.x / frame.w) * 1000) / 10 }, hidden: hide, layers, sheet, shot: file, newErrors: b.errors.slice(e0) };
  S.steps.rearrange = res;
  save();
  return res;
};

// ---- step 6b: open Rebuild, read the text, rebuild (1 call)
H.rebuild = async ({ extra, dry } = {}) => {
  if (!dry) once('rebuild');
  const chk = guardBudget('the Rebuild', 1);
  const e0 = b.errors.length;
  await openDialog('rebuild');
  await b.waitFor(`document.querySelector('#modalRoot .rebuild__preview img')`, 8000).catch(() => {});
  await sleep(300);
  const form = {
    title: await dlgTitle(), sheet: await E(`document.querySelector('#modalRoot textarea').value`), extra: await E(`document.querySelector('#modalRoot input[type="text"]').value`),
    size: await dlgSize(), note: await dlgNote(), preview: await E(`(() => { const i = document.querySelector('#modalRoot .rebuild__preview img'); return i ? { w: i.naturalWidth, h: i.naturalHeight } : null; })()`),
  };
  if (form.size !== '1K') throw new Error('SMOKE: the Size control is not on 1K: ' + form.size);
  const shotForm = await shot('07b-rebuild-dialog-form');
  if (dry) {
    await E(`document.querySelector('#modalRoot [data-act="cancel"]').click()`);
    await sleep(300);
    return { dry: true, form };
  }
  await allow(1, 0);
  const t0 = Date.now();
  await clickSel('#modalRoot [data-act="submit"]');
  await sleep(500);
  const running = { note: await dlgNote(), info: await E(`(document.querySelector('#modalRoot .dlg-info') || {}).innerText`), busy: await E(`(() => { const e = document.getElementById('busy'); return e && !e.hidden ? e.innerText.replace(/\\s+/g, ' ').trim() : ''; })()`) };
  const outcome = await waitEither(`document.querySelectorAll('#modalRoot .ba img').length === 2`, `document.querySelector('#modalRoot .msg--error')`, 240000);
  const wallMs = Date.now() - t0;
  await allow(0, 0);
  const calls = await callsNow();
  const call = calls[calls.length - 1];
  if (outcome !== 'a') {
    S.failed.rebuild = (S.failed.rebuild || 0) + 1;
    const res = { ok: false, outcome, banners: await bannerTexts(), call, wallMs, form };
    save();
    return res;
  }
  await b.waitFor(`[...document.querySelectorAll('#modalRoot .ba img')].every((i) => i.complete && i.naturalWidth > 0)`, 8000);
  await sleep(300);
  const shotResult = await shot('07c-rebuild-dialog-result');
  const imgs = await E(`[...document.querySelectorAll('#modalRoot .ba')].map((f) => ({ cap: f.querySelector('.ba__cap').textContent, src: f.querySelector('img').src, w: f.querySelector('img').naturalWidth, h: f.querySelector('img').naturalHeight }))`);
  const saved = [];
  for (const i of imgs) {
    const f = L.saveDataURL(i.src, '07-rebuild-' + i.cap.toLowerCase() + '-in-dialog');
    saved.push({ cap: i.cap, w: i.w, h: i.h, file: f.file, mediaType: f.mediaType, info: f.info });
  }
  const raw = await savePic(call.n, '07-rebuild-answer-raw');
  const res = {
    ok: true, wallMs, budget: chk, form, running, call, saved, raw, title: await dlgTitle(), toasts: await toastsNow(), shotForm, shotResult,
    spendMeter: await spendMeter(), newErrors: b.errors.slice(e0),
  };
  S.done.rebuild = true;
  S.steps.rebuild = res;
  save();
  return res;
};

// ---- step 6c: "Open the result", then "Bring back the last picture" (free)
H.openresult = async () => {
  const e0 = b.errors.length;
  const before = { doc: await docInfo(), layers: await layersInfo() };
  await clickSel('#modalRoot [data-act="open-result"]');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 6000);
  await sleep(500);
  const toast1 = await toastsNow();
  // hover the toast so its 4 s timer stops, as a user reaching for the button would
  const tr = await b.rect('#toasts .toast');
  if (tr) await b.move(tr.cx, tr.cy);
  await sleep(300);
  const opened = { doc: await docInfo(), layers: await layersInfo() };
  const shotOpened = await shot('08a-after-open-result');
  const hasAction = await E(`Boolean(document.querySelector('#toasts .toast__action'))`);
  let back = null;
  if (hasAction) {
    await clickSel('#toasts .toast__action');
    await sleep(900);
    await settle(10000);
    const toast2 = await toastsNow();
    const shotBack = await shot('08b-after-bring-back');
    back = { toasts: toast2, doc: await docInfo(), layers: await layersInfo(), shot: shotBack };
  }
  const res = { before, toast1, hadAction: hasAction, opened, shotOpened, back, newErrors: b.errors.slice(e0) };
  S.steps.openresult = res;
  save();
  return res;
};

// ---- the spend meter's call log (free)
H.calllog = async () => {
  await clickSel('#spendBtn');
  await b.waitFor(`document.querySelector('#popRoot .log__table, #popRoot .log__empty')`, 5000);
  await sleep(500);
  const log = await E(`(() => { const p = document.querySelector('#popRoot .pop--log'); if (!p) return null; return { title: (p.querySelector('.log__title') || {}).textContent, rows: [...p.querySelectorAll('.log__table tbody tr')].map((r) => [...r.children].map((c) => c.textContent.trim())), foot: (p.querySelector('.log__foot') || {}).textContent }; })()`);
  const file = await shot('09-call-log');
  await b.key('Escape');
  await sleep(200);
  return { log, file };
};

// ---- step 7: one extra single cut-out call, made in the page (at most 3 in total, planned ceiling $0.50)
H.extra = async ({ label, kind, key, prompt, background, hypothesis }) => {
  S.extras = S.extras || [];
  if (S.extras.length >= 3) throw new Error('SMOKE: the three extra calls are used up');
  const chk = guardBudget('an extra call', 1, 0, PLAN);
  const e0 = b.errors.length;
  await allow(1, 0);
  const t0 = Date.now();
  const r = await E(`(async () => {
    ${PAGE_ANALYZE}
    const P = await import('/js/nb3/pipeline.js');
    const A = await import('/js/nb3/api.js');
    const K = await import('/js/nb3/keying.js');
    const R = await import('/js/io/raster.js');
    const { sent, part } = window.__smoke;
    const keyObj = ${J(key || null)} ? K.KEYS[${J(key || '')}] : null;
    const prompt = ${J(prompt || null)} || (keyObj ? P.isolatePrompt(part, keyObj) : P.alphaPrompt(part));
    const t0 = performance.now();
    let res = null, err = null;
    try {
      const args = { prompt, aspect: sent.aspect, size: '1K', images: [sent.dataURL], purpose: 'cutout' };
      ${background ? `args.background = ${J(background)};` : ''}
      res = await A.requestImage(args);
    } catch (e) { err = { message: String(e.message), status: e.status }; }
    const out = { prompt, ms: Math.round(performance.now() - t0), err, key: keyObj && keyObj.name };
    if (res) {
      out.mediaType = res.mediaType; out.cost = res.cost; out.usage = res.usage;
      const d = await R.decodeImage(res.image, 4096);
      const canvas = cropMarginsLike(d.canvas, sent.margins, R);
      out.decoded = { w: canvas.width, h: canvas.height };
      if (keyObj) {
        const keyed = K.keyOut(canvas, keyObj);
        out.alpha = analyzeAlpha(keyed, K, R);
        out.keyedPNG = keyed.toDataURL('image/png');
      } else {
        out.alpha = analyzeAlpha(canvas, K, R);
      }
    }
    return out;
  })()`);
  const wallMs = Date.now() - t0;
  await allow(0, 0);
  const calls = await callsNow();
  const call = calls[calls.length - 1];
  const keyedPNG = r.keyedPNG;
  delete r.keyedPNG;
  const idx = S.extras.length + 1;
  const res = { ok: !r.err, label, hypothesis, wallMs, budget: chk, extra: r, call, newErrors: b.errors.slice(e0) };
  if (!r.err) {
    res.picture = await savePic(call.n, '08-extra' + idx + '-' + slug(label || 'x') + '-answer');
    if (keyedPNG) res.keyed = L.saveDataURL(keyedPNG, '08-extra' + idx + '-' + slug(label || 'x') + '-keyed');
    res.callN = call.n;
  }
  S.extras.push(res);
  save();
  return res;
};

H.dumpcalls = async () => {
  const calls = await callsNow();
  const ui = await E('window.__rec.ui');
  L.writeJson(join(HERE, 'SMOKE-calls.json'), calls);
  L.writeJson(join(HERE, 'SMOKE-ui-log.json'), ui);
  L.writeJson(join(HERE, 'SMOKE-console-errors.json'), { errors: b.errors, logs: b.logs });
  return { calls: calls.length, ui: ui.length, errors: b.errors.length };
};

H.shutdown = async () => {
  try { await H.dumpcalls(); } catch { /* the page may be gone */ }
  try { await b.close(); } catch { /* gone */ }
  if (srv) await srv.stop();
  log('shutdown: Chrome closed, server stopped');
  setTimeout(() => process.exit(0), 200);
  return { ok: true };
};

// ---------------------------------------------------------------- start-up and the command loop

async function main() {
  writeFileSync(LOG_FILE, '');
  const lines = L.ledgerLines();
  if (S.baseline === null) S.baseline = lines.length;
  log('ledger baseline: ' + S.baseline + ' lines (' + lines.length + ' now)');
  srv = await L.startServer();
  log('server started on ' + BASE + ' pid ' + srv.pid + ' status ' + J(srv.status));
  if (!srv.status.openrouter) throw new Error('SMOKE: /api/status says openrouter is not available');
  S.notes.serverPid = srv.pid;
  S.notes.status = srv.status;
  S.notes.prompt = S.notes.prompt || 'A flat paper-cut illustration: a small white lighthouse on a green hill at the right, a red sailboat on the sea at the left, a big yellow sun in the sky, two white clouds. Simple shapes with clear gaps between them, soft blue sky.';
  save();
  b = await launch({ width: 1440, height: 900 });
  await b.send('Page.addScriptToEvaluateOnNewDocument', { source: readFileSync(join(HERE, 'SMOKE-hook.js'), 'utf8') });
  await b.goto(BASE + '/?fresh=1&nointro=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 40000 });
  await settle();
  log('studio page ready');
  const stop = async () => { try { await H.shutdown(); } catch { process.exit(1); } };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  for (;;) {
    const files = readdirSync(INBOX).filter((f) => f.endsWith('.json')).sort();
    if (!files.length) { await sleep(300); continue; }
    const f = files[0];
    const full = join(INBOX, f);
    let cmd = null;
    try { cmd = JSON.parse(readFileSync(full, 'utf8')); } catch { cmd = null; }
    rmSync(full, { force: true });
    const id = f.replace(/\.json$/, '');
    let out;
    if (!cmd || !H[cmd.name]) {
      out = { ok: false, error: 'unknown command ' + (cmd && cmd.name) };
    } else {
      log('command ' + cmd.name + ' ' + J(cmd.args || {}).slice(0, 200));
      try {
        out = await H[cmd.name](cmd.args || {});
      } catch (e) {
        out = { ok: false, error: String(e && e.message ? e.message : e), stack: e && e.stack ? e.stack.split('\n').slice(0, 4).join(' | ') : null };
        log('ERROR in ' + cmd.name + ': ' + out.error);
      }
      try { await allow(0, 0); } catch { /* page gone */ }
    }
    writeFileSync(join(OUTBOX, id + '.json'), JSON.stringify(out, null, 2));
    log('done ' + (cmd && cmd.name) + ' spent so far $' + L.spentSince(S.baseline).toFixed(4));
  }
}

main().catch(async (e) => {
  log('FATAL ' + (e && e.stack ? e.stack : e));
  try { if (b) await b.close(); } catch { /* gone */ }
  try { if (srv) await srv.stop(); } catch { /* gone */ }
  process.exit(1);
});

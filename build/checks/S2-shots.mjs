// S2-shots.mjs - every state of DESIGN section 7 in one headless browser (real clock), a screenshot each,
// plus a layout audit of every page: clipped or ellipsised text, overlapping floats, things outside the window,
// and painted boxes that sit on a half pixel vertically (horizontal sub-pixels come from text widths and are snapped by the browser).
//   node build/checks/S2-shots.mjs [filter]      (filter = part of a shot name)
import { launch } from '../tools/cdp.mjs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = 'http://127.0.0.1:4578/dev/ui-test.html';
const W = [1440, 900];
const N = [1280, 720];

const SHOTS = [
  ['doc', 'state=doc', [W, N]],
  ['empty', 'state=empty', [W, N]],
  ['selected', 'select=5', [W, N]],
  ['dark', 'theme=dark&select=5', [W]],
  ['dark-empty', 'state=empty&theme=dark', [W]],
  ['dlg-generate', 'dialog=generate', [W]],
  ['dlg-generate-empty', 'dialog=generate&empty=1', [W]],
  ['dlg-generate-busy', 'dialog=generate&phase=progress', [W]],
  ['dlg-generate-error', 'dialog=generate&phase=error&fail=1', [W]],
  ['dlg-split', 'dialog=split', [W]],
  ['dlg-split-empty', 'dialog=split&empty=1', [W]],
  ['dlg-split-progress', 'dialog=split&phase=progress', [W]],
  ['dlg-split-partial', 'dialog=split&phase=partial', [W]],
  ['dlg-split-error', 'dialog=split&phase=error', [W]],
  ['dlg-key', 'dialog=key&nokey=1', [W, N]],
  ['dlg-key-saved', 'dialog=key&haskey=1&envkey=1', [W]],
  ['dlg-key-direct', 'dialog=key&direct=1&nokey=1', [W]],
  ['dlg-samples', 'dialog=samples', [W]],
  ['empty-nokey', 'state=empty&nokey=1', [W, N]],
  ['menu-open', 'state=empty&menu=open', [W]],
  ['dlg-rebuild', 'dialog=rebuild', [W]],
  ['dlg-rebuild-narrow', 'dialog=rebuild', [N]],
  ['dlg-rebuild-result', 'dialog=rebuild&phase=result', [W]],
  ['dlg-video', 'dialog=video', [W]],
  ['dlg-video-progress', 'dialog=video&phase=progress', [W]],
  ['dlg-video-done', 'dialog=video&phase=done', [W]],
  ['dlg-shortcuts', 'dialog=shortcuts', [W]],
  ['menu-export', 'menu=export', [W]],
  ['menu-export-nokey', 'menu=export&nokey=1&noffmpeg=1', [W]],
  ['menu-views', 'menu=views', [W]],
  ['menu-options', 'menu=options', [W]],
  ['menu-log', 'menu=log', [W]],
  ['menu-layer', 'select=5&menu=layer', [W]],
  ['menu-more', 'menu=more', [[1100, 720]]],
  ['busy', 'busy=1', [W]],
  ['toast', 'toast=1', [W]],
  ['toast-error', 'toast=error', [W]],
  ['one-layer', 'w1=1', [W]],
  ['all-the-way', 'stretch=1&rot=0,0,0&select=2', [W, N]],
  ['dock-60', 'stretch=0.6&select=5', [W, N]],
  ['narrow-1040', 'select=5', [[1040, 720]]],
];

const AUDIT = `(() => {
  const out = { clipped: [], ellipsis: [], overlap: [], outside: [], topbar: null, font: document.fonts.check('13px Archivo') };
  const shown = (e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
  const name = (e) => e.tagName.toLowerCase() + (typeof e.className === 'string' && e.className.trim() ? '.' + e.className.trim().split(/\\s+/).slice(0, 2).join('.') : '') + (e.id ? '#' + e.id : '');
  const range = document.createRange();
  for (const e of document.body.querySelectorAll('*')) {
    if (!shown(e) || e.closest('.mock, #labels, svg, canvas')) continue;
    const own = [...e.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    range.selectNodeContents(own);
    const t = range.getBoundingClientRect();
    const b = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    const over = t.right > b.right + 1 || t.left < b.left - 1 || t.bottom > b.bottom + 2 || t.top < b.top - 2;
    const cut = e.scrollWidth > e.clientWidth + 1 && cs.textOverflow === 'ellipsis';
    if (cut) out.ellipsis.push(name(e) + ' [' + own.textContent.trim().slice(0, 28) + ']');
    else if (over && cs.overflow === 'visible') out.clipped.push(name(e) + ' [' + own.textContent.trim().slice(0, 28) + '] text ' + Math.round(t.width) + 'x' + Math.round(t.height) + ' in ' + Math.round(b.width) + 'x' + Math.round(b.height));
    else if (e.scrollWidth > e.clientWidth + 1 && cs.overflowX !== 'visible' && cs.overflowX !== 'auto') out.clipped.push(name(e) + ' [' + own.textContent.trim().slice(0, 28) + '] scroll ' + e.scrollWidth + ' > ' + e.clientWidth);
  }
  // only the tool rail and the dock float over the picture (plus the busy chip and the toasts); the cube tile sits in the View panel
  const floats = ['toolRail', 'dock', 'busy', 'toasts'].map((id) => document.getElementById(id)).filter((e) => e && shown(e) && e.children.length);
  for (let i = 0; i < floats.length; i++) for (let j = i + 1; j < floats.length; j++) {
    const a = floats[i].getBoundingClientRect(); const c = floats[j].getBoundingClientRect();
    if (a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom) out.overlap.push(floats[i].id + ' x ' + floats[j].id);
  }
  for (const e of document.querySelectorAll('.pop, .modal__sheet, #topbar > *, #dock, #orient, #toolRail, #side, .tip.is-on')) {
    if (!shown(e)) continue;
    const r = e.getBoundingClientRect();
    if (r.left < -0.5 || r.top < -0.5 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.outside.push(name(e) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
  }
  out.fractional = [];
  for (const e of document.querySelectorAll('#topbar *, #side *, #dock, #dock *, #toolRail, #toolRail *, #orient, #orient *, .modal__sheet, .modal__sheet *, .pop, .pop *, #busy, #busy *, .toast, .toast *')) {
    if (!shown(e) || e.closest('svg, canvas') || e.tagName === 'svg') continue;
    const cs = getComputedStyle(e);
    const paints = cs.backgroundColor !== 'rgba(0, 0, 0, 0)' || ['Top', 'Right', 'Bottom', 'Left'].some((k) => parseFloat(cs['border' + k + 'Width']) > 0) || cs.boxShadow !== 'none';
    if (!paints) continue;
    const r = e.getBoundingClientRect();
    const frac = (v) => Math.abs(v - Math.round(v)) > 0.02;
    if ([r.top, r.height].some(frac)) out.fractional.push(name(e) + ' y ' + [r.top, r.height].map((v) => +v.toFixed(2)).join(' h '));
  }
  const tb = document.getElementById('topbar');
  out.topbar = { scroll: tb.scrollWidth, client: tb.clientWidth, last: Math.round([...tb.children].reduce((m, c) => Math.max(m, c.getBoundingClientRect().right), 0)) };
  const st = document.getElementById('stage').getBoundingClientRect();
  const dock = document.getElementById('dock').getBoundingClientRect();
  const sl = document.querySelector('#dock .slider');
  out.dock = { stageW: Math.round(st.width), dockW: Math.round(dock.width), sliderW: sl ? Math.round(sl.getBoundingClientRect().width) : null };
  return out;
})()`;

const only = process.argv[2] || '';
const b = await launch({ width: 1440, height: 900 });
let bad = 0;
let good = 0;
let notRun = 0;
try {
  for (const [name, query, sizes] of SHOTS) {
    if (only && !name.includes(only)) continue;
    if (query.startsWith('dialog=video')) { // the video dialog is gone: no shot, and not a pass
      console.log('--- ' + name + ': NOT RUN: removed in V0.1 (decision 4)');
      notRun += sizes.length;
      continue;
    }
    for (const [w, h] of sizes) {
      await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      const before = b.errors.length;
      await b.goto(BASE + '?' + query, { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
      await b.sleep(250);
      const file = join(here, 'S2-' + name + (w === 1440 ? '' : '-' + w) + '.png');
      await b.screenshot(file);
      const audit = await b.eval(AUDIT);
      const pageErrors = await b.eval('window.__errors.length');
      const fonts = await b.eval('document.body.dataset.fonts');
      const errs = b.errors.length - before + pageErrors;
      const flags = [];
      if (errs) flags.push('ERRORS ' + errs + ' ' + JSON.stringify(b.errors.slice(before).concat(await b.eval('window.__errors'))));
      if (!audit.font || !/loaded/.test(fonts)) flags.push('FONT ' + fonts);
      if (audit.clipped.length) flags.push('CLIPPED ' + JSON.stringify(audit.clipped));
      if (audit.overlap.length) flags.push('OVERLAP ' + audit.overlap.join('; '));
      if (audit.outside.length) flags.push('OUTSIDE ' + audit.outside.join('; '));
      if (audit.topbar.scroll > audit.topbar.client) flags.push('TOPBAR overflow ' + JSON.stringify(audit.topbar));
      if (audit.fractional.length) flags.push('FRACTIONAL-Y ' + audit.fractional.length + ': ' + audit.fractional.slice(0, 10).join(' | '));
      if (flags.length) bad++;
      else good++;
      console.log((flags.length ? 'CHECK ' : 'ok    ') + name + ' ' + w + 'x' + h
        + (audit.ellipsis.length ? ' ellipsis:' + audit.ellipsis.length : '')
        + ' dock ' + JSON.stringify(audit.dock) + (flags.length ? '\n        ' + flags.join('\n        ') : ''));
      if (audit.ellipsis.length && (w !== 1440 || name === 'doc')) console.log('        ellipsised: ' + audit.ellipsis.join(' | '));
    }
  }
} finally {
  await b.close();
}
console.log(bad ? bad + ' page(s) with findings' : 'no findings');
console.log('RESULT: ' + good + ' passed, ' + bad + ' failed, ' + notRun + ' not run');

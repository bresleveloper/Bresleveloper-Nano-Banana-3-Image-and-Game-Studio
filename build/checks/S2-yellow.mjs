// S2-yellow.mjs - where does banana yellow appear? For each state, every visible element whose own colour, background,
// border, outline, fill, stroke or shadow is yellow is listed with what it is. DESIGN section 1 allows yellow for
// the primary action, the active tool, the stretch slider and selection (plus the Switch on-state, the busy ring and
// progress line, the drop-veil outline, a toast's action text and the focus ring).
//   node build/checks/S2-yellow.mjs
import { launch } from '../tools/cdp.mjs';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = 'http://127.0.0.1:4578/dev/ui-test.html';

const STATES = [
  ['doc, nothing selected', 'state=doc'],
  ['a layer selected', 'select=5'],
  ['darkroom stage, selected', 'theme=dark&select=5'],
  ['one layer (Split is primary)', 'w1=1'],
  ['empty state', 'state=empty'],
  ['export menu open', 'menu=export'],
  ['options popover open', 'menu=options'],
  ['layer menu open', 'select=5&menu=layer'],
  ['busy chip', 'busy=1'],
  ['toast with action', 'toast=1'],
  ['generate dialog', 'dialog=generate'],
  ['split dialog (parts)', 'dialog=split'],
  ['split dialog, running', 'dialog=split&phase=progress'],
  ['rebuild dialog', 'dialog=rebuild'],
  ['video dialog, recording', 'dialog=video&phase=progress'],
  ['shortcuts dialog', 'dialog=shortcuts'],
];

const SCAN = `(() => {
  const rgb = (s) => { const m = /rgba?\\(([^)]+)\\)/g; const out = []; let x; while ((x = m.exec(s))) { const p = x[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); out.push({ r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }); } return out; };
  const yellow = (c) => {
    if (!c || c.a < 0.2) return false;
    const r = c.r / 255, g = c.g / 255, b = c.b / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    if (d < 0.05) return false;
    const l = (mx + mn) / 2, s = d / (1 - Math.abs(2 * l - 1));
    let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
    return h >= 38 && h <= 54 && s >= 0.5 && l >= 0.4 && l <= 0.85;
  };
  const any = (s) => rgb(s).some(yellow);
  const label = (e) => {
    const cls = typeof e.className === 'string' ? e.className.trim().split(/\\s+/).slice(0, 3).join('.') : (e.getAttribute('class') || '').split(/\\s+/).slice(0, 2).join('.');
    const txt = (e.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 24);
    return e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (cls ? '.' + cls : '') + (txt && e.children.length < 3 ? ' "' + txt + '"' : '');
  };
  const found = [];
  for (const e of document.querySelectorAll('body *')) {
    const r = e.getBoundingClientRect();
    const cs = getComputedStyle(e);
    if (r.width === 0 || r.height === 0 || cs.visibility === 'hidden' || cs.display === 'none') continue;
    if (e.closest('script, style, #labels, canvas')) continue;
    const how = [];
    if (any(cs.backgroundColor)) how.push('background');
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(cs['border' + side + 'Width']) > 0 && cs['border' + side + 'Style'] !== 'none' && any(cs['border' + side + 'Color'])) { how.push('border-' + side.toLowerCase()); break; }
    }
    if (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 && any(cs.outlineColor)) how.push('outline');
    if (cs.boxShadow !== 'none' && any(cs.boxShadow)) how.push('shadow');
    const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const par = e.parentElement ? getComputedStyle(e.parentElement).color : '';
    if (own && any(cs.color) && cs.color !== par) how.push('text');
    if (e instanceof SVGElement && e.tagName !== 'svg') {
      if (cs.fill !== 'none' && any(cs.fill)) how.push('fill');
      if (cs.stroke !== 'none' && any(cs.stroke)) how.push('stroke');
    }
    if (how.length) found.push(label(e) + '  <' + how.join('+') + '>  ' + Math.round(r.width) + 'x' + Math.round(r.height));
  }
  return found;
})()`;

const b = await launch({ width: 1440, height: 900 });
const lines = [];
const say = (s) => { console.log(s); lines.push(s); };
try {
  for (const [title, query] of STATES) {
    if (query.startsWith('dialog=video')) { // the video dialog is gone: nothing to look at, and not a pass
      say('--- ' + title + ': NOT RUN: removed in V0.1 (decision 4)');
      continue;
    }
    await b.goto(BASE + '?' + query, { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
    await b.sleep(250);
    const found = await b.eval(SCAN);
    say('--- ' + title + ' (' + found.length + ')');
    for (const f of found) say('    ' + f);
  }
  // the focus ring: Tab onto the first button of the top bar
  await b.goto(BASE + '?state=doc', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  await b.sleep(200);
  await b.key('Tab');
  await b.key('Tab');
  const focus = await b.eval(`(() => { const e = document.activeElement; const c = getComputedStyle(e); return { el: e.tagName.toLowerCase() + '.' + String(e.className).trim().split(/\\s+/).join('.'), outline: c.outlineStyle + ' ' + c.outlineWidth + ' ' + c.outlineColor, shadow: c.boxShadow }; })()`);
  say('--- keyboard focus ring (Tab, Tab)');
  say('    ' + focus.el + '  outline ' + focus.outline + '  shadow ' + focus.shadow);
} finally {
  await b.close();
}
writeFileSync(join(here, 'S2-yellow.txt'), lines.join('\n') + '\n');

// S2-contrast.mjs - WCAG contrast ratios of the text and control colours in nano-banana-studio/image-studio/css/tokens.css on the surfaces they sit on.
//   node build/checks/S2-contrast.mjs
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const css = readFileSync(join(root, 'nano-banana-studio', 'image-studio', 'css', 'tokens.css'), 'utf8');
const tok = {};
for (const m of css.matchAll(/--([\w-]+):\s*([^;]+);/g)) tok[m[1]] = m[2].trim();

function parse(v) {
  let m = /^#([0-9a-f]{6})$/i.exec(v);
  if (m) return { r: parseInt(m[1].slice(0, 2), 16), g: parseInt(m[1].slice(2, 4), 16), b: parseInt(m[1].slice(4, 6), 16), a: 1 };
  m = /^rgba?\(([^)]+)\)$/.exec(v);
  if (m) { const p = m[1].split(',').map(Number); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; }
  throw new Error('cannot parse ' + v);
}
const color = (name) => parse(tok[name] || name);
const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
const lin = (c) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
const lum = (c) => 0.2126 * lin(c.r) + 0.7152 * lin(c.g) + 0.0722 * lin(c.b);
const ratio = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

const white = { r: 255, g: 255, b: 255, a: 1 };
const panel = color('c-panel');
const floatOnLight = over(color('float'), white);                  // a toast or the dock over the light stage
const dangerTint = over({ ...color('c-danger'), a: 0.12 }, panel); // the error banner

const rows = [
  ['Text on the app background', 'c-text', color('c-bg')],
  ['Text on a panel', 'c-text', panel],
  ['Text on a raised control', 'c-text', color('c-raise')],
  ['Text on a hovered control', 'c-text', color('c-raise-2')],
  ['Secondary text on a panel', 'c-text-2', panel],
  ['Secondary text on a raised control', 'c-text-2', color('c-raise')],
  ['Tertiary text (units, hidden names, placeholders) on a panel', 'c-text-3', panel],
  ['Tertiary text on a raised control (field fills, unit)', 'c-text-3', color('c-raise')],
  ['Tertiary text on the app background', 'c-text-3', color('c-bg')],
  ['Ink on the yellow primary button', 'c-on-accent', color('c-accent')],
  ['Yellow on a panel (toast action, focus ring, slider fill)', 'c-accent', panel],
  ['Yellow on the floating dock', 'c-accent', floatOnLight],
  ['Danger text on a panel', 'c-danger', panel],
  ['Danger text on the error banner', 'c-danger', dangerTint],
  ['Success mark on a panel', 'c-ok', panel],
  ['Axis X label on a field fill', 'c-x', color('c-raise')],
  ['Axis Y label on a field fill', 'c-y', color('c-raise')],
  ['Axis Z label on a field fill', 'c-z', color('c-raise')],
  ['Text on the floating dock over the light stage', 'c-text', floatOnLight],
  ['Secondary text on the floating dock', 'c-text-2', floatOnLight],
  ['Ink on the light stage (sheet names)', 'ink-on-light', white],
  ['Quiet ink on the light stage (empty-state caption)', 'ink-on-light-2', white],
  ['Ink on the darkroom stage', 'ink-on-dark', color('c-bg')],
  ['Quiet ink on the darkroom stage', 'ink-on-dark-2', color('c-bg')],
];

console.log('ratio  verdict            pair');
for (const [label, fg, bg] of rows) {
  const r = ratio(over(color(fg), bg), bg);
  const verdict = r >= 7 ? 'AAA' : r >= 4.5 ? 'AA text' : r >= 3 ? 'AA large/UI only' : 'BELOW 3';
  console.log(r.toFixed(2).padStart(5) + '  ' + verdict.padEnd(17) + '  ' + label + '  (' + (tok[fg] || fg) + ')');
}

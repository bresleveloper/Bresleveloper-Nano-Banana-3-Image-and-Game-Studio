// S2-strings.mjs - every backtick-quoted word of DESIGN.md section 8 must appear, character for character, in the UI
// code (nano-banana-studio/image-studio/js/ui/*.js and nano-banana-studio/image-studio/index.html). Strings with {placeholders} are split at the placeholders and each fixed
// part is looked up. The reverse is checked too: visible strings in the code that section 8 does not list are printed
// for a human to judge (labels built from data, aria text and the like are expected there).
//   node build/checks/S2-strings.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const design = readFileSync(join(root, 'docs', 'DESIGN.md'), 'utf8');
const start = design.indexOf('## 8. Words (exact)');
const section = design.slice(start);

const uiDir = join(root, 'nano-banana-studio', 'image-studio', 'js', 'ui');
let corpus = readFileSync(join(root, 'nano-banana-studio', 'image-studio', 'index.html'), 'utf8');
for (const f of readdirSync(uiDir)) if (f.endsWith('.js')) corpus += '\n' + readFileSync(join(uiDir, f), 'utf8');

const wanted = [];
for (const m of section.matchAll(/`([^`]+)`/g)) wanted.push(m[1]);

const missing = [];
let checked = 0;
for (const w of wanted) {
  if (!/[A-Za-z]/.test(w)) continue;                       // `,` `.` `[` `]` and the like
  const parts = w.split(/\{[^}]*\}/).map((p) => p.trim()).filter((p) => /[A-Za-z]/.test(p));
  for (const p of parts) {
    checked += 1;
    // a string may sit in single quotes with an escaped quote inside; look for it plainly and with \' escapes
    if (!(corpus.includes(p) || corpus.includes(p.replace(/'/g, "\\'")))) missing.push(w + (parts.length > 1 || p !== w ? '   (part: ' + p + ')' : ''));
  }
}

console.log('DESIGN section 8: ' + wanted.length + ' quoted strings, ' + checked + ' fixed parts looked up in the UI code');
if (missing.length) {
  console.log('NOT FOUND (' + missing.length + '):');
  for (const m of missing) console.log('  ' + m);
} else {
  console.log('every quoted string of section 8 is in the code, character for character');
}

// ---- the other way round: sentences in the code that section 8 does not contain ----
const wantedAll = wanted.join('\n') + '\n' + section;
const extra = new Set();
for (const m of corpus.matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
  const s = m[1].replace(/\\'/g, "'");
  if (s.length < 5 || !/[A-Za-z]{3}/.test(s) || !/\s/.test(s)) continue;     // ids, class names, single words
  if (/^[\w:.#[\]="'>~+*,() -]*$/.test(s) && /[.#[\]=>]/.test(s)) continue;    // selectors
  if (/^(M|L|C|H|V|Z|m|l|c|h|v|z)[\d .,-]/.test(s)) continue;                 // svg paths
  if (wantedAll.includes(s)) continue;
  extra.add(s);
}
const list = [...extra].filter((s) => !/^[a-z-]+( [a-z-]+)*$/.test(s) || /\.$/.test(s));
console.log('\nstrings in the code that section 8 does not list (' + list.length + '), for a human to judge:');
for (const s of list) console.log('  ' + JSON.stringify(s));

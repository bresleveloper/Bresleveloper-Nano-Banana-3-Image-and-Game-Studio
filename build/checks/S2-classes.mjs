// S2-classes.mjs - static checks over the interface code: stylesheet is whole, every class and CSS variable
// the JS uses is defined, no emoji, no console noise, no native dialogs. Prints findings; exit code 1 if any hard fault.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'nano-banana-studio', 'image-studio');
const uiDir = join(root, 'js', 'ui');
const jsFiles = readdirSync(uiDir).filter((f) => f.endsWith('.js')).map((f) => join(uiDir, f));
const appCss = readFileSync(join(root, 'css', 'app.css'), 'utf8');
const tokCss = readFileSync(join(root, 'css', 'tokens.css'), 'utf8');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const css = appCss + '\n' + tokCss;
let hard = 0;
const say = (s) => console.log(s);

// 1. stylesheet integrity
const bare = appCss.replace(/\/\*[\s\S]*?\*\//g, '');
const open = (bare.match(/\{/g) || []).length;
const close = (bare.match(/\}/g) || []).length;
say('app.css: ' + appCss.split('\n').length + ' lines, braces ' + open + ' open / ' + close + ' close, ends with ' + JSON.stringify(appCss.trimEnd().slice(-24)));
if (open !== close) { say('FAULT: unbalanced braces in app.css'); hard++; }

// 2. classes used by the code but never mentioned by any stylesheet rule
const styled = new Set([...css.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].map((m) => m[1]));
const quoted = /(['"`])((?:(?!\1)[^\\\n]|\\.)*)\1/g;
const unstyled = new Map();
function note(file, token) {
  if (!/^-?[a-z][a-z0-9]*(?:(?:--?|__)[a-z0-9]+)*$/i.test(token)) return;
  if (styled.has(token)) return;
  if (!unstyled.has(file)) unstyled.set(file, new Set());
  unstyled.get(file).add(token);
}
for (const f of jsFiles) {
  const src = readFileSync(f, 'utf8');
  for (const line of src.split('\n')) {
    if (!/class\s*:|classList|className|class=/.test(line)) continue;
    for (const m of line.matchAll(quoted)) {
      for (const tok of m[2].split(/\s+/)) {
        if (tok && tok !== 'class' && !/^(on|off|true|false|none|auto)$/.test(tok)) note(basename(f), tok);
      }
    }
  }
}
for (const m of html.matchAll(/class="([^"]*)"/g)) for (const tok of m[1].split(/\s+/)) if (tok) note('index.html', tok);
say('\nclasses used by the code with no rule in the stylesheets (review: pure JS hooks are fine):');
if (!unstyled.size) say('  none');
for (const [file, set] of unstyled) say('  ' + file + ': ' + [...set].sort().join(', '));

// 3. CSS variables used but defined nowhere (stylesheets or set from JS)
const defined = new Set([...css.matchAll(/(--[\w-]+)\s*:/g)].map((m) => m[1]));
for (const f of jsFiles) for (const m of readFileSync(f, 'utf8').matchAll(/['"`](--[\w-]+)['"`]/g)) defined.add(m[1]);
for (const m of html.matchAll(/(--[\w-]+)\s*:/g)) defined.add(m[1]);
const undef = new Set();
for (const m of css.matchAll(/var\(\s*(--[\w-]+)/g)) if (!defined.has(m[1])) undef.add(m[1]);
say('\nCSS variables used but never defined: ' + (undef.size ? [...undef].join(', ') : 'none'));
if (undef.size) hard++;

// 4. literal colours in app.css that are not token values (review against DESIGN.md)
const tokenHex = new Set([...tokCss.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map((m) => m[0].toLowerCase()));
const loose = new Map();
for (const m of bare.matchAll(/#[0-9a-fA-F]{3,8}\b/g)) {
  const hex = m[0].toLowerCase();
  if (!tokenHex.has(hex)) loose.set(hex, (loose.get(hex) || 0) + 1);
}
say('\nhex colours in app.css that are not token values: ' + ([...loose].map(([k, v]) => k + 'x' + v).join(' ') || 'none'));

// 5. hygiene in the code: native dialogs, console noise, emoji, TODO
const emoji = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
const bad = [];
for (const f of jsFiles) {
  const src = readFileSync(f, 'utf8');
  src.split('\n').forEach((line, i) => {
    const where = basename(f) + ':' + (i + 1);
    if (/\b(alert|confirm|prompt)\s*\(/.test(line) && !/\/\/.*(alert|confirm|prompt)/.test(line)) bad.push(where + ' native dialog: ' + line.trim());
    if (/console\.(log|info|debug|warn)\b/.test(line)) bad.push(where + ' console noise: ' + line.trim());
    if (emoji.test(line)) bad.push(where + ' emoji: ' + line.trim());
    if (/\b(TODO|FIXME|XXX)\b/.test(line)) bad.push(where + ' todo: ' + line.trim());
    if (/\bvar\s+\w+\s*=/.test(line)) bad.push(where + ' var: ' + line.trim());
    if (/\bdebugger\b/.test(line)) bad.push(where + ' debugger');
  });
}
say('\ncode hygiene: ' + (bad.length ? '\n  ' + bad.join('\n  ') : 'clean'));
if (bad.length) hard++;

// 6. non-ASCII characters used in the code (so each one is deliberate)
const chars = new Map();
for (const f of jsFiles) for (const ch of readFileSync(f, 'utf8')) if (ch.codePointAt(0) > 126) chars.set(ch, (chars.get(ch) || 0) + 1);
say('\nnon-ASCII characters in the code: ' + ([...chars].map(([c, n]) => 'U+' + c.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + ' ' + c + ' x' + n).join(', ') || 'none'));

// 7. files that must exist
const must = ['index.html', 'css/tokens.css', 'css/app.css', 'fonts/Archivo-Variable.ttf', 'js/ui/shell.js', 'js/ui/topbar.js', 'js/ui/toolrail.js',
  'js/ui/orient.js', 'js/ui/size.js', 'js/ui/viewpanel.js', 'js/ui/dock.js', 'js/ui/layers.js', 'js/ui/inspector.js', 'js/ui/dialogs.js', 'js/ui/menus.js', 'js/ui/toast.js', 'js/ui/tips.js', 'js/ui/scrub.js', 'js/ui/icons.js'];
const missing = must.filter((p) => !existsSync(join(root, p)));
say('\nrequired files missing: ' + (missing.length ? missing.join(', ') : 'none'));
if (missing.length) hard++;

process.exit(hard ? 1 : 0);

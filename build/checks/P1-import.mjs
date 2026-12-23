// P1: does the studio's own importer still read the demo picture as 13 layers, the same names in the same order?
//   node build/checks/P1-import.mjs
// Runs docFromSvgText(text, 'Paper theatre') from nano-banana-studio/image-studio/js/io/import.js inside a page served by the dev server
// (http://127.0.0.1:4578, node build/tools/static.mjs) - once on the current nano-banana-studio/image-studio/demo/paper-theatre.svg and once on
// build/checks/P1-before.svg (the picture as it was before P1). Prints each layer's name, kind, box and, from the
// importer's OWN bitmap laid on pure white, the strongest contrast against white and the share of pale pixels.
// Exit code 1 if any check fails. Hidden Chrome (cdp.mjs); no network; nothing is written.
import { launch } from '../tools/cdp.mjs';
import { FIXTURE_PATH, injectFixture } from './fixture-lib.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const NOW = fs.readFileSync(FIXTURE_PATH, 'utf8');
const WAS = fs.readFileSync(path.join(HERE, 'P1-before.svg'), 'utf8');
const IDS = ['sky', 'sun', 'clouds', 'far-hills', 'sea', 'boat', 'town', 'palms', 'wall', 'bougainvillea', 'cat', 'birds', 'title'];

let passed = 0;
let failed = 0;
const check = (ok, what, detail = '') => {
  if (ok) { passed++; console.log('  ok   ' + what); } else { failed++; console.log('  FAIL ' + what + (detail ? '  -> ' + detail : '')); }
};

const READ = `async (text) => {
  const m = await import('/js/io/import.js');
  const doc = await m.docFromSvgText(text, 'Paper theatre');
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const layers = doc.layers.map((l) => {
    const c = l.bitmap;
    const w = c.width;
    const h = c.height;
    const d = c.getContext('2d').getImageData(0, 0, w, h).data;
    let n = 0;
    let pale = 0;
    let best = 1;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (a < 8) continue;
      n++;
      const al = a / 255;
      const r = d[i] * al + 255 * (1 - al);
      const g = d[i + 1] * al + 255 * (1 - al);
      const b = d[i + 2] * al + 255 * (1 - al);
      const cr = 1.05 / (0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b) + 0.05);
      if (cr < 1.25) pale++;
      if (cr > best) best = cr;
    }
    return { name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, box: l.box, bw: w, bh: h, painted: n, pale: n ? pale / n : 0, strongest: best };
  });
  return { name: doc.name, frame: doc.frame, layers };
}`;

const b = await launch({ width: 1200, height: 800 });
let now;
let was;
try {
  await injectFixture(b); // demo-sheet.html takes the picture from window.__FIXTURE_SVG
  await b.goto('http://127.0.0.1:4578/dev/demo-sheet.html?bg=white', { waitFor: 'document.body.dataset.ready === "1"', timeout: 30000 });
  was = await b.eval(`(${READ})(${JSON.stringify(WAS)})`);
  now = await b.eval(`(${READ})(${JSON.stringify(NOW)})`);
  const noise = b.errors.filter((e) => !/favicon\.ico/.test(e));
  console.log('page console errors:', noise.length ? noise.join(' | ') : 'none (a favicon.ico 404 is ignored: the dev server has no icon)');
  check(noise.length === 0, 'no console errors while importing');
} finally {
  await b.close();
}

console.log(`\nimporter on the current SVG: "${now.name}", frame ${now.frame.w}x${now.frame.h}, ${now.layers.length} layers`);
console.log('  # name            kind        box (x y w h)                    strongest  pale');
now.layers.forEach((l, i) => {
  const was_ = was.layers[i];
  console.log(`  ${String(i + 1).padStart(2)} ${l.name.padEnd(15)} ${l.kind.padEnd(11)} ${[l.box.x, l.box.y, l.box.w, l.box.h].join(' ').padEnd(32)} ${l.strongest.toFixed(2).padStart(6)}:1 ${(l.pale * 100).toFixed(0).padStart(4)}%   (before P1: ${was_ ? was_.strongest.toFixed(2) + ':1, ' + (was_.pale * 100).toFixed(0) + '% pale' : 'missing'})`);
});

console.log('');
check(now.layers.length === 13, 'the importer reads 13 layers from the current SVG', 'got ' + now.layers.length);
check(was.layers.length === 13, 'the importer read 13 layers from the SVG before P1', 'got ' + was.layers.length);
check(JSON.stringify(now.layers.map((l) => l.name)) === JSON.stringify(was.layers.map((l) => l.name)),
  'names and order are the same as before P1', now.layers.map((l) => l.name).join(', ') + '  vs  ' + was.layers.map((l) => l.name).join(', '));
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
check(JSON.stringify(now.layers.map((l) => slug(l.name))) === JSON.stringify(IDS), 'the names are the 13 ids in the asked order: ' + IDS.join(', '), now.layers.map((l) => l.name).join(', '));
check(JSON.stringify(now.layers.map((l) => l.kind)) === JSON.stringify(was.layers.map((l) => l.kind)), 'kinds are the same as before P1: ' + now.layers.map((l) => l.kind).join(', '));
check(now.layers.every((l) => l.visible), 'every layer is visible');
check(now.frame.w === 1600 && now.frame.h === 1000, 'frame is 1600x1000');
check(now.layers[12].kind === 'text', 'the title is still live text (kind "text")', now.layers[12].kind);
check(/<text id="title"[^>]*>Dusk, layer by layer<\/text>/.test(NOW) && (NOW.match(/<text /g) || []).length === 1, 'the SVG has one live <text id="title"> and no other text');

const moved = now.layers.map((l, i) => ({ l, o: was.layers[i] })).filter(({ l, o }) => JSON.stringify(l.box) !== JSON.stringify(o.box));
console.log('  boxes that differ from before P1: ' + (moved.length ? moved.map(({ l, o }) => `${l.name} ${JSON.stringify(o.box)} -> ${JSON.stringify(l.box)}`).join('; ') : 'none'));
check(moved.every(({ l }) => l.name === 'Title'), 'only the title\'s box changed (its outline is part of it now)');
const t = now.layers[12];
const t0 = was.layers[12];
check(t.strongest >= 5 && t0.strongest < 1.3, `the title, from the importer's own bitmap on white: strongest contrast ${t0.strongest.toFixed(2)}:1 before, ${t.strongest.toFixed(2)}:1 now`);
check(now.layers.every((l) => l.strongest >= 1.3), 'every layer has something at 1.3:1 or stronger on white', now.layers.filter((l) => l.strongest < 1.3).map((l) => l.name + ' ' + l.strongest.toFixed(2)).join(', '));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

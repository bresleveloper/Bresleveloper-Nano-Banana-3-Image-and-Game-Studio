// S2-zoom.mjs - 3x crops of the small parts (View panel, inspector rows, dock, top bar, cube tile) for a close look at
// alignment, units, hairlines and type. Writes build/checks/S2-zoom-<name>.png.
//   node build/checks/S2-zoom.mjs [filter]
import { launch } from '../tools/cdp.mjs';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = 'http://127.0.0.1:4578/dev/ui-test.html';
const only = process.argv[2] || '';

// [name, query, selector of the region, padding]
const CROPS = [
  ['viewpanel', 'select=5', '#viewPanel', 0],
  ['viewpanel-empty', 'state=empty', '#viewPanel', 0],
  ['inspector', 'select=5', '#inspector', 0],
  ['layers-head', 'select=5', '#layersPanel', 0],
  ['dock', 'select=5', '#dock', 12],
  ['dock-60', 'select=5&stretch=0.6', '#dock', 12],
  ['dock-100', 'select=5&stretch=1', '#dock', 12],
  ['dock-one-layer', 'w1=1', '#dock', 12],
  ['topbar', 'select=5', '#topbar', 0],
  ['orient', 'select=5', '#orient', 12],
  ['toolrail', 'select=5', '#toolRail', 12],
];

const b = await launch({ width: 1440, height: 900 });
try {
  for (const [name, query, sel, pad] of CROPS) {
    if (only && !name.includes(only)) continue;
    await b.goto(BASE + '?' + query, { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
    await b.sleep(200);
    const r = await b.rect(sel);
    if (!r) { console.log('missing ' + sel); continue; }
    const clip = { x: Math.max(0, r.x - pad), y: Math.max(0, r.y - pad), width: r.w + pad * 2, height: Math.min(r.h, 420) + pad * 2, scale: 3 };
    const shot = await b.send('Page.captureScreenshot', { format: 'png', clip });
    const file = join(here, 'S2-zoom-' + name + '.png');
    writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log('wrote ' + file + ' ' + Math.round(clip.width) + 'x' + Math.round(clip.height) + ' css px at 3x');
  }
} finally {
  await b.close();
}

// P1: look at the demo picture the way the studio shows it.
//   node build/checks/P1-shots.mjs            -> P1-layers-white.png (13 layers, each alone on pure #FFFFFF, + the flat picture)
//                                                 P1-flat.png (the whole picture, 1600x1000)
//   node build/checks/P1-shots.mjs before     -> the same two files named P1-before-*.png (a look before a change)
//   node build/checks/P1-shots.mjs crops      -> P1-crop-<name>.png: zoomed views of the small layers on white
//   node build/checks/P1-shots.mjs before-crops -> the same views named P1-before-crop-<name>.png (put an old SVG at the fixture's path first)
// Needs the static dev server for nano-banana-studio/image-studio/ on http://127.0.0.1:4578/ (node build/tools/static.mjs). Hidden Chrome (cdp.mjs).
import { launch } from '../tools/cdp.mjs';
import { FIXTURE_PATH, injectFixture } from './fixture-lib.mjs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'http://127.0.0.1:4578';
const mode = process.argv[2] || '';
const prefix = mode.startsWith('before') ? 'P1-before-' : 'P1-';
const out = (name) => path.join(HERE, prefix + name);

async function sheet(url, file, width, height) {
  const b = await launch({ width, height });
  try {
    await injectFixture(b); // demo-sheet.html takes the picture from window.__FIXTURE_SVG
    await b.goto(url, { waitFor: 'document.body.dataset.ready === "1"', timeout: 30000 });
    await b.waitFor('document.images.length > 0 && [...document.images].every((i) => i.complete && i.naturalWidth > 0)', 30000);
    await b.sleep(300);
    if (b.errors.length) console.log('console errors:', b.errors.join(' | '));
    await b.screenshot(file);
    console.log('saved', file);
  } finally {
    await b.close();
  }
}

if (mode.endsWith('crops')) {
  // the small layers, zoomed, each alone on white: [file name, layer id(s), x, y, w, h]; every window is 16:10
  const views = [
    ['boat', 'boat', 380, 575, 280, 175],
    ['sun', 'sun', 700, 250, 760, 475],
    ['title', 'title', 40, 50, 760, 475],
    ['cat', 'cat', 1090, 715, 240, 150],
    ['lighthouse', 'far-hills', 1300, 480, 200, 125],
    ['town', 'town', 900, 450, 700, 437.5],
    ['palm-and-hill', 'far-hills,palms', 0, 400, 640, 400],
  ];
  for (const [name, id, x, y, w, h] of views) {
    await sheet(`${BASE}/dev/demo-sheet.html?bg=white&only=${id}&crops=${x},${y},${w},${h}`, out(`crop-${name}.png`), 1400, 930);
  }
} else {
  await sheet(`${BASE}/dev/demo-sheet.html?bg=white`, out('layers-white.png'), 1800, 1300);
  // the flat picture: the SVG file itself, as the studio first shows it
  const b = await launch({ width: 1600, height: 1000 });
  try {
    await b.goto(pathToFileURL(FIXTURE_PATH).href, { timeout: 30000 });
    await b.sleep(500);
    await b.screenshot(out('flat.png'));
    console.log('saved', out('flat.png'));
  } finally {
    await b.close();
  }
}

// SA: the samples (docs/SAMPLES.md). Needs the static server: node build/tools/static.mjs 4578 (serves nano-banana-studio/image-studio/).
//   node build/checks/SA-samples.mjs
// For every SAMPLES entry: fetchSample(id) gives a File, docFromFiles([file]) builds a document with the expected layer count and
// frame, every layer has a picture, and the entry has its thumbnail. The real split is flattened in the page and compared with
// 01-generate.jpg. Total size of nano-banana-studio/image-studio/samples/. Then each sample is opened in the studio itself and shot fanned (build/checks/SA-<id>-fan.png)
// and at 100% stretch (SA-<id>-flat3d.png). Hidden Chrome.
import { launch } from '../tools/cdp.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const BASE = 'http://127.0.0.1:4578';
const EXPECT = {
  'paper-theatre': { layers: 13, w: 1600, h: 1000 },
  'lighthouse-layers': { layers: 4, w: 1152, h: 864 },
  'night-city': { layers: 11, w: 1600, h: 1000 },
  'under-the-sea': { layers: 11, w: 1600, h: 1000 },
  'desert-caravan': { layers: 11, w: 1600, h: 1000 },
  'example-2': { layers: 1, w: 864, h: 1152, ownThumb: true }, // its card shows the picture itself
};
let passed = 0;
let failed = 0;
let n = 0;
const check = (ok, what, detail = '') => {
  n++;
  if (ok) { passed++; console.log(`  ok   ${n}. ${what}`); } else { failed++; console.log(`  FAIL ${n}. ${what}${detail ? '  -> ' + detail : ''}`); }
};

const ref = fs.readFileSync(path.join(ROOT, 'build', 'checks', 'SMOKE-pics', '01-generate.jpg')).toString('base64');

const PAGE = `async (refB64) => {
  const m = await import('/js/io/samples.js');
  const imp = await import('/js/io/import.js');
  const out = { ids: m.SAMPLES.map((s) => s.id), samples: {} };
  for (const s of m.SAMPLES) {
    const thumb = await fetch(s.thumb || '/nope');
    const thumbBytes = thumb.ok ? (await thumb.blob()).size : 0;
    const file = await m.fetchSample(s.id);
    const doc = await imp.docFromFiles([file]);
    out.samples[s.id] = {
      file: file.name, type: file.type, bytes: file.size, frame: doc.frame, name: doc.name,
      thumbBytes, thumbIsFile: s.thumb === s.file,
      layers: doc.layers.map((l) => ({ name: l.name, kind: l.kind, box: l.box, bw: l.bitmap ? l.bitmap.width : 0, bh: l.bitmap ? l.bitmap.height : 0,
        painted: l.bitmap ? (() => { const c = l.bitmap.getContext('2d'); const d = c.getImageData(0, 0, l.bitmap.width, l.bitmap.height).data; let k = 0; for (let i = 3; i < d.length; i += 4 * 16) if (d[i] > 8) k++; return k; })() : 0 })),
    };
    if (s.id === 'lighthouse-layers') {
      const W = doc.frame.w; const H = doc.frame.h;
      const flat = new OffscreenCanvas(W, H); const fc = flat.getContext('2d');
      for (const l of doc.layers) if (l.visible) fc.drawImage(l.bitmap, l.box.x, l.box.y, l.box.w, l.box.h);
      const img = new Image(); img.src = 'data:image/jpeg;base64,' + refB64; await img.decode();
      const oc = new OffscreenCanvas(W, H); const ocx = oc.getContext('2d'); ocx.drawImage(img, 0, 0);
      const a = fc.getImageData(0, 0, W, H).data; const b = ocx.getImageData(0, 0, W, H).data;
      const boxes = doc.layers.slice(1).map((l) => l.box);
      let sumAll = 0; let nAll = 0; let sumOut = 0; let nOut = 0;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = (y * W + x) * 4;
        const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        sumAll += d; nAll += 3;
        if (!boxes.some((q) => x >= q.x - 2 && x < q.x + q.w + 2 && y >= q.y - 2 && y < q.y + q.h + 2)) { sumOut += d; nOut += 3; }
      }
      out.placement = { all: sumAll / nAll, outside: sumOut / nOut, outsideShare: nOut / nAll };
    }
  }
  try { await m.fetchSample('no-such-sample'); out.badId = 'resolved'; } catch (e) { out.badId = e.message; }
  return out;
}`;

const b = await launch({ width: 1440, height: 900 });
try {
  await b.goto(`${BASE}/index.html?fresh=1&nointro=1`, { waitFor: 'document.body.dataset.ready === "1"', timeout: 30000 });
  const r = await b.eval(`(${PAGE})(${JSON.stringify(ref)})`);
  check(JSON.stringify(r.ids) === JSON.stringify(Object.keys(EXPECT)) && r.ids[0] === 'paper-theatre', 'SAMPLES lists the six ids, the demo first', r.ids.join(','));
  for (const id of r.ids) {
    const s = r.samples[id];
    const e = EXPECT[id] || {};
    check(s.layers.length === e.layers && s.frame.w === e.w && s.frame.h === e.h, `${id}: ${e.layers} layer(s) at ${e.w}x${e.h}`, `${s.layers.length} layers, ${s.frame.w}x${s.frame.h}`);
    check(s.layers.every((l) => l.bw > 0 && l.bh > 0 && l.painted > 0), `${id}: every layer has a picture with visible pixels`, s.layers.filter((l) => !(l.bw > 0 && l.painted > 0)).map((l) => l.name).join(','));
    check(e.ownThumb ? s.thumbIsFile && s.thumbBytes === s.bytes : !s.thumbIsFile && s.thumbBytes > 1000 && s.thumbBytes < 60000, `${id}: thumbnail present (${s.thumbBytes} bytes)`);
    console.log(`       ${id}: ${s.file} ${s.type} ${s.bytes} bytes; layers: ${s.layers.map((l) => l.name).join(' | ')}`);
  }
  check(r.badId === 'That sample could not be loaded.', 'fetchSample of an unknown id rejects with the studio sentence', r.badId);
  const p = r.placement;
  console.log(`  placement of lighthouse-layers vs 01-generate.jpg: mean abs diff per channel ${p.all.toFixed(2)}/255 whole frame; ${p.outside.toFixed(2)}/255 outside the cut-out boxes (${(p.outsideShare * 100).toFixed(0)}% of the frame)`);
  check(p.all < 12, 'real split flattened differs from the original by under 12/255 per channel', p.all.toFixed(2));
  check(p.outside < 12, 'and outside the cut-out boxes too', p.outside.toFixed(2));
  const L = r.samples['lighthouse-layers'].layers;
  check(L[0].kind === 'background' && L.slice(1).every((l) => l.kind === 'cutout' && l.box.w < 1152 && l.box.h < 864), 'real split: a background, then three cropped cut-outs');

  let total = 0;
  const walk = (d) => { for (const f of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, f.name); if (f.isDirectory()) walk(q); else total += fs.statSync(q).size; } };
  walk(path.join(ROOT, 'nano-banana-studio', 'image-studio', 'samples'));
  console.log(`  nano-banana-studio/image-studio/samples total: ${total} bytes`);
  check(total < 4 * 1024 * 1024, 'nano-banana-studio/image-studio/samples is under 4 MB', String(total));

  // the studio itself: open each sample through actions.openSample and shoot it
  const errs0 = b.errors.length;
  await b.eval('window.dispatchEvent(new Event("resize"))');
  for (const id of r.ids) {
    for (const [tag, q] of [['fan', 'stretch=0.6&rot=-14,-38,0'], ['flat3d', 'stretch=1&rot=0,0,0']]) {
      await b.goto(`${BASE}/index.html?fresh=1&nointro=1&${q}`, { waitFor: 'document.body.dataset.ready === "1" && window.__nb3', timeout: 30000 });
      // -1 when no new picture took the table
      const ok = await b.eval(`(async () => { const { actions, store } = window.__nb3; const before = store.state.doc; await actions.openSample(${JSON.stringify(id)}); const q = new URLSearchParams(${JSON.stringify(q)}); const rot = (q.get('rot') || '0,0,0').split(',').map(Number); store.setView({ stretch: Number(q.get('stretch')), rot: { x: rot[0], y: rot[1], z: rot[2] } }); return store.state.doc && store.state.doc !== before ? store.state.doc.layers.length : -1; })()`);
      await b.sleep(1800);
      await b.screenshot(path.join(HERE, `SA-${id}-${tag}.png`));
      check(ok === (EXPECT[id] || {}).layers, `${id}: opened in the studio (${tag}), ${ok} layers`);
    }
  }
  const noise = b.errors.filter((e) => !/favicon\.ico/.test(e));
  console.log('page console errors (favicon ignored):', noise.length ? noise.join(' | ') : 'none');
  check(noise.length === 0, 'no console errors');
  void errs0;
} finally {
  await b.close();
}
console.log(`\nRESULT: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);

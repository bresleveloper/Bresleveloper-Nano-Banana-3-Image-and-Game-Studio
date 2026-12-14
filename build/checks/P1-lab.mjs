// P1 lab: two versions of the demo SVG side by side, region by region.
//   node build/checks/P1-lab.mjs <A.svg> <B.svg> <out.png> [regions]
// Each row is one region of the 1600x1000 picture, four cells: A flat | B flat | A alone on pure white | B alone on pure white.
// "Alone" draws only the named layers of the region (shared <defs> + those layers, the way demo-sheet.html and the studio do).
// regions: comma list of names from REGIONS (default: all). Hidden Chrome through cdp.mjs; no server needed.
import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../tools/cdp.mjs';

const REGIONS = {
  title: { layers: ['title'], x: 60, y: 70, w: 640, h: 100, cw: 640 },
  boat: { layers: ['boat'], x: 400, y: 570, w: 280, h: 175, cw: 480 },
  sun: { layers: ['sun'], x: 760, y: 370, w: 640, h: 400, cw: 480 },
  lighthouse: { layers: ['far-hills'], x: 1340, y: 505, w: 96, h: 60, cw: 384 },
  town: { layers: ['town'], x: 900, y: 450, w: 700, h: 437.5, cw: 480 },
  clouds: { layers: ['clouds'], x: 40, y: 220, w: 800, h: 500, cw: 480 },
};

const [fileA, fileB, outFile, only] = process.argv.slice(2);
if (!fileA || !fileB || !outFile) {
  console.error('usage: node P1-lab.mjs A.svg B.svg out.png [region,region]');
  process.exit(2);
}
const names = (only ? only.split(',') : Object.keys(REGIONS)).filter((n) => REGIONS[n]);
const textA = fs.readFileSync(path.resolve(fileA), 'utf8');
const textB = fs.readFileSync(path.resolve(fileB), 'utf8');
const GAP = 10;
const LABEL = 22;
const totalW = 4 * Math.max(...names.map((n) => REGIONS[n].cw)) + 5 * GAP;
const rowH = (n) => Math.round(REGIONS[n].cw * REGIONS[n].h / REGIONS[n].w);
const totalH = names.reduce((s, n) => s + rowH(n) + LABEL + GAP, GAP);

const b = await launch({ width: totalW, height: totalH });
try {
  await b.goto('about:blank');
  const ok = await b.eval(`(async () => {
    const texts = [${JSON.stringify(textA)}, ${JSON.stringify(textB)}];
    const regions = ${JSON.stringify(names.map((n) => ({ name: n, ...REGIONS[n] })))};
    const GAP = ${GAP}, LABEL = ${LABEL};
    const NS = 'http://www.w3.org/2000/svg';
    const ser = new XMLSerializer();
    const parts = texts.map((t) => {
      const root = new DOMParser().parseFromString(t, 'image/svg+xml').documentElement;
      const kids = [...root.children];
      return { text: t, defs: kids.filter((k) => k.localName === 'defs').map((k) => ser.serializeToString(k)).join(''),
        layers: Object.fromEntries(kids.filter((k) => k.localName !== 'defs').map((k) => [k.getAttribute('id'), ser.serializeToString(k)])) };
    });
    const dataUrl = (s) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
    const load = async (url) => { const i = new Image(); i.src = url; await i.decode(); return i; };
    document.body.style.cssText = 'margin:0;background:#d8d8d8;font:600 13px Segoe UI,Arial,sans-serif';
    const wrap = document.createElement('div');
    wrap.style.cssText = 'padding:' + GAP + 'px 0 0 ' + GAP + 'px';
    document.body.appendChild(wrap);
    for (const r of regions) {
      const h = Math.round(r.cw * r.h / r.w);
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:' + GAP + 'px;margin-bottom:' + GAP + 'px';
      const cells = [];
      for (const kind of ['flat', 'white']) for (const p of parts) {
        const vb = [r.x, r.y, r.w, r.h].join(' ');
        const body = kind === 'flat' ? null : r.layers.map((id) => p.layers[id]).join('');
        const svg = kind === 'flat'
          ? p.text.replace(/viewBox="[^"]*"/, 'viewBox="' + vb + '"').replace(/width="1600" height="1000"/, 'width="' + r.cw + '" height="' + h + '"')
          : '<svg xmlns="' + NS + '" viewBox="' + vb + '" width="' + r.cw + '" height="' + h + '">' + p.defs + body + '</svg>';
        const img = await load(dataUrl(svg));
        const cell = document.createElement('div');
        const box = document.createElement('div');
        box.style.cssText = 'width:' + r.cw + 'px;height:' + h + 'px;background:#fff;overflow:hidden';
        img.style.cssText = 'display:block;width:' + r.cw + 'px;height:' + h + 'px';
        box.appendChild(img);
        const cap = document.createElement('div');
        cap.style.cssText = 'height:' + LABEL + 'px;line-height:' + LABEL + 'px;color:#333';
        cap.textContent = r.name + ' - ' + (p === parts[0] ? 'A' : 'B') + ' ' + (kind === 'flat' ? 'flat' : 'alone on white');
        cell.appendChild(cap); cell.appendChild(box);
        cells.push(cell);
      }
      // order: A flat | B flat | A white | B white
      cells.forEach((c) => row.appendChild(c));
      wrap.appendChild(row);
    }
    return true;
  })()`);
  if (!ok) throw new Error('lab page did not build');
  await b.sleep(300);
  await b.screenshot(outFile);
  console.log('saved', path.resolve(outFile), `${totalW}x${totalH}`);
} finally {
  await b.close();
}

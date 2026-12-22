// P1: which parts of each demo layer are too pale to read alone on pure white?
//   node build/checks/P1-contrast.mjs            (needs the static dev server on http://127.0.0.1:4578/)
// Every layer is drawn alone (shared <defs> + that layer, the way demo-sheet.html and the studio's importer
// do it) on a transparent 1600x1000 canvas, then laid over #FFFFFF. For the painted pixels it measures the
// WCAG contrast ratio against white. Two numbers matter:
//   pale area  = share of painted pixels with a ratio under AREA_LIMIT (the fill itself nearly vanishes)
//   faint edge = share of silhouette-edge pixels (painted, next to an unpainted pixel) with a ratio under
//                EDGE_LIMIT (the outline of the part nearly vanishes, so the shape is lost)
// The faint edge pixels are clustered on a 20 px grid and printed as boxes, so each box can be found in the SVG.
import { launch } from '../tools/cdp.mjs';
import { injectFixture } from './fixture-lib.mjs';

const AREA_LIMIT = 1.25;
const EDGE_LIMIT = 1.5;
const BASE = 'http://127.0.0.1:4578';

const b = await launch({ width: 1600, height: 1000 });
try {
  await injectFixture(b); // the page and the measurement both take the picture from window.__FIXTURE_SVG
  await b.goto(`${BASE}/dev/demo-sheet.html?only=none`, { waitFor: 'document.body.dataset.ready === "1"' });
  const rows = await b.eval(`(async () => {
    const AREA_LIMIT = ${AREA_LIMIT}, EDGE_LIMIT = ${EDGE_LIMIT}, W = 1600, H = 1000, CELL = 20;
    const text = window.__FIXTURE_SVG;
    const root = new DOMParser().parseFromString(text, 'image/svg+xml').documentElement;
    const ser = new XMLSerializer();
    const kids = [...root.children];
    const defs = kids.filter((k) => k.localName === 'defs').map((k) => ser.serializeToString(k)).join('');
    const layers = kids.filter((k) => k.localName !== 'defs');
    const head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" width="1600" height="1000">';
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const out = [];
    for (const layer of layers) {
      const img = new Image();
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(head + defs + ser.serializeToString(layer) + '</svg>');
      await img.decode();
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const d = g.getImageData(0, 0, W, H).data;
      const painted = (i) => d[i * 4 + 3] >= 20;
      const ratio = (i) => {
        const a = d[i * 4 + 3] / 255;
        const r = d[i * 4] * a + 255 * (1 - a), gg = d[i * 4 + 1] * a + 255 * (1 - a), bb = d[i * 4 + 2] * a + 255 * (1 - a);
        const L = 0.2126 * lin(r) + 0.7152 * lin(gg) + 0.0722 * lin(bb);
        return 1.05 / (L + 0.05);
      };
      // anti-aliasing makes the outermost pixel of any shape half transparent, so an edge pixel is judged by
      // the most opaque pixel in the 5x5 window round it (the colour the edge really has)
      const plateau = (x, y) => {
        let best = y * W + x;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx, yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
          const j = yy * W + xx;
          if (d[j * 4 + 3] > d[best * 4 + 3] || (d[j * 4 + 3] === d[best * 4 + 3] && ratio(j) > ratio(best))) best = j;
        }
        return best;
      };
      let n = 0, pale = 0, edge = 0, faint = 0;
      const cells = new Map();
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!painted(i)) continue;
        n++;
        if (ratio(i) < AREA_LIMIT) pale++;
        const isEdge = (x > 0 && !painted(i - 1)) || (x < W - 1 && !painted(i + 1)) || (y > 0 && !painted(i - W)) || (y < H - 1 && !painted(i + W));
        if (!isEdge) continue;
        edge++;
        const r = ratio(plateau(x, y));
        if (r < EDGE_LIMIT) {
          faint++;
          const k = Math.floor(x / CELL) + ',' + Math.floor(y / CELL);
          cells.set(k, (cells.get(k) || 0) + 1);
        }
      }
      // merge neighbouring cells into boxes
      const seen = new Set(), boxes = [];
      for (const k of cells.keys()) {
        if (seen.has(k)) continue;
        const stack = [k]; seen.add(k);
        let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, count = 0;
        while (stack.length) {
          const cur = stack.pop(); const [cx, cy] = cur.split(',').map(Number);
          count += cells.get(cur);
          x0 = Math.min(x0, cx * CELL); y0 = Math.min(y0, cy * CELL); x1 = Math.max(x1, cx * CELL + CELL); y1 = Math.max(y1, cy * CELL + CELL);
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            const nk = (cx + dx) + ',' + (cy + dy);
            if (cells.has(nk) && !seen.has(nk)) { seen.add(nk); stack.push(nk); }
          }
        }
        boxes.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, edgePx: count });
      }
      boxes.sort((a, b) => b.edgePx - a.edgePx);
      out.push({
        id: layer.getAttribute('id'), painted: n, palePct: n ? +(100 * pale / n).toFixed(1) : 0,
        edge, faintEdgePct: edge ? +(100 * faint / edge).toFixed(1) : 0, faintEdgePx: faint, boxes: boxes.slice(0, 6),
      });
    }
    return out;
  })()`);
  console.log(`limits: pale area < ${AREA_LIMIT}:1, faint edge < ${EDGE_LIMIT}:1 against #FFFFFF`);
  console.log('id'.padEnd(14) + 'painted'.padStart(9) + 'pale%'.padStart(7) + 'edge px'.padStart(9) + 'faint%'.padStart(8) + 'faint px'.padStart(9) + '  biggest faint-edge boxes (x,y wxh : px)');
  for (const r of rows) {
    const boxes = r.boxes.filter((x) => x.edgePx >= 8).map((x) => `${x.x},${x.y} ${x.w}x${x.h}:${x.edgePx}`).join(' | ');
    console.log(r.id.padEnd(14) + String(r.painted).padStart(9) + String(r.palePct).padStart(7) + String(r.edge).padStart(9) + String(r.faintEdgePct).padStart(8) + String(r.faintEdgePx).padStart(9) + '  ' + boxes);
  }
  if (b.errors.length) console.log('console errors:', b.errors.filter((e) => !/favicon/.test(e)).join(' | '));
} finally {
  await b.close();
}

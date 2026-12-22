// QA-A group 4 follow-up: how far is the layered-SVG export from the document (flat picture, mean and max byte difference),
// with and without an edited layer. The document is the 13-layer test picture.   node build/checks/QA-A-files3.mjs
import { ensureServer, openPage, openOut, say, j, sleep } from './QA-A-lib.mjs';
import { openFixtureFile } from './fixture-lib.mjs';
openOut('files3');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await b.eval(`window.__px = async () => { const u = await window.__nb3.actions.flatPreview(800); const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; };
 window.__idle = async () => { for (let i = 0; i < 300 && window.__nb3.store.state.busy; i++) await new Promise((r) => setTimeout(r, 100)); };
 window.__cmp = (a, c) => { let s = 0, m = 0, n = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - c[i]); s += d; if (d > m) m = d; if (d > 16) n++; } return { meanAbs: Math.round(s / a.length * 1000) / 1000, max: m, bytesOver16: n, of: a.length }; }; true`);
for (const edited of [false, true]) {
  await openFixtureFile(b); await b.eval('window.__idle()');
  if (edited) await b.eval(`(() => { const { store } = window.__nb3; const L = store.layers(); store.updateLayer(L[2].id, { t: { x: 41, y: -17, rz: 12, sx: 1.2 } }); store.updateLayer(L[4].id, { visible: false }); return true; })()`);
  await b.eval(`window.__A = null; window.__px().then((p) => { window.__A = p; })`);
  await sleep(1500);
  for (const kind of ['exportSvg', 'exportProject']) {
    await b.eval(`window.__nb3.actions.${kind}()`); await sleep(800);
    const r = await b.eval(`(async () => { const f = window.__lastDownload ? window.__lastDownload() : (() => { const d = window.__downloads[window.__downloads.length - 1]; return new File([d.blob], d.name, { type: d.blob.type }); })(); const before = window.__A; await window.__nb3.actions.openFiles([f]); await window.__idle(); await new Promise((r) => setTimeout(r, 500)); const after = await window.__px(); const L = window.__nb3.store.layers(); return { file: f.name, bytes: f.size, layers: L.length, flat: window.__cmp(before, after) }; })()`);
    say(`${edited ? 'edited layer' : 'untouched'} ${kind}: ${j(r)}`);
    await openFixtureFile(b); await b.eval('window.__idle()');
    if (edited) await b.eval(`(() => { const { store } = window.__nb3; const L = store.layers(); store.updateLayer(L[2].id, { t: { x: 41, y: -17, rz: 12, sx: 1.2 } }); store.updateLayer(L[4].id, { visible: false }); return true; })()`);
  }
}
say('guard tally ' + j(await page.close()));

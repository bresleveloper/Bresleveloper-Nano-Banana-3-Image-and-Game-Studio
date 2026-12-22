// QA-A group 4, follow-up probes: what the "bad" files that opened actually left behind, and why project round trips change pixels.
// The page starts on the 13-layer test picture, and each file is opened over a fresh copy of it.
//   node build/checks/QA-A-files2.mjs
import { ensureServer, openPage, openOut, say, j, SHOTS, join, sleep } from './QA-A-lib.mjs';
import { openFixtureFile } from './fixture-lib.mjs';
openOut('files2');
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
const HELP = `window.__hash = (src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }; window.__idle = async () => { for (let i = 0; i < 300 && window.__nb3.store.state.busy; i++) await new Promise((r) => setTimeout(r, 100)); }; true`;
await b.eval(HELP);
const baseScripts = await b.eval(`document.querySelectorAll('script:not([type=module]):not([src])').length`);
say('inline non-module scripts in the page before any file: ' + baseScripts);
// 1: why do pixels differ after a project round trip?
const diff = await b.eval(`(async () => {
  const { projectText } = await import('/js/io/export.js');
  const { docFromProjectText } = await import('/js/io/import.js');
  const A = window.__nb3.store.state.doc;
  const B = await docFromProjectText(projectText(A));
  const rows = [];
  for (let i = 0; i < A.layers.length; i++) {
    const a = window.__hash(A.layers[i].bitmap), c = window.__hash(B.layers[i].bitmap);
    let sum = 0, max = 0, n = 0, aOnly = 0;
    if (a.length !== c.length) { rows.push({ i, name: A.layers[i].name, sizeA: A.layers[i].bitmap.width + 'x' + A.layers[i].bitmap.height, sizeB: B.layers[i].bitmap.width + 'x' + B.layers[i].bitmap.height, srcType: A.layers[i].src && A.layers[i].src.type }); continue; }
    for (let k = 0; k < a.length; k++) { const d = Math.abs(a[k] - c[k]); sum += d; if (d > max) max = d; if (d > 8) n++; }
    rows.push({ i, name: A.layers[i].name, srcType: A.layers[i].src && A.layers[i].src.type, srcTypeAfter: B.layers[i].src && B.layers[i].src.type, meanAbs: Math.round(sum / a.length * 1000) / 1000, max, bytesOver8: n, of: a.length });
  }
  return rows;
})()`);
for (const r of diff) say('   ' + j(r));
// 2: the files that opened without a word
const OPEN = {
  'PNG cut in half': `(async () => { const c = document.createElement('canvas'); c.width = 600; c.height = 400; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 600, 400); gr.addColorStop(0, '#e33'); gr.addColorStop(1, '#36c'); g.fillStyle = gr; g.fillRect(0, 0, 600, 400); for (let i = 0; i < 3000; i++) { g.fillStyle = 'hsl(' + (i * 7 % 360) + ' 60% 50%)'; g.fillRect((i * 37) % 600, (i * 91) % 400, 9, 9); } const bl = await new Promise((r) => c.toBlob(r, 'image/png')); return new File([bl.slice(0, Math.floor(bl.size / 2))], 'cut.png', { type: 'image/png' }); })()`,
  'hostile transforms': `new File([JSON.stringify({ app: 'nb3-studio', version: 2, name: 'hostile', frame: { w: 100, h: 100 }, layers: [0, 1, 2, 3, 4].map((i) => ({ id: 'h' + i, name: 'h' + i, kind: 'picture', box: { x: 0, y: 0, w: 100, h: 100 }, src: { type: 'svg', markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>' }, t: [{ x: 1e999 }, { sx: 0, sy: 0 }, { sx: -1 }, { x: null, rx: 'abc' }, { opacity: 5, z: 1e300 }][i] })) }).replace('null', 'null').replace('"x":null', '"x":1e999')], 'hostile.nb3.json', { type: 'application/json' })`,
  'name of 100000 characters': `new File([JSON.stringify({ app: 'nb3-studio', version: 2, name: 'x'.repeat(100000), frame: { w: 100, h: 100 }, layers: [{ id: 'a', name: 'n'.repeat(100000), kind: 'picture', box: { x: 0, y: 0, w: 100, h: 100 }, src: { type: 'svg', markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>' } }] })], 'long.nb3.json', { type: 'application/json' })`,
  'project with no layers': `new File([JSON.stringify({ app: 'nb3-studio', version: 2, name: 'empty', frame: { w: 100, h: 100 }, layers: [] })], 'empty.nb3.json', { type: 'application/json' })`,
  'SVG without size': `new File(['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'], 'nosize.svg', { type: 'image/svg+xml' })`,
  'SVG zero viewBox': `new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 0"><rect width="10" height="10"/></svg>'], 'zero.svg', { type: 'image/svg+xml' })`,
};
for (const [name, expr] of Object.entries(OPEN)) {
  await openFixtureFile(b); await b.eval('window.__idle()');
  const e0 = b.errors.length;
  const r = await b.eval(`(async () => { const f = await (${expr}); await window.__nb3.actions.openFiles([f]); await window.__idle(); await new Promise((r) => setTimeout(r, 600)); const { store, stage } = window.__nb3; const d = store.state.doc; stage.renderNow(); const dbg = stage.debugState(); return { doc: d && d.name && d.name.slice(0, 20), nameLen: d ? d.name.length : 0, layers: d ? d.layers.map((l) => ({ name: l.name.length > 12 ? l.name.slice(0, 8) + '..(' + l.name.length + ')' : l.name, t: l.t })) : [], frame: d && d.frame, corners: dbg.sheets.filter((s) => s.corners).map((s) => s.corners.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y))), toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent.slice(0, 60)) }; })()`);
  say(`${name}: ${j(r).slice(0, 900)}; new console errors ${j(b.errors.slice(e0).filter((e) => !/Failed to load/.test(e)))}`);
  await b.screenshot(join(SHOTS, 'QA-A-files2-' + name.replace(/\W+/g, '-') + '.png'));
  // a save and reload must still open the app
  await sleep(2200);
  await page.goto('/?nointro=1');
  await b.eval(HELP);
  const re = await b.eval(`({ ready: document.body.dataset.ready, doc: window.__nb3.store.state.doc && window.__nb3.store.state.doc.name.slice(0, 20), layers: window.__nb3.store.layers().length, t: window.__nb3.store.layers().map((l) => l.t.x) })`);
  say('   after save and reload: ' + j(re));
}
// 3: script SVG, with a baseline
await openFixtureFile(b); await b.eval('window.__idle()');
const base = await b.eval(`document.querySelectorAll('script:not([type=module]):not([src])').length`);
page.requests.length = 0;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200" onload="window.__pwned='onload'"><script>window.__pwned='script'</script><rect width="200" height="200" fill="#9cf"/><image href="http://127.0.0.1:9/qa-external.png" width="50" height="50"/><circle cx="100" cy="100" r="40" fill="#c33"/></svg>`;
await b.eval(`window.__pwned = undefined; (async () => { await window.__nb3.actions.openFiles([new File([${JSON.stringify(svg)}], 'script.svg', { type: 'image/svg+xml' })]); await window.__idle(); })()`);
await sleep(1500);
say('script SVG: ' + j(await b.eval(`({ pwned: String(window.__pwned), scriptsNow: document.querySelectorAll('script:not([type=module]):not([src])').length, layers: window.__nb3.store.layers().length, toast: [...document.querySelectorAll('.toast')].map((e) => e.textContent.slice(0, 60)) })`)) + ' baseline scripts ' + base + ' requests to the outside ' + j(page.requests.filter((q) => /127\.0\.0\.1:9/.test(q.url)).map((q) => q.url)));
say('guard tally ' + j(await page.close()));

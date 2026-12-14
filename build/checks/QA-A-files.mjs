// QA-A area 4 (PLAN.md §5.4): files in and out, through the studio's own file input (the hidden <input type=file> that
// Ctrl+O builds is held by the hooks and handed real files from disk with DOM.setFileInputFiles, so the 'change' path runs).
//   a. open PNG, JPG, WebP, flat SVG, layered SVG, .nb3.json
//   b. bad files: 0 bytes, text named .png, a very large image (8000x6000 and 20000x20000), an SVG with a script, broken
//      project files: each must give a sentence and no crash (no uncaught error, the open picture stays, the page answers)
//   c. every export opens again and equals what was saved: project, layered SVG, flat PNG, view PNG, layer PNG
//   node build/checks/QA-A-files.mjs
import { createDeflate } from 'node:zlib';
import { createWriteStream } from 'node:fs';
import { ensureServer, openPage, openOut, say, j, installOpenHelper, sleep, ASSETS, SHOTS, join, mkdirSync, writeFileSync, writePng, takeDownload, stopIfStarted, existsSync, statSync, urlInventory } from './QA-A-lib.mjs';

const DIR = join(ASSETS, 'files');
mkdirSync(join(DIR, 'out'), { recursive: true });
openOut('files');
const results = [];
const verdict = (name, pass, detail) => { results.push({ name, pass }); say(`${pass === null ? 'NOT RUN' : pass ? 'PASS' : 'FAIL'}  ${name}  ${detail}`); };

// ---------------------------------------------------------------- test files made here
function crc32(buf) { let c = ~0; for (let i = 0; i < buf.length; i++) { c ^= buf[i]; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; }
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type, 'ascii'), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); }
/** A grey PNG of w x h written with a streaming deflate (the raw picture is never held whole). */
async function bigGreyPng(file, w, h) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 0; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const parts = [];
  const z = createDeflate({ level: 9 });
  z.on('data', (d) => parts.push(d));
  const done = new Promise((r) => z.on('end', r));
  const row = Buffer.alloc(w + 1, 0x80); row[0] = 0;
  for (let y = 0; y < h; y++) { if (!z.write(row)) await new Promise((r) => z.once('drain', r)); }
  z.end();
  await done;
  const idat = Buffer.concat(parts);
  const out = createWriteStream(file);
  out.write(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  out.write(chunk('IHDR', ihdr));
  for (let i = 0; i < idat.length; i += 1 << 20) out.write(chunk('IDAT', idat.subarray(i, i + (1 << 20))));
  out.write(chunk('IEND', Buffer.alloc(0)));
  await new Promise((r) => out.end(r));
}
const F = (n) => join(DIR, n);
writePng(F('photo.png'), 640, 400, (x, y) => [Math.round((x / 640) * 255), Math.round((y / 400) * 255), 120, 255]);
writePng(F('cutout.png'), 300, 300, (x, y) => { const d = Math.hypot(x - 150, y - 150); return d < 110 ? [220, 60, 40, 255] : [0, 0, 0, 0]; });
writeFileSync(F('empty.png'), Buffer.alloc(0));
writeFileSync(F('text-named.png'), 'This is plain text, not a picture.\n');
writeFileSync(F('flat.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500"><rect width="800" height="500" fill="#bde"/><circle cx="560" cy="140" r="70" fill="#fd5"/><rect x="120" y="260" width="260" height="180" fill="#c54"/></svg>');
writeFileSync(F('layered.svg'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500">'
  + '<g id="sky" data-name="Sky"><rect width="800" height="500" fill="#9cf"/></g>'
  + '<g id="sun" data-name="Sun"><circle cx="600" cy="120" r="60" fill="#fd5"/></g>'
  + '<g id="house" data-name="בית"><rect x="140" y="250" width="240" height="190" fill="#c54"/><path d="M120 250 L260 150 L400 250 Z" fill="#7a2f26"/></g>'
  + '<g id="tree" data-name="Tree"><circle cx="560" cy="330" r="80" fill="#2f7d3a"/></g></svg>');
writeFileSync(F('script.svg'), '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 400 300" width="400" height="300" onload="window.__xssOnload = 1">'
  + '<script>window.__xssScript = 1;</script>'
  + '<rect width="400" height="300" fill="#eee" onmouseover="window.__xssAttr = 1"/>'
  + '<g data-name="Evil"><circle cx="200" cy="150" r="80" fill="#36c" onload="window.__xssCircle = 1"/>'
  + '<image href="https://example.invalid/track.png" x="0" y="0" width="50" height="50"/>'
  + '<a xlink:href="javascript:window.__xssHref=1"><rect x="300" y="200" width="60" height="60" fill="#c33"/></a>'
  + '<foreignObject width="100" height="50"><iframe xmlns="http://www.w3.org/1999/xhtml" src="javascript:parent.__xssIframe=1"></iframe></foreignObject></g></svg>');
writeFileSync(F('broken.nb3.json'), '{"app":"nb3-studio","version":2,"frame":{"w":10');
writeFileSync(F('other-app.nb3.json'), JSON.stringify({ app: 'something-else', layers: [] }));
writeFileSync(F('bad-layer.nb3.json'), JSON.stringify({ app: 'nb3-studio', version: 2, name: 'x', frame: { w: 100, h: 100 }, layers: [{ name: 'L', src: { type: 'bitmap', dataURL: 'data:image/png;base64,AAAA' }, box: { x: 0, y: 0, w: 10, h: 10 } }] }));
writeFileSync(F('newer.nb3.json'), JSON.stringify({ app: 'nb3-studio', version: 9, frame: { w: 100, h: 100 }, layers: [] }));
writeFileSync(F('nan-t.nb3.json'), JSON.stringify({ app: 'nb3-studio', version: 2, name: 'nan t', frame: { w: 200, h: 100 }, layers: [{ id: 'La', name: 'A', src: { type: 'svg', markup: '<rect width="200" height="100" fill="#c33"/>', viewBox: [0, 0, 200, 100] }, box: { x: 0, y: 0, w: 200, h: 100 }, t: { x: null, rz: 'abc', sx: null } }] }));
if (!existsSync(F('big-8000x6000.png'))) await bigGreyPng(F('big-8000x6000.png'), 8000, 6000);
if (!existsSync(F('huge-20000x20000.png'))) await bigGreyPng(F('huge-20000x20000.png'), 20000, 20000);
say(`test files: big ${statSync(F('big-8000x6000.png')).size} bytes, huge ${statSync(F('huge-20000x20000.png')).size} bytes`);

// ---------------------------------------------------------------- the page
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?fresh=1&nointro=1' });
const { b } = page;
await installOpenHelper(page);
await b.send('DOM.enable');
await b.eval(`(() => { const { stage } = window.__nb3; window.__toastLog = []; const root = document.getElementById('toasts') || document.body; const seen = new WeakSet(); const scan = () => { for (const t of document.querySelectorAll('#toasts .toast')) { if (seen.has(t)) continue; seen.add(t); const msg = t.querySelector('.toast__msg'); const s = (msg ? msg.textContent : t.textContent).trim(); if (s) window.__toastLog.push(s); } }; scan(); new MutationObserver(scan).observe(document.body, { childList: true, subtree: true }); return true; })()`);

async function openFile(path, { wait = 30000 } = {}) {
  await b.eval(`(() => { window.__toastLog.length = 0; window.__pickers.length = 0; window.__docBefore = window.__nb3.store.state.doc; delete document.body.dataset.error; return true; })()`);
  await b.key('o', { ctrl: true });
  await b.waitFor('window.__pickers.length > 0', 3000);
  const ref = await b.send('Runtime.evaluate', { expression: 'window.__pickers[window.__pickers.length - 1]' });
  await b.send('DOM.setFileInputFiles', { files: [path], objectId: ref.result.objectId });
  const t0 = Date.now();
  await sleep(300);
  for (;;) {
    const st = await b.eval(`({ busy: Boolean(window.__nb3.store.state.busy), changed: window.__nb3.store.state.doc !== window.__docBefore, toasts: window.__toastLog.length })`);
    if (!st.busy && (st.changed || st.toasts > 0)) break;
    if (Date.now() - t0 > wait) break;
    await sleep(150);
  }
  await sleep(250);
  return b.eval(`(() => { const s = window.__nb3.store; const d = s.state.doc; let alive = false; try { window.__nb3.stage.renderNow(); alive = true; } catch (e) { alive = false; } return { ms: 0, changed: d !== window.__docBefore, name: d && d.name, layers: d ? d.layers.length : 0, frame: d && d.frame, names: d ? d.layers.map((l) => l.name) : [], toasts: window.__toastLog.slice(), error: document.body.dataset.error || null, busy: Boolean(s.state.busy), alive, xss: { onload: window.__xssOnload, script: window.__xssScript, attr: window.__xssAttr, circle: window.__xssCircle, href: window.__xssHref, iframe: window.__xssIframe } }; })()`);
}

// ---- a. good files
say('== a. open the six kinds');
for (const [file, expect] of [
  ['photo.png', (r) => r.layers === 1 && r.frame.w === 640 && r.frame.h === 400],
  ['cutout.png', (r) => r.layers === 1 && r.frame.w === 300],
  ['flat.svg', (r) => r.layers >= 1 && r.frame.w === 800 && r.frame.h === 500],
  ['layered.svg', (r) => r.layers === 4 && r.names.includes('בית') && r.names.includes('Sun')],
]) {
  const r = await openFile(F(file));
  verdict(`a. open ${file}`, r.changed && expect(r) && !r.error, `layers ${r.layers} ${j(r.names)} frame ${j(r.frame)} toasts ${j(r.toasts)} error ${j(r.error)}`);
}
// JPG and WebP: made by the browser's own encoder, written to disk, then opened like any file
for (const [ext, mime] of [['jpg', 'image/jpeg'], ['webp', 'image/webp']]) {
  const b64 = await b.eval(`(async () => { const c = document.createElement('canvas'); c.width = 720; c.height = 480; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 720, 480); gr.addColorStop(0, '#36c'); gr.addColorStop(1, '#fc3'); g.fillStyle = gr; g.fillRect(0, 0, 720, 480); g.fillStyle = '#c33'; g.fillRect(200, 150, 200, 160); const blob = await new Promise((r) => c.toBlob(r, ${j(mime)}, 0.9)); const u = new Uint8Array(await blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return blob.type + '|' + btoa(s); })()`);
  const [type, data] = b64.split('|');
  writeFileSync(F('photo.' + ext), Buffer.from(data, 'base64'));
  const r = await openFile(F('photo.' + ext));
  verdict(`a. open photo.${ext} (${type})`, r.changed && r.layers === 1 && r.frame.w === 720 && r.frame.h === 480 && !r.error, `layers ${r.layers} frame ${j(r.frame)} toasts ${j(r.toasts)}`);
}

// ---- c. build the reference document, export every kind, then open each again
say('\n== c. exports open again and equal what was saved');
await b.eval(`(async () => {
  await window.__qaOpen({ n: 5, w: 1200, h: 675, name: 'roundtrip', seed: 5 });
  const { store, stage } = window.__nb3;
  const L = store.layers();
  store.updateLayer(L[1].id, { t: { x: 80, y: -30, rz: 25, sx: 1.4, sy: 0.8, opacity: 0.7 } }, { label: 'qa' });
  store.updateLayer(L[2].id, { name: 'ענן לבן', t: { x: -120, y: 40 } }, { label: 'qa' });
  store.updateLayer(L[3].id, { visible: false }, { label: 'qa' });
  store.updateLayer(L[4].id, { locked: true, t: { rz: -60 } }, { label: 'qa' });
  store.setView({ stretch: 0.6, rot: { x: -14, y: -38, z: 0 } }, { source: 'qa' });
  stage.renderNow();
  return true;
})()`);
await sleep(800);
const REF = `JSON.stringify(window.__nb3.store.layers().map((l) => ({ id: l.id, name: l.name, visible: l.visible, locked: l.locked, kind: l.kind, t: l.t, box: l.box, src: l.src && (l.src.dataURL ? l.src.dataURL.length + ':' + l.src.dataURL.slice(-40) : (l.src.markup || '').length) })))`;
const refLayers = await b.eval(REF);
const refFrame = await b.eval('JSON.stringify(window.__nb3.store.state.doc.frame)');
// the flat picture of the reference, kept in the page for the pixel comparisons
await b.eval(`(() => { const c = window.__nb3.stage.captureFlat({ maxSide: 1200, background: '#FFFFFF' }); window.__refFlat = { w: c.width, h: c.height, data: c.getContext('2d').getImageData(0, 0, c.width, c.height).data }; return [c.width, c.height]; })()`);
const DIFF = (expr) => `(() => { const c = ${expr}; const R = window.__refFlat; if (c.width !== R.w || c.height !== R.h) return { sizeMismatch: [c.width, c.height, R.w, R.h] }; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let sum = 0, max = 0, over = 0; for (let i = 0; i < d.length; i += 4) { const e = Math.max(Math.abs(d[i] - R.data[i]), Math.abs(d[i + 1] - R.data[i + 1]), Math.abs(d[i + 2] - R.data[i + 2])); sum += e; if (e > max) max = e; if (e > 32) over++; } const n = d.length / 4; return { mean: Math.round((sum / n) * 100) / 100, max, overPct: Math.round((over / n) * 10000) / 100 }; })()`;

async function exportAndSave(action, ext) {
  await b.eval('window.__downloads.length = 0; true');
  await b.eval(action);
  await b.waitFor('window.__downloads.length > 0', 10000);
  const dl = await takeDownload(b);
  const file = join(DIR, 'out', 'export-' + ext.replace(/^\./, '').replace(/\./g, '-') + ext);
  writeFileSync(file, dl.bytes);
  return { file, size: dl.size, name: dl.name, type: dl.type };
}
const exProject = await exportAndSave('window.__nb3.actions.exportProject()', '.nb3.json');
const exSvg = await exportAndSave('window.__nb3.actions.exportSvg()', '.svg');
const exFlat = await exportAndSave('window.__nb3.actions.exportFlat()', '.flat.png');
const exView = await exportAndSave('window.__nb3.actions.exportView({ scale: 2 })', '.view.png');
const layerId = await b.eval('window.__nb3.store.layers()[1].id');
const exLayer = await exportAndSave(`window.__nb3.actions.exportLayer(${j(layerId)})`, '.layer.png');
say('   exports: ' + j([exProject, exSvg, exFlat, exView, exLayer].map((e) => ({ name: e.name, size: e.size, type: e.type }))));
const svgText = (await import('node:fs')).readFileSync(exSvg.file, 'utf8');
const viewSize = await b.eval(`(() => { const c = window.__nb3.stage.captureView({ scale: 2 }); return [c.width, c.height]; })()`);

// project: every layer field back exactly
{
  const r = await openFile(exProject.file);
  const again = await b.eval(REF);
  const frame = await b.eval('JSON.stringify(window.__nb3.store.state.doc.frame)');
  verdict('c. the project file opens again with every layer exactly as saved (id, name, visible, locked, kind, t, box, picture)', r.changed && again === refLayers && frame === refFrame, `same layers ${again === refLayers}; same frame ${frame === refFrame}; toasts ${j(r.toasts)}`);
  if (again !== refLayers) say('   saved ' + refLayers.slice(0, 400) + '\n   back  ' + again.slice(0, 400));
  const px = await b.eval(DIFF(`window.__nb3.stage.captureFlat({ maxSide: 1200, background: '#FFFFFF' })`));
  verdict('c. the reopened project draws the same flat picture', px.mean !== undefined && px.max <= 2, j(px));
}
// layered SVG: same frame, a layer per layer, names kept, and the same flat picture (3D tilt is not written, none was used)
{
  const r = await openFile(exSvg.file);
  const info = await b.eval(`(() => { const L = window.__nb3.store.layers(); return { n: L.length, names: L.map((l) => l.name), hidden: L.filter((l) => !l.visible).map((l) => l.name), frame: window.__nb3.store.state.doc.frame }; })()`);
  const px = await b.eval(DIFF(`window.__nb3.stage.captureFlat({ maxSide: 1200, background: '#FFFFFF' })`));
  verdict('c. the layered SVG opens again: same frame and layer count', r.changed && info.frame.w === 1200 && info.frame.h === 675 && info.n === 5, j(info));
  verdict('c. the layered SVG keeps the layer names (Hebrew included)', info.names.includes('ענן לבן'), j(info.names));
  verdict('c. the layered SVG keeps the hidden layer hidden', info.hidden.length === 1, 'hidden after reopening: ' + j(info.hidden));
  verdict('c. the layered SVG draws the same flat picture', px.mean !== undefined && px.mean < 2 && px.overPct < 1, j(px));
}
// flat PNG: one layer, the frame's size, the same pixels
{
  const r = await openFile(exFlat.file);
  const info = await b.eval('({ n: window.__nb3.store.layers().length, frame: window.__nb3.store.state.doc.frame })');
  const px = await b.eval(DIFF(`(() => { const L = window.__nb3.store.layers()[0]; const c = document.createElement('canvas'); c.width = 1200; c.height = 675; const g = c.getContext('2d'); g.fillStyle = '#FFFFFF'; g.fillRect(0, 0, 1200, 675); g.drawImage(L.bitmap, L.box.x, L.box.y, L.box.w, L.box.h); return c; })()`));
  verdict('c. the flat PNG opens again as one layer of the frame size with the same pixels', r.changed && info.n === 1 && info.frame.w === 1200 && info.frame.h === 675 && px.mean !== undefined && px.max <= 3, `${j(info)} pixels vs the reference ${j(px)}`);
}
// view PNG and layer PNG: they open again at their own size, and the layer's pixels are the layer's
{
  const r = await openFile(exView.file);
  const info = await b.eval('({ n: window.__nb3.store.layers().length, frame: window.__nb3.store.state.doc.frame })');
  verdict('c. the view PNG opens again at the size it was saved', r.changed && info.n === 1 && info.frame.w === viewSize[0] && info.frame.h === viewSize[1], `${j(info)}; captured view size ${j(viewSize)}`);
}
{
  const r = await openFile(exLayer.file);
  const info = await b.eval('({ n: window.__nb3.store.layers().length, frame: window.__nb3.store.state.doc.frame })');
  verdict('c. the layer PNG opens again as one layer', r.changed && info.n === 1, j(info));
}
// what the SVG export carries from an SVG with handlers (looked at below, after the script SVG is opened)

// ---- b. bad files
say('\n== b. bad files: a sentence and no crash');
await b.eval(`window.__qaOpen({ n: 3, w: 1200, h: 675, name: 'keep me' })`);
await sleep(300);
const badCases = [
  ['empty.png', '0 bytes named .png'],
  ['text-named.png', 'text named .png'],
  ['broken.nb3.json', 'project file cut short'],
  ['other-app.nb3.json', 'JSON from another app'],
  ['bad-layer.nb3.json', 'project with a broken layer picture'],
  ['newer.nb3.json', 'project from a newer version'],
];
for (const [file, label] of badCases) {
  await b.eval(`window.__qaOpen({ n: 3, w: 1200, h: 675, name: 'keep me' })`);
  const r = await openFile(F(file), { wait: 15000 });
  const sentence = [...r.toasts].reverse().find((t) => /[.!]$/.test(t) && t.length > 8) || null;
  verdict(`b. ${label} (${file})`, !r.changed && r.name === 'keep me' && Boolean(sentence) && !r.error && r.alive && !r.busy, `sentence ${j(sentence)}; picture kept ${r.name === 'keep me'}; uncaught ${j(r.error)}`);
}
for (const [file, label, mayOpen] of [['big-8000x6000.png', 'a large picture 8000x6000', true], ['huge-20000x20000.png', 'a very large picture 20000x20000', true]]) {
  await b.eval(`window.__qaOpen({ n: 3, w: 1200, h: 675, name: 'keep me' })`);
  const t0 = Date.now();
  const r = await openFile(F(file), { wait: 90000 });
  const ms = Date.now() - t0;
  const mem = await b.send('Runtime.getHeapUsage').catch(() => null);
  const sentence = [...r.toasts].reverse().find((t) => /[.!]$/.test(t)) || null;
  const opened = r.changed && r.layers === 1;
  verdict(`b. ${label}: opens (made smaller) or gives a sentence; no crash`, (opened || (Boolean(sentence) && r.name === 'keep me')) && !r.error && r.alive && !r.busy,
    `${opened ? 'opened, frame ' + j(r.frame) : 'not opened'}; toasts ${j(r.toasts)}; ${ms} ms; uncaught ${j(r.error)}; JS heap ${mem ? Math.round(mem.usedSize / 1e6) + ' MB' : '?'}`);
  void mayOpen;
}
{
  await b.eval(`window.__qaOpen({ n: 3, w: 1200, h: 675, name: 'keep me' })`);
  const before = page.requests.length;
  const r = await openFile(F('script.svg'));
  await sleep(500);
  // hover the stage and the layer rows so an onmouseover in the markup would get its chance
  const cr = await b.rect('#stageMount canvas');
  for (let k = 0; k < 6; k++) await b.move(cr.x + 100 + k * 120, cr.y + 200 + k * 50);
  const xss = await b.eval('({ onload: window.__xssOnload, script: window.__xssScript, attr: window.__xssAttr, circle: window.__xssCircle, href: window.__xssHref, iframe: window.__xssIframe })');
  const ran = Object.entries(xss).filter(([, v]) => v !== undefined).map(([k]) => k);
  const ext = page.requests.slice(before).filter((q) => /example\.invalid/.test(q.url)).map((q) => q.url);
  // PLAN §5.4 lists "an SVG with a script" among the bad files that give a sentence and no crash, so either outcome is right:
  // it opens with nothing in it running, or it is refused with a sentence and the open picture is kept. Nothing may run in either case.
  const sentence = [...r.toasts].reverse().find((t) => /[.!]$/.test(t) && t.length > 8) || null;
  const outcome = r.changed ? 'opened' : sentence && r.name === 'keep me' ? 'refused with a sentence' : 'neither opened nor gave a sentence';
  verdict('b. an SVG with a script: opens or gives a sentence, no crash, and nothing in it runs', outcome !== 'neither opened nor gave a sentence' && ran.length === 0 && !r.error && r.alive && !r.busy, `${outcome}; layers ${r.layers} ${j(r.names)}; code that ran: ${j(ran)}; toasts ${j(r.toasts)}`);
  verdict('b. the SVG with a script fetches nothing from outside', ext.length === 0, `requests to example.invalid: ${j(ext)}`);
  // and what the layered SVG export writes back out of that file (only meaningful when the file opened: otherwise it would export 'keep me')
  if (outcome !== 'opened') verdict('b. the SVG exported from that picture carries no script, handler or javascript: link', null, 'not run: the SVG with a script was refused, so there is nothing of it to export');
  else {
  await b.eval('window.__downloads.length = 0; true');
  await b.eval('window.__nb3.actions.exportSvg()');
  await b.waitFor('window.__downloads.length > 0', 10000);
  const dl = await takeDownload(b);
  const text = dl.bytes.toString('utf8');
  writeFileSync(join(DIR, 'out', 'export-from-script-svg.svg'), text);
  const carried = { script: /<script/i.test(text), onHandlers: (text.match(/\son[a-z]+\s*=/gi) || []).length, javascriptUrl: /javascript:/i.test(text), externalHref: /example\.invalid/.test(text), foreignObject: /foreignObject/i.test(text) };
  verdict('b. the SVG exported from that picture carries no script, handler or javascript: link', !carried.script && carried.onHandlers === 0 && !carried.javascriptUrl, j(carried));
  }
}
{
  await b.eval(`window.__qaOpen({ n: 3, w: 1200, h: 675, name: 'keep me' })`);
  const r = await openFile(F('nan-t.nb3.json'));
  const t = await b.eval(`(() => { const L = window.__nb3.store.layers()[0]; const d = window.__nb3.stage.debugState(); return { t: L && L.t, corners: d.sheets[0] && d.sheets[0].corners && d.sheets[0].corners.every((c) => Number.isFinite(c.x) && Number.isFinite(c.y)) }; })()`);
  verdict('b. a project whose layer transform holds null and text opens with numbers, or gives a sentence', (r.changed && t.t && ['x', 'rz', 'sx'].every((k) => typeof t.t[k] === 'number' && Number.isFinite(t.t[k])) && t.corners) || (!r.changed && r.toasts.length > 0), `opened ${r.changed}; t ${j(t.t)}; corners finite ${t.corners}; toasts ${j(r.toasts)}`);
}
verdict('c. the MP4 video export opens again', null, 'not applicable: the studio does not open videos (and ffmpeg export is outside this area)');
const inv = urlInventory(page);
say('\nurls asked for outside the studio server: ' + j(inv.other));
say('console errors: ' + j(b.errors.slice(0, 12)));
await b.screenshot(join(SHOTS, 'QA-A-files-end.png'));
const tl = await page.close();
say('guard tally ' + j(tl));
say(`RESULT files: ${results.filter((r) => r.pass).length} pass, ${results.filter((r) => r.pass === false).length} fail, ${results.filter((r) => r.pass === null).length} not run, of ${results.length}`);
stopIfStarted();

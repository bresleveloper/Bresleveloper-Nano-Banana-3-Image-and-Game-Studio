// QA-A group 4: files in and out (and the six samples).
//   N1 good files open: PNG, JPG, WebP, flat SVG, layered SVG (the demo), .nb3.json, three pictures at once
//   N2 bad files give a sentence and no crash: 0 bytes, text named .png/.jpg/.webp/.svg/.json, very large images,
//      an SVG with scripts and outside links, damaged and hostile projects
//   N3 every export opens again and equals what was saved: project, layered SVG, flat PNG, one-layer PNG, view PNG
//   N4 every sample: opens, survives a reload, exports as a project, opens again equal
//   node build/checks/QA-A-files.mjs [N1 N2 N3 N4]
import { ensureServer, openPage, openOut, say, j, SHOTS, join, round, sleep, urlInventory } from './QA-A-lib.mjs';

const ONLY = process.argv.slice(2).length ? process.argv.slice(2) : ['N1', 'N2', 'N3', 'N4'];
openOut('files' + (process.argv.slice(2).length ? '-' + process.argv.slice(2).join('') : ''));
await ensureServer();
const page = await openPage({ width: 1440, height: 900, path: '/?nointro=1' });
const { b } = page;
const results = [];
const verdict = (id, ok, text) => { results.push({ id, ok }); say(`${ok ? 'PASS' : 'FAIL'} ${id}: ${text}`); };

const INSTALL = `(() => {
  window.__toasts = [];
  const seen = new WeakSet();
  const scan = () => { for (const e of document.querySelectorAll('.toast')) if (!seen.has(e)) { seen.add(e); window.__toasts.push({ kind: e.classList.contains('toast--error') ? 'error' : (e.className.match(/toast--(\\w+)/) || [])[1] || '', text: (e.querySelector('.toast__msg') || {}).textContent || '' }); } };
  new MutationObserver(scan).observe(document.body, { childList: true, subtree: true });
  window.__hash = (src) => { const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; const g = c.getContext('2d'); g.drawImage(src, 0, 0); const d = g.getImageData(0, 0, c.width, c.height).data; let a = 2166136261; for (let i = 0; i < d.length; i++) { a ^= d[i]; a = Math.imul(a, 16777619) >>> 0; } return c.width + 'x' + c.height + ':' + a; };
  window.__sig = () => { const { store } = window.__nb3; const doc = store.state.doc; if (!doc) return null; return { name: doc.name, frame: doc.frame, layers: doc.layers.map((l) => ({ id: l.id, name: l.name, kind: l.kind, visible: l.visible, locked: l.locked, box: l.box, t: l.t, pix: l.bitmap ? window.__hash(l.bitmap) : null })) }; };
  window.__idle = async () => { for (let i = 0; i < 300; i++) { if (!window.__nb3.store.state.busy) return true; await new Promise((r) => setTimeout(r, 100)); } return false; };
  window.__open = async (file) => { window.__toasts.length = 0; const before = window.__nb3.store.state.doc; try { await window.__nb3.actions.openFiles([file]); } catch (e) { return { threw: String(e && e.message) }; } await window.__idle(); await new Promise((r) => setTimeout(r, 300)); scan(); const doc = window.__nb3.store.state.doc; return { toasts: window.__toasts.slice(), changed: doc !== before, layers: doc ? doc.layers.length : 0, frame: doc ? doc.frame : null, name: doc ? doc.name : null, busy: window.__nb3.store.state.busy }; };
  window.__mkImg = async (w, h, type, q) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = type === 'image/jpeg' ? '#fff' : 'rgba(0,0,0,0)'; g.fillRect(0, 0, w, h); const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#e33'); gr.addColorStop(1, '#36c'); g.fillStyle = gr; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.4, h * 0.4, 0, 0, 7); g.fill(); return await new Promise((r) => c.toBlob(r, type, q)); };
  window.__lastDownload = () => { const d = window.__downloads[window.__downloads.length - 1]; return d ? new File([d.blob], d.name, { type: d.blob.type }) : null; };
  return true;
})()`;
const reinstall = async () => { await b.eval(INSTALL); };
await reinstall();
const sigDiff = (A, C, { ids = true } = {}) => {
  const out = [];
  if (!A || !C) return ['missing signature'];
  if (A.frame.w !== C.frame.w || A.frame.h !== C.frame.h) out.push(`frame ${A.frame.w}x${A.frame.h} vs ${C.frame.w}x${C.frame.h}`);
  if (A.layers.length !== C.layers.length) out.push(`layers ${A.layers.length} vs ${C.layers.length}`);
  const n = Math.min(A.layers.length, C.layers.length);
  for (let i = 0; i < n; i++) {
    const a = A.layers[i], c = C.layers[i];
    const bad = [];
    if (ids && a.id !== c.id) bad.push('id');
    for (const k of ['name', 'kind', 'visible', 'locked']) if (a[k] !== c[k]) bad.push(k + ' ' + JSON.stringify(a[k]) + '->' + JSON.stringify(c[k]));
    for (const k of ['x', 'y', 'w', 'h']) if (Math.abs(a.box[k] - c.box[k]) > 1e-6) bad.push('box.' + k + ' ' + a.box[k] + '->' + c.box[k]);
    for (const k of Object.keys(a.t)) if (Math.abs(a.t[k] - c.t[k]) > 1e-9) bad.push('t.' + k + ' ' + a.t[k] + '->' + c.t[k]);
    if (a.pix !== c.pix) bad.push('pixels ' + a.pix + ' -> ' + c.pix);
    if (bad.length) out.push(`layer ${i} "${a.name}": ${bad.join('; ')}`);
  }
  return out;
};
const openText = (name, type, textExpr) => `window.__open(new File([${textExpr}], ${JSON.stringify(name)}, ${type ? `{ type: ${JSON.stringify(type)} }` : '{}'}))`;

// ================================================================ N1
if (ONLY.includes('N1')) {
  say('\n== N1: good files');
  const cases = [
    ['PNG 600x400 with a transparent edge', `(async () => { const bl = await window.__mkImg(600, 400, 'image/png'); return window.__open(new File([bl], 'good.png', { type: 'image/png' })); })()`, (r) => r.layers >= 1 && r.frame.w === 600 && r.frame.h === 400],
    ['JPG 640x360', `(async () => { const bl = await window.__mkImg(640, 360, 'image/jpeg', 0.9); return window.__open(new File([bl], 'good.jpg', { type: 'image/jpeg' })); })()`, (r) => r.layers >= 1 && r.frame.w === 640 && r.frame.h === 360],
    ['WebP 500x500', `(async () => { const bl = await window.__mkImg(500, 500, 'image/webp', 0.9); return window.__open(new File([bl], 'good.webp', { type: 'image/webp' })); })()`, (r) => r.layers >= 1 && r.frame.w === 500 && r.frame.h === 500],
    ['flat SVG (one rect, one circle)', openText('flat.svg', 'image/svg+xml', `'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300" width="400" height="300"><rect width="400" height="300" fill="#def"/><circle cx="200" cy="150" r="80" fill="#c33"/></svg>'`), (r) => r.layers >= 1 && r.frame.w > 0],
    ['layered SVG (the demo, 13 layers)', `(async () => { const t = await (await fetch('./demo/paper-theatre.svg')).text(); return window.__open(new File([t], 'layered.svg', { type: 'image/svg+xml' })); })()`, (r) => r.layers === 13],
    ['three PNG files at once', `(async () => { window.__toasts.length = 0; const fs = []; for (let i = 0; i < 3; i++) fs.push(new File([await window.__mkImg(300 + i * 10, 200, 'image/png')], 'p' + (3 - i) + '.png', { type: 'image/png' })); await window.__nb3.actions.openFiles(fs); await window.__idle(); const d = window.__nb3.store.state.doc; return { layers: d.layers.length, frame: d.frame, toasts: window.__toasts }; })()`, (r) => r.layers === 3],
  ];
  for (const [name, expr, ok] of cases) {
    const r = await b.eval(expr);
    verdict('N1 ' + name, ok(r) && !(r.toasts || []).some((t) => t.kind === 'error'), j({ layers: r.layers, frame: r.frame, toasts: (r.toasts || []).map((t) => t.kind + ':' + t.text) }));
  }
  // the project file
  const proj = await b.eval(`(async () => { const { projectText } = await import('/js/io/export.js'); const t = projectText(window.__nb3.store.state.doc); return { len: t.length }; })()`);
  const r = await b.eval(`(async () => { const { projectText } = await import('/js/io/export.js'); const t = projectText(window.__nb3.store.state.doc); return window.__open(new File([t], 'p.nb3.json', { type: 'application/json' })); })()`);
  verdict('N1 .nb3.json project', r.layers === 3 && !(r.toasts || []).some((t) => t.kind === 'error'), j({ layers: r.layers, frame: r.frame, projectBytes: proj.len }));
}

// ================================================================ N2
if (ONLY.includes('N2')) {
  say('\n== N2: bad files');
  await b.eval(`window.__nb3.actions.loadDemo()`);
  await b.eval('window.__idle()');
  const BADS = [
    ['0 bytes, a.png', `new File([], 'a.png', { type: 'image/png' })`],
    ['0 bytes, a.svg', `new File([], 'a.svg', { type: 'image/svg+xml' })`],
    ['0 bytes, a.nb3.json', `new File([], 'a.nb3.json', { type: 'application/json' })`],
    ['0 bytes, a.jpg without a type', `new File([], 'a.jpg')`],
    ['text named .png', `new File(['this is not a picture'], 'text.png', { type: 'image/png' })`],
    ['text named .jpg', `new File(['this is not a picture'], 'text.jpg', { type: 'image/jpeg' })`],
    ['text named .webp', `new File(['this is not a picture'], 'text.webp', { type: 'image/webp' })`],
    ['text named .svg', `new File(['this is not an svg'], 'text.svg', { type: 'image/svg+xml' })`],
    ['text named .json', `new File(['hello'], 'text.json', { type: 'application/json' })`],
    ['a .txt file', `new File(['hello'], 'notes.txt', { type: 'text/plain' })`],
    ['a .exe file', `new File([new Uint8Array(100)], 'x.exe', { type: 'application/octet-stream' })`],
    ['PNG cut in half', `(async () => { const bl = await window.__mkImg(300, 200, 'image/png'); return new File([bl.slice(0, Math.floor(bl.size / 2))], 'cut.png', { type: 'image/png' }); })()`],
    ['JPG with a PNG name', `(async () => { const bl = await window.__mkImg(300, 200, 'image/jpeg'); return new File([bl], 'wrongname.png', { type: 'image/png' }); })()`],
    ['SVG with no size and no viewBox', `new File(['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'], 'nosize.svg', { type: 'image/svg+xml' })`],
    ['SVG with a zero viewBox', `new File(['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 0 0"><rect width="10" height="10"/></svg>'], 'zero.svg', { type: 'image/svg+xml' })`],
    ['SVG with a huge size (1e9 x 1e9)', `new File(['<svg xmlns="http://www.w3.org/2000/svg" width="1000000000" height="1000000000" viewBox="0 0 1000000000 1000000000"><rect width="100" height="100"/></svg>'], 'huge.svg', { type: 'image/svg+xml' })`],
    ['project: valid JSON that is not a project', `new File(['{"a":1}'], 'x.nb3.json', { type: 'application/json' })`],
    ['project: JSON array', `new File(['[1,2,3]'], 'x.nb3.json', { type: 'application/json' })`],
    ['project: cut in half', `(async () => { const { projectText } = await import('/js/io/export.js'); const t = projectText(window.__nb3.store.state.doc); return new File([t.slice(0, Math.floor(t.length / 2))], 'cut.nb3.json', { type: 'application/json' }); })()`],
    ['project: newer version', `new File([JSON.stringify({ app: 'nb3-studio', version: 99, frame: { w: 10, h: 10 }, layers: [] })], 'v99.nb3.json', { type: 'application/json' })`],
    ['project: no layers', `new File([JSON.stringify({ app: 'nb3-studio', version: 2, name: 'empty', frame: { w: 100, h: 100 }, layers: [] })], 'empty.nb3.json', { type: 'application/json' })`],
    ['project: frame 0x0', `new File([JSON.stringify({ app: 'nb3-studio', version: 2, frame: { w: 0, h: 0 }, layers: [] })], 'zero.nb3.json', { type: 'application/json' })`],
    ['project: layer picture is not a picture', `new File([JSON.stringify({ app: 'nb3-studio', version: 2, name: 'bad', frame: { w: 100, h: 100 }, layers: [{ id: 'a', name: 'a', kind: 'picture', box: { x: 0, y: 0, w: 100, h: 100 }, src: { type: 'bitmap', dataURL: 'data:image/png;base64,AAAA' } }] })], 'badpic.nb3.json', { type: 'application/json' })`],
    ['project: hostile transform values (1e999, null, strings, 0 and negative scale)', `new File([JSON.stringify({ app: 'nb3-studio', version: 2, name: 'hostile', frame: { w: 100, h: 100 }, layers: [0, 1, 2, 3, 4].map((i) => ({ id: 'h' + i, name: 'h' + i, kind: 'picture', box: { x: 0, y: 0, w: 100, h: 100 }, src: { type: 'svg', markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>' }, t: [{ x: '1e999' }, { sx: 0, sy: 0 }, { sx: -1 }, { x: null, rx: 'abc' }, { opacity: 5, z: 1e300 }][i] })) }).replace('"1e999"', '1e999')], 'hostile.nb3.json', { type: 'application/json' })`],
    ['project: layer name that is 100000 characters', `new File([JSON.stringify({ app: 'nb3-studio', version: 2, name: 'x'.repeat(100000), frame: { w: 100, h: 100 }, layers: [{ id: 'a', name: 'n'.repeat(100000), kind: 'picture', box: { x: 0, y: 0, w: 100, h: 100 }, src: { type: 'svg', markup: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="red"/></svg>' } }] })], 'longname.nb3.json', { type: 'application/json' })`],
  ];
  for (const [name, expr] of BADS) {
    const before = await b.eval(`window.__nb3.store.state.doc && window.__nb3.store.state.doc.id`);
    const errBefore = b.errors.length;
    let r;
    try {
      r = await b.eval(`(async () => { const f = await (${expr}); return window.__open(f); })()`);
    } catch (e) { r = { threw: e.message }; }
    const alive = await b.eval(`({ busy: window.__nb3.store.state.busy, toastsOpen: document.querySelectorAll('.toast').length, doc: Boolean(window.__nb3.store.state.doc) })`).catch(() => null);
    const after = await b.eval(`window.__nb3.store.state.doc && window.__nb3.store.state.doc.id`).catch(() => null);
    const errs = b.errors.slice(errBefore).filter((e) => !/Failed to load resource/.test(e));
    const sentence = (r.toasts || []).filter((t) => t.kind === 'error').map((t) => t.text);
    // a file that is legitimately accepted (empty project with no layers etc.) is reported, not failed, when it opens cleanly
    const opened = r.changed && after !== before;
    const okSentence = sentence.length > 0 && sentence.every((s) => s.length > 5 && s.length < 200 && !/undefined|\[object|TypeError|NaN/.test(s));
    // files a reader may reasonably open (a sniffed picture with the wrong name, an SVG with no size, an empty project, a cut PNG the browser can partly draw)
    // are judged on "no crash, nothing uncaught"; their odd results are listed by QA-A-files2.mjs
    const MAY_OPEN = ['PNG cut in half', 'JPG with a PNG name', 'SVG with no size and no viewBox', 'SVG with a zero viewBox', 'project: no layers', 'project: hostile transform values (1e999, null, strings, 0 and negative scale)', 'project: layer name that is 100000 characters'];
    const ok = alive && !r.threw && errs.length === 0 && r.busy == null && (MAY_OPEN.includes(name) ? (opened || okSentence) : (okSentence ? !opened : false));
    verdict('N2 ' + name + (['PNG cut in half', 'JPG with a PNG name', 'SVG with no size and no viewBox', 'SVG with a zero viewBox', 'project: no layers', 'project: hostile transform values (1e999, null, strings, 0 and negative scale)', 'project: layer name that is 100000 characters'].includes(name) ? ' [may open: judged on no crash]' : ''), ok, j({ sentence, opened, busy: r.busy, uncaught: errs.slice(0, 2), alive }) + (r.threw ? ' THREW ' + r.threw : ''));
    if (!alive || !alive.doc) { await b.eval(`window.__nb3.actions.loadDemo()`); await b.eval('window.__idle()'); }
  }
  // SVG with scripts and outside links: it must not run, must not call out
  {
    page.requests.length = 0;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="200" viewBox="0 0 200 200" onload="window.__pwned='onload'"><script>window.__pwned='script';fetch('http://127.0.0.1:9/qa-script-fetch')</script><rect width="200" height="200" fill="#9cf" onclick="window.__pwned='click'"/><image href="http://127.0.0.1:9/qa-external.png" width="50" height="50"/><image xlink:href="http://127.0.0.1:9/qa-external2.png" width="50" height="50"/><foreignObject width="100" height="100"><div xmlns="http://www.w3.org/1999/xhtml"><img src="http://127.0.0.1:9/qa-fo.png" onerror="window.__pwned='fo'"/><script>window.__pwned='fo-script'</script></div></foreignObject><style>@import url(http://127.0.0.1:9/qa-css.css); rect{fill:url(http://127.0.0.1:9/qa-fill)}</style><circle cx="100" cy="100" r="40" fill="#c33"/></svg>`;
    await b.eval(`window.__pwned = undefined; true`);
    const scripts0 = await b.eval(`document.querySelectorAll('script:not([type=module]):not([src])').length`);
    const r = await b.eval(`window.__open(new File([${JSON.stringify(svg)}], 'script.svg', { type: 'image/svg+xml' }))`);
    await sleep(800);
    const pw = await b.eval(`String(window.__pwned)`);
    const dom = await b.eval(`({ scripts: document.querySelectorAll('script:not([type=module]):not([src])').length, onloadAttr: document.querySelectorAll('[onload],[onclick],[onerror]').length, markup: window.__nb3.store.layers().some((l) => l.src && l.src.type === 'svg' && /<script|onload=|onclick=|foreignObject/i.test(l.src.markup || '')) })`);
    const outside = page.requests.filter((q) => /127\.0\.0\.1:9\//.test(q.url)).map((q) => q.url);
    verdict('N2 SVG with script, event attributes, foreignObject and outside links', pw === 'undefined' && outside.length === 0 && dom.scripts <= scripts0 && dom.onloadAttr === 0, j({ pwned: pw, requestsToOutside: outside, domScripts: dom.scripts, domHandlers: dom.onloadAttr, markupKeepsScriptText: dom.markup, opened: r.layers, toasts: r.toasts }));
  }
  // very large images
  for (const [w, h, label] of [[8000, 6000, '8000x6000 PNG (48 megapixels)'], [16000, 16000, '16000x16000 PNG (256 megapixels, over the browser canvas limit in most builds)']]) {
    const t0 = Date.now();
    const mem0 = await b.eval(`performance.memory ? performance.memory.usedJSHeapSize : 0`);
    const r = await b.eval(`(async () => { let bl = null; try { const c = new OffscreenCanvas(${w}, ${h}); const g = c.getContext('2d'); if (!g) return { made: false, why: 'no 2d context at this size' }; g.fillStyle = '#39c'; g.fillRect(0, 0, ${w}, ${h}); g.fillStyle = '#fc3'; g.fillRect(${w / 4}, ${h / 4}, ${w / 2}, ${h / 2}); bl = await c.convertToBlob({ type: 'image/png' }); } catch (e) { return { made: false, why: String(e && e.message) }; } const out = await window.__open(new File([bl], 'big.png', { type: 'image/png' })); out.made = true; out.fileBytes = bl.size; return out; })()`);
    const secs = round((Date.now() - t0) / 1000, 1);
    if (!r.made) { say(`SKIP N2 ${label}: could not be made here (${r.why})`); continue; }
    const alive = await b.eval('1+1').catch(() => null);
    const errs = b.errors.filter((e) => !/Failed to load resource/.test(e));
    const mem1 = await b.eval(`performance.memory ? performance.memory.usedJSHeapSize : 0`).catch(() => 0);
    verdict('N2 ' + label, alive === 2 && (r.layers >= 1 || (r.toasts || []).some((t) => t.kind === 'error')) && errs.length === 0, j({ fileBytes: r.fileBytes, layers: r.layers, frame: r.frame, toasts: (r.toasts || []).map((t) => t.text), seconds: secs, jsHeapMB: Math.round(mem1 / 1048576), errors: errs.slice(0, 2) }));
    await b.eval(`window.__nb3.actions.loadDemo()`); await b.eval('window.__idle()');
  }
  await b.screenshot(join(SHOTS, 'QA-A-files-bad.png'));
}

// ================================================================ N3
if (ONLY.includes('N3')) {
  say('\n== N3: exports open again and equal what was saved');
  await b.eval(`(async () => { await window.__nb3.actions.loadDemo(); await window.__idle(); const { store } = window.__nb3; const L = store.layers(); store.updateLayer(L[2].id, { t: { x: 41, y: -17, rz: 12, sx: 1.2 } }); store.updateLayer(L[3].id, { name: 'שכבה בעברית' }); store.updateLayer(L[4].id, { visible: false }); store.updateLayer(L[5].id, { locked: true }); return true; })()`);
  const orig = await b.eval('window.__sig()');
  say('opened for the export tests: ' + orig.layers.length + ' layers, frame ' + j(orig.frame));
  // project
  await b.eval(`window.__nb3.actions.exportProject()`); await sleep(500);
  let r = await b.eval(`window.__open(window.__lastDownload())`);
  let d = sigDiff(orig, await b.eval('window.__sig()'));
  verdict('N3 project .nb3.json reopened', d.length === 0 && !(r.toasts || []).some((t) => t.kind === 'error'), `${orig.layers.length} layers; ${d.length} differences (names, kinds, visible, locked, box, all nine transform numbers, every layer's pixels)${d.length ? ': ' + d.slice(0, 3).join(' | ') : ''}`);
  // layered SVG
  await b.eval(`window.__nb3.actions.loadDemo()`); await b.eval('window.__idle()');
  await b.eval(`(() => { const { store } = window.__nb3; const L = store.layers(); store.updateLayer(L[2].id, { t: { x: 41, y: -17, rz: 12, sx: 1.2 } }); store.updateLayer(L[3].id, { name: 'שכבה בעברית' }); store.updateLayer(L[4].id, { visible: false }); return true; })()`);
  const origS = await b.eval('window.__sig()');
  const flatBefore = await b.eval(`(async () => { const u = await window.__nb3.actions.flatPreview(512); const im = new Image(); im.src = u; await im.decode(); return window.__hash(im); })()`);
  await b.eval(`window.__nb3.actions.exportSvg()`); await sleep(500);
  const svgFile = await b.eval(`(async () => { const f = window.__lastDownload(); return { name: f.name, size: f.size, head: (await f.text()).slice(0, 160) }; })()`);
  r = await b.eval(`window.__open(window.__lastDownload())`);
  const reS = await b.eval('window.__sig()');
  const dS = [];
  if (reS.layers.length !== origS.layers.length) dS.push(`layers ${origS.layers.length} -> ${reS.layers.length}`);
  for (let i = 0; i < Math.min(reS.layers.length, origS.layers.length); i++) {
    const a = origS.layers[i], c = reS.layers[i];
    if (a.name !== c.name) dS.push(`name ${i}: ${a.name} -> ${c.name}`);
    if (a.visible !== c.visible) dS.push(`visible ${i} ${a.name}: ${a.visible} -> ${c.visible}`);
    for (const k of ['x', 'y', 'w', 'h']) if (Math.abs(a.box[k] - c.box[k]) > 0.5) dS.push(`box.${k} ${i} ${a.name}: ${round(a.box[k], 2)} -> ${round(c.box[k], 2)}`);
    for (const k of Object.keys(a.t)) if (Math.abs(a.t[k] - (c.t[k] ?? NaN)) > 1e-6) { dS.push(`t.${k} ${i} ${a.name}: ${a.t[k]} -> ${c.t[k]}`); break; }
  }
  const flatAfter = await b.eval(`(async () => { const u = await window.__nb3.actions.flatPreview(512); const im = new Image(); im.src = u; await im.decode(); return window.__hash(im); })()`);
  verdict('N3 layered SVG export reopened', dS.length === 0, `${svgFile.name} ${svgFile.size} bytes; layers ${origS.layers.length} -> ${reS.layers.length}; ${dS.length} differences${dS.length ? ': ' + dS.slice(0, 6).join(' | ') : ''}; flat preview hash before ${flatBefore} after ${flatAfter} (${flatBefore === flatAfter ? 'identical' : 'differs'})`);
  // flat PNG
  await b.eval(`window.__nb3.actions.loadDemo()`); await b.eval('window.__idle()');
  await b.eval(`window.__nb3.actions.exportFlat()`); await sleep(1200);
  const flatInfo = await b.eval(`(async () => { const f = window.__lastDownload(); if (!f) return null; const im = await createImageBitmap(f); const h1 = window.__hash(im); const r = await window.__open(f); const d = window.__nb3.store.state.doc; return { name: f.name, size: f.size, w: im.width, h: im.height, layers: d.layers.length, frame: d.frame, sameHash: window.__hash(d.layers[0].bitmap) === h1, toasts: r.toasts }; })()`);
  verdict('N3 flat PNG export reopened', flatInfo && flatInfo.layers === 1 && flatInfo.frame.w === flatInfo.w && flatInfo.sameHash, j(flatInfo));
  // one layer PNG
  await b.eval(`window.__nb3.actions.loadDemo()`); await b.eval('window.__idle()');
  const lp = await b.eval(`(async () => { const L = window.__nb3.store.layers()[3]; const want = window.__hash(L.bitmap); await window.__nb3.actions.exportLayer(L.id); await new Promise((r) => setTimeout(r, 600)); const f = window.__lastDownload(); const im = await createImageBitmap(f); const got = window.__hash(im); await window.__open(f); const d = window.__nb3.store.state.doc; return { name: f.name, size: f.size, want, got, same: want === got, layers: d.layers.length, frame: d.frame }; })()`);
  verdict('N3 one-layer PNG export equals the layer', lp.same && lp.layers === 1, j(lp));
  // view PNG
  await b.eval(`window.__nb3.actions.loadDemo()`); await b.eval('window.__idle()');
  await b.eval(`window.__nb3.actions.exportView({ scale: 2, transparent: false })`); await sleep(1500);
  const vp = await b.eval(`(async () => { const f = window.__lastDownload(); if (!f) return null; const im = await createImageBitmap(f); const cv = window.__nb3.stage.canvas; return { name: f.name, size: f.size, w: im.width, h: im.height, canvasCss: [cv.clientWidth, cv.clientHeight] }; })()`);
  const cvw = vp ? vp.canvasCss : [0, 0];
  verdict('N3 view PNG export has the stage size at 2x', vp && Math.abs(vp.w - cvw[0] * 2) <= 2 && Math.abs(vp.h - cvw[1] * 2) <= 2, j(vp));
}

// ================================================================ N4
if (ONLY.includes('N4')) {
  say('\n== N4: every sample opens, survives a reload, exports as a project and opens again equal');
  const ids = await b.eval(`window.__nb3.actions.listSamples().map((s) => s.id)`);
  for (const id of ids) {
    const t0 = Date.now();
    await b.eval(`window.__toasts.length = 0; window.__nb3.actions.openSample(${JSON.stringify(id)})`);
    await b.eval('window.__idle()');
    await sleep(500);
    const toasts = await b.eval('window.__toasts');
    const s1 = await b.eval('window.__sig()');
    const opened = s1 && s1.layers.length > 0 && !toasts.some((t) => t.kind === 'error');
    await sleep(1500); // the autosave
    await page.goto('/?nointro=1');
    await reinstall();
    const s2 = await b.eval('window.__sig()');
    const d2 = sigDiff(s1, s2);
    // project export and open again
    await b.eval(`window.__nb3.actions.exportProject()`); await sleep(600);
    const r3 = await b.eval(`window.__open(window.__lastDownload())`);
    const s3 = await b.eval('window.__sig()');
    const d3 = sigDiff(s2, s3);
    const secs = round((Date.now() - t0) / 1000, 1);
    verdict('N4 sample ' + id, opened && d2.length === 0 && d3.length === 0, `${s1 ? s1.layers.length : 0} layers, frame ${s1 ? j(s1.frame) : '-'}; open errors ${toasts.filter((t) => t.kind === 'error').length}; after reload ${d2.length} differences${d2.length ? ' (' + d2.slice(0, 2).join(' | ') + ')' : ''}; project export reopened ${d3.length} differences${d3.length ? ' (' + d3.slice(0, 2).join(' | ') + ')' : ''}; ${secs} s`);
  }
}

const inv = urlInventory(page);
say('\nurls outside this server: ' + j(inv.other));
say('RESULT: ' + results.filter((r) => r.ok).length + ' passed, ' + results.filter((r) => !r.ok).length + ' failed; console errors ' + j(b.errors.slice(0, 6)));
say('guard tally ' + j(await page.close()));

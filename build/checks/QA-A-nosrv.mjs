// QA-A group 7: no-server mode. nano-banana-studio/image-studio/ served by build/tools/static.mjs on port 4587 (no /api/*), hidden Chrome, every request to a
// host other than 127.0.0.1:4587 is counted and failed by the browser (CDP Fetch), nothing leaves the machine.
//   V1 the studio boots, the demo opens (the first sample, 13 layers), no error toast, the caps are openrouter, browserKey
//   and previous, and nothing else   V2 every entry of the samples list opens (menu and dialog)
//   V3 the key dialog says the no-server sentence   V4 with no key: Generate, Split, Rebuild send NOTHING to openrouter.ai
//   V5 with a made-up key: the key goes only to openrouter.ai (and is blocked there), never to the local static server
//   node build/checks/QA-A-nosrv.mjs
import { spawn } from 'node:child_process';
import { ROOT, openPage, openOut, say, j, SHOTS, join, sleep, round, writeFileSync, ASSETS } from './QA-A-lib.mjs';
import { createConnection } from 'node:net';

const SPORT = 4587;
const SBASE = 'http://127.0.0.1:' + SPORT;
const FAKE = 'sk-or-v1-QANOSERVERFAKEKEY0123456789abcdef';
const DIRECT_LINE = 'For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.';
openOut('nosrv');
const busy = await new Promise((res) => { const s = createConnection({ host: '127.0.0.1', port: SPORT }); s.once('connect', () => { s.destroy(); res(true); }); s.once('error', () => res(false)); });
if (busy) throw new Error('port ' + SPORT + ' is busy');
const st = spawn(process.execPath, ['build/tools/static.mjs', String(SPORT)], { cwd: ROOT, windowsHide: true, stdio: 'ignore', detached: true });
st.unref();
writeFileSync(join(ASSETS, 'static.pid'), String(st.pid));
await sleep(700);
const results = [];
const verdict = (id, ok, text) => { results.push({ id, ok }); say(`${ok ? 'PASS' : 'FAIL'} ${id}: ${text}`); };
let page = null;
try {
  page = await openPage({ width: 1440, height: 900, path: SBASE + '/?nointro=1', fake: false });
  const { b } = page;
  // watch every request with its headers, and also catch openrouter.ai and any other outside host
  const seen = [];
  b.on('Network.requestWillBeSent', (p) => seen.push({ url: p.request.url, method: p.request.method, headers: p.request.headers, body: p.request.postData || '' }));
  await b.send('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }, { urlPattern: 'http://*openrouter*' }, { urlPattern: '*/api/image*' }, { urlPattern: '*/api/detect*' }, { urlPattern: '*/api/svg-layers*' }] });
  const outside = () => seen.filter((r) => { try { const u = new URL(r.url); return !(u.hostname === '127.0.0.1' && Number(u.port) === SPORT) && u.protocol !== 'data:' && u.protocol !== 'blob:'; } catch { return false; } });
  await page.goto(SBASE + '/?nointro=1');
  seen.length = 0;
  await page.goto(SBASE + '/?nointro=1');
  const boot = await b.eval(`({ ready: document.body.dataset.ready, doc: window.__nb3.store.state.doc && window.__nb3.store.state.doc.layers.length, name: window.__nb3.store.state.doc && window.__nb3.store.state.doc.name, demo: window.__nb3.actions.listSamples()[0].name, caps: window.__nb3.store.state.caps, toasts: [...document.querySelectorAll('.toast')].map((e) => e.textContent) })`);
  await b.screenshot(join(SHOTS, 'QA-A-nosrv-boot.png'));
  verdict('V1 boots without a server', boot.ready === '1' && boot.doc === 13 && boot.name === boot.demo && Object.keys(boot.caps).sort().join() === 'browserKey,openrouter,previous' && boot.caps.openrouter === false && boot.toasts.length === 0, j(boot) + '; console errors ' + j(b.errors.filter((e) => !/Failed to load resource/.test(e)).slice(0, 3)) + '; failed loads ' + j(b.errors.filter((e) => /Failed to load resource/.test(e)).slice(0, 3)));
  verdict('V1b nothing left for another host while booting', outside().length === 0, 'requests to other hosts: ' + j(outside().map((r) => r.method + ' ' + r.url.slice(0, 80))));

  // V2 samples: through the dialog (first) and the action (all)
  await b.eval(`window.__nb3.actions.showSamples()`);
  await sleep(500);
  const cards = await b.eval(`[...document.querySelectorAll('.modal button, .modal [role=button], .modal .sample, .modal li')].length`);
  await b.screenshot(join(SHOTS, 'QA-A-nosrv-samples.png'));
  await b.key('Escape');
  const ids = await b.eval(`window.__nb3.actions.listSamples().map((s) => s.id)`);
  const rows = [];
  for (const id of ids) {
    const e0 = b.errors.length;
    await b.eval(`window.__nb3.actions.openSample(${JSON.stringify(id)})`);
    await b.eval(`(async () => { for (let i = 0; i < 300 && window.__nb3.store.state.busy; i++) await new Promise((r) => setTimeout(r, 100)); return true; })()`);
    await sleep(400);
    const r = await b.eval(`({ layers: window.__nb3.store.layers().length, name: window.__nb3.store.state.doc.name, errToast: [...document.querySelectorAll('.toast--error')].map((e) => e.textContent) })`);
    rows.push({ id, ...r, errors: b.errors.slice(e0).filter((e) => !/Failed to load resource/.test(e)).length });
  }
  verdict('V2 every sample opens', rows.every((r) => r.layers > 0 && r.errToast.length === 0 && r.errors === 0), j(rows.map((r) => `${r.id}: ${r.layers} layers${r.errToast.length ? ' ERROR ' + r.errToast[0] : ''}`)) + `; dialog showed ${cards} clickable things`);
  // a click in the dialog: the last card. The loop above left that sample open, so a new document must take the table.
  await b.eval(`window.__nb3.actions.showSamples()`);
  await sleep(500);
  const last = await b.eval(`(() => { const s = window.__nb3.actions.listSamples().at(-1); return { id: s.id, name: s.name, docBefore: window.__nb3.store.state.doc.id }; })()`);
  const clicked = await b.eval(`(() => { const c = [...document.querySelectorAll('.modal .samples__card')].at(-1); if (!c) return null; c.click(); return c.dataset.sample; })()`);
  await sleep(2500);
  const afterClick = await b.eval(`({ id: window.__nb3.store.state.doc.id, name: window.__nb3.store.state.doc.name, layers: window.__nb3.store.layers().length, dialog: Boolean(document.querySelector('.modal')) })`);
  verdict('V2b a click on a sample card in the dialog opens it and closes the dialog', clicked === last.id && afterClick.id !== last.docBefore && afterClick.name === last.name && !afterClick.dialog, j({ clicked, ...afterClick }));

  // V3 key dialog
  await b.eval(`window.__nb3.actions.showKey()`);
  await sleep(500);
  const dtext = await b.eval(`(document.querySelector('.modal') || {}).textContent || ''`);
  await b.screenshot(join(SHOTS, 'QA-A-nosrv-key-dialog.png'));
  verdict('V3 the key dialog says the no-server sentence', dtext.includes(DIRECT_LINE) && !dtext.includes('goes only to the studio server'), 'dialog text: ' + dtext.slice(0, 400));
  await b.key('Escape');
  await sleep(300);

  // V4 no key -> nothing leaves
  seen.length = 0; page.cdpBlocked.length = 0;
  await b.eval(`localStorage.clear(); window.__nb3.actions.forgetKey && window.__nb3.actions.forgetKey(); true`);
  const attempts = [];
  const tryCall = async (name, code) => {
    const r = await b.eval(`(async () => { try { await (${code}); return { ok: true }; } catch (e) { return { ok: false, message: String(e && e.message), status: e && e.status }; } })()`);
    attempts.push({ name, ...r });
  };
  await tryCall('generate', `window.__nb3.actions.generate({ prompt: 'a cat', aspect: '1:1', size: '1K' })`);
  await tryCall('detectParts', `window.__nb3.actions.detectParts()`);
  await tryCall('split', `window.__nb3.actions.split({ parts: [{ name: 'a', box: { x: 0, y: 0, w: 100, h: 100 } }], size: '1K', cutout: 'auto' })`);
  await tryCall('rebuild', `window.__nb3.actions.rebuild({ extra: '', size: '1K' })`);
  await tryCall('checkKey with nothing', `window.__nb3.actions.checkKey('')`);
  await tryCall('checkKey with a short string', `window.__nb3.actions.checkKey('abc')`);
  await sleep(500);
  const out4 = outside();
  verdict('V4 with no key, no request leaves for openrouter.ai', out4.length === 0 && page.cdpBlocked.length === 0 && attempts.every((a) => !a.ok), `${attempts.length} calls tried: ${j(attempts.map((a) => a.name + ' -> ' + (a.ok ? 'OK?!' : a.message)))}; requests to other hosts ${out4.length}; requests held by the browser guard ${page.cdpBlocked.length}`);

  // V4b the buttons, with no key: Generate dialog opens? what does the empty state offer
  const gen = await b.eval(`(() => { window.__nb3.actions.showGenerate(); return true; })()`);
  await sleep(500);
  const gtext = await b.eval(`(document.querySelector('.modal') || {}).textContent || ''`);
  const gbtn = await b.eval(`(() => { const m = document.querySelector('.modal'); return m ? [...m.querySelectorAll('button')].map((x) => x.textContent.trim() + (x.disabled ? ' [disabled]' : '')) : []; })()`);
  await b.screenshot(join(SHOTS, 'QA-A-nosrv-generate-nokey.png'));
  say('   Generate dialog with no key: buttons ' + j(gbtn) + '; text starts ' + gtext.slice(0, 160));
  void gen;
  await b.key('Escape');

  // V5 with a made-up key
  seen.length = 0; page.cdpBlocked.length = 0;
  await b.eval(`window.__nb3.actions.saveKey(${JSON.stringify(FAKE)})`);
  await sleep(300);
  await tryCall('generate with a made-up key', `window.__nb3.actions.generate({ prompt: 'a cat', aspect: '1:1', size: '1K' })`);
  await tryCall('checkKey', `window.__nb3.actions.checkKey()`);
  await sleep(500);
  const toOR = seen.filter((r) => /openrouter\.ai/.test(r.url));
  const local = seen.filter((r) => { try { return new URL(r.url).hostname === '127.0.0.1'; } catch { return false; } });
  const keyLocal = local.filter((r) => r.url.includes(FAKE) || JSON.stringify(r.headers).includes(FAKE) || r.body.includes(FAKE));
  const keyElsewhere = outside().filter((r) => !/^https:\/\/openrouter\.ai\//.test(r.url) && (r.url.includes(FAKE) || JSON.stringify(r.headers).includes(FAKE) || r.body.includes(FAKE)));
  const auth = toOR.map((r) => (r.headers.Authorization || r.headers.authorization || '').replace(FAKE, '<the key>'));
  verdict('V5 a made-up key goes only to openrouter.ai', toOR.length >= 1 && keyLocal.length === 0 && keyElsewhere.length === 0 && outside().every((r) => /^https:\/\/openrouter\.ai\//.test(r.url)), `requests to openrouter.ai: ${j(toOR.map((r) => r.method + ' ' + r.url))}; Authorization headers: ${j(auth)}; the key in a request to the local static server: ${keyLocal.length}; the key sent to any other host: ${keyElsewhere.length}; all outside requests were held by the browser guard: ${page.cdpBlocked.length}`);
  say('   the key in the page storage: ' + (await b.eval(`Object.keys(localStorage).filter((k) => /key/i.test(k))`)).join(', '));
  await b.eval(`window.__nb3.actions.forgetKey()`);
  say('   console errors: ' + j(b.errors.filter((e) => !/Failed to load resource/.test(e)).slice(0, 5)));
} finally {
  if (page) say('guard tally ' + j(await page.close()));
  try { process.kill(st.pid); } catch { /* gone */ }
}
say('\nRESULT: ' + results.filter((r) => r.ok).length + ' passed, ' + results.filter((r) => !r.ok).length + ' failed');
void round;

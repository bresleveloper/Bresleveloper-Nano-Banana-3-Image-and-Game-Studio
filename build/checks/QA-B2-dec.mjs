// QA-B2-dec.mjs — the 14 Dec amendments seen by fresh eyes, in the real studio with the in-page fake (1440×900):
// Stop in Generate and Rebuild, the read-only "What changed", the way-back button, a partial split and its retry,
// the inspector's Position X/Y + Depth rows with worst-case numbers. Nothing reaches the server's paid routes.
import { launch, startServer, shot, clipShot, log, sleep, BASE, callLogLines } from './QA-B2-lib.mjs';
import { SENTENCES } from './S5-lib.mjs';

const before = callLogLines();
const srv = await startServer();
const b = await launch(1440, 900);
const E = (s) => b.eval(s);
const toasts = () => E(`[...document.querySelectorAll('#toasts .toast')].map((t) => t.innerText.replace(/\\s+/g, ' ').trim())`);
const focusInfo = () => E(`(() => { const a = document.activeElement; if (!a) return null; return a.tagName + '.' + String(a.className).split(' ')[0] + (a.dataset.act ? '[' + a.dataset.act + ']' : '') + (a.getAttribute('aria-label') ? '(' + a.getAttribute('aria-label') + ')' : ''); })()`);
const layerByName = (n) => `window.__nb3.store.layers().find((l) => l.name.toLowerCase() === ${JSON.stringify(n)})`;
try {
  await b.goto(BASE + '/?fresh=1&nointro=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  await sleep(600);

  // ---- Generate, then Stop
  await E('window.__fake.opts.delay = 60000');
  await b.clickOn('#topbar [data-act="generate"]');
  await sleep(400);
  await b.type('סירה אדומה בים, a red boat at sea');
  await b.clickOn('.modal [data-act="submit"]');
  await sleep(900);
  log('D-01', await shot(b, 'D-01-generate-running'), 'footer', await E(`document.querySelector('.modal footer, .modal .modal__footer')?.innerText`), 'busy', await E(`document.getElementById('busy').innerText`));
  await b.clickOn('.modal [data-act="stop"]');
  await sleep(700);
  log('D-02', await shot(b, 'D-02-generate-stopped'), 'prompt kept', await E(`document.querySelector('.modal textarea')?.value`), 'toasts', await toasts(), 'doc', await E('window.__nb3.store.state.doc.name'), 'focus', await focusInfo());
  await b.key('Escape');
  await sleep(500);

  // ---- make changes, then Rebuild: the read-only list, tab order, Stop
  await E(`(() => { const s = window.__nb3.store; const L = (n) => s.layers().find((l) => l.name.toLowerCase() === n);
    s.updateLayer(L('boat').id, { t: { x: L('boat').t.x + 160, rz: 8 } }, { label: 'qa' });
    s.updateLayer(L('clouds').id, { visible: false }, { label: 'qa' });
    s.updateLayer(L('sun').id, { t: { opacity: 0.6 } }, { label: 'qa' });
    s.updateLayer(L('palms').id, { name: 'דקלים' }, { label: 'qa' }); })()`);
  await sleep(400);
  await b.clickOn('#topbar [data-act="rebuild"]');
  await sleep(1500);
  const tabs = [await focusInfo()];
  for (let i = 0; i < 8; i++) { await b.key('Tab'); tabs.push(await focusInfo()); }
  log('D-03', await shot(b, 'D-03-rebuild-form'), 'rows', await E(`[...document.querySelectorAll('.modal .changes__row')].map((r) => r.innerText.replace(/\\n/g, ' | '))`), 'tab order', tabs);
  const listFocusable = await E(`[...document.querySelectorAll('.modal .changes, .modal .changes *')].filter((e) => e.tabIndex >= 0).length`);
  log('D-03 list elements in tab order:', listFocusable);
  await b.clickOn('.modal input.input');
  await b.type('make it evening');
  await b.clickOn('.modal [data-act="submit"]');
  await sleep(900);
  log('D-04', await shot(b, 'D-04-rebuild-running'), 'footer', await E(`[...document.querySelectorAll('.modal button')].map((x) => x.innerText)`));
  await b.clickOn('.modal [data-act="stop"]');
  await sleep(700);
  log('D-05', await shot(b, 'D-05-rebuild-stopped'), 'extra kept', await E(`document.querySelector('.modal input.input')?.value`), 'toasts', await toasts());

  // ---- Rebuild for real (fake answer), result, Open the result, the way-back button
  await E('window.__fake.opts.delay = 0');
  await b.clickOn('.modal [data-act="submit"]');
  await b.waitFor(`document.querySelector('.modal [data-act="open-result"]')`, 15000);
  await sleep(800);
  log('D-06', await shot(b, 'D-06-rebuild-result'), 'prompt sent:\n' + await E(`window.__fake.calls.filter((c) => c.purpose === 'rebuild').pop()?.full`));
  const layersBefore = await E('window.__nb3.store.layers().length');
  await b.clickOn('.modal [data-act="open-result"]');
  await sleep(6500);
  log('D-07', await shot(b, 'D-07-way-back-button'), 'doc', await E('window.__nb3.store.state.doc.name'), 'caps.previous', await E('window.__nb3.store.state.caps.previous'), 'toasts', await toasts());
  const back = await b.rect('[data-act="bring-back"]');
  if (back) {
    await b.move(back.cx, back.cy);
    await sleep(900);
    log('D-08', await clipShot(b, 'D-08-way-back-tip', { x: 0, y: 0, width: 720, height: 110 }));
    await b.click(back.cx, back.cy);
    await sleep(2500);
    log('D-09', await shot(b, 'D-09-brought-back'), 'doc', await E('window.__nb3.store.state.doc.name'), 'layers', await E('window.__nb3.store.layers().length'), 'was', layersBefore,
      'boat t', await E(`JSON.stringify(${layerByName('boat')}?.t)`), 'caps.previous', await E('window.__nb3.store.state.caps.previous'), 'toasts', await toasts());
  } else log('D-08 no way-back button found');

  // ---- a partial split: the House part fails (429), then "Try the failed parts again"
  await b.clickOn('#topbar [data-act="generate"]');
  await sleep(400);
  await E(`(() => { const t = document.querySelector('.modal textarea'); t.value = ''; t.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  await b.type('A small red house, a tree and the sun');
  await b.clickOn('.modal [data-act="submit"]');
  await b.waitFor(`!document.querySelector('.modal')`, 15000);
  await sleep(1200);
  log('generated doc', await E('window.__nb3.store.state.doc.name'), 'toasts', await toasts());
  await b.clickOn('#topbar [data-act="split"]');
  await sleep(500);
  await b.clickOn('.modal [data-act="detect"]');
  await sleep(1200);
  await E(`window.__fake.rules = [{ route: '/api/image', purpose: 'cutout', part: 'House', status: 429, error: ${JSON.stringify(SENTENCES[429])} }]`);
  log('D-10a', await shot(b, 'D-10a-split-form-found'), 'submit', await E(`document.querySelector('.modal [data-act="submit"]').innerText`), 'info', await E(`document.querySelector('.modal .dlg-info')?.innerText`));
  await b.clickOn('.modal [data-act="submit"]');
  await b.waitFor(`document.querySelector('.modal [data-act="retry-failed"], .modal [data-act="close"], .modal [data-act="retry"]')`, 30000);
  await sleep(1200);
  log('D-10', await shot(b, 'D-10-split-partial'), 'body', await E(`document.querySelector('.modal')?.innerText`), 'toasts', await toasts());
  await E('window.__fake.rules = []');
  const order0 = await E('window.__nb3.store.layers().map((l) => l.name).reverse()');
  if (await E(`!!document.querySelector('.modal [data-act="retry-failed"]')`)) {
    await b.clickOn('.modal [data-act="retry-failed"]');
    await sleep(300);
    log('D-11a', await shot(b, 'D-11a-split-retry-running'));
    await b.waitFor(`!document.querySelector('.modal')`, 20000).catch(() => {});
    await sleep(1500);
    log('D-11', await shot(b, 'D-11-split-retried'), 'layers before (front first)', order0, 'after', await E('window.__nb3.store.layers().map((l) => l.name).reverse()'), 'toasts', await toasts());
  }

  // ---- a 402 in the middle: the service stops the run
  await b.clickOn('#topbar [data-act="generate"]');
  await sleep(400);
  await b.clickOn('.modal [data-act="submit"]');
  await b.waitFor(`!document.querySelector('.modal')`, 15000);
  await sleep(1200);
  await b.clickOn('#topbar [data-act="split"]');
  await sleep(500);
  await b.clickOn('.modal [data-act="detect"]');
  await sleep(1200);
  await E(`window.__fake.rules = [{ route: '/api/image', purpose: 'cutout', part: 'Tree', status: 402, error: ${JSON.stringify(SENTENCES[402])} }]`);
  await b.clickOn('.modal [data-act="submit"]');
  await b.waitFor(`document.querySelector('.modal [data-act="retry-failed"], .modal [data-act="close"], .modal [data-act="retry"]')`, 30000);
  await sleep(1200);
  log('D-12', await shot(b, 'D-12-split-402'), 'body', await E(`document.querySelector('.modal')?.innerText`), 'toasts', await toasts());
  await E('window.__fake.rules = []');
  await b.key('Escape');
  await sleep(500);
  if (await E(`!!document.querySelector('.modal')`)) { await b.clickOn('.modal [data-act="close"]'); await sleep(500); }

  log('fake log', await E(`JSON.stringify(window.__fake.log.map((e) => e.route + ':' + e.purpose + ':' + (e.part || '') + ':' + e.status))`));
  // ---- inspector, worst-case numbers, three window sizes
  await b.goto(BASE + '/?fresh=1&nointro=1', { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  await sleep(500);
  await E(`(() => { const s = window.__nb3.store; const l = s.layers()[5]; s.select(l.id);
    s.updateLayer(l.id, { t: { x: -9999, y: -9999, z: -9999, rx: -180, ry: -180, rz: -180, sx: 10, sy: 10, opacity: 1 } }, { label: 'qa' }); })()`);
  for (const [w, h] of [[1440, 900], [1280, 720], [1040, 700]]) {
    await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
    b.W = w; b.H = h;
    await sleep(900);
    const r = await b.rect('#inspector');
    const over = await E(`[...document.querySelectorAll('#inspector .scrub')].map((s) => { const v = s.querySelector('.scrub__value'); const u = s.querySelector('.scrub__unit'); const L = s.querySelector('.scrub__label');
      const a = v.getBoundingClientRect(), c = u ? u.getBoundingClientRect() : null, l = L ? L.getBoundingClientRect() : null;
      return (s.getAttribute('aria-label') || '') + ':' + v.innerText + (c && a.right > c.left + 0.5 ? ' VALUE-OVER-UNIT' : '') + (l && l.right > a.left + 0.5 ? ' LABEL-OVER-VALUE' : '') + (s.scrollWidth > s.clientWidth ? ' SCROLLS' : ''); })`);
    log('D-13 ' + w + 'x' + h, await clipShot(b, `D-13-inspector-worst-${w}x${h}`, { x: r.x, y: r.y - 4, width: r.w, height: r.h + 4 }, 2), over);
  }
  await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  log('page errors', b.errors.slice(0, 8));
} finally {
  await b.close();
  await srv.stop();
  log('dec: calls.jsonl lines', callLogLines(), '(before', before + ')');
}

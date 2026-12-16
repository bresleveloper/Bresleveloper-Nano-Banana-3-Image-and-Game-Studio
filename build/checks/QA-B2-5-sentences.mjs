// QA-B2-5-sentences.mjs — PLAN §7 item 5, the screens a text scan cannot judge: the Spent dialog (both modes) and the disabled
// "Video of a move…" item's tip in no-server mode. The full sentence list came from a scan of the source strings (QA-B2-assets/strings.txt).
import { startPagesServer, startStudio, openPage, openOut, sleep, callLines } from './QA-B2-lib.mjs';
const say = openOut('5-sentences');
const before = callLines();
for (const mode of ['pages', 'server']) {
  const srv = mode === 'pages' ? await startPagesServer() : null;
  const st = mode === 'server' ? await startStudio() : null;
  const p = await openPage({ width: 1440, height: 900, name: 'sent-' + mode, url: mode === 'pages' ? srv.base : st.base + '/' });
  const b = p.b;
  await sleep(2500);
  await b.clickOn('#topbar [data-act=spend]'); await sleep(700);
  say(`## spend dialog ${mode}: ` + await b.eval(`document.querySelector('.modal') ? document.querySelector('.modal').innerText.replace(/\\s+/g,' ') : 'none'`));
  say('   ' + await p.shot('sent-spend-' + mode));
  await b.key('Escape'); await sleep(300);
  if (mode === 'pages') {
    await b.clickOn('#topbar [data-act=export]'); await sleep(400);
    const r = await b.eval(`(() => { const e = [...document.querySelectorAll('[role=menuitem], .menu__item')].find((x) => /Video of a move/.test(x.textContent)); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, tip: e.dataset.tip || e.title || e.getAttribute('aria-description') || '' }; })()`);
    say('   video item: ' + JSON.stringify(r));
    if (r) { await b.move(r.x, r.y); await sleep(1000); say('   ' + await p.shot('sent-video-tip-pages')); }
    await b.key('Escape');
  }
  await p.sync(); say('GUARD ' + mode + ': ' + JSON.stringify(p.tally()));
  await p.close(); if (srv) await srv.close(); if (st) st.stop();
}
say('calls.jsonl before ' + before + ' after ' + callLines());
process.exit(0);

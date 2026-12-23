// QA-B2-5-sentences.mjs — PLAN §7 item 5, the screens a text scan cannot judge: the Spent dialog (both modes) and the Export
// menu in no-server mode, which holds no video item (V0.1, decision 4). The full sentence list came from a scan of the source
// strings (QA-B2-assets/strings.txt).
import { startPagesServer, startStudio, openPage, openOut, sleep, callLines } from './QA-B2-lib.mjs';
const say = openOut('5-sentences');
const before = callLines();
for (const mode of ['pages', 'server']) {
  const srv = mode === 'pages' ? await startPagesServer() : null;
  const st = mode === 'server' ? await startStudio() : null;
  const p = await openPage({ width: 1440, height: 900, name: 'sent-' + mode, url: mode === 'pages' ? srv.base + 'nano-banana-studio/image-studio/' : st.base + '/' });
  const b = p.b;
  await sleep(2500);
  await b.clickOn('#topbar [data-act=spend]'); await sleep(700);
  say(`## spend dialog ${mode}: ` + await b.eval(`document.querySelector('.modal') ? document.querySelector('.modal').innerText.replace(/\\s+/g,' ') : 'none'`));
  say('   ' + await p.shot('sent-spend-' + mode));
  await b.key('Escape'); await sleep(300);
  if (mode === 'pages') {
    await b.clickOn('#topbar [data-act=export]'); await sleep(400);
    const items = await b.eval(`[...document.querySelectorAll('[role=menuitem], .menu__item')].map((e) => (e.querySelector('.menu__label') || e).textContent.trim().replace(/\\s+/g, ' '))`);
    say('   export menu items: ' + JSON.stringify(items));
    say('   video item: ' + (items.find((t) => /^Video/.test(t)) || 'absent'));
    say('   ' + await p.shot('sent-export-menu-pages'));
    await b.key('Escape');
  }
  await p.sync(); say('GUARD ' + mode + ': ' + JSON.stringify(p.tally()));
  await p.close(); if (srv) await srv.close(); if (st) st.stop();
}
say('calls.jsonl before ' + before + ' after ' + callLines());
process.exit(0);

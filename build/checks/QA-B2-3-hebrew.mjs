// QA-B2-3-hebrew.mjs — PLAN §7 item 3: Hebrew layer names (panel + stage tags + inspector + top bar), a Hebrew prompt, mixed text.
// Pages mode (static, /<repo>/), 1440x900. Real typing (Input.insertText). Nothing is sent.
import { startPagesServer, openPage, openOut, sleep, SHOTS, fs, path, callLines } from './QA-B2-lib.mjs';
const say = openOut('3-hebrew');
const before = callLines();
const srv = await startPagesServer();
const p = await openPage({ width: 1440, height: 900, name: 'hebrew', url: srv.base + 'nano-banana-studio/image-studio/index.html?fresh=1&nointro=1&stretch=0.4&rot=-14,-38,0' });
const b = p.b; const ev = (s) => b.eval(s);
await b.eval('window.__nb3.stage.setInstant(false); true');
const shot = async (n, note) => { const f = await p.shot('hebrew-' + n); say(`## ${n} ${note}\n   ${f}`); };
const crop = async (n, sel, scale = 2, pad = 0) => { const r = await b.rect(sel); const d = await b.send('Page.captureScreenshot', { format: 'png', clip: { x: r.x - pad, y: r.y - pad, width: r.w + 2 * pad, height: r.h + 2 * pad, scale } }); const f = path.join(SHOTS, 'hebrew-' + n + '.png'); fs.writeFileSync(f, Buffer.from(d.data, 'base64')); say(`## ${n} (crop ${sel} x${scale})\n   ${f}`); };
async function rename(oldName, text) {
  const pt = await ev(`(() => { const e = [...document.querySelectorAll('#layersPanel .lrow__name')].find((x) => x.textContent.trim() === ${JSON.stringify(oldName)}); if (!e) return null; e.scrollIntoView({ block: 'nearest' }); const r = e.getBoundingClientRect(); return { x: r.x + Math.min(20, r.width / 2), y: r.y + r.height / 2 }; })()`);
  if (!pt) { say('!! no row ' + oldName); return; }
  await b.click(pt.x, pt.y, { count: 2 });
  await sleep(300);
  let inp = await ev(`!!document.querySelector('.lrow__rename')`);
  if (!inp) { await ev(`window.__nb3.actions && 1`); await b.key('F2'); await sleep(300); inp = await ev(`!!document.querySelector('.lrow__rename')`); }
  if (!inp) { say('!! rename field did not open for ' + oldName); return; }
  await b.key('a', { ctrl: true }); await b.type(text); await b.key('Enter'); await sleep(300);
}
try {
  say('layers: ' + await ev('JSON.stringify(window.__nb3.store.state.doc.layers.map((l) => l.name))'));
  await rename('Birds', 'ציפורים');
  await rename('Palms', 'דקלים ושקיעה');
  await rename('Cat', 'חתול Cat 2');
  await rename('Sun', 'Sun שמש (2025)');
  await rename('Boat', 'סירה קטנה מאוד עם שם ארוך מאוד מאוד שלא נכנס בשורה אחת של הפאנל');
  say('names now: ' + await ev('JSON.stringify(window.__nb3.store.state.doc.layers.map((l) => l.name))'));
  await sleep(600);
  await shot('01-panel-and-tags', 'Hebrew, mixed and a very long name in the Layers panel and as tags on the stage');
  await crop('02-layers-panel', '#layersPanel', 2);
  await crop('03-stage-tags', '#stageMount', 1);
  // inspector for a Hebrew layer, and the top bar name in Hebrew
  await ev(`(() => { const l = window.__nb3.store.state.doc.layers.find((x) => x.name.startsWith('חתול')); window.__nb3.store.select(l.id); return 1; })()`);
  await sleep(500); await shot('04-inspector-selected-mixed', 'the mixed-name layer selected: tag, row, inspector header');
  await ev(`window.__nb3.actions.renameDoc('תיאטרון נייר Paper theatre')`); await sleep(400);
  await shot('05-doc-name-hebrew', 'the picture name in the top bar renamed to mixed Hebrew + English');
  // wall layout (100 %) with tags
  await ev(`window.__nb3.store.setView({ stretch: 1 })`); await sleep(1200); await shot('06-wall-tags', 'wall layout with the Hebrew tags');
  // prompts: needs a key (made-up, local only)
  await ev(`window.__nb3.actions.saveKey('sk-or-v1-' + 'a1b2c3d4'.repeat(8))`); await sleep(500);
  await b.clickOn('#topbar [data-act=generate]'); await sleep(600);
  await b.clickOn('.modal textarea'); await b.type('בית קטן אדום על גבעה, שני עצים גבוהים מלפנים וענני צבע רחוקים'); await sleep(300);
  await shot('07-generate-hebrew-prompt', 'Generate dialog, Hebrew prompt (not sent)');
  await b.key('a', { ctrl: true }); await b.type('a red house בית קטן on a hill, עץ אחד tall, 2 clouds ענן'); await sleep(300);
  await shot('08-generate-mixed-prompt', 'Generate dialog, mixed prompt (not sent)');
  say('   textarea dir=' + await ev(`document.querySelector('.modal textarea').dir`));
  await b.clickOn('.modal [data-act=cancel]'); await sleep(300);
  // split dialog part names in Hebrew
  await ev(`window.__nb3.actions.openSample('example-2')`); await sleep(2000);
  await b.clickOn('#topbar [data-act=split]'); await sleep(600);
  for (let i = 0; i < 2; i++) { const t = await ev(`(() => { const e = [...document.querySelectorAll('.modal button')].find((x) => /^Add/.test(x.textContent.trim())); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`); await b.click(t.x, t.y); await sleep(300); }
  await ev(`document.querySelectorAll('.modal .part__name')[0].focus()`); await b.type('מגדלור');
  await ev(`document.querySelectorAll('.modal .part__desc')[0].focus()`); await b.type('המגדלור הלבן על הגבעה בצד ימין');
  await ev(`document.querySelectorAll('.modal .part__name')[1].focus()`); await b.type('Boat סירה');
  await sleep(300); await shot('09-split-hebrew-parts', 'Split dialog with Hebrew and mixed part names (not sent)');
  await b.key('Escape'); await sleep(300);
  if (await ev('!!document.querySelector(".modal")')) await b.clickOn('.modal [data-act=cancel]');
} catch (e) { say('!! ' + (e.stack || e)); }
await p.sync();
say('console errors: ' + JSON.stringify(b.errors.filter((e) => !/404/.test(e))));
say('GUARD hebrew: ' + JSON.stringify(p.tally()));
await p.close(); await srv.close();
say('calls.jsonl before ' + before + ' after ' + callLines());
process.exit(0);

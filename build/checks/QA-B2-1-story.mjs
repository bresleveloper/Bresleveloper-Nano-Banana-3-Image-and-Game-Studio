// QA-B2-1-story.mjs — PLAN §7 item 1: a first-time user's storyboard. One screenshot per moment.
//   node build/checks/QA-B2-1-story.mjs pages 1920 1080 | pages 1440 900 | server 1440 900
// pages = static files under /<repo>/ (GitHub Pages, no server.js); server = node server.js on 4587. Guard: see QA-B2-lib.mjs.
import { startPagesServer, startStudio, openPage, SNAPSHOT_SRC, openOut, sleep, callLines } from './QA-B2-lib.mjs';

const [mode, W, H] = [process.argv[2] || 'pages', Number(process.argv[3]) || 1440, Number(process.argv[4]) || 900];
const cfg = `${mode}-${W}`;
const say = openOut('1-story-' + cfg);
const before = callLines();
let srv = null, studio = null, url;
if (mode === 'pages') { srv = await startPagesServer(); url = srv.base; }
else { studio = await startStudio(); url = studio.base + '/'; say('studio server pid ' + studio.pid + ' status ' + JSON.stringify(studio.status)); }
const p = await openPage({ width: W, height: H, name: cfg });
const b = p.b;
let n = 0;
async function moment(name, note = '') {
  n++;
  const id = String(n).padStart(2, '0') + '-' + name;
  const f = await p.shot(`story-${cfg}-${id}`);
  let snap = {};
  try { snap = JSON.parse(await b.eval(SNAPSHOT_SRC)); } catch { /* ok */ }
  say(`## ${id}  ${note}`);
  say('   file: ' + f);
  say('   snapshot: ' + JSON.stringify(snap));
}
async function step(label, fn) { try { await fn(); } catch (e) { say(`!! step "${label}" failed: ${String(e.message || e).slice(0, 200)}`); } }
const ev = (s) => b.eval(s);
const click = (sel) => b.clickOn(sel);
const settle = (ms = 500) => sleep(ms);
const KEY = 'sk-or-v1-' + 'a1b2c3d4'.repeat(8); // made up
const clickText = async (scope, text) => {
  const r = await ev(`(() => { const e = [...document.querySelectorAll(${JSON.stringify(scope)})].find((x) => x.textContent.trim().startsWith(${JSON.stringify(text)})); if (!e) return null; const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
  if (!r) throw new Error('no ' + scope + ' with text ' + text);
  await b.click(r.cx, r.cy);
};

try {
  await p.go(url);
  say(`config ${cfg}; location ${await ev('location.href')}; caps ${await ev('JSON.stringify(window.__nb3.store.state.caps)')}`);
  // ---- A. the demo opens
  await moment('first-load', 'right after the page is ready (the intro move may be running)');
  await settle(2500);
  await moment('demo-settled', 'the demo after the opening move');
  // hover the disabled Generate: what does a keyless user read?
  await step('hover generate', async () => { const r = await b.rect('#topbar [data-act=generate]'); await b.move(r.cx, r.cy); await settle(900); await moment('generate-disabled-hover', 'hover on the greyed Generate (no key)'); await b.move(700, 500); });
  // slider to 100% by dragging the thumb
  await step('slider', async () => {
    const t = await b.rect('#dock .slider__thumb'); const tr = await b.rect('#dock .slider__track');
    await b.drag(t.cx, t.cy, tr.x + tr.w + 40, tr.cy); await settle(800);
    await moment('slider-100', 'slider dragged to the right end');
    say('   stretch ' + await ev('window.__nb3.store.state.view.stretch'));
  });
  // drag to turn on each axis
  await step('turn y', async () => { const m = await b.rect('#stageMount'); await b.drag(m.cx - 150, m.cy + 100, m.cx + 150, m.cy + 100); await settle(600); await moment('drag-turn-y', 'dragged sideways on the stage'); say('   rot ' + await ev('JSON.stringify(window.__nb3.store.state.view.rot)')); });
  await step('turn x', async () => { const m = await b.rect('#stageMount'); await b.drag(m.cx, m.cy + 80, m.cx, m.cy - 60); await settle(600); await moment('drag-turn-x', 'dragged up on the stage'); say('   rot ' + await ev('JSON.stringify(window.__nb3.store.state.view.rot)')); });
  await step('roll z', async () => { const m = await b.rect('#stageMount'); await b.drag(m.cx - 100, m.cy + 200, m.cx + 100, m.cy + 200, { shift: true }); await settle(600); await moment('drag-roll-z', 'Shift + drag on the stage'); say('   rot ' + await ev('JSON.stringify(window.__nb3.store.state.view.rot)')); });
  // type angles
  await step('type angles', async () => {
    for (const [i, v] of [[0, '-20'], [1, '30'], [2, '0']]) {
      const r = await ev(`(() => { const e = document.querySelectorAll('#viewPanel .scrub')[${i}]; const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
      await b.click(r.cx, r.cy); await settle(150); await b.key('a', { ctrl: true }); await b.type(v); await b.key('Enter'); await settle(250);
      if (i === 1) await moment('typing-angle', 'Y field being edited (just typed 30 and Enter)');
    }
    await settle(400); await moment('typed-angles', 'X -20, Y 30, Z 0 typed'); say('   rot ' + await ev('JSON.stringify(window.__nb3.store.state.view.rot)'));
  });
  // select and move a part
  await step('select + move', async () => {
    const ids = await ev('JSON.stringify(window.__nb3.store.state.doc.layers.map((l) => [l.id, l.name]))'); say('   layers ' + ids);
    await clickText('#layersPanel .lrow', 'Boat'); await settle(500);
    await moment('layer-selected', 'clicked "Boat" in the Layers panel');
    await click('#toolRail [data-tool=move]'); await settle(300);
    const sid = await ev('window.__nb3.store.state.selection ? JSON.stringify(window.__nb3.store.state.selection) : "none"'); say('   selection ' + sid);
    const doc = JSON.parse(ids); const boat = doc.find((x) => x[1] === 'Boat');
    const pt = await ev(`JSON.stringify(window.__nb3.stage.layerPointToScreen(${JSON.stringify(boat[0])}, 0.5, 0.5))`); say('   boat screen pt ' + pt);
    const sm = await b.rect('#stageMount'); const q = JSON.parse(pt);
    if (q) { await b.drag(sm.x + q.x, sm.y + q.y, sm.x + q.x + 90, sm.y + q.y - 40); await settle(600); }
    await moment('part-moved', 'Move tool: dragged the Boat 90 px right and 40 px up');
  });
  // dialogs without a key
  await step('export menu', async () => { await click('#topbar [data-act=export]'); await settle(400); await moment('export-menu', 'the Export menu'); await b.key('Escape'); await settle(300); });
  await step('key button', async () => { await click('#topbar [data-act=key]'); await settle(500); await moment('key-dialog-from-topbar', 'Key button in the top bar'); await b.key('Escape'); await settle(300); });
  await step('help', async () => { await click('#topbar [data-act=help]'); await settle(500); await moment('shortcuts', 'the ? button'); await b.key('Escape'); await settle(300); });

  // ---- B. the no-key first screen, Key dialog, Samples, Open menu
  await step('empty', async () => { await ev('window.__nb3.store.setDoc(null)'); await settle(700); await moment('empty-state-no-key', 'no picture open (store.setDoc(null)): the empty state, no key'); });
  await step('key dialog empty', async () => { await click('#empty [data-act=key]'); await settle(500); await moment('key-dialog-empty', 'clicked "Add your OpenRouter key"'); });
  await step('key typed', async () => {
    await click('.modal .keyfield'); await b.type(KEY); await settle(300);
    await click('.modal [data-act=show]'); await settle(200);
    await moment('key-dialog-typed', 'a made-up key typed and shown (not saved, not checked)');
    if (mode === 'pages') {
      await p.allowOne();
      await click('.modal [data-act=check]'); await settle(500); await moment('key-dialog-checking', 'Check the key pressed (no-server mode only)');
      await sleep(5000);
      await moment('key-dialog-check-result', 'the sentence after Check');
      say('   check sentence: ' + await ev(`(document.querySelector('.modal .msg, .modal .dlg-info .msg') || {}).textContent || 'none'`));
      say('   cdp allowed: ' + JSON.stringify(p.cdpAllowed) + ' cdp blocked: ' + JSON.stringify(p.cdpBlocked));
    } else say('   (Check not pressed in server mode, by the job rules)');
    await b.key('Escape'); await settle(300);
    say('   dialog still open after Esc: ' + await ev('!!document.querySelector(".modal")'));
    if (await ev('!!document.querySelector(".modal")')) { await click('.modal [data-act=cancel]'); await settle(300); }
  });
  await step('samples via empty', async () => { await click('#empty [data-act=open-sample]'); await settle(900); await moment('samples-dialog', 'clicked "Open a sample" on the empty state'); });
  const SAMPLES = ['paper-theatre', 'lighthouse-layers', 'lighthouse-flat', 'night-city', 'under-the-sea', 'desert-caravan'];
  for (const [i, id] of SAMPLES.entries()) {
    await step('sample ' + id, async () => {
      if (!(await ev('!!document.querySelector(".samples")'))) {
        await click('#topbar [data-act=open-menu]'); await settle(300);
        if (i === 0 || true) await clickText('[role=menu] [role=menuitem], .menu__item', 'Samples'); await settle(700);
      }
      await click(`.samples__card[data-sample="${id}"]`); await settle(2200);
      await moment('sample-' + id, `opened sample ${id}; layers ${await ev('window.__nb3.store.state.doc.layers.length')}`);
    });
    if (i === 0) await step('way-back state', async () => { say('   back button hidden? ' + await ev('document.querySelector("[data-act=bring-back]").hidden')); });
  }
  await step('open menu', async () => { await click('#topbar [data-act=open-menu]'); await settle(500); await moment('open-split-menu', 'the chevron of the Open split button'); await b.key('Escape'); await settle(300); });
  await step('way back', async () => {
    say('   back button hidden? ' + await ev('document.querySelector("[data-act=bring-back]").hidden') + ' caps.previous ' + await ev('window.__nb3.store.state.caps.previous'));
    await moment('way-back-visible', 'after opening six pictures: the back button next to the name');
    const r = await b.rect('[data-act=bring-back]'); if (r) { await b.move(r.cx, r.cy); await settle(900); await moment('way-back-hover', 'hover on the back button'); await b.click(r.cx, r.cy); await settle(1800); await moment('way-back-pressed', 'back button pressed'); }
  });

  // ---- C. with a (made-up) key saved: Generate, Split, Rebuild dialogs, never sent
  await step('save key', async () => { await ev(`window.__nb3.actions.saveKey(${JSON.stringify(KEY)})`); await settle(500); say('   caps ' + await ev('JSON.stringify(window.__nb3.store.state.caps)')); await moment('key-saved', 'a made-up key saved in this browser (local only)'); });
  await step('generate', async () => {
    await click('#topbar [data-act=generate]'); await settle(600); await moment('generate-dialog', 'Generate dialog opened');
    await click('.modal textarea'); await b.type('a small red house on a hill, two tall trees in front, clouds far behind'); await settle(300);
    await moment('generate-typed', 'prompt typed');
    await p.hold(true);
    await click('.modal [data-act=submit]'); await settle(900);
    await moment('generate-running-stop', 'Generate pressed; the request is held inside the page, the footer shows Stop');
    await click('.modal [data-act=stop]'); await settle(900);
    await moment('generate-stopped', 'Stop pressed');
    await p.hold(false);
    await click('.modal [data-act=cancel]'); await settle(400);
  });
  await step('split', async () => {
    await ev(`window.__nb3.actions.openSample('lighthouse-flat')`); await settle(2000);
    await click('#topbar [data-act=split]'); await settle(700); await moment('split-dialog', 'Split dialog opened on a one-layer picture');
    say('   modal: ' + await ev(`document.querySelector('.modal').innerText.replace(/\\s+/g,' ')`));
    const addBtn = await ev(`!![...document.querySelectorAll('.modal button')].find((x) => /^Add/.test(x.textContent.trim()))`);
    if (addBtn) { await clickText('.modal button', 'Add'); await settle(300); await clickText('.modal button', 'Add'); await settle(300); }
    const names = await ev(`document.querySelectorAll('.modal .part__name').length`); say('   part rows ' + names);
    const rows = await ev(`document.querySelectorAll('.modal .part__name').length`);
    if (rows >= 1) { await ev(`document.querySelectorAll('.modal .part__name')[0].focus()`); await b.type('Lighthouse'); }
    if (rows >= 2) { await ev(`document.querySelectorAll('.modal .part__name')[1].focus()`); await b.type('Boat'); }
    await settle(300); await moment('split-parts-list', 'two parts added by hand (Find parts not pressed)');
    await p.hold(true);
    const go = await ev(`(() => { const e = document.querySelector('.modal [data-act=submit]'); return e ? !e.disabled : 'none'; })()`); say('   split submit enabled: ' + go);
    if (go === true) { await click('.modal [data-act=submit]'); await settle(1000); await moment('split-running-stop', 'Split pressed; held in the page'); const s = await ev(`!!document.querySelector('.modal [data-act=stop]')`); say('   stop button present: ' + s); if (s) { await click('.modal [data-act=stop]'); await settle(1000); await moment('split-stopped', 'Stop pressed'); } }
    await p.hold(false);
    if (await ev('!!document.querySelector(".modal")')) { await b.key('Escape'); await settle(400); }
    if (await ev('!!document.querySelector(".modal")')) { await click('.modal [data-act=cancel]'); await settle(400); }
  });
  await step('rebuild', async () => {
    await click('#topbar [data-act=rebuild]'); await settle(800); await moment('rebuild-dialog', 'Rebuild dialog opened');
    await p.hold(true);
    await click('.modal [data-act=submit]'); await settle(1200);
    await moment('rebuild-running-stop', 'Rebuild pressed; held in the page, footer shows Stop');
    await click('.modal [data-act=stop]'); await settle(1000);
    await moment('rebuild-stopped', 'Stop pressed');
    await p.hold(false);
    if (await ev('!!document.querySelector(".modal")')) { await click('.modal [data-act=cancel]'); await settle(400); }
  });
  await step('export final', async () => { await click('#topbar [data-act=export]'); await settle(400); await moment('export-menu-2', 'Export menu, a one-layer picture'); await b.key('Escape'); });
} catch (e) { say('!! run failed: ' + (e.stack || e)); }
await p.sync();
say('console errors: ' + JSON.stringify(b.errors));
say('hosts seen: ' + JSON.stringify([...p.hostsSeen]));
say('GUARD ' + cfg + ': ' + JSON.stringify(p.tally()) + ' log ' + JSON.stringify(p.qaLog));
await p.close();
if (srv) await srv.close();
if (studio) { studio.stop(); say('studio server pid ' + studio.pid + ' stopped'); }
say('calls.jsonl lines before ' + before + ' after ' + callLines());
process.exit(0);

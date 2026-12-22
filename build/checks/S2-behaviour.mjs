// S2-behaviour.mjs - the interface driven by REAL input (mouse, wheel, keyboard, on a real clock) through
// build/tools/cdp.mjs, against the harness page. Every line is a PASS or a FAIL with the numbers that decided it.
//   node build/checks/S2-behaviour.mjs [group letter a-j]      (no letter = every group)
import { launch } from '../tools/cdp.mjs';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const BASE = 'http://127.0.0.1:4578/dev/ui-test.html';
const only = (process.argv[2] || '').toLowerCase();

const b = await launch({ width: 1440, height: 900 });
const out = [];
let failed = 0;
let total = 0;

function ok(cond, name, detail = '') {
  total += 1;
  if (!cond) failed += 1;
  const line = (cond ? 'PASS ' : 'FAIL ') + name + (detail ? '  [' + detail + ']' : '');
  out.push(line);
  console.log(line);
}
const near = (a, c, tol) => Math.abs(a - c) <= tol;
const E = (expr) => b.eval(expr);
const store = (expr) => E('(() => { const s = window.__ui.store; return ' + expr + '; })()');
const calls = (name) => E('window.__ui.calls' + (name ? '.filter((c) => c.name === ' + JSON.stringify(name) + ')' : ''));
const rot = () => store('({ ...s.state.view.rot })');
const stretch = () => store('s.state.view.stretch');
const names = () => store('s.layers().map((l) => l.name)');

/**
 * A fresh page on the real clock with motion on (no URL parameters), plus a log of every view event.
 * The remembered picture size (localStorage `nb3.size`) is cleared first, so every page starts on the default 1K;
 * the persistence checks pass keepSize to reload with it.
 */
async function open(query = '', { keepSize = false } = {}) {
  await b.goto(BASE + (query ? '?' + query : ''), { waitFor: 'document.body.dataset.ready === "1"', timeout: 20000 });
  if (!keepSize) await E("(() => { localStorage.removeItem('nb3.size'); return 1; })()");
  await b.sleep(200);
  await E("(() => { window.__ev = []; window.__ui.store.on('view', (e) => window.__ev.push({ patch: e.patch, source: e.source })); return 1; })()");
}
const events = (key) => E('window.__ev.filter((e) => e.patch.' + key + ' !== undefined).map((e) => e.source)');
const wanted = (group) => !only || only === group.toLowerCase();

/** Rect of an element inside the layer row with the given name. */
const rowPart = (name, sel = '') => b.eval(`(() => {
  const row = [...document.querySelectorAll('#layersPanel .lrow')].find((r) => r.querySelector('.lrow__name, .lrow__rename') && (r.querySelector('.lrow__name') || {}).textContent === ${JSON.stringify(name)});
  if (!row) return null;
  const e = ${sel ? 'row.querySelector(' + JSON.stringify(sel) + ')' : 'row'};
  if (!e) return null;
  const r = e.getBoundingClientRect();
  return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
})()`);
const fieldTexts = (root) => E(`[...document.querySelectorAll(${JSON.stringify(root + ' .scrub')})].map((s) => s.querySelector('.scrub__value').textContent.replace('\\u2212', '-'))`);
const off = (sel) => E(`document.querySelector(${JSON.stringify(sel)}).getAttribute('aria-disabled') === 'true'`);
const inside = (sel) => E(`!!document.activeElement && !!document.activeElement.closest(${JSON.stringify(sel)})`);

/** How many whole layer rows the list shows above the inspector, and the heights that decide it. */
const listRows = () => E(`(() => {
  const list = document.querySelector('#layersPanel .layers-list');
  const lr = list.getBoundingClientRect();
  const rows = [...list.querySelectorAll('.lrow')];
  const whole = rows.filter((r) => { const q = r.getBoundingClientRect(); return q.top >= lr.top - 0.5 && q.bottom <= lr.bottom + 0.5; }).length;
  const hOf = (id) => Math.round(document.getElementById(id).getBoundingClientRect().height * 10) / 10;
  return { listH: Math.round(lr.height * 10) / 10, rowH: rows[0] ? rows[0].getBoundingClientRect().height : 0, whole, total: rows.length,
    view: hOf('viewPanel'), layersPanel: hOf('layersPanel'), inspector: hOf('inspector'), side: hOf('side'), top: hOf('topbar') };
})()`);
const describeRows = (m) => 'list ' + m.listH + ' px = ' + m.whole + ' whole rows of ' + m.rowH + ' px (' + m.total + ' rows in all); view panel ' + m.view
  + ', layers panel ' + m.layersPanel + ', inspector ' + m.inspector + ', side ' + m.side + ', top bar ' + m.top;

try {
  // ======================= A. the stretch controls in the dock =======================
  if (wanted('A')) {
    await open();
    const sl = await b.rect('#dock .slider');
    const px = (p) => sl.x + 10 + (sl.w - 20) * p;       // the slider keeps a 10 px inset at each end
    ok(near(await stretch(), 0.4, 1e-9), 'A0 starts at 40 %', 'stretch ' + (await stretch()));

    await b.drag(px(0.4), sl.cy, px(0.75), sl.cy, { steps: 14 });
    await b.sleep(60);
    ok(near(await stretch(), 0.75, 0.011), 'A1 mouse drag of the stretch thumb 40 -> 75 %', 'stretch ' + (await stretch()));
    const fieldNow = (await fieldTexts('#dock .dock__stretch'))[0];
    ok(fieldNow === '75', 'A2 the number field follows the slider', 'field shows ' + fieldNow);
    const srcs = await events('stretch');
    ok(srcs.length > 5 && srcs.every((s) => s === 'dock'), 'A3 the drag wrote only with source "dock" (so nothing echoes back)', srcs.length + ' events, sources ' + [...new Set(srcs)].join(','));

    await b.click(px(0.2), sl.cy);
    await b.sleep(60);
    ok(near(await stretch(), 0.2, 0.011), 'A5 a click on the track jumps there', 'stretch ' + (await stretch()));
    ok(await inside('#dock .slider'), 'A6 the slider has the focus after the click');

    for (let i = 0; i < 3; i++) await b.key('ArrowRight');
    ok(near(await stretch(), 0.23, 0.0011), 'A7 Right arrow x3 steps 1 % each', 'stretch ' + (await stretch()));
    await b.key('ArrowRight', { shift: true });
    ok(near(await stretch(), 0.33, 0.0011), 'A8 Shift + Right steps 10 %', 'stretch ' + (await stretch()));
    await b.key('Home');
    ok(near(await stretch(), 0, 1e-9), 'A9 Home goes to Flat', 'stretch ' + (await stretch()));
    await b.key('End');
    ok(near(await stretch(), 1, 1e-9), 'A10 End goes all the way', 'stretch ' + (await stretch()));

    await b.clickOn('#dock .scrub--pct');
    await b.sleep(80);
    ok(await E("!!document.querySelector('#dock .scrub--pct.is-editing input')"), 'A11 a click on the percent field opens it for typing');
    await b.type('65');
    await b.key('Enter');
    await b.sleep(60);
    ok(near(await stretch(), 0.65, 1e-9), 'A12 typing 65 and Enter sets 65 %', 'stretch ' + (await stretch()));
    await b.clickOn('#dock .scrub--pct');
    await b.sleep(80);
    await b.type('12');
    await b.key('Escape');
    await b.sleep(60);
    ok(near(await stretch(), 0.65, 1e-9) && !(await E("!!document.querySelector('#dock .scrub--pct.is-editing')")), 'A13 Esc while typing cancels', 'stretch ' + (await stretch()));

    await b.clickOn('#dock [data-act="flat"]');
    await b.waitFor("window.__ui.store.state.view.stretch < 0.001", 3000);
    ok(true, 'A14 the "Flat" button animates to 0 %', 'actions.animateStretch calls: ' + (await calls('animateStretch')).map((c) => JSON.stringify(c.args)).join(' '));
    await b.clickOn('#dock [data-act="all"]');
    await b.waitFor("window.__ui.store.state.view.stretch > 0.999", 3000);
    ok(true, 'A15 the "All the way" button animates to 100 %', 'stretch ' + (await stretch()));

    // the amendment of 14 Dec: one slider does both jobs, there is no Depth | Grid switch
    const dockText = await E("[...document.querySelectorAll('#dock button')].filter((e) => e.offsetParent).map((e) => e.textContent.trim()).filter(Boolean)");
    ok((await E("document.querySelectorAll('#dock .seg, #dock [aria-label=\"Arrangement\"]').length")) === 0 && JSON.stringify(dockText) === JSON.stringify(['Flat', 'All the way', 'Views']),
      'A16 the dock has no Depth | Grid switch: its words are Flat, All the way, Views', JSON.stringify(dockText));
    ok((await events('arrangement')).length === 0, 'A17 nothing in the whole group wrote view.arrangement', (await events('arrangement')).length + ' events');
    const tk = await E(`[...document.querySelectorAll('#dock .slider__ticks i')].map((t) => { const r = t.getBoundingClientRect(); return { h: Math.round(r.height * 10) / 10, bg: getComputedStyle(t).backgroundColor, cx: r.left + r.width / 2 }; })`);
    const tall = tk.filter((t) => t.h > 5.5);
    ok(tk.length === 11 && tall.length === 1 && tall[0].h === 8 && tall[0].bg === 'rgba(255, 255, 255, 0.55)'
      && tk.filter((t) => t.h === 5 && t.bg === 'rgba(255, 255, 255, 0.28)').length === 10,
    'A18 of the eleven ticks ten are 5 px at 28 % white and one is 8 px at 55 % white', JSON.stringify(tall));
    await b.clickOn('#dock .slider');
    await b.key('Home');
    for (let i = 0; i < 6; i++) await b.key('ArrowRight', { shift: true });
    const th = await b.rect('#dock .slider__thumb');
    ok(near(await stretch(), 0.6, 1e-9) && tall.length === 1 && near(th.x + th.w / 2, tall[0].cx, 1),
      'A19 the tall tick is the 60 % one: at 60 % the thumb sits exactly on it', 'thumb ' + (th.x + th.w / 2).toFixed(1) + ', tick ' + (tall[0] ? tall[0].cx.toFixed(1) : '-'));
    for (const [w, hgt] of [[1440, 900], [1280, 720]]) {
      await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: 1, mobile: false });
      await open();
      const m = await E(`(() => {
        const dock = document.getElementById('dock');
        const d = dock.getBoundingClientRect();
        const items = [...dock.querySelector('.dock__stretch').children, dock.querySelector('.dock__vr'), ...dock.querySelectorAll('.dock__tools > *')];
        const r = items.map((e) => e.getBoundingClientRect());
        return {
          gaps: r.slice(1).map((x, i) => Math.round((x.left - r[i].right) * 100) / 100),
          left: r[0].left - d.left, right: d.right - r[r.length - 1].right,
          mids: r.map((x) => x.top + x.height / 2 - d.top), slider: r[1].width,
        };
      })()`);
      ok(m.gaps.slice(0, 5).every((x) => near(x, 12, 0.5)) && m.gaps.slice(5).every((x) => near(x, 2, 0.5)) && near(m.left, m.right, 1)
        && m.mids.every((y) => near(y, m.mids[0], 0.6)) && m.slider >= 260 && m.slider <= 560,
      'A20 ' + w + 'x' + hgt + ': dock gaps are 12 px (2 px between the three icon buttons), both ends 15 px, one centre line, slider 260-560 px',
      'gaps ' + m.gaps.join(' ') + '; ends ' + m.left + ' / ' + m.right + '; slider ' + Math.round(m.slider));
    }
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    await open('w1=1');
    const dim = await off('#dock .slider');
    const s1 = await b.rect('#dock .slider');
    await b.drag(s1.x + 30, s1.cy, s1.x + 300, s1.cy, { steps: 8 });
    await b.sleep(60);
    ok(dim && (await stretch()) === 0, 'A21 with one layer the stretch slider is off and a drag does nothing', 'aria-disabled ' + dim + ', stretch ' + (await stretch()));
    ok((await E("document.querySelector('[data-act=\"split\"]').classList.contains('btn--primary')")), 'A22 and "Split into layers" is the one yellow action');

    // round 3: the dock's percent always shows a whole number (27 %, never 27.0 %)
    await open();
    const pctText = () => E("document.querySelector('#dock .scrub--pct .scrub__value').textContent");
    const pctSet = (v) => store("(s.setView({ stretch: " + v + " }, { source: 'harness' }), 1)");
    const seen = [];
    for (const [v, want] of [[0.2697, '27'], [0.27, '27'], [0.2703, '27'], [0.4, '40'], [0.0049, '0'], [0.9951, '100'], [0.123456, '12'], [0.6, '60']]) {
      await pctSet(v);
      seen.push({ v, text: await pctText(), want });
    }
    ok(seen.every((s) => s.text === s.want && !/[.,]/.test(s.text)), 'A23 held values (26.97, 27, 27.03, 0.49, 99.51, 12.3456 %) show as whole numbers, never "27.0"',
      seen.map((s) => (s.v * 100).toFixed(2) + '->' + s.text).join('  '));
    await pctSet(0.2697);
    ok((await E("document.querySelector('#dock .scrub--pct').getAttribute('aria-valuetext')")) === '27%' && (await E("document.querySelector('#dock .scrub--pct').getAttribute('aria-valuenow')")) === '27',
      'A23b and the accessible value reads the same whole number (27%)');
    await b.clickOn('#dock .scrub--pct');
    await b.sleep(80);
    await b.type('26.6');
    await b.key('Enter');
    await b.sleep(60);
    ok(near(await stretch(), 0.266, 1e-9) && (await pctText()) === '27', 'A24 a typed decimal (26.6) is accepted (the store holds 0.266) and shown rounded (27)', 'stretch ' + (await stretch()) + ', shows ' + (await pctText()));
    await pctSet(0.2697);
    await b.clickOn('#dock .scrub--pct');
    await b.sleep(80);
    await b.key('Enter');
    await b.sleep(60);
    ok(near(await stretch(), 0.2697, 1e-12) && (await pctText()) === '27', 'A25 opening the field and pressing Enter without typing leaves the held 26.97 % alone (no silent rounding)', 'stretch ' + (await stretch()));
    await E("document.querySelector('#dock .scrub--pct').focus()");
    await b.key('ArrowUp');
    ok(near(await stretch(), 0.28, 1e-9) && (await pctText()) === '28', 'A26 Up arrow steps one whole percent (26.97 -> 28)', 'stretch ' + (await stretch()) + ', shows ' + (await pctText()));
    await b.key('ArrowUp', { alt: true });
    ok(near(await stretch(), 0.29, 1e-9) && (await pctText()) === '29', 'A26b Alt + arrow makes no tenths in this field (28 -> 29)', 'stretch ' + (await stretch()) + ', shows ' + (await pctText()));
  }

  // ======================= B. the View panel (angles) =======================
  if (wanted('B')) {
    await open();
    ok(JSON.stringify(await fieldTexts('#viewPanel')) === JSON.stringify(['-10', '28', '0']), 'B0 the three angle fields show the store (-10, 28, 0)', JSON.stringify(await fieldTexts('#viewPanel')));
    const fx = await b.rect('#viewPanel .scrub:nth-child(1)');
    const fy = await b.rect('#viewPanel .scrub:nth-child(2)');
    const fz = await b.rect('#viewPanel .scrub:nth-child(3)');
    ok(fx && fy && fz && [fx, fy, fz].every((f) => near(f.x, fx.x, 0.5) && near(f.w, fx.w, 0.5) && near(f.h, 28, 0.5))
      && near(fy.y - (fx.y + fx.h), 6, 0.5) && near(fz.y - (fy.y + fy.h), 6, 0.5),
    'B0b the three fields are stacked X, Y, Z: one left edge, one width, 28 px high, 6 px apart',
    [fx, fy, fz].map((f) => Math.round(f.x) + ',' + Math.round(f.y) + ' ' + Math.round(f.w) + 'x' + Math.round(f.h)).join(' | '));
    ok((await E("[...document.querySelectorAll('#viewPanel .scrub .scrub__label')].map((e) => e.textContent).join('')")) === 'XYZ' && !(await E("/Angle/.test(document.getElementById('viewPanel').textContent)")),
      'B0c each field starts with its axis letter (X, Y, Z) and there is no "Angle" label any more');

    // scrub: press, cross the 4 px threshold, then 30 px more = +30 degrees at 1 degree per pixel
    const sx = fx.x + fx.w - 24;
    await b.path([[sx, fx.cy], [sx + 6, fx.cy], [sx + 21, fx.cy], [sx + 36, fx.cy]], { pause: 16 });
    await b.sleep(80);
    const r1 = await rot();
    ok(r1.x === 20 && r1.y === 28 && r1.z === 0, 'B1 scrubbing X by 30 px turns the deck +30 degrees', JSON.stringify(r1));
    const rs = await events('rot');
    ok(rs.length > 0 && rs.every((s) => s === 'orient'), 'B2 the scrub wrote with source "orient"', [...new Set(rs)].join(','));
    const tf = await E("document.querySelector('.mock__deck').style.transform");
    ok(/rotateX\(20deg\)/.test(tf), 'B3 the stage (mock deck) turned with it', tf);

    await b.clickOn('#viewPanel .scrub:nth-child(2) .scrub__value');
    await b.sleep(80);
    await b.type('90');
    await b.key('Enter');
    await b.sleep(60);
    ok((await rot()).y === 90, 'B4 click, type 90, Enter sets Y = 90', JSON.stringify(await rot()));
    ok((await fieldTexts('#viewPanel'))[1] === '90', 'B4b the field keeps showing 90 (the stage may decompose it differently)', (await fieldTexts('#viewPanel')).join(' / '));

    await b.clickOn('#viewPanel .scrub:nth-child(3) .scrub__value');
    await b.sleep(80);
    await b.type('200');
    await b.key('Enter');
    await b.sleep(60);
    ok((await rot()).z === -160, 'B5 typing 200 in Z wraps to -160', JSON.stringify(await rot()));

    await b.clickOn('#viewPanel .scrub:nth-child(1) .scrub__value');
    await b.sleep(80);
    await b.type('55');
    await b.key('Escape');
    await b.sleep(60);
    ok((await rot()).x === 20, 'B6 Esc while typing leaves X at 20', JSON.stringify(await rot()));

    const lab = await b.rect('#viewPanel .scrub:nth-child(2) .scrub__label');
    await b.click(lab.cx, lab.cy, { count: 2 });
    await b.sleep(400);
    ok((await rot()).y === 0, 'B7 double-click on the "Y" label resets Y to 0', JSON.stringify(await rot()));

    // the echo rule: the user turns the deck on the stage, the fields follow
    await b.drag(560, 450, 640, 410, { steps: 16 });
    await b.sleep(120);
    const r2 = await rot();
    const texts = (await fieldTexts('#viewPanel')).map(Number);
    ok(texts[0] === Math.round(r2.x) && texts[1] === Math.round(r2.y) && texts[2] === Math.round(r2.z) || texts.every((t, i) => Math.abs(t - Math.round([r2.x, r2.y, r2.z][i])) <= 1),
      'B8 dragging the stage updates the three fields', 'store ' + JSON.stringify(r2) + ' fields ' + texts.join(','));
    const stageSrc = await events('rot');
    ok(stageSrc.includes('stage'), 'B9 the stage drag came in with source "stage"', [...new Set(stageSrc)].join(','));

    await b.clickOn('#viewPanel [data-act="straight"]');
    await b.waitFor("JSON.stringify(window.__ui.store.state.view.rot) === JSON.stringify({x:0,y:0,z:0})", 3000);
    const pre = await calls('setViewPreset');
    ok(pre.length === 1 && pre[0].args[0] === 'front', 'B10 the reset icon calls actions.setViewPreset("front")', JSON.stringify(pre.map((c) => c.args)));
    ok(JSON.stringify(await fieldTexts('#viewPanel')) === JSON.stringify(['0', '0', '0']), 'B11 and the fields read 0, 0, 0', JSON.stringify(await fieldTexts('#viewPanel')));

    // the cube leaves the stage: a 96 x 96 tile in the View panel, the three fields stacked beside it
    const tile = await b.rect('#orient');
    const cv = await b.rect('#navCanvas');
    const tileStyle = await E(`(() => {
      const t = document.getElementById('orient');
      const c = getComputedStyle(t);
      const probe = document.createElement('div');
      probe.style.background = 'var(--c-raise)';
      document.body.append(probe);
      const raise = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return { inPanel: !!t.closest('#viewPanel'), inStage: !!t.closest('#stage'), position: c.position, shadow: c.boxShadow, border: c.borderTopWidth, bg: c.backgroundColor, raise, radius: c.borderTopLeftRadius, pad: c.paddingTop + ' ' + c.paddingRight + ' ' + c.paddingBottom + ' ' + c.paddingLeft, blur: c.backdropFilter };
    })()`);
    ok(tile && near(tile.w, 96, 0.5) && near(tile.h, 96, 0.5) && cv && cv.w === 84 && cv.h === 84 && tileStyle.pad === '6px 6px 6px 6px',
      'B12 the cube tile is 96 x 96: padding 6 around an 84 x 84 canvas', 'tile ' + tile.w + 'x' + tile.h + ', canvas ' + cv.w + 'x' + cv.h + ', padding ' + tileStyle.pad);
    ok(tileStyle.bg === tileStyle.raise && tileStyle.radius === '10px' && tileStyle.position === 'static' && tileStyle.shadow === 'none' && tileStyle.border === '0px' && tileStyle.blur === 'none',
      'B12a it is a plain tile: the raised surface colour, radius 10, no float style (not positioned, no shadow, no border, no blur)', JSON.stringify(tileStyle));
    const panelBox = await b.rect('#viewPanel');
    ok(tileStyle.inPanel && !tileStyle.inStage && !(await E("!!document.querySelector('#stage #orient, #stage #navCanvas')")) && tile.x >= panelBox.x && tile.x + tile.w <= panelBox.x + panelBox.w,
      'B12b #orient and #navCanvas live inside #viewPanel, nothing of the cube is left on the stage', 'in panel ' + tileStyle.inPanel + ', in stage ' + tileStyle.inStage);
    const fieldsLeft = fx.x;
    ok(near(tile.x - panelBox.x, 16, 0.5) && near(fieldsLeft - (tile.x + tile.w), 12, 0.5) && near(tile.y, fx.y, 0.5) && near(tile.y + tile.h, fz.y + fz.h, 0.5) && near(fx.x + fx.w, panelBox.x + panelBox.w - 12, 1),
      'B12c two columns: the tile 16 px from the panel edge, 12 px to the fields; tile and the three fields are the same 96 px high; the fields end 12 px from the right edge',
      'tile left ' + Math.round(tile.x - panelBox.x) + ', gap ' + Math.round(fieldsLeft - (tile.x + tile.w)) + ', tops ' + Math.round(tile.y) + '/' + Math.round(fx.y) + ', bottoms ' + Math.round(tile.y + tile.h) + '/' + Math.round(fz.y + fz.h) + ', right gap ' + Math.round(panelBox.x + panelBox.w - (fx.x + fx.w)));
    const side = await b.rect('#side');
    ok(near(side.w, 304, 0.5), 'B12d the side panel is 304 px wide at 1440 px, as before (the cube did not widen it)', 'side ' + side.w);
    ok((await E("document.querySelectorAll('#orient input, #orient .scrub').length")) === 0 && (await E("document.getElementById('orient').getAttribute('aria-label') || document.getElementById('navCanvas').getAttribute('aria-label')")) === 'Orientation cube',
      'B13 there is no field inside the cube tile, and the canvas is named "Orientation cube"');
    await b.move(tile.x + tile.w / 2, tile.y + tile.h / 2);
    await b.sleep(900);
    ok((await E("(document.querySelector('.tip.is-on') || {}).textContent")) === 'Drag to turn. Click an axis to look down it.', 'B14 the tip on the cube reads "Drag to turn. Click an axis to look down it."', await E("(document.querySelector('.tip.is-on') || {}).textContent"));
    await b.move(700, 300);
  }

  // ======================= C. the layers list and the inspector =======================
  if (wanted('C')) {
    await open();
    const before = await names();
    ok(before.join() === 'Sky,Moon,Curtain,Stage floor,Lanterns,Palm,Birds,Title', 'C0 the list has the 8 layers, back to front', before.join());

    // drag "Title" (top row) down to sit between Palm and Lanterns
    const t = await rowPart('Title', '.lrow__name');
    const lant = await rowPart('Lanterns');
    const palm = await rowPart('Palm');
    const x = t.x + 40;
    await b.path([[x, t.cy], [x, t.cy + 8], [x, t.cy + 50], [x, palm.cy + 20], [x, lant.y + 3]], { pause: 24, hold: 80 });
    await b.sleep(120);
    const after = await names();
    ok(after.join() === 'Sky,Moon,Curtain,Stage floor,Lanterns,Title,Palm,Birds' || after.join() === 'Sky,Moon,Curtain,Stage floor,Title,Lanterns,Palm,Birds',
      'C1 dragging the Title row down reorders the deck', after.join());
    ok(await store('s.canUndo()') && !(await off('#topbar [data-act="undo"]')) && await off('#topbar [data-act="redo"]'), 'C2 the reorder is one undo step (Undo lit, Redo dim)');
    await b.clickOn('#topbar [data-act="undo"]');
    await b.sleep(80);
    ok((await names()).join() === before.join(), 'C3 Undo (the top-bar button) restores the order', (await names()).join());
    ok(!(await off('#topbar [data-act="redo"]')), 'C4 Redo is lit after the undo');
    await b.clickOn('#topbar [data-act="redo"]');
    await b.sleep(80);
    ok((await names()).join() === after.join(), 'C5 Redo puts it back', (await names()).join());
    await b.clickOn('#topbar [data-act="undo"]');
    await b.sleep(60);

    // select by click, the inspector follows
    const pn = await rowPart('Palm', '.lrow__name');
    await b.click(pn.cx, pn.cy);
    await b.sleep(80);
    const sel = await store('s.layer(s.state.selection) && s.layer(s.state.selection).name');
    ok(sel === 'Palm', 'C6 a click on a row selects that layer', 'selection ' + sel);
    ok((await E("document.querySelector('#inspector').textContent")).includes('Palm'), 'C7 the inspector shows it');

    // eye toggle
    const eye = await rowPart('Palm', '.lrow__eye');
    await b.click(eye.cx, eye.cy);
    await b.sleep(80);
    ok((await store("s.layer(s.state.selection).visible")) === false, 'C8 the eye button hides the layer');
    await b.click(eye.cx, eye.cy);
    await b.sleep(80);
    ok((await store("s.layer(s.state.selection).visible")) === true, 'C9 and shows it again');

    // inspector scrub on Position X: 36 -> 56, one undo step
    const px0 = await store('s.layer(s.state.selection).t.x');
    const f = await b.rect('#inspector .scrub');
    const sx = f.x + f.w - 30;
    await b.path([[sx, f.cy], [sx + 6, f.cy], [sx + 16, f.cy], [sx + 26, f.cy]], { pause: 16 });
    await b.sleep(80);
    const px1 = await store('s.layer(s.state.selection).t.x');
    ok(px1 === px0 + 20, 'C10 scrubbing Position X by 26 px (6 are the threshold) moves the layer +20 px', px0 + ' -> ' + px1);
    const undoBefore = await store('s.canUndo()');
    await b.clickOn('#topbar [data-act="undo"]');
    await b.sleep(60);
    const px2 = await store('s.layer(s.state.selection).t.x');
    ok(undoBefore && px2 === px0, 'C11 one Undo returns the whole scrub (live changes are not separate steps)', px1 + ' -> ' + px2);

    // typed value in the inspector
    await b.clickOn('#inspector .scrub .scrub__value');
    await b.sleep(80);
    await b.type('120');
    await b.key('Enter');
    await b.sleep(60);
    ok((await store('s.layer(s.state.selection).t.x')) === 120, 'C12 typing 120 in Position X sets it', 'x ' + (await store('s.layer(s.state.selection).t.x')));
    await b.clickOn('#topbar [data-act="undo"]');
    await b.sleep(60);
    ok((await store('s.layer(s.state.selection).t.x')) === px0, 'C13 and that is also one Undo step', 'x ' + (await store('s.layer(s.state.selection).t.x')));

    // rename by double click
    const nm = await rowPart('Lanterns', '.lrow__name');
    await b.click(nm.cx, nm.cy, { count: 2 });
    await b.sleep(120);
    ok(await E("!!document.querySelector('.lrow__rename') && document.activeElement === document.querySelector('.lrow__rename')"), 'C14 double-click on a name opens an input with the focus');
    await b.type('Paper lanterns');
    await b.key('Enter');
    await b.sleep(80);
    ok((await names()).includes('Paper lanterns') && !(await names()).includes('Lanterns'), 'C15 Enter renames the layer', (await names()).join());
    const pl = await rowPart('Paper lanterns', '.lrow__name');
    await b.click(pl.cx, pl.cy, { count: 2 });
    await b.sleep(120);
    await b.type('zzz');
    await b.key('Escape');
    await b.sleep(80);
    ok((await names()).includes('Paper lanterns') && !(await names()).includes('zzz'), 'C16 Esc leaves the name alone', (await names()).join());

    // lock: the inspector goes quiet
    const palmRow = await rowPart('Palm', '.lrow__name');
    await b.click(palmRow.cx, palmRow.cy);
    const lockBtn = await rowPart('Palm', '.lrow__lock');
    await b.click(lockBtn.cx, lockBtn.cy);
    await b.sleep(100);
    ok((await store('s.layer(s.state.selection).locked')) === true, 'C19 the lock button locks the layer');
    ok((await E("document.querySelector('#inspector').textContent")).includes('Locked. Unlock it in the layers list to edit.'), 'C20 the inspector says "Locked. Unlock it in the layers list to edit."');
    const lf = await b.rect('#inspector .scrub');
    const lx0 = await store('s.layer(s.state.selection).t.x');
    await b.path([[lf.x + lf.w - 30, lf.cy], [lf.x + lf.w - 24, lf.cy], [lf.x + lf.w - 4, lf.cy]], { pause: 16 });
    ok((await off('#inspector .scrub')) && (await store('s.layer(s.state.selection).t.x')) === lx0, 'C21 its fields are off and a drag on them changes nothing', 'x ' + lx0 + ' -> ' + (await store('s.layer(s.state.selection).t.x')));
    await b.click(lockBtn.cx, lockBtn.cy);
    await b.sleep(80);

    // keyboard in the list
    await b.click(palmRow.cx, palmRow.cy);
    await b.key('ArrowDown');
    ok((await store('s.layer(s.state.selection).name')) === 'Paper lanterns', 'C22 Down arrow in the list selects the next layer down (toward the back)', 'selected ' + (await store('s.layer(s.state.selection).name')));
    await b.key('Home');
    ok((await store('s.layer(s.state.selection).name')) === 'Title', 'C23 Home selects the front layer', 'selected ' + (await store('s.layer(s.state.selection).name')));
    await b.key('End');
    ok((await store('s.layer(s.state.selection).name')) === 'Sky', 'C24 End selects the back layer', 'selected ' + (await store('s.layer(s.state.selection).name')));
    await b.key('F2');
    await b.sleep(80);
    ok(await E("document.activeElement.classList.contains('lrow__rename')"), 'C25 F2 opens the rename input');
    await b.key('Escape');
    await b.key('Home');
    const n0 = (await names()).length;
    await b.key('Delete');
    await b.sleep(80);
    ok((await names()).length === n0 - 1 && !(await names()).includes('Title'), 'C26 Delete removes the selected layer', n0 + ' -> ' + (await names()).length + ' layers');
    await b.clickOn('#topbar [data-act="undo"]');
    await b.sleep(80);
    ok((await names()).length === n0 && (await names()).includes('Title'), 'C27 and one Undo brings it back');

    // alt-click on the eye solos the layer
    const eyeM = await rowPart('Moon', '.lrow__eye');
    await b.click(eyeM.cx, eyeM.cy, { alt: true });
    await b.sleep(80);
    ok((await store('s.layers().filter((l) => l.visible).map((l) => l.name).join()')) === 'Moon', 'C28 Alt + click on an eye shows only that layer', await store('s.layers().filter((l) => l.visible).map((l) => l.name).join()'));

    // context menu on a row
    const row = await rowPart('Curtain');
    await b.click(row.cx, row.cy, { button: 'right' });
    await b.sleep(120);
    const items = await E("[...document.querySelectorAll('#popRoot .menu__item .menu__label')].map((e) => e.textContent)");
    ok(items.length >= 5, 'C17 a right-click on a row opens the layer menu', items.join(' | '));
    await b.key('Escape');
    await b.sleep(60);
    ok(!(await E("!!document.querySelector('#popRoot .pop')")), 'C18 Esc closes it');
  }

  // ======================= D. menus and popovers =======================
  if (wanted('D')) {
    await open();
    await b.clickOn('#topbar [data-act="export"]');
    await b.sleep(120);
    ok(await E("!!document.querySelector('#popRoot .pop[role=\"menu\"]') && document.querySelector('[data-act=\"export\"]').getAttribute('aria-expanded') === 'true'"), 'D1 a click on Export opens the menu (aria-expanded true)');
    await b.key('Escape');
    await b.sleep(80);
    ok(!(await E("!!document.querySelector('#popRoot .pop')")) && (await E("document.activeElement && document.activeElement.dataset.act")) === 'export', 'D2 Esc closes it and the focus returns to the Export button', 'focus ' + (await E("document.activeElement && document.activeElement.dataset.act")));

    await b.clickOn('#topbar [data-act="export"]');
    await b.sleep(100);
    await b.key('ArrowDown');
    await b.key('ArrowDown');
    const focused = await E("document.activeElement.querySelector('.menu__label') && document.activeElement.querySelector('.menu__label').textContent");
    ok(focused === 'Flat picture as PNG', 'D3 Down, Down reaches the third item by keyboard', 'focused: ' + focused);
    await b.key('Enter');
    await b.sleep(120);
    const ef = await calls('exportFlat');
    ok(ef.length === 1, 'D4 Enter runs it: actions.exportFlat() was called once', JSON.stringify(ef));
    ok(await E("[...document.querySelectorAll('#toasts .toast')].some((t) => /Saved/.test(t.textContent))"), 'D5 and a "Saved ..." toast appears');

    await b.clickOn('#dock [data-act="views"]');
    await b.sleep(120);
    const vm = await b.eval("(() => { const p = document.querySelector('#popRoot .pop').getBoundingClientRect(); const d = document.getElementById('dock').getBoundingClientRect(); return { popBottom: p.bottom, dockTop: d.top }; })()");
    ok(vm.dockTop - vm.popBottom >= 6 && vm.dockTop - vm.popBottom <= 12, 'D6 the Views menu stands 6 to 12 px above the dock', 'gap ' + Math.round(vm.dockTop - vm.popBottom) + ' px');
    const side = await b.rect('#popRoot .menu__item:nth-of-type(3)');
    await b.click(side.cx, side.cy);
    await b.sleep(120);
    const vp = await calls('setViewPreset');
    ok(vp.length === 1 && vp[0].args[0] === 'right', 'D7 choosing "Side" calls actions.setViewPreset("right")', JSON.stringify(vp.map((c) => c.args)));

    await b.clickOn('#dock [data-act="options"]');
    await b.sleep(120);
    ok(await E("!!document.querySelector('#popRoot .pop--options')"), 'D8 the options popover opens');
    const names0 = await store('s.state.view.showLabels');
    const sw = await b.rect('#popRoot .opts__row:nth-of-type(4) [role="switch"]');
    await b.click(sw.cx, sw.cy);
    await b.sleep(80);
    ok(names0 === true && (await store('s.state.view.showLabels')) === false, 'D9 the Names switch turns the sheet names off', 'showLabels ' + names0 + ' -> ' + (await store('s.state.view.showLabels')));
    const lensBox = await b.rect('#popRoot .pop--options .slider');
    await b.click(lensBox.x + lensBox.w - 10, lensBox.cy);
    await b.sleep(80);
    ok((await store('s.state.view.fov')) >= 78, 'D10 the Lens slider goes wide at its right end', 'fov ' + (await store('s.state.view.fov')));
    await b.click(700, 300);                                 // outside: closes the popover (and selects whatever is there)
    await b.sleep(120);
    ok(!(await E("!!document.querySelector('#popRoot .pop')")), 'D11 a click outside closes the popover');

    await b.clickOn('#spendBtn');
    await b.sleep(250);
    const rowsN = await E("document.querySelectorAll('#popRoot .pop--log tbody tr').length");
    ok(rowsN > 0 && rowsN <= 20, 'D12 the spend button opens the call log', rowsN + ' rows');
    await b.key('Escape');

    // shell.openMenu(name): what main.js calls for the debug parameter menu=<name>
    const opened = {};
    for (const [name, sel] of [['export', '.pop--menu, #popRoot .menu'], ['views', '#popRoot .menu'], ['options', '#popRoot .pop--options'], ['log', '#popRoot .pop--log'], ['layer', '#popRoot .menu']]) {
      await open('select=5');
      const r = await E(`window.__ui.shell.openMenu(${JSON.stringify(name)})`);
      await b.sleep(200);
      opened[name] = r && (await E(`!!document.querySelector(${JSON.stringify('#popRoot .pop')})`));
      await b.key('Escape');
    }
    ok(Object.values(opened).every(Boolean), 'D13 shell.openMenu opens the export, views, options, log and layer menus', JSON.stringify(opened));
    await open('select=5');
    const again = await E("(() => { const a = window.__ui.shell.openMenu('export'); const b = window.__ui.shell.openMenu('export'); return [a, b, document.querySelectorAll('#popRoot .pop').length]; })()");
    ok(again[0] === true && again[1] === true && again[2] === 1, 'D14 asking twice leaves one menu open, not none', JSON.stringify(again));
    await b.key('Escape');
    ok((await E("window.__ui.shell.openMenu('nonsense')")) === false, 'D15 an unknown name returns false and opens nothing');
    await open('state=empty');
    ok((await E("window.__ui.shell.openMenu('export')")) === false && !(await E("!!document.querySelector('#popRoot .pop')")), 'D16 with no picture the Export menu (button off) is not opened');
  }

  // ======================= E. dialogs =======================
  if (wanted('E')) {
    await open();
    await b.clickOn('#topbar [data-act="generate"]');
    await b.sleep(200);
    ok(await E("!!document.querySelector('.modal__sheet') && document.body.classList.contains('has-modal')"), 'E1 the Generate button opens its dialog');
    ok((await E("document.activeElement.tagName")) === 'TEXTAREA', 'E2 the prompt box has the focus', 'focus ' + (await E("document.activeElement.tagName")));
    ok(await off('.modal [data-act="submit"]'), 'E3 Generate is disabled while the prompt is empty');
    await b.type('A lighthouse in a storm, ink on paper');
    await b.sleep(60);
    ok(!(await off('.modal [data-act="submit"]')), 'E4 typing enables it');

    let stayed = true;
    for (let i = 0; i < 16; i++) { await b.key('Tab'); if (!(await inside('.modal__sheet'))) stayed = false; }
    for (let i = 0; i < 6; i++) { await b.key('Tab', { shift: true }); if (!(await inside('.modal__sheet'))) stayed = false; }
    ok(stayed, 'E5 Tab and Shift+Tab (22 presses) never leave the dialog');

    // keys behind a modal must not reach the page
    await E("(() => { window.__keys = []; window.addEventListener('keydown', (e) => window.__keys.push(e.key)); return 1; })()");
    await b.clickOn('.modal__sheet .modal__head');          // moves the focus off the textarea, onto the sheet
    for (const k of ['1', 'f', 'Delete', 'ArrowLeft', 'o']) await b.key(k);
    ok((await E('window.__keys.length')) === 0, 'E6 keys pressed with a dialog open never reach window handlers', 'seen: ' + JSON.stringify(await E('window.__keys')));

    await b.key('Escape');
    await b.sleep(120);
    ok(!(await E("!!document.querySelector('.modal__sheet')")) && !(await E("document.body.classList.contains('has-modal')")), 'E7 Esc closes the dialog and clears has-modal');
    ok((await E("document.activeElement && document.activeElement.dataset.act")) === 'generate', 'E8 and the focus goes back to the Generate button', 'focus ' + (await E("document.activeElement && document.activeElement.dataset.act")));
    for (const k of ['1', 'f']) await b.key(k);
    ok((await E('window.__keys.length')) === 2, 'E9 control: the same keys DO reach window handlers once it is closed', 'seen: ' + JSON.stringify(await E('window.__keys')));

    // submit by Ctrl+Enter while it is running: no way out but waiting
    await b.clickOn('#topbar [data-act="generate"]');
    await b.sleep(200);
    await b.key('a', { ctrl: true });
    await b.type('A lighthouse');
    await b.key('Enter', { ctrl: true });
    await b.sleep(120);
    const g = await calls('generate');
    ok(g.length === 1, 'E10 Ctrl+Enter submits: actions.generate() called once', JSON.stringify(g.map((c) => c.args)));
    ok(await E("document.querySelector('.modal__close').hidden"), 'E11 while it runs the close cross is hidden');
    await b.key('Escape');
    await b.sleep(60);
    ok(await E("!!document.querySelector('.modal__sheet')"), 'E12 and Esc does not close a running call');
    await b.waitFor("!document.querySelector('.modal__sheet')", 8000);
    ok(true, 'E13 the dialog closes by itself when the call finishes');

    // backdrop click closes an idle dialog
    await b.clickOn('#topbar [data-act="help"]');
    await b.sleep(150);
    ok(await E("!!document.querySelector('.modal__sheet')"), 'E14 the ? button opens Shortcuts');
    await b.click(40, 500);
    await b.sleep(120);
    ok(!(await E("!!document.querySelector('.modal__sheet')")), 'E15 a click on the dimmed backdrop closes it');

    // split dialog: the cost line follows the parts list
    await b.clickOn('#topbar [data-act="split"]');
    await b.sleep(200);
    await b.clickOn('.modal [data-act="detect"]');
    await b.waitFor("document.querySelectorAll('.modal .part').length > 0", 6000);
    const n0 = await E("document.querySelectorAll('.modal .part').length");
    const money0 = await E("document.querySelector('.modal .note').textContent");
    await b.clickOn('.modal .part .part__remove');
    await b.sleep(150);
    ok(await E("document.activeElement.classList.contains('part__name')"), 'E16a after removing a row the focus moves to the part that took its place (not lost to the page)');
    const n1 = await E("document.querySelectorAll('.modal .part').length");
    const money1 = await E("document.querySelector('.modal .note').textContent");
    ok(n1 === n0 - 1 && money0 !== money1, 'E16 removing a part updates the count and the cost line', n0 + ' -> ' + n1 + ' parts; "' + money0.trim() + '" -> "' + money1.trim() + '"');
    await b.key('Escape');
    await b.sleep(100);

    // the focus can still fall to the page (a control that held it disappears): Esc and Tab must keep working
    await b.clickOn('#topbar [data-act="help"]');
    await b.sleep(150);
    await E("document.activeElement.blur()");
    await E("(() => { window.__keys = []; window.addEventListener('keydown', (e) => window.__keys.push(e.key)); return 1; })()");
    await b.key('Tab');
    ok(await inside('.modal__sheet'), 'E16b with the focus on the page body, Tab brings it back into the dialog');
    await E("document.activeElement.blur()");
    await b.key('1');
    ok((await E('window.__keys.length')) === 0, 'E16c and a key pressed there does not reach the page behind the dialog', 'seen: ' + JSON.stringify(await E('window.__keys')));
    await b.key('Escape');
    await b.sleep(120);
    ok(!(await E("!!document.querySelector('.modal__sheet')")), 'E16d Esc closes the dialog even then');

    // reorder two parts by their grips
    await b.clickOn('#topbar [data-act="split"]');
    await b.sleep(200);
    await b.clickOn('.modal [data-act="detect"]');
    await b.waitFor("document.querySelectorAll('.modal .part').length === 5", 6000);
    const order0 = await E("[...document.querySelectorAll('.modal .part__name')].map((i) => i.value)");
    const g1 = await b.rect('.modal .part:nth-child(1) .part__grip');
    const r3 = await b.rect('.modal .part:nth-child(3)');
    await b.path([[g1.cx, g1.cy], [g1.cx, g1.cy + 8], [g1.cx, g1.cy + 40], [g1.cx, r3.y + r3.h - 3]], { pause: 24, hold: 60 });
    await b.sleep(150);
    const order1 = await E("[...document.querySelectorAll('.modal .part__name')].map((i) => i.value)");
    ok(order0[0] === 'Title' && order1.join() === [order0[1], order0[2], order0[0], order0[3], order0[4]].join(), 'E17 dragging a part by its grip moves it down two places', order0.join() + ' -> ' + order1.join());

    // run it to the end: the dialog closes and a toast carries the cost
    await b.clickOn('.modal [data-act="submit"]');
    await b.sleep(300);
    const rowsRun = await E("[...document.querySelectorAll('.modal .prow')].map((r) => r.textContent.replace(/\\s+/g, ' ').trim())");
    ok(rowsRun.length === 6 && (/Cutting out/.test(rowsRun[0]) || /Done/.test(rowsRun[0])), 'E18 Split shows one row per part plus the background, the first one working', rowsRun.slice(0, 2).join(' | '));
    await b.waitFor("!document.querySelector('.modal__sheet')", 8000);
    const tmsg = await E("[...document.querySelectorAll('#toasts .toast__msg')].map((t) => t.textContent).join(' || ')");
    ok(/Split into 6 layers · \$0\.30/.test(tmsg), 'E19 when it finishes the dialog closes and a toast reads "Split into 6 layers · $0.30" (6 calls at the 1K price, $0.05)', tmsg);

    // Stop goes back to the form, with the parts as they were and no error to read
    await open('phase=progress');
    await b.clickOn('#topbar [data-act="split"]');
    await b.sleep(200);
    await b.clickOn('.modal [data-act="detect"]');
    await b.waitFor("document.querySelectorAll('.modal .part').length === 5", 6000);
    await b.clickOn('.modal [data-act="submit"]');
    await b.waitFor("document.querySelector('.modal [data-act=\"stop\"]')", 6000);
    await b.sleep(1500);
    ok(await E("document.querySelectorAll('.modal .prow').length === 6"), 'E20 a run that is still going shows the progress list with a Stop button');
    await b.clickOn('.modal [data-act="stop"]');
    await b.sleep(300);
    ok((await E("document.querySelectorAll('.modal .part').length")) === 5 && !(await E("!!document.querySelector('.modal .msg')")), 'E21 Stop returns to the form with the 5 parts and no error line', 'parts ' + (await E("document.querySelectorAll('.modal .part').length")));
    await b.key('Escape');
  }

  // ======================= F. tips, rename, busy, empty =======================
  if (wanted('F')) {
    await open();
    const fit = await b.rect('#dock [data-act="fit"]');
    await b.move(fit.cx, fit.cy);
    await b.sleep(150);
    const early = await E("!!document.querySelector('.tip.is-on')");
    await b.sleep(700);
    const tipText = await E("(document.querySelector('.tip.is-on') || {}).textContent");
    ok(!early && tipText === 'Fit to the stage (F)', 'F1 a tooltip waits (not shown at 150 ms) and then reads "Fit to the stage (F)"', 'at 850 ms: ' + tipText);
    const tr = await b.rect('.tip.is-on');
    const dr = await b.rect('#dock');
    ok(tr && tr.y + tr.h <= dr.y + 1 + 14 && tr.x >= 0, 'F2 the tooltip sits above the dock button and inside the window', 'tip ' + Math.round(tr.x) + ',' + Math.round(tr.y) + ' ' + Math.round(tr.w) + 'x' + Math.round(tr.h));
    await b.screenshot(join(here, 'S2-behaviour-tooltip.png'));
    await b.move(700, 300);
    await b.sleep(250);
    ok(!(await E("!!document.querySelector('.tip.is-on')")), 'F3 it is gone when the pointer leaves');
    await b.move(fit.cx, fit.cy);
    await b.sleep(700);
    await b.click(fit.cx, fit.cy);
    await b.sleep(150);
    ok(!(await E("!!document.querySelector('.tip.is-on')")), 'F4 a click hides the tooltip at once');
    ok((await calls('frame')).length === 1, 'F5 and the click ran actions.frame() (Fit)');

    // tool rail
    await b.clickOn('#toolRail [data-tool="move"]');
    ok((await store('s.state.tool')) === 'move' && (await E("document.querySelector('#toolRail [data-tool=\"move\"]').classList.contains('is-active')")), 'F6 a click on the Move tool sets tool = move and lights it');
    await b.key('ArrowDown');
    ok((await store('s.state.tool')) === 'rotate', 'F7 Down arrow on the rail moves to Rotate', 'tool ' + (await store('s.state.tool')));

    // rename the document
    await b.clickOn('.docname');
    await b.sleep(80);
    ok(await E("document.activeElement.classList.contains('docname__input') && document.activeElement.selectionStart === 0 && document.activeElement.selectionEnd === document.activeElement.value.length"), 'F8 a click on the name opens an input, all selected');
    await b.type('Night market');
    await b.key('Enter');
    await b.sleep(120);
    const rn = await calls('renameDoc');
    ok(rn.length === 1 && rn[0].args[0] === 'Night market' && (await E("document.querySelector('.docname').textContent")) === 'Night market', 'F9 Enter calls actions.renameDoc("Night market") and the bar shows it', JSON.stringify(rn.map((c) => c.args)));
    await b.clickOn('.docname');
    await b.sleep(80);
    await b.type('nope');
    await b.key('Escape');
    await b.sleep(100);
    ok((await calls('renameDoc')).length === 1 && (await E("document.querySelector('.docname').textContent")) === 'Night market', 'F10 Esc leaves the name alone (no second renameDoc call)');

    // busy: chip shows, the actions go quiet
    await store("s.setBusy({ label: 'Cutting out…', done: 2, total: 8 })");
    await b.sleep(150);
    const busyTxt = await E("document.getElementById('busy').textContent.replace(/\\s+/g, ' ').trim()");
    ok(/Cutting out/.test(busyTxt) && /2 of 8/.test(busyTxt), 'F11 the busy chip shows the label and "2 of 8"', busyTxt);
    const g0 = (await calls('showGenerate')).length;
    await b.clickOn('#topbar [data-act="generate"]');
    await b.sleep(150);
    ok((await calls('showGenerate')).length === g0 && !(await E("!!document.querySelector('.modal__sheet')")), 'F12 while busy a click on Generate does nothing');
    await store('s.setBusy(null)');
    await b.sleep(150);
    ok(!(await E("document.getElementById('busy').classList.contains('is-on')")), 'F13 the chip leaves when the call is over');

    // toasts: an ok toast leaves by itself, an error toast stays until it is closed
    await E("window.__ui.shell.toast('Saved test.png', { kind: 'ok' })");
    await E("window.__ui.shell.toast('The studio server is not answering. Start it with start-studio.bat.', { kind: 'error' })");
    await b.sleep(300);
    ok((await E("document.querySelectorAll('#toasts .toast').length")) === 2, 'F17 two toasts are on screen', 'count ' + (await E("document.querySelectorAll('#toasts .toast').length")));
    const t0 = Date.now();
    await b.waitFor("document.querySelectorAll('#toasts .toast').length === 1", 12000);
    const gone = Date.now() - t0 + 300;
    ok(gone >= 2500 && gone <= 8000, 'F18 the ok toast leaves by itself after a few seconds', 'about ' + (gone / 1000).toFixed(1) + ' s');
    await b.sleep(1500);
    ok((await E("document.querySelectorAll('#toasts .toast').length")) === 1, 'F19 the error toast is still there');
    await b.clickOn('#toasts .toast .toast__close');
    await b.sleep(250);
    ok((await E("document.querySelectorAll('#toasts .toast').length")) === 0, 'F20 its close cross removes it');

    // empty state
    await open('state=empty');
    ok((await E("document.getElementById('empty').textContent")).includes('Drop a picture or a layered SVG'), 'F14 the empty state shows its headline');
    ok((await E("['toolRail','dock'].every((id) => { const c = getComputedStyle(document.getElementById(id)); return c.visibility === 'hidden' && c.pointerEvents === 'none'; })")), 'F15 and the tool rail and the dock are hidden and take no clicks');
    // the cube and the three fields are in the View panel now: there they stay on screen, dimmed and inert
    const emptyView = await E(`(() => {
      const panel = document.getElementById('viewPanel');
      const body = panel.querySelector('.view-body');
      const cs = getComputedStyle(body);
      const hit = (el) => { const r = el.getBoundingClientRect(); const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!top && body.contains(top); };
      return {
        flag: panel.classList.contains('is-empty'), inert: body.inert === true, opacity: Number(cs.opacity), visible: cs.visibility,
        hits: [...body.querySelectorAll('#orient, .scrub')].map(hit), reset: document.querySelector('#viewPanel [data-act="straight"]').getAttribute('aria-disabled'),
        tabbable: [...body.querySelectorAll('.scrub')].map((e) => e.tabIndex),
      };
    })()`);
    ok(emptyView.flag && emptyView.inert && near(emptyView.opacity, 0.45, 0.02) && emptyView.visible === 'visible' && emptyView.hits.every((x) => !x) && emptyView.reset === 'true',
      'F15b with no picture the View block (cube tile and the X, Y, Z fields) is dimmed to 45 % and inert: nothing in it can be hit, the reset icon is off', JSON.stringify(emptyView));
    const cubeRect = await b.rect('#navCanvas');
    const rotBefore = JSON.stringify(await rot());
    await b.drag(cubeRect.cx, cubeRect.cy, cubeRect.cx + 30, cubeRect.cy + 10, { steps: 8 });
    await b.clickOn('#viewPanel .scrub:nth-child(1)');
    await b.sleep(120);
    ok(JSON.stringify(await rot()) === rotBefore && !(await E("!!document.querySelector('#viewPanel .scrub.is-editing')")) && !(await E("!!document.querySelector('#viewPanel .scrub__input')")),
      'F15c dragging the cube and clicking a field change nothing while the panel is inert (no turn, no edit box)', rotBefore + ' -> ' + JSON.stringify(await rot()));
    await b.clickOn('#empty .btn:nth-of-type(2)');
    await b.sleep(400);
    ok((await calls('loadDemo')).length === 1 && (await store('s.layers().length')) === 8, 'F16 "Load the demo" calls actions.loadDemo() and the 8 layers arrive', 'layers ' + (await store('s.layers().length')));
    const wokeUp = await E(`(() => { const p = document.getElementById('viewPanel'); const body = p.querySelector('.view-body'); return { flag: p.classList.contains('is-empty'), inert: body.inert, opacity: Number(getComputedStyle(body).opacity), reset: document.querySelector('#viewPanel [data-act="straight"]').getAttribute('aria-disabled') }; })()`);
    ok(!wokeUp.flag && !wokeUp.inert && near(wokeUp.opacity, 1, 0.02) && wokeUp.reset !== 'true',
      'F16b and when the picture arrives the View block comes back to full strength and takes input again', JSON.stringify(wokeUp));
  }

  // ======================= G. what floats over the picture =======================
  if (wanted('G')) {
    for (const [w, h, q] of [[1440, 900, ''], [1280, 720, '']]) {
      await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await open(q);
      const hit = await E(`(() => {
        const stage = document.getElementById('stage');
        const sr = stage.getBoundingClientRect();
        const seen = {};
        for (let y = sr.top + 1; y < sr.bottom; y += 4) for (let x = sr.left + 1; x < sr.right; x += 4) {
          for (const el of document.elementsFromPoint(x, y)) {
            let c = el;
            while (c && c.parentElement !== stage) c = c.parentElement;
            if (c && c.parentElement === stage && c.id !== 'stageMount' && c.id !== 'labels') seen[c.id] = (seen[c.id] || 0) + 1;
          }
        }
        return seen;
      })()`);
      const ids = Object.keys(hit).sort();
      ok(JSON.stringify(ids) === JSON.stringify(['dock', 'toolRail']), 'G ' + w + 'x' + h + ': only the tool rail and the dock can be hit over the picture (the cube is no longer a float)', JSON.stringify(hit));
      const rects = await E(`Object.fromEntries(['toolRail','dock','orient'].map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return [id, [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]]; }))`);
      console.log('     rects (left, top, w, h): ' + JSON.stringify(rects));
      out.push('     rects at ' + w + 'x' + h + ' (left, top, w, h): ' + JSON.stringify(rects));
      const st = await b.rect('#stage');
      ok(rects.orient[0] >= st.x + st.w - 1, 'G2 ' + w + 'x' + h + ': the cube tile lies wholly outside the stage, in the side panel', 'tile left ' + rects.orient[0] + ', stage right ' + Math.round(st.x + st.w));
    }

    // the side panel with a layer selected: the layers list must keep at least 4 whole rows above the inspector
    for (const [w, h, rowsNeeded] of [[1440, 900, 4], [1280, 720, 4]]) {
      await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
      await open('select=5');
      await b.sleep(300);
      const m = await listRows();
      ok(m.whole >= rowsNeeded, 'G3 ' + w + 'x' + h + ' with a layer selected: the layers list shows at least ' + rowsNeeded + ' whole rows above the inspector', describeRows(m));
    }

    // under 1040 px the side panel narrows to 264 px: the View block (tile 96 + 12 + fields) must still hold the widest angle values
    await b.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 700, deviceScaleFactor: 1, mobile: false });
    await open('select=5&rot=-179.9,-179.9,-179.9');
    await b.sleep(300);
    const narrowView = await E(`(() => {
      const side = document.getElementById('side').getBoundingClientRect();
      const tile = document.getElementById('orient').getBoundingClientRect();
      const fields = [...document.querySelectorAll('#viewPanel .view-fields .scrub')].map((f) => {
        const v = f.querySelector('.scrub__value');
        return { w: Math.round(f.getBoundingClientRect().width), text: v.textContent, clipped: v.scrollWidth > v.clientWidth + 0.5 };
      });
      return { side: Math.round(side.width), tile: Math.round(tile.width) + 'x' + Math.round(tile.height), fields };
    })()`);
    ok(narrowView.side === 264 && narrowView.tile === '96x96' && narrowView.fields.length === 3 && narrowView.fields.every((f) => !f.clipped && f.text.indexOf('179.9') >= 0),
      'G4 960x700 (side panel 264 px): the View block still holds the widest values (-179.9 degrees) with nothing clipped', JSON.stringify(narrowView));
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  }

  // ======================= H. dropping files from the desktop =======================
  if (wanted('H')) {
    await open();
    const file = join(here, 'S2-doc.png');
    const data = { items: [], files: [file], dragOperationsMask: 1 };
    const drag = (type, x, y, d = data) => b.send('Input.dispatchDragEvent', { type, x, y, data: d });
    await drag('dragEnter', 500, 400);
    await drag('dragOver', 510, 405);
    await b.sleep(60);
    const veil = await E("(() => { const v = document.getElementById('dropVeil'); const c = getComputedStyle(v, '::before'); return { on: v.classList.contains('is-on'), text: v.textContent, border: c.borderTopColor + ' ' + c.borderTopStyle }; })()");
    ok(veil.on && veil.text === 'Drop to open' && /255, 210, 63/.test(veil.border) && /dashed/.test(veil.border), 'H1 dragging a file over the stage shows the veil "Drop to open" with the yellow dashed outline', JSON.stringify(veil));
    await drag('drop', 510, 405);
    await b.sleep(200);
    const of = await calls('openFiles');
    ok(of.length === 1 && of[0].args[0][0] === 'S2-doc.png', 'H2 dropping it calls actions.openFiles([S2-doc.png])', JSON.stringify(of.map((c) => c.args)));
    ok(!(await E("document.getElementById('dropVeil').classList.contains('is-on')")), 'H3 and the veil goes away');

    await drag('dragEnter', 1290, 300);
    await drag('dragOver', 1290, 305);
    await b.sleep(60);
    ok((await E("document.getElementById('layersPanel').classList.contains('is-drop')")) && !(await E("document.getElementById('dropVeil').classList.contains('is-on')")), 'H4 over the layers panel the panel shows its drop hint instead of the veil');
    ok((await E("getComputedStyle(document.querySelector('.drop-hint')).display")) !== 'none' && (await E("document.querySelector('.drop-hint').textContent")) === 'Drop pictures here to add them as layers', 'H5 and the hint reads "Drop pictures here to add them as layers"');
    await drag('drop', 1290, 305);
    await b.sleep(200);
    ok((await calls('addLayerFiles')).length === 1 && (await calls('openFiles')).length === 1, 'H6 dropping there calls actions.addLayerFiles (and not openFiles again)');

    await drag('dragEnter', 500, 400, { items: [{ mimeType: 'text/plain', data: 'just text' }], dragOperationsMask: 1 });
    await drag('dragOver', 505, 405, { items: [{ mimeType: 'text/plain', data: 'just text' }], dragOperationsMask: 1 });
    await b.sleep(60);
    ok(!(await E("document.getElementById('dropVeil').classList.contains('is-on')")), 'H7 dragging plain text over the window shows no veil');
    await drag('dragCancel', 505, 405, { items: [{ mimeType: 'text/plain', data: 'just text' }], dragOperationsMask: 1 });

    const openedBefore = (await calls('openFiles')).length;
    await b.clickOn('#topbar [data-act="help"]');
    await b.sleep(150);
    await drag('dragEnter', 500, 400);
    await drag('dragOver', 510, 405);
    await b.sleep(60);
    const blockedVeil = await E("document.getElementById('dropVeil').classList.contains('is-on')");
    await drag('drop', 510, 405);
    await b.sleep(150);
    const openedAfter = (await calls('openFiles')).length;
    ok(!blockedVeil && openedAfter === openedBefore, 'H8 with a dialog open there is no veil and a drop opens nothing', 'veil ' + blockedVeil + ', openFiles calls ' + openedBefore + ' -> ' + openedAfter);
  }

  // ======================= I. the shell around S1's real stage (page param stage=real) =======================
  if (wanted('I')) {
    const REAL = 'stage=real';
    const dbg = () => E(`(() => {
      const d = window.__ui.stage.debugState();
      return { ready: d.ready, n: d.n, rot: d.rot, stretch: d.stretch, zoom: d.zoom, pan: d.pan, hover: d.hover, selection: d.selection, gizmo: d.gizmo, size: d.size,
        sheets: d.sheets.map((x) => ({ id: x.id, name: x.name, visible: x.visible, centre: x.centre, target: x.target })) };
    })()`);
    const range = (d, axis) => {
      const v = d.sheets.filter((x) => x.visible).map((x) => x.target[axis]);
      return Math.max(...v) - Math.min(...v);
    };
    const tagRect = (text) => E(`(() => { const t = [...document.querySelectorAll('#labels .sheet-tag')].find((e) => e.textContent === ${JSON.stringify(text)}); if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
    const tipOf = (rgb) => E(`(() => {
      const c = document.getElementById('navCanvas');
      const W = c.width, H = c.height;
      const d = c.getContext('2d').getImageData(0, 0, W, H).data;
      const want = ${JSON.stringify(rgb)};
      const hit = (x, y) => { const i = (y * W + x) * 4; return d[i + 3] > 200 && Math.abs(d[i] - want[0]) < 30 && Math.abs(d[i + 1] - want[1]) < 30 && Math.abs(d[i + 2] - want[2]) < 30; };
      let best = null;
      for (let y = 6; y < H - 6; y++) for (let x = 6; x < W - 6; x++) {
        let n = 0;
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (hit(x + dx, y + dy)) n++;
        if (!best || n > best.n) best = { n, x, y };
      }
      const r = c.getBoundingClientRect();
      return best && best.n > 20 ? { x: r.left + (best.x * r.width) / W, y: r.top + (best.y * r.height) / H, n: best.n } : null;
    })()`);

    await open(REAL);
    const d0 = await dbg();
    const cvs = await E(`(() => { const c = document.querySelector('#stageMount canvas'); const m = document.getElementById('stageMount').getBoundingClientRect(); const r = c.getBoundingClientRect(); return { canvas: Math.round(r.width) + 'x' + Math.round(r.height), mount: Math.round(m.width) + 'x' + Math.round(m.height) }; })()`);
    ok(d0.ready && d0.n === 7 && cvs.canvas === cvs.mount && (await E('window.__errors.length')) === 0,
      'I1 the real stage mounts in the shell\'s stageMount: its canvas fills it, 7 visible sheets, no page errors', JSON.stringify({ ...cvs, n: d0.n }));
    await b.screenshot(join(here, 'S2-real-doc.png'));

    const drawn = await E(`(() => { const c = document.getElementById('navCanvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return { n, w: c.width, h: c.height }; })()`);
    ok(drawn.n > 300 && drawn.w === 84 && drawn.h === 84, 'I2 the cube tile in the View panel shows the real axis widget, drawn into the 84 x 84 canvas', JSON.stringify(drawn));

    const tags = await E(`(() => { const st = document.getElementById('stage').getBoundingClientRect(); return [...document.querySelectorAll('#labels .sheet-tag')].map((t) => { const r = t.getBoundingClientRect(); const cs = getComputedStyle(t); return { text: t.textContent, shown: cs.visibility !== 'hidden' && Number(cs.opacity) > 0.05, font: cs.fontFamily.split(',')[0].replace(/"/g, ''), inside: r.left >= st.left - 1 && r.right <= st.right + 1 && r.top >= st.top - 1 && r.bottom <= st.bottom + 1 }; }); })()`);
    const shownTags = tags.filter((t) => t.shown);
    ok(tags.length === 7 && shownTags.length >= 5 && shownTags.every((t) => t.inside && t.font === 'Archivo'),
      'I3 the stage\'s name tags are buttons styled by the shell\'s CSS: Archivo, all inside the stage', tags.length + ' tags, ' + shownTags.length + ' shown: ' + shownTags.map((t) => t.text).join(', '));

    // turning the deck with the mouse
    const r0 = await rot();
    await b.drag(150, 130, 330, 190, { steps: 18 });
    await b.sleep(250);
    const r1 = await rot();
    const f1 = (await fieldTexts('#viewPanel')).map(Number);
    ok(Math.abs(r1.y - r0.y) > 5 && f1.every((t, i) => near(t, Math.round([r1.x, r1.y, r1.z][i]), 1)),
      'I4 a mouse drag on the stage turns the deck and the three angle fields follow', 'rot ' + JSON.stringify(r0) + ' -> ' + JSON.stringify(r1) + '; fields ' + f1.join(','));
    ok((await events('rot')).includes('stage'), 'I4b the stage reported it with source "stage"', [...new Set(await events('rot'))].join(','));

    // typing an angle turns the real deck, and nothing echoes back
    await b.clickOn('#viewPanel .scrub:nth-child(1) .scrub__value');
    await b.sleep(80);
    await b.type('25');
    await b.key('Enter');
    await b.sleep(250);
    const rA = await rot();
    const dA = await dbg();
    ok(rA.x === 25 && near(dA.rot.x, 25, 0.6) && near(dA.rot.y, rA.y, 0.6) && near(dA.rot.z, rA.z, 0.6) && (await fieldTexts('#viewPanel'))[0] === '25',
      'I5 typing X = 25 in the View panel turns the real deck to the same angles', 'store ' + JSON.stringify(rA) + ', stage ' + JSON.stringify(dA.rot));
    await b.sleep(400);
    ok(JSON.stringify(await rot()) === JSON.stringify(rA), 'I5b and the numbers stay put afterwards (no echo loop between panel and stage)', JSON.stringify(await rot()));

    await b.clickOn('#viewPanel [data-act="straight"]');
    await b.waitFor("(() => { const r = window.__ui.store.state.view.rot; return Math.abs(r.x) < 0.01 && Math.abs(r.y) < 0.01 && Math.abs(r.z) < 0.01; })()", 4000);
    ok(JSON.stringify(await fieldTexts('#viewPanel')) === JSON.stringify(['0', '0', '0']) && Math.abs((await dbg()).rot.y) < 0.1, 'I6 the "Straight on" reset icon takes the real stage to 0, 0, 0 and the fields read it', JSON.stringify(await fieldTexts('#viewPanel')));

    // the cube tile in the View panel: click an axis end, drag to orbit
    await b.sleep(350);                                    // the cube redraws on the next frame after the turn
    const tipY = await tipOf([111, 207, 90]);
    if (tipY) await b.click(tipY.x, tipY.y);
    await b.sleep(300);
    const rTop = await rot();
    ok(tipY && near(Math.abs(rTop.x), 90, 1.5), 'I7 a click on the +Y end of the cube (now in the View panel) looks down the Y axis (top view)', 'tip ' + JSON.stringify(tipY) + ', rot ' + JSON.stringify(rTop));
    await b.clickOn('#viewPanel [data-act="straight"]');
    await b.sleep(250);
    const chip = await b.rect('#navCanvas');
    const rc0 = await rot();
    await b.drag(chip.cx, chip.cy, chip.cx + 34, chip.cy + 10, { steps: 10 });
    await b.sleep(200);
    const rc1 = await rot();
    ok(Math.abs(rc1.y - rc0.y) > 3, 'I8 a drag on the cube turns the deck', JSON.stringify(rc0) + ' -> ' + JSON.stringify(rc1));
    const fAfter = (await fieldTexts('#viewPanel')).map(Number);
    ok(fAfter.every((t, i) => near(t, Math.round([rc1.x, rc1.y, rc1.z][i]), 1)), 'I8b and the three angle fields beside the cube follow that turn', 'rot ' + JSON.stringify(rc1) + '; fields ' + fAfter.join(','));

    // a drag that starts on a float must not reach the stage
    const dockR = await b.rect('#dock');
    const railR = await b.rect('#toolRail');
    const rb = await rot();
    await b.drag(dockR.x + 5, dockR.cy, dockR.x + 160, dockR.cy - 60, { steps: 12 });
    await b.sleep(150);
    const rb1 = await rot();
    await b.drag(railR.x + 2, railR.cy, railR.x + 150, railR.cy - 90, { steps: 12 });
    await b.sleep(150);
    const rb2 = await rot();
    ok(JSON.stringify(rb) === JSON.stringify(rb1) && JSON.stringify(rb1) === JSON.stringify(rb2),
      'I9 a drag that starts on the dock or on the tool rail does not turn the deck', JSON.stringify(rb) + ' -> ' + JSON.stringify(rb1) + ' -> ' + JSON.stringify(rb2));

    // selecting: by name tag, by clicking a sheet
    await b.clickOn('#viewPanel [data-act="straight"]');
    await b.sleep(250);
    const tg = await tagRect('Lanterns');
    if (tg) await b.click(tg.cx, tg.cy);
    await b.sleep(200);
    const selName = await store('s.state.selection ? s.layer(s.state.selection).name : null');
    const tagSel = await E(`(() => { const t = [...document.querySelectorAll('#labels .sheet-tag')].find((e) => e.textContent === 'Lanterns'); return t ? { cls: t.classList.contains('is-selected'), bg: getComputedStyle(t).backgroundColor } : null; })()`);
    ok(selName === 'Lanterns' && tagSel && tagSel.cls && tagSel.bg === 'rgb(255, 210, 63)' && (await E("document.querySelector('#inspector').textContent")).includes('Lanterns'),
      'I10 clicking a name tag on the stage selects the layer: tag turns yellow, row and inspector follow', 'selected ' + selName + ', tag ' + JSON.stringify(tagSel));
    await b.screenshot(join(here, 'S2-real-selected.png'));

    await store('(s.select(null), 1)');
    const titleId = await store("s.layers().find((l) => l.name === 'Title').id");
    const tp = await E(`(() => { const st = window.__ui.stage; const l = window.__ui.store.layer(${JSON.stringify(titleId)}); const p = st.layerPointToScreen(l.id, l.box.x + l.box.w / 2, l.box.y + l.box.h / 2); const c = document.querySelector('#stageMount canvas').getBoundingClientRect(); const x = c.left + p.x, y = c.top + p.y; const top = document.elementFromPoint(x, y); return { x, y, top: top ? top.tagName + (top.className ? '.' + String(top.className).split(' ')[0] : '') : null }; })()`);
    await b.click(tp.x, tp.y);
    await b.sleep(200);
    ok((await store('s.state.selection')) === titleId, 'I11 clicking a sheet on the stage (real picking) selects its layer', 'clicked ' + Math.round(tp.x) + ',' + Math.round(tp.y) + ' on ' + tp.top + ', selected ' + (await store('s.state.selection ? s.layer(s.state.selection).name : null')));

    // the tool rail drives the gizmo
    const gz = {};
    for (const t of ['move', 'rotate', 'scale', 'orbit']) {
      await b.clickOn('#toolRail [data-tool="' + t + '"]');
      await b.sleep(150);
      gz[t] = (await dbg()).gizmo;
    }
    ok(gz.move.visible && gz.move.mode === 'translate' && gz.rotate.mode === 'rotate' && gz.scale.mode === 'scale' && !gz.orbit.visible,
      'I12 the tool rail sets the stage gizmo: Move = translate, Rotate = rotate, Scale = scale, Turn = hidden', JSON.stringify(gz));

    // inspector -> stage, and layers list -> stage
    await b.clickOn('#toolRail [data-tool="orbit"]');
    const where = () => E(`(() => { const st = window.__ui.stage; const l = window.__ui.store.layer(${JSON.stringify(titleId)}); return st.layerPointToScreen(l.id, l.box.x + l.box.w / 2, l.box.y + l.box.h / 2); })()`);
    const c0 = await where();
    await b.clickOn('#inspector .scrub .scrub__value');
    await b.sleep(80);
    await b.type('150');
    await b.key('Enter');
    await b.sleep(250);
    const c1 = await where();
    ok((await store('s.layer(' + JSON.stringify(titleId) + ').t.x')) === 150 && c1.x - c0.x > 10, 'I13 typing Position X = 150 in the inspector moves the sheet on the real stage', 'screen x ' + c0.x.toFixed(1) + ' -> ' + c1.x.toFixed(1));
    await b.clickOn('#topbar [data-act="undo"]');
    await b.sleep(150);

    const lr = await rowPart('Lanterns');
    await b.move(lr.cx, lr.cy);
    await b.sleep(250);
    const lanternsId = await store("s.layers().find((l) => l.name === 'Lanterns').id");
    const hv = await dbg();
    const tagHover = await E(`(() => { const t = [...document.querySelectorAll('#labels .sheet-tag')].find((e) => e.textContent === 'Lanterns'); return t ? t.classList.contains('is-hover') : null; })()`);
    ok(hv.hover === lanternsId && tagHover === true, 'I14 hovering a row in the layers list lights the sheet\'s name tag on the stage', 'stage hover ' + (hv.hover === lanternsId) + ', tag ' + tagHover);
    await b.move(700, 150);

    const palm = await rowPart('Palm');
    await b.click(palm.cx, palm.cy);
    await b.key('Delete');
    await b.sleep(250);
    const dDel = await dbg();
    await b.clickOn('#topbar [data-act="undo"]');
    await b.sleep(250);
    const dUndo = await dbg();
    ok(dDel.n === 6 && dUndo.n === 7, 'I15 Delete in the list removes the sheet from the real stage, Undo brings it back', 'visible sheets ' + d0.n + ' -> ' + dDel.n + ' -> ' + dUndo.n);

    // zoom and fit
    await b.wheel(560, 480, -240);
    await b.sleep(250);
    const z1 = await store('s.state.view.zoom');
    await b.clickOn('#dock [data-act="fit"]');
    await b.sleep(300);
    ok(z1 > 1.05 && near(await store('s.state.view.zoom'), 1, 0.01), 'I16 the wheel zooms the real stage and the Fit button brings it back', 'zoom ' + z1.toFixed(2) + ' -> ' + (await store('s.state.view.zoom')).toFixed(2));

    // the one slider: fan, then side by side
    await b.clickOn('#dock .slider');
    await b.key('Home');
    for (let i = 0; i < 3; i++) await b.key('ArrowRight', { shift: true });
    await b.sleep(250);
    const s30 = await dbg();
    for (let i = 0; i < 3; i++) await b.key('ArrowRight', { shift: true });
    await b.sleep(250);
    const s60 = await dbg();
    await b.key('End');
    await b.sleep(250);
    const s100 = await dbg();
    ok(near(s30.stretch, 0.3, 1e-6) && range(s60, 2) > range(s30, 2) * 1.5 && range(s100, 0) > range(s60, 0) + 0.5 && range(s100, 2) < range(s60, 2),
      'I17 the one slider: to 60 % the deck pulls apart in depth, then the sheets slide out side by side',
      'depth range ' + [range(s30, 2), range(s60, 2), range(s100, 2)].map((v) => v.toFixed(2)).join(' / ') + ', width range ' + [range(s30, 0), range(s60, 0), range(s100, 0)].map((v) => v.toFixed(2)).join(' / ') + ' at 30 / 60 / 100 %');

    // pointer layering: over the picture only the rail and the dock take the pointer
    for (const [w, hgt] of [[1440, 900], [1280, 720]]) {
      await b.send('Emulation.setDeviceMetricsOverride', { width: w, height: hgt, deviceScaleFactor: 1, mobile: false });
      await open(REAL);
      const hit = await E(`(() => {
        const stage = document.getElementById('stage');
        const sr = stage.getBoundingClientRect();
        const seen = {};
        let canvasPts = 0, total = 0;
        for (let y = sr.top + 1; y < sr.bottom; y += 8) for (let x = sr.left + 1; x < sr.right; x += 8) {
          total++;
          const top = document.elementFromPoint(x, y);
          if (top && top.tagName === 'CANVAS' && top.closest('#stageMount')) canvasPts++;
          for (const el of document.elementsFromPoint(x, y)) {
            let c = el;
            while (c && c.parentElement !== stage) c = c.parentElement;
            if (c && c.parentElement === stage && c.id !== 'stageMount' && c.id !== 'labels') seen[c.id] = (seen[c.id] || 0) + 1;
          }
        }
        return { seen, canvasPts, total };
      })()`);
      ok(JSON.stringify(Object.keys(hit.seen).sort()) === JSON.stringify(['dock', 'toolRail']) && hit.canvasPts > hit.total * 0.8,
        'I18 ' + w + 'x' + hgt + ': over the real stage only the rail and the dock sit on top of the canvas; the canvas takes the pointer everywhere else', 'canvas on top at ' + hit.canvasPts + ' of ' + hit.total + ' points');
      await store("(s.select(s.layers().find((l) => l.name === 'Palm').id), 1)");
      await b.sleep(250);
      const rowsReal = await listRows();
      ok(rowsReal.whole >= 4, 'I18b ' + w + 'x' + hgt + ' real stage, a layer selected: the layers list shows at least 4 whole rows above the inspector', describeRows(rowsReal));
      if (w === 1280) await b.screenshot(join(here, 'S2-real-selected-1280.png'));
    }
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    // empty state, then a document arrives
    await open(REAL + '&state=empty');
    const e0 = await dbg();
    await b.clickOn('#empty [data-act="load-demo"]');
    await b.waitFor('window.__ui.stage.debugState().n > 0', 4000);
    ok(e0.n === 0 && (await dbg()).n === 7 && (await E('window.__errors.length')) === 0, 'I19 with no document the real stage draws nothing; "Load the demo" brings the deck in', 'sheets 0 -> ' + (await dbg()).n);

    await open(REAL + '&theme=dark&select=5&stretch=0.3');
    ok((await E("document.getElementById('stage').dataset.theme")) === 'dark' && (await E('window.__errors.length')) === 0, 'I20 the darkroom stage with the real deck loads without errors');
    await b.screenshot(join(here, 'S2-real-dark.png'));
  }

  // ======================= J. the picture size: one remembered choice, and the price shown is the price of the size sent =======================
  if (wanted('J')) {
    const SIZES = ['1K', '2K', '4K'];
    const PRICE = { '1K': 0.05, '2K': 0.07, '4K': 0.135 };      // pipeline.js PRICE, which the harness's estimate() copies
    const money = (n) => '$' + (Math.round(n * 10000) / 10000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const DIALOGS = {
      generate: { button: '#topbar [data-act="generate"]', calls: 1, sentence: /^One Nano Banana 3 call, about / },
      split: { button: '#topbar [data-act="split"]', calls: 6, sentence: /^6 calls, about / },
      rebuild: { button: '#topbar [data-act="rebuild"]', calls: 1, sentence: /^1 call, about / },
    };
    const stored = () => E("localStorage.getItem('nb3.size')");
    const sizeOn = () => E(`(() => { const on = document.querySelector('.modal [role="radiogroup"][aria-label="Size"] [aria-checked="true"]'); return on ? on.textContent : null; })()`);
    const noteText = () => E("(() => { const n = document.querySelector('.modal .dlg-info .note'); return n ? n.textContent.trim() : null; })()");
    const priceIn = (t) => { const m = /about (\$[\d,]+\.\d\d|under \$0\.01)\./.exec(t || ''); return m ? m[1] : null; };
    /** The sizes whose price for `n` calls reads exactly like this text: one size, or the line is not the price of any. */
    const sizesFor = (text, n) => SIZES.filter((s) => money(PRICE[s] * n) === priceIn(text));
    const pick = async (size) => {
      const p = await E(`(() => { const g = document.querySelector('.modal [role="radiogroup"][aria-label="Size"]'); const bt = g && [...g.querySelectorAll('[role="radio"]')].find((e) => e.textContent === ${JSON.stringify(size)}); if (!bt) return null; const r = bt.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
      await b.click(p.cx, p.cy);
      await b.sleep(100);
    };
    const showing = () => E("!!document.querySelector('.modal__sheet')");
    const openDialog = async (name) => {
      await b.clickOn(DIALOGS[name].button);
      await b.waitFor("!!document.querySelector('.modal__sheet')", 4000);
      await b.sleep(150);
    };
    const closeDialog = async () => {
      await b.key('Escape');
      await b.waitFor("!document.querySelector('.modal__sheet')", 3000);
      await b.sleep(100);
    };
    const detectFive = async () => {
      if (!(await E("document.querySelectorAll('.modal .part').length"))) {
        await b.clickOn('.modal [data-act="detect"]');
        await b.waitFor("document.querySelectorAll('.modal .part').length === 5", 6000);
      }
    };

    // ---- the matrix: every dialog x every size, through the real controls ----
    await open();
    let previous = '1K';
    for (const name of Object.keys(DIALOGS)) {
      const D = DIALOGS[name];
      for (const S of SIZES) {
        await openDialog(name);
        if (name === 'generate' && S === '1K') await b.type('A lighthouse in a storm, ink on paper');
        if (name === 'split') await detectFive();
        const openedOn = await sizeOn();
        await pick(S);
        const text = await noteText();
        const savedAs = await stored();
        const before = (await calls(name)).length;
        await b.clickOn('.modal [data-act="submit"]');
        await b.waitFor(`window.__ui.calls.filter((c) => c.name === '${name}').length === ${before + 1}`, 4000);
        const call = (await calls(name))[before];
        const sent = call.args[0].size;
        const derived = sizesFor(text, D.calls);
        ok(sent === S && derived.length === 1 && derived[0] === sent && D.sentence.test(text),
          'J1 ' + name + ' at ' + S + ': the action call carries size ' + S + ' and the price line is the price of exactly that size',
          'line "' + text + '"; call size ' + sent + '; sizes that price line fits: ' + derived.join('/') + '; expected ' + money(PRICE[S] * D.calls));
        // a click on the size that is already selected changes nothing, so nothing is stored for it: "nothing stored" reads as 1K
        ok(openedOn === previous && (savedAs === null ? '1K' : savedAs) === S,
          'J1b ' + name + ' at ' + S + ': the dialog opened on the size picked last time (' + previous + '), and the remembered size is now ' + S, 'opened on ' + openedOn + ', stored ' + savedAs);
        previous = S;
        if (name === 'rebuild') {
          await b.waitFor("!!document.querySelector('.modal [data-act=\"close\"]')", 5000);
          await b.clickOn('.modal [data-act="close"]');
          await b.waitFor("!document.querySelector('.modal__sheet')", 3000);
        } else {
          await b.waitFor("!document.querySelector('.modal__sheet')", 9000);
        }
        await b.sleep(120);
      }
    }

    // ---- the default, in all three ----
    await open();
    const seenDefault = {};
    for (const name of Object.keys(DIALOGS)) {
      await openDialog(name);
      if (name === 'split') await detectFive();
      seenDefault[name] = { size: await sizeOn(), line: await noteText() };
      await closeDialog();
    }
    ok(Object.values(seenDefault).every((d) => d.size === '1K'), 'J2 with nothing remembered all three dialogs open on 1K', JSON.stringify(seenDefault));
    ok(/^One Nano Banana 3 call, about \$0\.05\.$/.test(seenDefault.generate.line) && /^6 calls, about \$0\.30\.$/.test(seenDefault.split.line) && /^1 call, about \$0\.05\. The result opens as a new picture\.$/.test(seenDefault.rebuild.line),
      'J2b and their price lines read the 1K price ($0.05 a call)', JSON.stringify(Object.values(seenDefault).map((d) => d.line)));
    ok((await stored()) === null, 'J2c opening a dialog stores nothing (only a pick does)', String(await stored()));

    // ---- one pick is remembered by the next dialog, and across a reload ----
    await openDialog('generate');
    await pick('4K');
    await closeDialog();
    const afterPick = {};
    for (const name of ['split', 'rebuild']) {
      await openDialog(name);
      afterPick[name] = await sizeOn();
      if (name === 'rebuild') afterPick.rebuildLine = await noteText();
      await closeDialog();
    }
    ok(afterPick.split === '4K' && afterPick.rebuild === '4K' && /^1 call, about \$0\.14\./.test(afterPick.rebuildLine), 'J3 4K picked in Generate (and never submitted) is what Split and Rebuild open on', JSON.stringify(afterPick));
    ok((await stored()) === '4K', 'J3b it is stored under localStorage "nb3.size"', String(await stored()));
    await open('', { keepSize: true });
    await openDialog('generate');
    ok((await sizeOn()) === '4K', 'J3c after a reload of the page Generate still opens on 4K', 'size ' + (await sizeOn()));
    await closeDialog();

    // ---- read defensively: anything but 1K, 2K, 4K means 1K ----
    const bad = ['8K', '2k', '', ' 2K', '1k', 'null', '2K\n', '4k', 'x', '{"size":"4K"}', '4K '];
    const badRes = [];
    for (const v of bad) {
      await E(`(() => { localStorage.setItem('nb3.size', ${JSON.stringify(v)}); return 1; })()`);
      await openDialog('generate');
      badRes.push([v, await sizeOn()]);
      await closeDialog();
    }
    ok(badRes.every(([, s]) => s === '1K'), 'J4 a stored value that is not exactly 1K, 2K or 4K opens the dialog on 1K', JSON.stringify(badRes));
    await E("(() => { localStorage.setItem('nb3.size', '2K'); return 1; })()");
    await openDialog('generate');
    ok((await sizeOn()) === '2K' && /about \$0\.07\./.test(await noteText()), 'J4b control: a stored "2K" does open on 2K, priced $0.07', await sizeOn() + ' / ' + (await noteText()));
    await closeDialog();

    // ---- a storage that throws: the dialogs still open on 1K, and the pick still sets the price and the call together ----
    await open();
    await E("(() => { Storage.prototype.getItem = () => { throw new Error('storage blocked'); }; Storage.prototype.setItem = () => { throw new Error('storage blocked'); }; return 1; })()");
    const errorsBefore = await E('window.__errors.length');
    const blocked = {};
    await openDialog('generate');
    blocked.opened = await sizeOn();
    await b.type('A lighthouse');
    await pick('2K');
    blocked.line = await noteText();
    await b.clickOn('.modal [data-act="submit"]');
    await b.waitFor("window.__ui.calls.filter((c) => c.name === 'generate').length === 1", 4000);
    blocked.sent = (await calls('generate'))[0].args[0].size;
    await b.waitFor("!document.querySelector('.modal__sheet')", 4000);
    await openDialog('rebuild');
    blocked.reopened = await sizeOn();
    await closeDialog();
    ok(blocked.opened === '1K' && blocked.sent === '2K' && /about \$0\.07\./.test(blocked.line) && blocked.reopened === '1K' && (await E('window.__errors.length')) === errorsBefore,
      'J5 when the storage throws on every read and write: opens on 1K, a pick still prices and sends the same size (2K), the next dialog is back on 1K, no page error', JSON.stringify(blocked));

    // ---- the Rebuild dialog: the Size control sits with "Anything else?", and the price line is Split's sentence ----
    await open();
    await openDialog('rebuild');
    const rb = await E(`(() => {
      const col = document.querySelector('.modal .rebuild__fields');
      const labels = [...col.querySelectorAll(':scope > .field > .field__label')].map((e) => e.textContent);
      const seg = col.querySelector('[role="radiogroup"][aria-label="Size"]');
      const extra = col.querySelector('input.input').getBoundingClientRect();
      const segR = seg.getBoundingClientRect();
      return { labels, items: [...seg.querySelectorAll('[role="radio"]')].map((e) => e.textContent + ':' + e.getAttribute('aria-checked')), below: segR.top >= extra.bottom, sameLeft: Math.abs(segR.left - extra.left) < 1, note: (document.querySelector('.modal .dlg-info .note') || {}).textContent };
    })()`);
    ok(JSON.stringify(rb.labels) === JSON.stringify(['What changed', 'Anything else?', 'Size']) && JSON.stringify(rb.items) === JSON.stringify(['1K:true', '2K:false', '4K:false']) && rb.below && rb.sameLeft,
      'J6 Rebuild has a Size control (1K 2K 4K) right under "Anything else?", in the same column and left edge', JSON.stringify(rb));
    ok(rb.note === '1 call, about $0.05. The result opens as a new picture.', 'J6b and its price line follows Split\'s pattern: "1 call, about $0.05." then what happens to the result', rb.note);
    await closeDialog();

    // ---- while a call runs the Size control is locked, like the rest of the dialog ----
    await open('phase=progress');
    await openDialog('generate');
    await b.type('A lighthouse');
    await b.clickOn('.modal [data-act="submit"]');
    await b.sleep(200);
    const lockedG = await E(`document.querySelector('.modal [role="radiogroup"][aria-label="Size"]').getAttribute('aria-disabled')`);
    ok(lockedG === 'true', 'J7 while Generate runs its Size control is locked', 'aria-disabled ' + lockedG);
    await open('phase=progress');
    await openDialog('rebuild');
    await b.clickOn('.modal [data-act="submit"]');
    await b.sleep(200);
    const lockedR = await E(`document.querySelector('.modal [role="radiogroup"][aria-label="Size"]').getAttribute('aria-disabled')`);
    ok(lockedR === 'true' && (await E(`document.querySelector('.modal .rebuild__fields input.input').disabled || document.querySelector('.modal .rebuild__fields input.input').readOnly`)),
      'J7b and while Rebuild runs its Size control is locked with the rest of the form', 'aria-disabled ' + lockedR);
  }

  // ======================= K. the Key button and dialog, the Open menu and the samples (docs/KEY.md §6, docs/SAMPLES.md §2) =======================
  if (wanted('K')) {
    const GOOD = 'sk-or-v1-abcdefghijklmnopqrstuvwxyz0123456789';
    const primary = (sel) => E(`document.querySelector(${JSON.stringify(sel)}).classList.contains('btn--primary')`);
    const hasSheet = () => E("!!document.querySelector('.modal__sheet')");
    const sheetTitle = () => E("(document.querySelector('.modal__title') || {}).textContent");
    const bannerText = () => E("(() => { const m = document.querySelector('.modal .msg'); return m ? m.textContent.trim() : null; })()");
    const openKey = async () => {
      await b.clickOn('#topbar [data-act="key"]');
      await b.waitFor("!!document.querySelector('.modal__sheet')", 4000);
      await b.sleep(120);
    };
    const typeKey = async (text) => {
      await b.key('a', { ctrl: true });
      await b.type(text);
      await b.sleep(60);
    };

    await open('nokey=1');
    ok(await primary('#topbar [data-act="key"]'), 'K1 with no key anywhere the Key button is the primary (accent) button');
    const kr = await b.rect('#topbar [data-act="key"]');
    const sr = await b.rect('#topbar [data-act="spend"]');
    ok(kr && sr && kr.x + kr.w <= sr.x + 1 && (await E("document.querySelector('#topbar [data-act=\"key\"]').textContent.trim()")) === 'Key',
      'K2 the Key button (key icon and the word Key) sits left of the spend button', 'key right edge ' + (kr.x + kr.w).toFixed(1) + ', spend left ' + sr.x.toFixed(1));
    ok((await E("document.querySelector('#topbar [data-act=\"generate\"]').dataset.tip")) === 'Add your OpenRouter key first: the Key button in the top bar.'
      && (await E("document.querySelector('#topbar [data-act=\"split\"]').dataset.tip")) === 'Add your OpenRouter key first: the Key button in the top bar.',
    'K3 with no key the tip of Generate and Split is the new sentence');
    await b.screenshot(join(here, 'KEY-UI-topbar-nokey-1440.png'));

    await openKey();
    ok((await sheetTitle()) === 'OpenRouter key' && (await calls('showKey')).length === 1, 'K4 the Key button opens the dialog "OpenRouter key" through actions.showKey');
    ok((await E("document.activeElement && document.activeElement.type")) === 'password' && (await E("document.activeElement.getAttribute('aria-label')")) === 'Paste a key',
      'K5 the first focus is the password field "Paste a key"');
    const f = await E("(() => { const i = document.querySelector('.modal input.keyfield'); return { type: i.type, ac: i.autocomplete, sp: i.spellcheck, dir: i.dir }; })()");
    ok(f.type === 'password' && f.ac === 'off' && f.sp === false && f.dir === 'ltr', 'K6 the field is type=password, autocomplete off, no spellcheck, dir ltr', JSON.stringify(f));
    ok((await E("document.querySelector('.modal .dlg-intro').textContent")) === 'For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.'
      && !(await E("[...document.querySelectorAll('.modal .note')].some((n) => n.textContent.includes('.env'))")) && !(await E("document.body.textContent.includes('Saved key:')")),
    'K7 default (browser only, no stored key): the browser line only, no "Saved key", no .env line');
    ok((await off('.modal [data-act="save"]')) && (await off('.modal [data-act="check"]')), 'K8 Save and Check the key are off while the field is empty and no key is saved');
    ok((await E("document.querySelector('.modal .keycheck .note').textContent")) === 'Free: it asks OpenRouter about the key, it makes no picture.', 'K9 under Check the key: the free note');
    const lk = await E("(() => { const a = document.querySelector('.modal a.link'); return { href: a.href, t: a.target, rel: a.rel, text: a.textContent }; })()");
    ok(lk.href === 'https://openrouter.ai/keys' && lk.t === '_blank' && lk.rel === 'noopener' && lk.text === 'Get a key at openrouter.ai/keys', 'K10 the link to openrouter.ai/keys opens in a new tab with rel=noopener', JSON.stringify(lk));
    await b.screenshot(join(here, 'KEY-UI-dialog-empty.png'));

    await b.type('hunter2');
    await b.clickOn('.modal [data-act="show"]');
    await b.sleep(60);
    ok((await E("document.querySelector('.modal input.keyfield').type")) === 'text' && (await E("document.querySelector('.modal [data-act=\"show\"]').textContent")) === 'Hide', 'K11 Show turns the field into plain text');
    await b.clickOn('.modal [data-act="show"]');
    ok((await E("document.querySelector('.modal input.keyfield').type")) === 'password', 'K11b and Hide turns it back into a password field');

    await b.clickOn('.modal input.keyfield');
    await b.key('Enter');
    await b.sleep(250);
    const sv = await calls('saveKey');
    ok(sv.length === 1 && sv[0].args[0] === 'hunter2' && (await hasSheet()) && (await bannerText()) === 'That OpenRouter key does not look right. Paste it again.',
      'K12 Enter saves what was typed; a bad key shows its sentence in the dialog and does not close it', 'saveKey ' + JSON.stringify(sv.map((c) => c.args)) + ', banner ' + (await bannerText()));
    ok(await primary('#topbar [data-act="key"]'), 'K12b a refused key changed nothing: the Key button is still primary');

    await typeKey(GOOD);
    ok((await bannerText()) === null, 'K13 typing again clears the banner');
    await b.key('Enter');
    await b.sleep(400);
    const sv2 = await calls('saveKey');
    ok(sv2.length === 2 && sv2[1].args[0] === GOOD && !(await hasSheet()), 'K14 Enter with a good key: saveKey gets the typed value and the dialog closes', JSON.stringify(sv2[1] && sv2[1].args));
    ok(!(await primary('#topbar [data-act="key"]')) && (await store('s.state.caps.openrouter')) === true && (await store('s.state.caps.browserKey')) === true
      && !(await off('#topbar [data-act="generate"]')), 'K15 the caps update: Key button plain, Generate enabled');
    ok((await E("document.activeElement && document.activeElement.dataset.act")) === 'key', 'K15b the focus goes back to the Key button');

    // a good check, a limitless check, a failed check
    await open('nokey=1');
    await openKey();
    await typeKey(GOOD);
    await b.clickOn('.modal [data-act="check"]');
    await b.sleep(80);
    const mid = await E("(() => { const s = document.querySelector('.modal .status'); return s ? s.textContent.trim() : null; })()");
    await b.waitFor("!!document.querySelector('.modal .msg--ok')", 3000);
    const good = await bannerText();
    const ck = await calls('checkKey');
    ok(mid === 'Checking the key…' && good === 'Key works · My test key · $4.20 left' && ck.length === 1 && ck[0].args[0] === GOOD,
      'K16 Check the key: a busy line, then "Key works · label · $ left"; checkKey got the typed value', 'busy ' + mid + ', result ' + good);
    ok((await calls('saveKey')).length === 0 && (await hasSheet()), 'K16b a check stores nothing and leaves the dialog open');
    await b.screenshot(join(here, 'KEY-UI-dialog-check-ok.png'));
    await open('nokey=1&keycheck=nolimit');
    await openKey();
    await typeKey(GOOD);
    await b.clickOn('.modal [data-act="check"]');
    await b.waitFor("!!document.querySelector('.modal .msg--ok')", 3000);
    ok((await bannerText()) === 'Key works · My test key · no limit', 'K17 a key without a limit reads "no limit"', await bannerText());
    await open('nokey=1&keycheck=fail');
    await openKey();
    await typeKey(GOOD);
    await b.clickOn('.modal [data-act="check"]');
    await b.waitFor("!!document.querySelector('.modal .msg--error')", 3000);
    ok((await bannerText()) === 'OpenRouter refused this key.' && (await hasSheet()), 'K18 a failed check shows the error sentence in the dialog', await bannerText());
    await b.screenshot(join(here, 'KEY-UI-dialog-check-fail.png'));
    await b.key('Escape');
    await b.sleep(120);
    ok(!(await hasSheet()), 'K19 Escape closes the dialog');

    // a saved key, the forget button, no .env line any more (V0.1, decision 5), the browser line
    await open('haskey=1');
    ok(!(await primary('#topbar [data-act="key"]')), 'K20 with a key saved in the browser the Key button is plain');
    await b.screenshot(join(here, 'KEY-UI-topbar-key-1440.png'));
    await openKey();
    ok((await E("document.querySelector('.modal .keystored__text').textContent")) === 'Saved key: sk-or-v1-…a1b2' && (await E("!!document.querySelector('.modal [data-act=\"forget\"]')")),
      'K21 a stored key shows "Saved key: <masked>" and a Forget the key button', await E("document.querySelector('.modal .keystored__text').textContent"));
    ok(!(await off('.modal [data-act="check"]')), 'K21b Check the key works on the saved key with an empty field');
    await b.screenshot(join(here, 'KEY-UI-dialog-saved.png'));
    await b.clickOn('.modal [data-act="forget"]');
    await b.sleep(150);
    ok((await calls('forgetKey')).length === 1 && !(await E("!!document.querySelector('.modal .keystored')")) && await primary('#topbar [data-act="key"]') && (await hasSheet()),
      'K22 Forget the key calls actions.forgetKey; the masked line goes away; the Key button turns primary again');
    await open('haskey=1&envkey=1');
    await openKey();
    const k23 = await E("(() => ({ text: document.querySelector('.modal').textContent, notes: [...document.querySelectorAll('.modal .note')].map((n) => n.textContent) }))()");
    ok(!k23.text.includes('The studio server also has a key in .env. The key saved here is used first.')
      && JSON.stringify(k23.notes) === JSON.stringify(['Free: it asks OpenRouter about the key, it makes no picture.']),
    'K23 no .env line, also with envkey=1: the dialog holds no server .env sentence, and its one note is the free line', JSON.stringify(k23.notes));
    await open('direct=1&nokey=1');
    await openKey();
    ok((await E("document.querySelector('.modal .dlg-intro').textContent")) === 'For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.', 'K24 in no-server mode the intro says the key goes straight to openrouter.ai');

    // size: nothing leaves the window at 1280 x 720
    await open('haskey=1&envkey=1');
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await b.sleep(150);
    await openKey();
    await typeKey(GOOD);
    await b.clickOn('.modal [data-act="check"]');
    await b.waitFor("!!document.querySelector('.modal .msg--ok')", 3000);
    const box = await E(`(() => { const r = document.querySelector('.modal__sheet').getBoundingClientRect(); const out = [];
      for (const e of document.querySelectorAll('.modal__sheet *')) { const q = e.getBoundingClientRect(); if (q.width && (q.left < r.left - 0.5 || q.right > r.right + 0.5)) out.push(e.className || e.tagName); }
      return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, out, sw: document.querySelector('.modal__sheet').scrollWidth, cw: document.querySelector('.modal__sheet').clientWidth }; })()`);
    ok(box.l >= 0 && box.t >= 0 && box.r <= box.vw && box.b <= box.vh && box.out.length === 0 && box.sw <= box.cw, 'K25 at 1280 x 720 the dialog and everything in it stay inside the window and the sheet', JSON.stringify(box));
    await b.screenshot(join(here, 'KEY-UI-dialog-1280.png'));
    await b.key('Escape');
    await b.screenshot(join(here, 'KEY-UI-topbar-key-1280.png'));
    const tb = await E("(() => { const t = document.getElementById('topbar'); return { sw: t.scrollWidth, cw: t.clientWidth }; })()");
    ok(tb.sw <= tb.cw, 'K26 at 1280 x 720 the top bar (with Key and the Open chevron) does not overflow', JSON.stringify(tb));
    await b.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

    // the empty state
    await open('state=empty&nokey=1');
    ok(await E("(() => { const k = document.querySelector('#empty [data-act=\"key\"]'); return !!k && !k.hidden && k.textContent === 'Add your OpenRouter key' && k.offsetParent !== null; })()"),
      'K27 the empty state shows "Add your OpenRouter key" while no key is usable');
    await b.screenshot(join(here, 'KEY-UI-empty-nokey.png'));
    await b.clickOn('#empty [data-act="key"]');
    await b.sleep(150);
    ok((await sheetTitle()) === 'OpenRouter key', 'K28 and it opens the key dialog');
    await b.key('Escape');
    await open('state=empty');
    ok(await E("document.querySelector('#empty [data-act=\"key\"]').hidden === true || document.querySelector('#empty [data-act=\"key\"]').offsetParent === null"), 'K29 with a key the button is not shown');
    ok((await E("document.querySelector('#empty [data-act=\"generate\"]').dataset.tip")) === undefined || (await E("document.querySelector('#empty [data-act=\"generate\"]').dataset.tip")) === null, 'K29b and Generate a picture carries no key tip');

    // the Open control and the samples
    await open('state=empty');
    await b.clickOn('#topbar [data-act="open"]');
    await b.sleep(80);
    ok((await calls('openFilePicker')).length === 1, 'K30 the Open button still calls actions.openFilePicker');
    await b.clickOn('#topbar [data-act="open-menu"]');
    await b.sleep(150);
    const items = await E("[...document.querySelectorAll('#popRoot .pop [role=\"menuitem\"]')].map((e) => e.textContent.trim())");
    ok(items.length === 2 && items[0].startsWith('Open a file…') && items[1] === 'Samples…', 'K31 the Open chevron opens a menu: Open a file… and Samples…', JSON.stringify(items));
    await b.screenshot(join(here, 'KEY-UI-open-menu.png'));
    await E("[...document.querySelectorAll('#popRoot .pop [role=\"menuitem\"]')].find((e) => e.textContent.trim() === 'Samples…').click()");
    await b.waitFor("!!document.querySelector('.modal__sheet')", 3000);
    ok((await sheetTitle()) === 'Samples' && (await calls('showSamples')).length === 1, 'K32 Samples… opens the Samples dialog through actions.showSamples');
    await E("document.querySelector('.modal [data-sample=\"paper-theatre\"]').click()");
    await b.sleep(150);
    const os = await calls('openSample');
    ok(os.length === 1 && os[0].args[0] === 'paper-theatre' && !(await hasSheet()), 'K33 a card calls actions.openSample with its id and the dialog closes', JSON.stringify(os.map((c) => c.args)));
    await b.clickOn('#topbar [data-act="open-menu"]');
    await b.sleep(150);
    await E("[...document.querySelectorAll('#popRoot .pop [role=\"menuitem\"]')].find((e) => e.textContent.trim().startsWith('Open a file')).click()");
    await b.sleep(100);
    ok((await calls('openFilePicker')).length === 2, 'K34 Open a file… in the menu calls actions.openFilePicker');
    await open('state=empty');
    await b.clickOn('#empty [data-act="open-sample"]');
    await b.waitFor("!!document.querySelector('.modal__sheet')", 3000);
    ok((await sheetTitle()) === 'Samples', 'K35 the empty state button "Open a sample" opens the Samples dialog');
    await b.key('Escape');

    // FIX-A2 A8: while a job runs (busy chip), no sample can be opened from the menu, the dialog or the empty state
    await open('busy=1');
    await b.clickOn('#topbar [data-act="open-menu"]');
    await b.sleep(150);
    const sampleItem = "[...document.querySelectorAll('#popRoot .pop [role=\"menuitem\"]')].find((e) => e.textContent.trim() === 'Samples…')";
    ok(await E(sampleItem + ".getAttribute('aria-disabled') === 'true'"), 'K36 while busy the Open menu\'s "Samples…" item is disabled');
    await E(sampleItem + '.click()');
    await b.sleep(150);
    ok((await calls('showSamples')).length === 0 && !(await hasSheet()), 'K36b a click on the disabled "Samples…" opens nothing');
    await E('window.__ui.dialogs.samples.open()');
    await b.waitFor("!!document.querySelector('.modal__sheet')", 3000);
    const cardsOff = await E("[...document.querySelectorAll('.modal .samples__card')].map((c) => c.getAttribute('aria-disabled'))");
    ok(cardsOff.length === 2 && cardsOff.every((v) => v === 'true'), 'K37 while busy every card of the Samples dialog is disabled', JSON.stringify(cardsOff));
    await E("document.querySelector('.modal [data-sample=\"paper-theatre\"]').click()");
    await b.sleep(150);
    ok((await calls('openSample')).length === 0 && (await hasSheet()), 'K37b a click on a disabled card calls no action and keeps the dialog');
    await b.key('Escape');
    await open('state=empty&busy=1');
    ok(await off('#empty [data-act="open-sample"]'), 'K38 while busy the empty-state button "Open a sample" is disabled');
    await b.clickOn('#empty [data-act="open-sample"]');
    await b.sleep(150);
    ok((await calls('showSamples')).length === 0 && !(await hasSheet()), 'K38b a click on it opens nothing');
    await open('state=empty');
    ok(!(await off('#empty [data-act="open-sample"]')), 'K39 with no job running the button is enabled again');
  }

  // ======================= L. the inspector with its worst case in every field, and the read-only Rebuild list (PLAN.md features B and C3) =======================
  if (wanted('L')) {
    const viewport = (w, h2) => b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h2, deviceScaleFactor: 1, mobile: false });
    // ---- B: every field with its worst case: nothing is clipped and the unit never overlaps the number ----
    for (const [w, h2] of [[1440, 900], [1280, 720], [1040, 700], [900, 700]]) {
      await viewport(w, h2);
      await open('select=5');
      await store(`(s.updateLayer(s.state.selection, { t: { x: -9999, y: -9999, z: -9999, rx: -180, ry: -180, rz: -180, sx: 10, sy: 10, opacity: 1 } }, { label: 'Worst case' }), 1)`);
      await b.sleep(150);
      const m = await E(`(() => [...document.querySelectorAll('#inspector .irow .scrub')].map((f) => {
        const v = f.querySelector('.scrub__value'); const u = f.querySelector('.scrub__unit');
        const vr = v.getBoundingClientRect(); const ur = u ? u.getBoundingClientRect() : null;
        return { aria: f.getAttribute('aria-label'), text: v.textContent, fieldClip: f.scrollWidth > f.clientWidth, valueClip: v.scrollWidth > v.clientWidth, overlap: ur ? ur.left < vr.right - 0.01 && ur.right > vr.left : false, w: Math.round(f.getBoundingClientRect().width) };
      }))()`);
      const bad = m.filter((f) => f.fieldClip || f.valueClip || f.overlap);
      ok(m.length === 9 && bad.length === 0, 'L1 ' + w + 'x' + h2 + ' the inspector\'s nine fields at their worst case: scrollWidth <= clientWidth for each, and each unit\'s box is clear of its number\'s', bad.length ? 'BAD ' + JSON.stringify(bad) : m.map((f) => f.aria.replace('Position ', 'P').replace('Rotation ', 'R').replace('Scale ', 'S') + ' "' + f.text + '" ' + f.w + 'px').join('; '));
      const rows = await E(`(() => { const r = [...document.querySelectorAll('#inspector .irow')].map((e) => e.querySelector('.irow__label').textContent + ':' + e.querySelectorAll('.scrub').length); const el = document.getElementById('inspector'); return { r, over: el.scrollWidth > el.clientWidth }; })()`);
      ok(JSON.stringify(rows.r) === JSON.stringify(['Position:2', 'Depth:1', 'Rotation:3', 'Scale:2', 'Opacity:1']) && !rows.over, 'L2 ' + w + 'x' + h2 + ' the rows are Position (X, Y), Depth, Rotation, Scale, Opacity, and the inspector does not scroll sideways', JSON.stringify(rows));
      const stacked = await E(`(() => { const row = document.querySelector('#inspector .irow'); const l = row.querySelector('.irow__label').getBoundingClientRect(); const f = row.querySelector('.irow__fields').getBoundingClientRect(); return l.bottom <= f.top + 1; })()`);
      ok(stacked === (w < 1040), 'L3 ' + w + ' px wide: the row label sits ' + (w < 1040 ? 'above' : 'beside') + ' its fields', 'label above fields: ' + stacked);
      if (w === 1440 || w === 1040) await b.screenshot(join(here, 'U1-inspector-' + w + '.png'));
    }
    await viewport(1440, 900);

    // ---- C3: the Rebuild dialog's read-only list ----
    const hasSheet2 = () => E("!!document.querySelector('.modal__sheet')");
    await open('dialog=rebuild&sheet=3');
    await b.waitFor("!!document.querySelector('.modal .rebuild__preview img')", 5000);
    const r3 = await E(`(() => ({ rows: document.querySelectorAll('.modal .changes__row').length, empty: [...document.querySelectorAll('.modal .note')].find((n) => n.textContent.startsWith('Nothing has moved')).hidden, quiet: (document.querySelector('.modal .note--quiet') || {}).textContent, quietColor: getComputedStyle(document.querySelector('.modal .note--quiet')).color, text3: getComputedStyle(document.documentElement).getPropertyValue('--c-text-3').trim(), inField: document.querySelectorAll('.modal textarea').length }))()`);
    ok(r3.rows === 3 && r3.empty && r3.inField === 0, 'L4 three entries from actions.changeSheet() make three rows, the empty sentence is hidden, and there is no textarea', JSON.stringify(r3));
    ok(r3.quiet === 'Nano Banana 3 gets this picture and is told to keep every part where it is.', 'L5 under the list: "Nano Banana 3 gets this picture and is told to keep every part where it is."', JSON.stringify(r3.quiet));
    const focus0 = await E("(() => ({ tag: document.activeElement.tagName, cls: document.activeElement.className, inList: !!document.activeElement.closest('.changes') }))()");
    ok(focus0.tag === 'INPUT' && /\binput\b/.test(focus0.cls) && !focus0.inList, 'L6 the first focus of the Rebuild dialog is "Anything else?"', JSON.stringify(focus0));
    const rowCss = await E(`(() => { const n = document.querySelector('.modal .changes__name'); const w = document.querySelector('.modal .changes__what'); const cs = getComputedStyle(n); const ws = getComputedStyle(w); return { nameDir: n.getAttribute('dir'), nameWrap: cs.whiteSpace, nameOver: cs.textOverflow, whatDir: w.getAttribute('dir'), whatWrap: ws.whiteSpace, nameColor: cs.color, whatColor: ws.color }; })()`);
    ok(rowCss.nameDir === 'auto' && rowCss.nameWrap === 'nowrap' && rowCss.nameOver === 'ellipsis' && rowCss.whatWrap !== 'nowrap' && rowCss.nameColor !== rowCss.whatColor, 'L7 a row: the name is dir=auto, one line, ellipsis; what it says wraps, in a quieter colour', JSON.stringify(rowCss));
    // nothing in the list can be focused, tabbed to, clicked into or typed into
    const focusable = await E(`(() => { const list = document.querySelector('.modal .changes'); const sel = 'a[href],button,input,select,textarea,[contenteditable],[tabindex]'; const inner = [...list.querySelectorAll(sel)].filter((e) => e.tabIndex >= 0 || e.isContentEditable); return { inner: inner.length, tabIndex: list.tabIndex, editable: list.isContentEditable }; })()`);
    ok(focusable.inner === 0 && focusable.tabIndex < 0 && !focusable.editable, 'L8 nothing in the list is a field, a button, editable or in the tab order', JSON.stringify(focusable));
    const landed = [];
    for (let i = 0; i < 12; i++) {
      await b.key('Tab');
      landed.push(await E("(() => { const a = document.activeElement; return a.closest('.changes') ? 'LIST' : a.tagName + '.' + (a.dataset.act || a.className); })()"));
    }
    ok(!landed.includes('LIST'), 'L8b twelve Tab presses through the dialog never land in the list', landed.join(' > '));
    await b.clickOn('.modal .changes__row');
    await b.type('zzz');
    await b.key('Backspace');
    const afterClick = await E("(() => ({ inList: !!document.activeElement.closest('.changes'), text: document.querySelector('.modal .changes').textContent, extra: document.querySelector('.modal input.input').value }))()");
    ok(!afterClick.inList && !afterClick.text.includes('zzz') && afterClick.extra === 'zz', 'L8c a click on a row and typing put nothing in the list and take no focus (the text went to "Anything else?", which kept the focus)', JSON.stringify({ inList: afterClick.inList, extra: afterClick.extra }));
    await b.key('Backspace');
    await b.key('Backspace');
    // the call: no sheet, with extra, size and a signal
    await b.clickOn('.modal input.input');
    await b.type('make it evening');
    await b.clickOn('.modal [data-act="submit"]');
    await b.waitFor("window.__ui.calls.filter((c) => c.name === 'rebuild').length === 1", 4000);
    const arg = (await calls('rebuild'))[0].args[0];
    ok(!('sheet' in arg) && arg.extra === 'make it evening' && arg.size === '1K' && arg.signal === '[signal]' && JSON.stringify(Object.keys(arg).sort()) === '["extra","signal","size"]', 'L9 the mock actions.rebuild receives { extra, size, signal } and no sheet', JSON.stringify(arg));
    await b.waitFor("!!document.querySelector('.modal [data-act=\"close\"]')", 5000);

    // 9 entries at 1280x720: the list scrolls and nothing leaves the dialog
    await viewport(1280, 720);
    await open('dialog=rebuild&sheet=9');
    await b.waitFor("!!document.querySelector('.modal .rebuild__preview img')", 5000);
    await b.sleep(200);
    const r9 = await E(`(() => { const l = document.querySelector('.modal .changes'); const s = document.querySelector('.modal__sheet').getBoundingClientRect(); const lr = l.getBoundingClientRect(); const body = document.querySelector('.modal__body'); const foot = document.querySelector('.modal__footer').getBoundingClientRect(); return { rows: l.querySelectorAll('.changes__row').length, scrolls: l.scrollHeight > l.clientHeight, h: Math.round(lr.height), oy: getComputedStyle(l).overflowY, sheet: [Math.round(s.left), Math.round(s.top), Math.round(s.right), Math.round(s.bottom)], inWin: s.left >= 0 && s.top >= 0 && s.right <= innerWidth && s.bottom <= innerHeight, listInSheet: lr.left >= s.left && lr.right <= s.right && lr.top >= s.top && lr.bottom <= s.bottom, footInSheet: foot.bottom <= s.bottom + 0.5 && foot.top >= s.top, noSideScroll: l.scrollWidth <= l.clientWidth }; })()`);
    ok(r9.rows === 9 && r9.scrolls && r9.h <= 168 && r9.inWin && r9.listInSheet && r9.footInSheet && r9.noSideScroll, 'L10 nine entries at 1280x720: the list is at most 168 px tall and scrolls, and the list, the buttons and the dialog stay inside the window', JSON.stringify(r9));
    await b.screenshot(join(here, 'U1-rebuild-9.png'));
    await viewport(1440, 900);
    await open('dialog=rebuild&sheet=3&hebrew=1');
    await b.waitFor("!!document.querySelector('.modal .rebuild__preview img')", 5000);
    await b.sleep(150);
    const heb = await E(`(() => { const n = document.querySelectorAll('.modal .changes__name'); const cs = getComputedStyle(n[0]); const cl = getComputedStyle(n[1]); return { hebrew: n[0].textContent, dir: cs.direction, align: cs.textAlign, latin: cl.direction }; })()`);
    ok(heb.dir === 'rtl' && heb.latin === 'ltr', 'L11 a Hebrew layer name sits right to left, a Latin one left to right', JSON.stringify(heb));
    await b.screenshot(join(here, 'U1-rebuild-3.png'));
    await open('dialog=rebuild&sheet=0');
    await b.waitFor("!!document.querySelector('.modal .rebuild__preview img')", 5000);
    const r0 = await E(`(() => ({ rows: document.querySelectorAll('.modal .changes__row').length, listHidden: document.querySelector('.modal .changes').hidden, empty: [...document.querySelectorAll('.modal .note')].find((n) => n.textContent === 'Nothing has moved yet. Rebuild will only redraw the picture.').hidden, quiet: !!document.querySelector('.modal .note--quiet') }))()`);
    ok(r0.rows === 0 && r0.listHidden && r0.empty === false && r0.quiet, 'L12 an empty array shows "Nothing has moved yet. Rebuild will only redraw the picture." and no list', JSON.stringify(r0));
    const errs0 = await E('window.__errors.length');
    await open('dialog=rebuild&sheet=old');
    await b.waitFor("!!document.querySelector('.modal .rebuild__preview img')", 5000);
    const rOld = await E(`(() => ({ rows: document.querySelectorAll('.modal .changes__row').length, empty: [...document.querySelectorAll('.modal .note')].find((n) => n.textContent.startsWith('Nothing has moved')).hidden, errors: window.__errors.length }))()`);
    ok(rOld.rows === 0 && rOld.empty === false && rOld.errors === 0, 'L13 when actions.changeSheet() still answers the old string, the dialog shows the empty sentence and does not crash', JSON.stringify(rOld) + ' (before ' + errs0 + ')');
  }


  // ======================= M. U2: Stop in Generate and Rebuild, the way back, the Split dialog when something fails =======================
  if (wanted('M')) {
    const viewport = (w, h2) => b.send('Emulation.setDeviceMetricsOverride', { width: w, height: h2, deviceScaleFactor: 1, mobile: false });
    const modalText = (sel) => E(`(() => { const e = document.querySelector('.modal ${sel}'); return e ? e.textContent.replace(/\\s+/g, ' ').trim() : null; })()`);
    const has = (sel) => E(`!!document.querySelector(${JSON.stringify(sel)})`);
    const rows = () => E("[...document.querySelectorAll('.modal .prow')].map((r) => r.textContent.replace(/\\s+/g, ' ').trim())");
    const btns = () => E("[...document.querySelectorAll('.modal__footer .btn')].map((x) => x.textContent.trim())");
    const infoText = () => E("[...document.querySelectorAll('.modal__body .note, .modal__body .msg')].map((x) => x.textContent.replace(/\\s+/g, ' ').trim())");
    await viewport(1440, 900);
    // The mock's Generate and Rebuild finish by themselves after 700 and 600 ms; on a slow machine that is less than the
    // screenshot and the clicks below take, and the Stop button is gone before it is pressed. So the next run of the named
    // action is held until Stop aborts its signal, and only then handed to the mock; later runs get the plain mock again.
    const holdUntilStop = (name) => E(`(() => {
      const a = window.__ui.actions;
      const mock = a.${name};
      a.${name} = async (o) => {
        a.${name} = mock;
        await new Promise((r) => o.signal.addEventListener('abort', r, { once: true }));
        return mock(o);
      };
      return 1;
    })()`);

    // ---- F: Generate, Stop ----
    await open();
    await b.clickOn('#topbar [data-act="generate"]');
    await b.waitFor("!!document.querySelector('.modal textarea')", 4000);
    const PROMPT = 'A harbour at dusk with three boats';
    await E(`(() => { const t = document.querySelector('.modal textarea'); t.value = ${JSON.stringify(PROMPT)}; t.dispatchEvent(new Event('input', { bubbles: true })); return 1; })()`);
    await holdUntilStop('generate');
    await b.clickOn('.modal [data-act="submit"]');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"stop\"]')", 3000);
    ok((await btns()).join() === 'Stop' && (await E("document.querySelector('.modal textarea').disabled")), 'M1 Generate while running shows Stop in the footer (and no Cancel / Generate), the form is locked', (await btns()).join());
    await b.screenshot(join(here, 'U2-generate-running.png'));
    await b.clickOn('.modal [data-act="stop"]');
    await b.sleep(250);
    const gs = await E(`(() => ({ value: document.querySelector('.modal textarea').value, disabled: document.querySelector('.modal textarea').disabled, msg: !!document.querySelector('.modal .msg'), status: !!document.querySelector('.modal .status'), footer: [...document.querySelectorAll('.modal__footer .btn')].map((x) => x.textContent.trim()).join(), aspect: document.querySelector('.modal [aria-label="Shape"] [aria-checked="true"], .modal [aria-label="Shape"] .is-on') ? 1 : 0 }))()`);
    ok(gs.value === PROMPT && !gs.disabled && !gs.msg && !gs.status && gs.footer === 'Cancel,Generate', 'M2 Stop in Generate returns to the form: the typed prompt is still there, no error banner, the buttons are back', JSON.stringify(gs));
    ok((await E("window.__ui.calls.filter((c) => c.name === 'generate').length")) === 1 && (await E("window.__ui.store.state.spend")) === 0.42, 'M2b the stopped call was made once and nothing was added to the spend', 'spend ' + (await E('window.__ui.store.state.spend')));
    await b.clickOn('.modal [data-act="submit"]');
    await b.waitFor("!document.querySelector('.modal__sheet')", 4000);
    ok(true, 'M2c pressing Generate again after a Stop works and the dialog closes when it is done');
    await b.sleep(300);

    // ---- F: Rebuild, Stop ----
    await open();
    await b.clickOn('#topbar [data-act="rebuild"]');
    await b.waitFor("!!document.querySelector('.modal .rebuild__preview img')", 5000);
    await b.type('make it evening');
    await b.sleep(80);
    await holdUntilStop('rebuild');
    await b.clickOn('.modal [data-act="submit"]');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"stop\"]')", 3000);
    ok((await btns()).join() === 'Stop', 'M3 Rebuild while running shows Stop in the footer', (await btns()).join());
    await b.clickOn('.modal [data-act="stop"]');
    await b.sleep(250);
    const rs = await E(`(() => ({ extra: document.querySelector('.modal .input').value, msg: !!document.querySelector('.modal .msg'), footer: [...document.querySelectorAll('.modal__footer .btn')].map((x) => x.textContent.trim()).join(), disabled: document.querySelector('.modal .input').disabled, size: document.querySelector('.modal .seg [aria-checked="true"], .modal .seg .is-on') ? 1 : 0 }))()`);
    ok(rs.extra === 'make it evening' && !rs.msg && !rs.disabled && rs.footer === 'Cancel,Rebuild', 'M4 Stop in Rebuild returns to the form: "Anything else?" still holds what was typed, no error banner', JSON.stringify(rs));
    await b.key('Escape');

    // ---- G: the way back ----
    await open('previous=Paper theatre before');
    ok(await has('#topbar [data-act="bring-back"]') && !(await E("document.querySelector('#topbar [data-act=\"bring-back\"]').hidden")), 'M5 with caps.previous set the way-back button is in the top bar');
    const rn = await b.rect('#topbar [data-act="rename"]');
    const rb = await b.rect('#topbar [data-act="bring-back"]');
    const tipB = await E("document.querySelector('#topbar [data-act=\"bring-back\"]').dataset.tip");
    ok(rb && rn && rb.x >= rn.x + rn.w - 0.5 && rb.x - (rn.x + rn.w) < 12 && Math.abs(rb.cy - rn.cy) < 2 && tipB === 'Bring back "Paper theatre before"',
      'M6 it sits right after the document title (gap under 12 px, same line) and its tip is Bring back "<the previous picture\'s name>"', 'title right ' + (rn.x + rn.w).toFixed(1) + ', button left ' + rb.x.toFixed(1) + ', tip ' + tipB);
    await b.clickOn('#topbar [data-act="bring-back"]');
    await b.sleep(120);
    ok((await calls('bringBack')).length === 1, 'M7 a click calls actions.bringBack() once');
    await E("(() => { window.__ui.store.setCaps({ previous: null }); return 1; })()");
    await b.sleep(80);
    ok(await E("document.querySelector('#topbar [data-act=\"bring-back\"]').hidden"), 'M8 with caps.previous null the button is hidden');
    await E("(() => { window.__ui.store.setCaps({ previous: 'Another picture' }); return 1; })()");
    await b.sleep(80);
    ok(!(await E("document.querySelector('#topbar [data-act=\"bring-back\"]').hidden")), 'M9 and it shows again when caps.previous is a name again');
    await E("(() => { window.__ui.store.setCaps({ previous: '' }); return 1; })()");
    await b.sleep(80);
    ok(await E("document.querySelector('#topbar [data-act=\"bring-back\"]').hidden"), 'M9b an empty string hides it too');
    await open('state=empty&previous=Last one');
    const eb = await b.rect('#topbar [data-act="bring-back"]');
    ok(eb && eb.w > 0 && await E("!!document.querySelector('#empty') && !document.querySelector('#empty').hidden"), 'M10 in the empty state (no document) the button is shown too', JSON.stringify(eb));
    await b.screenshot(join(here, 'U2-topbar-empty-1440.png'));
    await open('state=empty');
    ok(await E("document.querySelector('#topbar [data-act=\"bring-back\"]').hidden"), 'M10b and in the empty state without caps.previous it is hidden');

    // ---- the top bar: nothing overflows with every control present ----
    const LONG = 'A very long document name that goes on and on about a harbour town at dusk with boats and lanterns and birds.nb3';
    const barState = () => E(`(() => {
      const bar = document.getElementById('topbar');
      const br = bar.getBoundingClientRect();
      const kids = [...bar.querySelectorAll('.brand, .docname, .docname__input, [data-act="bring-back"], [data-act="open"], [data-act="open-menu"], [data-act="generate"], [data-act="split"], [data-act="rebuild"], [data-act="export"], [data-act="undo"], [data-act="redo"], [data-act="key"], [data-act="spend"], [data-act="help"]')].filter((e) => !e.hidden && e.getClientRects().length);
      const rs = kids.map((e) => { const r = e.getBoundingClientRect(); return { n: e.dataset.act || e.className, l: r.left, r: r.right, t: r.top, b: r.bottom }; });
      const sorted = rs.slice().sort((a, c) => a.l - c.l);
      let overlap = null;
      for (let i = 1; i < sorted.length; i++) if (sorted[i].l < sorted[i - 1].r - 0.5 && !(sorted[i].n === 'open-menu' && sorted[i - 1].n === 'open')) overlap = sorted[i - 1].n + '/' + sorted[i].n;
      const clipped = kids.filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('docname')).map((e) => e.dataset.act);
      const dn = document.querySelector('.docname');
      return { count: kids.length, scrollW: bar.scrollWidth, clientW: bar.clientWidth, barRight: br.right, inside: rs.every((r) => r.l >= br.left - 0.5 && r.r <= br.right + 0.5 && r.t >= br.top - 0.5 && r.b <= br.bottom + 0.5), overlap, clipped, docW: Math.round(dn.getBoundingClientRect().width), docEllipsis: dn.scrollWidth > dn.clientWidth, docText: dn.textContent.length, barH: Math.round(br.height), centreSpread: Math.round((Math.max(...rs.map((r) => (r.t + r.b) / 2)) - Math.min(...rs.map((r) => (r.t + r.b) / 2))) * 10) / 10 };
    })()`);
    for (const [w, h2, query, name, label] of [
      [1440, 900, 'previous=Paper theatre before&haskey=1', null, '1440x900 with a key'],
      [1280, 720, 'previous=Paper theatre before&haskey=1', null, '1280x720 with a key'],
      [1280, 720, 'previous=Paper theatre before&nokey=1', null, '1280x720 without a key'],
      [1280, 720, 'previous=Paper theatre before&haskey=1', LONG, '1280x720 with a key and a long name'],
      [1280, 720, 'previous=Paper theatre before&nokey=1', LONG, '1280x720 without a key and a long name'],
      [1280, 720, 'previous=Paper theatre before&haskey=1&spend=123.45', LONG, '1280x720 with a key, a long name and a large spend'],
    ]) {
      await viewport(w, h2);
      await open(query);
      if (name) {
        await E(`(() => { window.__ui.store.state.doc.name = ${JSON.stringify(name)}; window.__ui.store.setCaps({}); return 1; })()`);
        await b.sleep(120);
      }
      const bs = await barState();
      ok(bs.count === 14 && bs.scrollW <= bs.clientW && bs.inside && !bs.overlap && bs.clipped.length === 0 && bs.centreSpread <= 4 && (!name || bs.docEllipsis),
        'M11 top bar at ' + label + ': all 14 controls present (brand, title, way back, Open + chevron, Generate, Split, Rebuild, Export, undo, redo, Key, spend, help), nothing overflows, overlaps or wraps' + (name ? ', the name is cut with an ellipsis' : ''), JSON.stringify(bs));
      const tag = w + (query.includes('nokey') ? '-nokey' : '') + (name ? '-long' : '') + (query.includes('123') ? '-spend' : '');
      await b.screenshot(join(here, 'U2-topbar-' + tag + '.png'));
    }
    // renaming with the long name: the input replaces the name without pushing the bar out
    await viewport(1280, 720);
    await open('previous=x&haskey=1');
    await E(`(() => { window.__ui.store.state.doc.name = ${JSON.stringify(LONG)}; window.__ui.store.setCaps({}); return 1; })()`);
    await b.clickOn('#topbar [data-act="rename"]');
    await b.sleep(100);
    const rbar = await E("(() => { const bar = document.getElementById('topbar'); return { scroll: bar.scrollWidth, client: bar.clientWidth, input: !!document.querySelector('.docname__input') }; })()");
    ok(rbar.input && rbar.scroll <= rbar.client, 'M12 renaming the long name at 1280x720 does not push the bar out', JSON.stringify(rbar));
    await b.key('Escape');
    await viewport(1440, 900);

    // ---- I + H3: the Split dialog when something fails ----
    const openSplit = async (query) => {
      await open(query);
      await b.clickOn('#topbar [data-act="split"]');
      await b.sleep(200);
      await b.clickOn('.modal [data-act="detect"]');
      await b.waitFor("document.querySelectorAll('.modal .part').length === 5", 6000);
      await b.clickOn('.modal [data-act="submit"]');
    };
    const rowState = (i) => E(`(() => { const r = document.querySelectorAll('.modal .prow')[${i}]; return r ? r.querySelector('.prow__state').textContent : null; })()`);
    const states = () => E("[...document.querySelectorAll('.modal .prow')].map((r) => r.querySelector('.prow__state').textContent)");

    // partial: the second part fails
    await openSplit('phase=partial');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry-failed\"]')", 9000);
    ok((await states()).join() === 'Done,Failed,Done,Done,Done,Done', 'M13 a part that failed reads Failed, the others Done, the list stays', (await states()).join());
    ok((await rows())[1].includes('The picture came back without a cut-out.'), 'M13b the failed row carries its reason');
    const pi = await infoText();
    ok(pi.includes('Failed parts are missing from the layers until they are cut out.') && pi.includes('1 call, about $0.05.') && !pi.some((t) => /finished parts were kept/.test(t)),
      'M14 under the list: the note about failed parts and the price line for exactly 1 piece; no "finished parts" banner', JSON.stringify(pi));
    ok((await btns()).join() === 'Close,Try the failed parts again' && (await E("document.querySelector('.modal [data-act=\"retry-failed\"]').classList.contains('btn--primary')")), 'M15 buttons are Close and the primary "Try the failed parts again"', (await btns()).join());
    const ptoast = await E("[...document.querySelectorAll('#toasts .toast__msg')].map((t) => t.textContent).join(' || ')");
    ok(/Split into 5 layers · \$0\.30 · 1 failed/.test(ptoast), 'M16 the toast of a partial result reads "Split into 5 layers · $0.30 · 1 failed" (6 calls were made and billed)', ptoast);
    await b.screenshot(join(here, 'U2-split-partial.png'));
    // retry: progress on that row, Stop, then the dialog closes
    await b.clickOn('.modal [data-act="retry-failed"]');
    await b.sleep(150);
    const rr = await states();
    ok(rr[1] === 'Cutting out…' && rr[0] === 'Done' && (await btns()).join() === 'Stop' && (await modalText('.status')) === 'Cutting out 0 of 1…', 'M17 retry: only the failed row works, the others stay Done, the footer holds Stop, the status reads "Cutting out 0 of 1…"', rr.join() + ' | ' + (await modalText('.status')));
    await b.screenshot(join(here, 'U2-split-retry-running.png'));
    await b.waitFor("!document.querySelector('.modal__sheet')", 5000);
    const rcalls = await calls('splitRetry');
    ok(rcalls.length === 1, 'M18 when the retry made everything the dialog closes (splitRetry called once)', 'calls ' + rcalls.length);
    ok(/Added 1 layer · \$0\.05/.test(await E("[...document.querySelectorAll('#toasts .toast__msg')].map((t) => t.textContent).join(' || ')")), 'M18b and a toast "Added 1 layer · $0.05" says what the retry did');

    // retry that fails again: partial state again, can be pressed again
    await openSplit('phase=partial&retry=again');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry-failed\"]')", 9000);
    await b.clickOn('.modal [data-act="retry-failed"]');
    await b.sleep(1200);
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry-failed\"]')", 5000);
    ok((await states()).join() === 'Done,Failed,Done,Done,Done,Done' && (await infoText()).includes('1 call, about $0.05.'), 'M19 a retry that fails again returns to the partial state with the same button and price', (await states()).join());
    await b.clickOn('.modal [data-act="retry-failed"]');
    await b.waitFor("!document.querySelector('.modal__sheet')", 5000);
    ok((await calls('splitRetry')).length === 2, 'M20 pressed a second time it asks again and the dialog closes when nothing is left (2 calls)');

    // Stop during a retry
    await openSplit('phase=partial&retry=slow');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry-failed\"]')", 9000);
    await b.clickOn('.modal [data-act="retry-failed"]');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"stop\"]')", 3000);
    await b.sleep(150);
    await b.clickOn('.modal [data-act="stop"]');
    await b.sleep(300);
    ok((await states()).join() === 'Done,Failed,Done,Done,Done,Done' && (await btns()).join() === 'Close,Try the failed parts again' && !(await has('.modal .msg')), 'M21 Stop during a retry returns to the partial state, rows as before, no error', (await states()).join() + ' | ' + (await btns()).join());
    await b.key('Escape');

    // nothing to try again
    await openSplit('phase=partial&retry=nothing');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry-failed\"]')", 9000);
    await b.clickOn('.modal [data-act="retry-failed"]');
    await b.sleep(300);
    ok((await infoText()).includes('Nothing to try again.') && (await btns()).join() === 'Close', 'M22 "Nothing to try again." shows as a banner and only Close is left', (await infoText()).join(' | ') + ' | ' + (await btns()).join());
    await b.key('Escape');

    // B1: two parts typed with the same name, one fails: exactly that row reads Failed, and the retry asks for exactly one piece
    await open('phase=partial&retry=slow');
    await b.clickOn('#topbar [data-act="split"]');
    await b.sleep(200);
    await b.clickOn('.modal [data-act="detect"]');
    await b.waitFor("document.querySelectorAll('.modal .part').length === 5", 6000);
    await E(`(() => { const n = document.querySelectorAll('.modal .part__name'); n[1].value = n[0].value; n[1].dispatchEvent(new Event('input', { bubbles: true })); return n[0].value + '|' + n[1].value; })()`);
    await b.clickOn('.modal [data-act="submit"]');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry-failed\"]')", 9000);
    ok((await states()).join() === 'Done,Failed,Done,Done,Done,Done', 'M16b two parts with the same name, the second fails: exactly one row reads Failed (the second), the twin stays Done', (await states()).join());
    ok((await infoText()).some((t) => t.includes('1 call, about $0.05.')), 'M16c the price line is for exactly 1 piece', JSON.stringify(await infoText()));
    await b.clickOn('.modal [data-act="retry-failed"]');
    await b.sleep(900);
    ok((await states()).join() === 'Done,Cutting out…,Done,Done,Done,Done' && (await modalText('.status')) === 'Cutting out 0 of 1…', 'M16d the retry works on exactly one row (the failed second one) and counts "Cutting out 0 of 1…", not two', (await states()).join() + ' | ' + (await modalText('.status')));
    await b.key('Escape');

    // stopped by a fatal error
    await openSplit('phase=stopfatal');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry-failed\"]')", 9000);
    ok((await states()).join() === 'Done,Done,Stopped,Stopped,Stopped,Stopped', 'M23 a run stopped by the service: finished parts Done, the rest Stopped', (await states()).join());
    const sp = await infoText();
    ok(sp.includes('OpenRouter says the credits are used up. The finished parts were kept.') && sp.includes('4 calls, about $0.20.'), 'M24 the banner is the service sentence followed by "The finished parts were kept."; the price line counts the 4 pieces left', JSON.stringify(sp));
    ok((await btns()).join() === 'Close,Try the failed parts again', 'M24b buttons are Close and "Try the failed parts again"');
    const col = await E(`(() => { const r = document.querySelectorAll('.modal .prow'); return [getComputedStyle(r[2].querySelector('.prow__state')).color, getComputedStyle(r[0].querySelector('.prow__state')).color, getComputedStyle(r[2].querySelector('.prow__name')).color, r[2].classList.contains('is-stopped')]; })()`);
    ok(col[3] === true && col[0] !== 'rgb(224, 82, 82)', 'M25 the Stopped state is grey, not the red of Failed', JSON.stringify(col));
    await b.screenshot(join(here, 'U2-split-stopped.png'));
    await b.key('Escape');

    // nothing made at all: the old banner with Close and Try again
    await openSplit('phase=error');
    await b.waitFor("!!document.querySelector('.modal [data-act=\"retry\"]')", 6000);
    ok((await btns()).join() === 'Close,Try again' && (await has('.modal .msg')), 'M26 when split rejects the banner with Close and Try again stays as it was', (await btns()).join());
    await b.key('Escape');
  }

  // ======================= N. FIX-C: huge typed numbers, a very long layer name =======================
  if (wanted('N')) {
    const HUGE = '9'.repeat(400);
    const typeInto = async (sel, text) => {
      await b.clickOn(sel);
      await b.sleep(80);
      await b.type(text);
      await b.key('Enter');
      await b.sleep(120);
    };
    // C1 (QA-A 1): the three View fields
    for (const [i, axis] of [[1, 'x'], [2, 'y'], [3, 'z']]) {
      await open('select=5');
      const fBefore = (await fieldTexts('#viewPanel'))[i - 1];
      const vBefore = await store('s.state.view.rot.' + axis);
      await typeInto('#viewPanel .scrub:nth-child(' + i + ') .scrub__value', HUGE);
      const fAfter = (await fieldTexts('#viewPanel'))[i - 1];
      const vAfter = await store('s.state.view.rot.' + axis);
      ok(fAfter === fBefore && vAfter === vBefore && Number.isFinite(vAfter) && !/NaN|Infinity/.test(fAfter),
        'N1' + axis + ' View ' + axis.toUpperCase() + ': 9 x 400 and Enter is refused; the field and the store keep their number',
        'field ' + fBefore + ' -> ' + fAfter + ', store ' + vBefore + ' -> ' + vAfter);
    }
    // C1 (QA-A 2): Inspector Position X, and nothing written, so the undo stack did not grow
    await open('select=5');
    const ix0 = await store('s.layer(s.state.selection).t.x');
    const ifield0 = (await fieldTexts('#inspector'))[0];
    const undo0 = await store('s.canUndo()');
    await typeInto('#inspector .scrub .scrub__value', HUGE);
    const ix1 = await store('s.layer(s.state.selection).t.x');
    const ifield1 = (await fieldTexts('#inspector'))[0];
    const undo1 = await store('s.canUndo()');
    ok(ifield1 === ifield0 && ix1 === ix0 && Number.isFinite(ix1) && undo1 === undo0 && undo0 === false,
      'N1p Inspector Position X: 9 x 400 and Enter is refused; field, store and undo stack unchanged',
      'field ' + ifield0 + ' -> ' + ifield1 + ', t.x ' + ix0 + ' -> ' + ix1 + ', canUndo ' + undo0 + ' -> ' + undo1);

    // C3 (QA-A 4): a 100000-character layer name leaves the stage tag one short line
    await open('stage=real&select=5');
    await b.sleep(800);
    const ids = await store('s.layers().map((l) => l.id)');
    const tagBox = (id) => E(`(() => { const t = document.querySelector('#labels .sheet-tag[data-id="${id}"]'); if (!t) return null; const r = t.getBoundingClientRect(); return { w: r.width, h: r.height, title: t.title, len: t.textContent.length }; })()`);
    const one = await tagBox(ids[0]);
    const LONG = 'W'.repeat(100000);
    await E(`(() => { const s = window.__ui.store; s.updateLayer(${JSON.stringify(ids[1])}, { name: ${JSON.stringify(LONG)} }); return 1; })()`);
    await b.sleep(400);
    const long = await tagBox(ids[1]);
    ok(long && one && long.len === 100000 && long.w <= 240 && long.h <= one.h + 1 && long.title === LONG,
      'N3 a 100000-character name: the stage tag is at most 240 px wide, one line high, and its title holds the full name',
      long ? 'w ' + long.w + ', h ' + long.h + ' (one-word tag h ' + (one && one.h) + '), title length ' + long.title.length + ', text length ' + long.len : 'no tag');
    ok((await store('s.layer(' + JSON.stringify(ids[1]) + ').name.length')) === 100000, 'N3b the stored name is not changed');

    // C4 (QA-A 11): the Generate dialog opened by the action: the stage behind it does not zoom (wheel in the same frame, and 50 ms later)
    await open('stage=real&select=5');
    await b.sleep(800);
    const z0 = await store('s.state.view.zoom');
    const sr = await b.rect('#stageMount canvas');
    await E('(() => { window.__ui.actions.showGenerate(); return 1; })()');
    await b.wheel(sr.cx, sr.cy, -600);
    const zEarly = await store('s.state.view.zoom');
    await b.sleep(50);
    await b.wheel(sr.cx, sr.cy, -600);
    await b.sleep(200);
    const zLate = await store('s.state.view.zoom');
    const modalOn = await E("document.body.classList.contains('has-modal')");
    ok(modalOn && zEarly === z0 && zLate === z0, 'N4 Generate opened by actions.showGenerate(): a wheel on the stage in the same frame and one 50 ms later leave the zoom alone',
      'zoom ' + z0 + ' -> ' + zEarly + ' -> ' + zLate + ', has-modal ' + modalOn);
    await b.key('Escape');
  }

  // FIX-D (15 Dec 2026): sentences by mode, the Move tool's tip, the toast's width, the stage tag's direction
  // V0.1 (decisions 4 and 5): no video and no server mode, so O1, O1b and O2 check that the video item is gone and O3
  // expects the one footer sentence. The parameters direct and noffmpeg are still passed; they change nothing.
  if (wanted('O')) {
    const exportItems = async (query) => {
      await open(query);
      await b.clickOn('[data-act="export"]');
      await b.sleep(150);
      return E(`[...document.querySelectorAll('#popRoot .pop [role="menuitem"]')].map((e) => ({ text: e.textContent.trim(), tip: e.dataset.tip || null }))`);
    };
    // the menu is open (it holds Project file) and none of its items starts with "Video"
    const noVideo = (items) => items.some((i) => i.text.startsWith('Project file')) && !items.some((i) => i.text.startsWith('Video'));
    const vWeb = await exportItems('direct=1&noffmpeg=1');
    ok(noVideo(vWeb), 'O1 D2 no Export item starts with "Video" (direct=1&noffmpeg=1)', JSON.stringify(vWeb));
    ok(noVideo(vWeb) && !vWeb.some((i) => /this PC|ffmpeg|Windows|\\/.test(i.tip || '')), 'O1b D2 no Export item starts with "Video", and no item\'s tip has "this PC", "ffmpeg" or a Windows path', JSON.stringify(vWeb));
    const vSrv = await exportItems('noffmpeg=1');
    ok(noVideo(vSrv), 'O2 D2 no Export item starts with "Video" (noffmpeg=1)', JSON.stringify(vSrv));

    const foot = async (query) => {
      await open(query);
      await E("document.getElementById('spendBtn').click()");
      await b.sleep(500);
      return E("(() => { const f = document.querySelector('#popRoot .pop--log .log__foot'); return f ? f.textContent : null; })()");
    };
    const fSrv = await foot('');
    ok(fSrv === 'All time $1.14. Calls made from this page are kept in this browser (the last 200).', 'O3 D3 without direct=1: the Spent footer reads "All time $1.14. Calls made from this page are kept in this browser (the last 200)."', JSON.stringify(fSrv));
    const fWeb = await foot('direct=1');
    ok(fWeb === 'All time $1.14. Calls made from this page are kept in this browser (the last 200).', 'O4 D3 no-server mode: the Spent footer says the calls are kept in this browser (the last 200)', JSON.stringify(fWeb));
    ok(fWeb && !/\\|jsonl|studio folder/.test(fWeb), 'O4b D3 no-server mode: no Windows path, no jsonl file name', JSON.stringify(fWeb));

    await open('');
    const moveTip = await E(`(() => { const b = document.querySelector('#toolRail [data-tool="move"]'); return b ? { tip: b.dataset.tip, label: b.getAttribute('aria-label') } : null; })()`);
    ok(moveTip && moveTip.tip === 'Move a layer (M). Drag a part or an arrow to move it. Drag empty space to turn the picture.' && moveTip.label === 'Move a layer',
      'O5 D7 the Move tool tip says "Move a layer (M). Drag a part or an arrow to move it. Drag empty space to turn the picture."', JSON.stringify(moveTip));

    // D7 behaviour behind the tip (ENGINE.md section 9): with the Move tool, a drag that starts on an opaque pixel of a layer moves that layer and does not turn the deck
    await open('stage=real&tool=move&stretch=0.6&rot=-6,-32,0');
    await b.sleep(1200);
    const sr7 = await b.rect('#stageMount canvas');
    const hit = await E(`(() => { const st = window.__ui.stage; const c = document.querySelector('#stageMount canvas').getBoundingClientRect(); for (let y = 40; y < c.height - 40; y += 12) for (let x = 40; x < c.width - 40; x += 12) { const id = st._pickAt(x, y); if (id) return { x, y, id }; } return null; })()`);
    if (!hit) ok(false, 'O8 D7 a drag on an opaque pixel of a layer moves it (no pixel found to start on)');
    else {
      const rotA = await rot();
      const tA = await store('({ ...s.layer(' + JSON.stringify(hit.id) + ').t })');
      await b.drag(sr7.x + hit.x, sr7.y + hit.y, sr7.x + hit.x + 40, sr7.y + hit.y + 10);
      await b.sleep(200);
      const rotB = await rot();
      const tB = await store('({ ...s.layer(' + JSON.stringify(hit.id) + ').t })');
      ok(Math.abs(tB.x - tA.x) + Math.abs(tB.y - tA.y) > 1 && JSON.stringify(rotA) === JSON.stringify(rotB),
        'O8 D7 Move tool: a drag that starts on an opaque pixel of a layer moves that layer and does not turn the deck', 'position ' + JSON.stringify(tA) + ' -> ' + JSON.stringify(tB) + ', rot ' + JSON.stringify(rotA) + ' -> ' + JSON.stringify(rotB));
    }

    // D6: a toast with a 100000-character message is no wider than 640 px and the window
    await open('');
    await E(`(() => { window.__ui.shell.toast('Opened ' + 'W'.repeat(100000), { kind: 'info' }); return 1; })()`);
    await b.sleep(400);
    const tw = await E(`(() => { const t = document.querySelector('#toasts .toast'); if (!t) return null; return { w: t.getBoundingClientRect().width, win: window.innerWidth, scroll: document.documentElement.scrollWidth }; })()`);
    ok(tw && tw.w <= 640 && tw.w <= tw.win && tw.scroll <= tw.win, 'O6 D6 a toast with a 100000-character message is at most 640 px and at most the window wide', JSON.stringify(tw));

    // D5: a 200-character Hebrew name keeps its start in the stage tag (dir="auto": the start side is the right, the cut falls at the left end)
    await open('stage=real&select=5');
    await b.sleep(800);
    const hid = await store('s.layers()[1].id');
    const HEB = ('סירה קטנה מאוד עם שם ארוך מאוד ').repeat(8).slice(0, 200);
    await E(`(() => { window.__ui.store.updateLayer(${JSON.stringify(hid)}, { name: ${JSON.stringify(HEB)} }); return 1; })()`);
    await b.sleep(400);
    const hv = await E(`(() => {
      const t = document.querySelector('#labels .sheet-tag[data-id="${hid}"]'); if (!t) return null;
      const node = t.firstChild; const r = document.createRange(); r.setStart(node, 0); r.setEnd(node, 1);
      const first = r.getBoundingClientRect(); const box = t.getBoundingClientRect(); const cs = getComputedStyle(t);
      return { dir: t.getAttribute('dir'), firstLeft: first.left, firstRight: first.right, boxLeft: box.left, boxRight: box.right, padR: parseFloat(cs.paddingRight), textLen: t.textContent.length };
    })()`);
    ok(hv && hv.textLen === 200 && hv.dir === 'auto' && hv.firstRight > hv.boxRight - hv.padR - 4 && hv.firstRight <= hv.boxRight + 0.5,
      'O7 D5 a 200-character Hebrew name: the tag has dir="auto" and its first letter sits at the right edge of the tag (the name\'s start is kept, the cut is at its end)', JSON.stringify(hv));
  }

  const pageErrors = b.errors.length;
  ok(pageErrors === 0, 'Z the browser logged no console errors during all of the above', pageErrors ? JSON.stringify(b.errors.slice(0, 5)) : '0 errors');
} finally {
  await b.close();
}

const summary = failed ? failed + ' of ' + total + ' checks FAILED' : 'all ' + total + ' checks passed';
console.log(summary);
out.push(summary);
// a full run owns S2-behaviour.txt; a one-group run writes S2-behaviour-<group>.txt so it never overwrites the full record
writeFileSync(join(here, only ? 'S2-behaviour-' + only + '.txt' : 'S2-behaviour.txt'), out.join('\n') + '\n');
process.exitCode = failed ? 1 : 0;

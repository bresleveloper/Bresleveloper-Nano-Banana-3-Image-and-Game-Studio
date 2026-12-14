// S5-sizes.mjs — item 11 of the S5 brief: the studio at 1280x720 and at 1440x900. Real input through build/tools/cdp.mjs,
// the real server (hidden, ours), and the in-page fake for the two paid routes only (no paid call: logs/calls.jsonl must not grow).
// For each window size: no page scroll, the regions do not overlap, nothing clips, the deck stands inside the free
// area and NO PANE LIES UNDER ANY INTERFACE ELEMENT DRAWN OVER THE STAGE (read from the page: the tool rail and the dock, and a toast
// or the busy chip when one is on screen) in every state that matters, the orientation cube and the X, Y, Z fields sit in the
// View panel of the side panel, and every dialog fits (the three picture dialogs with their Size control).
//   node build/checks/S5-sizes.mjs            transcript in S5-output-sizes.txt
//   node build/checks/S5-sizes.mjs --append   transcript appended to S5-output.txt
import { launch } from '../tools/cdp.mjs';
import { join } from 'node:path';
import * as L from './S5-lib.mjs';

const { HERE, sleep, say, check, overlapArea, rectPoly, openReport, startServer, installHooks, callLogLines, OVER_STAGE, panesUnderInterface } = L;

if (process.argv.includes('--append')) openReport('S5-output.txt', true);
else openReport('S5-output-sizes.txt');

const SIZES = [{ w: 1280, h: 720 }, { w: 1440, h: 900 }];
const J = (v) => JSON.stringify(v);

let b = null;
let base = '';
const E = (expr) => b.eval(expr);
const NB = (expr) => b.eval(`(() => { const { store, stage, actions, shell } = window.__nb3; return (${expr}); })()`);
const dbg = () => NB('stage.debugState()');

async function navigate(url) {
  let here = '';
  try { here = await b.eval('location.href'); } catch { /* nothing open yet */ }
  if (here && here.split('#')[0] === url.split('#')[0]) {
    await b.send('Page.navigate', { url: 'about:blank' });
    await b.waitFor('location.href === "about:blank" && document.readyState === "complete"', 10000);
  }
  try { await b.eval('window.__stale = true'); } catch { /* nothing open yet */ }
  await b.send('Page.navigate', { url });
  await b.waitFor('!window.__stale && document.readyState === "complete"', 30000);
  await b.waitFor('document.body && document.body.dataset.ready === "1"', 30000);
}

async function settle(maxMs = 6000) {
  const t0 = Date.now();
  let last = null;
  let still = 0;
  while (Date.now() - t0 < maxMs) {
    const s = await NB(`(() => { const d = stage.debugState(); const q = (v) => Math.round(v * 1000) / 1000; return JSON.stringify([d.rot, q(d.zoom), q(d.pan.x), q(d.pan.y), q(d.stretch), q(d.distance), d.sheets.map((s) => s.pos.map(q))]); })()`);
    if (s === last) {
      if (++still >= 3) return true;
    } else {
      still = 0;
      last = s;
    }
    await sleep(80);
  }
  return false;
}

async function shot(name) {
  await b.screenshot(join(HERE, 'S5-' + name + '.png'));
  say('     screenshot S5-' + name + '.png');
}

async function clickSel(sel, o) {
  const r = await b.rect(sel);
  if (!r) throw new Error('no element ' + sel);
  await b.click(r.cx, r.cy, o);
  return r;
}

async function clickByText(sel, text) {
  const r = await E(`(() => { const e = [...document.querySelectorAll(${J(sel)})].find((x) => x.textContent.trim() === ${J(text)}); if (!e) return null; const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
  if (!r) throw new Error('no ' + sel + ' with text ' + text);
  await b.click(r.cx, r.cy);
}

const rowRect = (name, part = '') => E(`(() => { const row = [...document.querySelectorAll('#layersPanel .lrow')].find((r) => (r.querySelector('.lrow__name') || r.querySelector('.lrow__rename') || {}).textContent === ${J(name)}); if (!row) return null; row.scrollIntoView({ block: 'nearest' }); const e = ${part ? `row.querySelector(${J(part)})` : 'row'}; if (!e) return null; const r = e.getBoundingClientRect(); return { cx: r.x + r.width / 2, cy: r.y + r.height / 2 }; })()`);
async function clickRow(name, part = '.lrow__name') {
  const r = await rowRect(name, part);
  if (!r) throw new Error('no row ' + name);
  await b.click(r.cx, r.cy);
}

// ---------------------------------------------------------------- what the page looks like, measured

/** Everything the layout checks need, read in one go. */
const MEASURE = `(() => {
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
  const id = (s) => R(document.getElementById(s));
  const desc = (e) => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\\s+/).join('.') : '');
  const cvs = document.querySelector('#stageMount canvas');
  const problems = [];
  for (const rootSel of ['#topbar', '#dock', '#toolRail', '#side']) {
    const root = document.querySelector(rootSel);
    if (!root) continue;
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own.length) continue;
      const text = own.map((n) => n.textContent.trim()).join(' ');
      if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1) {
        problems.push({ kind: cs.textOverflow === 'ellipsis' ? 'ellipsis' : 'clipped', text, el: desc(el), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
        continue;
      }
      const range = document.createRange();
      range.selectNodeContents(el);
      const rr = range.getBoundingClientRect();
      for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
        const acs = getComputedStyle(a);
        const ar = a.getBoundingClientRect();
        const hidX = acs.overflowX === 'hidden' || acs.overflowX === 'clip';
        const hidY = acs.overflowY === 'hidden' || acs.overflowY === 'clip';
        const scrX = acs.overflowX === 'auto' || acs.overflowX === 'scroll';
        const scrY = acs.overflowY === 'auto' || acs.overflowY === 'scroll';
        const outX = rr.left < ar.left - 1 || rr.right > ar.right + 1;
        const outY = rr.top < ar.top - 1 || rr.bottom > ar.bottom + 1;
        if ((scrX && outX) || (scrY && outY)) break; // scrolled out of its own scroller (a long list): off screen by design
        if (hidX && outX) { problems.push({ kind: 'cut by ' + desc(a), text, el: desc(el) }); break; }
        if (hidY && outY) { problems.push({ kind: 'cut (vertical) by ' + desc(a), text, el: desc(el) }); break; }
      }
    }
    // a scroller that scrolls sideways means something inside is wider than its box
    for (const el of [root, ...root.querySelectorAll('*')]) {
      const cs = getComputedStyle(el);
      if ((cs.overflowX === 'auto' || cs.overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1) problems.push({ kind: 'scrolls sideways', text: '', el: desc(el), scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
    }
  }
  const scrolledOut = (el) => {
    const r = el.getBoundingClientRect();
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
      const acs = getComputedStyle(a);
      if (acs.overflowY !== 'auto' && acs.overflowY !== 'scroll') continue;
      const ar = a.getBoundingClientRect();
      if (r.bottom > ar.bottom + 0.5 || r.top < ar.top - 0.5) return true;
    }
    return false;
  };
  const offscreen = [];
  for (const rootSel of ['#topbar', '#dock', '#toolRail', '#side']) {
    const root = document.querySelector(rootSel);
    if (!root) continue;
    for (const el of root.querySelectorAll('button, input, [role="slider"], [role="spinbutton"], .lrow')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 && r.height === 0) continue;
      if (r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || r.left < -0.5 || r.top < -0.5) {
        // rows of the layers list may sit below the fold of their own scroller: that is the list scrolling
        if (scrolledOut(el)) continue;
        offscreen.push(desc(el) + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + ',' + Math.round(r.right) + ',' + Math.round(r.bottom));
      }
    }
  }
  const vp = document.getElementById('viewPanel');
  const fieldOf = (a) => R(document.querySelector('[aria-label="Turn the view around ' + a + '"]'));
  return {
    vw: innerWidth, vh: innerHeight,
    docScroll: { w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight },
    bodyScroll: { w: document.body.scrollWidth, h: document.body.scrollHeight },
    topbar: id('topbar'), stageArea: id('stageArea'), stage: id('stage'), side: id('side'),
    viewPanel: id('viewPanel'), layersPanel: id('layersPanel'), inspector: id('inspector'),
    toolRail: id('toolRail'), orient: id('orient'), dock: id('dock'), canvas: R(cvs),
    fields: ['X', 'Y', 'Z'].map(fieldOf), reset: R(document.querySelector('#viewPanel [data-act="straight"]')),
    orientInViewPanel: Boolean(vp && vp.contains(document.getElementById('orient'))), orientInStage: document.getElementById('stage').contains(document.getElementById('orient')),
    angleLabel: ((vp && vp.innerText) || '').split(/\\s+/).includes('Angle'),
    over: ${OVER_STAGE},
    problems, offscreen,
  };
})()`;

const hit = (a, c) => Boolean(a && c) && a.x < c.r - 0.5 && c.x < a.r - 0.5 && a.y < c.b - 0.5 && c.y < a.b - 0.5;
const inside = (inner, outer, tol = 0.5) => Boolean(inner && outer) && inner.x >= outer.x - tol && inner.r <= outer.r + tol && inner.y >= outer.y - tol && inner.b <= outer.b + tol;

/** The panes of the deck against the free area and against the floating controls (all in canvas CSS pixels). */
function deckReport(d, m) {
  const vis = d.sheets.filter((s) => s.visible && s.corners);
  let maxOverlap = 0;
  let worst = '';
  for (let i = 0; i < vis.length; i++) {
    for (let j = i + 1; j < vis.length; j++) {
      const a = overlapArea(vis[i].corners, vis[j].corners);
      if (a > maxOverlap) { maxOverlap = a; worst = vis[i].name + ' and ' + vis[j].name; }
    }
  }
  const ins = d.insets;
  const outsideFree = vis.filter((s) => s.corners.some((c) => c.x < ins.left - 0.5 || c.x > d.size.w - ins.right + 0.5 || c.y < ins.top - 0.5 || c.y > d.size.h - ins.bottom + 0.5)).map((s) => s.name);
  const behind = vis.filter((s) => s.corners.some((c) => c.behind)).map((s) => s.name);
  // the hard check: every interface element the page draws over the stage, found from the DOM (not from a list of names)
  const ui = panesUnderInterface(d, m.canvas, m.over);
  return { n: vis.length, maxOverlap: Math.round(maxOverlap * 100) / 100, worst, outsideFree, behind, ui, insets: ins };
}

// ---------------------------------------------------------------- one window size

async function layoutChecks(tag, label) {
  const m = await E(MEASURE);
  check(`${tag} no page scroll in ${label}`, m.docScroll.w <= m.vw && m.docScroll.h <= m.vh && m.bodyScroll.w <= m.vw && m.bodyScroll.h <= m.vh, J({ doc: m.docScroll, body: m.bodyScroll, window: [m.vw, m.vh] }), 'the page is no larger than the window');
  const flow = m.topbar.b <= m.stageArea.y + 0.5 && m.topbar.b <= m.side.y + 0.5 && m.stageArea.r <= m.side.x + 0.5 && m.side.b <= m.vh + 0.5 && m.side.r <= m.vw + 0.5 && m.stageArea.b <= m.vh + 0.5;
  check(`${tag} top bar, stage and side panel sit side by side and inside the window in ${label}`, flow, J({ topbar: [m.topbar.y, m.topbar.b], stageArea: [m.stageArea.x, m.stageArea.r], side: [m.side.x, m.side.r, m.side.b] }), 'top bar above both; stage left of the panel; both inside the window');
  // round 2: the orientation cube left the stage. Over the stage there are the tool rail and the dock, nothing else.
  const floatIds = m.over.permanent.map((e) => e.id).sort();
  check(`${tag} nothing floats over the stage except the tool rail and the dock in ${label}`, J(floatIds) === J(['dock', 'toolRail']), J(floatIds), '["dock","toolRail"]');
  const floaters = { toolRail: m.toolRail, dock: m.dock };
  const out = Object.entries(floaters).filter(([, r]) => !inside(r, m.stage)).map(([k]) => k);
  check(`${tag} the tool rail and the dock stay inside the stage, and do not overlap each other, in ${label}`, out.length === 0 && !hit(m.toolRail, m.dock), J({ outside: out, overlap: hit(m.toolRail, m.dock) }), 'both inside the stage, no overlap');
  // the View panel: cube tile and X, Y, Z fields side by side, nothing overlapping, no "Angle" label
  const f = m.fields;
  const column = f.every(Boolean) && f[0].y < f[1].y && f[1].y < f[2].y && f.every((r) => r.x >= m.orient.r - 0.5 && inside(r, m.viewPanel) && !hit(r, m.orient)) && !hit(f[0], f[1]) && !hit(f[1], f[2]);
  const viewOk = m.orientInViewPanel && !m.orientInStage && inside(m.orient, m.viewPanel) && inside(m.viewPanel, m.side) && !hit(m.orient, m.stage);
  check(`${tag} the orientation cube sits in the View panel (side panel, off the stage) with the X, Y, Z fields in a column to its right, nothing overlapping and no "Angle" label, in ${label}`, viewOk && column && !m.angleLabel && Boolean(m.reset) && inside(m.reset, m.viewPanel), J({ orient: [m.orient.x, m.orient.y, m.orient.r, m.orient.b].map(Math.round), fields: f.map((r) => r && [r.x, r.y, r.r, r.b].map(Math.round)), viewPanel: [m.viewPanel.x, m.viewPanel.y, m.viewPanel.r, m.viewPanel.b].map(Math.round), inViewPanel: m.orientInViewPanel, inStage: m.orientInStage, angleLabel: m.angleLabel }), 'cube in the View panel, fields right of it, stacked X Y Z, reset in the panel, no "Angle"');
  const panels = [['viewPanel', m.viewPanel], ['layersPanel', m.layersPanel], ['inspector', m.inspector]];
  const stack = panels.filter(([, r]) => r && r.h > 0);
  let stackOk = stack.every(([, r]) => inside(r, m.side));
  for (let i = 1; i < stack.length; i++) if (stack[i][1].y < stack[i - 1][1].b - 0.5) stackOk = false;
  check(`${tag} the view, layers and layer panels stack inside the side panel without overlapping in ${label}`, stackOk, J(stack.map(([k, r]) => [k, Math.round(r.y), Math.round(r.b)])), 'each inside the panel, one below the other');
  const clipped = m.problems.filter((p) => p.kind !== 'ellipsis');
  check(`${tag} no text is cut off in ${label}`, clipped.length === 0, clipped.length ? J(clipped.slice(0, 6)) : 'none', 'none');
  const ell = m.problems.filter((p) => p.kind === 'ellipsis');
  const ellBad = ell.filter((p) => !/lrow__name|docname|sheet-tag|part__name|toast/.test(p.el));
  check(`${tag} only names (layer rows, the document name) are ever shortened with an ellipsis in ${label}`, ellBad.length === 0, ell.length ? 'shortened: ' + J(ell.map((p) => p.text)) : 'none shortened', 'only names');
  check(`${tag} every button and field is inside the window in ${label}`, m.offscreen.length === 0, m.offscreen.length ? J(m.offscreen.slice(0, 6)) : 'all inside', 'all inside');
  return m;
}

/**
 * ENGINE.md promises "no overlap" only all the way out (stretch 1) and only looking at the deck face on: front, three-quarter and
 * the 20, 200, 35 turn. In the fan (stretch under 0.6) the sheets lie over each other by design, and from the side or from above a
 * grid of sheets is seen edge on, so its columns land on top of each other. There the overlap is printed, not judged.
 */
/** Waits until no toast and no busy chip is on the stage: those are seconds of overlay, not layout. */
async function waitQuiet(maxMs = 10000) {
  const t0 = Date.now();
  while (Date.now() - t0 < maxMs) {
    const n = await E(`document.querySelectorAll('#toasts .toast').length + (document.getElementById('busy').classList.contains('is-on') ? 1 : 0)`);
    if (n === 0) return;
    await sleep(100);
  }
}

async function deckChecks(tag, label, m, { edgeOn = false } = {}) {
  if (m.over.shown.some((e) => e.id === 'toasts' || e.id === 'busy')) {
    await waitQuiet();
    m = await E(MEASURE);
  }
  const d = await dbg();
  const r = deckReport(d, m);
  const framed = r.outsideFree.length === 0 && r.behind.length === 0;
  check(`${tag} ${label}: every pane stands inside the free area`, framed, J({ n: r.n, outsideFree: r.outsideFree, behind: r.behind, insets: r.insets }), 'no pane outside the insets, none behind the camera');
  check(`${tag} ${label}: no pane lies under any interface element over the stage (${r.ui.checked.join(', ')})`, r.ui.hits.length === 0 && r.ui.checked.includes('toolRail') && r.ui.checked.includes('dock'), J(r.ui), 'no pane under the tool rail, the dock or anything else over the stage');
  if (d.stretch >= 0.999 && !edgeOn) check(`${tag} ${label}: no pane overlaps another`, r.maxOverlap <= 1, J({ maxOverlap: r.maxOverlap, worst: r.worst }), 'no overlap');
  else say(`     (info) overlap among panes is not judged here (${edgeOn ? 'seen edge on' : 'stretch ' + d.stretch.toFixed(2) + ', a fan or a flat stack'}): max ${r.maxOverlap} px2`);
  say(`     (info) panes: ${r.n}; stretch ${d.stretch.toFixed(3)}; rot ${J(d.rot)}; elements over the stage: ${r.ui.checked.join(', ')}`);
  return r;
}

async function dialogFit(tag, label, name, { size = false } = {}) {
  const m = await E(`(() => {
    const sheet = document.querySelector('#modalRoot .modal__sheet');
    if (!sheet) return null;
    const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
    const foot = sheet.querySelector('.modal__footer');
    const body = sheet.querySelector('.modal__body');
    const buttons = [...sheet.querySelectorAll('.modal__footer button')].map((e) => R(e));
    const seg = sheet.querySelector('[aria-label="Size"]');
    const items = seg ? [...seg.querySelectorAll('.seg__item')].map((e) => ({ text: e.textContent.trim(), ...R(e) })) : [];
    // a control that sits in a scrolling body is reachable by scrolling; one that is cut off by the sheet is not
    return { vw: innerWidth, vh: innerHeight, sheet: R(sheet), foot: R(foot), body: R(body), bodyScrolls: body ? body.scrollHeight > body.clientHeight + 1 : false, buttons, seg: R(seg), items };
  })()`);
  const ok = Boolean(m) && m.sheet.x >= 0 && m.sheet.r <= m.vw && m.sheet.y >= 0 && m.sheet.b <= m.vh
    && m.buttons.every((r) => r.y >= m.sheet.y && r.b <= m.sheet.b + 0.5 && r.b <= m.vh && r.r <= m.vw);
  check(`${tag} the ${name} dialog fits the window in ${label} (its buttons are in view${m && m.bodyScrolls ? ', its body scrolls' : ''})`, ok, J(m && { sheet: [m.sheet.x, m.sheet.y, m.sheet.r, m.sheet.b].map(Math.round), window: [m.vw, m.vh], bodyScrolls: m.bodyScrolls }), 'inside the window, buttons visible');
  if (size) {
    const items = m ? m.items.map((i) => i.text) : [];
    const inSheet = Boolean(m && m.seg) && m.items.every((i) => i.x >= m.sheet.x - 0.5 && i.r <= m.sheet.r + 0.5 && i.w > 0 && i.h > 0);
    // reachable: inside the sheet and, when the body scrolls, the body's own scrolling brings it into view (it sits in the body)
    const inBody = Boolean(m && m.seg && m.body) && m.seg.x >= m.body.x - 0.5 && m.seg.r <= m.body.r + 0.5;
    check(`${tag} the ${name} dialog has its Size control (1K, 2K, 4K) whole and inside the dialog in ${label}`, J(items) === J(['1K', '2K', '4K']) && inSheet && inBody, J(m && { items, seg: m.seg && [m.seg.x, m.seg.y, m.seg.r, m.seg.b].map(Math.round), sheet: [m.sheet.x, m.sheet.y, m.sheet.r, m.sheet.b].map(Math.round) }), 'three items, inside the dialog');
  }
}

async function runSize({ w, h }, first) {
  const label = `${w}x${h}`;
  const tag = label + ':';
  say(`\n== ${label} ==`);
  const e0 = b.errors.length;

  // ---- the first screen after the open-up
  await navigate(base + '/?fresh=1');
  await settle();
  let m = await layoutChecks(tag, label);
  let st = await NB('({ n: store.layers().length, stretch: store.state.view.stretch })');
  check(`${tag} the demo opens up to its stretch in ${label}`, st.n === 13 && Math.abs(st.stretch - 0.27016) < 0.002, J(st), '13 layers, stretch 0.270');
  await deckChecks(tag, 'opened fan, three-quarter', m);
  if (first) await shot('27-' + label);

  // ---- all the way, three-quarter and front, and the third orientation of the engine's own test
  await clickSel('#dock [data-act="all"]');
  await settle();
  await deckChecks(tag, 'all the way, three-quarter', await E(MEASURE));
  if (first) await shot('28-' + label + '-all-the-way');
  await b.key('1');
  await settle();
  await deckChecks(tag, 'all the way, front', await E(MEASURE));
  await NB(`store.setView({ rot: { x: 20, y: 200, z: 35 } }, { source: 'restore' })`);
  await settle();
  await deckChecks(tag, 'all the way, turned 20, 200, 35', await E(MEASURE));
  await b.key('3');
  await settle();
  await deckChecks(tag, 'all the way, side view', await E(MEASURE), { edgeOn: true });
  await b.key('4');
  await settle();
  await deckChecks(tag, 'all the way, top view', await E(MEASURE), { edgeOn: true });

  // ---- flat: the panes lie over each other by design, but the stack stays in the free area
  await b.key('2');
  await clickSel('#dock [data-act="flat"]');
  await settle();
  await deckChecks(tag, 'flat, three-quarter', await E(MEASURE));
  await b.key('1');
  await settle();
  await deckChecks(tag, 'flat, front', await E(MEASURE));

  // ---- a layer selected: the inspector is on screen, in full
  await b.key('2');
  await NB(`store.setView({ stretch: 0.27 }, { source: 'restore' })`);
  await settle();
  await clickRow('Town');
  await sleep(250);
  m = await layoutChecks(tag + ' (Town selected)', label);
  const insp = await E(`(() => { const i = document.getElementById('inspector'); const r = i.getBoundingClientRect(); const side = document.getElementById('side').getBoundingClientRect(); const btns = [...i.querySelectorAll('button')].map((e) => { const q = e.getBoundingClientRect(); return { t: e.textContent.trim() || e.getAttribute('aria-label'), top: q.top, bottom: q.bottom }; }); const fields = [...i.querySelectorAll('[aria-label]')].map((e) => { const q = e.getBoundingClientRect(); return { l: e.getAttribute('aria-label'), top: q.top, bottom: q.bottom, w: q.width }; }); return { top: r.top, bottom: r.bottom, sideBottom: side.bottom, vh: innerHeight, btns, fields }; })()`);
  const lastBtn = insp.btns.reduce((a, c) => Math.max(a, c.bottom), 0);
  const lastField = insp.fields.reduce((a, c) => Math.max(a, c.bottom), 0);
  check(`${tag} with a layer selected the whole inspector (fields, Reset, Centre) is inside the window in ${label}`, insp.bottom <= insp.vh + 0.5 && lastBtn <= insp.sideBottom + 0.5 && lastField <= insp.sideBottom + 0.5, J({ inspectorBottom: Math.round(insp.bottom), lastButton: Math.round(lastBtn), lastField: Math.round(lastField), sideBottom: Math.round(insp.sideBottom), window: insp.vh }), 'everything above the bottom of the side panel');
  const rows = await E(`(() => { const l = document.querySelector('#layersPanel .lrow'); const list = l ? l.parentElement : null; if (!list) return null; const r = list.getBoundingClientRect(); const rr = l.getBoundingClientRect(); return { listH: Math.round(r.height), rowH: Math.round(rr.height), scrolls: list.scrollHeight > list.clientHeight + 1, rowsShown: Math.floor(r.height / rr.height) }; })()`);
  say(`     (info) layers list with the inspector open: ${J(rows)}`);
  await NB(`store.setTool('rotate')`);
  await sleep(250);
  await deckChecks(tag, 'Town selected, rotate gizmo shown', await E(MEASURE));
  await NB(`store.setTool('orbit')`);

  // ---- dialogs
  await b.key('?');
  await sleep(300);
  await dialogFit(tag, label, 'Shortcuts');
  await b.key('Escape');
  await sleep(250);

  await clickSel('#topbar [data-act="generate"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(200);
  await b.type('A small red house under a yellow sun, a green tree on the right');
  await sleep(100);
  await dialogFit(tag, label, 'Generate', { size: true });
  await clickByText('#modalRoot [aria-label="Shape"] .seg__item', 'Wide');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`!document.body.classList.contains('has-modal') && window.__nb3.store.layers().length === 1`, 20000);
  await sleep(500);
  await settle();
  await clickSel('#topbar [data-act="split"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(200);
  await clickSel('#modalRoot [data-act="detect"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .part').length === 3`, 8000);
  await sleep(250);
  await dialogFit(tag, label, 'Split (three parts found)', { size: true });
  if (first) await shot('29-' + label + '-split-dialog');
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`!document.body.classList.contains('has-modal')`, 30000);
  await sleep(300);
  await settle();
  const fromSplit = await NB('store.layers().length');
  check(`${tag} the split deck (${fromSplit} layers) is framed in ${label}`, fromSplit === 4, String(fromSplit), '4 layers');
  await deckChecks(tag, 'split deck, opened', await E(MEASURE));

  await clickRow('House');
  for (let i = 0; i < 3; i++) { await b.key('ArrowRight', { shift: true }); await sleep(40); }
  await clickRow('Tree', '.lrow__eye');
  await sleep(150);
  await clickSel('#topbar [data-act="rebuild"]');
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(500);
  await dialogFit(tag, label, 'Rebuild (form)', { size: true });
  await clickSel('#modalRoot [data-act="submit"]');
  await b.waitFor(`document.querySelectorAll('#modalRoot .ba img').length === 2`, 15000);
  await b.waitFor(`[...document.querySelectorAll('#modalRoot .ba img')].every((i) => i.complete && i.naturalWidth > 0)`, 8000);
  await sleep(250);
  await dialogFit(tag, label, 'Rebuild (Before and After)');
  if (first) await shot('30-' + label + '-rebuild-result');
  await b.key('Escape');
  await sleep(250);

  await navigate(base + '/?fresh=1&nointro=1');
  await settle();
  await clickSel('#topbar [data-act="export"]');
  await sleep(200);
  const vid = await E(`[...document.querySelectorAll('#popRoot .menu__item')].find((e) => /^Video of a move/.test(e.textContent.trim())).getBoundingClientRect().toJSON()`);
  await b.click(vid.x + vid.width / 2, vid.y + vid.height / 2);
  await b.waitFor(`document.body.classList.contains('has-modal')`, 3000);
  await sleep(250);
  await dialogFit(tag, label, 'Video of a move');
  await b.key('Escape');
  await sleep(250);

  check(`${tag} no console error in ${label}`, b.errors.length === e0, J(b.errors.slice(e0)), '[]');
}

// ---------------------------------------------------------------- run

const logBefore = callLogLines();
let server = null;
try {
  server = await startServer();
  base = server.base;
  say('S5-sizes: server ' + base + ', calls.jsonl lines before: ' + logBefore);
  let first = true;
  for (const size of SIZES) {
    b = await launch({ width: size.w, height: size.h });
    try {
      await installHooks(b, { statusKey: !server.status.openrouter });
      await runSize(size, first);
    } catch (e) {
      check(`${size.w}x${size.h} ran to the end`, false, 'threw: ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join(' | ') : e), 'no exception');
    } finally {
      await b.close();
      b = null;
    }
    first = false;
  }
  const after = callLogLines();
  check('no paid call reached the server (logs/calls.jsonl did not grow)', after === logBefore, after + ' lines', logBefore + ' lines');
} catch (e) {
  say('FATAL ' + (e && e.stack ? e.stack : e));
} finally {
  if (b) await b.close();
  if (server) await server.stop();
}
const t = L.tally();
say('\nRESULT (sizes): ' + t.passes + ' passed, ' + t.failures + ' failed');
process.exit(t.failures ? 1 : 0);

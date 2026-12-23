// V02-chooser.mjs: the first page with the two cubes (docs/v0.2/ACCEPTANCE.md, group CH; DESIGN.md section 1;
// hooks of PLAN.md 3.3). CH 11 is a LOOK point: see V02-shots.mjs.
//
//   node build/checks/V02-chooser.mjs        (take the team's browser lock first)
//
// Real mouse, keys and touch; the page is only read. Expected words and numbers are typed here from DESIGN.md.
// Exit code: FAIL 1, NOT RUN 2, else 0.
import { has, sleep, suite, serveSite, openPage, tap, rectOf } from './v02-lib.mjs';

const CHOOSER = 'nano-banana-studio/index.html';
const WORDS = {
  title: 'What would you like to make?',
  footer: 'Samples are free. A key, if you add one, stays in this browser.',
  image: { name: 'Image Studio', line: 'Split a picture into layers and move them in 3D.', href: 'image-studio/' },
  game: { name: 'Game Studio', line: 'Play a painted puzzle. Your own games come next.', href: 'game-studio/' },
  phone: 'Made for a computer screen.',
};
const EDGE = 324; // E at 1440x900 (DESIGN 1.1)
const GOLD = 'rgb(255, 210, 63)'; // #FFD23F
const WRONG = ['0,2', '1,0', '1,1']; // column,row of the three front tiles turned at rest (DESIGN 1.4)
const DEPTH = { back: [-0.50, -0.50], lighthouse: [-0.38, -0.26], clouds: [-0.20, 0.02], boat: [0.02, 0.58] }; // rest, awake, in E

const s = suite('V02-chooser', {
  ids: {
    'CH 1': 'two real links, image-studio/ then game-studio/, with the names, lines and title of DESIGN 1.1; the game line breaks after its first sentence',
    'CH 2': 'wide: cube edge 324 within 2, both on one line, everything inside the window, no scroll bar; the awake tree clears the title and stays inside the ring',
    'CH 3': 'phone: cards stacked, both whole inside 390x844, no scrolling; low: side by side, names shown, lines hidden',
    'CH 4': 'hover and keyboard focus wake a card, leaving brings it to rest, the other card does not move',
    'CH 5': 'awake: the three wrong tiles turned right and the gold line whole; the image layers stand apart, the boat in front of the frame; outlines round the lighthouse and the boat only',
    'CH 6': 'click, Enter and tap open the studio; Ctrl, Cmd, Shift and middle click stay plain links, and so does a second click while leaving; Back shows both at rest',
    'CH 7': 'keyboard only: Tab reaches exactly the two cards, with the focus ring; the ring touches neither the title nor the footer line',
    'CH 8': 'reduced motion: no animation runs, both cubes stand still in their awake state',
    'CH 9': 'at rest nothing animates (6 s after the load)',
    'CH 10': 'no WebGL, no three.js, no request outside the site, no console error',
  },
});
const IDS = ['CH 1', 'CH 2', 'CH 3', 'CH 4', 'CH 5', 'CH 6', 'CH 7', 'CH 8', 'CH 9', 'CH 10'];

// recorded before the page's code: WebGL contexts asked for, animation frames asked for, clicks that reach window
const RECORD = `(() => {
  window.__v02 = { gl: 0, raf: 0, click: null };
  const get = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...r) { if (/webgl|webgpu/i.test(String(type))) window.__v02.gl++; return get.call(this, type, ...r); };
  const raf = window.requestAnimationFrame.bind(window);
  window.requestAnimationFrame = (f) => { window.__v02.raf++; return raf(f); };
  addEventListener('load', () => { window.__v02.loaded = performance.now(); });
})();`;

const card = (studio) => `a.card[data-studio="${studio}"]`;
const state = (b, studio) => b.eval(`document.querySelector('${card(studio)}')?.dataset.state ?? null`);
const running = (b) => b.eval('document.getAnimations().filter((a) => a.playState === "running").length');
const visible = (b, selector) => b.eval(`(() => {
  const e = document.querySelector(${JSON.stringify(selector)});
  if (!e) return false;
  const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
  if (!r.width || !r.height || cs.visibility === 'hidden') return false;
  for (let p = e; p; p = p.parentElement) if (getComputedStyle(p).opacity === '0') return false;
  return true;
})()`);
const text = (b, selector) => b.eval(`(document.querySelector(${JSON.stringify(selector)})?.textContent ?? '').replace(/\\s+/g, ' ').trim()`);
/** The union of the boxes of an element and everything inside it, without the empty ones. */
const extent = (b, selector) => b.eval(`(() => {
  const root = document.querySelector(${JSON.stringify(selector)});
  if (!root) return null;
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const e of [root, ...root.querySelectorAll('*')]) {
    const r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    if (!r.width && !r.height) continue;
    if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
    x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
  }
  return [Math.round(x0), Math.round(y0), Math.round(x1), Math.round(y1)];
})()`);
const inside = (box, w, h) => Boolean(box) && box[0] >= -1 && box[1] >= -1 && box[2] <= w + 1 && box[3] <= h + 1;
const scroll = (b) => b.eval('[document.documentElement.scrollWidth, document.documentElement.scrollHeight, innerWidth, innerHeight]');

const cells = (b) => b.eval(`[...document.querySelectorAll('.cell[data-c][data-r]')].map((c) => ({ at: c.dataset.c + ',' + c.dataset.r, turn: Number(c.dataset.turn),
  look: [c, ...c.querySelectorAll('*')].map((e) => getComputedStyle(e).transform + getComputedStyle(e).rotate).join('|') }))`);
const gold = (b) => b.eval(`(() => {
  const e = document.querySelector('#goldLine');
  if (!e) return null;
  let shown = getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).display !== 'none';
  for (let p = e; p && p.nodeType === 1; p = p.parentElement) if (getComputedStyle(p).opacity === '0') shown = false;
  return { offset: parseFloat(getComputedStyle(e).strokeDashoffset) || 0, shown };
})()`);
// the depth of each piece from the cube's centre: its own z shift plus that of every wrapper inside the cube
const depths = (b) => b.eval(`(() => {
  const E = document.querySelector('${card('image')} .cube')?.offsetWidth || 0;
  const z = {};
  for (const p of document.querySelectorAll('.piece[data-piece]')) {
    let total = 0;
    for (let e = p; e && !e.classList.contains('cube'); e = e.parentElement) {
      const cs = getComputedStyle(e);
      total += new DOMMatrixReadOnly(cs.transform === 'none' ? '' : cs.transform).m43;
      total += cs.translate && cs.translate !== 'none' ? parseFloat(cs.translate.split(' ')[2] || '0') : 0;
    }
    z[p.dataset.piece] = E ? Math.round(total / E * 1000) / 1000 : null;
  }
  return { E, z };
})()`);
const near = (a, b, tol) => a !== null && a !== undefined && Math.abs(a - b) <= tol;
const depthsAre = (d, which) => Object.entries(DEPTH).every(([k, v]) => near(d.z[k], v[which], 0.035));

/** A full load of the chooser, waiting for ready and for the preview at load to be over. */
async function chooser(b, site, { settle = true } = {}) {
  await b.visit(site.at('nano-banana-studio/'), { timeout: 20000 });
  await b.waitFor('document.body.dataset.ready === "1"', 8000);
  if (settle) await settled(b);
}
async function settled(b) {
  try { await b.waitFor('document.body.dataset.preview === "done"', 8000); } catch {
    await b.waitFor('performance.now() - (window.__v02?.loaded || 0) > 6000', 8000).catch(() => {});
  }
  await sleep(500);
}
const park = (b) => b.move(8, 8); // the mouse over no card
const atRest = async (b, ms = 3000) => {
  try { await b.waitFor(`document.querySelector('${card('image')}')?.dataset.state === 'rest' && document.querySelector('${card('game')}')?.dataset.state === 'rest'`, ms); return true; } catch { return false; }
};
const waitState = async (b, studio, want, ms = 2500) => {
  try { await b.waitFor(`document.querySelector('${card(studio)}')?.dataset.state === ${JSON.stringify(want)}`, ms); return true; } catch { return false; }
};
const moving = (b, studio) => b.eval(`(() => { const c = document.querySelector('${card(studio)}'); const q = c.querySelector('.cube');
  const r = c.getBoundingClientRect(); return JSON.stringify([getComputedStyle(q).transform, Math.round(r.x), Math.round(r.y), Math.round(r.width)]); })()`);
const where = (b) => b.eval('location.pathname');

const errors = [];
const outside = [];
const keep = (b) => { errors.push(...b.siteErrors()); outside.push(...b.outside()); };

async function words(b) {
  const links = await b.eval(`[...document.querySelectorAll('a.card')].map((a) => ({ studio: a.dataset.studio, href: a.getAttribute('href') }))`);
  s.ok('CH 1', 'two a.card links, image-studio/ then game-studio/',
    JSON.stringify(links) === JSON.stringify([{ studio: 'image', href: WORDS.image.href }, { studio: 'game', href: WORDS.game.href }]), links);
  for (const k of ['image', 'game']) {
    const name = await text(b, `${card(k)} .card__name`);
    const line = await text(b, `${card(k)} .card__line`);
    s.ok('CH 1', `${k}: name "${WORDS[k].name}"`, name === WORDS[k].name && await visible(b, `${card(k)} .card__name`), name);
    s.ok('CH 1', `${k}: line "${WORDS[k].line}"`, line.startsWith(WORDS[k].line) && await visible(b, `${card(k)} .card__line`), line);
  }
  const rows = await b.eval(`[...document.querySelectorAll('#gameLine .card__part')].map((e) => { const r = e.getBoundingClientRect(); return [e.textContent, Math.round(r.top), Math.round(r.height)]; })`);
  s.ok('CH 1', 'the game line breaks after its first sentence', rows.length === 2 && rows[0][0] === 'Play a painted puzzle.' && rows[1][1] >= rows[0][1] + rows[0][2] - 1 && rows.every((r) => r[2] <= 26), rows);
  const title = await text(b, '#title');
  s.ok('CH 1', `the title "${WORDS.title}"`, title === WORDS.title && await visible(b, '#title'), title);
  const footer = await text(b, '#footerLine');
  s.ok('CH 1', 'the footer line, wide', footer === WORDS.footer && await visible(b, '#footerLine'), footer);
  const page = await b.eval('document.title');
  s.ok('CH 1', 'the browser title is "NB3 Studio" (PLAN 7)', page === 'NB3 Studio', page);
  const phoneLine = await b.eval(`[...document.querySelectorAll('body *')].some((e) => e.childElementCount === 0 && e.textContent.trim() === ${JSON.stringify(WORDS.phone)} && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden')`);
  s.ok('CH 1', `"${WORDS.phone}" is not shown on a wide window`, !phoneLine, 'shown');
}

async function wide(site) {
  const b = await openPage({ width: 1440, height: 900, before: RECORD });
  try {
    await chooser(b, site);
    await park(b);
    await sleep(600);
    await words(b);

    // CH 2
    const size = await b.eval(`[...document.querySelectorAll('a.card .cube')].map((c) => [c.offsetWidth, c.offsetHeight])`);
    s.ok('CH 2', `both cubes have an edge of ${EDGE} px within 2`, size.length === 2 && size.every(([w, h]) => near(w, EDGE, 2) && near(h, EDGE, 2)), size);
    const line = await b.eval(`['image', 'game'].map((k) => { const c = document.querySelector('a.card[data-studio="' + k + '"]');
      const room = c.querySelector('.cube__room').getBoundingClientRect(), name = c.querySelector('.card__name').getBoundingClientRect(), cube = c.querySelector('.cube').getBoundingClientRect();
      return { room: Math.round(room.bottom), name: Math.round(name.top), cube: Math.round(cube.bottom), height: Math.round(room.height) }; })`);
    s.ok('CH 2', 'both cubes and both names stand on one line', line.length === 2 && near(line[0].cube, line[1].cube, 2) && near(line[0].name, line[1].name, 2) && near(line[0].room, line[1].room, 2), line);
    const boxes = {};
    for (const [k, sel] of [['title', '#title'], ['image', card('image')], ['game', card('game')], ['footer', '#footerLine']]) boxes[k] = await extent(b, sel);
    s.ok('CH 2', 'title, cubes, names and footer are all inside the window', Object.values(boxes).every((x) => inside(x, 1440, 900)), boxes);
    const sc = await scroll(b);
    s.ok('CH 2', 'no scroll bar', sc[0] <= sc[2] && sc[1] <= sc[3], sc);
    const flat = await b.eval(`[...document.querySelectorAll('*')].filter((e) => { const c = getComputedStyle(e); return c.transformStyle === 'preserve-3d' &&
      (c.opacity !== '1' || c.filter !== 'none' || c.overflow !== 'visible' || c.clipPath !== 'none' || c.maskImage !== 'none'); }).map((e) => e.className || e.tagName)`);
    if (flat.length) s.note(`preserve-3d elements with a flattening property (DESIGN 1.2), for LOOK 1: ${flat.slice(0, 5).join(', ')}`);

    // CH 5, at rest
    const restCells = await cells(b);
    const restGold = await gold(b);
    const restDepth = await depths(b);
    const wrong = restCells.filter((c) => c.turn !== 0);
    s.ok('CH 5', 'at rest three front tiles are turned: (0,2) and (1,1) by a quarter, (1,0) by a half',
      JSON.stringify(wrong.map((c) => c.at).sort()) === JSON.stringify(WRONG) && wrong.every((c) => (c.at === '1,0' ? c.turn === 2 : c.turn % 2 === 1)),
      wrong.map((c) => `${c.at}:${c.turn}`));
    s.ok('CH 5', 'at rest the gold line is not whole', Boolean(restGold) && (!restGold.shown || Math.abs(restGold.offset) > 0.5), restGold);
    s.ok('CH 5', 'at rest the layers stand at the depths of DESIGN 1.3', depthsAre(restDepth, 0), restDepth);

    // CH 4 with the mouse, CH 5 awake
    for (const [k, other] of [['image', 'game'], ['game', 'image']]) {
      await park(b);
      await atRest(b);
      await sleep(400);
      const before = await moving(b, other);
      const r = await rectOf(b, `${card(k)} .cube__room`);
      await b.move(r.cx, r.y + r.h * 0.75);
      const woke = await waitState(b, k, 'awake');
      s.ok('CH 4', `hover wakes the ${k} card`, woke, await state(b, k));
      await sleep(1400);
      s.ok('CH 4', `the ${other} card does not move meanwhile`, (await moving(b, other)) === before && (await state(b, other)) === 'rest', { before, after: await moving(b, other), state: await state(b, other) });
      if (k === 'game') {
        try { await b.waitFor(`[...document.querySelectorAll('.cell')].every((c) => c.dataset.turn === '0')`, 3000); } catch { /* reported below */ }
        await sleep(800);
        const awake = await cells(b);
        const g = await gold(b);
        s.ok('CH 5', 'awake: every tile is turned right', awake.length > 0 && awake.every((c) => c.turn === 0), awake.filter((c) => c.turn !== 0).map((c) => c.at));
        s.ok('CH 5', 'awake: the three tiles look turned', WRONG.every((at) => awake.find((c) => c.at === at)?.look !== restCells.find((c) => c.at === at)?.look), 'same transforms as at rest');
        s.ok('CH 5', 'awake: the gold line is whole (dash offset 0)', Boolean(g) && g.shown && Math.abs(g.offset) <= 0.5, g);
      } else {
        const d = await depths(b);
        s.ok('CH 5', 'awake: the layers stand apart (depths of DESIGN 1.3)', depthsAre(d, 1), d);
        const boat = await b.eval(`getComputedStyle(document.querySelector('.piece--boat')).scale`);
        s.ok('CH 5', 'awake: the boat stands in front of the frame (0.50 E), at 1.18', d.z.boat > 0.5 && near(parseFloat(boat), 1.18, 0.005), { z: d.z.boat, scale: boat });
        const picks = await b.eval(`[...document.querySelectorAll('.piece[data-piece]')].filter((p) => [...p.querySelectorAll('.pick')].some((e) => getComputedStyle(e).opacity === '1')).map((p) => p.dataset.piece).sort().join()`);
        s.ok('CH 5', 'awake: outlines round the lighthouse and the boat only', picks === 'boat,lighthouse', picks);
      }
      await park(b);
      s.ok('CH 4', `leaving brings the ${k} card back to rest`, await waitState(b, k, 'rest'), await state(b, k));
    }

    // CH 4 and CH 7 with the keyboard
    await chooser(b, site);
    const seen = [];
    for (let i = 0; i < 5; i++) {
      await b.key('Tab');
      await sleep(150);
      const at = await b.eval(`(() => { const e = document.activeElement; if (!e || e === document.body || e === document.documentElement) return null;
        const c = getComputedStyle(e); return { studio: e.matches('a.card') ? e.dataset.studio : e.tagName + '#' + e.id, style: c.outlineStyle, width: parseFloat(c.outlineWidth), color: c.outlineColor, offset: parseFloat(c.outlineOffset) }; })()`);
      seen.push(at);
      if (i === 0) {
        s.ok('CH 4', 'keyboard focus wakes the image card', await waitState(b, 'image', 'awake'), await state(b, 'image'));
      } else if (i === 1) {
        s.ok('CH 4', 'focus on the game card wakes it, the image card rests again',
          await waitState(b, 'game', 'awake') && await waitState(b, 'image', 'rest'), { game: await state(b, 'game'), image: await state(b, 'image') });
      } else if (i === 2) {
        s.ok('CH 4', 'leaving by Tab brings the game card back to rest', await waitState(b, 'game', 'rest'), await state(b, 'game'));
      }
    }
    const reached = [...new Set(seen.filter(Boolean).map((x) => x.studio))];
    s.ok('CH 7', 'Tab reaches the image card, then the game card, and nothing else', JSON.stringify(reached) === '["image","game"]', seen.map((x) => x && x.studio));
    const rings = seen.filter((x) => x && (x.studio === 'image' || x.studio === 'game'));
    s.ok('CH 7', 'the focus ring: 3px solid #FFD23F, offset 4px', rings.length >= 2 && rings.every((x) => x.style === 'solid' && near(x.width, 3, 0.5) && x.color === GOLD && near(x.offset, 4, 0.5)),
      rings.slice(0, 2));

    // CH 9
    await chooser(b, site, { settle: false });
    await park(b);
    await b.waitFor('window.__v02.loaded && performance.now() - window.__v02.loaded >= 6000', 12000);
    const raf0 = await b.eval('window.__v02.raf');
    const anims = await running(b);
    await sleep(1000);
    const raf1 = await b.eval('window.__v02.raf');
    s.ok('CH 9', 'no running animation 6 s after the load', anims === 0, { running: anims });
    s.ok('CH 9', 'no animation frame loop either', raf1 - raf0 === 0, { framesInOneSecond: raf1 - raf0 });

    // CH 10, the WebGL and three.js half
    const gl = await b.eval('window.__v02.gl');
    const three = await b.eval('typeof window.__THREE__ !== "undefined"');
    const threeFiles = b.requests.filter((r) => /three(\.module)?(\.min)?\.js|\/three\//i.test(r.url)).map((r) => r.url);
    s.ok('CH 10', 'no WebGL context is asked for', gl === 0, gl);
    s.ok('CH 10', 'three.js is not loaded', !three && !threeFiles.length, { three, files: threeFiles.slice(0, 3) });
    keep(b);
  } finally {
    await b.close();
  }
}

async function opening(site) {
  const b = await openPage({ width: 1440, height: 900, before: RECORD });
  try {
    for (const [k, folder] of [['image', 'image-studio'], ['game', 'game-studio']]) {
      const page = `nano-banana-studio/${folder}/index.html`;
      const how = k === 'image' ? 'a click' : 'Enter';
      if (!has(page)) { s.ok('CH 6', `${how} opens the ${k} studio`, false, 'missing: ' + page); continue; }
      await chooser(b, site);
      const before = b.errors.length; // what the studio itself prints is SITE 5's, not the chooser's
      if (k === 'image') { const r = await rectOf(b, `${card(k)} .cube__room`); await b.click(r.cx, r.y + r.h * 0.75); }
      else { await b.key('Tab'); await b.key('Tab'); await b.key('Enter'); }
      let at = '';
      try { await b.waitFor(`location.pathname.endsWith('/nano-banana-studio/${folder}/')`, 8000); } catch { /* reported */ }
      at = await where(b);
      s.ok('CH 6', `${how} opens the ${k} studio`, at.endsWith(`/nano-banana-studio/${folder}/`), at);
      await sleep(1000);
      b.errors.splice(before);
      await b.eval('history.back()');
      try { await b.waitFor('location.pathname.endsWith("/nano-banana-studio/") && document.body.dataset.ready === "1"', 10000); } catch { /* reported */ }
      await park(b);
      s.ok('CH 6', `Back from the ${k} studio shows both cubes at rest`, await atRest(b, 9000), { image: await state(b, 'image'), game: await state(b, 'game') });
    }
    await chooser(b, site);
    const r = await rectOf(b, `${card('image')} .cube__room`);
    // registered once, after the page's own handlers: it records whether the page stopped the link, then stops it itself
    await b.eval(`for (const t of ['click', 'auxclick']) addEventListener(t, (e) => { window.__v02.click ||= { type: e.type, prevented: e.defaultPrevented }; e.preventDefault(); })`);
    for (const [name, opts] of [['Ctrl+click', { ctrl: true }], ['Cmd+click', { meta: true }], ['Shift+click', { shift: true }], ['middle click', { button: 'middle' }]]) {
      await b.eval('window.__v02.click = null');
      await b.click(r.cx, r.y + r.h * 0.75, opts);
      await sleep(600);
      const got = await b.eval('window.__v02.click');
      const st = await state(b, 'image');
      const at = await where(b);
      s.ok('CH 6', `${name} stays a plain link`, Boolean(got) && got.prevented === false && st !== 'leaving' && at.endsWith('/nano-banana-studio/'), { got, state: st, at });
    }
    // a fresh load, so that the listeners above are gone. The two clicks are sent by the page itself: both must land
    // inside the 200 ms of the leaving, which two clicks sent from outside would not do for sure
    await chooser(b, site);
    const twice = await b.eval(`(() => { const a = document.querySelector('${card('image')}'), seen = [];
      addEventListener('click', (e) => { seen.push(e.defaultPrevented); if (seen.length === 2) e.preventDefault(); });
      a.click(); a.click(); return seen; })()`);
    s.ok('CH 6', 'a second click on a card that is leaving goes through as a plain link', JSON.stringify(twice) === '[true,false]', twice);
    await sleep(600);
    s.ok('CH 6', 'and the first click no longer leaves a departure waiting', (await where(b)).endsWith('/nano-banana-studio/'), await where(b));
    keep(b);
  } finally {
    await b.close();
  }
}

/** CH 2 and CH 7 at the usual wide sizes: with the Game card focused and awake, ring and tree keep their room. */
async function ring(site) {
  for (const [w, h] of [[1366, 768], [1440, 790], [1440, 900], [1536, 730], [1280, 720], [1366, 657]]) {
    const b = await openPage({ width: w, height: h, before: RECORD });
    try {
      await chooser(b, site);
      await park(b);
      await b.key('Tab'); await b.key('Tab');
      await waitState(b, 'game', 'awake');
      await sleep(1600);
      const m = await b.eval(`(() => {
        const box = (e) => e.getBoundingClientRect();
        const words = (q) => { const e = document.querySelector(q); if (getComputedStyle(e).display === 'none') return null; const r = document.createRange(); r.selectNodeContents(e); return box(r); };
        const c = box(document.querySelector('${card('game')}')), t = words('#title'), f = words('#footerLine'), tree = box(document.querySelector('.prop--tree img'));
        return { focus: document.activeElement?.dataset?.studio, title: c.top - 7 - t.bottom, footer: (f ? f.top : innerHeight) - (c.bottom + 7), treeTitle: tree.top - t.bottom, treeRing: tree.top - (c.top - 4) };
      })()`);
      s.ok('CH 7', `${w}x${h}: the focus ring clears the title and the footer line by 4 px`, m.focus === 'game' && m.title >= 4 && m.footer >= 4, m);
      s.ok('CH 2', `${w}x${h}: the awake tree clears the title by 4 px and stays inside the ring`, m.treeTitle >= 4 && m.treeRing >= 1, m);
      const sc = await scroll(b);
      s.ok('CH 2', `${w}x${h}: no scroll bar`, sc[0] <= sc[2] && sc[1] <= sc[3], sc);
      keep(b);
    } finally { await b.close(); }
  }
}

async function phone(site) {
  const b = await openPage({ width: 390, height: 844, touch: true, before: RECORD });
  try {
    await chooser(b, site);
    const boxes = { image: await extent(b, card('image')), game: await extent(b, card('game')), title: await extent(b, '#title') };
    s.ok('CH 3', 'phone: the two cards are stacked', Boolean(boxes.image && boxes.game) && boxes.game[1] >= boxes.image[3] - 2, boxes);
    s.ok('CH 3', 'phone: both cards and the title are whole inside 390x844', Object.values(boxes).every((x) => inside(x, 390, 844)), boxes);
    const sc = await scroll(b);
    s.ok('CH 3', 'phone: no scrolling in either direction', sc[0] <= 390 && sc[1] <= 844, sc);
    const phoneLine = await b.eval(`[...document.querySelectorAll('${card('image')} *')].some((e) => e.textContent.trim() === ${JSON.stringify(WORDS.phone)} && e.getClientRects().length > 0)`);
    s.ok('CH 1', `phone: the image card says "${WORDS.phone}"`, phoneLine, await text(b, card('image')));
    if (!has('nano-banana-studio/game-studio/index.html')) s.ok('CH 6', 'a tap opens the game studio', false, 'missing: nano-banana-studio/game-studio/index.html');
    else {
      const before = b.errors.length;
      await tap(b, `${card('game')} .cube__room`);
      try { await b.waitFor('location.pathname.endsWith("/nano-banana-studio/game-studio/")', 8000); } catch { /* reported */ }
      const at = await where(b);
      s.ok('CH 6', 'a tap opens the game studio', at.endsWith('/nano-banana-studio/game-studio/'), at);
      await sleep(800);
      b.errors.splice(before);
      await b.eval('history.back()');
      try { await b.waitFor('location.pathname.endsWith("/nano-banana-studio/")', 8000); } catch { /* reported */ }
      s.ok('CH 6', 'Back after a tap shows both cubes at rest', await atRest(b, 9000), { image: await state(b, 'image'), game: await state(b, 'game') });
    }
    keep(b);
  } finally {
    await b.close();
  }
}

async function low(site) {
  const b = await openPage({ width: 844, height: 390, touch: true, before: RECORD });
  try {
    await chooser(b, site);
    const boxes = { image: await extent(b, card('image')), game: await extent(b, card('game')) };
    s.ok('CH 3', 'low: the cards are side by side, inside the window', Boolean(boxes.image && boxes.game) && boxes.game[0] >= boxes.image[2] - 2 && Object.values(boxes).every((x) => inside(x, 844, 390)), boxes);
    const names = [await visible(b, `${card('image')} .card__name`), await visible(b, `${card('game')} .card__name`)];
    const lines = [await visible(b, `${card('image')} .card__line`), await visible(b, `${card('game')} .card__line`)];
    s.ok('CH 3', 'low: the names are shown', names.every(Boolean), names);
    s.ok('CH 3', 'low: the lines are hidden', lines.every((x) => !x), lines);
    keep(b);
  } finally {
    await b.close();
  }
}

async function reduced(site) {
  const b = await openPage({ width: 1440, height: 900, reduced: true, before: RECORD });
  try {
    await chooser(b, site, { settle: false });
    await park(b);
    const counts = [];
    for (const wait of [100, 600, 1500]) { await sleep(wait); counts.push(await running(b)); }
    s.ok('CH 8', 'no animation runs after the load', counts.every((c) => c === 0), counts);
    const first = [await moving(b, 'image'), await moving(b, 'game')];
    await sleep(1500);
    const then = [await moving(b, 'image'), await moving(b, 'game')];
    s.ok('CH 8', 'the cubes stand still', JSON.stringify(first) === JSON.stringify(then), { first, then });
    const c = await cells(b);
    const g = await gold(b);
    const d = await depths(b);
    s.ok('CH 8', 'the game cube stands awake: every tile right, the gold line whole', c.length > 0 && c.every((x) => x.turn === 0) && Boolean(g) && g.shown && Math.abs(g.offset) <= 0.5,
      { turned: c.filter((x) => x.turn !== 0).map((x) => x.at), gold: g });
    s.ok('CH 8', 'the image cube stands awake: the layers apart', depthsAre(d, 1), d);
    const r = await rectOf(b, `${card('game')} .cube__room`);
    await b.move(r.cx, r.y + r.h * 0.75);
    await sleep(300);
    const hover = await running(b);
    s.ok('CH 8', 'hovering starts no animation', hover === 0, hover);
    keep(b);
  } finally {
    await b.close();
  }
}

/** CH 1: "real links": they work with the page's scripts switched off. */
async function scriptless(site) {
  const b = await openPage({ width: 1440, height: 900 });
  try {
    await b.send('Emulation.setScriptExecutionDisabled', { value: true });
    for (const [k, folder] of [['image', 'image-studio'], ['game', 'game-studio']]) {
      await b.visit(site.at('nano-banana-studio/'));
      await sleep(700);
      const r = await rectOf(b, `${card(k)} .cube__room`) || await rectOf(b, card(k));
      if (!r) { s.ok('CH 1', `without scripts the ${k} card is a link`, false, 'no card'); continue; }
      await b.click(r.cx, r.cy);
      try { await b.waitFor(`location.pathname.endsWith('/nano-banana-studio/${folder}/')`, 6000); } catch { /* reported */ }
      const at = await where(b);
      s.ok('CH 1', `without scripts a click on the ${k} card opens ${folder}/`, at.endsWith(`/nano-banana-studio/${folder}/`), at);
    }
  } finally {
    await b.close();
  }
}

if (!has(CHOOSER)) {
  for (const id of IDS) s.ok(id, 'the chooser page exists', false, 'missing: ' + CHOOSER);
  s.finish();
} else {
  const site = await serveSite();
  try {
    // a part that stops fails every point it judges: what did not run is never "ok"
    const PARTS = [[wide, ['CH 1', 'CH 2', 'CH 4', 'CH 5', 'CH 7', 'CH 9', 'CH 10']], [ring, ['CH 2', 'CH 7']], [opening, ['CH 6']],
      [phone, ['CH 1', 'CH 3', 'CH 6']], [low, ['CH 3']], [reduced, ['CH 8']], [scriptless, ['CH 1']]];
    let stopped = false;
    for (const [part, ids] of PARTS) {
      try { await part(site); } catch (e) {
        stopped = true;
        for (const id of ids) s.ok(id, `the ${part.name} steps ran to their end`, false, String(e.message || e).slice(0, 300));
      }
    }
    if (stopped) s.notRun('CH 10', 'every chooser page', 'some steps stopped, so not every page was used');
    const hits = site.hits.filter((h) => h.path && !h.path.startsWith('/repo/')).map((h) => h.path);
    s.ok('CH 10', 'no request outside the site', !outside.length && !hits.length, { requests: outside.slice(0, 5), hits: hits.slice(0, 5) });
    s.ok('CH 10', 'no console error on any of the chooser pages', !errors.length, [...new Set(errors)].slice(0, 5));
  } finally {
    await site.close();
    s.finish();
  }
}

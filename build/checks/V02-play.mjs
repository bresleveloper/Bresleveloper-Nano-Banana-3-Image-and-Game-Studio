// V02-play.mjs - PLAY 1 to 12, WIN 1 to 7, PRG 1 to 5, ACC 1 to 5 and SAFE 1 to 6 and 8 of docs/v0.2/ACCEPTANCE.md:
// Sample 01 played in headless Chrome with real mouse, touch and key input. window.__game.state() is only read; the
// taps come from the checks' own solver (v02-solver.mjs). Words and numbers: DESIGN.md, typed in here.
//   node build/checks/V02-play.mjs                        (take the browser lock first)
//   node build/checks/V02-play.mjs --only=PLAY3,WIN       (a part; SAFE 4 and 5 then cover it only)
// Exit code: FAIL 1, NOT RUN 2, else 0.
import { suite, serveSite, has, press, tap, tapAt, rectOf, rectInFrame, sleep } from './v02-lib.mjs';
import * as V from './v02-solver.mjs';
import * as G from './v02-game.mjs';

const IDS = {
  'PLAY 1': 'the first view is the title over the solved 15-tile board, lit from start to tree; title and Play cover no tile (wide, phone)',
  'PLAY 2': 'Play opens level 1',
  'PLAY 3': 'all eight levels are won with clicks (and taps) only, each in its best number of turns; one tap before the end it is not won',
  'PLAY 4': 'the turn count equals the taps that turned something; ground, rooted and bridge taps change nothing; a pair costs 1',
  'PLAY 5': 'fast clicking loses nothing: 9 clicks on a corner, animations on, end one quarter turn further, Turns 9',
  'PLAY 6': 'the tile buttons lie over the drawn tiles within 1 px, without gaps, wide, phone and low, and after a resize',
  'PLAY 7': 'wide: start left, tree right; phone: start at the bottom, tree on top; tiles about 137 px and 79 px in the studio',
  'PLAY 8': 'Start again brings the starting angles and 0 turns',
  'PLAY 9': 'the map opens every level; the current one is marked; stars and their sum are right',
  'PLAY 10': 'level 4 the short way: won, no acorns, two stars, its own sentence',
  'PLAY 11': 'after level 8 with 24 of 24: The tree is full of nuts!, then Levels and Play again work',
  'PLAY 12': 'Again gives a new scramble that can be won (level 1 stays)',
  'WIN 1': 'order: last tile lands, ding (150 ms or more after), run (350 ms or more after the ding), arrival (2.3 s or more after the run), card (900 ms or more after the arrival)',
  'WIN 2': 'Michael passes the middle of every tile of the player\'s own trail, in order, and ends at the tree',
  'WIN 3': 'running pictures during the run, the happy one with a nut at the tree; nuts fall, chatter and the notes of the passed tiles are heard',
  'WIN 4': 'the card shows the right words, turns, best and stars, and covers neither Michael nor the tree (wide, phone, low); wide it is above the board and under the HUD buttons, on a phone and low 16 px from the bottom',
  'WIN 5': 'a tap after the ding goes straight to the card, with the same result, and the falling nuts are still heard',
  'WIN 6': 'tile clicks after the last tile change nothing',
  'WIN 7': 'Next level has the focus; Enter goes on',
  'PRG 1': 'stars, last level, sound and music choices survive a reload',
  'PRG 2': 'a worse result never lowers the stars',
  'PRG 3': 'with progress Play goes to the first level without a star (all starred: the one played last) and Levels is offered',
  'PRG 4': 'Clear my stars asks first, then clears',
  'PRG 5': 'storage blocked or broken: the game plays on, without an error',
  'ACC 1': 'level 2 is won with the keyboard alone (arrows, Enter, Enter for the next level); on the phone layout arrows follow what is seen',
  'ACC 2': 'R, H, M, N, L and Esc work; the focused tile has its ring',
  'ACC 3': 'tile labels say place, kind, openings, trail and acorn, and change after a turn; the live line speaks the trail and the win',
  'ACC 4': 'reduced motion: no idle moves, zoom or specks; level 2 can be won, Michael arrives, all sounds are asked for',
  'ACC 5': 'buttons have names; game buttons at least 48 px, tiles at least 44 px on the phone',
  'SAFE 1': 'no WebGL: the message of DESIGN 3.12 with a picture, not an empty page; the studio gets failed',
  'SAFE 2': 'WebGL lost during play: the same message, the studio told, no error storm',
  'SAFE 3': 'idle draws nothing: at ?anim=0 the frame count stands still for 3 s',
  'SAFE 4': 'no request outside the site in the whole run, and none to openrouter.ai',
  'SAFE 5': 'no console error or uncaught exception in the whole run',
  'SAFE 6': 'the test hook window.__game can be read but not used to change the game',
  'SAFE 8': 'the game listens only to its own parent on the same origin, and the studio only to its own frame',
};

const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean).map((s) => s.toUpperCase().replace(/\s/g, ''));
const selected = (id) => !only.length || only.some((o) => { const n = id.replace(' ', ''); return o === n || (!/\d/.test(o) && n.startsWith(o)); });

const S = suite('V02-play', { ids: Object.fromEntries(Object.entries(IDS).filter(([id]) => selected(id))) });
const site = await serveSite();
const ses = G.session(site);
const { idx } = V;

// a line as each thing is decided, so that a long run that is stopped still says what it saw
const progress = (id, text, pass, got) => console.log(`.. ${pass ? 'passed' : 'FAILED'} ${id}: ${text}${pass ? '' : ` :: ${String(JSON.stringify(got)).slice(0, 300)}`}`);
/** Results of one scenario; an id it never decided is failed with the scenario's error. */
function reporter() {
  const decided = new Set();
  const ok = (id, text, pass, got) => { decided.add(id); if (selected(id)) { S.ok(id, text, pass, got); progress(id, text, pass, got); } return pass; };
  return {
    decided,
    ok,
    notRun(id, text, why) { decided.add(id); if (selected(id)) S.notRun(id, text, why); },
    async part(id, text, fn) {
      try {
        const v = await fn();
        const [pass, got] = Array.isArray(v) ? v : [v, v];
        return ok(id, text, Boolean(pass), got);
      } catch (e) {
        return ok(id, text, false, e.message);
      }
    },
  };
}

// ---------------------------------------------------------------- helpers of the scenarios

const pressOn = (b, sel) => (b.touch ? tap(b, sel) : press(b, sel));
const cardRest = async (b) => {
  await G.until(b, "s.phase === 'card' && !s.busy", { timeout: 120000, what: 'the win card' });
  await b.waitFor("document.querySelectorAll('#card .star.is-on').length >= 1", 15000).catch(() => {});
  let prev = '';
  for (let k = 0; k < 40; k++) {
    await G.settle(b);
    const now = await b.eval(`JSON.stringify([document.querySelector('#card')?.getBoundingClientRect(), document.querySelectorAll('#card .star.is-on').length])`);
    if (now === prev) break;
    prev = now;
    await sleep(200);
  }
  return G.stateOf(b);
};

/** Where the win card stands in the window. */
const cardPlace = (b) => b.eval("(() => { const r = document.querySelector('#card').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, window: innerHeight }; })()");

async function cardClear(b, s, line, best, stars) {
  const card = await G.cardFacts(b);
  const boxes = await G.ink(b, '#card');
  const michael = G.overlaps(boxes, s.boxes.michael);
  const tree = G.overlaps(boxes, s.boxes.tree);
  const words = card.line === line && card.turns === `${best} turns. Best: ${best}.` && card.stars === stars;
  return [words && boxes.length > 0 && !michael.length && !tree.length, { card, overMichael: michael.slice(0, 2), overTree: tree.slice(0, 2) }];
}

const mapFacts = (b) => b.eval(`(() => { const cards = [...document.querySelectorAll('.map__card[data-level]')];
  return { levels: cards.map((c) => Number(c.dataset.level)), stars: cards.map((c) => c.querySelectorAll('.star.is-on').length),
    sum: (document.getElementById('starSum') || {}).textContent?.replace(/\\s+/g, ' ').trim() }; })()`);

/** The current level's card: aria-current, or a border, outline or shadow that no other card has. */
async function marked(b, level) {
  await b.move(2, 2);
  await G.settle(b);
  return b.eval(`(() => { document.activeElement?.blur();
    const cards = [...document.querySelectorAll('.map__card[data-level]')];
    const look = (e, p) => { const c = getComputedStyle(e, p); return [c.boxShadow, c.outlineStyle, c.outlineColor, c.outlineWidth, c.borderTopColor, c.borderTopWidth].join('|'); };
    const sig = (e) => [look(e, null), look(e, '::before'), look(e, '::after'), ...[...e.children].filter((x) => !x.matches('.star') && !x.querySelector('.star')).map((x) => look(x, null))].join('#');
    const aria = cards.filter((c) => c.hasAttribute('aria-current') && c.getAttribute('aria-current') !== 'false').map((c) => Number(c.dataset.level));
    const mine = cards.find((c) => Number(c.dataset.level) === ${level});
    const alone = Boolean(mine) && cards.every((c) => c === mine || sig(c) !== sig(mine));
    return { ok: (aria.length === 1 && aria[0] === ${level}) || (!aria.length && alone), aria, alone }; })()`);
}

const openMap = async (b) => { await pressOn(b, '#levelPill'); await G.until(b, "s.phase === 'map'", { what: 'the map' }); };
const pillBest = (b) => b.eval(`(() => { const e = document.getElementById('turnCount'); return { best: e.dataset.best ?? null, shown: /best/.test(getComputedStyle(e, '::after').content), text: e.textContent.trim() }; })()`);

/** Stored progress set up before the first load, once per tab. */
const stored = (value) => `(() => { try { if (!sessionStorage.getItem('v02set')) { localStorage.setItem('${G.STORE_KEY}', ${JSON.stringify(value)}); sessionStorage.setItem('v02set', '1'); } } catch {} })();`;
const progressOf = (stars, last) => JSON.stringify({ v: 1, stars, last, sfx: true, music: true, wind: true });

// ---------------------------------------------------------------- the title and the whole game

async function titleChecks(R, b, size, label) {
  await R.part('PLAY 1', `${label}: the title board, all 15 tiles joined and lit, title and Play in words`, async () => {
    const s = await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
    const T = V.boardFromTrail();
    const bad = [];
    if (s.trail.tiles.join() !== T.tiles.join()) bad.push(`trail ${s.trail.tiles.join(' ')}`);
    if (!s.trail.won || s.lit !== 15) bad.push(`won ${s.trail.won}, lit ${s.lit}`);
    const off = T.tiles.filter((i) => V.openings(T.board.kinds[i], s.angles[i]) !== T.sides[i]);
    if (off.length) bad.push(`tiles not joined: ${off.join(' ')}`);
    if (s.theme !== 'morning') bad.push(`theme ${s.theme}`);
    const title = await G.textOf(b, '#title');
    if (!/Nuts for Michael/.test(title || '')) bad.push(`title says ${title}`);
    if (!(await G.visible(b, '#btnPlay')) || (await G.textOf(b, '#btnPlay')) !== 'Play') bad.push('no Play button');
    if (await G.visible(b, '#btnLevels')) bad.push('Levels offered without progress');
    return [!bad.length, bad];
  });
  await R.part('PLAY 1', `${label}: neither the title nor Play covers a tile`, async () => {
    const s = await G.steady(b);
    const boxes = await G.ink(b, '#title, #btnPlay, #btnLevels');
    const bad = [];
    s.tileRects.forEach((r, i) => {
      const over = G.overlaps(boxes, r);
      if (over.length) bad.push(`${G.tileName(i)} under ${over[0].what}`);
      if (r[0] < -1 || r[1] < -1 || r[0] + r[2] > size.width + 1 || r[1] + r[3] > size.height + 1) bad.push(`${G.tileName(i)} outside the window`);
    });
    if (!boxes.length) bad.push('nothing of the title is painted');
    return [!bad.length, bad.slice(0, 5)];
  });
  await R.part('PLAY 2', `${label}: Play opens level 1, with its start board and 0 turns`, async () => {
    await pressOn(b, '#btnPlay');
    const s = await G.until(b, "s.level === 1 && s.phase === 'play' && !s.busy", { timeout: 60000, what: 'level 1' });
    const pill = await G.textOf(b, '#levelPill');
    return [s.angles.join('') === G.startAngles(1) && s.turns === 0 && /Level 1\b/.test(pill || ''), { angles: s.angles.join(''), turns: s.turns, pill }];
  });
}

/** Levels 1 to 8 through Next level; true when all were won. */
async function allLevels(R, b, label) {
  for (let n = 1; n <= 8; n++) {
    const text = `${label}: level ${n}`;
    const best = V.EXPECTED.best[n - 1];
    const won = await R.part('PLAY 3', `${text} won in its best number of turns, not one tap before`, async () => {
      const s0 = await G.until(b, `s.level === ${n} && s.phase === 'play' && !s.busy`, { timeout: 60000, what: `level ${n}` });
      const pill = await pillBest(b);
      R.ok('PLAY 3', `${text}: the turns pill holds the best, seen on a wide screen only`, pill.best === String(best) && pill.text === 'Turns 0' && pill.shown === (s0.layout === 'wide'), pill);
      const r = await G.playOut(b);
      const s = await cardRest(b);
      const card = await G.cardFacts(b);
      const bad = [];
      if (s0.angles.join('') !== G.startAngles(n)) bad.push(`starts at ${s0.angles.join('')}, the table says ${G.startAngles(n)}`);
      if (r.need !== best) bad.push(`${r.need} taps needed, the table says ${best}`);
      if (r.before.won || r.before.phase !== 'play') bad.push(`won before the last tap (phase ${r.before.phase})`);
      if (!s.trail.won) bad.push('the trail is not whole on the card');
      R.ok('PLAY 4', `${text}: turns equal the taps that turned something`, s.turns === r.need, { turns: s.turns, taps: r.need });
      R.ok('WIN 4', `${text}: the card's words, turns, best and three stars`, card.line === 'Perfect trail!' && card.turns === `${best} turns. Best: ${best}.` && card.stars === 3, card);
      R.ok('PLAY 9', `${text}: three stars are kept`, s.stars[n - 1] === 3, s.stars);
      return [!bad.length, bad];
    });
    if (!won) return false;
    if (n < 8) await pressOn(b, '#btnNext');
  }
  return true;
}

async function theEnding(R, b) {
  await R.part('PLAY 11', 'level 8 offers The end; with 24 of 24 it says The tree is full of nuts!', async () => {
    const card = await G.cardFacts(b);
    if (card.next !== 'The end') return [false, `the main button says ${card.next}`];
    await pressOn(b, '#btnNext');
    await G.until(b, "s.phase === 'end'", { what: 'the ending' });
    await b.waitFor("/The tree is full of nuts!/.test((document.getElementById('end') || {}).textContent || '')", 30000);
    const s = await G.stateOf(b);
    return [(await G.visible(b, '#end')) && s.stars.reduce((p, q) => p + q, 0) === 24, s.stars];
  });
  await R.part('PLAY 11', 'Levels on the ending opens the map', async () => {
    await pressOn(b, '#btnEndLevels');
    await G.until(b, "s.phase === 'map'", { what: 'the map' });
    return true;
  });
  await R.part('PLAY 9', 'the map with all won: three stars on every card, 24 of 24 stars', async () => {
    const m = await mapFacts(b);
    return [m.stars.length === 8 && m.stars.every((n) => n === 3) && m.sum === '24 of 24 stars', m];
  });
  await R.part('PLAY 11', 'level 8 again from the map, The end, then Play again starts over', async () => {
    await pressOn(b, '.map__card[data-level="8"]');
    await G.until(b, "s.level === 8 && s.phase === 'play' && !s.busy", { timeout: 60000, what: 'level 8 again' });
    await G.playOut(b);
    await cardRest(b);
    await pressOn(b, '#btnNext');
    await G.until(b, "s.phase === 'end' && !s.busy", { what: 'the ending again' });
    await pressOn(b, '#btnEndAgain');
    const s = await G.until(b, "s.phase !== 'end' && !s.busy", { timeout: 60000, what: 'Play again' });
    return [(s.level === 1 && (s.phase === 'play' || s.phase === 'intro')) || s.phase === 'title', { phase: s.phase, level: s.level }];
  });
}

async function campaignWide(R) {
  const b = await ses.open({ ...G.WIDE, query: '?anim=0', label: 'wide campaign' });
  await titleChecks(R, b, G.WIDE, 'wide');
  if (await allLevels(R, b, 'wide, mouse')) await theEnding(R, b);
  else throw new Error('the wide campaign stopped early');
}

async function campaignPhone(R) {
  const b = await ses.open({ ...G.PHONE, query: '?anim=0', label: 'phone campaign' });
  await titleChecks(R, b, G.PHONE, 'phone');
  if (!(await allLevels(R, b, 'phone, taps'))) throw new Error('the phone campaign stopped early');
}

// ---------------------------------------------------------------- the map, level 4, Start again, blocked tiles, fast taps

async function mapScenario(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=1&anim=0', label: 'map' });
  await G.until(b, "s.phase === 'play' && !s.busy");
  await R.part('PLAY 9', 'the level pill opens the map: eight cards, no stars, 0 of 24 stars, level 1 marked', async () => {
    await openMap(b);
    const m = await mapFacts(b);
    const mark = await marked(b, 1);
    return [m.levels.join() === '1,2,3,4,5,6,7,8' && m.stars.every((n) => n === 0) && m.sum === '0 of 24 stars' && mark.ok, { ...m, mark }];
  });
  await R.part('PLAY 9', 'every card opens its level without any progress, and the map marks it', async () => {
    const bad = [];
    for (const n of [8, 5, 2, 7, 4, 3, 6, 1]) {
      await pressOn(b, `.map__card[data-level="${n}"]`);
      await G.until(b, `s.level === ${n} && s.phase === 'play' && !s.busy`, { timeout: 60000, what: `level ${n} from the map` });
      await openMap(b);
      if (!(await marked(b, n)).ok) bad.push(`level ${n} is not marked`);
    }
    return [!bad.length, bad];
  });
  await R.part('PLAY 9', 'after winning levels 1 and 2: three stars on cards 1 and 2, 6 of 24 stars, level 3 marked', async () => {
    await pressOn(b, '.map__card[data-level="1"]');
    await G.until(b, "s.level === 1 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    for (let k = 0; k < 2; k++) {
      await G.playOut(b);
      await cardRest(b);
      await pressOn(b, '#btnNext');
    }
    await G.until(b, "s.level === 3 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    await openMap(b);
    const m = await mapFacts(b);
    const mark = await marked(b, 3);
    return [m.stars.join() === '3,3,0,0,0,0,0,0' && m.sum === '6 of 24 stars' && mark.ok, { ...m, mark }];
  });
}

async function shortWay(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=4&anim=0', label: 'level 4 short way' });
  await R.part('PLAY 10', 'level 4 the short way: 12 turns, no acorns, two stars, its own sentence', async () => {
    const r = await G.playOut(b, { choose: (board, angles) => V.solve(board, angles).find((x) => x.acorns === 0) });
    const s = await cardRest(b);
    const card = await G.cardFacts(b);
    return [r.need === 12 && s.acorns.got === 0 && s.turns === 12 && card.stars === 2
      && card.line === 'He made it, but the acorns are still out there.' && /^12 turns\./.test(card.turns || ''), { taps: r.need, acorns: s.acorns, turns: s.turns, card }];
  });
}

async function startAgain(R) {
  for (const [query, level, label] of [['?level=2&anim=0', 2, 'level 2'], ['?level=3&seed=5&anim=0', 3, 'level 3 scrambled by seed 5']]) {
    const b = await ses.open({ ...G.WIDE, query, label });
    await R.part('PLAY 8', `${label}: Start again brings the starting angles and 0 turns`, async () => {
      const s0 = await G.until(b, "s.phase === 'play' && !s.busy");
      if (query.includes('seed') && s0.angles.join('') === G.startAngles(level)) return [false, 'seed=5 shows the board of the table'];
      const board = V.boardOf(V.TABLE[level - 1]);
      for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].filter((k) => V.turnable(board, k)).slice(0, 3)) await G.turnTap(b, i);
      const mid = await G.stateOf(b);
      await pressOn(b, '#btnRestart');
      const s = await G.until(b, 's.turns === 0 && !s.busy', { what: 'the turns back at 0' });
      return [s.angles.join('') === s0.angles.join('') && mid.angles.join('') !== s0.angles.join('') && mid.turns === 3,
        { start: s0.angles.join(''), after3: mid.angles.join(''), again: s.angles.join('') }];
    });
    await ses.close(b);
  }
}

async function stillTiles(R) {
  for (const [n, tiles, what] of [[1, [idx(0, 0), idx(4, 2)], 'ground'], [6, [idx(1, 1), idx(2, 1), idx(4, 1)], 'rooted'], [7, [idx(2, 1)], 'bridge']]) {
    const b = await ses.open({ ...G.WIDE, query: `?level=${n}&anim=0`, label: `level ${n} ${what}` });
    await R.part('PLAY 4', `taps on ${what} tiles change nothing (level ${n})`, async () => {
      const s0 = await G.until(b, "s.phase === 'play' && !s.busy");
      for (const i of tiles) await G.tapTile(b, i);
      await G.settle(b, 4);
      const s = await G.until(b, '!s.busy');
      return [s.angles.join('') === s0.angles.join('') && s.turns === 0, { turns: s.turns, angles: s.angles.join('') }];
    });
    await ses.close(b);
  }
  const b = await ses.open({ ...G.WIDE, query: '?level=8&anim=0', label: 'level 8 pair' });
  await R.part('PLAY 4', 'one tap turns a linked pair together and counts 1 (level 8); Turns 1 shown', async () => {
    const s0 = await G.until(b, "s.phase === 'play' && !s.busy");
    const s = await G.turnTap(b, idx(1, 0));
    const want = V.turnTile(V.boardOf(V.TABLE[7]), s0.angles, idx(1, 0)).angles.join('');
    const text = await G.textOf(b, '#turnCount');
    return [s.angles.join('') === want && s.turns === 1 && text === 'Turns 1', { turns: s.turns, angles: s.angles.join(''), want, text }];
  });
}

async function fastClicks(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=2', label: 'fast clicks' });
  await R.part('PLAY 5', '9 clicks on the corner (1,0) as fast as they go, animations on', async () => {
    const s0 = await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    const i = idx(1, 0);
    const r = await rectOf(b, G.tileSel(i), { scroll: false });
    await b.move(r.cx, r.cy);
    const send = (type, buttons) => b.send('Input.dispatchMouseEvent', { type, x: r.cx, y: r.cy, button: 'left', buttons, clickCount: 1 });
    const all = [];
    for (let k = 0; k < 9; k++) all.push(send('mousePressed', 1), send('mouseReleased', 0));
    await Promise.all(all);
    await G.until(b, 's.turns >= 9 && !s.busy', { timeout: 120000, what: 'nine turns' });
    await G.settle(b, 4);
    const s = await G.until(b, '!s.busy', { timeout: 60000 });
    let want = s0.angles;
    for (let k = 0; k < 9; k++) want = V.turnTile(V.boardOf(V.TABLE[1]), want, i).angles;
    const text = await G.textOf(b, '#turnCount');
    return [s.turns === 9 && s.angles.join('') === want.join('') && text === 'Turns 9', { turns: s.turns, angles: s.angles.join(''), want: want.join(''), text }];
  });
}

// ---------------------------------------------------------------- the buttons over the tiles, the layouts

function overlayProblems(s, boxes) {
  const bad = [];
  boxes.forEach((q, i) => {
    if (!q) { bad.push(`no button for ${G.tileName(i)}`); return; }
    const off = Math.max(...q.map((v, k) => Math.abs(v - s.tileRects[i][k])));
    if (off > 1.01) bad.push(`${G.tileName(i)} is ${off.toFixed(1)} px off`);
  });
  for (let i = 0; i < 15; i++) {
    for (const j of [V.col(i) < 4 ? i + 1 : -1, V.row(i) < 2 ? i + 5 : -1]) {
      if (j < 0 || !boxes[i] || !boxes[j]) continue;
      const [a, c] = [boxes[i], boxes[j]];
      const acrossX = Math.abs(a[1] - c[1]) <= 1.01 && Math.min(Math.abs(a[0] + a[2] - c[0]), Math.abs(c[0] + c[2] - a[0])) <= 1.01;
      const acrossY = Math.abs(a[0] - c[0]) <= 1.01 && Math.min(Math.abs(a[1] + a[3] - c[1]), Math.abs(c[1] + c[3] - a[1])) <= 1.01;
      if (!acrossX && !acrossY) bad.push(`a gap or overlap between ${G.tileName(i)} and ${G.tileName(j)}`);
    }
  }
  return bad;
}

function layoutProblems(s, layout, size) {
  const bad = [];
  if (s.layout !== layout) bad.push(`layout ${s.layout}`);
  const c = (i, k) => s.tileRects[i][k] + s.tileRects[i][k + 2] / 2;
  for (let i = 0; i < 15; i++) {
    if (V.col(i) < 4 && !(layout === 'wide' ? c(i + 1, 0) > c(i, 0) : c(i + 1, 1) < c(i, 1))) bad.push(`column order at ${G.tileName(i)}`);
    if (V.row(i) < 2 && !(layout === 'wide' ? c(i + 5, 1) > c(i, 1) : c(i + 5, 0) > c(i, 0))) bad.push(`row order at ${G.tileName(i)}`);
  }
  const left = Math.min(...s.tileRects.map((r) => r[0]));
  const right = Math.max(...s.tileRects.map((r) => r[0] + r[2]));
  const top = Math.min(...s.tileRects.map((r) => r[1]));
  const bottom = Math.max(...s.tileRects.map((r) => r[1] + r[3]));
  const [mx, my, mw, mh] = s.boxes.michael;
  const [tx, ty, tw, th] = s.boxes.tree;
  if (s.michael.at !== 'start') bad.push(`Michael at ${s.michael.at}`);
  if (layout === 'wide') {
    if (!(mx + mw / 2 < left)) bad.push('Michael is not left of the board');
    if (!(tx + tw / 2 > right)) bad.push('the tree is not right of the board');
  } else {
    if (!(my + mh > bottom && my + mh / 2 > bottom - s.tileRects[0][3] / 2)) bad.push('Michael is not under the board');
    if (!(ty + th / 2 < top)) bad.push('the tree is not above the board');
  }
  if (s.tileRects.some((r) => r[0] < -1 || r[1] < -1 || r[0] + r[2] > size[0] + 1 || r[1] + r[3] > size[1] + 1)) bad.push('a tile outside the window');
  return bad.slice(0, 5);
}

async function overlayScenario(R) {
  const at = async (b, label, layout, size) => {
    try {
      await b.waitFor(`window.__game.state().layout === '${layout}'`, 15000).catch(() => {});
      const s = await G.steady(b);
      const boxes = await G.tileBoxes(b);
      const over = overlayProblems(s, boxes);
      R.ok('PLAY 6', `${label}: buttons over the tiles within 1 px, no gaps`, !over.length, over.slice(0, 4));
      const place = layoutProblems(s, layout, size);
      R.ok('PLAY 7', `${label}: ${layout === 'wide' ? 'start left, tree right' : 'start at the bottom, tree on top'}`, !place.length, place);
    } catch (e) {
      R.ok('PLAY 6', label, false, e.message);
      R.ok('PLAY 7', label, false, e.message);
    }
  };
  const b = await ses.open({ ...G.WIDE, query: '?level=3&anim=0', label: 'overlay' });
  await G.until(b, "s.phase === 'play' && !s.busy");
  for (const [w, h, layout, label] of [[1440, 900, 'wide', 'wide'], [844, 390, 'wide', 'low, after a resize'], [390, 844, 'tall', 'phone size, after a resize'], [1440, 900, 'wide', 'wide again']]) {
    await b.resize(w, h);
    await at(b, label, layout, [w, h]);
  }
  for (const [size, layout, label] of [[G.PHONE, 'tall', 'phone'], [G.LOW, 'wide', 'low']]) {
    const p = await ses.open({ ...size, query: '?level=3&anim=0', label });
    await G.until(p, "s.phase === 'play' && !s.busy");
    await at(p, label, layout, [size.width, size.height]);
  }
  const n = await ses.open({ width: 900, height: 600, query: '?level=5&anim=0', label: 'narrow wide' });
  await R.part('PLAY 7', 'at 900x600 the pills and round buttons stand apart with the best shown; at 932x430 it is not shown', async () => {
    await G.steady(n);
    const row = await n.eval(`['#levelPill', '.counters', '.tools'].map((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.right]; })`);
    const wide = await pillBest(n);
    await n.resize(932, 430);
    await G.steady(n);
    const low = await pillBest(n);
    return [wide.shown && row[0][1] < row[1][0] && row[1][1] < row[2][0] && !low.shown, { row, wide, low }];
  });
}

async function inStudio(R) {
  if (!has(G.STUDIO_PAGE)) {
    R.notRun('PLAY 7', 'tile size inside the studio', `${G.STUDIO_PAGE} is not there yet`);
    return;
  }
  for (const [size, px, layout] of [[G.WIDE, 137, 'wide'], [G.PHONE, 79, 'tall']]) {
    await R.part('PLAY 7', `in the studio at ${size.width}x${size.height}: tiles about ${px} px, 10% either way, ${layout}`, async () => {
      const b = await ses.open({ ...size, url: site.at(G.STUDIO_PAGE) + '#/p/sample-01', wait: false, label: `studio ${size.width}` });
      const frame = '#gameFrame';
      await G.until(b, "s.phase !== 'loading'", { frame, timeout: 60000, what: 'the game in the studio' });
      if ((await G.stateOf(b, frame)).phase === 'title') {
        const r = await rectInFrame(b, frame, '#btnPlay');
        await tapAt(b, r.cx, r.cy);
      }
      let s = await G.until(b, "s.phase === 'play' && !s.busy", { frame, timeout: 60000, what: 'a level in the studio' });
      for (let k = 0; k < 20; k++) {
        await sleep(300);
        const next = await G.stateOf(b, frame);
        if (next.tilePx === s.tilePx && !next.busy) break;
        s = next;
      }
      return [Math.abs(s.tilePx - px) <= px * 0.1 && s.layout === layout, { tilePx: s.tilePx, layout: s.layout }];
    });
  }
}

// ---------------------------------------------------------------- the win

let shownMarks = null;

async function winShow(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=2', label: 'win show' });
  await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
  await G.startSampler(b, "(s) => ({ phase: s.phase, pose: s.michael.pose, run: s.marks.run, arrive: s.marks.arrive })", 15);
  let r = null;
  let s = null;
  await R.part('WIN 1', 'level 2 is won with animations on and the card comes', async () => {
    r = await G.playOut(b);
    s = await cardRest(b);
    return true;
  });
  if (!s) throw new Error('level 2 was not won with animations on');
  const log = await G.samples(b);
  await G.stopSampler(b);
  shownMarks = s.marks;
  await R.part('WIN 1', 'landed, ding 150 ms or more later, run 350 ms or more after it, arrival 2.3 s or more after the run, card 900 ms or more after the arrival', async () => {
    const m = s.marks;
    const all = [m.landed, m.ding, m.run, m.arrive, m.card];
    return [all.every((x) => typeof x === 'number') && m.ding - m.landed >= 149 && m.run - m.ding >= 349 && m.arrive > m.run && m.card > m.arrive
      && m.arrive - m.run >= 2300 && m.card - m.arrive >= 895, m];
  });
  R.ok('WIN 2', 'visited is the player\'s own trail, in order, and Michael is at the goal',
    s.michael.visited.join() === s.trail.tiles.join() && s.trail.tiles.join() === r.sol.tiles.join() && s.michael.at === 'goal',
    { visited: s.michael.visited, trail: s.trail.tiles, at: s.michael.at });
  const running = log.filter((x) => x.run > 0 && !(x.arrive >= x.run)).map((x) => x.pose);
  if (!running.length) R.notRun('WIN 3', 'running pictures', 'the run passed between two looks at the state');
  else R.ok('WIN 3', 'run-a or run-b while he runs', running.some((p) => p === 'run-a' || p === 'run-b'), [...new Set(running)]);
  R.ok('WIN 3', 'the happy picture with the nut at the tree', s.michael.pose === 'cheer', s.michael.pose);
  R.ok('WIN 3', 'ding, the notes of the passed tiles, chatter and the falling nuts are heard', ['ding', 'pass', 'nuts'].every((n) => s.audio.log.includes(n)) && s.audio.log.some((n) => n === 'chatter' || n === 'chatterShort'), s.audio.log.slice(-25));
  await R.part('WIN 4', 'wide: words, 11 turns, best 11, three stars; Michael and the tree uncovered', () => cardClear(b, s, 'Perfect trail!', 11, 3));
  await R.part('WIN 4', 'wide: the card is above the first row of tiles and below the HUD buttons', async () => {
    const card = await cardPlace(b);
    const hud = await b.eval("Math.max(...['levelPill', 'btnHint', 'btnRestart', 'btnSound', 'btnMusic'].map((id) => document.getElementById(id)?.getBoundingClientRect().bottom || 0))");
    const board = s.tileRects[0][1];
    return [card.height > 0 && hud > 0 && card.top >= hud && card.bottom <= board, { cardTop: Math.round(card.top), cardBottom: Math.round(card.bottom), hudBottom: Math.round(hud), boardTop: Math.round(board) }];
  });
  await R.part('WIN 7', 'Next level has the focus and Enter opens level 3', async () => {
    const focus = await b.eval('document.activeElement ? document.activeElement.id : null');
    await b.key('Enter');
    await G.until(b, "s.level === 3 && s.phase === 'play'", { timeout: 60000, what: 'level 3 after Enter' });
    return [focus === 'btnNext', focus];
  });
}

/** WIN 6 with the card up: a tap or click on where a tile is changes nothing. */
async function tapOnCard(R, b, label) {
  await R.part('WIN 6', `${label}: a tap on a tile while the card is up changes nothing`, async () => {
    const s0 = await G.stateOf(b);
    const board = V.boardOf(V.TABLE[s0.level - 1]);
    const i = [...Array(15).keys()].find((k) => V.turnable(board, k));
    await G.tapTile(b, i, { cover: false });
    await G.settle(b, 4);
    const s = await G.stateOf(b);
    return [s.phase === 'card' && s.angles.join('') === s0.angles.join('') && s.turns === s0.turns, { phase: s.phase, turns: s.turns, angles: s.angles.join('') }];
  });
}

async function winSkip(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=2', label: 'win skip' });
  const s0 = await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
  const board = V.boardOf(V.TABLE[1]);
  const sol = V.bestSolution(board, s0.angles, false);
  const taps = V.tapsFor(board, s0.angles, sol);
  let final = s0.angles;
  for (const i of taps) final = V.turnTile(board, final, i).angles;
  const last = taps[taps.length - 1];
  const other = sol.tiles.find((i) => i !== last);
  await b.eval("window.__v02tap = null; addEventListener('pointerdown', () => { if (window.__v02tap === null) window.__v02tap = performance.now(); }, true)");
  for (const i of taps.slice(0, -1)) await G.turnTap(b, i);
  await G.tapTile(b, last);
  await G.tapTile(b, other, { cover: false });
  await R.part('WIN 6', 'a second tap right after the winning one turns nothing', async () => {
    const s = await G.until(b, "s.phase !== 'play'", { timeout: 30000, what: 'the win' });
    return [s.angles.join('') === final.join('') && s.turns === taps.length, { turns: s.turns, want: taps.length, angles: s.angles.join(''), final: final.join('') }];
  });
  await b.waitFor("(() => { const s = window.__game.state(); return s.phase === 'card' || (s.marks.ding > 0 && performance.now() - s.marks.ding >= 360); })()", 60000, 20);
  const [phase, tapped] = await b.eval('[window.__game.state().phase, performance.now()]');
  if (phase === 'card') R.notRun('WIN 5', 'a tap after the ding', 'the card came before a tap could be sent');
  else await R.part('WIN 5', 'a tap after the ding brings the card at once, with the same result', async () => {
    const r = await rectOf(b, G.tileSel(idx(2, 1)), { scroll: false });
    await b.eval('window.__v02tap = null');
    await tapAt(b, r.cx, r.cy);
    const s = await cardRest(b);
    R.ok('WIN 5', 'the falling nuts are asked for after the skip too', s.audio.log.includes('nuts'), s.audio.log.slice(-12));
    const card = await G.cardFacts(b);
    const at = (await b.eval('window.__v02tap')) ?? tapped;
    const whole = shownMarks ? shownMarks.card - shownMarks.ding : 2100;
    const left = whole - (at - s.marks.ding);
    const after = s.marks.card - at;
    const same = s.turns === taps.length && s.angles.join('') === final.join('') && card.stars === 3 && s.michael.at === 'goal' && s.trail.won;
    if (left < 900) {
      R.notRun('WIN 5', 'a tap after the ding brings the card at once', `the tap reached the page with only ${Math.round(left)} ms of the run left`);
      return same;
    }
    return [same && after < 0.6 * left, { cardAfterTapMs: Math.round(after), runLeftWithoutTheTapMs: Math.round(left), turns: s.turns, stars: card.stars, at: s.michael.at }];
  });
  await ses.close(b); // one game at a time, so that the tap below is quick
  await skipAtArrival(R);
}

/** WIN 5 once more: the tap lands between the arrival and the knocks of the nuts, which would come 400 ms after it. */
async function skipAtArrival(R) {
  await R.part('WIN 5', 'a tap within 400 ms after the arrival brings the card at once, and the nuts are still asked for', async () => {
    const b = await ses.open({ ...G.WIDE, query: '?level=2', label: 'win skip at the arrival' });
    await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    const r = await rectOf(b, G.tileSel(idx(2, 1)), { scroll: false });
    await b.eval("addEventListener('pointerdown', () => { window.__v02tap = performance.now(); }, true)");
    await G.playOut(b);
    await b.waitFor("(() => { const s = window.__game.state(); return s.phase === 'card' || s.marks.arrive > 0; })()", 60000, 20);
    await tapAt(b, r.cx, r.cy);
    const s = await cardRest(b);
    const at = (await b.eval('window.__v02tap')) - s.marks.arrive;
    if (!(at >= 0 && at < 400)) {
      R.notRun('WIN 5', 'a tap within 400 ms after the arrival', `the tap reached the page ${Math.round(at)} ms after the arrival`);
      return true;
    }
    const card = s.marks.card - s.marks.arrive; // under 895: the tap brought it, not its own time
    return [s.audio.log.includes('nuts') && card < 895, { tapMsAfterArrival: Math.round(at), cardMsAfterArrival: Math.round(card), heard: s.audio.log.slice(-12) }];
  });
}

async function cardSizes(R) {
  for (const size of [G.PHONE, G.LOW]) {
    const b = await ses.open({ ...size, query: '?level=2&anim=0', label: `card ${size.width}x${size.height}` });
    await R.part('WIN 4', `${size.width}x${size.height}: the words, and Michael and the tree uncovered`, async () => {
      await G.playOut(b);
      const s = await cardRest(b);
      return cardClear(b, s, 'Perfect trail!', 11, 3);
    });
    await R.part('WIN 4', `${size.width}x${size.height}: the card's bottom is 16 px from the window's edge`, async () => {
      const card = await cardPlace(b);
      const gap = card.window - card.bottom;
      return [card.height > 0 && Math.abs(gap - 16) <= 2, { gapPx: Math.round(gap * 10) / 10 }];
    });
    await tapOnCard(R, b, `${size.width}x${size.height}`);
  }
}

async function playAgain(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=2&anim=0', label: 'again' });
  await R.part('PLAY 12', 'Again on level 2: another board, solvable, not won, won again with its own best', async () => {
    await G.playOut(b);
    await cardRest(b);
    await pressOn(b, '#btnAgain');
    const s = await G.until(b, "s.level === 2 && s.phase === 'play' && s.turns === 0 && !s.busy", { timeout: 60000, what: 'level 2 again' });
    const board = V.boardOf(V.TABLE[1]);
    if (s.angles.join('') === G.startAngles(2)) return [false, 'the same board again'];
    if (V.trace(board, s.angles).won || !V.solve(board, s.angles).length) return [false, { angles: s.angles.join(''), why: 'won or unsolvable' }];
    const best = V.best(board, s.angles, false);
    const pill = await pillBest(b);
    R.ok('PLAY 12', "the turns pill holds the scramble's own best", pill.best === String(best) && pill.shown, { best, pill });
    const r = await G.playOut(b);
    await cardRest(b);
    const card = await G.cardFacts(b);
    return [r.need === best && card.stars === 3 && card.turns === `${best} turns. Best: ${best}.`, { best, taps: r.need, card }];
  });
  const b1 = await ses.open({ ...G.WIDE, query: '?level=1&anim=0', label: 'again level 1' });
  await R.part('PLAY 12', 'Again on level 1 gives the same board', async () => {
    await G.playOut(b1);
    await cardRest(b1);
    await pressOn(b1, '#btnAgain');
    const s = await G.until(b1, "s.level === 1 && s.phase === 'play' && s.turns === 0 && !s.busy", { timeout: 60000, what: 'level 1 again' });
    return [s.angles.join('') === G.startAngles(1), s.angles.join('')];
  });
}

// ---------------------------------------------------------------- progress

async function reloadProgress(R) {
  const b = await ses.open({ ...G.WIDE, query: '?anim=0', label: 'progress' });
  const named = { on: [], off: [] };
  const read = () => b.eval(`JSON.parse(localStorage.getItem('${G.STORE_KEY}'))`);
  await R.part('PRG 1', 'level 1 won, sound and music off, then a reload keeps stars, last level and both choices', async () => {
    await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await pressOn(b, '#btnPlay');
    await G.playOut(b);
    await cardRest(b);
    await pressOn(b, '#btnNext');
    await G.until(b, "s.level === 2 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    await G.turnTap(b, [...Array(15).keys()].find((k) => V.turnable(V.boardOf(V.TABLE[1]), k))); // level 2 is now the one played last
    named.on = [await G.nameOf(b, '#btnSound'), await G.nameOf(b, '#btnMusic')];
    await pressOn(b, '#btnSound');
    await pressOn(b, '#btnMusic');
    await G.until(b, 's.audio.sfx === false && s.audio.music === false', { what: 'sound and music off' });
    named.off = [await G.nameOf(b, '#btnSound'), await G.nameOf(b, '#btnMusic')];
    const before = await read();
    await b.reload();
    const s = await G.until(b, "s.phase === 'title' && !s.busy", { timeout: 60000, what: 'the title after a reload' });
    const after = await read();
    return [s.stars.join() === '3,0,0,0,0,0,0,0' && s.audio.sfx === false && s.audio.music === false && before?.last === 2 && after?.last === 2,
      { stars: s.stars, audio: { sfx: s.audio.sfx, music: s.audio.music }, lastBefore: before?.last, lastAfter: after?.last }];
  });
  await R.part('PRG 3', 'with progress the title offers Levels, and Play opens level 2', async () => {
    const levels = (await G.visible(b, '#btnLevels')) && (await G.textOf(b, '#btnLevels'));
    await pressOn(b, '#btnPlay');
    const s = await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    return [levels === 'Levels' && s.level === 2, { levels, level: s.level }];
  });
  await R.part('PRG 1', 'the two buttons are named Sound on/off and Music on/off, change with the choice and keep it', async () => {
    const after = [await G.nameOf(b, '#btnSound'), await G.nameOf(b, '#btnMusic')];
    const sound = [named.on[0], named.off[0]];
    const music = [named.on[1], named.off[1]];
    const good = sound.every((n) => /^Sound (on|off)$/.test(n || '')) && sound[0] !== sound[1]
      && music.every((n) => /^Music (on|off)$/.test(n || '')) && music[0] !== music[1] && after.join() === named.off.join();
    return [good, { on: named.on, off: named.off, afterReload: after }];
  });
  await R.part('PRG 2', 'level 1 again with 10 turns gets one star and keeps three, also after a reload', async () => {
    await openMap(b);
    await pressOn(b, '.map__card[data-level="1"]');
    await G.until(b, "s.level === 1 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    for (let k = 0; k < 8; k++) await G.turnTap(b, idx(2, 1));
    await G.playOut(b);
    const s = await cardRest(b);
    const card = await G.cardFacts(b);
    R.ok('WIN 4', 'one star: He made it!', card.stars === 1 && card.line === 'He made it!', card);
    await b.reload();
    const s2 = await G.until(b, "s.phase !== 'loading' && !s.busy", { timeout: 60000 });
    return [card.stars === 1 && s.stars[0] === 3 && s2.stars[0] === 3, { card: card.stars, stars: s.stars, afterReload: s2.stars }];
  });
  const all = await ses.open({ ...G.WIDE, query: '?anim=0', label: 'all stars', before: stored(progressOf([3, 3, 3, 3, 3, 3, 3, 3], 3)) });
  await R.part('PRG 3', 'every level starred: Play opens the level played last (3)', async () => {
    await G.until(all, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await pressOn(all, '#btnPlay');
    const s = await G.until(all, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    return [s.level === 3, s.level];
  });
}

async function clearStars(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=1&anim=0', label: 'clear stars', before: stored(progressOf([3, 2, 0, 0, 0, 0, 0, 0], 2)) });
  await R.part('PRG 4', 'Clear my stars asks Clear all stars?, Keep them keeps, Clear clears', async () => {
    await G.until(b, "s.phase === 'play' && !s.busy");
    await openMap(b);
    const bad = [];
    const sum = async () => (await mapFacts(b)).sum;
    if ((await sum()) !== '5 of 24 stars') bad.push(`at first ${await sum()}`);
    await pressOn(b, '#btnClear');
    await b.waitFor("document.getElementById('btnClearNo')?.getClientRects().length > 0", 10000);
    if (!/Clear all stars\?/.test((await G.textOf(b, '#map')) || '')) bad.push('no question');
    if ((await G.textOf(b, '#btnClearNo')) !== 'Keep them' || (await G.textOf(b, '#btnClearYes')) !== 'Clear') bad.push('the buttons do not say Keep them and Clear');
    await pressOn(b, '#btnClearNo');
    await G.settle(b, 4);
    if ((await sum()) !== '5 of 24 stars') bad.push(`Keep them left ${await sum()}`);
    await pressOn(b, '#btnClear');
    await b.waitFor("document.getElementById('btnClearYes')?.getClientRects().length > 0", 10000);
    await pressOn(b, '#btnClearYes');
    await b.waitFor("/^0 of 24 stars$/.test((document.getElementById('starSum')?.textContent || '').replace(/\\s+/g, ' ').trim())", 10000);
    const s = await G.stateOf(b);
    if (!s.stars.every((n) => n === 0)) bad.push(`state ${s.stars}`);
    await b.reload();
    const s2 = await G.until(b, "s.phase !== 'loading'", { timeout: 60000 });
    if (!s2.stars.every((n) => n === 0)) bad.push(`after a reload ${s2.stars}`);
    return [!bad.length, bad];
  });
}

async function badStorage(R) {
  const broken = `(() => { try { if (!sessionStorage.getItem('v02set')) { localStorage.setItem('${G.STORE_KEY}', '{broken'); sessionStorage.setItem('v02set', '1'); } } catch {} })();`;
  const blocked = "Object.defineProperty(window, 'localStorage', { configurable: true, get() { throw new DOMException('blocked', 'SecurityError'); } });";
  for (const [name, before] of [['broken data', broken], ['blocked storage', blocked]]) {
    const b = await ses.open({ ...G.WIDE, query: '?level=1&anim=0', label: name, before });
    await R.part('PRG 5', `${name}: level 1 is won, three stars, no error`, async () => {
      await G.playOut(b);
      const s = await cardRest(b);
      const card = await G.cardFacts(b);
      const errors = b.siteErrors();
      return [s.trail.won && card.stars === 3 && !errors.length, { stars: card.stars, errors: errors.slice(0, 3) }];
    });
  }
}

// ---------------------------------------------------------------- keyboard, labels, reduced motion, sizes

/** Keys only: into the grid, then the arrows to the first tile of the level that can turn. */
async function focusTurnable(b, level) {
  let at = await G.focusedTile(b);
  if (at === null) at = await G.tabToGrid(b);
  const board = V.boardOf(V.TABLE[level - 1]);
  if (V.turnable(board, at)) return at;
  return G.arrowsTo(b, await G.tileBoxes(b), at, [...Array(15).keys()].find((k) => V.turnable(board, k)));
}

async function keyboard(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=2&anim=0', label: 'keyboard' });
  const turnBy = async (key) => {
    const n = (await G.stateOf(b)).turns;
    await b.key(key);
    const s = await G.until(b, `s.turns >= ${n + 1} && (!s.busy || s.phase !== 'play')`, { what: `a turn by ${key === ' ' ? 'Space' : key}` });
    if (s.turns !== n + 1) throw new Error(`${key === ' ' ? 'Space' : key} turned ${s.turns - n} times`);
    return s;
  };
  await R.part('ACC 1', 'wide: Tab to the grid, arrows and Enter win level 2, Enter goes on to level 3', async () => {
    const s0 = await G.until(b, "s.phase === 'play' && !s.busy");
    let at = await G.tabToGrid(b);
    const boxes = await G.tileBoxes(b);
    const board = V.boardOf(V.TABLE[1]);
    const taps = V.tapsFor(board, s0.angles, V.bestSolution(board, s0.angles, false));
    for (const i of taps) {
      at = await G.arrowsTo(b, boxes, at, i);
      await turnBy('Enter');
    }
    await G.until(b, "s.phase === 'card' && !s.busy", { timeout: 60000 });
    await b.waitFor("document.activeElement && document.activeElement.id === 'btnNext'", 10000);
    await b.key('Enter');
    await G.until(b, "s.level === 3 && s.phase === 'play' && !s.busy", { timeout: 60000, what: 'level 3 by Enter' });
    return true;
  });
  await R.part('ACC 1', 'Space turns the focused tile too', async () => {
    await G.until(b, "s.level === 3 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    await focusTurnable(b, 3);
    await turnBy(' ');
    return true;
  });
  const p = await ses.open({ width: 390, height: 844, query: '?level=2&anim=0', label: 'keyboard tall' });
  await R.part('ACC 1', 'phone layout: every arrow goes to the tile seen in that direction', async () => {
    const s = await G.until(p, "s.phase === 'play' && !s.busy");
    if (s.layout !== 'tall') return [false, `layout ${s.layout}`];
    let at = await G.tabToGrid(p);
    const boxes = await G.tileBoxes(p);
    const tried = new Set();
    for (const key of ['ArrowUp', 'ArrowUp', 'ArrowRight', 'ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowUp', 'ArrowUp', 'ArrowLeft', 'ArrowDown', 'ArrowRight']) {
      const want = G.seenNext(boxes, at, key);
      if (want === null) continue;
      await p.key(key);
      const now = await G.focusedTile(p);
      if (now !== want) return [false, `${key} from ${G.tileName(at)} went to ${now === null ? 'no tile' : G.tileName(now)}, not ${G.tileName(want)}`];
      at = now;
      tried.add(key);
    }
    return [tried.size === 4, [...tried]];
  });
}

async function hotKeys(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=2&anim=0', label: 'keys' });
  await G.until(b, "s.phase === 'play' && !s.busy");
  await b.move(2, 2);
  await R.part('ACC 2', 'the focused tile has its ring (its picture changes when the focus leaves)', async () => {
    let at = await G.tabToGrid(b);
    const boxes = await G.tileBoxes(b);
    at = await G.arrowsTo(b, boxes, at, idx(1, 1));
    await G.settle(b, 4);
    const on = await G.picture(b);
    await G.arrowsTo(b, boxes, at, idx(3, 1));
    await G.settle(b, 4);
    const off = await G.picture(b);
    const share = G.changed(on, off, boxes[idx(1, 1)], 30);
    return [share >= 0.02, `${(share * 100).toFixed(1)}% of the tile changed`];
  });
  await R.part('ACC 2', 'Enter turns, R starts again', async () => {
    const s0 = await G.stateOf(b);
    await focusTurnable(b, 2);
    await b.key('Enter');
    await G.until(b, `s.turns === ${s0.turns + 1} && !s.busy`);
    await b.key('r');
    const s = await G.until(b, 's.turns === 0 && !s.busy', { what: 'R to start again' });
    return [s.angles.join('') === G.startAngles(2), s.angles.join('')];
  });
  await R.part('ACC 2', 'H shows a hint', async () => {
    await b.key('h');
    const s = await G.until(b, "typeof s.hint === 'number' && s.hint >= 0", { what: 'a hint' });
    return [V.hintTiles(V.boardOf(V.TABLE[1]), s.angles).includes(s.hint), s.hint];
  });
  await R.part('ACC 2', 'M switches the sound off and on', async () => {
    const was = (await G.stateOf(b)).audio.sfx;
    await b.key('m');
    await G.until(b, `s.audio.sfx === ${!was}`, { what: 'M to switch the sound' });
    await b.key('m');
    await G.until(b, `s.audio.sfx === ${was}`, { what: 'M to switch it back' });
    return true;
  });
  await R.part('ACC 2', 'L opens the map and Esc opens it too', async () => {
    await b.key('l');
    await G.until(b, "s.phase === 'map'", { what: 'L to open the map' });
    await pressOn(b, '.map__card[data-level="2"]');
    await G.until(b, "s.level === 2 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    await b.key('Escape');
    await G.until(b, "s.phase === 'map'", { what: 'Esc to open the map' });
    return true;
  });
  await R.part('ACC 2', 'N on the win card goes to the next level', async () => {
    await pressOn(b, '.map__card[data-level="1"]');
    await G.until(b, "s.level === 1 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    await G.playOut(b);
    await cardRest(b);
    await b.key('n');
    await G.until(b, "s.level === 2 && s.phase === 'play'", { timeout: 60000, what: 'N to open level 2' });
    return true;
  });
}

const labelsOf = (b) => b.eval(`Array.from({ length: 15 }, (_, i) => { const e = document.querySelector('#tiles button.tile[data-c="' + (i % 5) + '"][data-r="' + Math.floor(i / 5) + '"]'); return e ? (e.getAttribute('aria-label') || e.textContent).replace(/\\s+/g, ' ').trim() : null; })`);

/** Why a tile's label is wrong (DESIGN 3.11), or null. */
function labelProblem(text, i, board, angles, onTrail) {
  const head = `row ${V.row(i) + 1}, column ${V.col(i) + 1}, `;
  const t = String(text || '').toLowerCase();
  if (!t.startsWith(head)) return `${G.tileName(i)}: "${text}" does not begin "Row ${V.row(i) + 1}, column ${V.col(i) + 1},"`;
  const rest = t.slice(head.length);
  const kind = board.kinds[i];
  const open = V.openings(kind, angles[i]);
  let good;
  if (kind === '.') good = rest.startsWith('grass');
  else if (kind === 'X') good = rest.startsWith('bridge');
  else if (board.rooted.has(i)) good = rest.includes('rooted, cannot turn');
  else if (kind === 'I') good = (open === (V.LEFT | V.RIGHT) ? /^straight trail, (left to right|right to left)/ : /^straight trail, (top to bottom|bottom to top)/).test(rest);
  else {
    const m = rest.match(/^corner, (top|right|bottom|left) to (top|right|bottom|left)/);
    const bit = { top: V.TOP, right: V.RIGHT, bottom: V.BOTTOM, left: V.LEFT };
    good = Boolean(m) && (bit[m[1]] | bit[m[2]]) === open;
  }
  if (!good) return `${G.tileName(i)}: "${text}" for a ${kind} at angle ${angles[i]}`;
  if (rest.includes(', on the trail') !== onTrail) return `${G.tileName(i)}: "${text}" but it is ${onTrail ? '' : 'not '}on the trail`;
  if (/\bacorn/.test(rest) !== board.acorns.has(i)) return `${G.tileName(i)}: "${text}" but it has ${board.acorns.has(i) ? 'an' : 'no'} acorn`;
  return null;
}

async function labels(R) {
  for (const n of [1, 2, 3, 6, 7, 8]) {
    const b = await ses.open({ ...G.WIDE, query: `?level=${n}&anim=0`, label: `labels ${n}` });
    await R.part('ACC 3', `level ${n}: the fifteen labels say place, kind, openings, trail and acorn`, async () => {
      const s = await G.until(b, "s.phase === 'play' && !s.busy");
      const board = V.boardOf(V.TABLE[n - 1]);
      const on = new Set(V.trailTiles(board, s.angles));
      const bad = (await labelsOf(b)).map((t, i) => labelProblem(t, i, board, s.angles, on.has(i))).filter(Boolean);
      return [!bad.length, bad.slice(0, 3)];
    });
    if (n === 1) {
      await R.part('ACC 3', 'after a turn the label changes; the live line says The trail reaches 3 tiles.', async () => {
        const s = await G.turnTap(b, idx(2, 1));
        const board = V.boardOf(V.TABLE[0]);
        const why = labelProblem((await labelsOf(b))[idx(2, 1)], idx(2, 1), board, s.angles, V.trailTiles(board, s.angles).includes(idx(2, 1)));
        await b.waitFor("(document.getElementById('live')?.textContent || '').includes('The trail reaches 3 tiles.')", 10000).catch(() => {});
        const live = await G.textOf(b, '#live');
        const polite = await b.eval("document.getElementById('live')?.getAttribute('aria-live')");
        return [!why && /The trail reaches 3 tiles\./.test(live || '') && polite === 'polite', { why, live, polite }];
      });
      await R.part('ACC 3', 'at the win the live line says the trail is whole, with the stars', async () => {
        await G.turnTap(b, idx(3, 1));
        await G.until(b, "s.phase === 'card' && !s.busy", { timeout: 60000 });
        const want = 'The trail is whole. Michael reached his nuts. Three stars.';
        await b.waitFor(`(document.getElementById('live')?.textContent || '').includes(${JSON.stringify(want)})`, 10000).catch(() => {});
        const live = await G.textOf(b, '#live');
        return [(live || '').includes(want), live];
      });
    }
    await ses.close(b);
  }
}

async function reducedMotion(R) {
  const b = await ses.open({ ...G.WIDE, reduced: true, query: '', label: 'reduced motion' });
  await R.part('ACC 4', 'motion is reduced and level 1 is reached from the title', async () => {
    await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await pressOn(b, '#btnPlay');
    const s = await G.until(b, "s.level === 1 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    return [s.motion === 'reduced' && s.angles.join('') === G.startAngles(1), { motion: s.motion, angles: s.angles.join('') }];
  });
  await b.visit(site.at(G.GAME_PAGE) + '?level=2', { timeout: 60000 });
  await R.part('ACC 4', 'idle draws nothing for 8 s (no idle moves) and no speck moves', async () => {
    await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    await sleep(1500);
    const f0 = (await G.stateOf(b)).frames;
    await sleep(8000);
    const f1 = (await G.stateOf(b)).frames;
    const specks = await b.eval("(document.getElementById('specks')?.getAnimations({ subtree: true }) || []).filter((a) => a.playState === 'running').length");
    return [f1 === f0 && specks === 0, { framesDrawn: f1 - f0, specksMoving: specks }];
  });
  await R.part('ACC 4', 'level 2 is won: no zoom, Michael passes the trail and arrives, every sound asked for', async () => {
    await G.startSampler(b, '(s) => ({ rect: s.tileRects[0].map((v) => Math.round(v)).join(" ") })', 20);
    await G.playOut(b);
    const s = await cardRest(b);
    const rects = [...new Set((await G.samples(b)).map((x) => x.rect))];
    await G.stopSampler(b);
    const heard = s.audio.log;
    const lacking = ['turn', 'grow', 'ding', 'feet', 'pass', 'nuts', 'chord', 'star'].filter((n) => !heard.includes(n));
    if (!heard.some((n) => n === 'chatter' || n === 'chatterShort')) lacking.push('chatter');
    return [rects.length === 1 && s.michael.at === 'goal' && s.michael.visited.join() === s.trail.tiles.join() && !lacking.length,
      { boards: rects.length, at: s.michael.at, lacking }];
  });
}

async function sizes(R) {
  const b = await ses.open({ ...G.PHONE, query: '?anim=0', label: 'phone sizes' });
  const bad = [];
  let looked = 0;
  const look = async (where, tiles) => {
    await G.settle(b, 3);
    for (const x of await G.buttons(b)) {
      if (x.tile) {
        if (tiles && Math.min(x.w, x.h) < 43.9) bad.push(`${where}: a tile ${x.w}x${x.h}`);
        continue;
      }
      looked++;
      if (!x.name) bad.push(`${where}: a button without a name (${x.id || x.cls})`);
      if (Math.min(x.w, x.h) < 47.9) bad.push(`${where}: ${x.id || x.name} is ${x.w}x${x.h}`);
    }
  };
  await R.part('ACC 5', 'title, play, card and map on the phone: names, buttons 48 px, tiles 44 px', async () => {
    await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await look('title', false);
    await tap(b, '#btnPlay');
    await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    await look('play', true);
    await G.playOut(b);
    await cardRest(b);
    await look('card', false);
    await tap(b, '#btnNext');
    await G.until(b, "s.level === 2 && s.phase === 'play' && !s.busy", { timeout: 60000 });
    await openMap(b);
    await look('map', false);
    await tap(b, '#btnClear');
    await b.waitFor("document.getElementById('btnClearNo')?.getClientRects().length > 0", 10000);
    await look('clear question', false);
    return [!bad.length && looked >= 10, bad.slice(0, 8)];
  });
}

// ---------------------------------------------------------------- safe

const msgs = (b) => b.eval('window.__msgs.filter((m) => m.fromGame).map((m) => m.data)');
const toldFailed = async (b) => {
  await b.waitFor("window.__msgs.some((m) => m.fromGame && m.data && m.data.type === 'nb3-game' && m.data.state === 'failed')", 15000).catch(() => {});
  return (await msgs(b)).some((d) => d && d.type === 'nb3-game' && d.state === 'failed' && d.why === 'webgl');
};
const noWebglShown = async (b) => {
  const shown = await G.visible(b, '#noWebgl', '#game');
  const text = await b.eval("document.getElementById('game').contentDocument.getElementById('noWebgl')?.textContent.replace(/\\s+/g, ' ').trim()");
  return { shown, text };
};

async function withoutWebgl(R) {
  const b = await G.openHarness(ses, site, { ...G.WIDE, noWebgl: true, expectErrors: true, query: '?anim=0' });
  await R.part('SAFE 1', 'the message is shown with a picture, phase failed', async () => {
    const s = await G.until(b, "s.phase === 'failed'", { frame: '#game', timeout: 15000, what: 'phase failed' });
    const m = await noWebglShown(b);
    const picture = await b.eval(`(() => { const d = document.getElementById('game').contentDocument; const w = d.defaultView;
      return ['noWebgl', 'backdrop', 'game'].some((id) => { const e = d.getElementById(id); return e && (w.getComputedStyle(e).backgroundImage !== 'none' || [...e.querySelectorAll('img')].some((i) => i.complete && i.naturalWidth > 0 && i.getClientRects().length)); }); })()`);
    return [m.shown && (m.text || '').includes(G.NO_WEBGL_WORDS) && picture && s.phase === 'failed', { ...m, picture, errors: b.siteErrors().slice(0, 3) }];
  });
  await R.part('SAFE 1', 'the page around it is told failed, why webgl', async () => [await toldFailed(b), await msgs(b)]);
}

async function lostWebgl(R) {
  const b = await G.openHarness(ses, site, { ...G.WIDE, expectErrors: true, query: '?level=2&anim=0' });
  await R.part('SAFE 2', 'the context lost during play: the message, failed sent, no error storm', async () => {
    await G.until(b, "s.phase === 'play' && !s.busy", { frame: '#game' });
    const n = b.errors.length;
    const lost = await b.eval(`(() => { const c = document.getElementById('game').contentDocument.getElementById('scene');
      const gl = c && (c.getContext('webgl2') || c.getContext('webgl')); const x = gl && gl.getExtension('WEBGL_lose_context');
      if (x) x.loseContext(); return Boolean(x); })()`);
    if (!lost) return [false, 'no WebGL context on #scene to lose'];
    await b.waitFor("(() => { const e = document.getElementById('game').contentDocument.getElementById('noWebgl'); return e && e.getClientRects().length > 0; })()", 15000).catch(() => {});
    const m = await noWebglShown(b);
    const told = await toldFailed(b);
    await sleep(1500);
    const errors = b.errors.length - n;
    return [m.shown && (m.text || '').includes(G.NO_WEBGL_WORDS) && told && errors <= 3, { ...m, told, errors: b.errors.slice(n, n + 3), count: errors }];
  });
}

async function idle(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=2&anim=0', label: 'idle' });
  const still = async () => {
    await sleep(1000);
    const f0 = (await G.stateOf(b)).frames;
    await sleep(3000);
    return (await G.stateOf(b)).frames - f0;
  };
  await R.part('SAFE 3', 'a level waiting: no frame in 3 s', async () => {
    await G.until(b, "s.phase === 'play' && !s.busy");
    const drawn = await still();
    return [drawn === 0, `${drawn} frames`];
  });
  await R.part('SAFE 3', 'the win card waiting: no frame in 3 s', async () => {
    await G.playOut(b);
    await cardRest(b);
    const drawn = await still();
    return [drawn === 0, `${drawn} frames`];
  });
}

async function readOnlyHook(R) {
  const b = await ses.open({ ...G.WIDE, query: '?level=1&anim=0', label: 'hook' });
  await R.part('SAFE 6', 'state() gives fresh copies; __game cannot be replaced or changed and has nothing else', async () => {
    await G.until(b, "s.phase === 'play' && !s.busy");
    const r = await b.eval(`(() => {
      const g = window.__game;
      const pick = (s) => JSON.stringify([s.angles, s.turns, s.stars, s.trail, s.level, s.phase]);
      const before = pick(g.state());
      const s = g.state();
      try { s.angles.fill(0); s.turns = 99; s.stars.fill(3); s.trail.tiles.push(0); s.trail.won = true; } catch {}
      try { window.__game = { state: () => ({}) }; } catch {}
      try { delete window.__game; } catch {}
      try { g.state = () => ({}); } catch {}
      return { replaced: window.__game !== g, changed: !window.__game || pick(window.__game.state()) !== before,
        others: Object.getOwnPropertyNames(g).filter((k) => k !== 'state'), fresh: g.state() !== g.state() && g.state().angles !== g.state().angles };
    })()`);
    const after = await G.turnTap(b, idx(2, 1));
    return [!r.replaced && !r.changed && !r.others.length && r.fresh && after.turns === 1, { ...r, turnsAfterATap: after.turns }];
  });
}

async function listening(R) {
  const b = await G.openHarness(ses, site, { ...G.WIDE, query: '?level=2&anim=0' });
  const post = (what) => b.eval(`document.getElementById('game').contentWindow.postMessage({ type: 'nb3-studio', do: '${what}' }, location.origin)`);
  const paused = async () => { await G.settle(b, 4); await sleep(300); return (await G.stateOf(b, '#game')).paused; };
  await R.part('SAFE 8', 'pause and resume from the parent work', async () => {
    await G.until(b, "s.phase === 'play' && !s.busy", { frame: '#game' });
    await post('pause');
    await G.until(b, 's.paused === true', { frame: '#game', timeout: 10000, what: 'paused' });
    await post('resume');
    await G.until(b, 's.paused === false', { frame: '#game', timeout: 10000, what: 'resumed' });
    return true;
  });
  await R.part('SAFE 8', 'a pause from another frame of the same origin is ignored', async () => {
    await b.eval("document.getElementById('sib').contentWindow.poke({ type: 'nb3-studio', do: 'pause' })");
    const p = await paused();
    return [p === false, `paused ${p}`];
  });
  await R.part('SAFE 8', 'a pause from the parent with another origin is ignored', async () => {
    await b.eval(`(() => { const w = document.getElementById('game').contentWindow;
      w.dispatchEvent(new w.MessageEvent('message', { data: { type: 'nb3-studio', do: 'pause' }, origin: 'https://example.invalid', source: window })); })()`);
    const p = await paused();
    return [p === false, `paused ${p}`];
  });
  if (!has(G.STUDIO_PAGE)) {
    R.notRun('SAFE 8', 'the studio side', `${G.STUDIO_PAGE} is not there yet`);
    return;
  }
  await R.part('SAFE 8', 'the studio ignores a failed message that is not from its frame on its origin', async () => {
    site.override('nano-banana-studio/__v02-sib2.html', () => ({ type: 'text/html; charset=utf-8', body: '<!doctype html><link rel="icon" href="data:,"><script>window.poke = (m) => parent.postMessage(m, location.origin);</script>' }));
    const t = await ses.open({ ...G.WIDE, url: site.at(G.STUDIO_PAGE) + '#/p/sample-01', wait: false, label: 'studio messages' });
    await G.until(t, "s.phase !== 'loading'", { frame: '#gameFrame', timeout: 60000, what: 'the game in the studio' });
    await t.eval(`new Promise((done) => { const f = document.createElement('iframe'); f.id = 'v02sib'; f.hidden = true; f.onload = () => done(true); f.src = ${JSON.stringify(site.at('nano-banana-studio/__v02-sib2.html'))}; document.body.append(f); })`);
    await t.eval("document.getElementById('v02sib').contentWindow.poke({ type: 'nb3-game', state: 'failed', why: 'webgl' })");
    await t.eval(`window.dispatchEvent(new MessageEvent('message', { data: { type: 'nb3-game', state: 'failed', why: 'webgl' }, origin: 'https://example.invalid', source: document.getElementById('gameFrame').contentWindow }))`);
    await G.settle(t, 4);
    await sleep(500);
    const failed = await G.visible(t, '#gameFailed');
    return [!failed, { gameFailedShown: failed }];
  });
}

// ---------------------------------------------------------------- the run

const SCENARIOS = [
  ['title and campaign, wide', ['PLAY 1', 'PLAY 2', 'PLAY 3', 'PLAY 4', 'PLAY 9', 'PLAY 11', 'WIN 4'], campaignWide],
  ['title and campaign, phone', ['PLAY 1', 'PLAY 2', 'PLAY 3', 'PLAY 4', 'WIN 4'], campaignPhone],
  ['the map', ['PLAY 9'], mapScenario],
  ['level 4 the short way', ['PLAY 10'], shortWay],
  ['Start again', ['PLAY 8'], startAgain],
  ['tiles that do not turn, the pair', ['PLAY 4'], stillTiles],
  ['fast clicks', ['PLAY 5'], fastClicks],
  ['buttons over tiles, layouts', ['PLAY 6', 'PLAY 7'], overlayScenario],
  ['tile size in the studio', ['PLAY 7'], inStudio],
  ['the win with animations', ['WIN 1', 'WIN 2', 'WIN 3', 'WIN 4', 'WIN 7'], winShow],
  ['the win skipped', ['WIN 5', 'WIN 6'], winSkip],
  ['the card on small screens', ['WIN 4', 'WIN 6'], cardSizes],
  ['Again', ['PLAY 12'], playAgain],
  ['progress over reloads', ['PRG 1', 'PRG 2', 'PRG 3'], reloadProgress],
  ['clearing the stars', ['PRG 4'], clearStars],
  ['bad storage', ['PRG 5'], badStorage],
  ['keyboard', ['ACC 1'], keyboard],
  ['keys and focus ring', ['ACC 2'], hotKeys],
  ['labels and live line', ['ACC 3'], labels],
  ['reduced motion', ['ACC 4'], reducedMotion],
  ['names and sizes', ['ACC 5'], sizes],
  ['no WebGL', ['SAFE 1'], withoutWebgl],
  ['WebGL lost', ['SAFE 2'], lostWebgl],
  ['idle', ['SAFE 3'], idle],
  ['the test hook', ['SAFE 6'], readOnlyHook],
  ['messages', ['SAFE 8'], listening],
];

try {
  const why = await G.unready(ses, site);
  if (why) {
    for (const id of Object.keys(IDS).filter(selected)) S.ok(id, 'the game is there', false, why);
  } else {
    for (const [name, ids, run] of SCENARIOS) {
      if (!ids.some(selected)) continue;
      const R = reporter();
      const t0 = Date.now();
      try {
        await run(R);
      } catch (e) {
        for (const id of ids) if (!R.decided.has(id)) R.ok(id, name, false, e.message);
        console.log(`.. ${name}: stopped: ${e.message}`);
      } finally {
        await ses.closeAll();
      }
      console.log(`.. ${name} (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    const { outside, openrouter, errors, pages } = ses.log;
    const part = only.length ? ' (of the part run)' : '';
    if (!pages) {
      for (const id of ['SAFE 4', 'SAFE 5'].filter(selected)) S.notRun(id, 'the whole run', 'no page was opened');
    } else {
      if (selected('SAFE 4')) S.ok('SAFE 4', `nothing asked outside the site, nothing from openrouter.ai, ${pages} pages${part}`, !outside.size && !openrouter.length, { outside: [...outside].slice(0, 5), openrouter: openrouter.slice(0, 3) });
      if (selected('SAFE 5')) S.ok('SAFE 5', `no console error on any page${part} (the two no-WebGL pages apart)`, !errors.length, errors.slice(0, 6));
    }
  }
} catch (e) {
  S.crash(e);
} finally {
  await ses.closeAll();
  await site.close();
  S.finish();
}

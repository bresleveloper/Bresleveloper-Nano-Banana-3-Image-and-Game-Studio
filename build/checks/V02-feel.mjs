// V02-feel.mjs - FEEL 1 to 10 and SND 6 to 8 of docs/v0.2/ACCEPTANCE.md: the wind, the paw, the trail notes, acorns, the
// hint, the breathing button, the toys, the three moods, the tick of a fit, and when there is sound at all. Sample 01 in
// headless Chrome with real mouse input; window.__game.state() is only read. Words and numbers: DESIGN.md 3.5 to 3.12,
// typed in here.
//   node build/checks/V02-feel.mjs                     (take the browser lock first)
//   node build/checks/V02-feel.mjs --only=FEEL5,SND
// FEEL 6 waits for about 55 real seconds once. Exit code: FAIL 1, NOT RUN 2, else 0.
import { suite, serveSite, press, rectOf, rectInFrame, tapAt, sleep } from './v02-lib.mjs';
import * as V from './v02-solver.mjs';
import * as G from './v02-game.mjs';

const IDS = {
  'FEEL 1': 'level 1, first time: the wind (the trail whole, then tiles (2,1) and (3,1) out of place); a tap skips it; no second time',
  'FEEL 2': 'level 1: after 2 s without a tap the paw shows tile (2,1); the first turn removes it for good',
  'FEEL 3': 'each gain lights the trail and plays the note of its new length; each loss plays the low note only',
  'FEEL 4': 'joined acorns are counted (with their sound); leaving takes them off again',
  'FEEL 5': 'hint: the first press shows a tile, the second turns it and counts; never a rooted one; pairs together',
  'FEEL 6': 'after 40 s without progress the hint button breathes once',
  'FEEL 7': 'Michael and the tree answer a tap; every third tap on Michael is a flip',
  'FEEL 8': 'rooted and bridge tiles wobble with a knock; ground rustles',
  'FEEL 9': 'three moods: levels 1-3, 4-6, 7-8 have their theme and visibly different backdrop and tiles',
  'FEEL 10': 'a tap that makes the turned tile fit a tile off the trail asks for "fit" exactly once; a tap that fits none, or only the trail, none',
  'SND 6': 'no sound system before the first click; it runs after Play; with ?mute=1 never',
  'SND 7': 'Sound and Music switch apart from each other, at once, and are remembered',
  'SND 8': 'paused or hidden: suspended; back: running again',
};

const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean).map((s) => s.toUpperCase().replace(/\s/g, ''));
const selected = (id) => !only.length || only.some((o) => { const n = id.replace(' ', ''); return o === n || (!/\d/.test(o) && n.startsWith(o)); });

/** DESIGN 3.10, the trail scale, steps 0 to 14. */
const SCALE = [196, 220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5, 1174.7, 1318.5];
const THEME = (n) => (n <= 3 ? 'morning' : n <= 6 ? 'autumn' : 'night');

const S = suite('V02-feel', { ids: Object.fromEntries(Object.entries(IDS).filter(([id]) => selected(id))) });
const site = await serveSite();
const ses = G.session(site);
const { idx } = V;

// a line as each thing is decided, so that a long run that is stopped still says what it saw
const progress = (id, text, pass, got) => console.log(`.. ${pass ? 'passed' : 'FAILED'} ${id}: ${text}${pass ? '' : ` :: ${String(JSON.stringify(got)).slice(0, 300)}`}`);
const ok = (id, text, pass, got) => { if (selected(id)) { S.ok(id, text, pass, got); progress(id, text, pass, got); } return pass; };
const notRun = (id, text, why) => { if (selected(id)) S.notRun(id, text, why); };
const part = async (id, text, fn) => {
  if (!selected(id)) return false;
  try {
    const v = await fn();
    const [pass, got] = Array.isArray(v) ? v : [v, v];
    return ok(id, text, Boolean(pass), got);
  } catch (e) {
    return ok(id, text, false, e.message);
  }
};

const click = (b, sel) => press(b, sel);
const playing = (b, level, what = `level ${level}`) => G.until(b, `s.level === ${level} && s.phase === 'play' && !s.busy`, { timeout: 60000, what });
const openMapCard = async (b, level) => {
  await click(b, '#levelPill');
  await G.until(b, "s.phase === 'map'", { what: 'the map' });
  await click(b, `.map__card[data-level="${level}"]`);
  return playing(b, level);
};
/** Sounds asked for after the log had `n` entries (the hook keeps the last 200). */
const since = (s, n) => s.audio.log.slice(n);
const quiet = async (b) => { await G.settle(b, 3); await sleep(250); return G.stateOf(b); };
/** Waits (up to `timeout`) until a sound was asked for and a frame drawn since the state s0; no throw when none comes. */
const answered = (b, s0, timeout = 8000) => b.waitFor(`(() => { const s = window.__game.state(); return s.frames > ${s0.frames} && s.audio.log.length > ${s0.audio.log.length}; })()`, timeout, 100).then(() => true, () => false);

// ---------------------------------------------------------------- FEEL 1: the wind

async function watchWind(b) {
  await G.startSampler(b, '(s) => ({ phase: s.phase, level: s.level, lit: s.lit, a7: s.angles[7], a8: s.angles[8], busy: s.busy })', 15);
}

async function wind() {
  const start = V.boardOf(V.TABLE[0]).angles;
  const b = await ses.open({ ...G.WIDE, query: '', label: 'wind' });
  let normal = null;
  await part('FEEL 1', 'first time: the gold trail is whole (5 lit), then (2,1) and (3,1) are out of place (2 lit)', async () => {
    await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await watchWind(b);
    await click(b, '#btnPlay');
    const s = await playing(b, 1);
    await G.stopSampler(b);
    const log = (await G.samples(b)).filter((x) => x.level === 1);
    const whole = log.findIndex((x) => x.lit === 5);
    // the wind begins with the trail whole; a page may also say "intro" while it loads a level, which is not the wind
    const intro = log.findIndex((x) => x.phase === 'intro' && x.lit === 5);
    const done = log.findIndex((x) => x.phase === 'play' && !x.busy);
    if (intro >= 0 && done > intro) normal = log[done].t - log[intro].t;
    return [whole >= 0 && whole < done && s.lit === 2 && s.angles[7] === start[7] && s.angles[8] === start[8] && s.turns === 0,
      { sawWholeTrail: whole >= 0, windSeen: intro >= 0, litAtEnd: s.lit, a7: s.angles[7], a8: s.angles[8], want: [start[7], start[8]] }];
  });
  await part('FEEL 1', 'the second visit (from the map, and after a reload) does not repeat it', async () => {
    await watchWind(b);
    await openMapCard(b, 1);
    await sleep(1500);
    await G.stopSampler(b);
    const again = (await G.samples(b)).filter((x) => x.level === 1 && x.lit === 5).length;
    await b.reload();
    await G.until(b, "s.phase === 'title' && !s.busy", { timeout: 60000, what: 'the title after a reload' });
    await watchWind(b);
    await click(b, '#btnPlay');
    await playing(b, 1);
    await sleep(1500);
    await G.stopSampler(b);
    const log = (await G.samples(b)).filter((x) => x.level === 1);
    const late = log.filter((x) => x.lit === 5).length;
    return [again === 0 && late === 0 && log.length > 0, { wholeSamplesFromMap: again, afterReload: late }];
  });
  if (!selected('FEEL 1')) return;
  if (normal === null) {
    ok('FEEL 1', 'a tap skips the wind', false, 'the run without a tap never showed the wind (phase intro, trail whole), so there was nothing to skip');
    return;
  }
  const c = await ses.open({ ...G.WIDE, query: '', label: 'wind skip' });
  try {
    await G.until(c, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await watchWind(c);
    await click(c, '#btnPlay');
    await c.waitFor("(() => { const s = window.__game.state(); return s.level === 1 && (s.phase === 'play' || (s.phase === 'intro' && s.lit === 5)); })()", 60000, 20);
    if ((await G.stateOf(c)).phase !== 'intro') {
      notRun('FEEL 1', 'a tap skips the wind', 'the intro was over before a tap could be sent');
      return;
    }
    const tapped = await G.pageNow(c);
    await tapAt(c, 720, 80);
    const s = await playing(c, 1);
    await G.stopSampler(c);
    const log = await G.samples(c);
    const done = log.find((x) => x.level === 1 && x.phase === 'play' && !x.busy && x.t >= tapped);
    const after = done ? done.t - tapped : null;
    if (normal < 1500) notRun('FEEL 1', 'a tap skips the wind', `the wind lasts only ${Math.round(normal)} ms here, a skip cannot be told apart`);
    else ok('FEEL 1', 'a tap skips the wind: play much sooner, tiles out of place', after !== null && after < 0.6 * normal && s.angles[7] === start[7] && s.angles[8] === start[8] && s.turns === 0,
      { msAfterTap: after && Math.round(after), msWithoutTap: Math.round(normal), turns: s.turns });
  } catch (e) {
    ok('FEEL 1', 'a tap skips the wind', false, e.message);
  }
}

// ---------------------------------------------------------------- FEEL 2: the paw

async function paw() {
  const b = await ses.open({ ...G.WIDE, query: '?level=1', label: 'paw' });
  await part('FEEL 2', 'the paw is drawn on (2,1) after 2 s without a tap, and nowhere after the first turn', async () => {
    await playing(b, 1);
    const rects = (await G.steady(b)).tileRects;
    const tile = G.inner(rects[idx(2, 1)], 0.9);
    const other = G.inner(rects[idx(3, 1)], 0.9);
    await sleep(2600);
    const before = [];
    for (let k = 0; k < 3; k++) { before.push(await G.picture(b)); await sleep(500); }
    await G.turnTap(b, idx(2, 1));
    await click(b, '#btnRestart');
    await G.until(b, 's.turns === 0 && !s.busy', { what: 'the start again' });
    await sleep(3200);
    const after = [];
    for (let k = 0; k < 3; k++) { after.push(await G.picture(b)); await sleep(500); }
    const seen = Math.max(...before.map((p) => G.changed(p, after[0], tile)));
    const control = Math.min(...before.map((p) => G.changed(p, after[0], other)));
    const later = Math.max(G.changed(after[0], after[1], tile), G.changed(after[0], after[2], tile));
    return [seen >= 0.03 && control < 0.025 && later < 0.02,
      { pawPixelsOn21: `${(seen * 100).toFixed(1)}%`, on31: `${(control * 100).toFixed(1)}%`, afterTheTurnItStillChanges: `${(later * 100).toFixed(1)}%` }];
  });
}

// ---------------------------------------------------------------- FEEL 3 and 4: notes and acorns

/** The taps to check on a level: the solver's, without the winning one, with one loss and its way back in the middle. */
function withALoss(board, angles, sol, want = (before, after) => after.length < before.length) {
  const taps = V.tapsFor(board, angles, sol).slice(0, -1);
  let a = angles;
  for (let k = 0; k < taps.length; k++) {
    a = V.turnTile(board, a, taps[k]).angles;
    const lit = V.trailTiles(board, a);
    if (lit.length < 3) continue;
    const wins = (i) => { let x = a; for (let n = 0; n < 4; n++) { x = V.turnTile(board, x, i).angles; if (V.trace(board, x).won) return true; } return false; };
    const t = [...lit].reverse().find((i) => V.turnable(board, i) && !wins(i) && want(lit, V.trailTiles(board, V.turnTile(board, a, i).angles)));
    if (t === undefined) continue;
    return [...taps.slice(0, k + 1), t, t, t, t, ...taps.slice(k + 1)];
  }
  return taps;
}

/** A page with sound running and the music off, on a level reached the ordinary way (Play, then the map). */
async function soundPage(level) {
  const b = await ses.open({ ...G.WIDE, query: '?anim=0', label: `notes ${level}`, before: G.SOUND_PROBE });
  await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
  await click(b, '#btnPlay');
  await playing(b, 1);
  await click(b, '#btnMusic');
  await G.until(b, 's.audio.music === false', { what: 'music off' });
  return { b, s: await openMapCard(b, level) };
}

async function notes() {
  await part('FEEL 3', 'level 5: every tap that lengthens the trail plays its note, every break the low note only', async () => {
    let { b, s } = await soundPage(5);
    const board = V.boardOf(V.TABLE[4]);
    const taps = withALoss(board, s.angles, V.bestSolution(board, s.angles, false));
    const bad = [];
    const seen = { gains: 0, losses: 0, same: 0 };
    let angles = s.angles;
    for (const [k, i] of taps.entries()) {
      const litBefore = V.trailTiles(board, angles).length;
      const logAt = s.audio.log.length;
      const freqAt = await b.eval('window.__v02.freqs.length');
      angles = V.turnTile(board, angles, i).angles;
      const lit = V.trailTiles(board, angles).length;
      await G.turnTap(b, i);
      s = await quiet(b);
      const said = since(s, logAt);
      const freqs = await b.eval(`window.__v02.freqs.slice(${freqAt})`);
      // the note and its octave (triangle and sine), so that another sound's frequency cannot stand in for it
      const near = (hz) => freqs.some((f) => Math.abs(f - hz) <= hz * 0.02);
      const has_ = (step) => near(SCALE[step]) && near(2 * SCALE[step]);
      const at = `tap ${k + 1} on ${G.tileName(i)} (${litBefore} to ${lit} lit)`;
      if (s.lit !== lit) bad.push(`${at}: the hook says ${s.lit} lit`);
      if (lit > litBefore) {
        seen.gains++;
        const steps = lit - litBefore >= 3 ? [lit - 1, lit - 2, lit - 3] : [lit - 1];
        if (!said.includes('grow')) bad.push(`${at}: no grow in ${said.join(',')}`);
        const deaf = steps.filter((n) => !has_(n));
        if (deaf.length) bad.push(`${at}: note of step ${deaf.join(' and ')} (${deaf.map((n) => SCALE[n])} Hz) not played, oscillators got ${freqs.map(Math.round).join(' ')}`);
      } else if (lit < litBefore) {
        seen.losses++;
        if (!said.includes('break') || said.includes('grow')) bad.push(`${at}: asked for ${said.join(',')}`);
      } else {
        seen.same++;
        if (said.includes('break') || said.includes('grow')) bad.push(`${at}: asked for ${said.join(',')} with no change`);
      }
    }
    const ran = seen.gains >= 3 && seen.losses >= 1;
    return [!bad.length && ran, { ...seen, bad: bad.slice(0, 5) }];
  });
  await part('FEEL 4', 'level 3: the acorn count follows the trail, up with a sound, down without', async () => {
    let { b, s } = await soundPage(3);
    const board = V.boardOf(V.TABLE[2]);
    const sol = V.bestSolution(board, s.angles, true);
    const count = (a) => V.acornsOn(board, V.trace(board, a).steps).length;
    const taps = withALoss(board, s.angles, sol, (before, after) => after.filter((i) => board.acorns.has(i)).length < before.filter((i) => board.acorns.has(i)).length);
    const bad = [];
    let ups = 0;
    let downs = 0;
    let angles = s.angles;
    if (s.acorns.total !== 3 || s.acorns.got !== count(angles)) bad.push(`at the start ${JSON.stringify(s.acorns)}`);
    for (const [k, i] of taps.entries()) {
      const had = count(angles);
      const logAt = s.audio.log.length;
      angles = V.turnTile(board, angles, i).angles;
      const got = count(angles);
      await G.turnTap(b, i);
      s = await quiet(b);
      const said = since(s, logAt);
      const text = await G.textOf(b, '#acornCount');
      const at = `tap ${k + 1} (${had} to ${got} acorns)`;
      if (s.acorns.got !== got) bad.push(`${at}: the hook says ${s.acorns.got}`);
      if (!(text || '').replace(/\s/g, '').includes(`${got}/3`)) bad.push(`${at}: the counter says ${text}`);
      if (got > had) { ups++; if (!said.includes('acorn')) bad.push(`${at}: no acorn sound (${said.join(',')})`); }
      else if (said.includes('acorn')) bad.push(`${at}: an acorn sound without a new acorn`);
      if (got < had) downs++;
    }
    return [!bad.length && ups >= 1 && downs >= 1, { ups, downs, bad: bad.slice(0, 5) }];
  });
  S.note('FEEL 4: the glow of a joined acorn is not measured (the trail lights the same tile): look at it');
}

// ---------------------------------------------------------------- FEEL 5: the hint

async function hints() {
  let pairs = 0;
  for (const n of [6, 8]) {
    const b = await ses.open({ ...G.WIDE, query: `?level=${n}&anim=0`, label: `hint ${n}` });
    await part('FEEL 5', `level ${n}: following the hint alone wins; each first press names a right tile and changes nothing`, async () => {
      let s = await playing(b, n);
      const board = V.boardOf(V.TABLE[n - 1]);
      const bad = [];
      let rounds = 0;
      let last = -1;
      while (s.phase === 'play' && rounds < 25) {
        rounds++;
        const want = V.hintTiles(board, s.angles);
        await click(b, '#btnHint');
        const shown = await G.until(b, `typeof s.hint === 'number' && s.hint >= 0 && s.hint !== ${last} && !s.busy`, { what: 'a hint on a tile that is still wrong' });
        const h = shown.hint;
        last = h;
        if (!want.includes(h)) bad.push(`round ${rounds}: hint ${G.tileName(h)}, the rules say ${want.map(G.tileName).join(' or ')}`);
        if (!V.turnable(board, h)) bad.push(`round ${rounds}: ${G.tileName(h)} cannot turn (rooted, ground or bridge)`);
        if (shown.turns !== s.turns || shown.angles.join('') !== s.angles.join('')) bad.push(`round ${rounds}: the first press turned something`);
        await click(b, '#btnHint');
        await G.until(b, `s.turns > ${shown.turns} && (!s.busy || s.phase !== 'play')`, { what: `the hinted tile to turn` });
        const done = await quiet(b);
        const k = done.turns - shown.turns;
        let a = shown.angles;
        for (let t = 0; t < k; t++) a = V.turnTile(board, a, h).angles;
        const right = V.trace(board, a).won || V.solve(board, a).some((x) => x.tiles.includes(h) && V.planFor(board, a, x).every((p) => V.unit(board, p.tile) !== V.unit(board, h) || p.turns === 0));
        if (k < 1 || k > 3 || done.angles.join('') !== a.join('') || !right) bad.push(`round ${rounds}: after the second press ${G.tileName(h)} took ${k} turns, angles ${done.angles.join('')}, want ${a.join('')}`);
        if (board.partner.has(h) && done.angles.join('') === a.join('')) pairs++;
        s = done;
        if (bad.length > 4) break;
      }
      if (s.phase === 'play') bad.push(`not won after ${rounds} hints`);
      return [!bad.length, { rounds, bad: bad.slice(0, 4) }];
    });
  }
  if (selected('FEEL 5')) {
    if (pairs) ok('FEEL 5', 'a hinted pair turned together', true, pairs);
    else notRun('FEEL 5', 'pairs together', 'no hint fell on a linked pair in level 8 (or the level was not reached)');
  }
}

// ---------------------------------------------------------------- FEEL 6: the breathing button

async function breathing() {
  const b = await ses.open({ ...G.WIDE, query: '?level=2', label: 'breathing' });
  await part('FEEL 6', 'no breath before 37 s, one between 37 and 50 s, and only one in 52 s', async () => {
    await playing(b, 2);
    await b.eval(`(() => { const t0 = performance.now(); const log = window.__v02breath = [];
      const read = () => { const btn = document.getElementById('btnHint'); if (!btn) return;
        const size = [btn, ...btn.querySelectorAll('*')].map((e) => e.getBoundingClientRect().width);
        log.push([performance.now() - t0, size]); };
      read(); window.__v02breathTimer = setInterval(read, 60); })()`);
    await sleep(52000);
    const log = await b.eval('clearInterval(window.__v02breathTimer), window.__v02breath');
    if (!log.length) return [false, 'no #btnHint'];
    const base = log[0][1];
    const big = log.filter(([, size]) => size.some((w, k) => base[k] > 0 && w >= base[k] * 1.04)).map(([t]) => t);
    const episodes = big.filter((t, k) => k === 0 || t - big[k - 1] > 2000);
    const turns = (await G.stateOf(b)).turns;
    return [episodes.length === 1 && episodes[0] >= 37000 && episodes[0] <= 50000 && turns === 0,
      { breathsAtSeconds: episodes.map((t) => Math.round(t / 100) / 10), watchedSeconds: Math.round(log[log.length - 1][0] / 1000), samples: log.length }];
  });
}

// ---------------------------------------------------------------- FEEL 7: Michael and the tree answer

async function toys() {
  const b = await ses.open({ width: 720, height: 520, query: '?level=2', label: 'toys', before: G.DRAW_PROBE });
  const centre = async (which) => { const [x, y, w, h] = (await G.stateOf(b)).boxes[which]; return [x + w / 2, y + h * 0.55]; };
  await part('FEEL 7', 'three taps on Michael: each a hop and the short chatter, the third a full flip', async () => {
    await playing(b, 2);
    await G.steady(b);
    const got = [];
    let flip = 0;
    let flipFrames = 0;
    for (let k = 1; k <= 3; k++) {
      await sleep(1500);
      const s0 = await G.stateOf(b);
      const [x, y] = await centre('michael');
      const t0 = await G.pageNow(b);
      await tapAt(b, x, y);
      await answered(b, s0);
      await sleep(1200); // the hop (320 ms) and the flip (450 ms) read the clock, so they are over by now
      const s = await G.stateOf(b);
      const turned = await b.eval(`window.__v02gl.rotations.filter(([t, v]) => t >= ${t0} && t <= ${t0} + 1600).map(([, v]) => Math.abs(v))`);
      const most = turned.filter((v) => v > 1.0 && v < 5.3).length;
      got.push({ tap: k, frames: s.frames - s0.frames, chatter: since(s, s0.audio.log.length).includes('chatterShort'), turnedFar: most, turns: s.turns });
      if (k === 3) {
        flip = most;
        flipFrames = await b.eval(`window.__v02gl.frames.filter((t) => t >= ${t0} && t <= ${t0} + 700).length`);
      }
    }
    const allAnswered = got.every((g) => g.frames > 0 && g.chatter && g.turns === 0);
    const noEarlyFlip = got[0].turnedFar === 0 && got[1].turnedFar === 0;
    if (allAnswered && noEarlyFlip && !flip && flipFrames < 2) {
      notRun('FEEL 7', 'the flip on the third tap', `only ${flipFrames} frames were drawn during the 450 ms of the flip`);
      return [true, got];
    }
    return [allAnswered && noEarlyFlip && flip > 0, got];
  });
  await part('FEEL 7', 'a tap on the tree shakes it and drops a nut; nothing turns', async () => {
    await sleep(1000);
    const s0 = await G.steady(b);
    const box = s0.boxes.tree;
    const before = await G.picture(b);
    const [x, y] = await centre('tree');
    await tapAt(b, x, y);
    const shots = [];
    for (let k = 0; k < 4; k++) { shots.push(await G.picture(b)); await sleep(150); }
    const s = await G.stateOf(b);
    const wide = [box[0] - box[2] * 0.2, box[1], box[2] * 1.4, box[3] * 1.15];
    const moved = Math.max(...shots.map((p) => G.changed(before, p, wide)));
    return [s.frames > s0.frames && moved > 0.002 && s.turns === s0.turns, { framesDrawn: s.frames - s0.frames, changedInTheTreeBox: `${(moved * 100).toFixed(2)}%` }];
  });
}

// ---------------------------------------------------------------- FEEL 8: tiles that do not turn answer

async function stubborn() {
  for (const [n, i, word, what] of [[6, idx(1, 1), 'knock', 'rooted'], [7, idx(2, 1), 'knock', 'bridge'], [1, idx(0, 0), 'rustle', 'ground']]) {
    const b = await ses.open({ ...G.WIDE, query: `?level=${n}`, label: `${what} ${n}` });
    await part('FEEL 8', `${what} tile (level ${n}): something is drawn and "${word}" is asked for, no turn`, async () => {
      await playing(b, n);
      await G.steady(b);
      await sleep(1500);
      const s0 = await G.stateOf(b);
      await G.tapTile(b, i);
      await answered(b, s0);
      const s = await quiet(b);
      const said = since(s, s0.audio.log.length);
      return [said.includes(word) && s.frames > s0.frames && s.turns === 0 && s.angles.join('') === s0.angles.join(''), { said, framesDrawn: s.frames - s0.frames, turns: s.turns }];
    });
    await ses.close(b);
  }
}

// ---------------------------------------------------------------- FEEL 9: three moods

async function moods() {
  const b = await ses.open({ ...G.WIDE, query: '?level=1&anim=0', label: 'moods' });
  const look = {};
  await part('FEEL 9', 'data-theme: morning on 1-3, autumn on 4-6, night on 7-8', async () => {
    const bad = [];
    for (let n = 1; n <= 8; n++) {
      if (n > 1) await b.visit(site.at(G.GAME_PAGE) + `?level=${n}&anim=0`, { timeout: 60000 });
      const s = await playing(b, n);
      const theme = await b.eval("document.getElementById('game')?.getAttribute('data-theme')");
      if (theme !== THEME(n) || s.theme !== THEME(n)) bad.push(`level ${n}: ${theme} / ${s.theme}`);
      if (n === 1 || n === 4 || n === 7) {
        await sleep(1500);
        const steady = await G.steady(b);
        const p = await G.picture(b);
        const r = steady.tileRects;
        const top = Math.min(...r.map((q) => q[1]));
        const left = Math.min(...r.map((q) => q[0]));
        const right = Math.max(...r.map((q) => q[0] + q[2]));
        const sides = [[4, top, Math.max(8, left - 260), 300], [Math.min(p.width - 90, right + 180), top + 260, 80, 200], [4, p.height - 90, 300, 80]];
        look[n] = { back: G.meanColour(p, sides), tiles: G.meanColour(p, r.map((q) => G.inner(q, 0.5))) };
      }
    }
    return [!bad.length, bad];
  });
  await part('FEEL 9', 'the backdrop and the tiles of levels 1, 4 and 7 look different', async () => {
    const apart = (p, q) => Math.round(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    const bad = [];
    for (const [m, n] of [[1, 4], [4, 7], [1, 7]]) {
      if (!look[m] || !look[n]) return [false, 'the pictures were not taken'];
      const d = { back: apart(look[m].back, look[n].back), tiles: apart(look[m].tiles, look[n].tiles) };
      if (d.back < 12 || d.tiles < 12) bad.push(`levels ${m} and ${n}: backdrop ${d.back}, tiles ${d.tiles} apart`);
    }
    return [!bad.length, bad.length ? bad : look];
  });
}

// ---------------------------------------------------------------- FEEL 10: the soft tick of a fit

/** The taps on these tiles one after the other, each with the seams the solver sees after it. */
const tapsOn = (board, angles, tiles) => tiles.map((i) => {
  const turn = V.turnTile(board, angles, i);
  angles = turn.angles;
  const { off, on } = V.seams(board, angles, turn.turned);
  return { i, off: off.length, on: on.length, angles };
});
/**
 * Levels 3 and 7: taps the solver plans so that every kind comes up (two seams at once, one seam, seams to the trail
 * only, none); on 7 the bridge is among the neighbours. Level 6: (1,0) twice, its second turn fits the rooted tile
 * under it.
 */
const FIT_BOARDS = [
  [3, (board, angles) => V.fitPlan(board, angles, { many: 1, trail: 2, fit: 2, none: 3 })],
  [7, (board, angles) => V.fitPlan(board, angles, { many: 1, trail: 2, fit: 2, none: 3 })],
  [6, (board, angles) => tapsOn(board, angles, [idx(1, 0), idx(1, 0)])],
];

async function fitTicks() {
  const met = { many: 0, one: 0, trail: 0, none: 0 };
  for (const [level, plan] of FIT_BOARDS) {
    const b = await ses.open({ ...G.WIDE, query: `?level=${level}&anim=0`, label: `fit ${level}` });
    await part('FEEL 10', `level ${level}: "fit" once after a tap that fits a tile off the trail, none after any other`, async () => {
      let s = await playing(b, level);
      const bad = [];
      for (const [k, t] of plan(V.boardOf(V.TABLE[level - 1]), s.angles).entries()) {
        const logAt = s.audio.log.length;
        await G.turnTap(b, t.i);
        s = await quiet(b);
        const said = since(s, logAt);
        const asked = said.filter((x) => x === 'fit').length;
        const at = `tap ${k + 1} on ${G.tileName(t.i)} (${t.off} seams off the trail, ${t.on} on it)`;
        if (s.angles.join('') !== t.angles.join('')) bad.push(`${at}: angles ${s.angles.join('')}, the rules say ${t.angles.join('')}`);
        if (asked !== (t.off ? 1 : 0)) bad.push(`${at}: "fit" asked ${asked} times (${said.join(',')})`);
        met[t.off > 1 ? 'many' : t.off ? 'one' : t.on ? 'trail' : 'none']++;
      }
      return [!bad.length, bad.slice(0, 5)];
    });
    await ses.close(b);
  }
  if (!Object.values(met).every(Boolean)) notRun('FEEL 10', 'every kind of tap', `the taps gave ${JSON.stringify(met)}`);
}

// ---------------------------------------------------------------- SND 6 to 8

const sound = (b, frame) => G.stateOf(b, frame).then((s) => s.audio);

async function firstClick() {
  const b = await ses.open({ ...G.WIDE, query: '', label: 'first click', before: G.SOUND_PROBE });
  await part('SND 6', 'the title waiting: no AudioContext', async () => {
    await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await sleep(1500);
    const n = await b.eval('window.__v02.contexts');
    const a = await sound(b);
    return [n === 0 && a.context === 'none', { contexts: n, state: a.context }];
  });
  await part('SND 6', 'after Play it runs', async () => {
    await click(b, '#btnPlay');
    const s = await G.until(b, "s.audio.context === 'running'", { timeout: 15000, what: 'a running sound system' });
    const n = await b.eval('window.__v02.contexts');
    return [n >= 1 && s.audio.sfx === true && s.audio.music === true, { contexts: n, audio: { context: s.audio.context, sfx: s.audio.sfx, music: s.audio.music } }];
  });
  const m = await ses.open({ ...G.WIDE, query: '?mute=1', label: 'muted', before: G.SOUND_PROBE });
  await part('SND 6', '?mute=1: no AudioContext even after Play and taps, the log still kept', async () => {
    await G.until(m, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await click(m, '#btnPlay');
    await playing(m, 1);
    await G.tapTile(m, idx(0, 0));
    await sleep(600);
    const n = await m.eval('window.__v02.contexts');
    const a = await sound(m);
    return [n === 0 && a.context === 'none' && a.log.includes('rustle'), { contexts: n, state: a.context, log: a.log.slice(-5) }];
  });
}

/**
 * SND 7's ear: an AudioWorklet beside the speakers keeps the peak of every block of sound the game puts out, stamped with
 * the audio clock. SOUND_PROBE's analyser is read by a timer of the page, and on a busy page (without a graphics card one
 * picture can take most of a second) the timer comes after a short sound like the rustle is over, and misses it.
 */
const EAR = `(() => {
  const ear = window.__v02ear = { ctx: null, blocks: [], error: '' };
  const worklet = 'registerProcessor("v02-ear", class extends AudioWorkletProcessor { process(inputs) {'
    + ' let m = 0; for (const ch of inputs[0]) for (let i = 0; i < ch.length; i++) m = Math.max(m, Math.abs(ch[i]));'
    + ' this.port.postMessage([currentTime, m]); return true; } });';
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...rest) {
    const out = connect.call(this, to, ...rest);
    const ctx = this.context;
    if (!ear.ctx && to === ctx.destination && !(ctx instanceof OfflineAudioContext)) {
      ear.ctx = ctx;
      const heard = this;
      ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' }))).then(() => {
        const node = new AudioWorkletNode(ctx, 'v02-ear');
        const silent = ctx.createGain();
        silent.gain.value = 0;
        node.port.onmessage = (e) => { ear.blocks.push(e.data); if (ear.blocks.length > 60000) ear.blocks.splice(0, 20000); };
        connect.call(heard, node);
        connect.call(node, silent);
        connect.call(silent, ctx.destination);
      }).catch((e) => { ear.error = String(e.message || e); });
    }
    return out;
  };
})();`;

/** The audio clock now, once the ear is listening. */
const earNow = async (b) => { await b.waitFor('window.__v02ear.blocks.length > 0', 15000); return b.eval('window.__v02ear.ctx.currentTime'); };

/** The loudest block of the audio clock's [from, to], once the ear has heard up to `to`; an error when it missed some. */
const earLoudest = (b, from, to) => b.eval(`new Promise((done, fail) => {
  const ear = window.__v02ear, t0 = performance.now();
  const wait = () => {
    if (ear.blocks[ear.blocks.length - 1][0] < ${to}) return performance.now() - t0 > 15000 ? fail(new Error('the sound stopped coming ' + ear.error)) : setTimeout(wait, 20);
    const inside = ear.blocks.filter(([t]) => t >= ${from} && t <= ${to});
    if (inside.length < 0.9 * (${to} - ${from}) * ear.ctx.sampleRate / 128) return fail(new Error('only ' + inside.length + ' blocks of sound heard'));
    done(Math.max(0, ...inside.map((x) => x[1])));
  };
  wait();
})`);

async function switches() {
  const b = await ses.open({ ...G.WIDE, query: '?anim=0', label: 'switches', before: [G.SOUND_PROBE, EAR] });
  /** The loudest output in the `ms` after `wait` ms from now. */
  const listen = async (wait, ms) => { await sleep(wait); const t = await earNow(b); await sleep(ms); return earLoudest(b, t, t + ms / 1000); };
  /** A tap on tile (0,0): the loudest from just before it to 900 ms after it, however long the page takes over it. */
  const tapHeard = async () => {
    const t = await earNow(b);
    await G.tapTile(b, idx(0, 0));
    await sleep(900);
    return earLoudest(b, t, Math.max(t + 0.9, await earNow(b)));
  };
  const names = async () => [await G.nameOf(b, '#btnSound'), await G.nameOf(b, '#btnMusic')];
  let first = [];
  await part('SND 7', 'music plays after Play', async () => {
    await G.until(b, "s.phase === 'title' && !s.busy", { what: 'the title' });
    await click(b, '#btnPlay');
    await playing(b, 1);
    first = await names();
    const loud = await listen(500, 3000);
    return [loud > 0.01, { peak: Number(loud.toFixed(4)) }];
  });
  await part('SND 7', 'Music off: quiet at once, the sounds still play; only music is off', async () => {
    await click(b, '#btnMusic');
    const still = await listen(350, 1500);
    const rustle = await tapHeard();
    const a = await sound(b);
    return [a.music === false && a.sfx === true && still < 0.005 && rustle > 0.005, { music: a.music, sfx: a.sfx, silence: Number(still.toFixed(4)), rustle: Number(rustle.toFixed(4)) }];
  });
  await part('SND 7', 'Sound off: a tap is silent; music on again plays with the sounds still off', async () => {
    await click(b, '#btnSound');
    await sleep(600);
    const rustle = await tapHeard();
    await click(b, '#btnMusic');
    const music = await listen(300, 3000);
    const a = await sound(b);
    return [a.sfx === false && a.music === true && rustle < 0.005 && music > 0.01, { sfx: a.sfx, music: a.music, tap: Number(rustle.toFixed(4)), musicPeak: Number(music.toFixed(4)) }];
  });
  await part('SND 7', 'remembered: after a reload sound is off, music on; then music off stays off', async () => {
    await b.reload();
    await G.until(b, "s.phase === 'title' && !s.busy", { timeout: 60000, what: 'the title after a reload' });
    const a = await sound(b);
    await click(b, '#btnPlay');
    await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    const after = await names();
    await click(b, '#btnMusic');
    await b.reload();
    await G.until(b, "s.phase === 'title' && !s.busy", { timeout: 60000, what: 'the title after a second reload' });
    await click(b, '#btnPlay');
    await G.until(b, "s.phase === 'play' && !s.busy", { timeout: 60000 });
    const quietNow = await listen(500, 2500);
    const c = await sound(b);
    return [a.sfx === false && a.music === true && after[0] !== first[0] && after[1] === first[1] && c.sfx === false && c.music === false && quietNow < 0.005,
      { afterReload: { sfx: a.sfx, music: a.music }, names: { first, after }, second: { sfx: c.sfx, music: c.music, peak: Number(quietNow.toFixed(4)) } }];
  });
}

async function hiddenAndPaused() {
  const b = await G.openHarness(ses, site, { ...G.WIDE, query: '', before: G.SOUND_PROBE });
  const post = (what) => b.eval(`document.getElementById('game').contentWindow.postMessage({ type: 'nb3-studio', do: '${what}' }, location.origin)`);
  const frame = '#game';
  const until = (expr, what) => G.until(b, expr, { frame, timeout: 15000, what });
  await part('SND 8', 'paused by the studio: suspended and no frames; resumed: running', async () => {
    await G.until(b, "s.phase === 'title' && !s.busy", { frame, timeout: 60000, what: 'the title in the frame' });
    const r = await rectInFrame(b, frame, '#btnPlay');
    await tapAt(b, r.cx, r.cy);
    await until("s.audio.context === 'running' && s.phase === 'play' && !s.busy", 'a running sound system in play');
    await post('pause');
    await until("s.paused === true && s.audio.context === 'suspended'", 'suspended by pause');
    const f0 = (await G.stateOf(b, frame)).frames;
    await sleep(1500);
    const f1 = (await G.stateOf(b, frame)).frames;
    await post('resume');
    await until("s.paused === false && s.audio.context === 'running'", 'running after resume');
    return [f1 === f0, { framesWhilePaused: f1 - f0 }];
  });
  const hide = (hidden) => b.eval(`(() => { const d = document.getElementById('game').contentDocument;
    Object.defineProperty(d, 'visibilityState', { configurable: true, get: () => '${hidden ? 'hidden' : 'visible'}' });
    Object.defineProperty(d, 'hidden', { configurable: true, get: () => ${hidden} });
    d.dispatchEvent(new d.defaultView.Event('visibilitychange')); })()`);
  await part('SND 8', 'hidden: suspended; visible again: running', async () => {
    await until("s.audio.context === 'running'", 'a running sound system');
    await hide(true);
    await until("s.audio.context === 'suspended'", 'suspended when hidden');
    await hide(false);
    await until("s.audio.context === 'running'", 'running when visible again');
    return true;
  });
}

// ---------------------------------------------------------------- the run

const SCENARIOS = [
  ['the wind', ['FEEL 1'], wind],
  ['the paw', ['FEEL 2'], paw],
  ['notes and acorns', ['FEEL 3', 'FEEL 4'], notes],
  ['the hint', ['FEEL 5'], hints],
  ['the breathing button', ['FEEL 6'], breathing],
  ['Michael and the tree', ['FEEL 7'], toys],
  ['rooted, bridge, ground', ['FEEL 8'], stubborn],
  ['three moods', ['FEEL 9'], moods],
  ['the tick of a fit', ['FEEL 10'], fitTicks],
  ['first click', ['SND 6'], firstClick],
  ['the sound buttons', ['SND 7'], switches],
  ['paused and hidden', ['SND 8'], hiddenAndPaused],
];

try {
  const why = await G.unready(ses, site);
  if (why) {
    for (const id of Object.keys(IDS).filter(selected)) S.ok(id, 'the game is there', false, why);
  } else {
    for (const [name, ids, run] of SCENARIOS) {
      if (!ids.some(selected)) continue;
      const t0 = Date.now();
      try {
        await run();
      } catch (e) {
        for (const id of ids) ok(id, `${name}: stopped`, false, e.message);
        console.log(`.. ${name}: stopped: ${e.message}`);
      } finally {
        await ses.closeAll();
      }
      console.log(`.. ${name} (${Math.round((Date.now() - t0) / 1000)} s)`);
    }
    if (ses.log.errors.length) S.note(`console errors seen in this run: ${ses.log.errors.slice(0, 5).join(' | ')}`);
    if (ses.log.outside.size) S.note(`requests outside the site in this run: ${[...ses.log.outside].slice(0, 5).join(' ')}`);
  }
} catch (e) {
  S.crash(e);
} finally {
  await ses.closeAll();
  await site.close();
  S.finish();
}

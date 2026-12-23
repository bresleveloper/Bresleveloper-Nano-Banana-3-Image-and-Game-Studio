// main.js — the flow of Nuts for Michael: the title, a level and its turns, the win, the map and the ending; the
// keys, pause, the studio's messages and the read-only test hook (docs/v0.2/DESIGN.md 3, PLAN.md 3.5 and 3.8).
import { LEVELS, COLS, ROWS } from './levels.js';
import * as rules from './rules.js';
import * as progress from './progress.js';
import { createAudio } from './audio.js';
import { createClock } from './clock.js';
import { THEMES, POOLS, MICHAEL, THINGS, tileFile, texture, loadAll } from './art.js';
import { createView } from './view.js';
import { createActors } from './actors.js';
import { createHud, starWords } from './hud.js';
import { createFeel } from './feel.js';

const TILES = 15;
const WIN_SKIP = 340;   // ms after the ding from which a tap goes straight to the card
const SIDES_OUT = [[1, 0, -1, 4], [2, 1, 0, 8], [4, 0, 1, 1], [8, -1, 0, 2]];   // side, column, row, the other's side

const params = new URLSearchParams(location.search);
const whole = (name, lo, hi) => {
  const v = params.get(name);
  return v !== null && /^\d+$/.test(v) && Number(v) >= lo && Number(v) <= hi ? Number(v) : null;
};
const instant = params.get('anim') === '0';
const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

// ---------------------------------------------------------------- the state, and the hook that shows it

const memory = progress.load();
const S = {
  phase: 'loading',
  screen: 'title',
  level: 0,
  theme: 'morning',
  seed: null,
  board: null,
  angles: new Array(TILES).fill(0),
  start: new Array(TILES).fill(0),   // the angles this go started from
  limits: null,
  turns: 0,
  steps: [],
  won: false,
  heard: 0,          // the trail length last sounded
  half: 1,           // from this trail length on Michael stands tall and eager
  longest: 0,        // the longest trail of this go, for the hint button's patience
  knocked: false,    // the nuts of this win have been heard
  lastPass: 0,       // when the last passed-tile note sounded
  got: 0,            // acorns on the trail
  picked: 0,         // acorns picked up on the run
  hint: -1,
  visited: [],
  marks: { landed: null, ding: null, run: null, arrive: null, card: null },
  result: null,
  mapFrom: 'title',
  generation: 0,     // goes up with every new board; older flows stop
  seedUsed: false,
  motion: instant ? 'off' : reducedQuery.matches ? 'reduced' : 'full',
  quality: 'high',
  studioPaused: false,
  ready: false,
  shownAnything: false,
};

let view = null;
let actors = null;
let clock = null;
let audio = null;
let feel = null;

const busy = () => S.phase === 'loading' || S.phase === 'intro' || S.phase === 'win'
  || Boolean(view && (view.spinning() || view.moving('trail') || view.rising()));

function state() {
  const rects = view && view.stage.width > 1 ? Array.from({ length: TILES }, (_, i) => view.tileRect(i)) : [];
  return {
    v: 1,
    phase: S.phase,
    level: S.level,
    theme: S.theme,
    layout: view ? view.layout : 'wide',
    tilePx: view ? Math.round(view.stage.tile * 100) / 100 : 0,
    seed: S.seed,
    turns: S.turns,
    angles: S.angles.slice(),
    trail: { tiles: S.steps.map((s) => s.i), won: S.won },
    lit: view ? Math.max(0, Math.min(S.steps.length, Math.ceil(view.shown - 0.001))) : 0,
    acorns: { got: S.got, total: S.board ? S.board.acorns.length : 0 },
    stars: memory.stars.slice(),
    hint: S.hint,
    busy: busy(),
    paused: clock ? clock.paused : false,
    frames: clock ? clock.frames : 0,
    motion: S.motion,
    quality: S.quality,
    tileRects: rects,
    boxes: actors ? actors.boxes() : { michael: [0, 0, 0, 0], tree: [0, 0, 0, 0] },
    michael: { pose: actors ? actors.michael.pose : 'sit', at: actors ? actors.michael.at : 'start', visited: S.visited.slice() },
    marks: { ...S.marks },
    audio: audio ? audio.state() : { context: 'none', sfx: memory.sfx, music: memory.music, log: [] },
  };
}

Object.defineProperty(window, '__game', { value: Object.freeze({ state }), enumerable: true });

// ---------------------------------------------------------------- the parts

const game = document.getElementById('game');
const canvas = document.getElementById('scene');

audio = createAudio({ mute: params.get('mute') === '1', sfx: memory.sfx, music: memory.music });
clock = createClock({ instant, draw: () => view?.render(), slow: lowQuality });

const hud = createHud(game, {
  play: () => openLevel(firstToPlay()),
  levels: () => (S.phase === 'map' ? closeMap() : openMap()),
  hint,
  restart,
  sound: () => toggle('sfx'),
  music: () => toggle('music'),
  next,
  again,
  pick: (n) => openLevel(n),
  close: closeMap,
  clear: clearStars,
  endAgain: () => openLevel(1),
  tile: tapTile,
  press: (i, down) => { if (S.phase === 'play' && view && rules.canTurn(S.board, i)) view.press(i, down); else view?.press(i, false); },
});
hud.setSound(memory.sfx, memory.music);
game.dataset.motion = S.motion;

view = createView(canvas, clock, { lost: () => fail('webgl') });
if (view) {
  view.setMotion(S.motion);
  actors = createActors(view, clock);
  actors.setMotion(S.motion);
  view.onShown(lightTiles);
  feel = createFeel({ game, view, actors, clock, audio, state: S });
}

// ---------------------------------------------------------------- messages, pause, motion

const framed = window.parent !== window;
const post = (data) => { if (framed) window.parent.postMessage(data, location.origin); };

function updatePause() {
  const want = S.studioPaused || document.hidden;
  if (want === clock.paused) return;
  game.classList.toggle('is-paused', want);
  if (want) {
    clock.pause();
    audio.pause();
  } else {
    clock.resume();
    audio.resume();
    layout();
  }
}
window.addEventListener('message', (e) => {
  if (e.source !== window.parent || e.origin !== location.origin) return;
  const d = e.data;
  if (!d || d.type !== 'nb3-studio' || (d.do !== 'pause' && d.do !== 'resume')) return;
  S.studioPaused = d.do === 'pause';
  updatePause();
});
document.addEventListener('visibilitychange', updatePause);

reducedQuery.addEventListener?.('change', () => {
  if (S.motion === 'off') return;
  S.motion = reducedQuery.matches ? 'reduced' : 'full';
  game.dataset.motion = S.motion;
  view?.setMotion(S.motion);
  actors?.setMotion(S.motion);
  feel?.phase();
});

function lowQuality() {
  if (S.quality === 'low' || !view) return;
  S.quality = 'low';
  view.setRatio(1);
  actors?.setLow();
  game.classList.add('is-low');
}

function fail(why) {
  if (S.phase === 'failed') return;
  S.generation++;
  setPhase('failed');
  feel?.stop();
  clock.cancel('win');
  clock.cancel('actors');
  audio.pause();
  document.getElementById('noWebglText').textContent = why === 'art'
    ? 'The game could not start.' : 'This game needs WebGL, and this browser cannot start it.';
  canvas.hidden = true;
  hud.setBackdrop(S.theme, false);
  document.getElementById('noWebgl').hidden = false;
  post({ type: 'nb3-game', state: 'failed', why });
}

// ---------------------------------------------------------------- sound switches and clicks

function toggle(which) {
  memory[which] = !memory[which];
  if (which === 'sfx') audio.setSfx(memory.sfx);
  else audio.setMusic(memory.music);
  progress.save(memory);
  hud.setSound(memory.sfx, memory.music);
}

// the first click that starts the game also starts the sound; later clicks wake it again
document.addEventListener('click', (e) => {
  const target = e.target instanceof Element ? e.target : null;
  if (S.phase !== 'title' || target?.closest('#btnPlay, #btnLevels')) audio.unlock();
  if (target?.closest('button.round, button.btn, button.pill, button.quiet, button.map__card')) audio.play('button');
}, true);

// ---------------------------------------------------------------- layout

function setPhase(phase) {
  S.phase = phase;
  hud.setPhase(phase);
  feel?.phase();
}

function layout() {
  if (!view || S.phase === 'failed') return;
  const width = game.clientWidth;
  const height = game.clientHeight;
  if (!view.resize(width, height, S.screen)) return;
  game.dataset.layout = view.layout;
  game.style.setProperty('--tile', `${view.stage.tile}px`);
  hud.layoutTiles(Array.from({ length: TILES }, (_, i) => view.tileRect(i)));
  hud.fitBackdrop();
  actors.relayout();
  if (S.phase === 'card') placeCard();
}
new ResizeObserver(layout).observe(game);

/** Draws the first picture at once (even when paused) and tells the studio the game is ready. */
function firstPicture() {
  if (S.ready || !view) return;
  S.ready = true;
  view.render();
  post({ type: 'nb3-game', state: 'ready' });
}

// ---------------------------------------------------------------- the art of a board

async function boardArt(theme, kinds, numbers) {
  const files = kinds.map((k, i) => tileFile(theme, k === 'X' ? 'I' : k, numbers[i]));
  const pad = tileFile(theme, 'I', 1);
  const needed = [...files, pad, THINGS.tree, MICHAEL.sit];
  const failed = await loadAll([...needed, ...Object.values(MICHAEL), THINGS.acorn, THINGS.hazelnut, THINGS.roots, THINGS.bridge]);
  if (!S.shownAnything && needed.some((f) => failed.includes(f))) return null;
  return { pictures: files.map((f) => texture(f)), pad: texture(pad) };
}

/** After a win on the last level of a theme, the next theme's pictures are fetched ahead. */
function fetchAhead(n) {
  const next = LEVELS[n];
  if (!next || next.theme === LEVELS[n - 1].theme) return;
  const numbers = rules.pictures(next, POOLS[next.theme]);
  const kinds = [...next.tiles.replace(/\s/g, '')];
  loadAll([...kinds.map((k, i) => tileFile(next.theme, k === 'X' ? 'I' : k, numbers[i])), THEMES[next.theme].backdrop]);
}

function showBoard({ theme, board, angles, pictures, pad }) {
  S.theme = theme;
  game.dataset.theme = theme;
  view.setBoard({
    theme, kinds: board.kinds, angles, rooted: board.rooted, pair: board.pair, start: board.start, end: board.end,
    pictures, padPicture: pad,
  });
  actors.setBoard({ start: board.start, end: board.end, acorns: board.acorns, theme });
  hud.setBackdrop(theme, S.shownAnything && S.motion === 'full');
  view.zoom(1);
  S.shownAnything = true;
}

// ---------------------------------------------------------------- the title

// the title's own board (PLAN decision 1): a whole trail through all 15 tiles, places as column and row
const TITLE_TRAIL = '00 01 02 12 11 10 20 30 40 41 31 21 22 32 42';

function titleLevel() {
  const places = TITLE_TRAIL.split(' ').map((p) => [Number(p[0]), Number(p[1])]);
  const sideTo = ([c, r], [c2, r2]) => (c2 > c ? 2 : c2 < c ? 8 : r2 > r ? 4 : 1);
  const tiles = new Array(TILES).fill('.');
  const angles = new Array(TILES).fill(0);
  places.forEach((at, k) => {
    const from = k ? sideTo(at, places[k - 1]) : 8;
    const to = k < places.length - 1 ? sideTo(at, places[k + 1]) : 2;
    const i = at[1] * COLS + at[0];
    tiles[i] = (from | to) === 10 || (from | to) === 5 ? 'I' : 'L';
    angles[i] = [0, 1, 2, 3].find((a) => rules.openings(tiles[i], a) === (from | to));
  });
  return { n: 0, theme: 'morning', start: 0, end: 2, tiles: tiles.join(''), angles: angles.join('') };
}

async function showTitle() {
  const generation = ++S.generation;
  const title = titleLevel();
  const board = rules.makeBoard(title);
  const art = await boardArt('morning', board.kinds, rules.pictures(title, POOLS.morning));
  if (generation !== S.generation) return;
  if (!art) { fail('art'); return; }
  S.screen = 'title';
  feel.stop();
  feel.specks('morning');
  audio.mood('morning');
  audio.undip();
  Object.assign(S, { level: 0, board, angles: board.angles.slice(), turns: 0, seed: null, got: 0, hint: -1 });
  showBoard({ theme: 'morning', board, angles: S.angles, ...art });
  const trail = rules.trace(board, S.angles);
  S.steps = trail.steps;
  S.won = trail.won;
  S.heard = S.steps.length;
  view.setTrail(S.steps, S.won);
  view.headless(true);
  view.showTo(S.steps.length + 0.5);
  hud.showTitle(memory.stars.some(Boolean));
  setPhase('title');
  layout();
  firstPicture();
}

const firstToPlay = () => {
  const k = memory.stars.findIndex((s) => !s);
  return k >= 0 ? k + 1 : memory.last;
};

// ---------------------------------------------------------------- a level

async function openLevel(n, { seed } = {}) {
  if (!view || S.phase === 'failed') return;
  const generation = ++S.generation;
  const level = LEVELS[n - 1];
  const fromKeyboard = document.activeElement?.matches?.('button:focus-visible') ?? false;
  clock.cancel('win');
  clock.cancel('fly');
  hud.dropFlights();
  feel.stop();
  audio.undip();
  setPhase('intro');
  if (seed === undefined) {
    seed = !S.seedUsed ? whole('seed', 0, 2 ** 32 - 1) : null;
    S.seedUsed = true;
  }
  if (n === 1) seed = null;   // level 1 never changes
  const board = rules.makeBoard(level);
  const angles = seed === null ? board.angles.slice() : rules.scramble(board, level, seed);
  let limits = { best: level.best, three: level.three, two: level.two, needAllAcorns: level.needAllAcorns };
  if (seed !== null) {
    const best = rules.best(board, angles, level.needAllAcorns);
    if (Number.isFinite(best)) limits = { ...limits, best, three: best + 4, two: level.two + (best - level.best) };
  }
  const art = await boardArt(level.theme, board.kinds, rules.pictures(level, POOLS[level.theme]));
  if (generation !== S.generation) return;
  if (!art) { fail('art'); return; }

  S.screen = 'play';
  const shortest = Math.min(...rules.solve(board).map((t) => t.steps.length));
  Object.assign(S, {
    level: n, board, angles: angles.slice(), start: angles.slice(), seed, limits, turns: 0, hint: -1,
    steps: [], won: false, got: 0, picked: 0, visited: [], result: null, half: Math.ceil(shortest / 2),
  });
  showBoard({ theme: level.theme, board, angles, ...art });
  feel.specks(level.theme);
  audio.mood(level.theme);
  memory.last = n;
  progress.save(memory);
  hud.setLevel(n, level.name, board.acorns.length);
  hud.setBest(limits.best);
  hud.setTurns(0);
  const windy = n === 1 && !memory.wind && !clock.instant;   // the very first time, the wind shows the goal
  if (windy && !(await blow(angles, generation))) return;
  setPhase('play');
  layout();
  const trail = rules.trace(board, S.angles);
  S.steps = trail.steps;
  S.won = trail.won;
  S.heard = S.longest = S.steps.length;
  view.setTrail(S.steps, S.won);
  const up = windy ? Promise.resolve() : feel.intro(n, board);
  up.then(() => { if (generation === S.generation) growTrail(); });
  updateAcorns(false);
  labelAll();
  feel.paw(n === 1 && !memory.stars[0] ? 7 : -1);
  firstPicture();
  if (fromKeyboard) hud.focusTile(board.start * COLS);
}

/** The angles with the trail whole: each tile of the solution turned back until its openings are right. */
function wholeAngles(board, angles) {
  const out = angles.slice();
  for (const { i, from, to } of rules.solve(board)[0]?.steps ?? []) {
    for (let k = 0; k < 4; k++) {
      const a = (angles[i] + 4 - k) % 4;
      if (rules.openings(board.kinds[i], a) !== (from | to)) continue;
      out[i] = a;
      break;
    }
  }
  return out;
}

/**
 * The wind of level 1, once: the whole trail, a gust, two tiles spin out of place. A tap skips it.
 * @returns {Promise<boolean>} false when another board took over meanwhile.
 */
async function blow(angles, generation) {
  const tiles = [7, 8];   // (2,1) and (3,1)
  const gone = () => generation !== S.generation || S.phase !== 'intro';
  S.angles = wholeAngles(S.board, angles);
  for (let i = 0; i < TILES; i++) view.setAngle(i, S.angles[i]);
  layout();
  const trail = rules.trace(S.board, S.angles);
  S.steps = trail.steps;
  S.won = trail.won;
  S.heard = S.steps.length;
  view.setTrail(S.steps, S.won);
  view.headless(true);
  view.showTo(S.steps.length + (S.won ? 0.5 : 0));
  labelAll();
  firstPicture();
  memory.wind = true;
  progress.save(memory);
  await feel.wind((k) => {
    const i = tiles[k];
    const quarters = (angles[i] - S.angles[i] + 4) % 4;
    S.angles[i] = angles[i];
    view.spin(i, quarters + 4, { ms: 520 });
    followTrail();
    labelAll();
  });
  if (gone()) return false;
  S.angles = angles.slice();
  for (const i of tiles) view.setAngle(i, angles[i]);
  view.headless(false);
  actors.sit('start');
  return true;
}

// ---------------------------------------------------------------- the trail

function lightTiles(shown) {
  const lit = new Set(S.steps.slice(0, Math.max(0, Math.ceil(shown - 0.001))).map((s) => s.i));
  for (let i = 0; i < TILES; i++) view.setLit(i, lit.has(i), S.phase === 'title' || S.phase === 'loading');
}

/** The line runs on up to the first tile still turning, 60 ms a tile. */
function growTrail() {
  if (!view || !S.board || S.phase === 'failed' || S.phase === 'win' || S.phase === 'card') return;
  const turning = S.steps.findIndex((s) => view.spinning(s.i));
  const target = turning >= 0 ? turning : S.steps.length + (S.won ? 0.5 : 0);
  if (target >= S.steps.length && S.steps.length > S.heard) {
    audio.play('grow', { step: S.steps.length - 1, count: S.steps.length - S.heard });
    S.heard = S.steps.length;
    if (S.phase === 'play') actors.grew(S.steps.length >= S.half);
    if (S.steps.length > S.longest) {
      S.longest = S.steps.length;
      feel.progress();
    }
  }
  if (target > view.shown + 0.001) view.grow(target);
  else view.showTo(target);
}

const sameStep = (a, b) => a && b && a.i === b.i && a.from === b.from && a.to === b.to;

/** After a change of the angles: the line is cut where it no longer holds and runs on again. */
function followTrail() {
  const trail = rules.trace(S.board, S.angles);
  let keep = 0;
  while (keep < trail.steps.length && sameStep(trail.steps[keep], S.steps[keep])) keep++;
  const changed = keep < trail.steps.length || keep < S.steps.length || trail.won !== S.won;
  const before = S.steps.length;
  S.steps = trail.steps;
  S.won = trail.won;
  if (changed) view.setTrail(S.steps, S.won, keep);
  if (S.steps.length < S.heard) {
    audio.play('break');
    S.heard = S.steps.length;
    if (S.phase === 'play') actors.broke();
  }
  lightTiles(view.shown);
  return before !== S.steps.length;
}

function updateAcorns(sound) {
  const on = rules.acornsOn(S.board, S.steps);
  actors.joined(on, sound);
  if (sound && on.length > S.got) audio.play('acorn');
  S.got = on.length;
  hud.setAcorns(on.length, S.board.acorns.length);
}

const SIDES = { 1: 'top', 2: 'right', 4: 'bottom', 8: 'left' };

function labelAll() {
  const { board } = S;
  const on = new Set(S.steps.map((s) => s.i));
  for (let i = 0; i < TILES; i++) {
    const kind = board.kinds[i];
    let what = 'grass';
    if (kind === 'X') what = 'bridge';
    else if (kind !== '.') {
      const open = rules.openings(kind, S.angles[i]);
      if (kind === 'I') what = `straight trail, ${open & 8 ? 'left to right' : 'top to bottom'}`;
      else what = `corner, ${[1, 2, 4, 8].filter((s) => open & s).map((s) => SIDES[s]).join(' to ')}`;
      if (board.rooted[i]) what += ', rooted, cannot turn';
      if (board.pair[i]) what += ', turns with another';
    }
    if (on.has(i)) what += ', on the trail';
    if (board.acorns.includes(i)) what += ', acorn';
    hud.label(i, `Row ${Math.floor(i / COLS) + 1}, column ${(i % COLS) + 1}, ${what}`);
  }
}

// ---------------------------------------------------------------- turning

const spins = new Set();

function spinTiles(turned, tapped, quarters) {
  const generation = S.generation;
  const mine = turned.map((t) => {
    const spin = view.spin(t, quarters, { delay: t === tapped ? 0 : 40 });
    spins.add(spin);
    spin.then((done) => {
      spins.delete(spin);
      if (generation !== S.generation) return;
      if (done) actors.puff(t);
      growTrail();
    });
    if (S.board.pair[t]) view.flashRing(t);
    return spin;
  });
  Promise.all(mine).then((done) => {
    if (!done.every(Boolean) || generation !== S.generation || S.phase !== 'play') return;
    const seams = joins(turned);
    if (!seams.length) return;
    view.sparks(seams);
    audio.play('fit');
  });
}

/** Where a turned tile now fits a neighbour that is off the trail: pairs [i, j], each seam once. */
function joins(turned) {
  const { board } = S;
  const onTrail = new Set(S.steps.map((step) => step.i));
  const seen = new Set();
  const seams = [];
  for (const i of turned) {
    const open = rules.openings(board.kinds[i], S.angles[i]);
    for (const [side, dc, dr, facing] of SIDES_OUT) {
      const c = (i % COLS) + dc;
      const r = Math.floor(i / COLS) + dr;
      if (!(open & side) || c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
      const j = r * COLS + c;
      if (onTrail.has(j) || view.spinning(j) || !(rules.openings(board.kinds[j], S.angles[j]) & facing)) continue;
      const key = Math.min(i, j) * TILES + Math.max(i, j);
      if (seen.has(key)) continue;
      seen.add(key);
      seams.push([i, j]);
    }
  }
  return seams;
}

/** Everything that follows a change of the angles at a tap, hint or Start again. */
function changed() {
  const longer = followTrail();
  updateAcorns(true);
  labelAll();
  hud.setTurns(S.turns);
  if (S.won) startWin();
  else {
    if (longer) hud.announce(`The trail reaches ${S.steps.length} ${S.steps.length === 1 ? 'tile' : 'tiles'}.`);
    growTrail();
  }
}

function tapTile(i) {
  if (S.phase !== 'play') return;
  const { board } = S;
  if (!rules.canTurn(board, i)) {
    if (board.kinds[i] === '.') {
      audio.play('rustle');
      actors.rustle(i);
    } else {
      audio.play('knock');
      view.wobble(i);
    }
    return;
  }
  const turn = rules.turn(board, S.angles, i);
  S.angles = turn.angles;
  S.turns++;
  S.hint = -1;
  feel.turned();
  actors.leanTo(i);
  audio.play('turn', { rnd: Math.random() });
  spinTiles(turn.turned, i, 1);
  changed();
}

/** The first press shows the first wrong tile; a second one turns it right. */
function hint() {
  if (S.phase !== 'play') return;
  const i = rules.hintTile(S.board, S.angles);
  if (i < 0) return;
  const partner = S.board.partner[i];
  if (i !== S.hint) {
    S.hint = i;
    view.glow(i);
    if (partner >= 0) view.glow(partner);
    if (S.motion === 'full') actors.shake(1, 500);
    actors.leanTo(i, 600);
    feel.progress();
    return;
  }
  let angles = S.angles;
  let quarters = 0;
  let turned = [];
  while (quarters < 3) {
    const turn = rules.turn(S.board, angles, i);
    ({ angles, turned } = turn);
    quarters++;
    if (rules.hintTile(S.board, angles) !== i) break;
  }
  if (!turned.length) return;
  S.angles = angles;
  S.turns += quarters;
  S.hint = -1;
  feel.turned();
  audio.play('turn', { rnd: Math.random() });
  spinTiles(turned, i, quarters);
  changed();
}

function restart() {
  if (S.phase !== 'play') return;
  const generation = S.generation;
  S.angles = S.start.slice();
  S.turns = 0;
  S.hint = -1;
  for (let i = 0; i < TILES; i++) {
    if (!rules.canTurn(S.board, i)) continue;
    const spin = view.spinTo(i, S.angles[i], 300);
    spins.add(spin);
    spin.then(() => {
      spins.delete(spin);
      if (generation === S.generation) growTrail();
    });
  }
  S.visited = [];
  feel.progress();
  changed();
}

function again() {
  if (S.phase !== 'card') return;
  const level = LEVELS[S.level - 1];
  if (S.level === 1) {
    openLevel(1);
    return;
  }
  const board = rules.makeBoard(level);
  let seed = 0;
  for (let k = 0; k < 50; k++) {
    seed = (Math.random() * 2 ** 32) >>> 0;
    if (rules.scramble(board, level, seed).join() !== S.start.join()) break;
  }
  openLevel(S.level, { seed });
}

function next() {
  if (S.phase !== 'card') return;
  if (S.level >= LEVELS.length) showEnd();
  else openLevel(S.level + 1);
}

// ---------------------------------------------------------------- the win

/** The card stays clear of Michael and the tree; above the board when the meadow there has room for it. */
function placeCard() {
  const { michael, tree } = actors.boxes();
  hud.placeCard([michael, tree], view.tileRect(0)[1]);
}

async function startWin() {
  const generation = S.generation;
  const { board } = S;
  const steps = S.steps;
  const n = steps.length;
  setPhase('win');
  const allAcorns = rules.acornsOn(board, steps).length === board.acorns.length;
  const stars = rules.starsFor(S.limits, S.turns, allAcorns);
  S.result = { stars, turns: S.turns, best: S.limits.best, allAcorns };
  progress.record(memory, S.level, stars);
  progress.save(memory);
  S.marks = { landed: null, ding: null, run: null, arrive: null, card: null };
  S.visited = [];
  S.picked = 0;
  S.knocked = false;
  S.lastPass = 0;
  fetchAhead(S.level);
  const still = () => generation !== S.generation || S.phase !== 'win';

  // the last tile lands; the last piece of gold runs to the tree
  await Promise.all([...spins]);
  if (still()) return;
  S.marks.landed = performance.now();
  view.headless(true);
  if (n > S.heard) audio.play('grow', { step: n - 1, count: n - S.heard });   // the scale notes end
  S.heard = n;
  const left = n + 0.5 - view.shown;
  if (left > 0) view.grow(n + 0.5, Math.min(60, 140 / left));
  if (!(await clock.wait(155, { group: 'win' })) || still()) return;

  // Ding
  S.marks.ding = performance.now();
  view.showTo(n + 0.5);
  audio.play('ding');
  audio.dip();
  hud.announce(`The trail is whole. Michael reached his nuts. ${starWords(stars)}`);
  if (S.motion === 'full') {
    actors.shake(1, 500);
    view.band(350);
    view.wave(steps.map((s) => s.i));
    clock.tween(400, (e) => view.zoom(1 + 0.04 * e), { group: 'win.zoom' });
  }
  if (!(await clock.wait(355, { group: 'win' })) || still()) return;

  // he crouches, then runs along the player's own trail
  S.marks.run = performance.now();
  const reduced = S.motion === 'reduced';
  if (!reduced && !(await actors.crouch(120))) return;
  if (still()) return;
  const perTile = reduced ? 100 : Math.min(260, Math.max(180, 2700 / n));
  audio.play('chatter', { rnd: Math.random() });
  let feetAt = -Infinity;
  const feet = () => {   // two ticks a tile: a sound cannot be stopped, so a skip must leave none to come
    if (performance.now() - feetAt < 100) return;
    feetAt = performance.now();
    audio.play('feet', { count: 2 });
  };
  feet();
  const ran = await actors.run(view.path, steps, {
    msPerStep: perTile,
    hops: !reduced,
    under: (k) => S.board.kinds[steps[k].i] === 'X' && (steps[k].from === 1 || steps[k].from === 4),
    onTile: (k) => {   // he lands: feet, a puff, the note of this tile, which gives a little
      feet();
      if (performance.now() - S.lastPass >= 90) {
        S.lastPass = performance.now();
        audio.play('pass', { step: k });
      }
      if (!reduced) {
        actors.stepPuff();
        view.dip(steps[k].i);
      }
      S.visited.push(steps[k].i);
      pickUp(steps[k].i);
    },
  });
  if (!ran || still()) return;

  // onto the tree's pad
  if (!(await actors.jump(reduced ? 140 : 300, reduced ? 0 : 0.5)) || still()) return;
  arrive(reduced);
  if (!(await clock.wait(900, { group: 'win' })) || still()) return;
  showCard();
}

function pickUp(i) {
  const from = actors.collect(i);
  if (!from) return;
  audio.play('pickup', { n: Math.min(3, ++S.picked) });
  if (S.motion !== 'reduced' && !clock.instant) hud.flyAcorn(from, clock, 350);
}

function arrive(still) {
  S.marks.arrive = performance.now();
  audio.play('chatterShort', { rnd: Math.random() });
  audio.play('chord');
  if (!still) {
    actors.shake(4, 600);
    actors.dropNuts();
    actors.cheer(3);
    actors.leaves();
    clock.wait(400, { group: 'win' }).then((ran) => { if (ran) knocks(); });   // as the first nut lands
  } else {
    actors.dropNuts(true);
    actors.pose('cheer');
    knocks();
  }
}

/** The nuts falling, heard once a win. */
function knocks() {
  if (S.knocked) return;
  S.knocked = true;
  audio.play('nuts');
}

/** A tap after the ding: straight to the card, with the same result. */
function skipWin() {
  if (S.phase !== 'win' || S.marks.ding === null || performance.now() - S.marks.ding < WIN_SKIP) return false;
  const steps = S.steps;
  clock.cancel('win');
  clock.cancel('actors');
  clock.cancel('fly');
  hud.dropFlights();
  view.showTo(steps.length + 0.5);
  view.headless(true);
  if (S.motion === 'full') view.zoom(1.04);
  S.visited = steps.map((s) => s.i);
  for (const i of S.visited) actors.collect(i);
  S.marks.run ??= performance.now();
  if (S.marks.arrive === null) {
    S.marks.arrive = performance.now();
    audio.play('chatterShort');
    audio.play('chord');
  }
  knocks();
  actors.arrived();
  showCard();
  return true;
}
// a click, not a pointerdown: the card must not appear under a finger that is still down and take its tap
game.addEventListener('click', () => { skipWin(); });

function showCard() {
  if (S.phase !== 'win') return;
  const { stars, turns, best, allAcorns } = S.result;
  const level = LEVELS[S.level - 1];
  const line = level.needAllAcorns && !allAcorns
    ? 'He made it, but the acorns are still out there.'
    : ['He made it!', 'Lovely trail!', 'Perfect trail!'][stars - 1];
  hud.showCard({ line, turns: `${turns} ${turns === 1 ? 'turn' : 'turns'}. Best: ${best}.`, stars, last: S.level === LEVELS.length });
  setPhase('card');
  S.marks.card = performance.now();
  audio.undip();
  placeCard();
  hud.focusNext();
  const generation = S.generation;
  for (let k = 1; k <= stars; k++) {
    clock.wait(20 + 180 * k, { group: 'win' }).then((ran) => {
      if (ran && generation === S.generation) audio.play('star', { n: k });
    });
  }
}

function showEnd() {
  setPhase('end');
  hud.showEnd(memory.stars);
  feel.ending(memory.stars.reduce((a, b) => a + b, 0));
  clock.invalidate();
}

// ---------------------------------------------------------------- taps beside the board

let michaelTaps = 0;
const inside = (x, y, [bx, by, bw, bh]) => bw > 0 && x >= bx && x <= bx + bw && y >= by && y <= by + bh;

// a tap skips the wind; Michael and the tree answer a tap (every third one on him is a flip)
game.addEventListener('click', (e) => {
  if (feel?.winding && e.timeStamp > feel.winding) {
    feel.skipWind();
    return;
  }
  if (!actors || !['title', 'play', 'card'].includes(S.phase) || e.target.closest?.('button, .pill, #card, #map, #end')) return;
  if (S.phase === 'card' && e.timeStamp < S.marks.card) return;   // the tap that just skipped to the card is used up
  const box = game.getBoundingClientRect();
  const { michael, tree } = actors.boxes();
  if (inside(e.clientX - box.left, e.clientY - box.top, michael)) {
    audio.play('chatterShort', { rnd: Math.random() });
    actors.tapped(++michaelTaps % 3 === 0);
  } else if (inside(e.clientX - box.left, e.clientY - box.top, tree)) {
    actors.tapTree();
    clock.wait(396, { group: 'actors.toy' }).then((ran) => { if (ran) audio.play('nuts', { count: 1 }); });
  }
});
game.addEventListener('pointerdown', () => feel?.poke(), true);

// ---------------------------------------------------------------- the map

function openMap() {
  if (!['title', 'play', 'card', 'end'].includes(S.phase)) return;
  S.mapFrom = S.phase;
  const current = S.level || firstToPlay();
  setPhase('map');
  hud.showMap(memory.stars, current);
  hud.focusMap(current);
}

function closeMap() {
  if (S.phase !== 'map') return;
  setPhase(S.mapFrom);
  if (S.mapFrom === 'title') hud.showTitle(memory.stars.some(Boolean));
  if (S.mapFrom === 'card') hud.focusNext();
  else if (S.mapFrom === 'play') document.getElementById('levelPill').focus({ preventScroll: true });
}

function clearStars() {
  memory.stars.fill(0);
  progress.save(memory);
  hud.showMap(memory.stars, S.level || 1);
}

// ---------------------------------------------------------------- the keys

window.addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey) return;
  const key = e.key.toLowerCase();
  if (S.phase !== 'title' && !['tab', 'escape', 'shift'].includes(key)) audio.unlock();
  if (e.repeat) return;
  feel?.poke();
  if (feel?.winding && ['enter', ' ', 'escape'].includes(key)) {
    e.preventDefault();
    feel.skipWind();
    return;
  }
  if (S.phase === 'win' && ['enter', ' ', 'n'].includes(key)) {
    if (skipWin()) e.preventDefault();
    return;
  }
  if (key === 'r') restart();
  else if (key === 'h') hint();
  else if (key === 'm') toggle('sfx');
  else if (key === 'n') { if (S.level < LEVELS.length) next(); }
  else if (key === 'enter' && S.phase === 'card' && !(document.activeElement instanceof HTMLButtonElement)) next();
  else if (key === 'l') { if (S.phase === 'map') closeMap(); else openMap(); }
  else if (key === 'escape') { if (S.phase === 'map') closeMap(); else openMap(); }
});

// ---------------------------------------------------------------- start

if (!view) fail('webgl');
else {
  const first = whole('level', 1, LEVELS.length);
  if (first) openLevel(first);
  else showTitle();
}

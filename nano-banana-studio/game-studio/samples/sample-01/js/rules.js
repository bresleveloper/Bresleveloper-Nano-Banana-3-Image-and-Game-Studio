// rules.js — the rules of Sample 01: the board, the trail, turns, stars, hints, scrambles and tile pictures
// (docs/v0.2/DESIGN.md 3.4, 3.5 and 3.7). Pure: no page, no clock, and randomness only from a seed the caller gives.
//
// A tile's index is row * 5 + column. Side bits: top 1, right 2, bottom 4, left 8. Angles are quarter turns clockwise,
// kept by the caller apart from the board; no function here changes a board or an array it is given.

import { COLS, ROWS } from './levels.js';

const TILES = COLS * ROWS;
const TOP = 1;
const RIGHT = 2;
const BOTTOM = 4;
const LEFT = 8;
const AT_REST = { I: LEFT | RIGHT, L: TOP | RIGHT };   // the openings at angle 0
const STEP = { [TOP]: [0, -1], [RIGHT]: [1, 0], [BOTTOM]: [0, 1], [LEFT]: [-1, 0] };

const rotate = (sides, turns) => {
  const k = ((turns % 4) + 4) % 4;
  return ((sides << k) | (sides >> (4 - k))) & 15;
};
const opposite = (side) => rotate(side, 2);
const indexOf = ([c, r]) => r * COLS + c;
/** The two tiles of a linked pair are one unit, numbered by the first; every other tile is its own. */
const unitOf = (board, i) => (board.partner[i] >= 0 ? Math.min(i, board.partner[i]) : i);
/** A step is in an axis: 0 sideways, 1 up and down. */
const axisOf = (side) => (side === LEFT || side === RIGHT ? 0 : 1);

/**
 * The board of a level, which every other function here works on. `kinds` are 'I', 'L', 'X' (bridge) or '.'
 * (ground); `partner[i]` is the other tile of a linked pair, or -1; `pair[i]` is 'A' or 'B' for a linked tile.
 * @param {object} level an entry of LEVELS; `acorns`, `rooted` and `linked` may be left out.
 * @returns {{n: number, start: number, end: number, kinds: string[], angles: number[], acorns: number[],
 *   rooted: boolean[], partner: number[], pair: Array<'A'|'B'|null>}}
 */
export function makeBoard(level) {
  const rooted = new Array(TILES).fill(false);
  for (const place of level.rooted || []) rooted[indexOf(place)] = true;
  const partner = new Array(TILES).fill(-1);
  const pair = new Array(TILES).fill(null);
  (level.linked || []).forEach(([one, other], k) => {
    const a = indexOf(one);
    const b = indexOf(other);
    partner[a] = b;
    partner[b] = a;
    pair[a] = pair[b] = k === 0 ? 'A' : 'B';
  });
  return {
    n: level.n,
    start: level.start,
    end: level.end,
    kinds: [...level.tiles.replace(/\s/g, '')],
    angles: [...level.angles.replace(/\s/g, '')].map(Number),
    acorns: (level.acorns || []).map(indexOf),
    rooted,
    partner,
    pair,
  };
}

/**
 * The sides a tile of this kind joins at this angle, as side bits. Ground joins none, the bridge all four.
 * @param {string} kind 'I', 'L', 'X' or '.'.
 * @param {number} angle quarter turns clockwise.
 */
export function openings(kind, angle) {
  if (kind === 'X') return 15;
  return kind in AT_REST ? rotate(AT_REST[kind], angle) : 0;
}

/** Whether a tap turns tile i: not ground, not the bridge, not a rooted tile. */
export function canTurn(board, i) {
  return (board.kinds[i] === 'I' || board.kinds[i] === 'L') && !board.rooted[i];
}

/**
 * One tap on tile i.
 * @returns {{angles: number[], turned: number[]}} the angles after it, in a new array, and the tiles that turned: the
 *   tile, with its partner when linked; none when it cannot turn.
 */
export function turn(board, angles, i) {
  const next = angles.slice();
  if (!canTurn(board, i)) return { angles: next, turned: [] };
  const turned = board.partner[i] >= 0 ? [i, board.partner[i]] : [i];
  for (const t of turned) next[t] = (next[t] + 1) % 4;
  return { angles: next, turned };
}

/**
 * The trail from the start pad: into the left side of the first tile of the start row, along the joined sides and
 * straight on through the bridge, until a side does not join, the board ends, or a tile is entered a second time on the
 * same axis (so it always ends).
 * @returns {{steps: {i: number, from: number, to: number}[], won: boolean}} `from` and `to` are the side bits a step
 *   enters and leaves by; won when the trail leaves by the right side of the end row.
 */
export function trace(board, angles) {
  const steps = [];
  const entered = new Set();
  let c = 0;
  let r = board.start;
  let from = LEFT;
  for (;;) {
    const i = r * COLS + c;
    const open = openings(board.kinds[i], angles[i]);
    const way = i * 2 + axisOf(from);
    if (!(open & from) || entered.has(way)) return { steps, won: false };
    entered.add(way);
    const to = board.kinds[i] === 'X' ? opposite(from) : open & ~from;
    steps.push({ i, from, to });
    c += STEP[to][0];
    r += STEP[to][1];
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return { steps, won: c === COLS && r === board.end };
    from = opposite(to);
  }
}

/** Every different winning trail that turning can still reach from these angles, with the acorns it takes. */
function search(board, angles) {
  const found = new Map();
  const chosen = new Map();   // unit -> the quarter turns the trail so far has given it
  const entered = new Set();
  const steps = [];
  const keep = () => {
    const key = steps.map((s) => `${s.i}.${s.from}.${s.to}`).join(' ');
    if (!found.has(key)) found.set(key, { steps: steps.map((s) => ({ ...s })), acorns: acornsOn(board, steps).length });
  };
  const walk = (c, r, from) => {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) {
      if (c === COLS && r === board.end) keep();
      return;
    }
    const i = r * COLS + c;
    const kind = board.kinds[i];
    const way = i * 2 + axisOf(from);
    if (kind === '.' || entered.has(way)) return;
    const go = (to) => {
      steps.push({ i, from, to });
      walk(c + STEP[to][0], r + STEP[to][1], opposite(to));
      steps.pop();
    };
    entered.add(way);
    if (kind === 'X') {
      go(opposite(from));
    } else {
      const unit = unitOf(board, i);
      const fixed = canTurn(board, i) ? chosen.get(unit) : 0;
      const tried = new Set();
      for (let k = 0; k < 4; k++) {
        if (fixed !== undefined && k !== fixed) continue;
        const open = openings(kind, angles[i] + k);
        if (!(open & from)) continue;
        const to = open & ~from;
        if (board.partner[i] < 0) {   // on its own, a second angle with the same way out adds nothing
          if (tried.has(to)) continue;
          tried.add(to);
        }
        if (fixed === undefined) chosen.set(unit, k);
        go(to);
        if (fixed === undefined) chosen.delete(unit);
      }
    }
    entered.delete(way);
  };
  walk(0, board.start, LEFT);
  return [...found.values()];
}

/**
 * Every different winning trail that turning can reach, found by trying every way. A linked pair keeps the difference
 * between its two angles, and rooted tiles keep theirs.
 * @returns {{steps: {i: number, from: number, to: number}[], acorns: number}[]} empty when the board cannot be won.
 */
export function solve(board) {
  return search(board, board.angles);
}

/** The quarter turns each unit needs so that this trail lies, as a map from unit to turns; null when it cannot. */
function turnsNeeded(board, angles, solution) {
  const units = new Map();   // unit -> [tile, the sides the trail needs there]
  for (const { i, from, to } of solution.steps) {
    if (board.kinds[i] === 'X') continue;
    const unit = unitOf(board, i);
    if (!units.has(unit)) units.set(unit, []);
    units.get(unit).push([i, from | to]);
  }
  const needed = new Map();
  for (const [unit, tiles] of units) {
    const k = [0, 1, 2, 3].find((turns) => tiles.every(([i, sides]) => (
      openings(board.kinds[i], angles[i] + (canTurn(board, i) ? turns : 0)) === sides)));
    if (k === undefined) return null;
    needed.set(unit, k);
  }
  return needed;
}

/**
 * The fewest clockwise turns from these angles to this trail; a linked pair counts once. Infinity when turning cannot
 * make it.
 * @param {{steps: {i: number, from: number, to: number}[]}} solution a trail of solve().
 */
export function turnsTo(board, angles, solution) {
  const needed = turnsNeeded(board, angles, solution);
  return needed ? [...needed.values()].reduce((sum, k) => sum + k, 0) : Infinity;
}

/** The trails that count for a level's best: all of them, or only those that take every acorn. */
const counting = (board, trails, needAllAcorns) => (
  needAllAcorns ? trails.filter((trail) => trail.acorns === board.acorns.length) : trails);

/**
 * The fewest turns that win from these angles; with needAllAcorns only over trails that take every acorn.
 * Infinity when there is none.
 */
export function best(board, angles, needAllAcorns) {
  return Math.min(Infinity, ...counting(board, search(board, angles), needAllAcorns).map((t) => turnsTo(board, angles, t)));
}

/** The tiles with an acorn that these steps pass, in the order of the trail. */
export function acornsOn(board, steps) {
  return [...new Set(steps.map((s) => s.i))].filter((i) => board.acorns.includes(i));
}

/**
 * One star for arriving, two and three within the turn limits; three only with every acorn when the level asks for it.
 * @param {{three: number, two: number, needAllAcorns: boolean}} limits a level, or the limits of a scramble.
 * @returns {1|2|3}
 */
export function starsFor(limits, turns, allAcorns) {
  if (turns <= limits.three && (!limits.needAllAcorns || allAcorns)) return 3;
  return turns <= limits.two ? 2 : 1;
}

/**
 * The tile a hint names (DESIGN 3.7): take the winning trail that shares the longest beginning with the trail now
 * (a tie goes to more acorns), then its first tile whose openings are not right. -1 when the board is won.
 */
export function hintTile(board, angles) {
  const now = trace(board, angles);
  if (now.won) return -1;
  const shared = (trail) => {
    let n = 0;
    while (n < now.steps.length && n < trail.steps.length) {
      const a = now.steps[n];
      const b = trail.steps[n];
      if (a.i !== b.i || a.from !== b.from || a.to !== b.to) break;
      n++;
    }
    return n;
  };
  let pick = null;
  let longest = -1;
  for (const trail of search(board, angles)) {
    const n = shared(trail);
    if (n > longest || (n === longest && trail.acorns > pick.acorns)) {
      pick = trail;
      longest = n;
    }
  }
  const wrong = pick && pick.steps.find(({ i, from, to }) => (
    board.kinds[i] !== 'X' && openings(board.kinds[i], angles[i]) !== (from | to)));
  return wrong ? wrong.i : -1;
}

/** A generator of numbers from 0 up to 1, the same for the same seed (splitmix32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x9e3779b9) >>> 0;
    let t = a ^ (a >>> 16);
    t = Math.imul(t, 0x21f0aaad);
    t ^= t >>> 15;
    t = Math.imul(t, 0x735a2d97);
    return ((t ^ (t >>> 15)) >>> 0) / 4294967296;
  };
}

/** A seed of its own for each level and each try, so that levels with the same seed do not come out alike. */
const mix = (seed, n, attempt = 0) => (
  (Math.imul(seed >>> 0, 0x85ebca6b) ^ Math.imul(n + 1, 0xc2b2ae35) ^ Math.imul(attempt, 0x27d4eb2f)) >>> 0);

/**
 * Angles for playing a level again (DESIGN 3.5, "Scrambles"): each tile that turns gets a random angle, and a linked
 * pair starts from its solved angles and turns as one. A try is thrown away if it is solved, if its trail already
 * covers more than a third of the solution, or if its best is under 60% of the level's. Level 1 never changes.
 * The same board, level and seed always give the same angles.
 * @param {ReturnType<typeof makeBoard>} board the level's board.
 * @param {object} level the entry of LEVELS; `n`, `best` and `needAllAcorns` are read.
 * @param {number} seed a whole number from the caller.
 * @returns {number[]} 15 angles, a new array.
 */
export function scramble(board, level, seed) {
  const table = board.angles.slice();
  if (level.n === 1) return table;
  const trails = counting(board, search(board, table), level.needAllAcorns);
  if (!trails.length) return table;
  const shortest = Math.min(...trails.map((t) => t.steps.length));
  const solved = turnsNeeded(board, table, trails[0]);
  const random = seeded(mix(seed, level.n));
  for (let attempt = 0; attempt < 5000; attempt++) {
    const angles = table.slice();
    for (let i = 0; i < TILES; i++) {
      const j = board.partner[i];
      if (!canTurn(board, i) || (j >= 0 && j < i)) continue;   // a pair is turned once, with its first tile
      const k = Math.floor(random() * 4);
      if (j < 0) angles[i] = k;
      else for (const t of [i, j]) angles[t] = (table[t] + (solved.get(i) || 0) + k) % 4;
    }
    const now = trace(board, angles);
    if (now.won || now.steps.length * 3 > shortest) continue;
    if (Math.min(...trails.map((t) => turnsTo(board, angles, t))) * 5 < level.best * 3) continue;   // under 60%
    return angles;
  }
  return table;
}

/** One go at dealing the pictures; with `apart`, null when a tile can only get the picture of a neighbour. */
function deal(kinds, pool, random, apart) {
  const left = {};   // what is left of each kind before its pictures are used up
  const out = [];
  for (let i = 0; i < kinds.length; i++) {
    const kind = kinds[i];
    if (!left[kind]?.length) left[kind] = Array.from({ length: pool[kind] }, (_, p) => p + 1);
    const beside = [i % COLS ? i - 1 : -1, i - COLS].filter((j) => j >= 0 && kinds[j] === kind).map((j) => out[j]);
    const free = left[kind].filter((p) => !beside.includes(p));
    if (apart && !free.length) return null;
    const from = free.length ? free : left[kind];
    const picture = from[Math.floor(random() * from.length)];
    left[kind].splice(left[kind].indexOf(picture), 1);
    out.push(picture);
  }
  return out;
}

/**
 * The painted picture of each tile: one of its own kind (the bridge takes a straight one), every picture of a kind
 * once before any repeats, and no two equal pictures side by side or one above the other. The same level, the same
 * choice.
 * @param {{n: number, tiles: string}} level an entry of LEVELS, or the title board with n: 0; only these are read.
 * @param {{I: number, L: number, G: number}} pool how many pictures there are of straights, corners and ground.
 * @returns {number[]} 15 picture numbers, from 1.
 */
export function pictures(level, pool) {
  const kinds = [...level.tiles.replace(/\s/g, '')].map((k) => (k === 'L' ? 'L' : k === '.' ? 'G' : 'I'));
  for (let attempt = 0; attempt < 200; attempt++) {
    const out = deal(kinds, pool, seeded(mix(0, level.n, attempt)), true);
    if (out) return out;
  }
  return deal(kinds, pool, seeded(mix(0, level.n)), false);
}

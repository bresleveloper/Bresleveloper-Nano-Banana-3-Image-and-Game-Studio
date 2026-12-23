// v02-solver.mjs - the checks' own rules of Sample 01. Written from docs/v0.2/DESIGN.md 3.4, 3.5 and 3.7 and the
// title board of docs/v0.2/PLAN.md section 1. No product code is imported and no expected value is read from it.
// Used by V02-rules.test.mjs, V02-play.mjs and V02-feel.mjs. Pure JavaScript, no dependencies.

export const COLS = 5;
export const ROWS = 3;
export const TOP = 1;
export const RIGHT = 2;
export const BOTTOM = 4;
export const LEFT = 8;
export const SIDE_NAME = { [TOP]: 'top', [RIGHT]: 'right', [BOTTOM]: 'bottom', [LEFT]: 'left' };

export const idx = (c, r) => r * COLS + c;
export const col = (i) => i % COLS;
export const row = (i) => Math.floor(i / COLS);
/** '31' is column 3, row 1 (DESIGN 3.5 writes positions as column, row). */
export const cr = (s) => idx(Number(s[0]), Number(s[1]));
export const parseTrail = (text) => text.trim().split(/\s+/).map(cr);

/** k clockwise quarter turns shift the side bits left: top to right to bottom to left to top (DESIGN 3.4). */
export const rot = (bits, k) => {
  const t = ((k % 4) + 4) % 4;
  return ((bits << t) | (bits >> (4 - t))) & 15;
};
export const opposite = (side) => rot(side, 2);

/** Angle 0: straight = left-right, corner = top-right. Ground has no opening, the bridge has all four. */
export function openings(kind, angle) {
  if (kind === '.') return 0;
  if (kind === 'X') return 15;
  return rot(kind === 'I' ? (LEFT | RIGHT) : (TOP | RIGHT), angle);
}

const STEP = { [TOP]: [0, -1], [RIGHT]: [1, 0], [BOTTOM]: [0, 1], [LEFT]: [-1, 0] };

// ---------------------------------------------------------------- DESIGN 3.5, typed in

const level = (n, name, theme, start, end, tiles, angles, acorns, rooted, linked, best, three, two, needAllAcorns, solutions) =>
  ({ n, name, theme, start, end, tiles, angles, acorns, rooted, linked, best, three, two, needAllAcorns, solutions });

export const TABLE = [
  level(1, 'First steps', 'morning', 1, 1, '..... IIIII .....', '00000 00110 00000', [], [], [], 2, 6, 8, false,
    ['01 11 21 31 41']),
  level(2, 'Over the hill', 'morning', 1, 1, '.LIL. IL.LI .....', '00110 10011 00000', [], [], [], 11, 15, 26, false,
    ['01 11 10 20 30 31 41']),
  level(3, 'Lost in the leaves', 'morning', 0, 2, 'ILLLI LILLL LLLLI', '13301 30232 22031',
    [[1, 2], [2, 1], [3, 2]], [], [], 18, 22, 40, false,
    ['00 10 11 12 22 21 31 32 42']),
  level(4, 'The acorn detour', 'autumn', 0, 0, 'IILLI ILLLL LLIIL', '11301 12110 12110',
    [[1, 2], [3, 2], [4, 1]], [], [], 24, 28, 52, true,
    ['00 10 20 21 11 12 22 32 42 41 31 30 40', '00 10 20 21 31 30 40']),
  level(5, 'The long way home', 'autumn', 0, 2, 'IIIIL LIIIL LIIII', '11110 21111 21111',
    [[4, 0], [2, 1], [0, 2]], [], [], 20, 24, 44, false,
    ['00 10 20 30 40 41 31 21 11 01 02 12 22 32 42']),
  level(6, 'Old roots', 'autumn', 2, 0, 'LILLI ILIIL LILLL', '31331 00101 01123',
    [[0, 0], [2, 2], [3, 0]], [[1, 1], [2, 1], [4, 1]], [], 18, 22, 40, false,
    ['02 01 00 10 20 21 22 32 31 30 40']),
  level(7, 'The bridge', 'night', 0, 0, 'IILIL LIXLI LILLL', '11113 21030 21122',
    [[2, 2], [0, 1], [4, 2]], [], [], 21, 25, 46, false,
    ['00 10 20 21 22 12 02 01 11 21 31 32 42 41 40']),
  level(8, 'Twin tiles', 'night', 0, 2, 'LLLLL IIIII LLLLL', '30330 00000 12111',
    [[0, 2], [2, 0], [3, 2]], [], [[[1, 0], [1, 2]], [[3, 0], [3, 2]]], 25, 29, 54, false,
    ['00 01 02 12 11 10 20 21 22 32 31 30 40 41 42']),
];

/** DESIGN 3.5 and ACCEPTANCE RUL 2, RUL 3: written down apart from the table, to prove the solver against them. */
export const EXPECTED = {
  trails: [1, 1, 1, 2, 1, 1, 1, 1],
  best: [2, 11, 18, 24, 20, 18, 21, 25],
  shortBest4: 12,
  startTrail: [2, 0, 0, 0, 0, 0, 0, 1],
};

/** PLAN section 1, decision 1: the board behind the title. */
export const TITLE_BOARD = { theme: 'morning', start: 0, end: 2, trail: '00 01 02 12 11 10 20 30 40 41 31 21 22 32 42' };

// ---------------------------------------------------------------- boards

export function boardOf(lv) {
  const kinds = lv.tiles.replace(/\s/g, '').split('');
  const angles = lv.angles.replace(/\s/g, '').split('').map(Number);
  const rooted = new Set(lv.rooted.map(([c, r]) => idx(c, r)));
  const acorns = new Set(lv.acorns.map(([c, r]) => idx(c, r)));
  const partner = new Map();
  for (const [a, b] of lv.linked) {
    partner.set(idx(a[0], a[1]), idx(b[0], b[1]));
    partner.set(idx(b[0], b[1]), idx(a[0], a[1]));
  }
  return { start: lv.start, end: lv.end, kinds, angles, rooted, acorns, partner, level: lv };
}

export const turnable = (b, i) => (b.kinds[i] === 'I' || b.kinds[i] === 'L') && !b.rooted.has(i);
/** The unit that turns together: a linked pair counts as one. */
export const unit = (b, i) => (b.partner.has(i) ? Math.min(i, b.partner.get(i)) : i);

/** One tap: the new angles and the tiles that turned (none for ground, bridge and rooted tiles). */
export function turnTile(b, angles, i) {
  const next = angles.slice();
  if (!turnable(b, i)) return { angles: next, turned: [] };
  const turned = b.partner.has(i) ? [i, b.partner.get(i)] : [i];
  for (const t of turned) next[t] = (next[t] + 1) % 4;
  return { angles: next, turned };
}

export function acornsOn(b, steps) {
  return [...new Set(steps.map((s) => s.i).filter((i) => b.acorns.has(i)))];
}

/**
 * The trace from the start pad: enter (0, start row) by the left side, leave by the joined side, the bridge straight
 * through, stop at a missing opening. Won = it leaves by the right side of (4, end row).
 */
export function trace(b, angles = b.angles) {
  const steps = [];
  const seen = new Set();
  let c = 0;
  let r = b.start;
  let from = LEFT;
  for (;;) {
    const i = idx(c, r);
    const open = openings(b.kinds[i], angles[i]);
    if (!(open & from)) return { steps, won: false };
    const axis = from === LEFT || from === RIGHT ? 'h' : 'v';
    if (seen.has(i + axis)) return { steps, won: false };
    seen.add(i + axis);
    const to = b.kinds[i] === 'X' ? opposite(from) : open & ~from;
    steps.push({ i, from, to });
    c += STEP[to][0];
    r += STEP[to][1];
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return { steps, won: c === COLS && r === b.end };
    from = opposite(to);
  }
}

export const trailTiles = (b, angles) => trace(b, angles).steps.map((s) => s.i);
export const trailKey = (steps) => steps.map((s) => s.i).join(' ');

/**
 * The seams of the tiles a tap has turned (DESIGN 3.4, the join spark), `angles` being those after the tap: from each
 * opening of a turned tile to the board tile there (a pad is no tile) that opens back. `off` holds the seams to tiles
 * that are not on the trail, `on` those to tiles on it; each seam once. Rooted tiles and the bridge count like any other.
 */
export function seams(b, angles, turned) {
  const trail = new Set(trailTiles(b, angles));
  const off = [];
  const on = [];
  const seen = new Set();
  for (const i of turned) {
    for (const side of [TOP, RIGHT, BOTTOM, LEFT]) {
      if (!(openings(b.kinds[i], angles[i]) & side)) continue;
      const c = col(i) + STEP[side][0];
      const r = row(i) + STEP[side][1];
      if (c < 0 || c >= COLS || r < 0 || r >= ROWS) continue;
      const n = idx(c, r);
      const key = `${Math.min(i, n)}-${Math.max(i, n)}`;
      if (seen.has(key) || !(openings(b.kinds[n], angles[n]) & opposite(side))) continue;
      seen.add(key);
      (trail.has(n) ? on : off).push([i, n]);
    }
  }
  return { off, on };
}

/**
 * Taps for FEEL 10, worked out from `angles`: each step takes a turnable tile (or pair) whose turn does not win and is
 * of a kind still wanted: 'many' (two seams or more off the trail), 'trail' (seams to tiles of the trail only), 'fit'
 * (a seam off the trail), 'none' (no seam); 'many' counts as 'fit' too. With no wanted kind in reach, the tile tapped
 * least so far is turned. Gives [{ i, kind, off, on, angles }], `angles` being those after the tap.
 */
export function fitPlan(b, angles, want, limit = 16) {
  const left = { many: 0, trail: 0, fit: 0, none: 0, ...want };
  const taps = [];
  const tapped = new Array(15).fill(0);
  let now = angles.slice();
  while (taps.length < limit && Object.values(left).some((n) => n > 0)) {
    const open = [];
    for (let i = 0; i < 15; i++) {
      if (!turnable(b, i) || unit(b, i) !== i) continue;
      const next = turnTile(b, now, i);
      if (trace(b, next.angles).won) continue;
      const { off, on } = seams(b, next.angles, next.turned);
      const kind = off.length > 1 ? 'many' : off.length ? 'fit' : on.length ? 'trail' : 'none';
      open.push({ i, kind, off: off.length, on: on.length, angles: next.angles });
    }
    if (!open.length) break;
    const is = (c, k) => c.kind === k || (k === 'fit' && c.kind === 'many');
    const wanted = ['many', 'trail', 'fit', 'none'].find((k) => left[k] > 0 && open.some((c) => is(c, k)));
    const pick = wanted ? open.find((c) => is(c, wanted)) : open.reduce((p, q) => (tapped[q.i] < tapped[p.i] ? q : p));
    for (const k of Object.keys(left)) if (is(pick, k)) left[k]--;
    tapped[pick.i]++;
    taps.push(pick);
    now = pick.angles;
  }
  return taps;
}

/**
 * Exhaustive search: every different trail from the start to the end that can be reached by turning. Each tile (or
 * linked pair, keeping the difference between its two angles) gets one rotation on the way.
 */
export function solve(b, angles = b.angles) {
  const found = new Map();
  const delta = new Map();
  const seen = new Set();
  const steps = [];
  const record = () => {
    const key = steps.map((s) => `${s.i}:${s.from}:${s.to}`).join(' ');
    if (found.has(key)) return;
    const copy = steps.map((s) => ({ ...s }));
    found.set(key, { steps: copy, tiles: copy.map((s) => s.i), acorns: acornsOn(b, copy).length });
  };
  const go = (i, from, to, axis) => {
    seen.add(i + axis);
    steps.push({ i, from, to });
    walk(col(i) + STEP[to][0], row(i) + STEP[to][1], opposite(to));
    steps.pop();
    seen.delete(i + axis);
  };
  const walk = (c, r, from) => {
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) {
      if (c === COLS && r === b.end) record();
      return;
    }
    const i = idx(c, r);
    const kind = b.kinds[i];
    const axis = from === LEFT || from === RIGHT ? 'h' : 'v';
    if (kind === '.' || seen.has(i + axis)) return;
    if (kind === 'X') { go(i, from, opposite(from), axis); return; }
    const u = unit(b, i);
    const fixed = !turnable(b, i) ? 0 : delta.has(u) ? delta.get(u) : null;
    for (const k of fixed === null ? [0, 1, 2, 3] : [fixed]) {
      const open = openings(kind, angles[i] + k);
      if (!(open & from)) continue;
      if (fixed === null) delta.set(u, k);
      go(i, from, open & ~from, axis);
      if (fixed === null) delta.delete(u);
    }
  };
  walk(0, b.start, LEFT);
  return [...found.values()];
}

/** The clockwise turns each unit needs for this trail, or null when it cannot be reached. */
export function planFor(b, angles, solution) {
  const need = new Map();
  for (const s of solution.steps) if (b.kinds[s.i] !== 'X') need.set(s.i, s.from | s.to);
  const units = new Map();
  for (const [i, sides] of need) {
    const u = unit(b, i);
    if (!units.has(u)) units.set(u, []);
    units.get(u).push([i, sides]);
  }
  const plan = [];
  for (const [, tiles] of units) {
    let turns = -1;
    for (let k = 0; k < 4 && turns < 0; k++) {
      if (tiles.every(([i, sides]) => openings(b.kinds[i], angles[i] + (turnable(b, i) ? k : 0)) === sides)) turns = k;
    }
    if (turns < 0) return null;
    plan.push({ tile: tiles[0][0], turns });
  }
  return plan;
}

export function turnsTo(b, angles, solution) {
  const plan = planFor(b, angles, solution);
  return plan ? plan.reduce((n, p) => n + p.turns, 0) : Infinity;
}

export const acornTotal = (b) => b.acorns.size;

/** The fewest turns over every trail; with needAllAcorns only over trails that take them all (DESIGN 3.5). */
export function best(b, angles, needAllAcorns) {
  const sols = solve(b, angles).filter((s) => !needAllAcorns || s.acorns === acornTotal(b));
  return sols.length ? Math.min(...sols.map((s) => turnsTo(b, angles, s))) : Infinity;
}

/** A seeded generator (mulberry32) for the checks' own random states and click orders. */
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A random state that turning can reach from the board's angles. */
export function randomState(b, random) {
  let angles = b.angles.slice();
  for (let i = 0; i < 15; i++) {
    if (!turnable(b, i) || unit(b, i) !== i) continue;
    for (let k = Math.floor(random() * 4); k > 0; k--) angles = turnTile(b, angles, i).angles;
  }
  return angles;
}

/**
 * The taps that bring `angles` to `solution`, in an order in which the level is not won before the last tap.
 * Returns the list of tiles to tap (a tile n times for n turns). Throws when there is no such order.
 */
export function tapsFor(b, angles, solution) {
  const plan = planFor(b, angles, solution);
  if (!plan) throw new Error('the solver finds no way to this trail from the state shown');
  const base = [];
  const inOrder = solution.tiles.filter((t, k) => solution.tiles.indexOf(t) === k);
  for (const t of inOrder) {
    const p = plan.find((q) => unit(b, q.tile) === unit(b, t));
    if (p && !base.some((x) => unit(b, x) === unit(b, t))) for (let k = 0; k < p.turns; k++) base.push(p.tile);
  }
  const winsEarly = (taps) => {
    let a = angles.slice();
    for (let k = 0; k < taps.length - 1; k++) {
      a = turnTile(b, a, taps[k]).angles;
      if (trace(b, a).won) return true;
    }
    return false;
  };
  const random = rng(12345);
  let taps = base;
  for (let attempt = 0; attempt < 200; attempt++) {
    if (!winsEarly(taps)) return taps;
    taps = attempt === 0 ? base.slice().reverse() : base.map((x) => [random(), x]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  }
  throw new Error('every order of the taps wins before the last one');
}

/** The trail to follow from this state: the fewest turns; with needAllAcorns only trails with all acorns. */
export function bestSolution(b, angles, needAllAcorns) {
  const sols = solve(b, angles).filter((s) => !needAllAcorns || s.acorns === acornTotal(b));
  sols.sort((p, q) => turnsTo(b, angles, p) - turnsTo(b, angles, q));
  return sols[0] || null;
}

/**
 * The tiles a hint may name (DESIGN 3.7): the trail that shares the longest beginning with the current one (tie: more
 * acorns), then its first tile whose openings are not right. "Shares the beginning" can be read tile by tile or step
 * by step (tile and sides), so both readings are accepted. [-1] when the board is already won.
 */
export function hintTiles(b, angles) {
  const now = trace(b, angles);
  if (now.won) return [-1];
  const sols = solve(b, angles);
  const answers = new Set();
  for (const sameStep of [(x, y) => x.i === y.i, (x, y) => x.i === y.i && x.from === y.from && x.to === y.to]) {
    const shared = (s) => {
      let n = 0;
      while (n < now.steps.length && n < s.steps.length && sameStep(now.steps[n], s.steps[n])) n++;
      return n;
    };
    const longest = Math.max(...sols.map(shared));
    let pick = sols.filter((s) => shared(s) === longest);
    const most = Math.max(...pick.map((s) => s.acorns));
    pick = pick.filter((s) => s.acorns === most);
    for (const s of pick) {
      const wrong = s.steps.find((step) => b.kinds[step.i] !== 'X' && openings(b.kinds[step.i], angles[step.i]) !== (step.from | step.to));
      if (wrong) answers.add(wrong.i);
    }
  }
  return [...answers];
}

/**
 * The title board from its trail: each tile is a straight or a corner as its two sides say. Returns the board and the
 * list of problems with the trail (empty when it is a real trail from (0, start) out of the right side of (4, end)).
 */
export function boardFromTrail(spec = TITLE_BOARD) {
  const tiles = parseTrail(spec.trail);
  const kinds = new Array(15).fill('.');
  const angles = new Array(15).fill(0);
  const sides = new Array(15).fill(0);
  const problems = [];
  if (tiles.length !== new Set(tiles).size) problems.push('a tile is used twice');
  if (col(tiles[0]) !== 0 || row(tiles[0]) !== spec.start) problems.push('the trail does not begin at the start');
  const last = tiles[tiles.length - 1];
  if (col(last) !== COLS - 1 || row(last) !== spec.end) problems.push('the trail does not end at the end');
  const sideTo = (a, c) => (col(c) === col(a) + 1 && row(c) === row(a) ? RIGHT : col(c) === col(a) - 1 && row(c) === row(a) ? LEFT
    : row(c) === row(a) + 1 && col(c) === col(a) ? BOTTOM : row(c) === row(a) - 1 && col(c) === col(a) ? TOP : 0);
  tiles.forEach((t, k) => {
    const from = k === 0 ? LEFT : opposite(sideTo(tiles[k - 1], t));
    const to = k === tiles.length - 1 ? RIGHT : sideTo(t, tiles[k + 1]);
    if (!to || !from) { problems.push(`step ${k} is not to a neighbour`); return; }
    kinds[t] = opposite(from) === to ? 'I' : 'L';
    sides[t] = from | to;
    for (let a = 0; a < 4; a++) if (openings(kinds[t], a) === sides[t]) { angles[t] = a; break; }
  });
  const board = { start: spec.start, end: spec.end, kinds, angles, rooted: new Set(), acorns: new Set(), partner: new Map() };
  return { board, tiles, sides, problems };
}

// V02-rules.test.mjs - RUL 1 to 11 of docs/v0.2/ACCEPTANCE.md, and the module side of PRG 1, 2 and 5 (progress.js).
// Pure Node, no browser, no library. Contracts: docs/v0.2/PLAN.md 3.6. The expected values are typed into
// v02-solver.mjs from DESIGN 3.4 and 3.5; the solver proves itself against them before any product file is read.
//   node build/checks/V02-rules.test.mjs
//   node build/checks/V02-rules.test.mjs --only=RUL2,RUL9
// Each point runs in a worker of its own, so that an endless loop in the product fails that point only.
// Exit code: 1 with a FAIL, else 2 with a NOT RUN, else 0.
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import {
  TABLE, EXPECTED, TITLE_BOARD, boardOf, boardFromTrail, solve, trace, turnTile, turnable, openings, planFor, turnsTo,
  acornsOn, best, hintTiles, randomState, rng, parseTrail, TOP, RIGHT, BOTTOM, LEFT, idx,
} from './v02-solver.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = isMainThread ? path.resolve(process.env.NB3_ROOT || path.resolve(HERE, '..', '..')) : workerData.root;
const JS_DIR = path.join(ROOT, 'nano-banana-studio', 'game-studio', 'samples', 'sample-01', 'js');
const STORE_KEY = 'nb3.game.sample-01';

const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A product module; a clear error when the file or an export is not there. */
async function load(name, exports = [], query = '') {
  const file = path.join(JS_DIR, name);
  if (!existsSync(file)) throw new Error('missing file: ' + path.relative(ROOT, file));
  const mod = await import(pathToFileURL(file).href + query);
  const lacking = exports.filter((e) => !(e in mod));
  if (lacking.length) throw new Error(`${name} does not export ${lacking.join(', ')}`);
  return mod;
}

/** rules.js, with a board made from the table (its own copy, so that the product cannot change the table). */
async function rules(...more) {
  const R = await load('rules.js', ['makeBoard', ...more]);
  return { R, make: (lv) => R.makeBoard(clone(lv)) };
}

const solved = (b, sol) => {
  const plan = planFor(b, b.angles, sol);
  let angles = b.angles.slice();
  for (const p of plan) for (let k = 0; k < p.turns; k++) angles = turnTile(b, angles, p.tile).angles;
  return angles;
};

const custom = (tiles, angles, more = {}) => ({
  n: 1, name: 'x', theme: 'morning', start: 0, end: 0, tiles, angles, acorns: [], rooted: [], linked: [],
  best: 0, three: 4, two: 6, needAllAcorns: false, solutions: [], ...more,
});

// ---------------------------------------------------------------- the points

const POINTS = {
  'RUL 1': {
    text: 'levels.js holds the eight levels of the table: rows, tiles, angles, acorns, rooted, linked, limits, solutions',
    async run(out) {
      const L = await load('levels.js', ['COLS', 'ROWS', 'LEVELS']);
      if (L.COLS !== 5 || L.ROWS !== 3) out.push(`COLS ${L.COLS}, ROWS ${L.ROWS}`);
      if (!Array.isArray(L.LEVELS) || L.LEVELS.length !== 8) { out.push('LEVELS is not a list of eight'); return; }
      const points = (a) => (a || []).map(([c, r]) => `${c}${r}`).sort();
      const pairs = (a) => (a || []).map((p) => points(p).join('+'));
      const trails = (a) => (a || []).map((s) => String(s).trim().split(/\s+/).join(' ')).sort();
      TABLE.forEach((want, k) => {
        const got = L.LEVELS[k];
        const at = `level ${want.n}`;
        if (!Object.isFrozen(got)) out.push(`${at} is not frozen`);
        for (const f of ['n', 'name', 'theme', 'start', 'end', 'best', 'three', 'two', 'needAllAcorns']) {
          if (got[f] !== want[f]) out.push(`${at} ${f} is ${JSON.stringify(got[f])}, table ${JSON.stringify(want[f])}`);
        }
        for (const f of ['tiles', 'angles']) {
          if (String(got[f]).replace(/\s/g, '') !== want[f].replace(/\s/g, '')) out.push(`${at} ${f} '${got[f]}', table '${want[f]}'`);
        }
        for (const f of ['acorns', 'rooted']) if (!same(points(got[f]), points(want[f]))) out.push(`${at} ${f} ${JSON.stringify(got[f])}`);
        if (!same(pairs(got.linked), pairs(want.linked))) out.push(`${at} linked ${JSON.stringify(got.linked)}`);
        if (!same(trails(got.solutions), trails(want.solutions))) out.push(`${at} solutions ${JSON.stringify(got.solutions)}`);
      });
    },
  },

  'RUL 2': {
    text: 'every level can be solved: trails 1,1,1,2,1,1,1,1; best turns 2,11,18,24 (short way 12),20,18,21,25 (solve, turnsTo, best, acornsOn)',
    async run(out) {
      const { R, make } = await rules('solve', 'turnsTo', 'best', 'acornsOn');
      TABLE.forEach((lv, k) => {
        const at = `level ${lv.n}`;
        const mine = boardOf(lv);
        const b = make(lv);
        const sols = R.solve(b);
        if (sols.length !== EXPECTED.trails[k]) out.push(`${at}: solve gives ${sols.length} trails, want ${EXPECTED.trails[k]}`);
        const theirs = sols.map((s) => s.steps.map((x) => x.i).join(' ')).sort();
        const listed = lv.solutions.map((x) => parseTrail(x).join(' ')).sort();
        if (!same(theirs, listed)) out.push(`${at}: trails ${JSON.stringify(theirs)} are not the listed ones`);
        for (const s of sols) {
          const n = acornsOn(mine, s.steps).length;
          if (s.acorns !== n) out.push(`${at}: a trail says ${s.acorns} acorns, it passes ${n}`);
          const on = [...new Set(R.acornsOn(b, s.steps))].sort((p, q) => p - q);
          if (!same(on, acornsOn(mine, s.steps).sort((p, q) => p - q))) out.push(`${at}: acornsOn ${JSON.stringify(on)}`);
          const t = R.turnsTo(b, mine.angles.slice(), s);
          if (t !== turnsTo(mine, mine.angles, s)) out.push(`${at}: turnsTo ${t}, want ${turnsTo(mine, mine.angles, s)}`);
        }
        const need = R.best(b, mine.angles.slice(), lv.needAllAcorns);
        if (need !== EXPECTED.best[k]) out.push(`${at}: best ${need}, want ${EXPECTED.best[k]}`);
        if (lv.n === 4) {
          const any = R.best(b, mine.angles.slice(), false);
          if (any !== EXPECTED.shortBest4) out.push(`level 4 without the acorn rule: best ${any}, want ${EXPECTED.shortBest4}`);
        }
      });
    },
  },

  'RUL 3': {
    text: 'no level starts won; the trail at the start is 2,0,0,0,0,0,0,1 tiles long, steps given as { i, from, to }',
    async run(out) {
      const { R, make } = await rules('trace');
      TABLE.forEach((lv, k) => {
        const mine = boardOf(lv);
        const t = R.trace(make(lv), mine.angles.slice());
        if (t.won !== false) out.push(`level ${lv.n} starts won`);
        if (t.steps.length !== EXPECTED.startTrail[k]) out.push(`level ${lv.n}: ${t.steps.length} tiles at the start, want ${EXPECTED.startTrail[k]}`);
        const want = trace(mine).steps.map((s) => [s.i, s.from, s.to]);
        if (!same(t.steps.map((s) => [s.i, s.from, s.to]), want)) out.push(`level ${lv.n}: steps ${JSON.stringify(t.steps)}`);
      });
    },
  },

  'RUL 4': {
    text: 'won = the trace leaves by the right side of the end row, never an angle comparison: a straight turned by 180 degrees still wins (openings, trace)',
    async run(out) {
      const { R, make } = await rules('openings', 'trace');
      for (const kind of ['I', 'L', '.', 'X']) {
        for (let a = 0; a < 4; a++) if (R.openings(kind, a) !== openings(kind, a)) out.push(`openings('${kind}', ${a}) = ${R.openings(kind, a)}, want ${openings(kind, a)}`);
      }
      for (const lv of TABLE) {
        const mine = boardOf(lv);
        const b = make(lv);
        for (const sol of solve(mine)) {
          const angles = solved(mine, sol);
          const t = R.trace(b, angles.slice());
          if (!t.won || !same(t.steps.map((s) => s.i), sol.tiles)) out.push(`level ${lv.n} solved: won ${t.won}, trail ${t.steps.map((s) => s.i).join(' ')}`);
          const half = angles.slice();
          for (const i of sol.tiles) if (mine.kinds[i] === 'I' && turnable(mine, i) && !mine.partner.has(i)) half[i] = (half[i] + 2) % 4;
          if (!same(half, angles) && !R.trace(b, half).won) out.push(`level ${lv.n}: straights turned by 180 degrees no longer win`);
        }
      }
      const row = (start, end) => custom('..... IIIII .....', '00000 00000 00000', { start, end });
      const wrongRow = R.trace(make(row(1, 0)), boardOf(row(1, 0)).angles);
      if (wrongRow.won || wrongRow.steps.length !== 5) out.push(`leaving right in the wrong row: won ${wrongRow.won}, ${wrongRow.steps.length} tiles`);
      if (!R.trace(make(row(1, 1)), boardOf(row(1, 1)).angles).won) out.push('a straight row from start to end is not won');
      const up = custom('L.... ..... .....', '30000 00000 00000');
      const t = R.trace(make(up), boardOf(up).angles);
      if (t.won || t.steps.length !== 1) out.push(`leaving by the top: won ${t.won}, ${t.steps.length} tiles`);
    },
  },

  'RUL 5': {
    text: 'ground, rooted and bridge tiles never turn and cost nothing; a linked pair turns together and costs 1 (makeBoard, canTurn, turn, turnsTo, solve)',
    async run(out) {
      const { R, make } = await rules('canTurn', 'turn', 'turnsTo', 'solve');
      for (const lv of TABLE) {
        const mine = boardOf(lv);
        const b = make(lv);
        const at = `level ${lv.n}`;
        if (!same(b.kinds, mine.kinds)) out.push(`${at} makeBoard kinds ${JSON.stringify(b.kinds)}`);
        if (!same(b.angles, mine.angles)) out.push(`${at} makeBoard angles ${JSON.stringify(b.angles)}`);
        const num = (a) => [...a].sort((p, q) => p - q);
        if (!same(num(b.acorns), num(mine.acorns))) out.push(`${at} makeBoard acorns ${JSON.stringify(b.acorns)}`);
        if (b.n !== lv.n || b.start !== lv.start || b.end !== lv.end) out.push(`${at} makeBoard n ${b.n}, start ${b.start}, end ${b.end}`);
        for (let i = 0; i < 15; i++) {
          const linked = mine.partner.has(i);
          const pair = linked ? (lv.linked[0].some(([c, r]) => idx(c, r) === i) ? 'A' : 'B') : null;
          if (Boolean(b.rooted[i]) !== mine.rooted.has(i)) out.push(`${at} tile ${i} rooted ${b.rooted[i]}`);
          if (b.partner[i] !== (linked ? mine.partner.get(i) : -1)) out.push(`${at} tile ${i} partner ${b.partner[i]}`);
          if ((b.pair[i] ?? null) !== pair) out.push(`${at} tile ${i} pair ${b.pair[i]}`);
          if (R.canTurn(b, i) !== turnable(mine, i)) out.push(`${at} canTurn(${i}) = ${R.canTurn(b, i)}`);
          const before = mine.angles.slice();
          const got = R.turn(b, before, i);
          if (!same(before, mine.angles)) out.push(`${at} turn(${i}) changed the array it was given`);
          const want = turnTile(mine, mine.angles, i);
          if (!same(got.angles, want.angles) || !same([...got.turned].sort((p, q) => p - q), [...want.turned].sort((p, q) => p - q))) {
            out.push(`${at} turn(${i}): turned ${JSON.stringify(got.turned)}, angles ${got.angles.join('')}`);
          }
        }
      }
      const one = (lv) => {
        const b = make(lv);
        const sols = R.solve(b);
        return { n: sols.length, turns: sols.length ? R.turnsTo(b, boardOf(lv).angles, sols[0]) : null };
      };
      const pairCost = one(custom('IIIII ..... .....', '01010 00000 00000', { linked: [[[1, 0], [3, 0]]] }));
      if (pairCost.n !== 1 || pairCost.turns !== 1) out.push(`a pair needing one turn: ${pairCost.n} trail, turnsTo ${pairCost.turns} (want 1)`);
      const bridge = one(custom('IXIII ..... .....', '00000 00000 00000', { rooted: [[2, 0]] }));
      if (bridge.n !== 1 || bridge.turns !== 0) out.push(`bridge and rooted in a ready row: ${bridge.n} trail, turnsTo ${bridge.turns} (want 0)`);
      const stuck = one(custom('IIIII ..... .....', '01000 00000 00000', { rooted: [[1, 0]] }));
      if (stuck.n !== 0) out.push('a rooted tile across the row still gives a trail');
      const apart = one(custom('IIIII ..... .....', '01000 00000 00000', { linked: [[[0, 0], [1, 0]]] }));
      if (apart.n !== 0) out.push('a pair a quarter apart in one row cannot both lie flat, but solve finds a trail');
      const half = one(custom('IIIII ..... .....', '02000 00000 00000', { linked: [[[0, 0], [1, 0]]] }));
      if (half.n !== 1) out.push('a pair of straights half a turn apart can lie flat together, solve finds ' + half.n);
    },
  },

  'RUL 6': {
    text: 'the bridge is passed twice, straight on each time; the trace always ends',
    async run(out) {
      const { R, make } = await rules('trace');
      const lv = TABLE[6];
      const mine = boardOf(lv);
      const t = R.trace(make(lv), solved(mine, solve(mine)[0]));
      const passes = t.steps.filter((s) => s.i === idx(2, 1));
      const straight = passes.every((s) => (s.from | s.to) === (TOP | BOTTOM) || (s.from | s.to) === (LEFT | RIGHT));
      const axes = new Set(passes.map((s) => s.from | s.to));
      if (!t.won || t.steps.length !== 15 || passes.length !== 2 || !straight || axes.size !== 2) {
        out.push(`level 7 solved: won ${t.won}, ${t.steps.length} steps, bridge passes ${JSON.stringify(passes)}`);
      }
      const random = rng(7);
      const boards = [...TABLE, custom('XXXXX XXXXX XXXXX', '00000 00000 00000'), custom('LLLLL LLLLL LLLLL', '00000 00000 00000'), custom('LXXXL XXXXX LXXXL', '00000 00000 00000')];
      for (const src of boards) {
        const b = make(src);
        const m = boardOf(src);
        for (let k = 0; k < 2000; k++) {
          const angles = m.kinds.map(() => Math.floor(random() * 4));
          const got = R.trace(b, angles);
          const want = trace(m, angles);
          if (got.won !== want.won || !same(got.steps.map((s) => s.i), want.steps.map((s) => s.i))) {
            out.push(`tiles '${src.tiles}' angles ${angles.join('')}: won ${got.won} trail ${got.steps.map((s) => s.i).join(' ')}, want ${want.won} ${want.steps.map((s) => s.i).join(' ')}`);
            return;
          }
        }
      }
    },
  },

  'RUL 7': {
    text: 'ideas come in the order of the design: turn, corners (2), decoys and acorns (3), a choice (4), all 15 (5), rooted (6), bridge (7), linked (8)',
    async run(out) {
      const L = await load('levels.js', ['LEVELS']);
      const seen = L.LEVELS.map((lv) => {
        const b = boardOf(lv);
        const sols = solve(b);
        const used = new Set(sols.flatMap((s) => s.tiles));
        return {
          corners: b.kinds.includes('L'),
          decoys: b.kinds.some((_, i) => turnable(b, i) && !used.has(i)),
          acorns: b.acorns.size > 0,
          choice: sols.length >= 2,
          all15: sols.some((s) => new Set(s.tiles).size === 15),
          rooted: b.rooted.size > 0,
          bridge: b.kinds.includes('X'),
          linked: b.partner.size > 0,
          turn: b.kinds.some((_, i) => turnable(b, i)),
        };
      });
      const first = (f) => seen.findIndex((s) => s[f]) + 1;
      const want = { turn: 1, corners: 2, decoys: 3, acorns: 3, choice: 4, all15: 5, rooted: 6, bridge: 7, linked: 8 };
      for (const [f, n] of Object.entries(want)) if (first(f) !== n) out.push(`${f} first appears in level ${first(f) || 'none'}, want ${n}`);
    },
  },

  'RUL 8': {
    text: 'following hints alone wins every level, from the table and from 20 seeded scrambles each; the hint is the tile of DESIGN 3.7',
    timeout: 180000,
    async run(out) {
      const { R, make } = await rules('hintTile', 'turn', 'trace', 'scramble');
      for (const lv of TABLE) {
        const mine = boardOf(lv);
        const b = make(lv);
        const follow = (start, label) => {
          let angles = start.slice();
          for (let taps = 0; taps <= 200; taps++) {
            const i = R.hintTile(b, angles.slice());
            if (i === -1) break;
            if (!Number.isInteger(i) || i < 0 || i > 14 || !turnable(mine, i)) { out.push(`level ${lv.n} ${label}: hint names tile ${i}, which cannot turn`); return; }
            angles = R.turn(b, angles, i).angles;
            if (taps === 200) { out.push(`level ${lv.n} ${label}: 200 hints and not won`); return; }
          }
          if (!R.trace(b, angles).won) out.push(`level ${lv.n} ${label}: hintTile said -1 and the trail is not whole`);
        };
        follow(mine.angles, 'from the table');
        for (let seed = 1; seed <= 20; seed++) follow(R.scramble(b, clone(lv), seed), `seed ${seed}`);
        const random = rng(100 + lv.n);
        const states = [mine.angles, ...Array.from({ length: 150 }, () => randomState(mine, random)), ...solve(mine).map((s) => solved(mine, s))];
        for (const angles of states) {
          const got = R.hintTile(b, angles.slice());
          const ok = hintTiles(mine, angles);
          if (!ok.includes(got)) { out.push(`level ${lv.n} at ${angles.join('')}: hint ${got}, the rule of 3.7 gives ${ok.join(' or ')}`); break; }
        }
      }
    },
  },

  'RUL 9': {
    text: 'scrambles for seeds 1 to 200: same seed same board, solvable, not won, trail at most a third of the solution, best at least 60% of the table; level 1 never changes; no Math.random',
    timeout: 300000,
    async run(out) {
      for (const name of ['levels.js', 'rules.js']) {
        const file = path.join(JS_DIR, name);
        if (!existsSync(file)) throw new Error('missing file: ' + path.relative(ROOT, file));
        const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
        const used = code.match(/Math\s*\.\s*random|Date\s*\.\s*now|performance\s*\.\s*now|new\s+Date\s*\(/);
        if (used) out.push(`${name} uses ${used[0]}`);
      }
      const { R, make } = await rules('scramble');
      const random = Math.random;
      Math.random = () => { throw new Error('the rules called Math.random'); };
      try {
        for (const lv of TABLE) {
          const mine = boardOf(lv);
          const b = make(lv);
          const longest = Math.max(...solve(mine).map((s) => s.tiles.length));
          const boards = new Set();
          let bad = 0;
          const fail = (seed, why) => { if (bad++ < 3) out.push(`level ${lv.n} seed ${seed}: ${why}`); };
          for (let seed = 1; seed <= 200; seed++) {
            const angles = R.scramble(b, clone(lv), seed);
            if (!Array.isArray(angles) || angles.length !== 15 || !angles.every((a) => Number.isInteger(a) && a >= 0 && a <= 3)) { fail(seed, `not 15 angles: ${JSON.stringify(angles)}`); continue; }
            if (!same(angles, R.scramble(make(lv), clone(lv), seed))) fail(seed, 'the same seed gives another board');
            boards.add(angles.join(''));
            if (lv.n === 1) { if (!same(angles, mine.angles)) fail(seed, 'level 1 changed'); continue; }
            for (let i = 0; i < 15; i++) if (!turnable(mine, i) && angles[i] !== mine.angles[i]) fail(seed, `tile ${i} cannot turn and was turned`);
            for (const [p, q] of mine.partner) if ((angles[p] - angles[q] + 4) % 4 !== (mine.angles[p] - mine.angles[q] + 4) % 4) fail(seed, `the pair ${p}, ${q} came apart`);
            const t = trace(mine, angles);
            if (t.won) fail(seed, 'starts won');
            if (t.steps.length * 3 > longest) fail(seed, `the trail is ${t.steps.length} of ${longest} tiles`);
            const need = best(mine, angles, lv.needAllAcorns);
            if (!Number.isFinite(need)) fail(seed, 'cannot be solved');
            else if (need < 0.6 * lv.best - 1e-9) fail(seed, `best ${need} is under 60% of ${lv.best}`);
          }
          if (bad > 3) out.push(`level ${lv.n}: ${bad} faults in all`);
          if (lv.n > 1 && boards.size < 20) out.push(`level ${lv.n}: only ${boards.size} different boards from 200 seeds`);
        }
      } finally {
        Math.random = random;
      }
    },
  },

  'RUL 10': {
    text: 'stars at, one below and one above each limit; level 4 needs all acorns for three (starsFor)',
    async run(out) {
      const R = await load('rules.js', ['starsFor']);
      for (const lv of TABLE) {
        const limits = { three: lv.three, two: lv.two, needAllAcorns: lv.needAllAcorns };
        for (const turns of [0, lv.three - 1, lv.three, lv.three + 1, lv.two - 1, lv.two, lv.two + 1, 999]) {
          for (const all of [true, false]) {
            const want = turns <= lv.three && (!lv.needAllAcorns || all) ? 3 : turns <= lv.two ? 2 : 1;
            const got = R.starsFor({ ...limits }, turns, all);
            if (got !== want) out.push(`level ${lv.n}, ${turns} turns, all acorns ${all}: ${got} stars, want ${want}`);
          }
        }
      }
    },
  },

  'RUL 11': {
    text: 'pictures: each tile one of its own kind, two equal pictures never touch, none repeats before its pool is used up, same level same choice',
    async run(out) {
      const R = await load('rules.js', ['pictures']);
      for (const pool of [{ I: 7, L: 11, G: 4 }, { I: 7, L: 8, G: 4 }]) {
        for (const lv of TABLE) {
          const kinds = boardOf(lv).kinds;
          const family = kinds.map((k) => (k === 'X' || k === 'I' ? 'I' : k === 'L' ? 'L' : 'G'));
          const got = R.pictures(clone(lv), { ...pool });
          const at = `level ${lv.n}, pool L${pool.L}`;
          if (!Array.isArray(got) || got.length !== 15 || !got.every((p, i) => Number.isInteger(p) && p >= 1 && p <= pool[family[i]])) {
            out.push(`${at}: ${JSON.stringify(got)}`);
            continue;
          }
          for (let i = 0; i < 15; i++) {
            for (const j of [i % 5 < 4 ? i + 1 : -1, i < 10 ? i + 5 : -1]) {
              if (j >= 0 && family[i] === family[j] && got[i] === got[j]) out.push(`${at}: tiles ${i} and ${j} touch with picture ${family[i]}${got[i]}`);
            }
          }
          for (const f of ['I', 'L', 'G']) {
            const mine = got.filter((_, i) => family[i] === f);
            const times = Array.from({ length: pool[f] }, (_, p) => mine.filter((x) => x === p + 1).length);
            if (Math.max(...times) - Math.min(...times) > 1) out.push(`${at}: ${f} pictures used ${times.join(',')} times`);
          }
          if (!same(got, R.pictures(clone(lv), { ...pool }))) out.push(`${at}: another choice the second time`);
        }
      }
    },
  },

  'PRG 1': {
    text: '(progress.js) stars, last level, sound and music are stored under nb3.game.sample-01 and read back; defaults are complete',
    async run(out) {
      const store = fakeStore();
      const P = await progress(store, 'a');
      const fresh = P.load();
      if (!complete(fresh) || !isDefault(fresh)) out.push(`a first visit gives ${JSON.stringify(fresh)}`);
      const p = P.load();
      p.stars[0] = 3; p.stars[1] = 2; p.last = 2; p.sfx = false; p.music = false;
      P.save(p);
      let raw = null;
      try { raw = JSON.parse(store.map.get(STORE_KEY)); } catch { /* stays null */ }
      if (!raw || raw.v !== 1 || !same(raw.stars, p.stars) || raw.last !== 2 || raw.sfx !== false || raw.music !== false) out.push(`stored under ${STORE_KEY}: ${store.map.get(STORE_KEY)}`);
      const again = (await progress(store, 'b')).load();
      if (!same(again.stars, p.stars) || again.last !== 2 || again.sfx !== false || again.music !== false) out.push(`read back ${JSON.stringify(again)}`);
    },
  },

  'PRG 2': {
    text: '(progress.js) record() never lowers the stars',
    async run(out) {
      const store = fakeStore();
      const P = await progress(store, 'a', ['record']);
      let p = P.load();
      const rec = (n, s) => { const r = P.record(p, n, s); if (r && Array.isArray(r.stars)) p = r; };
      rec(1, 3); rec(1, 1); rec(2, 2); rec(2, 3); rec(2, 1); rec(8, 1); rec(8, 1);
      if (!same(p.stars, [3, 3, 0, 0, 0, 0, 0, 1])) out.push(`after the records: ${JSON.stringify(p.stars)}`);
      P.save(p);
      const again = (await progress(store, 'b')).load();
      if (!same(again.stars, [3, 3, 0, 0, 0, 0, 0, 1])) out.push(`read back ${JSON.stringify(again.stars)}`);
    },
  },

  'PRG 5': {
    text: '(progress.js) broken or blocked storage gives a complete object with the defaults, and save() never throws',
    async run(out) {
      const tryIt = async (name, store, wantDefaults) => {
        try {
          const P = await progress(store, encodeURIComponent(name));
          const p = P.load();
          if (!complete(p)) out.push(`${name}: not complete ${JSON.stringify(p)}`);
          else if (wantDefaults && !isDefault(p)) out.push(`${name}: not the defaults ${JSON.stringify(p)}`);
          P.save(p);
        } catch (e) {
          out.push(`${name}: threw ${e.message}`);
        }
      };
      for (const bad of ['{broken', '"hello"', 'null', '[]', '5', '']) await tryIt(`stored ${bad || '(empty)'}`, fakeStore({ [STORE_KEY]: bad }), true);
      for (const part of ['{}', '{"v":1}', '{"v":1,"stars":[3]}', '{"v":1,"stars":"x","last":"y"}', '{"v":1,"stars":[9,-1,"a",null,0,0,0,0,0,0],"last":99}']) {
        await tryIt(`stored ${part}`, fakeStore({ [STORE_KEY]: part }), false);
      }
      await tryIt('getItem throws', fakeStore({}, { failGet: true }), true);
      await tryIt('setItem throws', fakeStore({}, { failSet: true }), true);
      await tryIt('localStorage itself is blocked', fakeStore({}, { blocked: true }), true);
    },
  },
};

// ---------------------------------------------------------------- progress.js in Node: a localStorage of its own

function fakeStore(init = {}, { failGet = false, failSet = false, blocked = false } = {}) {
  const map = new Map(Object.entries(init));
  const api = {
    getItem: (k) => { if (failGet) throw new Error('SecurityError'); return map.has(k) ? map.get(k) : null; },
    setItem: (k, v) => { if (failSet) throw new Error('QuotaExceededError'); map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
  return { map, api, blocked };
}

/** A fresh copy of progress.js that sees this storage (`window.localStorage` and `localStorage`). */
async function progress(store, tag, more = []) {
  globalThis.window = globalThis;
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    get() { if (store.blocked) throw new Error('SecurityError: blocked'); return store.api; },
  });
  return load('progress.js', ['load', 'save', ...more], '?copy=' + tag);
}

const complete = (p) => Boolean(p) && Array.isArray(p.stars) && p.stars.length === 8 && p.stars.every((s) => Number.isInteger(s) && s >= 0 && s <= 3)
  && Number.isInteger(p.last) && p.last >= 1 && p.last <= 8 && typeof p.sfx === 'boolean' && typeof p.music === 'boolean' && typeof p.wind === 'boolean';
const isDefault = (p) => p.stars.every((s) => s === 0) && p.last === 1 && p.sfx === true && p.music === true;

// ---------------------------------------------------------------- the worker side

if (!isMainThread) {
  const out = [];
  try {
    await POINTS[workerData.id].run(out);
  } catch (e) {
    out.push(String((e && e.message) || e));
  }
  parentPort.postMessage(out);
}

// ---------------------------------------------------------------- the report

const counts = { ok: 0, FAIL: 0, 'NOT RUN': 0 };

function line(state, id, text, detail) {
  if (id !== 'SELF') counts[state]++; // the self test is the check's own proof, not a point
  console.log(`${state.padEnd(8)}${id.padEnd(9)}${text}${detail === undefined ? '' : ' :: ' + detail}`);
}

function short(problems) {
  const shown = problems.slice(0, 5).join(' | ');
  const cut = shown.length > 900 ? shown.slice(0, 900) + ' ...' : shown;
  return problems.length > 5 ? `${cut} | ... ${problems.length} in all` : cut;
}

/** The solver against the numbers of DESIGN 3.5 and ACCEPTANCE RUL 2 and 3, before any product file is read. */
function selfTest() {
  let good = true;
  const check = (text, pass, got) => { good = good && pass; line(pass ? 'ok' : 'FAIL', 'SELF', text, pass ? undefined : JSON.stringify(got)); };
  const boards = TABLE.map(boardOf);
  const sols = boards.map((b) => solve(b));
  const counted = sols.map((s) => s.length);
  const listed = TABLE.every((lv, k) => same(sols[k].map((s) => s.tiles.join(' ')).sort(), lv.solutions.map((x) => parseTrail(x).join(' ')).sort()));
  check('the checks\' own solver: trails per level 1,1,1,2,1,1,1,1, and they are the listed ones', same(counted, EXPECTED.trails) && listed, { counted, listed });
  const bests = boards.map((b, k) => best(b, b.angles, TABLE[k].needAllAcorns));
  const short4 = best(boards[3], boards[3].angles, false);
  check('solver: best turns 2,11,18,24 (short way 12),20,18,21,25', same(bests, EXPECTED.best) && short4 === EXPECTED.shortBest4, { bests, short4 });
  const starts = boards.map((b) => trace(b));
  check('solver: no level starts won, start trails 2,0,0,0,0,0,0,1', starts.every((t) => !t.won) && same(starts.map((t) => t.steps.length), EXPECTED.startTrail),
    starts.map((t) => [t.steps.length, t.won]));
  const title = boardFromTrail();
  const t = trace(title.board);
  const unlike = TABLE.every((lv) => lv.solutions.every((x) => parseTrail(x).join(' ') !== title.tiles.join(' ')));
  check(`solver: the title board (start row ${TITLE_BOARD.start}, end row ${TITLE_BOARD.end}) is a whole trail over all 15 tiles that no level uses`,
    !title.problems.length && t.won && t.steps.length === 15 && unlike, { problems: title.problems, won: t.won, steps: t.steps.length, unlike });
  return good;
}

/** One point in a worker; an endless loop ends with a FAIL after its time. */
function runPoint(id) {
  return new Promise((resolve) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: { id, root: ROOT } });
    const ms = POINTS[id].timeout || 60000;
    const timer = setTimeout(() => { w.terminate(); resolve([`did not end within ${ms / 1000} s`]); }, ms);
    w.on('message', (problems) => { clearTimeout(timer); w.terminate(); resolve(problems); });
    w.on('error', (e) => { clearTimeout(timer); resolve([String(e.message || e)]); });
    w.on('exit', (code) => { clearTimeout(timer); resolve([`the worker ended (${code}) without an answer`]); });
  });
}

if (isMainThread) {
  console.log(`V02-rules.test: the rules of Sample 01 (no browser). Repository: ${ROOT}`);
  const only = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean).map((s) => s.toUpperCase().replace(/\s/g, ''));
  const proved = selfTest();
  for (const [id, point] of Object.entries(POINTS)) {
    if (only.length && !only.includes(id.replace(/\s/g, ''))) continue;
    if (!proved) { line('NOT RUN', id, point.text, 'the solver of the checks failed its own proof'); continue; }
    const problems = await runPoint(id);
    line(problems.length ? 'FAIL' : 'ok', id, point.text, problems.length ? short(problems) : undefined);
  }
  console.log(`RESULT V02-rules: ${counts.ok} ok, ${counts.FAIL} FAIL, ${counts['NOT RUN']} NOT RUN (${counts.ok + counts.FAIL + counts['NOT RUN']} points; the solver ${proved ? 'passed' : 'FAILED'} its own proof)`);
  process.exitCode = counts.FAIL || !proved ? 1 : counts['NOT RUN'] ? 2 : 0;
}

// levels.js — the eight levels of Sample 01, Nuts for Michael, from the table of docs/v0.2/DESIGN.md 3.5. Data only.
// A place is [column, row], 0 at the left and at the top; a solution writes each place as two digits, column then row.

/** Tiles across the board. */
export const COLS = 5;
/** Tiles down the board. */
export const ROWS = 3;

const frozen = (value) => {
  if (value && typeof value === 'object') {
    Object.values(value).forEach(frozen);
    Object.freeze(value);
  }
  return value;
};

/**
 * The eight levels, index 0 is level 1, frozen all the way down.
 * `start` and `end` are the rows of the start pad and of the tree. `tiles` is three rows of five: I straight, L corner,
 * X bridge, . ground. `angles` are the starting quarter turns, clockwise. `linked` holds pairs of places that turn
 * together. `best` is the fewest turns that win (level 4: with every acorn); `three` and `two` are the most turns for
 * that many stars; with `needAllAcorns` three stars also need every acorn. `solutions` are the winning trails.
 * @type {ReadonlyArray<Readonly<{n: number, name: string, theme: 'morning'|'autumn'|'night', start: number,
 *   end: number, tiles: string, angles: string, acorns: number[][], rooted: number[][], linked: number[][][],
 *   best: number, three: number, two: number, needAllAcorns: boolean, solutions: string[]}>>}
 */
export const LEVELS = frozen([
  {
    n: 1, name: 'First steps', theme: 'morning', start: 1, end: 1,
    tiles: '..... IIIII .....', angles: '00000 00110 00000',
    acorns: [], rooted: [], linked: [],
    best: 2, three: 6, two: 8, needAllAcorns: false,
    solutions: ['01 11 21 31 41'],
  },
  {
    n: 2, name: 'Over the hill', theme: 'morning', start: 1, end: 1,
    tiles: '.LIL. IL.LI .....', angles: '00110 10011 00000',
    acorns: [], rooted: [], linked: [],
    best: 11, three: 15, two: 26, needAllAcorns: false,
    solutions: ['01 11 10 20 30 31 41'],
  },
  {
    n: 3, name: 'Lost in the leaves', theme: 'morning', start: 0, end: 2,
    tiles: 'ILLLI LILLL LLLLI', angles: '13301 30232 22031',
    acorns: [[1, 2], [2, 1], [3, 2]], rooted: [], linked: [],
    best: 18, three: 22, two: 40, needAllAcorns: false,
    solutions: ['00 10 11 12 22 21 31 32 42'],
  },
  {
    n: 4, name: 'The acorn detour', theme: 'autumn', start: 0, end: 0,
    tiles: 'IILLI ILLLL LLIIL', angles: '11301 12110 12110',
    acorns: [[1, 2], [3, 2], [4, 1]], rooted: [], linked: [],
    best: 24, three: 28, two: 52, needAllAcorns: true,
    solutions: ['00 10 20 21 11 12 22 32 42 41 31 30 40', '00 10 20 21 31 30 40'],
  },
  {
    n: 5, name: 'The long way home', theme: 'autumn', start: 0, end: 2,
    tiles: 'IIIIL LIIIL LIIII', angles: '11110 21111 21111',
    acorns: [[4, 0], [2, 1], [0, 2]], rooted: [], linked: [],
    best: 20, three: 24, two: 44, needAllAcorns: false,
    solutions: ['00 10 20 30 40 41 31 21 11 01 02 12 22 32 42'],
  },
  {
    n: 6, name: 'Old roots', theme: 'autumn', start: 2, end: 0,
    tiles: 'LILLI ILIIL LILLL', angles: '31331 00101 01123',
    acorns: [[0, 0], [2, 2], [3, 0]], rooted: [[1, 1], [2, 1], [4, 1]], linked: [],
    best: 18, three: 22, two: 40, needAllAcorns: false,
    solutions: ['02 01 00 10 20 21 22 32 31 30 40'],
  },
  {
    n: 7, name: 'The bridge', theme: 'night', start: 0, end: 0,
    tiles: 'IILIL LIXLI LILLL', angles: '11113 21030 21122',
    acorns: [[2, 2], [0, 1], [4, 2]], rooted: [], linked: [],
    best: 21, three: 25, two: 46, needAllAcorns: false,
    solutions: ['00 10 20 21 22 12 02 01 11 21 31 32 42 41 40'],
  },
  {
    n: 8, name: 'Twin tiles', theme: 'night', start: 0, end: 2,
    tiles: 'LLLLL IIIII LLLLL', angles: '30330 00000 12111',
    acorns: [[0, 2], [2, 0], [3, 2]], rooted: [], linked: [[[1, 0], [1, 2]], [[3, 0], [3, 2]]],
    best: 25, three: 29, two: 54, needAllAcorns: false,
    solutions: ['00 01 02 12 11 10 20 21 22 32 31 30 40 41 42'],
  },
]);

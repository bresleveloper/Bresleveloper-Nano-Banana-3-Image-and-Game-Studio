// progress.js — what this browser remembers of Sample 01: the stars, the level played last, the two sound switches and
// whether the wind of level 1 has blown. Storage errors are ignored: the game plays on. No imports.

const KEY = 'nb3.game.sample-01';
const LEVELS = 8;

const defaults = () => ({ v: 1, stars: new Array(LEVELS).fill(0), last: 1, sfx: true, music: true, wind: false });

const whole = (value, low, high, otherwise) => (Number.isInteger(value) && value >= low && value <= high ? value : otherwise);
const yesNo = (value, otherwise) => (typeof value === 'boolean' ? value : otherwise);

/** A complete progress out of anything that was stored; each part that is not right takes its default. */
function complete(p) {
  const d = defaults();
  if (!p || typeof p !== 'object') return d;
  const stars = Array.isArray(p.stars) ? p.stars : [];
  return {
    v: 1,
    stars: d.stars.map((_, i) => whole(stars[i], 0, 3, 0)),
    last: whole(p.last, 1, LEVELS, d.last),
    sfx: yesNo(p.sfx, d.sfx),
    music: yesNo(p.music, d.music),
    wind: yesNo(p.wind, d.wind),
  };
}

/**
 * The stored progress, always a complete object; a first visit, or broken or blocked storage, gives the defaults
 * (no stars, last level 1, sound and music on, no wind yet). Never throws.
 * @returns {{v: 1, stars: number[], last: number, sfx: boolean, music: boolean, wind: boolean}}
 */
export function load() {
  try {
    return complete(JSON.parse(globalThis.localStorage.getItem(KEY)));
  } catch {
    return defaults();
  }
}

/** Stores the progress. Never throws: with storage blocked or full it is simply not kept. */
export function save(p) {
  try {
    globalThis.localStorage.setItem(KEY, JSON.stringify(complete(p)));
  } catch { /* storage unavailable: the progress lives only until the page closes */ }
}

/**
 * Notes the stars won in level n (1 to 8), never lowering what is there. Changes p and returns it; save(p) keeps it.
 */
export function record(p, n, stars) {
  if (Number.isInteger(n) && n >= 1 && n <= LEVELS && stars > p.stars[n - 1]) p.stars[n - 1] = Math.min(3, Math.floor(stars));
  return p;
}

// feel.js — what makes the board feel alive (DESIGN 3.3, 3.8, 3.9): the wind that shows the goal, the paw that teaches
// the first tap, the little show at the start of a level, Michael's waiting moves, the breathing hint button, the specks
// drifting over the forest and the notes of the ending. All timing runs on the game's clock, so a pause holds it all.

const STOPPED = Symbol('stopped');
const PAW_AFTER = 2000;   // ms without a tap in level 1 before the paw shows where to press
const PAW_ROUND = 1600;   // one tap of the paw
const BREATH_AFTER = 40000;   // ms without progress before the hint button breathes

/**
 * @param {object} parts
 * @param {HTMLElement} parts.game the #game element
 * @param {object} parts.view view.js
 * @param {object} parts.actors actors.js
 * @param {object} parts.clock clock.js
 * @param {object} parts.audio audio.js
 * @param {{phase: string, motion: string, quality: string}} parts.state the game's state, read only
 */
export function createFeel({ game, view, actors, clock, audio, state }) {
  const specksBox = game.querySelector('#specks');
  const hintButton = game.querySelector('#btnHint');
  const still = () => clock.instant || state.motion === 'off';

  const later = (ms, group, fn) => clock.wait(ms, { group }).then((ran) => { if (ran) fn(); });

  // ---------------------------------------------------------------- the wind of level 1

  let windSince = 0;   // performance.now() while the wind blows, else 0

  /**
   * The whole trail, a gust, two tiles spin out of place: 1.8 s in all; reduced motion shows the whole trail for 0.7 s.
   * turn(k) turns the k-th of the two tiles. Resolves when it is over, also when a tap skipped it.
   */
  async function wind(turn) {
    windSince = performance.now();
    const beat = async (ms) => { if (!(await clock.wait(ms, { group: 'feel.wind' }))) throw STOPPED; };
    try {
      if (state.motion === 'reduced') {
        await beat(700);
        audio.play('gust');
        return;
      }
      actors.hop(0.16, 300);
      await beat(500);
      audio.play('gust', { rnd: Math.random() });
      actors.gust();
      await beat(250);
      turn(0);
      await beat(150);
      turn(1);
      await beat(300);
      actors.startle();
      await beat(600);
    } catch (e) {
      if (e !== STOPPED) throw e;
    } finally {
      windSince = 0;
    }
  }

  // ---------------------------------------------------------------- the paw that teaches the first tap

  let pawTile = -1;     // the tile it shows, -1 when the level has no paw
  let pawGone = false;  // after the first turn it never comes back
  let pawPressing = false;

  const pawLift = () => {
    if (pawPressing) view.press(pawTile, false);
    pawPressing = false;
    view.teach(-1);
  };
  function pawRound() {
    if (state.motion === 'reduced') {
      view.teach(pawTile, 0.1);
      return;
    }
    clock.tween(PAW_ROUND, (e, k) => {
      const t = k * PAW_ROUND;
      const lift = t < 250 ? 0.3 * (1 - t / 250) : t < 550 ? 0 : t < 850 ? 0.3 * ((t - 550) / 300) : 0.3;
      const down = t >= 250 && t < 550;
      if (down !== pawPressing) {
        pawPressing = down;
        view.press(pawTile, down);
      }
      view.teach(pawTile, lift);
    }, { group: 'feel.paw' }).then((done) => { if (done) pawRound(); });
  }
  function pawWait() {
    clock.cancel('feel.paw');
    pawLift();
    if (pawTile < 0 || pawGone || still() || state.phase !== 'play') return;
    later(PAW_AFTER, 'feel.paw', pawRound);
  }

  // ---------------------------------------------------------------- the start of a level

  /**
   * The tiles rise by column; levels 3 and 4 show their acorns, 6 its rooted tiles, 8 its linked pairs. Input works
   * at once. Resolves when the tiles are up.
   */
  function intro(level, board) {
    if (state.motion !== 'full' || still()) return Promise.resolve(true);
    audio.play('feet', { count: 5, rnd: Math.random() });   // quiet clicks as the columns come up
    const up = view.rise(40, 260, (i, offset) => actors.lift(i, offset));   // the acorns come up on their tiles
    const at = 620;
    const each = (list, gap, from, fn) => list.forEach((x, k) => later(from + k * gap, 'feel.intro', () => fn(x)));
    if (level === 3) later(at, 'feel.intro', () => actors.hopAcorns(board.acorns));
    if (level === 4) {
      later(at, 'feel.intro', () => actors.hopAcorns(board.acorns));
      later(at + 700, 'feel.intro', () => actors.hopAcorns(board.acorns));
      each(board.acorns, 260, at, (i) => actors.leanTo(i, 240));
    }
    if (level === 6) each(board.rooted.map((r, i) => (r ? i : -1)).filter((i) => i >= 0), 220, at, (i) => view.wobble(i));
    if (level === 8) {
      const pairs = ['A', 'B'].map((badge) => board.pair.map((p, i) => (p === badge ? i : -1)).filter((i) => i >= 0));
      each([...pairs, ...pairs], 320, at, (tiles) => tiles.forEach((i) => view.flashRing(i)));
    }
    return up;
  }

  // ---------------------------------------------------------------- Michael waits

  function idleWait() {
    clock.cancel('feel.idle');
    if (still()) return;
    clock.wait(3000 + Math.random() * 3000, { group: 'feel.idle' }).then((ran) => {
      if (!ran) return;
      const waiting = state.phase === 'play' || state.phase === 'title';
      if (waiting && state.motion === 'full' && state.quality === 'high') actors.idle(Math.floor(Math.random() * 3));
      idleWait();
    });
  }

  // ---------------------------------------------------------------- the hint button breathes

  function breathWait() {
    clock.cancel('feel.breath');
    hintButton.classList.remove('is-breathing');
    if (still() || state.motion !== 'full' || state.phase !== 'play') return;
    later(BREATH_AFTER, 'feel.breath', () => {
      hintButton.classList.add('is-breathing');
      later(700, 'feel.breath', breathWait);
    });
  }

  // ---------------------------------------------------------------- the specks

  /** Drifting seeds by day, falling leaves in autumn, fireflies at night: only above and beside the board. */
  function specks(theme) {
    if (specksBox.dataset.theme === theme) return;
    specksBox.dataset.theme = theme;
    specksBox.textContent = '';
    const count = theme === 'night' ? 8 : 6;
    for (let k = 0; k < count; k++) {
      const speck = document.createElement('i');
      const zone = k % 4;   // 0 and 1: the top band; 2: the left edge; 3: the right edge
      speck.className = `speck speck--${theme}${zone < 2 ? '' : ' speck--side'}`;
      const x = zone < 2 ? 6 + ((k * 37) % 89) : zone === 2 ? 1 + ((k * 3) % 5) : 93 + ((k * 2) % 5);
      const y = zone < 2 ? 2 + ((k * 7) % 11) : 16 + ((k * 23) % 62);
      speck.style.cssText = `left:${x}%;top:${y}%;animation-duration:${9 + ((k * 13) % 8)}s;animation-delay:-${(k * 29) % 16}s`;
      specksBox.append(speck);
    }
  }

  // ---------------------------------------------------------------- the ending

  /** One note for every nut that flies up to the tree, up the scale. */
  function ending(stars) {
    clock.cancel('feel.ending');
    if (still()) return;
    for (let k = 0; k < stars; k++) {
      later(400 + 60 * k, 'feel.ending', () => audio.play('pass', { step: Math.round((k * 14) / 23) }));
    }
  }

  // ----------------------------------------------------------------

  idleWait();

  return {
    wind,
    get winding() { return windSince; },
    skipWind() { clock.cancel('feel.wind'); },

    /** The paw shows tile i after a while without a tap (level 1 before the first turn). -1: none. */
    paw(i) {
      pawTile = i;
      pawWait();
    },
    /** A turn was made: the paw has taught what it had to. */
    turned() {
      pawGone = true;
      pawWait();
    },

    intro,
    specks,
    ending,

    /** Any tap: the paw and Michael wait again. */
    poke() {
      pawWait();
      idleWait();
    },

    /** The trail got longer than before, or a hint was asked: the hint button waits again. */
    progress() {
      breathWait();
    },

    /** The game went to another phase. */
    phase() {
      pawWait();
      breathWait();
    },

    /** A new board comes: nothing of the old one goes on. */
    stop() {
      for (const group of ['feel.wind', 'feel.intro', 'feel.ending', 'feel.paw', 'feel.breath']) clock.cancel(group);
      pawTile = -1;
      pawLift();
      hintButton.classList.remove('is-breathing');
    },
  };
}

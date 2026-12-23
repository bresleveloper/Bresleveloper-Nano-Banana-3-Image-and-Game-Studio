// clock.js — the game's one clock. Game time stands still while the game is paused; tweens, waits and the frame loop
// all run on it, so nothing moves and nothing fires while the page is hidden or the studio says stop. A frame is drawn
// only while something moves, or once after a change (DESIGN 3.12).

export const linear = (k) => k;
export const easeOut = (k) => 1 - (1 - k) ** 3;
export const easeIn = (k) => k * k;
export const easeInOut = (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2);
/** Ease out with an overshoot; c = 1.35 overshoots a quarter turn by about 6 degrees. */
export const easeBack = (c) => (k) => 1 + (c + 1) * (k - 1) ** 3 + c * (k - 1) ** 2;

const SLOW_MS = 40;       // a frame slower than this counts as slow
const SLOW_FRAMES = 10;   // this many slow frames in a row mean a slow machine

/**
 * @param {object} [options]
 * @param {boolean} [options.instant] every tween ends at once and every wait is over at once (?anim=0)
 * @param {() => void} [options.draw] draws one picture
 * @param {() => void} [options.slow] called once when the machine proves slow
 */
export function createClock({ instant = false, draw = () => {}, slow = () => {} } = {}) {
  const tweens = new Set();
  const waits = new Set();
  let lost = 0;           // ms spent paused
  let pausedAt = null;
  let handle = 0;         // the pending animation frame
  let dirty = false;
  let drawn = 0;
  let lastStamp = 0;
  let slowRun = 0;

  const now = () => (pausedAt ?? performance.now()) - lost;

  const request = () => {
    if (!handle && pausedAt === null) handle = requestAnimationFrame(step);
  };

  function step(stamp) {
    handle = 0;
    if (lastStamp) {
      slowRun = stamp - lastStamp > SLOW_MS ? slowRun + 1 : 0;
      if (slowRun === SLOW_FRAMES) slow();
    }
    const t = now();
    const done = [];
    for (const tween of [...tweens]) {
      const k = (t - tween.start) / tween.ms;
      if (k < 0) continue;   // still waiting out its delay
      const part = Math.min(1, k);
      tween.update(tween.ease(part), part);
      if (part >= 1) {
        tweens.delete(tween);
        done.push(tween);
      }
    }
    dirty = false;
    draw();
    drawn += 1;
    lastStamp = tweens.size ? stamp : 0;
    if (tweens.size) request();
    for (const tween of done) tween.resolve(true);
  }

  const arm = (wait) => {
    wait.due = now() + wait.left;
    wait.timer = setTimeout(() => {
      waits.delete(wait);
      wait.resolve(true);
    }, wait.left);
  };

  return {
    now,
    instant,
    get frames() { return drawn; },
    get paused() { return pausedAt !== null; },

    /** Draws one picture at the next animation frame. */
    invalidate() {
      dirty = true;
      request();
    },

    /**
     * Calls update(eased, raw) on every frame for ms milliseconds of game time.
     * @returns {Promise<boolean>} true when it ran to its end, false when it was cancelled.
     */
    tween(ms, update, { delay = 0, ease = linear, group = null } = {}) {
      if (instant || (ms <= 0 && delay <= 0)) {
        update(ease(1), 1);
        this.invalidate();
        return Promise.resolve(true);
      }
      return new Promise((resolve) => {
        tweens.add({ start: now() + delay, ms: Math.max(1, ms), update, ease, group, resolve });
        request();
      });
    },

    /** @returns {Promise<boolean>} true after ms of game time, false when cancelled first. */
    wait(ms, { group = null } = {}) {
      if (instant) return Promise.resolve(true);
      return new Promise((resolve) => {
        const wait = { left: ms, group, resolve, timer: 0, due: 0 };
        waits.add(wait);
        if (pausedAt === null) arm(wait);
      });
    },

    /** Stops the tweens and waits of a group (or of every group that starts with it and a dot). */
    cancel(group) {
      const mine = (g) => g === group || (typeof g === 'string' && g.startsWith(group + '.'));
      for (const tween of [...tweens]) {
        if (!mine(tween.group)) continue;
        tweens.delete(tween);
        tween.resolve(false);
      }
      for (const wait of [...waits]) {
        if (!mine(wait.group)) continue;
        clearTimeout(wait.timer);
        waits.delete(wait);
        wait.resolve(false);
      }
    },

    /** Whether a tween of the group is running or waiting out its delay. */
    moving(group) {
      for (const tween of tweens) if (tween.group === group || tween.group?.startsWith(group + '.')) return true;
      return false;
    },

    pause() {
      if (pausedAt !== null) return;
      pausedAt = performance.now();
      cancelAnimationFrame(handle);
      handle = 0;
      lastStamp = 0;
      for (const wait of waits) {
        clearTimeout(wait.timer);
        wait.left = Math.max(0, wait.due - (pausedAt - lost));
      }
    },

    resume() {
      if (pausedAt === null) return;
      lost += performance.now() - pausedAt;
      pausedAt = null;
      for (const wait of waits) arm(wait);
      if (tweens.size || dirty) request();
    },
  };
}

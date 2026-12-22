// chooser.js: the life of the first page (docs/v0.2/DESIGN.md 1.5). It only sets states (data-state on the two cards,
// data-turn on the trail block's tiles, the pointer's tilt); chooser.css draws them. Without it the links still work.
(() => {
  'use strict';

  const body = document.body;
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hovers = window.matchMedia('(hover: hover)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');

  const REST_AFTER = 250; // ms after leaving
  const TURN_STEP = 150;  // ms between two turning tiles
  const LEAVE = 200;      // ms of the zoom before the page goes
  const TILT = { x: 6, y: 9 }; // degrees

  const cards = [...document.querySelectorAll('a.card')].map((el) => ({
    el,
    room: el.querySelector('.cube__room'),
    cube: el.querySelector('.cube'),
    inside: el.querySelector('.inside'), // the picture box only
    // the tiles that start turned, in the order of the trail, each with its turn at rest
    wrong: [...el.querySelectorAll('.cell[data-seq]')]
      .sort((a, b) => a.dataset.seq - b.dataset.seq)
      .map((cell) => ({ cell, turn: cell.dataset.turn })),
    hover: false,
    focus: false,
    restTimer: 0,
    turnTimers: [],
  }));

  const stopTurns = (card) => {
    card.turnTimers.forEach(clearTimeout);
    card.turnTimers = [];
  };

  // The picture box is seen 28 degrees from the side and 16 from above: most of a tilt is given back to its slanted
  // inside (--kx, --ky of chooser.css), so the layers move against each other but none leaves the opening.
  const tan = (deg) => Math.tan(deg * Math.PI / 180);
  const slant = (x, y) => {
    const kx = 0.3 + 0.7 * (tan(28 - y) - tan(28));
    const ky = 0.16 + 0.7 * (tan(16 - x) / Math.cos((28 - y) * Math.PI / 180) - tan(16) / Math.cos(28 * Math.PI / 180));
    return { kx, ky, nky: -ky };
  };

  function tilt(card, x, y) {
    card.cube.style.setProperty('--rx', `${x}deg`);
    card.cube.style.setProperty('--ry', `${y}deg`);
    if (!card.inside) return;
    for (const [name, value] of Object.entries(slant(x, y))) {
      if (x || y) card.inside.style.setProperty(`--${name}`, value.toFixed(4));
      else card.inside.style.removeProperty(`--${name}`);
    }
  }

  function wake(card, atOnce = false) {
    clearTimeout(card.restTimer);
    card.restTimer = 0;
    if (card.el.dataset.state === 'awake') return;
    card.el.dataset.state = 'awake';
    stopTurns(card);
    card.wrong.forEach(({ cell }, i) => {
      if (atOnce) cell.dataset.turn = '0';
      else card.turnTimers.push(setTimeout(() => { cell.dataset.turn = '0'; }, i * TURN_STEP));
    });
  }

  function rest(card) {
    clearTimeout(card.restTimer);
    card.restTimer = 0;
    stopTurns(card);
    card.el.dataset.state = 'rest';
    for (const { cell, turn } of card.wrong) cell.dataset.turn = turn;
    tilt(card, 0, 0);
  }

  // a card is awake while the pointer or the keyboard is on it, and rests a moment after both have left
  function settle(card) {
    if (card.el.dataset.state === 'leaving') return;
    if (card.hover || card.focus) wake(card);
    else if (card.el.dataset.state === 'awake' && !card.restTimer) card.restTimer = setTimeout(() => rest(card), REST_AFTER);
  }

  // ----- the one play at load: the image cube, then the game cube, then stillness -----
  let playing = [];

  function endPreview() {
    if (body.dataset.preview !== 'on') return;
    playing.forEach(clearTimeout);
    playing = [];
    for (const card of cards) if (!card.hover && !card.focus) rest(card);
    body.dataset.preview = 'done';
  }

  function preview() {
    const [image, game] = cards;
    const at = (ms, fn) => playing.push(setTimeout(fn, ms));
    body.dataset.preview = 'on';
    at(650, () => wake(image));
    at(2000, () => rest(image));
    at(2250, () => wake(game));
    at(4050, () => rest(game));
    at(4400, () => { body.dataset.preview = 'done'; });
  }

  // ----- going in -----
  let leaving = 0;
  let quiet = false; // after Back, a focus the browser gives back by itself wakes nothing

  function go(card) {
    clearTimeout(leaving);
    clearTimeout(card.restTimer);
    stopTurns(card);
    for (const { cell } of card.wrong) cell.dataset.turn = '0';
    card.el.dataset.state = 'leaving';
    leaving = setTimeout(() => window.location.assign(card.el.href), LEAVE);
  }

  function listen(card) {
    const { el } = card;

    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch' || !hovers.matches) return;
      card.hover = true;
      endPreview();
      settle(card);
    });
    el.addEventListener('pointerleave', () => {
      if (!card.hover) return;
      card.hover = false;
      if (card.focus) tilt(card, 0, 0);
      settle(card);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse' || !finePointer.matches) return;
      const r = card.room.getBoundingClientRect();
      const clamp = (v) => Math.max(-1, Math.min(1, v));
      const dx = clamp((e.clientX - (r.left + r.width / 2)) / (r.width / 2));
      const dy = clamp((e.clientY - (r.top + r.height * 0.57)) / (r.height / 2));
      tilt(card, Math.round(-dy * TILT.x * 100) / 100, Math.round(dx * TILT.y * 100) / 100);
    });

    el.addEventListener('focus', () => {
      if (quiet || !el.matches(':focus-visible')) return;
      card.focus = true;
      endPreview();
      settle(card);
    });
    el.addEventListener('blur', () => {
      if (!card.focus) return;
      card.focus = false;
      settle(card);
    });

    el.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // a plain link
      if (el.dataset.state === 'leaving') { clearTimeout(leaving); return; } // a second click: the plain link goes at once
      e.preventDefault();
      endPreview();
      go(card);
    });
  }

  if (still) {
    // reduced motion: both cubes stand awake, and the links are left to themselves
    for (const card of cards) wake(card, true);
    body.dataset.preview = 'done';
  } else {
    cards.forEach(listen);
    for (const type of ['keydown', 'pointerdown', 'pointermove']) {
      window.addEventListener(type, () => { quiet = false; }, { capture: true, passive: true });
    }
    // Back from a studio brings the page out of the cache as it was left: put everything to rest
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      clearTimeout(leaving);
      quiet = true;
      endPreview();
      for (const card of cards) {
        card.hover = false;
        card.focus = false;
        rest(card);
      }
    });
    preview();
  }

  body.dataset.ready = '1';
})();

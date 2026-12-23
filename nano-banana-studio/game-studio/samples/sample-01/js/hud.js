// hud.js — the words and buttons over the board: the title, the level pill and counters, the round buttons, the map,
// the win card, the ending, the tile buttons and the live line (DESIGN 3.6, 3.9, 3.11). All text is in the page.
import { COLS, ROWS, LEVELS } from './levels.js';
import { THEMES, artUrl } from './art.js';

const SVG = 'http://www.w3.org/2000/svg';
const STARS = ['', 'One star.', 'Two stars.', 'Three stars.'];
export const starWords = (n) => STARS[n] || '';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const hit = (a, b) => a[0] < b[0] + b[2] && a[0] + a[2] > b[0] && a[1] < b[1] + b[3] && a[1] + a[3] > b[1];

/**
 * @param {HTMLElement} game the #game element
 * @param {object} on what the buttons do: play, levels, pill, hint, restart, sound, music, next, again, pick(n), close,
 *   clear, endLevels, endAgain, tile(i), press(i, down)
 */
export function createHud(game, on) {
  const $ = (id) => game.querySelector(`#${id}`);

  // ---------------------------------------------------------------- the forest behind the board

  const backdrop = $('backdrop');
  let backdropTheme = null;
  let picture = null;
  // the picture covers the stage, stretched up to 12% to keep the tree crowns; turned a quarter like the tall board
  function cover(img) {
    if (!img.naturalWidth) return;
    const width = game.clientWidth;
    const height = game.clientHeight;
    const tall = game.dataset.layout === 'tall';
    const natural = tall ? img.naturalHeight / img.naturalWidth : img.naturalWidth / img.naturalHeight;
    const ratio = clamp(width / height, natural / 1.12, natural * 1.12);
    const w = ratio >= width / height ? height * ratio : width;
    const h = ratio >= width / height ? height : width / ratio;
    img.style.width = `${tall ? h : w}px`;
    img.style.height = `${tall ? w : h}px`;
    img.style.transform = `translate(-50%, -50%)${tall ? ' rotate(90deg)' : ''}`;
  }

  // ---------------------------------------------------------------- the tile buttons

  const grid = $('tiles');
  const tiles = [];
  for (let r = 0; r < ROWS; r++) {
    const row = document.createElement('div');
    row.setAttribute('role', 'row');
    row.className = 'tiles__row';
    for (let c = 0; c < COLS; c++) {
      const cell = document.createElement('div');
      cell.setAttribute('role', 'gridcell');
      cell.className = 'tiles__cell';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'tile';
      button.dataset.c = String(c);
      button.dataset.r = String(r);
      button.tabIndex = r === 0 && c === 0 ? 0 : -1;
      cell.append(button);
      row.append(cell);
      tiles.push(button);
    }
    grid.append(row);
  }
  const indexOf = (target) => {
    const b = target instanceof Element ? target.closest('button.tile') : null;
    return b ? Number(b.dataset.r) * COLS + Number(b.dataset.c) : -1;
  };
  let stop = 0;
  const tabStop = (i) => {
    tiles[stop].tabIndex = -1;
    stop = i;
    tiles[stop].tabIndex = 0;
  };
  const held = new Map();   // pointer -> tile
  grid.addEventListener('pointerdown', (e) => {
    const i = indexOf(e.target);
    if (i < 0 || e.button !== 0) return;
    held.set(e.pointerId, i);
    on.press(i, true);
  });
  const release = (e) => {
    const i = held.get(e.pointerId);
    if (i === undefined) return;
    held.delete(e.pointerId);
    on.press(i, false);
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  grid.addEventListener('click', (e) => {
    const i = indexOf(e.target);
    if (i < 0) return;
    tabStop(i);
    on.tile(i);
  });
  grid.addEventListener('focusin', (e) => {
    const i = indexOf(e.target);
    if (i >= 0) tabStop(i);
  });
  // arrows move by what is seen: on the tall layout the board is turned a quarter
  grid.addEventListener('keydown', (e) => {
    const i = indexOf(e.target);
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (i < 0 || !way || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const [x, y] = way;
    const tall = game.dataset.layout === 'tall';
    const c = (i % COLS) + (tall ? -y : x);
    const r = Math.floor(i / COLS) + (tall ? x : y);
    if (c < 0 || c >= COLS || r < 0 || r >= ROWS) return;
    const next = r * COLS + c;
    tabStop(next);
    tiles[next].focus();
  });

  // ---------------------------------------------------------------- the other buttons

  const wire = (id, fn) => $(id).addEventListener('click', fn);
  wire('btnPlay', () => on.play());
  wire('btnLevels', () => on.levels());
  wire('levelPill', () => on.levels());
  wire('btnHint', () => on.hint());
  wire('btnRestart', () => on.restart());
  wire('btnSound', () => on.sound());
  wire('btnMusic', () => on.music());
  wire('btnNext', () => on.next());
  wire('btnAgain', () => on.again());
  wire('btnMapClose', () => on.close());
  wire('btnEndLevels', () => on.levels());
  wire('btnEndAgain', () => on.endAgain());

  // ---------------------------------------------------------------- the map

  const map = $('map');
  const mapGrid = $('mapGrid');
  const mapCards = LEVELS.map((level, k) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'map__card';
    card.dataset.level = String(level.n);
    card.style.setProperty('--crop', `url("${artUrl(THEMES[level.theme].backdrop)}")`);
    card.style.setProperty('--at', `${[12, 46, 82, 18, 58, 88, 30, 72][k]}% ${[22, 70, 34, 66, 24, 72, 38, 62][k]}%`);
    const number = document.createElement('span');
    number.className = 'map__num';
    number.textContent = String(level.n);
    const name = document.createElement('span');
    name.className = 'map__name';
    name.textContent = level.name;
    const stars = document.createElement('span');
    stars.className = 'stars';
    stars.setAttribute('aria-hidden', 'true');
    for (let s = 0; s < 3; s++) stars.append(Object.assign(document.createElement('i'), { className: 'star' }));
    card.append(number, name, stars);
    card.addEventListener('click', () => on.pick(level.n));
    mapGrid.append(card);
    return card;
  });
  const ask = $('clearAsk');
  const clearButton = $('btnClear');
  const asking = (yes) => {
    ask.hidden = !yes;
    clearButton.hidden = yes;
  };
  wire('btnClear', () => {
    asking(true);
    $('btnClearNo').focus();
  });
  wire('btnClearNo', () => {
    asking(false);
    clearButton.focus();
  });
  wire('btnClearYes', () => {
    asking(false);
    on.clear();
    clearButton.focus();
  });
  map.addEventListener('click', (e) => { if (e.target === map) on.close(); });

  // ---------------------------------------------------------------- the card and the ending

  const card = $('card');
  const cardStars = [...$('cardStars').querySelectorAll('.star')];
  // 24 places in the tree's crown, filled from the bottom up
  const places = Array.from({ length: LEVELS.length * 3 }, (_, k) => {
    const r = Math.sqrt((k + 0.5) / (LEVELS.length * 3));
    return [50 + 37 * r * Math.cos(k * 2.39996), 35 + 28 * r * Math.sin(k * 2.39996)];   // a sunflower's spiral
  }).sort((a, b) => b[1] - a[1]);
  const endNuts = places.map(([x, y], k) => {
    const img = document.createElement('img');
    img.alt = '';
    img.src = artUrl('hazelnut.webp');
    img.style.cssText = `left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;--k:${k}`;
    $('endNuts').append(img);
    return img;
  });

  // ---------------------------------------------------------------- the acorn that flies to the counter

  const flight = new Set();
  function acornImage() {
    const img = document.createElement('img');
    img.src = artUrl('acorn.webp');
    img.alt = '';
    img.className = 'flying';
    img.setAttribute('aria-hidden', 'true');
    return img;
  }

  const live = $('live');
  let liveTimer = 0;

  return {
    tiles,

    /** The forest of a theme; `fade` cross-fades from the one shown. */
    setBackdrop(theme, fade) {
      if (theme === backdropTheme) return;
      backdropTheme = theme;
      const img = document.createElement('img');
      img.alt = '';
      const old = picture;
      picture = img;
      img.addEventListener('load', () => {
        cover(img);
        if (!img.classList.contains('is-out')) return;
        void img.offsetWidth;
        img.classList.remove('is-out');
        setTimeout(() => old?.remove(), 750);
      });
      if (fade && old) img.classList.add('is-out');
      else old?.remove();
      img.src = artUrl(THEMES[theme].backdrop);
      backdrop.append(img);
    },

    fitBackdrop() {
      for (const img of backdrop.querySelectorAll('img')) cover(img);
    },

    setPhase(phase) {
      const active = document.activeElement;
      game.dataset.phase = phase;
      grid.inert = phase !== 'play';
      if (phase !== 'play') held.clear();
      // a button that just went away gives up the focus
      if (active && active !== document.body && game.contains(active) && !active.getClientRects().length) active.blur();
    },

    layoutTiles(rects) {
      rects.forEach(([x, y, w, h], i) => {
        const s = tiles[i].style;
        s.left = `${x}px`;
        s.top = `${y}px`;
        s.width = `${w}px`;
        s.height = `${h}px`;
      });
    },

    /** The keyboard's way back to the board. */
    focusTile(i = stop) {
      tabStop(i);
      tiles[i].focus({ preventScroll: true });
    },

    label(i, text) {
      if (tiles[i].getAttribute('aria-label') !== text) tiles[i].setAttribute('aria-label', text);
    },

    setLevel(n, name, total) {
      $('levelNumber').textContent = `Level ${n}`;
      $('levelName').textContent = name;
      $('levelPill').title = `Level ${n}: ${name}. All levels`;
      $('acornCount').hidden = !total;
    },

    setTurns(n) {
      const text = `Turns ${n}`;
      const el = $('turnCount');
      if (el.textContent !== text) el.textContent = text;
    },

    /** The fewest turns that win this board; css/game.css draws it beside the turns on a wide screen. */
    setBest(n) {
      $('turnCount').dataset.best = String(n);
    },

    setAcorns(got, total) {
      const el = $('acornText');
      const text = `${got}/${total}`;
      if (el.textContent === text) return;
      el.textContent = text;
      $('acornCount').setAttribute('aria-label', `Acorns ${got} of ${total}`);
    },

    setSound(sfx, music) {
      for (const [id, name, value] of [['btnSound', 'Sound', sfx], ['btnMusic', 'Music', music]]) {
        const button = $(id);
        const label = `${name} ${value ? 'on' : 'off'}`;
        button.setAttribute('aria-label', label);
        button.title = label;
        button.classList.toggle('is-off', !value);
      }
    },

    /** A picture of an acorn flies from a place on the stage to the counter. */
    async flyAcorn(from, clock, ms) {
      const counter = $('acornCount');
      if (!from || counter.hidden) return;
      const icon = counter.querySelector('img').getBoundingClientRect();
      const stage = game.getBoundingClientRect();
      if (!icon.width) return;
      const to = { x: icon.x - stage.x + icon.width / 2, y: icon.y - stage.y + icon.height / 2 };
      const img = acornImage();
      game.append(img);
      flight.add(img);
      const place = (e) => {
        const lift = Math.sin(Math.PI * e) * 46;
        img.style.transform = `translate(${from.x + (to.x - from.x) * e}px, ${from.y + (to.y - from.y) * e - lift}px)`
          + ` translate(-50%, -50%) scale(${1.25 - 0.35 * e})`;
      };
      place(0);
      await clock.tween(ms, place, { group: 'fly' });
      img.remove();
      flight.delete(img);
      counter.classList.remove('is-bump');
      void counter.offsetWidth;
      counter.classList.add('is-bump');
    },

    dropFlights() {
      for (const img of flight) img.remove();
      flight.clear();
    },

    // -------------------------------- title, map, card, ending

    showTitle(progress) {
      $('btnLevels').hidden = !progress;
    },

    showMap(stars, current) {
      asking(false);
      mapCards.forEach((c, k) => {
        const n = k + 1;
        const got = stars[k] || 0;
        c.querySelectorAll('.star').forEach((s, j) => s.classList.toggle('is-on', j < got));
        if (n === current) c.setAttribute('aria-current', 'true');
        else c.removeAttribute('aria-current');
        c.setAttribute('aria-label', `Level ${n}, ${LEVELS[k].name}, ${got} of 3 stars`);
      });
      $('starSum').textContent = `${stars.reduce((a, b) => a + b, 0)} of ${LEVELS.length * 3} stars`;
      clearButton.disabled = !stars.some(Boolean);
    },

    focusMap(n) {
      mapCards[clamp(n, 1, LEVELS.length) - 1].focus({ preventScroll: true });
    },

    showCard({ line, turns, stars, last }) {
      $('cardLine').textContent = line;
      $('cardTurns').textContent = turns;
      cardStars.forEach((s, k) => s.classList.toggle('is-on', k < stars));
      $('cardStars').setAttribute('aria-label', starWords(stars));
      $('btnNext').textContent = last ? 'The end' : 'Next level';
      card.classList.remove('is-above');
      card.style.top = card.style.left = card.style.width = '';
    },

    focusNext() {
      $('btnNext').focus({ preventScroll: true });
    },

    /**
     * Puts the card in the meadow above the board (boardTop) when a wide screen has room for it there; else at the
     * bottom, clear of Michael and the tree (boxes on the stage).
     */
    placeCard(boxes, boardTop) {
      card.classList.remove('is-above');
      card.style.top = card.style.left = card.style.width = '';
      const stageWidth = game.clientWidth;
      if (game.dataset.layout === 'wide' && game.clientHeight >= 480) {
        card.classList.add('is-above');
        const stageTop = game.getBoundingClientRect().top;
        const hudBottom = 3 + Math.max(...['#levelPill', '.counters', '.tools']
          .map((sel) => game.querySelector(sel).getBoundingClientRect().bottom - stageTop));
        const { offsetWidth: w, offsetHeight: h } = card;
        const room = boardTop - hudBottom;
        const at = [(stageWidth - w) / 2, hudBottom + (room - h) / 2, w, h];
        if (room >= h + 12 && boxes.every((b) => !b[2] || !hit(at, b))) {
          card.style.top = `${at[1]}px`;
          return;
        }
        card.classList.remove('is-above');
      }
      const top = card.offsetTop;
      const height = card.offsetHeight;
      let width = card.offsetWidth;
      let left = card.offsetLeft;
      const clear = () => boxes.every((b) => !b[2] || !hit([left, top, width, height], b));
      if (clear()) return;
      const below = boxes.filter((b) => b[2] && b[1] + b[3] > top);
      const lowest = Math.min(...below.map((b) => b[0]));
      const room = lowest - 16;   // left of whatever stands on the right
      if (room >= 240) {
        width = Math.min(width, room);
        left = clamp((stageWidth - width) / 2, 8, lowest - width - 8);
      } else {
        const rightmost = Math.max(...below.map((b) => b[0] + b[2]));
        width = Math.min(width, Math.max(240, stageWidth - rightmost - 16));
        left = clamp((stageWidth - width) / 2, rightmost + 8, stageWidth - width - 8);
      }
      card.style.width = `${width}px`;
      card.style.left = `${left}px`;
    },

    showEnd(stars) {
      const sum = stars.reduce((a, b) => a + b, 0);
      $('endLine').textContent = sum === 24 ? 'The tree is full of nuts!' : 'Michael is home.';
      $('endSum').textContent = `${sum} of ${LEVELS.length * 3} stars`;
      endNuts.forEach((n) => n.classList.remove('is-on'));
      void $('endNuts').offsetWidth;   // so that they fly again
      endNuts.forEach((n, k) => n.classList.toggle('is-on', k < sum));
      $('btnEndAgain').focus({ preventScroll: true });
    },

    announce(text) {
      clearTimeout(liveTimer);
      if (live.textContent !== text) {
        live.textContent = text;
        return;
      }
      live.textContent = '';
      liveTimer = setTimeout(() => { live.textContent = text; }, 60);
    },
  };
}

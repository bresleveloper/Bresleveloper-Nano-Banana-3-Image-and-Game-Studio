// preview.js: the Preview pane (docs/v0.2/DESIGN.md 2.3; messages of PLAN.md 3.5). For Sample 01 it holds the game in
// a frame: loading, failure, Start again, Full screen, and pause while the pane is hidden. A project of one's own has
// no game yet.
import { h, reducedMotion } from '../../image-studio/js/ui/dom.js';
import { emptyBoard, gsIcon } from './screens.js';

const SOURCE = './samples/sample-01/index.html';
const PATIENCE = 20000; // counted only while the pane is shown and the page is visible

const PAW = '<svg viewBox="0 0 64 64" width="60" height="60" fill="currentColor" aria-hidden="true" focusable="false">'
  + '<path d="M32 30.5c-8.3 0-15.6 9.3-15.6 16.2 0 4.5 3.3 7.1 7.3 7.1 3.2 0 5.2-1.9 8.3-1.9s5.1 1.9 8.3 1.9c4 0 7.3-2.6 7.3-7.1 0-6.9-7.3-16.2-15.6-16.2z"/>'
  + '<ellipse cx="13.6" cy="30.4" rx="5" ry="6.8" transform="rotate(-24 13.6 30.4)"/><ellipse cx="24.4" cy="17" rx="5.2" ry="7.4" transform="rotate(-8 24.4 17)"/>'
  + '<ellipse cx="39.6" cy="17" rx="5.2" ry="7.4" transform="rotate(8 39.6 17)"/><ellipse cx="50.4" cy="30.4" rx="5" ry="6.8" transform="rotate(24 50.4 30.4)"/></svg>';

const noGame = () => h('div', { class: 'nogame' },
  emptyBoard('nogame__board'),
  h('div', { class: 'nogame__text' },
    h('h2', { class: 'nogame__title' }, 'No game yet'),
    h('p', { class: 'nogame__line' }, 'Building from chat is not ready yet. Sample\u00a001 shows a finished game.'),
    h('a', { class: 'btn btn--primary btn--lg', href: '#/p/sample-01' }, h('span', { class: 'btn__ico', html: gsIcon('play') }), 'Play Sample 01')));

/**
 * @param {HTMLElement} host #panePreview.
 * @param {object} opts isSample; actions (the pane bar's right side); top (the top bar's slot, for under 900 px);
 *   phone (the media query for under 900 px).
 * @returns {{show: (visible: boolean) => void, destroy: () => void}} the pane.
 */
export function createPreview(host, { isSample, actions, top, phone }) {
  if (!isSample) {
    host.append(noGame());
    return { show() {}, destroy() {} };
  }

  let frame = null;
  let state = 'loading';    // 'loading' | 'ready' | 'failed'
  let saidFailed = false;   // the game itself said so: a later 'ready' is not believed
  let visible = false;
  let timer = 0;
  let leaving = 0;

  const loading = h('div', { id: 'gameLoading', class: 'game__veil', role: 'status' },
    h('span', { class: 'paw', html: PAW }),
    h('p', null, 'Opening the forest...'));
  const retry = h('button', { id: 'gameRetry', class: 'btn btn--primary btn--lg', type: 'button' }, 'Try again');
  const failed = h('div', { id: 'gameFailed', class: 'game__veil', role: 'alert', hidden: true },
    h('span', { class: 'paw paw--still', html: PAW }),
    h('p', null, 'The game could not start.'),
    retry);
  const game = h('div', { class: 'game' }, loading, failed);
  host.append(game);

  const restart = h('button', { id: 'gameRestart', class: 'iconbtn', type: 'button', 'aria-label': 'Start again', tip: 'Start again', html: gsIcon('reset') });
  const full = document.fullscreenEnabled
    ? h('button', { id: 'gameFull', class: 'iconbtn', type: 'button', 'aria-label': 'Full screen', tip: 'Full screen', html: gsIcon('full') })
    : null;

  /** Under 900 px there is no pane bar: Full screen stands in the top bar. It exists once. */
  const place = () => {
    actions.append(restart);
    if (full) (phone.matches ? top : actions).append(full);
  };

  function veil(el, on) {
    if (on) {
      el.classList.remove('is-leaving');
      el.hidden = false;
      return;
    }
    if (el.hidden) return;
    if (reducedMotion()) {
      el.hidden = true;
      return;
    }
    el.classList.add('is-leaving');
    clearTimeout(leaving);
    leaving = setTimeout(() => {
      if (el.classList.contains('is-leaving')) el.hidden = true;
    }, 240);
  }

  function arm() {
    clearTimeout(timer);
    if (state === 'loading' && visible && !document.hidden) timer = setTimeout(() => fail(false), PATIENCE);
  }

  const tell = (what) => frame?.contentWindow?.postMessage({ type: 'nb3-studio', do: what }, location.origin);

  function fail(fromGame) {
    state = 'failed';
    saidFailed = fromGame;
    clearTimeout(timer);
    loading.hidden = true;
    veil(failed, true);
  }

  function ready() {
    if (state === 'failed' && saidFailed) return;
    state = 'ready';
    clearTimeout(timer);
    failed.hidden = true;
    veil(loading, false);
    if (!visible) tell('pause'); // a pause sent before the game listened is lost
  }

  /** A new frame each time: an error page cannot be reloaded, and a new src on a living one can add a step to Back. */
  function load() {
    const next = document.createElement('iframe');
    next.id = 'gameFrame';
    next.title = 'Nuts for Michael, the game';
    next.setAttribute('allow', 'fullscreen; autoplay');
    next.src = SOURCE;
    state = 'loading';
    saidFailed = false;
    failed.hidden = true;
    veil(loading, true);
    if (frame) frame.replaceWith(next);
    else game.prepend(next);
    frame = next;
    arm();
  }

  const onMessage = (e) => {
    if (!frame || e.source !== frame.contentWindow || e.origin !== location.origin) return;
    const data = e.data;
    if (!data || data.type !== 'nb3-game') return;
    if (data.state === 'ready') ready();
    else if (data.state === 'failed') fail(true);
  };

  window.addEventListener('message', onMessage);
  document.addEventListener('visibilitychange', arm);
  phone.addEventListener('change', place);
  retry.addEventListener('click', load);
  restart.addEventListener('click', load);
  full?.addEventListener('click', () => {
    frame?.requestFullscreen?.().then(() => frame.focus(), () => {});
  });
  place();

  return {
    show(on) {
      if (on === visible) return;
      visible = on;
      restart.hidden = !on;
      if (full) full.hidden = !on;
      if (on && !frame) load();
      else {
        tell(on ? 'resume' : 'pause');
        arm();
      }
    },
    destroy() {
      clearTimeout(timer);
      clearTimeout(leaving);
      window.removeEventListener('message', onMessage);
      document.removeEventListener('visibilitychange', arm);
      phone.removeEventListener('change', place);
      restart.remove();
      full?.remove(); // it may be in the top bar, which stays
    },
  };
}

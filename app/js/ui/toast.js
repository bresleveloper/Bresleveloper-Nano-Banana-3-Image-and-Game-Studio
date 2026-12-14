// toast.js — float pills at the top centre of the stage (DESIGN.md §4 "Toast").
import { h, onPress, reducedMotion } from './dom.js';
import { icon } from './icons.js';

const MAX_VISIBLE = 3;
const TIMES = { info: 4000, ok: 4000, error: 8000 };

/**
 * Creates the toast function for a container.
 * @param {HTMLElement} container the #toasts element.
 * @returns {(message: string, opts?: {kind?: 'info'|'ok'|'error', action?: {label: string, run: Function}}) => {dismiss: Function}}
 *   toast(message, { kind, action }): shows a pill (4 s, errors 8 s with a close button, at most 3 at once).
 */
export function createToast(container) {
  container.setAttribute('aria-live', 'polite');
  const live = [];

  function remove(entry) {
    const i = live.indexOf(entry);
    if (i < 0) return;
    live.splice(i, 1);
    clearTimeout(entry.timer);
    if (reducedMotion()) {
      entry.el.remove();
      return;
    }
    entry.el.classList.add('is-leaving');
    setTimeout(() => entry.el.remove(), 140);
  }

  function arm(entry) {
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => remove(entry), entry.ms);
  }

  return function toast(message, { kind = 'info', action } = {}) {
    const k = TIMES[kind] ? kind : 'info';
    const entry = { ms: TIMES[k], timer: 0, el: null };
    const parts = [
      h('span', { class: 'toast__dot', 'aria-hidden': 'true' }),
      h('span', { class: 'toast__msg' }, String(message)),
    ];
    if (action && action.label) {
      const btn = h('button', { class: 'toast__action', type: 'button' }, action.label);
      onPress(btn, () => {
        remove(entry);
        if (typeof action.run === 'function') action.run();
      });
      parts.push(btn);
    }
    if (k === 'error') {
      const close = h('button', { class: 'toast__close', type: 'button', 'aria-label': 'Close', html: icon('close') });
      onPress(close, () => remove(entry));
      parts.push(close);
    }
    entry.el = h('div', { class: 'toast toast--' + k, role: k === 'error' ? 'alert' : 'status' }, parts);
    entry.el.addEventListener('pointerenter', () => clearTimeout(entry.timer));
    entry.el.addEventListener('pointerleave', () => arm(entry));
    live.push(entry);
    container.append(entry.el);
    while (live.length > MAX_VISIBLE) {
      const old = live[0];
      live.shift();
      clearTimeout(old.timer);
      old.el.remove();
    }
    arm(entry);
    return { dismiss: () => remove(entry) };
  };
}

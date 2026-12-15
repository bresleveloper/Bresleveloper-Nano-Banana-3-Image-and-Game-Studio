// widgets.js — the small controls that more than one panel uses: segmented control, switch, key cap.
import { h, setDisabled, isDisabled } from './dom.js';

/**
 * Creates a segmented control (a radio group drawn as one track).
 * @param {object} opts
 * @param {{value: string, label: string, html?: string, tip?: string}[]} opts.items the choices; `html` is trusted markup shown before the label.
 * @param {string} opts.value the selected value.
 * @param {string} opts.ariaLabel accessible name of the group.
 * @param {string} [opts.className] extra classes on the track.
 * @param {(value: string) => void} [opts.onChange] fires when the user picks another item.
 * @returns {{el: HTMLElement, set: (v: string) => void, get: () => string, setDisabled: (b: boolean) => void}} the control.
 */
export function createSeg({ items, value, ariaLabel, className = '', onChange }) {
  let current = value;
  const buttons = new Map();
  const el = h('div', { class: ('seg ' + className).trim(), role: 'radiogroup', 'aria-label': ariaLabel });

  function paint() {
    for (const [v, b] of buttons) {
      const on = v === current;
      b.setAttribute('aria-checked', on ? 'true' : 'false');
      b.tabIndex = on ? 0 : -1;
    }
    if (![...buttons.keys()].includes(current) && buttons.size) [...buttons.values()][0].tabIndex = 0;
  }

  function choose(v, focus) {
    if (isDisabled(el) || v === current) return;
    current = v;
    paint();
    if (focus) buttons.get(v).focus();
    if (onChange) onChange(v);
  }

  for (const it of items) {
    const b = h('button', {
      class: 'seg__item', type: 'button', role: 'radio', 'aria-checked': 'false', tip: it.tip,
    }, it.html ? h('span', { class: 'seg__ico', html: it.html, 'aria-hidden': 'true' }) : null, it.label);
    b.addEventListener('click', () => choose(it.value, false));
    buttons.set(it.value, b);
    el.append(b);
  }
  el.addEventListener('keydown', (e) => {
    const keys = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
    if (!(e.key in keys) || isDisabled(el)) return;
    e.preventDefault();
    e.stopPropagation();
    const order = items.map((i) => i.value);
    const at = order.indexOf(current);
    choose(order[(at + keys[e.key] + order.length) % order.length], true);
  });
  paint();

  return {
    el,
    /** Selects an item from outside (no onChange). */
    set(v) {
      current = v;
      paint();
    },
    /** @returns {string} the selected value. */
    get() {
      return current;
    },
    /** Disables or enables every item. */
    setDisabled(on) {
      setDisabled(el, on);
    },
  };
}

/**
 * Creates a switch (30×18, yellow when on).
 * @param {object} opts
 * @param {boolean} [opts.checked=false] first state.
 * @param {string} opts.ariaLabel accessible name.
 * @param {(on: boolean) => void} [opts.onChange] fires when the user flips it.
 * @returns {{el: HTMLElement, set: (on: boolean) => void}} the switch.
 */
export function createSwitch({ checked = false, ariaLabel, onChange }) {
  const el = h('button', {
    class: 'switch', type: 'button', role: 'switch', 'aria-checked': checked, 'aria-label': ariaLabel,
  }, h('span', { class: 'switch__knob', 'aria-hidden': 'true' }));
  el.addEventListener('click', () => {
    const on = el.getAttribute('aria-checked') !== 'true';
    el.setAttribute('aria-checked', String(on));
    if (onChange) onChange(on);
  });
  return {
    el,
    /** Sets the state from outside (no onChange). */
    set(on) {
      el.setAttribute('aria-checked', String(Boolean(on)));
    },
  };
}

/**
 * A key cap for the shortcuts list.
 * @param {string} text the key name as it is written on the cap.
 * @returns {HTMLElement} a <kbd>.
 */
export function kbd(text) {
  return h('kbd', { class: 'kbd' }, text);
}

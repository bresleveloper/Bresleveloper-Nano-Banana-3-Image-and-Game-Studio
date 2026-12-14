// kit.js — small builders the dialogs share: spinner, status and error lines, fields, buttons, shape glyphs.
import { h, onPress } from './dom.js';
import { icon } from './icons.js';

/** @returns {HTMLElement} a 14 px spinning ring (still when the user asked for less motion). */
export function spinner() {
  return h('span', { class: 'spin', 'aria-hidden': 'true' });
}

/**
 * @param {string} text what is going on ("Generating the picture…").
 * @returns {HTMLElement} a status line with a spinner.
 */
export function statusLine(text) {
  return h('p', { class: 'status', role: 'status' }, spinner(), h('span', null, text));
}

/**
 * @param {string} text a sentence for the user.
 * @returns {HTMLElement} an inline error with a warning icon.
 */
export function errorLine(text) {
  return h('p', { class: 'msg msg--error', role: 'alert' },
    h('span', { class: 'msg__ico', html: icon('warning'), 'aria-hidden': 'true' }), h('span', null, text));
}

/**
 * A labelled form row.
 * @param {string} label the label text.
 * @param {Node} control the control.
 * @param {{forId?: string}} [opts] the id of the control, to make the label a real <label>.
 * @returns {HTMLElement} the row.
 */
export function field(label, control, { forId } = {}) {
  const l = forId ? h('label', { class: 'field__label', for: forId }, label) : h('span', { class: 'field__label' }, label);
  return h('div', { class: 'field' }, l, control);
}

/**
 * A button.
 * @param {string} label the text.
 * @param {object} [opts]
 * @param {'primary'|'ghost'} [opts.kind] the look.
 * @param {string} [opts.act] a data-act name (the harness uses it to find the button).
 * @param {Function} [opts.onClick] click handler (ignored while the button is disabled).
 * @returns {HTMLButtonElement} the button.
 */
export function button(label, { kind, act, onClick } = {}) {
  const cls = 'btn' + (kind === 'primary' ? ' btn--primary' : kind === 'ghost' ? ' btn--ghost' : '');
  const b = h('button', { class: cls, type: 'button', 'data-act': act }, label);
  if (onClick) onPress(b, onClick);
  return b;
}

/**
 * A small outline of a picture shape, for the Shape control.
 * @param {number} w ratio width.
 * @param {number} hgt ratio height.
 * @returns {string} SVG markup, 16×16.
 */
export function shapeGlyph(w, hgt) {
  const long = 13;
  const k = long / Math.max(w, hgt);
  const rw = Math.round(w * k * 2) / 2;
  const rh = Math.round(hgt * k * 2) / 2;
  const x = (16 - rw) / 2;
  const y = (16 - rh) / 2;
  return '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">'
    + '<rect x="' + x + '" y="' + y + '" width="' + rw + '" height="' + rh + '" rx="2"/></svg>';
}

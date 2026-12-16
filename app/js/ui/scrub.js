// scrub.js — the numeric field used everywhere (DESIGN.md §4 "Scrub field").
// Drag sideways to scrub (4 px threshold, 1 step per px, Shift ×10, Alt ×0.1), click to type,
// Enter commits, Esc cancels, ↑ ↓ step, double-click the label to reset.
import { h, roundTo, setDisabled, isDisabled } from './dom.js';
import { hideTip } from './tips.js';

const THRESHOLD = 4;
const MINUS = '−';

/**
 * Creates a scrub field.
 * @param {object} opts
 * @param {string} [opts.label] short label on the left (an axis letter, "W", "Depth").
 * @param {string} [opts.unit] unit after the value ("px", "°", "%").
 * @param {number} [opts.value=0] first value.
 * @param {number} [opts.min] lowest value (ignored when `wrap` is set).
 * @param {number} [opts.max] highest value (ignored when `wrap` is set).
 * @param {number} [opts.step=1] change per pixel dragged and per arrow press.
 * @param {number} [opts.decimals=0] decimals shown.
 * @param {boolean} [opts.whole=false] always show a whole number, however the value is held: a typed decimal is kept
 *   but shown rounded, and the fine step (Alt) is off. For fields like the dock's percent.
 * @param {boolean|number} [opts.wrap] true wraps into −180…180; a number wraps into ±that.
 * @param {string} [opts.color] CSS colour for the label (axis colours).
 * @param {number} [opts.reset] value a double-click on the label returns to.
 * @param {string} [opts.ariaLabel] accessible name (defaults to the label).
 * @param {boolean} [opts.fill] draw a quiet bar behind the value from min to max.
 * @param {(v: number) => void} [opts.onInput] fires live while scrubbing or stepping, and once for an accepted typed value.
 * @param {(v: number) => void} [opts.onChange] fires once when a gesture or an edit ends (after the last onInput).
 * @returns {{el: HTMLElement, set: (v: number) => void, get: () => number, setDisabled: (b: boolean) => void}} the field.
 */
export function createScrub({
  label = '', unit = '', value = 0, min, max, step = 1, decimals = 0, whole = false, wrap = false,
  color, reset, ariaLabel, fill = false, onInput, onChange,
} = {}) {
  const half = wrap === true ? 180 : Number(wrap) || 0;
  const hasRange = Number.isFinite(min) && Number.isFinite(max);
  let current = 0;
  let editing = false;
  let dragging = false;
  let pointerId = null;
  let raw = 0;
  let startX = 0;
  let lastX = 0;
  let startValue = 0;
  let dirty = false;
  let labelTimer = 0;
  let viaKeyboard = false;

  function norm(v) {
    if (!Number.isFinite(v)) return current; // never store NaN or Infinity
    if (half) {
      const span = half * 2;
      const w = ((((v + half) % span) + span) % span) - half;
      return w === -half ? half : w;
    }
    let r = v;
    if (Number.isFinite(min)) r = Math.max(min, r);
    if (Number.isFinite(max)) r = Math.min(max, r);
    return r;
  }

  function fmt(v) {
    if (whole) return String(Math.round(v) || 0).replace('-', MINUS);
    const base = roundTo(v, decimals);
    const exact = Math.abs(v - base) < 1e-9;
    const shown = exact ? base : roundTo(v, decimals + 1);
    return shown.toFixed(exact ? decimals : decimals + 1).replace('-', MINUS);
  }

  function plain(v) {
    if (whole) return String(Math.round(v) || 0);
    return String(roundTo(v, decimals + 1));
  }

  /** The Alt multiplier: a tenth, except in a whole-number field, where a tenth could never be seen. */
  const ALT = whole ? 1 : 0.1;

  const labelEl = label ? h('span', { class: 'scrub__label' }, label) : null;
  const valueEl = h('span', { class: 'scrub__value' });
  const unitEl = unit ? h('span', { class: 'scrub__unit', 'data-unit': unit }, unit) : null;
  const fillEl = fill && hasRange ? h('span', { class: 'scrub__fill', 'aria-hidden': 'true' }) : null;
  const input = h('input', {
    class: 'scrub__input', type: 'text', inputmode: 'decimal', autocomplete: 'off', spellcheck: 'false',
    'aria-label': ariaLabel || label,
  });
  const el = h('div', {
    class: 'scrub' + (label ? '' : ' scrub--bare'), role: 'spinbutton', tabindex: '0', 'aria-label': ariaLabel || label,
    'aria-valuemin': hasRange ? String(min) : null, 'aria-valuemax': hasRange ? String(max) : null,
  }, fillEl, labelEl, valueEl, unitEl);
  if (color) el.style.setProperty('--scrub-label', color);

  function render() {
    valueEl.textContent = fmt(current);
    el.setAttribute('aria-valuenow', whole ? plain(current) : String(roundTo(current, decimals + 1)));
    el.setAttribute('aria-valuetext', fmt(current) + unit);
    if (fillEl) fillEl.style.width = ((current - min) / (max - min)) * 100 + '%';
  }

  function stepBy(dir, mult) {
    const fine = mult < 1 ? 1 : 0;
    const next = norm(roundTo(current + dir * step * mult, decimals + fine));
    if (next === current) return;
    current = next;
    render();
    if (onInput) onInput(current);
    if (onChange) onChange(current);
  }

  function parse(text) {
    const s = String(text).trim().replace(/−/g, '-').replace(',', '.');
    const m = s.match(/^[+-]?(\d+\.?\d*|\.\d+)/);
    const n = m ? Number(m[0]) : NaN;
    return Number.isFinite(n) ? n : null; // a digit string too long for a number is not a number (QA-A F1, F2)
  }

  function startEdit(initial) {
    if (editing || isDisabled(el)) return;
    editing = true;
    startValue = current;
    dirty = initial !== undefined;
    el.classList.add('is-editing');
    input.value = initial !== undefined ? initial : plain(current);
    el.append(input);
    input.focus({ preventScroll: true });
    if (initial === undefined) input.select();
    else input.setSelectionRange(input.value.length, input.value.length);
  }

  function endEdit(commit) {
    if (!editing) return;
    editing = false;
    el.classList.remove('is-editing');
    const text = input.value;
    input.remove();
    // A whole-number field shows less than it holds: an edit nobody typed in must not round the held value.
    if (commit && (dirty || !whole)) {
      const parsed = parse(text);
      if (parsed !== null) {
        const next = norm(roundTo(parsed, decimals + 1));
        if (next !== startValue) {
          current = next;
          render();
          // A typed value is a whole gesture in one go: callers that only listen live (the dock's percent) get it too.
          if (onInput) onInput(current);
          if (onChange) onChange(current);
        }
      }
    }
    render();
    if (viaKeyboard) el.focus({ preventScroll: true });
    else el.blur();
  }

  function finishDrag(commit) {
    if (pointerId === null) return;
    try { el.releasePointerCapture(pointerId); } catch { /* synthetic pointers have no capture */ }
    pointerId = null;
    el.classList.remove('is-scrubbing');
    const was = dragging;
    dragging = false;
    if (was && commit && onChange) onChange(current);
    if (was) el.blur();
  }

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || isDisabled(el)) return;
    if (editing) {
      if (e.target === input) return;
      endEdit(true);
    }
    viaKeyboard = false;
    pointerId = e.pointerId;
    startX = e.clientX;
    lastX = e.clientX;
    raw = current;
    dragging = false;
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers have no capture */ }
  });

  el.addEventListener('pointermove', (e) => {
    if (pointerId === null || e.pointerId !== pointerId) return;
    if (!dragging) {
      if (Math.abs(e.clientX - startX) < THRESHOLD) return;
      dragging = true;
      lastX = e.clientX;
      el.classList.add('is-scrubbing');
      hideTip();
    }
    const d = e.clientX - lastX;
    lastX = e.clientX;
    const mult = e.shiftKey ? 10 : e.altKey ? ALT : 1;
    raw += d * step * mult;
    if (!half) raw = norm(raw);
    const next = norm(roundTo(raw, decimals + (mult < 1 ? 1 : 0)));
    if (next === current) return;
    current = next;
    render();
    if (onInput) onInput(current);
  });

  el.addEventListener('pointerup', (e) => {
    if (pointerId === null || e.pointerId !== pointerId) return;
    if (dragging) {
      finishDrag(true);
      return;
    }
    finishDrag(false);
    el.focus({ preventScroll: true });
    if (onLabel(e) && reset !== undefined) {
      clearTimeout(labelTimer);
      labelTimer = setTimeout(() => startEdit(), 260);
    } else {
      startEdit();
    }
  });

  el.addEventListener('pointercancel', () => finishDrag(true));

  // The press captured the pointer on `el`, so the browser aims pointerup and click events at `el`, not at the label
  // under the finger: the label is found by where the pointer is.
  function onLabel(e) {
    if (!labelEl) return false;
    const r = labelEl.getBoundingClientRect();
    return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  }

  if (labelEl) {
    el.addEventListener('dblclick', (e) => {
      if (!onLabel(e)) return;
      clearTimeout(labelTimer);
      if (editing) endEdit(false);
      if (reset === undefined || isDisabled(el)) return;
      const next = norm(reset);
      if (next === current) return;
      current = next;
      render();
      if (onInput) onInput(current);
      if (onChange) onChange(current);
    });
  }

  el.addEventListener('keydown', (e) => {
    if (editing || isDisabled(el) || e.ctrlKey || e.metaKey) return;
    const mult = e.shiftKey ? 10 : e.altKey ? ALT : 1;
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'PageUp' || e.key === 'PageDown') {
      e.preventDefault();
      e.stopPropagation();
      const big = e.key.startsWith('Page') ? 10 : 1;
      stepBy(e.key === 'ArrowUp' || e.key === 'PageUp' ? 1 : -1, mult * big);
    } else if (e.key === 'Enter' || e.key === 'F2') {
      e.preventDefault();
      e.stopPropagation();
      viaKeyboard = true;
      startEdit();
    } else if (/^[0-9.+-]$/.test(e.key) && !e.altKey) {
      e.preventDefault();
      e.stopPropagation();
      viaKeyboard = true;
      startEdit(e.key);
    } else if (e.key === 'Home' && hasRange) {
      e.preventDefault();
      e.stopPropagation();
      stepBy(-1, (current - min) / step);
    } else if (e.key === 'End' && hasRange) {
      e.preventDefault();
      e.stopPropagation();
      stepBy(1, (max - current) / step);
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      el.blur();
    }
  });

  input.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Enter') {
      e.preventDefault();
      endEdit(true);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      endEdit(false);
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      const parsed = parse(input.value);
      const base = parsed === null ? current : parsed;
      const mult = e.shiftKey ? 10 : e.altKey ? ALT : 1;
      const next = norm(roundTo(base + (e.key === 'ArrowUp' ? 1 : -1) * step * mult, decimals + (mult < 1 ? 1 : 0)));
      input.value = plain(next);
      dirty = true;
      input.select();
    }
  });
  input.addEventListener('input', () => { dirty = true; });
  input.addEventListener('blur', () => endEdit(true));

  current = norm(Number(value) || 0);
  render();

  return {
    el,
    /** Sets the shown value from outside; ignored while the user is dragging or typing in it. */
    set(v) {
      if (dragging || editing) return;
      const n = Number(v);
      if (!Number.isFinite(n)) return;
      current = norm(n);
      render();
    },
    /** @returns {number} the value now shown. */
    get() {
      return current;
    },
    /** Disables or enables the field. */
    setDisabled(on) {
      if (on && editing) endEdit(false);
      setDisabled(el, on);
      el.tabIndex = on ? -1 : 0;
    },
  };
}

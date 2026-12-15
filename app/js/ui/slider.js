// slider.js — the slider used for Stretch (bold, yellow, ticked) and for the Lens in the options (quiet).
// Both are role="slider" with keyboard support (← → step, Shift ×10, Home/End) — DESIGN.md §4 "Stretch slider".
import { h, clamp, roundTo, setDisabled, isDisabled } from './dom.js';

/**
 * Creates a slider.
 * @param {object} opts
 * @param {number} [opts.min=0] lowest value.
 * @param {number} [opts.max=100] highest value.
 * @param {number} [opts.step=1] keyboard step; Shift multiplies it by 10.
 * @param {number} [opts.value=0] first value.
 * @param {'stretch'|'quiet'} [opts.variant='quiet'] 'stretch' = the bold yellow one with ticks.
 * @param {number} [opts.ticks=0] number of tick marks (the stretch slider has 11).
 * @param {number} [opts.mark] a value (in min..max units) whose tick is taller and brighter: the quiet line between two phases of the move.
 * @param {string} opts.ariaLabel accessible name.
 * @param {(v: number) => string} [opts.valueText] text for aria-valuetext.
 * @param {(v: number) => void} [opts.onInput] fires live while dragging or on every key press.
 * @param {(v: number) => void} [opts.onChange] fires when a drag ends, and after each key press.
 * @returns {{el: HTMLElement, set: (v: number) => void, get: () => number, setDisabled: (b: boolean) => void}} the slider.
 */
export function createSlider({
  min = 0, max = 100, step = 1, value = 0, variant = 'quiet', ticks = 0, mark, ariaLabel, valueText, onInput, onChange,
} = {}) {
  const inset = variant === 'stretch' ? 10 : 8;
  let current = clamp(value, min, max);
  let dragging = false;
  let pointerId = null;

  // Every tick is a fraction of the track; the marked one is among them (or is added when no tick falls there).
  const fractions = [];
  for (let i = 0; i < ticks; i += 1) fractions.push(ticks > 1 ? i / (ticks - 1) : 0);
  const markAt = Number.isFinite(mark) ? (mark - min) / (max - min) : null;
  const isMark = (f) => markAt !== null && Math.abs(f - markAt) < 1e-6;
  if (markAt !== null && !fractions.some(isMark)) fractions.push(markAt);
  const tickEls = fractions.map((f) => h('i', { class: isMark(f) ? 'is-mark' : null, style: { '--i': String(f) } }));
  const el = h('div', {
    class: 'slider slider--' + variant, role: 'slider', tabindex: '0', 'aria-label': ariaLabel,
    'aria-valuemin': String(min), 'aria-valuemax': String(max), style: { '--inset': inset + 'px' },
  },
  h('div', { class: 'slider__track' }, h('div', { class: 'slider__fill' })),
  tickEls.length ? h('div', { class: 'slider__ticks', 'aria-hidden': 'true' }, tickEls) : null,
  h('div', { class: 'slider__thumb' }));

  function render() {
    el.style.setProperty('--p', String((current - min) / (max - min)));
    el.setAttribute('aria-valuenow', String(roundTo(current, 2)));
    el.setAttribute('aria-valuetext', valueText ? valueText(current) : String(roundTo(current, 2)));
  }

  function quantize(v) {
    const q = Math.round((v - min) / step) * step + min;
    return clamp(roundTo(q, 4), min, max);
  }

  function fromPointer(e) {
    const r = el.getBoundingClientRect();
    const span = Math.max(1, r.width - inset * 2);
    const frac = clamp((e.clientX - r.left - inset) / span, 0, 1);
    return quantize(min + frac * (max - min));
  }

  function apply(v) {
    if (v === current) return;
    current = v;
    render();
    if (onInput) onInput(current);
  }

  el.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || isDisabled(el)) return;
    dragging = true;
    pointerId = e.pointerId;
    el.classList.add('is-dragging');
    try { el.setPointerCapture(e.pointerId); } catch { /* synthetic pointers have no capture */ }
    apply(fromPointer(e));
    el.focus({ preventScroll: true });
    e.preventDefault();
  });
  el.addEventListener('pointermove', (e) => {
    if (!dragging || e.pointerId !== pointerId) return;
    apply(fromPointer(e));
  });
  function end(e) {
    if (!dragging || (e && e.pointerId !== pointerId)) return;
    dragging = false;
    try { el.releasePointerCapture(pointerId); } catch { /* synthetic pointers have no capture */ }
    pointerId = null;
    el.classList.remove('is-dragging');
    if (onChange) onChange(current);
  }
  el.addEventListener('pointerup', end);
  el.addEventListener('pointercancel', end);

  el.addEventListener('keydown', (e) => {
    if (isDisabled(el) || e.ctrlKey || e.metaKey || e.altKey) return;
    const big = e.shiftKey ? 10 : 1;
    let next = null;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = current - step * big;
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = current + step * big;
    else if (e.key === 'PageDown') next = current - step * 10;
    else if (e.key === 'PageUp') next = current + step * 10;
    else if (e.key === 'Home') next = min;
    else if (e.key === 'End') next = max;
    if (next === null) return;
    e.preventDefault();
    e.stopPropagation();
    apply(quantize(next));
    if (onChange) onChange(current);
  });

  render();

  return {
    el,
    /** Sets the value from outside; ignored while the user drags. */
    set(v) {
      if (dragging || !Number.isFinite(v)) return;
      current = clamp(v, min, max);
      render();
    },
    /** @returns {number} the value now shown. */
    get() {
      return current;
    },
    /** Disables or enables the slider. */
    setDisabled(on) {
      setDisabled(el, on);
      el.tabIndex = on ? -1 : 0;
    },
  };
}

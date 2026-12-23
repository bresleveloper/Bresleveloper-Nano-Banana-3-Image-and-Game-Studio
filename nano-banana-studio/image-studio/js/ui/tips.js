// tips.js — one tooltip for every [data-tip] element (DESIGN.md §4 "Tooltip").
// 400 ms hover delay, below by default, data-tip-side="right" on the tool rail.

const DELAY = 400;
const WARM_DELAY = 90;
const WARM_WINDOW = 500;
const GAP = 8;
const MARGIN = 8;

let tipEl = null;
let host = null;
let target = null;
let timer = 0;
let watch = 0;
let hiddenAt = 0;

/** Hides the tooltip at once and cancels a pending one. */
export function hideTip() {
  clearTimeout(timer);
  clearInterval(watch);
  timer = 0;
  watch = 0;
  if (tipEl && tipEl.classList.contains('is-on')) {
    tipEl.classList.remove('is-on');
    hiddenAt = performance.now();
  }
  target = null;
}

function place(el, side) {
  const a = el.getBoundingClientRect();
  tipEl.style.left = '0px';
  tipEl.style.top = '0px';
  const w = tipEl.offsetWidth;
  const hgt = tipEl.offsetHeight;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  let s = side;
  if (s === 'bottom' && a.bottom + GAP + hgt > vh - MARGIN) s = 'top';
  else if (s === 'top' && a.top - GAP - hgt < MARGIN) s = 'bottom';
  else if (s === 'right' && a.right + GAP + w > vw - MARGIN) s = 'left';
  else if (s === 'left' && a.left - GAP - w < MARGIN) s = 'right';
  let x;
  let y;
  if (s === 'right' || s === 'left') {
    x = s === 'right' ? a.right + GAP : a.left - GAP - w;
    y = a.top + a.height / 2 - hgt / 2;
  } else {
    x = a.left + a.width / 2 - w / 2;
    y = s === 'bottom' ? a.bottom + GAP : a.top - GAP - hgt;
  }
  x = Math.min(Math.max(MARGIN, x), Math.max(MARGIN, vw - w - MARGIN));
  y = Math.min(Math.max(MARGIN, y), Math.max(MARGIN, vh - hgt - MARGIN));
  tipEl.style.left = Math.round(x) + 'px';
  tipEl.style.top = Math.round(y) + 'px';
}

function show(el) {
  const text = el.dataset.tip;
  if (!text || !el.isConnected) return;
  tipEl.textContent = text;
  host.append(tipEl);
  place(el, el.dataset.tipSide || 'bottom');
  tipEl.classList.add('is-on');
  clearInterval(watch);
  watch = setInterval(() => {
    if (!target || !target.isConnected) hideTip();
  }, 250);
}

function schedule(el, immediate) {
  clearTimeout(timer);
  const warm = performance.now() - hiddenAt < WARM_WINDOW;
  const wait = immediate ? 0 : warm ? WARM_DELAY : DELAY;
  timer = setTimeout(() => {
    if (target === el) show(el);
  }, wait);
}

function enter(el, immediate = false) {
  if (el === target) return;
  hideTip();
  if (!el) return;
  target = el;
  schedule(el, immediate);
}

/**
 * Starts the tooltip system: any element with a data-tip attribute shows it on hover or keyboard focus.
 * Call once. Safe to call again (it does nothing the second time).
 * @param {{host?: HTMLElement}} [opts] where the tooltip element lives (default #popRoot, else body).
 */
export function initTips({ host: hostEl } = {}) {
  if (tipEl) return;
  host = hostEl || document.getElementById('popRoot') || document.body;
  tipEl = document.createElement('div');
  tipEl.className = 'tip';
  tipEl.setAttribute('role', 'tooltip');
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    enter(e.target.closest ? e.target.closest('[data-tip]') : null);
  });
  document.addEventListener('pointerout', (e) => {
    if (!e.relatedTarget) hideTip();
  });
  document.addEventListener('pointerdown', hideTip, true);
  document.addEventListener('keydown', hideTip, true);
  document.addEventListener('wheel', hideTip, { capture: true, passive: true });
  document.addEventListener('scroll', hideTip, true);
  window.addEventListener('blur', hideTip);
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest ? e.target.closest('[data-tip]') : null;
    if (el && el.matches(':focus-visible')) enter(el, true);
  });
  document.addEventListener('focusout', hideTip);
}

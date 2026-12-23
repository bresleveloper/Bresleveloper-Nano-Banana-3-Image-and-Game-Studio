// menus.js — the one popover/menu primitive (DESIGN.md §4 "Menu / popover").
// Closes on outside click, Esc or choosing; arrow keys move; always placed inside the window.
import { h, focusables, isDisabled, onPress, uniq } from './dom.js';
import { icon } from './icons.js';
import { hideTip } from './tips.js';

const MARGIN = 8;
let current = null;

function root() {
  return document.getElementById('popRoot') || document.body;
}

/**
 * Closes the open popover or menu, if any.
 * @param {string} [reason='api'] 'escape' and 'select' hand focus back to the anchor.
 */
export function closePopover(reason = 'api') {
  if (current) current.close(reason);
}

/**
 * @param {Element} [anchor] an element.
 * @returns {boolean} true when a popover is open (and, with an anchor, was opened from that element).
 */
export function isPopoverOpen(anchor) {
  if (!current) return false;
  return anchor ? current.anchor === anchor : true;
}

function position(pop, anchor, point, placement, offset) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  pop.style.left = '0px';
  pop.style.top = '0px';
  pop.style.maxHeight = vh - MARGIN * 2 + 'px';
  const w = pop.offsetWidth;
  const hgt = pop.offsetHeight;
  let x;
  let y;
  let side = 'bottom';
  if (point) {
    x = point.x;
    y = point.y;
    if (x + w > vw - MARGIN) x = point.x - w;
    if (y + hgt > vh - MARGIN) y = point.y - hgt;
  } else {
    const a = anchor.getBoundingClientRect();
    const [want, align = 'start'] = placement.split('-');
    side = want;
    y = side === 'bottom' ? a.bottom + offset : a.top - offset - hgt;
    if (side === 'bottom' && y + hgt > vh - MARGIN && a.top - offset - hgt >= MARGIN) {
      side = 'top';
      y = a.top - offset - hgt;
    } else if (side === 'top' && y < MARGIN && a.bottom + offset + hgt <= vh - MARGIN) {
      side = 'bottom';
      y = a.bottom + offset;
    }
    if (align === 'end') x = a.right - w;
    else if (align === 'center') x = a.left + a.width / 2 - w / 2;
    else x = a.left;
  }
  x = Math.min(Math.max(MARGIN, x), Math.max(MARGIN, vw - w - MARGIN));
  y = Math.min(Math.max(MARGIN, y), Math.max(MARGIN, vh - hgt - MARGIN));
  pop.style.left = Math.round(x) + 'px';
  pop.style.top = Math.round(y) + 'px';
  pop.dataset.side = side;
}

function menuItems(pop) {
  return [...pop.querySelectorAll('.menu__item')].filter((b) => !isDisabled(b));
}

function menuKeys(pop, e) {
  const items = menuItems(pop);
  if (!items.length) return;
  const at = items.indexOf(document.activeElement);
  let to = null;
  if (e.key === 'ArrowDown') to = items[(at + 1) % items.length];
  else if (e.key === 'ArrowUp') to = items[(at <= 0 ? items.length : at) - 1];
  else if (e.key === 'Home') to = items[0];
  else if (e.key === 'End') to = items[items.length - 1];
  if (!to) return;
  e.preventDefault();
  to.focus({ preventScroll: true });
}

/**
 * Builds the rows of a menu. Each item is one of:
 * `{ label, shortcut?, icon?, checked?, disabled?, tip?, danger?, onSelect }`, `{ separator: true }`, `{ heading: 'Text' }`.
 * @param {object[]} items the rows.
 * @param {(reason: string) => void} close closes the popover that holds them.
 * @param {{plain?: boolean}} [opts] `plain: true` marks the rows as buttons (for a popover that is not a menu).
 * @returns {HTMLElement[]} the row elements.
 */
export function renderItems(items, close, { plain = false } = {}) {
  const lead = items.some((i) => i.icon || i.checked !== undefined);
  return items.map((it) => {
    if (it.separator) return h('div', { class: 'menu__sep', role: 'separator' });
    if (it.heading) return h('div', { class: 'menu__heading', role: 'presentation' }, it.heading);
    const check = it.checked !== undefined;
    const b = h('button', {
      class: 'menu__item' + (it.danger ? ' menu__item--danger' : ''), type: 'button', tabindex: '-1',
      role: plain ? 'button' : check ? 'menuitemcheckbox' : 'menuitem',
      'aria-checked': check && !plain ? Boolean(it.checked) : null, 'aria-pressed': check && plain ? Boolean(it.checked) : null,
      tip: it.tip,
    },
    lead ? h('span', { class: 'menu__lead', 'aria-hidden': 'true', html: it.icon ? icon(it.icon) : it.checked ? icon('check') : '' }) : null,
    h('span', { class: 'menu__label' }, it.label),
    it.shortcut ? h('span', { class: 'menu__shortcut' }, it.shortcut) : null);
    if (it.disabled) b.setAttribute('aria-disabled', 'true');
    if (it.disabled) b.classList.add('is-disabled');
    onPress(b, () => {
      close('select');
      if (typeof it.onSelect === 'function') it.onSelect();
    });
    b.addEventListener('pointermove', () => {
      if (document.activeElement !== b && !isDisabled(b)) b.focus({ preventScroll: true });
    });
    return b;
  });
}

/**
 * Opens a popover next to an element (or at a point) and returns a handle.
 * Only one popover is open at a time; opening another closes the first.
 * @param {object} opts
 * @param {HTMLElement} [opts.anchor] the element it hangs from (gets aria-expanded and .is-open).
 * @param {{x: number, y: number}} [opts.point] a screen point instead of an anchor (context menus).
 * @param {string} [opts.placement='bottom-start'] 'bottom'|'top' + '-start'|'-end'|'-center'; flips when there is no room.
 * @param {Node|Node[]|((close: Function) => Node|Node[])} opts.content what goes inside.
 * @param {string} [opts.className] extra classes.
 * @param {string} [opts.label] accessible name.
 * @param {boolean} [opts.menu=false] true for a list of menu items: role menu, arrow keys move, Enter chooses, Tab closes.
 * @param {boolean} [opts.arrows=menu] arrow keys move between `.menu__item` rows (for a popover that mixes rows and controls).
 * @param {number} [opts.offset=6] gap from the anchor in px.
 * @param {(reason: string) => void} [opts.onClose] called after it closes.
 * @returns {{el: HTMLElement, close: (reason?: string) => void}} the handle.
 */
export function openPopover({
  anchor, point, placement = 'bottom-start', content, className = '', label, menu = false, arrows = menu, offset = 6, onClose,
}) {
  closePopover('replace');
  hideTip();
  const pop = h('div', {
    class: ('pop ' + (menu ? 'menu ' : '') + className).trim(), role: menu ? 'menu' : 'dialog', tabindex: '-1',
    'aria-label': label, id: uniq('pop'),
  });
  const entry = { el: pop, anchor: anchor || null, close };
  const stops = [];

  function close(reason = 'api') {
    if (current !== entry) return;
    current = null;
    for (const off of stops) off();
    pop.remove();
    document.body.classList.remove('has-pop');
    if (anchor) {
      anchor.setAttribute('aria-expanded', 'false');
      anchor.classList.remove('is-open');
      if ((reason === 'escape' || reason === 'select') && anchor.isConnected) anchor.focus({ preventScroll: true });
    }
    if (onClose) onClose(reason);
  }

  const kids = typeof content === 'function' ? content(close) : content;
  pop.append(...(Array.isArray(kids) ? kids : [kids]));
  root().append(pop);
  position(pop, anchor, point, placement, offset);
  document.body.classList.add('has-pop');
  if (anchor) {
    anchor.setAttribute('aria-expanded', 'true');
    anchor.setAttribute('aria-controls', pop.id);
    anchor.classList.add('is-open');
  }
  current = entry;

  const onDown = (e) => {
    if (pop.contains(e.target) || (anchor && anchor.contains(e.target))) return;
    close('outside');
  };
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      close('escape');
    } else if (e.key === 'Tab') {
      if (menu) close('tab');
    } else if (arrows) {
      menuKeys(pop, e);
    }
    if (current === entry && !(e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA'))) e.stopPropagation();
  };
  const onScroll = (e) => {
    if (!pop.contains(e.target)) close('scroll');
  };
  const onResize = () => close('resize');
  const onFocusOut = (e) => {
    if (e.relatedTarget && !pop.contains(e.relatedTarget) && !(anchor && anchor.contains(e.relatedTarget))) close('blur');
  };
  document.addEventListener('pointerdown', onDown, true);
  pop.addEventListener('keydown', onKey);
  document.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', onResize);
  pop.addEventListener('focusout', onFocusOut);
  stops.push(
    () => document.removeEventListener('pointerdown', onDown, true),
    () => document.removeEventListener('scroll', onScroll, true),
    () => window.removeEventListener('resize', onResize),
  );

  const first = arrows ? menuItems(pop)[0] : focusables(pop)[0];
  (first || pop).focus({ preventScroll: true });
  return { el: pop, close };
}

/**
 * Opens a menu of items next to an element or at a point.
 * @param {object} opts
 * @param {HTMLElement} [opts.anchor] the button it hangs from.
 * @param {{x: number, y: number}} [opts.point] a screen point (context menu).
 * @param {object[]} opts.items see renderItems.
 * @param {string} [opts.placement='bottom-start'] see openPopover.
 * @param {string} [opts.label] accessible name.
 * @param {number} [opts.offset] gap from the anchor in px (see openPopover).
 * @param {(reason: string) => void} [opts.onClose] called after it closes.
 * @returns {{el: HTMLElement, close: (reason?: string) => void}} the handle.
 */
export function openMenu({ anchor, point, items, placement = 'bottom-start', label, offset, onClose }) {
  return openPopover({
    anchor, point, placement, label, offset, onClose, menu: true, content: (close) => renderItems(items, close),
  });
}

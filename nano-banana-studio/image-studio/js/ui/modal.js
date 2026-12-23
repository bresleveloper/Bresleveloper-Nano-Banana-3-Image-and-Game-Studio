// modal.js — the one modal primitive (DESIGN.md §4 "Modal"): backdrop, sheet, focus trap, Esc, restore focus.
import { h, focusables, setDisabled, uniq } from './dom.js';
import { icon } from './icons.js';
import { closePopover } from './menus.js';
import { hideTip } from './tips.js';

let active = null;

/**
 * Opens a modal and returns its parts. Only one modal is open at a time.
 * While it is open, `body.has-modal` is set and no key press reaches the rest of the page.
 * @param {object} opts
 * @param {string} opts.title the heading.
 * @param {number} [opts.width=540] sheet width in px.
 * @param {string} [opts.className] extra classes on the sheet.
 * @param {() => boolean} [opts.canClose] return false while a paid call runs: Esc, the backdrop and × then do nothing.
 * @param {() => void} [opts.onClose] called after it closes.
 * @returns {{el: HTMLElement, body: HTMLElement, footer: HTMLElement, setTitle: Function, setWidth: Function,
 *   sync: Function, focusFirst: Function, close: Function}} the modal.
 */
export function showModal({ title, width = 540, className = '', canClose = () => true, onClose }) {
  if (active) active.close();
  closePopover('modal');
  hideTip();
  const prevFocus = document.activeElement;
  const titleId = uniq('mt');
  const titleEl = h('h2', { class: 'modal__title', id: titleId }, title);
  const closeBtn = h('button', { class: 'iconbtn modal__close', type: 'button', 'aria-label': 'Close', html: icon('close') });
  const body = h('div', { class: 'modal__body' });
  const footer = h('div', { class: 'modal__footer' });
  const sheet = h('div', {
    class: ('modal__sheet ' + className).trim(), role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId, tabindex: '-1',
    style: { '--w': width + 'px' },
  }, h('header', { class: 'modal__head' }, titleEl, closeBtn), body, footer);
  const backdrop = h('div', { class: 'modal', tabindex: '-1' }, sheet);
  let open = true;
  let downOnBackdrop = false;

  function close() {
    if (!open) return;
    open = false;
    if (active === api) active = null;
    if (watch) watch.disconnect();
    window.removeEventListener('resize', snap);
    document.removeEventListener('keydown', onDocKey, true);
    backdrop.remove();
    document.body.classList.remove('has-modal');
    if (prevFocus && prevFocus.isConnected && typeof prevFocus.focus === 'function') prevFocus.focus({ preventScroll: true });
    if (onClose) onClose();
  }

  /** The sheet is centred; an odd height would leave its top on a half pixel and soften every hairline in it. */
  function snap() {
    sheet.style.marginTop = '';
    const css = getComputedStyle(sheet).transform;                                  // the entrance animation moves it a little
    const top = sheet.getBoundingClientRect().top - (css && css !== 'none' ? new DOMMatrixReadOnly(css).m42 : 0);
    if (Math.abs(top - Math.round(top)) > 0.01) sheet.style.marginTop = '1px';      // 1 px of margin moves a centred box by half
  }

  function sync() {
    // While a paid call runs there is no way out except Stop, so the cross is not shown at all.
    closeBtn.hidden = !canClose();
    setDisabled(closeBtn, !canClose());
    snap();
  }

  function focusFirst() {
    const mark = sheet.querySelector('[data-autofocus]');
    const target = mark || focusables(body)[0] || focusables(footer)[0] || sheet;
    target.focus({ preventScroll: true });
    if (target.select && target.tagName === 'INPUT') target.select();
  }

  closeBtn.addEventListener('click', () => {
    if (canClose()) close();
  });
  backdrop.addEventListener('pointerdown', (e) => {
    downOnBackdrop = e.target === backdrop;
  });
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop && downOnBackdrop && canClose()) close();
    downOnBackdrop = false;
  });
  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (canClose()) close();
    } else if (e.key === 'Tab') {
      const list = focusables(sheet);
      if (!list.length) {
        e.preventDefault();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const at = document.activeElement;
      if (e.shiftKey && (at === first || !sheet.contains(at) || at === sheet)) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (at === last || !sheet.contains(at))) {
        e.preventDefault();
        first.focus();
      }
    }
    // Nothing behind a modal may react to the keyboard (tools, nudges, deletes …).
    e.stopPropagation();
  }
  backdrop.addEventListener('keydown', onKey);
  // When the focused control disappears (a row was removed) the focus falls to <body> and keys no longer pass the sheet:
  // the document hands those over, so Esc and Tab keep working and nothing behind the dialog hears them.
  function onDocKey(e) {
    if (open && !backdrop.contains(e.target) && (e.target === document.body || e.target === document.documentElement)) onKey(e);
  }
  document.addEventListener('keydown', onDocKey, true);

  document.getElementById('modalRoot').append(backdrop);
  document.body.classList.add('has-modal');
  sync();
  const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(snap) : null;
  if (watch) watch.observe(sheet);
  window.addEventListener('resize', snap);

  const api = {
    el: sheet,
    body,
    footer,
    /** Changes the heading. */
    setTitle(text) {
      titleEl.textContent = text;
    },
    /** Changes the sheet width in px. */
    setWidth(px) {
      sheet.style.setProperty('--w', px + 'px');
    },
    sync,
    focusFirst,
    close,
  };
  active = api;
  return api;
}

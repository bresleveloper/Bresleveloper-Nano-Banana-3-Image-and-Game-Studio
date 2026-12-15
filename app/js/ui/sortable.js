// sortable.js — pointer-driven reordering for a vertical list, with a 2 px accent line at the drop place.
// Used by the layers panel (drag a whole row) and the split dialog (drag a row by its grip).
import { h } from './dom.js';
import { hideTip } from './tips.js';

const THRESHOLD = 4;
const EDGE = 28;

/**
 * Makes the items of a list draggable. The container must be `position: relative` and is the scroller.
 * @param {HTMLElement} container the list element.
 * @param {object} opts
 * @param {string} opts.itemSel selector of one item, in DOM order top to bottom.
 * @param {string} [opts.handleSel] when set, only a press inside this selector starts a drag.
 * @param {string} [opts.ignoreSel] presses inside this selector never start a drag (buttons, inputs …).
 * @param {(item: HTMLElement) => boolean} [opts.canStart] return false to keep an item still.
 * @param {(from: number, to: number, item: HTMLElement) => void} opts.onReorder called once on drop with the
 *   item's old position and its final position (both counted among the items, top = 0).
 * @returns {{destroy: () => void}} handle.
 */
export function enableSortable(container, {
  itemSel, handleSel = null, ignoreSel = 'button, input, textarea, select, a', canStart, onReorder,
}) {
  const line = h('div', { class: 'drop-line', 'aria-hidden': 'true' });
  let drag = null;
  let scrollTimer = 0;

  function items() {
    return [...container.querySelectorAll(itemSel)];
  }

  function slotAt(y, list) {
    for (let i = 0; i < list.length; i += 1) {
      const r = list[i].getBoundingClientRect();
      if (y < r.top + r.height / 2) return i;
    }
    return list.length;
  }

  function showLine(slot, list) {
    const c = container.getBoundingClientRect();
    const edge = slot < list.length ? list[slot].getBoundingClientRect().top : list[list.length - 1].getBoundingClientRect().bottom;
    line.style.top = Math.round(edge - c.top + container.scrollTop - 1) + 'px';
    if (!line.isConnected) container.append(line);
  }

  function stop() {
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onCancel);
    window.removeEventListener('keydown', onKey, true);
    clearInterval(scrollTimer);
    scrollTimer = 0;
    if (drag) {
      drag.item.classList.remove('is-dragging');
      container.classList.remove('is-sorting');
    }
    line.remove();
    drag = null;
  }

  function onMove(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < THRESHOLD) return;
      drag.active = true;
      hideTip();
      drag.list = items();
      drag.from = drag.list.indexOf(drag.item);
      drag.item.classList.add('is-dragging');
      container.classList.add('is-sorting');
      scrollTimer = setInterval(() => {
        if (!drag || !drag.active) return;
        const c = container.getBoundingClientRect();
        if (drag.y < c.top + EDGE) container.scrollTop -= 8;
        else if (drag.y > c.bottom - EDGE) container.scrollTop += 8;
        refresh();
      }, 24);
    }
    drag.y = e.clientY;
    refresh();
  }

  function refresh() {
    if (!drag || !drag.active) return;
    drag.slot = slotAt(drag.y, drag.list);
    const noop = drag.slot === drag.from || drag.slot === drag.from + 1;
    if (noop) line.remove();
    else showLine(drag.slot, drag.list);
  }

  function onUp(e) {
    if (!drag || e.pointerId !== drag.pointerId) return;
    const { active, slot, from, item } = drag;
    stop();
    if (!active) return;
    const to = slot > from ? slot - 1 : slot;
    if (to !== from) onReorder(from, to, item);
    // The press moved far enough to be a drag, so the click that follows must not select or rename.
    const swallow = (ev) => { ev.stopPropagation(); ev.preventDefault(); };
    container.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => container.removeEventListener('click', swallow, true), 0);
  }

  function onCancel() {
    stop();
  }

  function onKey(e) {
    if (e.key === 'Escape' && drag && drag.active) {
      e.stopPropagation();
      e.preventDefault();
      stop();
    }
  }

  function onDown(e) {
    if (e.button !== 0 || drag) return;
    const item = e.target.closest ? e.target.closest(itemSel) : null;
    if (!item || !container.contains(item)) return;
    const inHandle = handleSel ? e.target.closest(handleSel) : null;
    if (handleSel && !inHandle) return;
    if (!inHandle && e.target.closest(ignoreSel)) return;
    if (canStart && !canStart(item)) return;
    drag = { item, pointerId: e.pointerId, x: e.clientX, y: e.clientY, active: false, list: [], from: -1, slot: -1 };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKey, true);
  }

  container.addEventListener('pointerdown', onDown);

  return {
    /** Removes every listener. */
    destroy() {
      stop();
      container.removeEventListener('pointerdown', onDown);
    },
  };
}

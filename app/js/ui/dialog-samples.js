// dialog-samples.js — "Samples": free pictures to open (docs/SAMPLES.md §2).
// Stub written by the orchestrator (15 Dec): a plain list. The SAMPLES job builds the real grid of cards.
import { h, onPress } from './dom.js';
import { showModal } from './modal.js';

/**
 * Creates the Samples dialog.
 * @param {{ctx: {store: object, actions: object}}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createSamples({ ctx }) {
  const { actions } = ctx;
  let modal = null;

  function open() {
    if (modal) { modal.focusFirst(); return; }
    modal = showModal({ title: 'Samples', width: 640, onClose: () => { modal = null; } });
    const list = (typeof actions.listSamples === 'function' ? actions.listSamples() : []).map((s) => {
      const b = h('button', { class: 'btn', type: 'button', 'data-sample': s.id }, s.name);
      onPress(b, () => { close(); actions.openSample(s.id); });
      return b;
    });
    modal.body.replaceChildren(h('div', { class: 'samples' }, ...list),
      h('p', { class: 'note' }, 'Free: samples open on this computer, no call to Nano Banana 3.'));
    modal.focusFirst();
  }

  function close() { if (modal) modal.close(); }
  return { open, close };
}

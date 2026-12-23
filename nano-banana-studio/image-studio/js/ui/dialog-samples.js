// dialog-samples.js — "Samples": free pictures to open (docs/SAMPLES.md §2). A grid of cards; a card is a button.
import { h, onPress, setDisabled } from './dom.js';
import { showModal } from './modal.js';

/**
 * Creates the Samples dialog.
 * @param {{ctx: {store: object, actions: object}}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createSamples({ ctx }) {
  const { store, actions } = ctx;
  let modal = null;

  function card(s) {
    const thumb = s.thumb ? h('img', { class: 'samples__thumb', src: s.thumb, alt: '', loading: 'lazy', draggable: 'false' }) : h('div', { class: 'samples__thumb' });
    const b = h('button', { class: 'samples__card', type: 'button', 'data-sample': s.id }, thumb,
      h('span', { class: 'samples__name' }, s.name), h('span', { class: 'samples__note' }, s.note));
    setDisabled(b, Boolean(store.state.busy));
    onPress(b, () => { close(); actions.openSample(s.id); });
    return b;
  }

  function open() {
    if (modal) { modal.focusFirst(); return; }
    modal = showModal({ title: 'Samples', width: 760, onClose: () => { modal = null; } });
    const list = typeof actions.listSamples === 'function' ? actions.listSamples() : [];
    modal.body.replaceChildren(h('div', { class: 'samples', role: 'group', 'aria-label': 'Sample pictures' }, ...list.map(card)),
      h('p', { class: 'samples__free' }, 'Free: samples open on this computer, no call to Nano Banana 3.'));
    modal.focusFirst();
  }

  function close() { if (modal) modal.close(); }
  return { open, close };
}

// dialog-samples.js — "Samples": free pictures to open (docs/SAMPLES.md §2). A grid of cards; a card is a button.
import { h, onPress } from './dom.js';
import { showModal } from './modal.js';

// The same block is in build/reports/SAMPLES-css.txt for app.css. Until it is pasted there, the dialog brings its own.
const SAMPLES_CSS = `
.samples { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px; }
.samples__card { display: flex; flex-direction: column; gap: 8px; padding: 8px; text-align: left; cursor: pointer;
  background: var(--c-raise); color: var(--c-text); border: 1px solid var(--c-line); border-radius: var(--r-row); font: inherit; }
.samples__card:hover { background: var(--c-raise-2); border-color: var(--c-line-strong); }
.samples__card:focus-visible { outline: 2px solid var(--c-accent); outline-offset: 2px; }
.samples__thumb { display: block; width: 100%; aspect-ratio: 16 / 10; object-fit: cover; border-radius: 4px; background: var(--c-bg); }
.samples__name { font-weight: 600; line-height: 18px; }
.samples__note { color: var(--c-text-2); font-size: 12px; line-height: 16px; }
.samples__free { margin: 12px 0 0; color: var(--c-text-3); font-size: 12px; line-height: 18px; }
@media (max-width: 760px) { .samples { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 520px) { .samples { grid-template-columns: minmax(0, 1fr); } }
`;

function ensureCss() {
  if (document.getElementById('samples-css')) return;
  const el = document.createElement('style');
  el.id = 'samples-css';
  el.textContent = SAMPLES_CSS;
  document.head.appendChild(el);
}

/**
 * Creates the Samples dialog.
 * @param {{ctx: {store: object, actions: object}}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createSamples({ ctx }) {
  const { actions } = ctx;
  let modal = null;

  function card(s) {
    const thumb = s.thumb ? h('img', { class: 'samples__thumb', src: s.thumb, alt: '', loading: 'lazy', draggable: 'false' }) : h('div', { class: 'samples__thumb' });
    const b = h('button', { class: 'samples__card', type: 'button', 'data-sample': s.id }, thumb,
      h('span', { class: 'samples__name' }, s.name), h('span', { class: 'samples__note' }, s.note));
    onPress(b, () => { close(); actions.openSample(s.id); });
    return b;
  }

  function open() {
    if (modal) { modal.focusFirst(); return; }
    ensureCss();
    modal = showModal({ title: 'Samples', width: 760, onClose: () => { modal = null; } });
    const list = typeof actions.listSamples === 'function' ? actions.listSamples() : [];
    modal.body.replaceChildren(h('div', { class: 'samples', role: 'group', 'aria-label': 'Sample pictures' }, ...list.map(card)),
      h('p', { class: 'samples__free' }, 'Free: samples open on this computer, no call to Nano Banana 3.'));
    modal.focusFirst();
  }

  function close() { if (modal) modal.close(); }
  return { open, close };
}

// overlays.js — what sits over the stage: the empty state, the busy chip and the drop veil (DESIGN.md §5).
import { h, onPress, setDisabled } from './dom.js';
import { bigMark } from './icons.js';

/**
 * Builds the empty state shown while there is no document.
 * @param {object} args
 * @param {HTMLElement} args.root the #empty element.
 * @param {{store: object, actions: object}} args.ctx the shell context.
 * @returns {{refresh: Function}} handle.
 */
export function mountEmpty({ root, ctx }) {
  const { store, actions } = ctx;
  const open = h('button', { class: 'btn btn--primary btn--lg', type: 'button', 'data-act': 'open-file' }, 'Open a file');
  const demo = h('button', { class: 'btn btn--lg', type: 'button', 'data-act': 'load-demo' }, 'Load the demo');
  const sample = h('button', { class: 'btn btn--lg', type: 'button', 'data-act': 'open-sample' }, 'Open a sample');
  const gen = h('button', { class: 'btn btn--lg', type: 'button', 'data-act': 'generate' }, 'Generate a picture');
  const key = h('button', { class: 'btn btn--lg', type: 'button', 'data-act': 'key' }, 'Add your OpenRouter key');
  onPress(sample, () => actions.showSamples());
  onPress(key, () => actions.showKey());
  onPress(open, () => actions.openFilePicker());
  onPress(demo, () => actions.loadDemo());
  onPress(gen, () => actions.showGenerate());
  root.replaceChildren(h('div', { class: 'empty__card' },
    h('div', { class: 'empty__mark', html: bigMark() }),
    h('h1', { class: 'empty__title' }, 'Drop a picture or a layered SVG'),
    h('p', { class: 'empty__sub' }, 'PNG, JPG, WebP, SVG or a saved project.'),
    h('div', { class: 'empty__actions' }, open, demo, sample, gen, key)));

  function refresh() {
    root.hidden = Boolean(store.state.doc);
    const noKey = !store.state.caps.openrouter;
    setDisabled(gen, noKey || Boolean(store.state.busy));
    setDisabled(sample, Boolean(store.state.busy));
    key.hidden = !noKey;
    if (noKey) gen.dataset.tip = 'Add your OpenRouter key first: the Key button in the top bar.';
    else delete gen.dataset.tip;
  }
  for (const ev of ['doc', 'caps', 'busy']) store.on(ev, refresh);
  refresh();
  return { refresh };
}

/**
 * Builds the busy chip: a spinning ring, the label, "done of total" and a thin progress line.
 * @param {object} args
 * @param {HTMLElement} args.root the #busy element.
 * @param {{store: object}} args.ctx the shell context.
 * @returns {{refresh: Function}} handle.
 */
export function mountBusy({ root, ctx }) {
  const { store } = ctx;
  const label = h('span', { class: 'busy__label' });
  const count = h('span', { class: 'busy__count' });
  const fill = h('span', { class: 'busy__fill' });
  const line = h('span', { class: 'busy__line', 'aria-hidden': 'true' }, fill);
  root.setAttribute('role', 'status');
  root.setAttribute('aria-live', 'polite');
  root.replaceChildren(h('span', { class: 'busy__row' }, h('span', { class: 'spin', 'aria-hidden': 'true' }), label, count), line);

  function refresh() {
    const b = store.state.busy;
    root.classList.toggle('is-on', Boolean(b));
    if (!b) return;
    const known = Number.isFinite(b.total) && b.total > 0 && Number.isFinite(b.done);
    label.textContent = b.label || '';
    const dup = known && String(b.label || '').includes(b.done + ' of ' + b.total);
    count.textContent = known && !dup ? b.done + ' of ' + b.total : '';
    line.hidden = !known;
    fill.style.width = known ? Math.min(100, Math.max(0, (b.done / b.total) * 100)) + '%' : '0%';
  }
  store.on('busy', refresh);
  refresh();
  return { refresh };
}

/**
 * Shows the drop veil while files are dragged over the window, and opens what is dropped.
 * Files dropped on the layers panel are added as layers; anywhere else they open as the document.
 * @param {object} args
 * @param {HTMLElement} args.root the #dropVeil element.
 * @param {HTMLElement} args.layersPanel the #layersPanel element.
 * @param {{store: object, actions: object}} args.ctx the shell context.
 * @returns {{refresh: Function}} handle.
 */
export function mountDropVeil({ root, layersPanel, ctx }) {
  const { store, actions } = ctx;
  let timer = 0;
  root.replaceChildren(h('span', { class: 'veil__text' }, 'Drop to open'));

  const hasFiles = (e) => Boolean(e.dataTransfer) && [...e.dataTransfer.types].includes('Files');
  const onLayers = (e) => Boolean(store.state.doc) && layersPanel.contains(e.target);
  // Behind a dialog nothing may open; the browser must still be stopped from navigating to the file.
  const blocked = () => document.body.classList.contains('has-modal');

  function hide() {
    clearTimeout(timer);
    root.classList.remove('is-on');
    layersPanel.classList.remove('is-drop');
  }

  function show(e) {
    const layers = onLayers(e);
    root.classList.toggle('is-on', !layers);
    layersPanel.classList.toggle('is-drop', layers);
    clearTimeout(timer);
    timer = setTimeout(hide, 200);
  }

  window.addEventListener('dragenter', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    if (!blocked()) show(e);
  });
  window.addEventListener('dragover', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = blocked() ? 'none' : 'copy';
    if (!blocked()) show(e);
  });
  window.addEventListener('dragleave', (e) => {
    if (hasFiles(e) && !e.relatedTarget) hide();
  });
  window.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    const files = [...e.dataTransfer.files];
    const toLayers = onLayers(e);
    hide();
    if (!files.length || blocked()) return;
    if (toLayers) actions.addLayerFiles(files);
    else actions.openFiles(files);
  });
  return { refresh: hide };
}

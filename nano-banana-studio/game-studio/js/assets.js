// assets.js: the Assets tab (docs/v0.2/DESIGN.md 2.3). For Sample 01 it lists every picture of the sample's art
// manifest (PLAN.md 3.9) under Michael, Things, Forest and Tiles, and shows one large with the words it was painted from.
import { h, replace } from '../../image-studio/js/ui/dom.js';
import { showModal } from '../../image-studio/js/ui/modal.js';
import { button, spinner } from '../../image-studio/js/ui/kit.js';
import { gsIcon } from './screens.js';

const MANIFEST = new URL('../samples/sample-01/art/manifest.json', import.meta.url);
const GROUPS = ['Michael', 'Things', 'Forest', 'Tiles'];

const sizeOf = (item) => `${item.width} x ${item.height}`;

/**
 * @param {HTMLElement} host #paneAssets.
 * @param {{isSample: boolean}} opts a project of one's own has no assets yet.
 * @returns {{destroy: () => void}} the pane.
 */
export function createAssets(host, { isSample }) {
  if (!isSample) {
    host.append(h('div', { class: 'noassets' },
      h('span', { class: 'noassets__ico', html: gsIcon('sheets') }),
      h('p', { class: 'noassets__title' }, 'No assets yet.'),
      h('p', { class: 'noassets__line' }, 'Pictures made for this game will be listed here.')));
    return { destroy() {} };
  }

  let dialog = null;
  let gone = false;
  const root = h('div', { class: 'assets' });
  host.append(root);

  function open(item, url) {
    const ratio = item.width / item.height;
    dialog = showModal({ title: item.name, width: Math.round(Math.min(760, Math.max(440, item.width + 40))), className: 'gs-view' });
    dialog.el.parentElement.classList.add('modal--full');
    const painted = item.made !== 'code';
    dialog.body.append(
      h('div', { class: 'view__frame checker' }, h('img', {
        class: 'view__img', src: url, alt: item.name,
        style: `width: min(100%, ${(70 * ratio).toFixed(2)}vh, ${item.width}px); aspect-ratio: ${item.width} / ${item.height}`,
      })),
      h('p', { class: 'view__meta' },
        h('span', null, sizeOf(item)),
        h('span', null, painted ? 'Painted by Nano Banana 3' : 'Drawn in code')),
      painted && item.prompt ? h('div', { class: 'field' },
        h('span', { class: 'field__label' }, 'Prompt'),
        h('p', { class: 'view__prompt', tabindex: '0' }, item.prompt)) : '');
    dialog.el.querySelector('.modal__close').focus();
  }

  function card(item) {
    const url = new URL(item.file, MANIFEST).href;
    const el = h('button', { class: 'asset', type: 'button', 'data-file': item.file },
      h('span', { class: 'asset__pic checker' }, h('img', { src: url, alt: '', loading: 'lazy', decoding: 'async' })),
      h('span', { class: 'asset__name' }, item.name),
      h('span', { class: 'asset__size' }, sizeOf(item)));
    el.addEventListener('click', () => open(item, url));
    return el;
  }

  function group(name, items) {
    return h('section', { class: 'assets__group', 'data-group': name },
      h('h3', { class: 'assets__head' }, name),
      h('div', { class: 'assets__grid' }, items.map(card)));
  }

  async function load() {
    replace(root, h('div', { class: 'assets__wait' }, spinner()));
    try {
      const answer = await fetch(MANIFEST);
      if (!answer.ok) throw new Error(String(answer.status));
      const items = (await answer.json()).items.filter((i) => i && i.file && i.name && i.group);
      if (gone) return;
      const names = [...GROUPS, ...new Set(items.map((i) => i.group).filter((g) => !GROUPS.includes(g)))];
      replace(root, names.map((name) => {
        const own = items.filter((i) => i.group === name);
        return own.length ? group(name, own) : null;
      }));
    } catch {
      if (gone) return;
      replace(root, h('div', { class: 'assets__wait' },
        h('p', null, 'The pictures could not be loaded.'),
        button('Try again', { onClick: load })));
    }
  }

  load();

  return {
    destroy() {
      gone = true;
      dialog?.close();
    },
  };
}

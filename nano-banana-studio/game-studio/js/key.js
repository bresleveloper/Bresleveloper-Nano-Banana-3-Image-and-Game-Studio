// key.js: the OpenRouter key (docs/v0.2/DESIGN.md 2.4). The dialog is the Image Studio's own, with the same saved key,
// plus two lines. Nothing here costs money: the only call it can make is the free key check.
import { h } from '../../image-studio/js/ui/dom.js';
import { createKey } from '../../image-studio/js/ui/dialog-key.js';
import { getKey, setKey, clearKey, looksLikeKey, maskKey } from '../../image-studio/js/nb3/key.js';
import { checkKey } from '../../image-studio/js/nb3/api.js';

const LINES = [
  'The Game Studio makes no paid calls yet. The Image Studio uses this same key.',
  'Tip: give the key a spending limit on openrouter.ai.',
];
const BAD_KEY = 'That OpenRouter key does not look right. Paste it again.';

/**
 * @param {{toast: Function, onChange: () => void}} opts onChange runs after the key is saved or forgotten.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createKeyDialog({ toast, onChange }) {
  const dialog = createKey({
    ctx: {
      store: {},
      actions: {
        keyInfo: () => ({ stored: maskKey(getKey()) }),
        saveKey(key) {
          if (!looksLikeKey(key)) throw new Error(BAD_KEY);
          setKey(key);
          onChange();
          toast('Key saved in this browser.', { kind: 'ok' });
        },
        forgetKey() {
          clearKey();
          onChange();
          toast('Key removed from this browser.');
        },
        checkKey,
      },
    },
  });

  return {
    open() {
      dialog.open();
      // the two added lines, above the link to the keys page, once per opening
      const link = document.querySelector('#modalRoot .keylink');
      if (!link || document.querySelector('#modalRoot [data-note="games"]')) return;
      link.before(h('div', { class: 'gs-note', 'data-note': 'games' }, LINES.map((line) => h('p', null, line))));
      link.closest('.modal')?.classList.add('modal--full'); // fills the screen under 700 px
    },
    close: () => dialog.close(),
  };
}

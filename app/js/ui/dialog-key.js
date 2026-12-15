// dialog-key.js — "OpenRouter key": paste, check (free), save or forget the key kept in this browser (docs/KEY.md §6).
import { h, sentence, setDisabled, replace, uniq } from './dom.js';
import { showModal } from './modal.js';
import { button, errorLine, field, statusLine } from './kit.js';
import { icon } from './icons.js';

const SERVER_LINE = 'For testing. The key stays in this browser and goes only to the studio server on this computer.';
const DIRECT_LINE = 'For testing. The key stays in this browser and goes straight to openrouter.ai. On a shared address like github.io, other pages of the same site can read it.';
const ENV_LINE = 'The studio server also has a key in .env. The key saved here is used first.';
const FREE_LINE = 'Free: it asks OpenRouter about the key, it makes no picture.';
const GET_KEY_URL = 'https://openrouter.ai/keys';

/**
 * The text of a good key check.
 * @param {{label?: string|null, limitRemaining?: number|null}} r the answer of actions.checkKey.
 * @returns {string} `Key works · <label> · $0.00 left`, or `... · no limit`.
 */
function worksText(r) {
  const parts = [];
  if (r && r.label) parts.push(String(r.label));
  const left = r && Number.isFinite(r.limitRemaining) ? r.limitRemaining : null;
  parts.push(left === null ? 'no limit' : '$' + left.toFixed(2) + ' left');
  return 'Key works · ' + parts.join(' · ');
}

/**
 * Creates the OpenRouter key dialog.
 * @param {{ctx: {store: object, actions: object}}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createKey({ ctx }) {
  const { actions } = ctx;
  let modal = null;

  function open() {
    if (modal) {
      modal.focusFirst();
      return;
    }
    const info = typeof actions.keyInfo === 'function' ? actions.keyInfo() : { stored: '', envKey: false, direct: false };
    const st = { stored: info.stored || '', envKey: Boolean(info.envKey), direct: Boolean(info.direct), value: '', busy: '', error: '', good: '' };
    modal = showModal({ title: 'OpenRouter key', width: 520, canClose: () => st.busy !== 'save', onClose: () => { modal = null; } });

    const fieldId = uniq('kf');
    const input = h('input', {
      class: 'input keyfield', id: fieldId, type: 'password', autocomplete: 'off', spellcheck: 'false', dir: 'ltr',
      'data-autofocus': '', 'aria-label': 'Paste a key',
    });
    const show = button('Show', { kind: 'ghost', act: 'show' });
    show.setAttribute('aria-pressed', 'false');
    const check = button('Check the key', { act: 'check', onClick: runCheck });
    const cancel = button('Cancel', { act: 'cancel', onClick: () => modal.close() });
    const save = button('Save', { kind: 'primary', act: 'save', onClick: runSave });
    const top = h('div', { class: 'dlg-info keyinfo' });
    const result = h('div', { class: 'dlg-info' });
    const link = h('a', { class: 'link', href: GET_KEY_URL, target: '_blank', rel: 'noopener' }, 'Get a key at openrouter.ai/keys');

    show.addEventListener('click', () => {
      const on = input.type === 'password';
      input.type = on ? 'text' : 'password';
      show.textContent = on ? 'Hide' : 'Show';
      show.setAttribute('aria-pressed', String(on));
      input.focus();
    });

    function paintTop() {
      const forget = button('Forget the key', { kind: 'ghost', act: 'forget', onClick: runForget });
      replace(top, [
        h('p', { class: 'dlg-intro' }, st.direct ? DIRECT_LINE : SERVER_LINE),
        st.stored ? h('div', { class: 'keystored' }, h('span', { class: 'keystored__text' }, 'Saved key: ' + st.stored), forget) : null,
        st.envKey && !st.direct ? h('p', { class: 'note' }, ENV_LINE) : null,
      ]);
    }

    function paintResult() {
      replace(result, st.busy === 'check'
        ? statusLine('Checking the key…')
        : st.busy === 'save' ? statusLine('Saving the key…')
          : st.error ? errorLine(st.error)
            : st.good ? h('p', { class: 'msg msg--ok', role: 'status' },
              h('span', { class: 'msg__ico', html: icon('check'), 'aria-hidden': 'true' }), h('span', null, st.good))
              : null);
    }

    function sync() {
      const typed = st.value.trim() !== '';
      input.disabled = st.busy === 'save';
      setDisabled(save, !typed || Boolean(st.busy));
      setDisabled(check, !(typed || st.stored) || Boolean(st.busy));
      setDisabled(show, st.busy === 'save');
      paintResult();
      modal.sync();
    }

    async function runCheck() {
      if (st.busy) return;
      st.busy = 'check';
      st.error = '';
      st.good = '';
      sync();
      try {
        const r = await actions.checkKey(st.value.trim() || undefined);
        st.good = worksText(r);
      } catch (err) {
        st.error = sentence(err);
      }
      st.busy = '';
      if (modal) sync();
    }

    async function runSave() {
      if (st.busy || !st.value.trim()) return;
      st.busy = 'save';
      st.error = '';
      st.good = '';
      sync();
      try {
        await actions.saveKey(st.value.trim());
        st.busy = '';
        if (modal) modal.close();
      } catch (err) {
        st.busy = '';
        st.error = sentence(err);
        if (modal) {
          sync();
          input.focus();
        }
      }
    }

    async function runForget() {
      if (st.busy) return;
      try {
        await actions.forgetKey();
        const now = typeof actions.keyInfo === 'function' ? actions.keyInfo() : { stored: '' };
        st.stored = now.stored || '';
        st.good = '';
        st.error = '';
      } catch (err) {
        st.error = sentence(err);
      }
      if (modal) {
        paintTop();
        sync();
        input.focus();
      }
    }

    input.addEventListener('input', () => {
      st.value = input.value;
      st.good = '';
      st.error = '';
      sync();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        runSave();
      }
    });

    modal.body.append(
      top,
      field('Paste a key', h('div', { class: 'keyrow' }, input, show), { forId: fieldId }),
      h('div', { class: 'keycheck' }, check, h('p', { class: 'note' }, FREE_LINE)),
      result,
      h('p', { class: 'keylink' }, link),
    );
    modal.footer.append(cancel, save);
    paintTop();
    sync();
    modal.focusFirst();
  }

  return { open, close: () => modal && modal.close() };
}

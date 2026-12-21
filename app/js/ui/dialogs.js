// dialogs.js — createDialogs(ctx) → { generate, split, rebuild, video, shortcuts, log, key, samples }, each { open(), close() } (DESIGN.md §6).
// Generate, Shortcuts and the call log live here; Split, Rebuild and Video have their own files.
import { h, money, sentence, formatWhen, setDisabled, replace } from './dom.js';
import { showModal } from './modal.js';
import { openPopover } from './menus.js';
import { createSeg, kbd } from './widgets.js';
import { statusLine, errorLine, field, button, shapeGlyph } from './kit.js';
import { createSizeSeg, getSize } from './size.js';
import { createSplit } from './dialog-split.js';
import { createRebuild } from './dialog-rebuild.js';
import { createVideo } from './dialog-video.js';
import { createKey } from './dialog-key.js';
import { createSamples } from './dialog-samples.js';

const SHAPES = [
  { value: '1:1', label: 'Square', html: shapeGlyph(1, 1) },
  { value: '3:4', label: 'Portrait', html: shapeGlyph(3, 4) },
  { value: '4:3', label: 'Landscape', html: shapeGlyph(4, 3) },
  { value: '16:9', label: 'Wide', html: shapeGlyph(16, 9) },
  { value: '9:16', label: 'Tall', html: shapeGlyph(9, 16) },
];

const SHORTCUTS = [
  [['O', 'M', 'R', 'S'], 'tools'],
  [['F'], 'fit'],
  [['1'], 'front'],
  [['2'], 'three-quarter'],
  [['3'], 'side'],
  [['4'], 'top'],
  [['5'], 'back'],
  [['T'], 'spin'],
  [[',', '.'], 'stretch less / more'],
  [['[', ']'], 'send back / bring forward'],
  [['H'], 'hide or show'],
  [['L'], 'lock'],
  [['Delete'], 'remove'],
  [['Ctrl', 'D'], 'duplicate'],
  [['←', '↑', '↓', '→'], 'nudge 1 px (Shift 10)', 'arrows'],
  [['Ctrl', 'Z'], 'undo'],
  [['Ctrl', 'Shift', 'Z'], 'redo'],
  [['Ctrl', 'O'], 'open'],
  [['Ctrl', 'S'], 'project file'],
  [['Ctrl', 'E'], 'view as PNG'],
  [['Esc'], 'clear selection'],
];

/** True for the `Stopped.` rejection of the contract: the message starts with `Stopped.` and there is no HTTP status. */
const isStopped = (err) => Boolean(err) && !err.status && /^Stopped\./.test(String(err.message || ''));

function createGenerate({ ctx }) {
  const { actions } = ctx;
  const memo = { prompt: '', aspect: '1:1' };
  let modal = null;

  function open() {
    if (modal) {
      modal.focusFirst();
      return;
    }
    // The size is not kept here: all three picture dialogs share the one remembered size (size.js), 1K until picked.
    const st = { ...memo, size: getSize(), running: false, error: '', abort: null, stopping: false };
    modal = showModal({
      title: 'Generate a picture', width: 540, canClose: () => !st.running,
      onClose: () => { modal = null; },
    });
    const prompt = h('textarea', {
      class: 'textarea', rows: 5, dir: 'auto', 'aria-label': 'Describe the picture', 'data-autofocus': '',
      placeholder: 'Describe the picture. Separate things at different distances split best.',
    });
    prompt.value = st.prompt;
    const shape = createSeg({
      items: SHAPES, value: st.aspect, ariaLabel: 'Shape', className: 'seg--wide',
      onChange: (v) => { st.aspect = memo.aspect = v; },
    });
    const size = createSizeSeg(st.size, (v) => { st.size = v; sync(); });
    const info = h('div', { class: 'dlg-info' });
    const cancel = button('Cancel', { act: 'cancel', onClick: () => modal.close() });
    const go = button('Generate', { kind: 'primary', act: 'submit', onClick: run });
    // While the call runs the footer holds Stop instead of Cancel and Generate; Stop aborts the call's signal.
    const stop = button('Stop', { act: 'stop', onClick: () => {
      if (st.abort && !st.stopping) {
        st.stopping = true;
        setDisabled(stop, true);
        st.abort.abort();
      }
    } });
    modal.body.append(prompt, field('Shape', shape.el), field('Size', size.el), info);
    modal.footer.append(cancel, go);

    function sync() {
      const empty = !st.prompt.trim();
      prompt.disabled = st.running;
      shape.setDisabled(st.running);
      size.setDisabled(st.running);
      setDisabled(go, empty || st.running);
      setDisabled(cancel, st.running);
      const want = st.running ? stop : cancel;
      if (modal.footer.firstElementChild !== want) modal.footer.replaceChildren(...(st.running ? [stop] : [cancel, go]));
      const cost = money(actions.estimate('generate', { size: st.size }));
      replace(info, st.running
        ? statusLine('Generating the picture…')
        : [st.error ? errorLine(st.error) : null, h('p', { class: 'note' }, 'One Nano Banana 3 call, about ' + cost + '.')]);
      modal.sync();
    }

    async function run() {
      if (st.running || !st.prompt.trim()) return;
      st.running = true;
      st.error = '';
      st.stopping = false;
      st.abort = new AbortController();
      setDisabled(stop, false);
      sync();
      stop.focus();
      try {
        await actions.generate({ prompt: st.prompt.trim(), aspect: st.aspect, size: st.size, signal: st.abort.signal });
        st.abort = null;
        if (modal) modal.close();
      } catch (err) {
        st.running = false;
        // Stop is the user's own choice: back to the form with everything typed, no error banner.
        st.error = st.stopping || isStopped(err) ? '' : sentence(err);
        st.stopping = false;
        st.abort = null;
        if (modal) {
          sync();
          prompt.focus();
        }
      }
    }

    prompt.addEventListener('input', () => {
      st.prompt = memo.prompt = prompt.value;
      sync();
    });
    prompt.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        run();
      }
    });
    sync();
    modal.focusFirst();
  }

  return { open, close: () => modal && modal.close() };
}

function createShortcuts() {
  let modal = null;
  function open() {
    if (modal) return;
    modal = showModal({ title: 'Shortcuts', width: 540, onClose: () => { modal = null; } });
    modal.body.append(h('ul', { class: 'shortcuts' }, SHORTCUTS.map(([keys, text, name]) => h('li', { class: 'shortcuts__row' },
      h('span', { class: 'shortcuts__keys', role: name ? 'img' : null, 'aria-label': name || null }, keys.map((k) => kbd(k))),
      h('span', { class: 'shortcuts__text' }, text)))));
    modal.focusFirst();
  }
  return { open, close: () => modal && modal.close() };
}

function createLog({ ctx }) {
  const { actions } = ctx;
  let handle = null;

  function render(host, data) {
    const entries = (data && Array.isArray(data.entries) ? data.entries : []).slice()
      .sort((a, b) => new Date(b.ts) - new Date(a.ts)).slice(0, 20);
    const table = entries.length
      ? h('table', { class: 'log__table' },
        h('thead', null, h('tr', null, ['When', 'What', 'Seconds', 'Cost'].map((c, i) => h('th', { class: i > 1 ? 'is-num' : '' }, c)))),
        h('tbody', null, entries.map((e) => h('tr', { class: e.ok === false ? 'is-failed' : '' },
          h('td', null, formatWhen(e.ts)),
          h('td', null, e.what || '', e.ok === false ? [' ', h('span', { class: 'log__failed' }, 'Failed')] : null),
          h('td', { class: 'is-num' }, Number.isFinite(e.ms) ? (e.ms / 1000).toFixed(1) : '–'),
          h('td', { class: 'is-num' }, e.cost === null || e.cost === undefined ? '–' : money(e.cost))))))
      : h('p', { class: 'log__empty' }, 'No calls yet.');
    host.replaceChildren(
      table,
      h('p', { class: 'log__foot' }, 'All time ' + money(data ? data.total : 0) + (ctx.store.state.caps.direct
        ? '. Calls made from this page are kept in this browser (the last 200).' : '. Full records: logs/calls.jsonl in the studio folder.')),
    );
  }

  async function open(anchor = document.getElementById('spendBtn')) {
    if (handle) handle.close('replace');
    const host = h('div', { class: 'log__body' });
    const popup = openPopover({
      anchor: anchor || undefined, placement: 'bottom-end', className: 'pop--log', label: 'Nano Banana 3 calls',
      content: [h('h2', { class: 'log__title' }, 'Nano Banana 3 calls'), host],
      onClose: () => { if (handle === popup) handle = null; },
    });
    handle = popup;
    try {
      const data = await actions.callLog();
      if (handle === popup) render(host, data);
    } catch (err) {
      if (handle === popup) host.replaceChildren(errorLine(sentence(err)));
    }
  }

  return {
    open,
    close: () => { if (handle) handle.close('api'); },
  };
}

/**
 * Creates every dialog.
 * @param {{store: object, actions: object}} ctx the shell context.
 * @param {{toast: Function}} env the toast function.
 * @returns {{generate: object, split: object, rebuild: object, video: object, shortcuts: object, log: object, key: object, samples: object}}
 *   each is `{ open(), close() }`; `log` is a popover under the spend button, the rest are modals.
 */
export function createDialogs(ctx, env) {
  const e = { ctx, toast: env.toast };
  return {
    generate: createGenerate(e),
    split: createSplit(e),
    rebuild: createRebuild(e),
    video: createVideo(e),
    shortcuts: createShortcuts(),
    log: createLog(e),
    key: createKey(e),
    samples: createSamples(e),
  };
}

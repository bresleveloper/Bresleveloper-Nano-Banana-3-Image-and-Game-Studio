// dialog-video.js — "Record a move": choose a move, length and size, watch the frame count, then play the result.
// Contract (CONTRACT.md §7.2): exportVideo({ move, seconds, size: {w, h}, onProgress({frame, total}), signal }) → { url, file }.
import { h, sentence, setDisabled, uniq, replace, lockAspect } from './dom.js';
import { icon } from './icons.js';
import { showModal } from './modal.js';
import { createSeg } from './widgets.js';
import { button, errorLine, field } from './kit.js';

const MOVES = [
  { value: 'turntable', label: 'Turntable: one full turn as it stands' },
  { value: 'open', label: 'Open up: from flat to the view you have now' },
  { value: 'openTurn', label: 'Open up, then turn' },
];
const LENGTHS = [4, 6, 8, 12].map((s) => ({ value: String(s), label: s + ' s' }));
const SIZES = [[1280, 720], [1920, 1080], [1080, 1920], [1080, 1080]]
  .map(([w, hh]) => ({ value: w + 'x' + hh, label: w + ' × ' + hh }));
const FPS = 30;

/** Copies text to the clipboard; rejects with a sentence when the browser refuses. */
async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return;
  } catch { /* fall through to the old way */ }
  const ta = h('textarea', { style: { position: 'fixed', opacity: '0', left: '-1000px' } });
  ta.value = text;
  document.body.append(ta);
  ta.select();
  const ok = document.execCommand && document.execCommand('copy');
  ta.remove();
  if (!ok) throw new Error('The path could not be copied.');
}

/**
 * Creates the Video dialog.
 * @param {{ctx: {store: object, actions: object}, toast: Function}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createVideo({ ctx, toast }) {
  const { actions } = ctx;
  const memo = { move: 'turntable', seconds: '6', size: '1280x720' };
  let modal = null;

  function open() {
    if (modal) {
      modal.focusFirst();
      return;
    }
    const st = { phase: 'form', ...memo, error: '', controller: null, stopping: false, frame: 0 };
    modal = showModal({
      title: 'Record a move', width: 540, canClose: () => st.phase !== 'running',
      onClose: () => { modal = null; },
    });

    function renderForm() {
      st.phase = 'form';
      modal.setTitle('Record a move');
      const group = uniq('mv');
      const radios = h('div', { class: 'radios', role: 'radiogroup', 'aria-label': 'Move' }, MOVES.map((m) => {
        const input = h('input', { class: 'radio__input', type: 'radio', name: group, value: m.value, checked: st.move === m.value });
        input.addEventListener('change', () => { st.move = memo.move = m.value; });
        return h('label', { class: 'radio' }, input, h('span', { class: 'radio__dot', 'aria-hidden': 'true' }), h('span', { class: 'radio__text' }, m.label));
      }));
      (radios.querySelector('input:checked') || radios.querySelector('input')).setAttribute('data-autofocus', '');
      const length = createSeg({
        items: LENGTHS, value: st.seconds, ariaLabel: 'Length', onChange: (v) => { st.seconds = memo.seconds = v; },
      });
      const size = createSeg({
        items: SIZES, value: st.size, ariaLabel: 'Size', onChange: (v) => { st.size = memo.size = v; },
      });
      replace(
        modal.body,
        field('Move', radios),
        field('Length', length.el),
        field('Size', size.el),
        st.error ? errorLine(st.error) : null,
        h('p', { class: 'note' }, '30 frames a second, MP4. Saved in Nano Banana 3 Studio\\exports.'),
      );
      modal.footer.replaceChildren(
        button('Cancel', { act: 'cancel', onClick: () => modal.close() }),
        button('Record', { kind: 'primary', act: 'submit', onClick: run }),
      );
      modal.sync();
      modal.focusFirst();
    }

    /** Builds the running view once, and returns the function that moves its numbers (the Stop button stays put). */
    function renderRunning(total) {
      st.phase = 'running';
      const frames = h('p', { class: 'frames', role: 'status' });
      const fill = h('div', { class: 'bar__fill' });
      const bar = h('div', { class: 'bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total) }, fill);
      const stop = button('Stop', { act: 'stop', onClick: () => {
        if (st.controller && !st.stopping) {
          st.stopping = true;
          setDisabled(stop, true);
          st.controller.abort();
        }
      } });
      modal.body.replaceChildren(frames, bar);
      modal.footer.replaceChildren(stop);
      modal.sync();
      return function update(frame, of) {
        const f = Math.min(frame, of);
        frames.textContent = 'Frame ' + f + ' of ' + of;
        fill.style.width = (of ? (f / of) * 100 : 0) + '%';
        bar.setAttribute('aria-valuenow', String(f));
        bar.setAttribute('aria-valuemax', String(of));
      };
    }

    function renderDone(res) {
      st.phase = 'done';
      modal.setTitle('Record a move');
      const [w, hh] = st.size.split('x').map(Number);
      const video = h('video', { class: 'vid', controls: true, loop: true, playsinline: true, src: res.url });
      const wrap = h('div', { class: 'vid-wrap' }, video);
      const copy = button('Copy path', { act: 'copy', onClick: async () => {
        try {
          await copyText(res.file);
          copy.replaceChildren(h('span', { class: 'btn__ico', html: icon('check'), 'aria-hidden': 'true' }), 'Copy path');
          setTimeout(() => { if (copy.isConnected) copy.replaceChildren('Copy path'); }, 1600);
        } catch (err) {
          toast(sentence(err), { kind: 'error' });
        }
      } });
      modal.body.replaceChildren(
        wrap,
        h('p', { class: 'saved' }, h('span', { class: 'saved__dot', 'aria-hidden': 'true' }), 'Saved ', h('span', { class: 'saved__path' }, res.file)),
      );
      modal.footer.replaceChildren(copy, button('Close', { act: 'close', onClick: () => modal.close() }));
      lockAspect(wrap, w / hh, 340);
      modal.sync();
      modal.focusFirst();
    }

    async function run() {
      const seconds = Number(st.seconds);
      const [w, hh] = st.size.split('x').map(Number);
      const total = seconds * FPS;
      st.error = '';
      st.frame = 0;
      st.stopping = false;
      st.controller = new AbortController();
      const update = renderRunning(total);
      update(0, total);
      try {
        const res = await actions.exportVideo({
          move: st.move, seconds, size: { w, h: hh }, signal: st.controller.signal,
          onProgress: (e) => {
            if (!modal || st.phase !== 'running' || !e) return;
            st.frame = Number(e.frame) || 0;
            update(st.frame, Number(e.total) || total);
          },
        });
        st.controller = null;
        if (modal) renderDone(res);
      } catch (err) {
        st.controller = null;
        if (!modal) return;
        st.error = st.stopping ? '' : sentence(err);
        renderForm();
      }
    }

    renderForm();
  }

  return { open, close: () => modal && modal.close() };
}

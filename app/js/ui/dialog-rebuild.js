// dialog-rebuild.js — "Rebuild with Nano Banana 3": the flat picture it will see, what changed, then Before | After.
import { h, money, sentence, setDisabled, uniq, replace, lockAspect } from './dom.js';
import { showModal } from './modal.js';
import { button, errorLine, field, spinner, statusLine } from './kit.js';
import { createSizeSeg, getSize } from './size.js';

/**
 * Creates the Rebuild dialog. It shares the Size choice (and its remembered value) with Generate and Split.
 * @param {{ctx: {store: object, actions: object}}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createRebuild({ ctx }) {
  const { store, actions } = ctx;
  let modal = null;

  /** The entries of `actions.changeSheet()`: an array of { id, name, what }. Anything else means "no list". */
  function readChanges() {
    let list = null;
    try { list = actions.changeSheet(); } catch { list = null; }
    if (!Array.isArray(list)) return [];
    return list.filter((c) => c && typeof c === 'object').map((c) => ({ name: String(c.name ?? ''), what: String(c.what ?? '') }));
  }

  function open() {
    if (modal) {
      modal.focusFirst();
      return;
    }
    const doc = store.state.doc;
    const docName = doc ? doc.name : 'Picture';
    const st = {
      phase: 'form', changes: readChanges(), extra: '', size: getSize(), error: '', running: false, abort: null, stopping: false,
    };
    modal = showModal({
      title: 'Rebuild with Nano Banana 3', width: 720, canClose: () => !st.running,
      onClose: () => { modal = null; },
    });

    // ---- form ----

    function renderForm() {
      st.phase = 'form';
      modal.setTitle('Rebuild with Nano Banana 3');
      const frame = doc ? doc.frame : { w: 4, h: 3 };
      const preview = h('div', { class: 'rebuild__preview' }, spinner());
      const extraId = uniq('rx');
      const list = h('ul', { class: 'changes', 'aria-label': 'What changed' }, st.changes.map((c) => h('li', { class: 'changes__row' },
        h('span', { class: 'changes__name', dir: 'auto' }, c.name),
        h('span', { class: 'changes__what', dir: 'auto' }, c.what))));
      list.hidden = st.changes.length === 0;
      // A plain read-only list: a click or a key never lands in it (a scrolling box would otherwise take the focus).
      list.setAttribute('tabindex', '-1');
      list.addEventListener('mousedown', (e) => e.preventDefault());
      const extra = h('input', {
        class: 'input', id: extraId, type: 'text', dir: 'auto', 'data-autofocus': '', placeholder: 'Optional. For example: make it evening.',
        autocomplete: 'off', spellcheck: 'false',
      });
      extra.value = st.extra;
      const size = createSizeSeg(st.size, (v) => { st.size = v; sync(); });
      const nothing = h('p', { class: 'note' }, 'Nothing has moved yet. Rebuild will only redraw the picture.');
      nothing.hidden = st.changes.length > 0;
      const keep = h('p', { class: 'note note--quiet' }, 'Nano Banana 3 gets this picture and is told to keep every part where it is.');
      const info = h('div', { class: 'dlg-info' });
      const cancel = button('Cancel', { act: 'cancel', onClick: () => modal.close() });
      const go = button('Rebuild', { kind: 'primary', act: 'submit', onClick: run });
      // While the call runs the footer holds Stop instead of Cancel and Rebuild; Stop aborts the call's signal.
      const stop = button('Stop', { act: 'stop', onClick: () => {
        if (st.abort && !st.stopping) {
          st.stopping = true;
          setDisabled(stop, true);
          st.abort.abort();
        }
      } });

      function sync() {
        extra.disabled = st.running;
        size.setDisabled(st.running);
        setDisabled(go, st.running);
        setDisabled(cancel, st.running);
        const want = st.running ? stop : cancel;
        if (modal.footer.firstElementChild !== want) modal.footer.replaceChildren(...(st.running ? [stop] : [cancel, go]));
        // The price and the call below read the same st.size, so the price shown is the price of the size sent.
        replace(info, st.running
          ? statusLine('Rebuilding the picture…')
          : [st.error ? errorLine(st.error) : null,
            h('p', { class: 'note' }, '1 call, about ' + money(actions.estimate('rebuild', { size: st.size })) + '. The result opens as a new picture.')]);
        modal.sync();
      }

      async function run() {
        if (st.running) return;
        st.running = true;
        st.error = '';
        st.stopping = false;
        st.abort = new AbortController();
        setDisabled(stop, false);
        sync();
        stop.focus();
        try {
          const res = await actions.rebuild({ extra: st.extra.trim(), size: st.size, signal: st.abort.signal });
          st.running = false;
          st.abort = null;
          if (modal) renderResult(res);
        } catch (err) {
          st.running = false;
          // Stop is the user's own choice: back to the form with everything typed, no error banner.
          const stopped = st.stopping || (Boolean(err) && !err.status && /^Stopped\./.test(String(err.message || '')));
          st.error = stopped ? '' : sentence(err);
          st.stopping = false;
          st.abort = null;
          if (modal) {
            sync();
            extra.focus();
          }
        }
      }

      extra.addEventListener('input', () => { st.extra = extra.value; });
      extra.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          run();
        }
      });
      modal.body.replaceChildren(h('div', { class: 'rebuild' },
        field('What it will see', preview),
        h('div', { class: 'rebuild__fields' },
          field('What changed', h('div', { class: 'stack' }, list, nothing, keep)),
          field('Anything else?', extra, { forId: extraId }),
          field('Size', size.el)),
      ), info);
      modal.footer.replaceChildren(cancel, go);
      sync();
      lockAspect(preview, frame.w / frame.h, 264);
      modal.focusFirst();
      actions.flatPreview(640).then((url) => {
        if (!preview.isConnected) return;
        preview.replaceChildren(h('img', { src: url, alt: 'The flat picture Nano Banana 3 will see' }));
      }).catch((err) => {
        if (preview.isConnected) preview.replaceChildren(h('p', { class: 'note' }, sentence(err)));
      });
    }

    // ---- result ----

    function renderResult(res) {
      st.phase = 'result';
      modal.setTitle('Rebuilt');
      const frame = doc ? doc.frame : { w: 4, h: 3 };
      const boxes = [];
      const shot = (label, url) => {
        const box = h('div', { class: 'ba__img' }, h('img', { src: url, alt: label }));
        boxes.push(box);
        return h('figure', { class: 'ba' }, box, h('figcaption', { class: 'ba__cap' }, label));
      };
      modal.body.replaceChildren(h('div', { class: 'ba-grid' }, shot('Before', res.before), shot('After', res.after)));
      for (const box of boxes) lockAspect(box, frame.w / frame.h, 340);
      modal.footer.replaceChildren(
        button('Close', { act: 'close', onClick: () => modal.close() }),
        button('Save PNG', { act: 'save', onClick: () => actions.saveDataURL(res.after, docName + ' rebuilt.png') }),
        button('Open the result', {
          kind: 'primary', act: 'open-result',
          onClick: () => {
            actions.newFromDataURL(res.after, docName + ' rebuilt');
            if (modal) modal.close();
          },
        }),
      );
      modal.sync();
      modal.focusFirst();
    }

    renderForm();
  }

  return { open, close: () => modal && modal.close() };
}

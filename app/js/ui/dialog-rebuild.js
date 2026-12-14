// dialog-rebuild.js — "Rebuild with Nano Banana 3": the flat picture it will see, what changed (read-only), then Before | After.
// Contract (CONTRACT.md §7): changeSheet() → [{ id, name, what }], shown and never sent; rebuild({ extra, size, signal }).
import { h, money, sentence, setDisabled, uniq, replace, lockAspect } from './dom.js';
import { showModal } from './modal.js';
import { button, errorLine, field, spinner, statusLine } from './kit.js';
import { createSizeSeg, getSize } from './size.js';

const STOPPED = 'Stopped.';

/**
 * Creates the Rebuild dialog. It shares the Size choice (and its remembered value) with Generate and Split.
 * @param {{ctx: {store: object, actions: object}}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createRebuild({ ctx }) {
  const { store, actions } = ctx;
  let modal = null;

  function open() {
    if (modal) {
      modal.focusFirst();
      return;
    }
    const doc = store.state.doc;
    const docName = doc ? doc.name : 'Picture';
    const changes = actions.changeSheet();
    const st = {
      phase: 'form', changes: Array.isArray(changes) ? changes : [], extra: '', size: getSize(), error: '', running: false,
      controller: null,
    };
    modal = showModal({
      title: 'Rebuild with Nano Banana 3', width: 720, canClose: () => !st.running,
      onClose: () => { modal = null; },
    });

    // ---- form ----

    function changeList() {
      const listId = uniq('rs');
      if (!st.changes.length) {
        return { id: listId, el: h('p', { class: 'note rebuild__nothing', id: listId }, 'Nothing has moved yet. Rebuild will only redraw the picture.') };
      }
      // Plain text, not a field: nothing here is sent, so nothing here can be edited, focused or typed into.
      const rows = st.changes.map((c) => h('li', { class: 'changes__row', dataset: { id: String(c.id || '') } },
        h('span', { class: 'changes__name', dir: 'auto' }, String(c.name || '')),
        h('span', { class: 'changes__what' }, String(c.what || ''))));
      // tabindex -1: Chrome makes a scrolling box keyboard-focusable on its own, and this one must stay out of the tab order.
      return { id: listId, el: h('ul', { class: 'changes', id: listId, 'aria-label': 'What changed', tabindex: '-1' }, rows) };
    }

    function renderForm() {
      st.phase = 'form';
      modal.setTitle('Rebuild with Nano Banana 3');
      const frame = doc ? doc.frame : { w: 4, h: 3 };
      const preview = h('div', { class: 'rebuild__preview' }, spinner());
      const extraId = uniq('rx');
      const list = changeList();
      const extra = h('input', {
        class: 'input', id: extraId, type: 'text', dir: 'auto', placeholder: 'Optional. For example: make it evening.',
        autocomplete: 'off', spellcheck: 'false', 'data-autofocus': '',
      });
      extra.value = st.extra;
      const size = createSizeSeg(st.size, (v) => { st.size = v; sync(); });
      const told = h('p', { class: 'changes__told' }, 'Nano Banana 3 gets this picture and is told to keep every part where it is.');
      const info = h('div', { class: 'dlg-info' });
      const cancel = button('Cancel', { act: 'cancel', onClick: () => modal.close() });
      const go = button('Rebuild', { kind: 'primary', act: 'submit', onClick: run });
      const stop = button('Stop', { act: 'stop', onClick: () => {
        if (st.controller && !st.controller.signal.aborted) {
          setDisabled(stop, true);
          st.controller.abort();
        }
      } });

      function sync() {
        extra.disabled = st.running;
        size.setDisabled(st.running);
        setDisabled(go, st.running);
        setDisabled(stop, false);
        // While the call runs the only way out is Stop (DESIGN.md §8, 14 Dec): Cancel and Rebuild make way for it.
        if (st.running) modal.footer.replaceChildren(stop);
        else modal.footer.replaceChildren(cancel, go);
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
        st.controller = new AbortController();
        const signal = st.controller.signal;
        sync();
        if (modal) stop.focus({ preventScroll: true });
        try {
          const res = await actions.rebuild({ extra: st.extra.trim(), size: st.size, signal });
          st.running = false;
          st.controller = null;
          if (signal.aborted) { if (modal) { sync(); extra.focus(); } return; }
          if (modal) renderResult(res);
        } catch (err) {
          st.running = false;
          st.controller = null;
          // The user's own Stop: back to the form with what they typed, no error banner (the action shows the note).
          st.error = signal.aborted || (err && err.message === STOPPED) ? '' : sentence(err);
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
          field('What changed', h('div', { class: 'stack changes-wrap' }, list.el, told)),
          field('Anything else?', extra, { forId: extraId }),
          field('Size', size.el)),
      ), info);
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

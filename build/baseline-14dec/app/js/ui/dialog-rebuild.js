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

  function open() {
    if (modal) {
      modal.focusFirst();
      return;
    }
    const doc = store.state.doc;
    const docName = doc ? doc.name : 'Picture';
    const st = {
      phase: 'form', sheet: String(actions.changeSheet() || ''), extra: '', size: getSize(), error: '', running: false,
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
      const sheetId = uniq('rs');
      const extraId = uniq('rx');
      const sheet = h('textarea', {
        class: 'textarea', id: sheetId, rows: 8, dir: 'auto', 'data-autofocus': '',
      });
      sheet.value = st.sheet;
      const extra = h('input', {
        class: 'input', id: extraId, type: 'text', dir: 'auto', placeholder: 'Optional. For example: make it evening.',
        autocomplete: 'off', spellcheck: 'false',
      });
      extra.value = st.extra;
      const size = createSizeSeg(st.size, (v) => { st.size = v; sync(); });
      const nothing = h('p', { class: 'note' }, 'Nothing has moved yet. Rebuild will only redraw the picture.');
      const info = h('div', { class: 'dlg-info' });
      const cancel = button('Cancel', { act: 'cancel', onClick: () => modal.close() });
      const go = button('Rebuild', { kind: 'primary', act: 'submit', onClick: run });

      function sync() {
        nothing.hidden = st.sheet.trim() !== '';
        sheet.disabled = st.running;
        extra.disabled = st.running;
        size.setDisabled(st.running);
        setDisabled(go, st.running);
        setDisabled(cancel, st.running);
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
        sync();
        try {
          const res = await actions.rebuild({ sheet: st.sheet.trim(), extra: st.extra.trim(), size: st.size });
          st.running = false;
          if (modal) renderResult(res);
        } catch (err) {
          st.running = false;
          st.error = sentence(err);
          if (modal) sync();
        }
      }

      sheet.addEventListener('input', () => { st.sheet = sheet.value; sync(); });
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
          field('What changed', h('div', { class: 'stack' }, sheet, nothing), { forId: sheetId }),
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

// dialog-split.js — "Split into layers": a parts list, then a progress list while Nano Banana 3 cuts each part out.
// Contract (CONTRACT.md §7.2): split() resolves { layers, cost, failed, plateFailed, stopped } or rejects with a sentence;
// after a partial result splitRetry({ onProgress, signal }) asks again for the missing pieces only (DESIGN.md §6, 14 Dec).
import { h, money, sentence, setDisabled, uniq, replace } from './dom.js';
import { icon } from './icons.js';
import { showModal } from './modal.js';
import { createSeg } from './widgets.js';
import { enableSortable } from './sortable.js';
import { button, errorLine, field, spinner, statusLine } from './kit.js';
import { createSizeSeg, getSize } from './size.js';

const CUTOUTS = [
  { value: 'auto', label: 'Automatic' },
  { value: 'green', label: 'Green screen' },
  { value: 'magenta', label: 'Magenta screen' },
  { value: 'blue', label: 'Blue screen' },
];
const STATE_WORDS = { waiting: 'Waiting', working: 'Cutting out…', done: 'Done', failed: 'Failed', stopped: 'Stopped' };
const MISSING_NOTE = 'Failed parts are missing from the layers until they are cut out.';
const KEPT = 'The finished parts were kept.';

/**
 * Creates the Split dialog.
 * @param {{ctx: {store: object, actions: object}, toast: Function}} env the shell pieces it needs.
 * @returns {{open: () => void, close: () => void}} the dialog.
 */
export function createSplit({ ctx, toast }) {
  const { store, actions } = ctx;
  const memo = { docId: null, rows: [], cutout: 'auto' };
  let modal = null;

  function open() {
    if (modal) {
      modal.focusFirst();
      return;
    }
    const doc = store.state.doc;
    const id = doc ? doc.id : null;
    if (memo.docId !== id) {
      memo.docId = id;
      memo.rows = [];
    }
    // The size is not kept here: all three picture dialogs share the one remembered size (size.js), 1K until picked.
    const st = {
      phase: 'form', rows: memo.rows.map((r) => ({ ...r })), size: getSize(), cutout: memo.cutout,
      detecting: false, detectError: '', progress: new Map(), submitted: [], error: '', controller: null, stopping: false,
      footerPhase: null, partial: null, retrying: false,
    };
    let sortable = null;
    modal = showModal({
      title: 'Split into layers', width: 660, canClose: () => st.phase !== 'running',
      onClose: () => { if (sortable) sortable.destroy(); modal = null; },
    });
    let partsEl = null;
    let info = null;
    let go = null;
    let findBtn = null;
    let addBtn = null;

    const valid = () => st.rows.filter((r) => r.name.trim());
    const remember = () => { memo.rows = st.rows.map((r) => ({ ...r })); memo.cutout = st.cutout; };

    // ---- form ----

    function partRow(r) {
      const name = h('input', {
        class: 'input part__name', type: 'text', placeholder: 'Name', dir: 'auto', 'aria-label': 'Part name', value: r.name,
        autocomplete: 'off', spellcheck: 'false',
      });
      const desc = h('input', {
        class: 'input part__desc', type: 'text', placeholder: 'What it looks like and where it is', dir: 'auto',
        'aria-label': 'Part description', value: r.description, autocomplete: 'off', spellcheck: 'false',
      });
      const rm = h('button', { class: 'iconbtn iconbtn--row part__remove', type: 'button', 'aria-label': 'Remove part', html: icon('close') });
      const row = h('div', { class: 'part', dataset: { key: r.key } },
        h('span', { class: 'part__grip', html: icon('grip'), 'aria-hidden': 'true' }), name, desc, rm);
      name.addEventListener('input', () => { r.name = name.value; remember(); updateInfo(); });
      desc.addEventListener('input', () => { r.description = desc.value; remember(); });
      rm.addEventListener('click', () => {
        const at = st.rows.indexOf(r);
        st.rows = st.rows.filter((x) => x !== r);
        remember();
        // The button that had the focus goes with the row: hand the focus to the part that took its place.
        const next = st.rows[Math.min(at, st.rows.length - 1)];
        renderParts(next ? next.key : null);
        if (!next && addBtn) addBtn.focus();
        updateInfo();
      });
      const move = (dir) => {
        const i = st.rows.indexOf(r);
        const j = i + dir;
        if (j < 0 || j >= st.rows.length) return;
        st.rows.splice(i, 1);
        st.rows.splice(j, 0, r);
        remember();
        renderParts(r.key, document.activeElement === desc ? 'desc' : 'name');
      };
      for (const input of [name, desc]) {
        input.addEventListener('keydown', (e) => {
          if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
            e.preventDefault();
            move(e.key === 'ArrowUp' ? -1 : 1);
          }
        });
      }
      name.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          desc.focus();
        }
      });
      desc.addEventListener('keydown', (e) => {
        if (e.key !== 'Enter') return;
        e.preventDefault();
        if (st.rows[st.rows.length - 1] === r && r.name.trim()) addPart();
      });
      return row;
    }

    function renderParts(focusKey, which = 'name') {
      partsEl.replaceChildren(...st.rows.map(partRow));
      partsEl.classList.toggle('is-empty', st.rows.length === 0);
      if (focusKey) {
        const row = partsEl.querySelector('[data-key="' + focusKey + '"]');
        const el = row && row.querySelector(which === 'desc' ? '.part__desc' : '.part__name');
        if (el) el.focus();
      }
    }

    function addPart() {
      const r = { key: uniq('pt'), name: '', description: '' };
      st.rows.push(r);
      remember();
      renderParts(r.key);
      updateInfo();
      partsEl.scrollTop = partsEl.scrollHeight;
    }

    async function detect() {
      if (st.detecting) return;
      st.detecting = true;
      st.detectError = '';
      updateInfo();
      try {
        const found = await actions.detectParts();
        if (!modal) return;
        st.rows = (Array.isArray(found) ? found : []).map((p) => ({
          key: uniq('pt'), name: String(p.name || ''), description: String(p.description || ''),
        }));
        remember();
        renderParts();
      } catch (err) {
        st.detectError = sentence(err);
      }
      st.detecting = false;
      if (modal) updateInfo();
    }

    function updateInfo() {
      if (st.phase !== 'form' || !info) return;
      const parts = valid().length;
      const n = parts + 1;
      setDisabled(findBtn, st.detecting);
      setDisabled(addBtn, st.detecting);
      go.textContent = parts ? 'Split into ' + n + ' layers' : 'Split into layers';
      setDisabled(go, parts === 0 || st.detecting);
      let line;
      if (st.detecting) line = statusLine('Looking for the parts…');
      else if (parts === 0) line = h('p', { class: 'note' }, 'Add at least one part.');
      else line = h('p', { class: 'note' }, n + ' calls, about ' + money(actions.estimate('split', { size: st.size, parts })) + '.');
      replace(info, st.detectError ? errorLine(st.detectError) : null, line);
    }

    function renderForm() {
      if (sortable) sortable.destroy();
      st.phase = 'form';
      st.footerPhase = null;
      partsEl = h('div', { class: 'parts', role: 'list' });
      info = h('div', { class: 'dlg-info' });
      findBtn = button('Find the parts for me', { act: 'detect', onClick: detect });
      addBtn = button('Add a part', { kind: 'ghost', act: 'add-part', onClick: addPart });
      const size = createSizeSeg(st.size, (v) => { st.size = v; updateInfo(); });
      const cut = createSeg({
        items: CUTOUTS, value: st.cutout, ariaLabel: 'Cut-out', onChange: (v) => { st.cutout = v; remember(); },
      });
      go = button('Split into layers', { kind: 'primary', act: 'submit', onClick: run });
      modal.setTitle('Split into layers');
      modal.body.replaceChildren(
        h('p', { class: 'dlg-intro' }, 'Nano Banana 3 cuts each part out and repaints the background behind it.'),
        field('Parts, nearest first', h('div', { class: 'parts-wrap' }, partsEl, h('div', { class: 'parts__tools' }, findBtn, addBtn))),
        h('div', { class: 'field-row' }, field('Size', size.el), field('Cut-out', cut.el)),
        info,
      );
      modal.footer.replaceChildren(button('Cancel', { act: 'cancel', onClick: () => modal.close() }), go);
      sortable = enableSortable(partsEl, {
        itemSel: '.part', handleSel: '.part__grip',
        onReorder: (from, to) => {
          const [moved] = st.rows.splice(from, 1);
          st.rows.splice(to, 0, moved);
          remember();
          renderParts();
        },
      });
      renderParts();
      updateInfo();
      modal.sync();
      modal.focusFirst();
    }

    // ---- running ----

    function progressRows() {
      return st.submitted.map((p, i) => ({ key: i, label: p.name })).concat([{ key: 'background', label: 'Background' }]);
    }

    function renderProgress() {
      const rows = progressRows();
      const done = rows.filter((r) => (st.progress.get(r.key) || {}).state === 'done').length;
      const list = h('ul', { class: 'progress' }, rows.map((r) => {
        const p = st.progress.get(r.key) || { state: 'waiting' };
        const ico = p.state === 'working' ? spinner()
          : p.state === 'done' ? h('span', { class: 'prow__ico', html: icon('check'), 'aria-hidden': 'true' })
            : p.state === 'failed' ? h('span', { class: 'prow__ico', html: icon('warning'), 'aria-hidden': 'true' })
              : p.state === 'stopped' ? h('span', { class: 'prow__ico', html: icon('close'), 'aria-hidden': 'true' })
                : h('span', { class: 'prow__dot', 'aria-hidden': 'true' });
        return h('li', { class: 'prow is-' + p.state, dataset: { part: String(r.key) } },
          ico,
          h('span', { class: 'prow__text' }, h('span', { class: 'prow__name', dir: 'auto' }, r.label),
            p.state === 'failed' && p.error ? h('span', { class: 'prow__err' }, p.error) : null),
          h('span', { class: 'prow__state' }, STATE_WORDS[p.state] || STATE_WORDS.waiting));
      }));
      const asked = st.retrying ? rows.filter((r) => (st.progress.get(r.key) || {}).asked).length : rows.length;
      const doneAsked = st.retrying ? rows.filter((r) => { const p = st.progress.get(r.key) || {}; return p.asked && p.state === 'done'; }).length : done;
      let foot = null;
      if (st.phase === 'running') foot = statusLine('Cutting out ' + doneAsked + ' of ' + asked + '…');
      else if (st.phase === 'error') foot = errorLine(st.error);
      else if (st.phase === 'partial') foot = partialInfo();
      replace(modal.body, list, foot);
      // The footer is only rebuilt when the phase changes, so a click on Stop is never lost to a progress update.
      if (st.footerPhase !== st.phase) {
        st.footerPhase = st.phase;
        if (st.phase === 'running') {
          const stop = button('Stop', { act: 'stop', onClick: () => {
            if (st.controller && !st.stopping) {
              st.stopping = true;
              setDisabled(stop, true);
              st.controller.abort();
            }
          } });
          modal.footer.replaceChildren(stop);
        } else if (st.phase === 'error') {
          modal.footer.replaceChildren(
            button('Close', { act: 'close', onClick: () => modal.close() }),
            button('Try again', { kind: 'primary', act: 'retry', onClick: renderForm }),
          );
        } else if (st.phase === 'partial' && actions.canRetrySplit()) {
          modal.footer.replaceChildren(
            button('Close', { act: 'close', onClick: () => modal.close() }),
            button('Try the failed parts again', { kind: 'primary', act: 'retry-failed', onClick: retry }),
          );
        } else {
          modal.footer.replaceChildren(button('Close', { kind: 'primary', act: 'close', onClick: () => modal.close() }));
        }
      }
      modal.sync();
    }

    function onProgress(ev) {
      if (!ev || ev.part === undefined || st.phase !== 'running' || !modal) return;
      const was = st.progress.get(ev.part) || {};
      st.progress.set(ev.part, { state: ev.state, error: ev.error ? sentence(ev.error, '') : '', asked: was.asked });
      renderProgress();
    }

    /** The keys of the rows that are not in the picture yet: the pieces "Try the failed parts again" asks for. */
    function missingKeys() {
      return progressRows().map((r) => r.key).filter((k) => (st.progress.get(k) || {}).state !== 'done');
    }

    /** Under the list of a partial result: the note, the service's sentence, and the price of asking again. */
    function partialInfo() {
      const res = st.partial || {};
      const n = missingKeys().length;
      const anyPart = missingKeys().some((k) => k !== 'background');
      const can = actions.canRetrySplit();
      return h('div', { class: 'dlg-info' },
        res.error ? errorLine(res.error) : null,
        res.stopped ? errorLine(String(res.stopped).trim() + ' ' + KEPT) : null,
        anyPart ? h('p', { class: 'note' }, MISSING_NOTE) : null,
        can && n ? h('p', { class: 'note split__price' }, n + (n === 1 ? ' call' : ' calls') + ', about '
          + money(actions.estimate('split', { size: st.size, parts: n - 1 })) + '.') : null);
    }

    /** A run ended with some pieces in the picture and some not: keep the list and offer to ask again. */
    function showPartial(res, error) {
      st.partial = { stopped: res ? res.stopped : null, error: error || '' };
      // Whatever did not finish reads Failed; a row the run never reached keeps its grey Stopped.
      for (const [key, p] of st.progress) {
        if (p.state === 'working' || p.state === 'waiting') st.progress.set(key, { ...p, state: 'failed' });
      }
      if (res) {
        st.submitted.forEach((part, i) => {
          const p = st.progress.get(i) || {};
          if (res.failed && res.failed.includes(part.name) && p.state === 'done') st.progress.set(i, { ...p, state: 'failed' });
        });
        if (res.plateFailed && (st.progress.get('background') || {}).state === 'done') {
          st.progress.set('background', { ...st.progress.get('background'), state: 'failed' });
        }
      }
      st.phase = 'partial';
      st.retrying = false;
      renderProgress();
      const primary = modal.footer.querySelector('[data-act="retry-failed"]') || modal.footer.querySelector('[data-act="close"]');
      if (primary) primary.focus({ preventScroll: true });
    }

    async function retry() {
      if (st.phase !== 'partial' || !actions.canRetrySplit()) return;
      const keys = new Set(missingKeys());
      for (const [key, p] of st.progress) {
        st.progress.set(key, keys.has(key) ? { state: 'waiting', error: '', asked: true } : { ...p, asked: false });
      }
      st.phase = 'running';
      st.retrying = true;
      st.stopping = false;
      st.controller = new AbortController();
      renderProgress();
      try {
        const res = await actions.splitRetry({ onProgress, signal: st.controller.signal });
        st.controller = null;
        if (!modal) return;
        const left = (res && Array.isArray(res.failed) ? res.failed.length : 0) + (res && res.plateFailed ? 1 : 0);
        if (res && res.layers) toast(res.layers === 1 ? '1 layer added' : res.layers + ' layers added', { kind: 'ok' });
        if (left === 0) {
          modal.close();
          return;
        }
        showPartial(res);
      } catch (err) {
        st.controller = null;
        if (!modal) return;
        // The user's Stop (or a failure where nothing came back): nothing was added, so the last partial view returns.
        const mine = st.stopping;
        st.stopping = false;
        for (const [key, p] of st.progress) if (p.asked && p.state !== 'done' && p.state !== 'failed') st.progress.set(key, { ...p, state: mine ? 'stopped' : 'failed' });
        showPartial(null, mine ? '' : sentence(err));
      }
    }

    async function run() {
      const parts = valid().map((r) => ({ name: r.name.trim(), description: r.description.trim() }));
      if (!parts.length || st.phase !== 'form') return;
      remember();
      st.submitted = parts;
      st.progress = new Map([...parts.map((_, i) => [i, { state: 'waiting' }]), ['background', { state: 'waiting' }]]);
      st.phase = 'running';
      st.stopping = false;
      st.error = '';
      st.controller = new AbortController();
      if (sortable) sortable.destroy();
      sortable = null;
      renderProgress();
      try {
        const res = await actions.split({
          parts, size: st.size, cutout: st.cutout, onProgress, signal: st.controller.signal,
        });
        st.controller = null;
        if (!modal) return;
        const failed = res && Array.isArray(res.failed) ? res.failed : [];
        const k = failed.length + (res && res.plateFailed ? 1 : 0);
        toast('Split into ' + (res ? res.layers : '') + ' layers · ' + money(res ? res.cost : 0) + (k ? ' · ' + k + ' failed' : ''), { kind: 'ok' });
        if (k === 0) {
          modal.close();
          return;
        }
        showPartial(res);
      } catch (err) {
        st.controller = null;
        if (!modal) return;
        // Stop is the user's own choice: back to the form with the parts as they were, no error to read.
        if (st.stopping) {
          st.stopping = false;
          renderForm();
          return;
        }
        st.error = sentence(err);
        st.phase = 'error';
        // The run is over: a part that was in flight did not finish, so it stops spinning and reads Failed.
        for (const [key, p] of st.progress) if (p.state === 'working') st.progress.set(key, { ...p, state: 'failed' });
        renderProgress();
      }
    }

    renderForm();
  }

  return { open, close: () => modal && modal.close() };
}

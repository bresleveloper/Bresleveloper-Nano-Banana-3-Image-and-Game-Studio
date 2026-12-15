// dialog-split.js — "Split into layers": a parts list, then a progress list while Nano Banana 3 cuts each part out.
// Contract (CONTRACT.md §7.2): split() resolves { layers, cost, failed, failedIdx } or rejects with a sentence.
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
const NOTE_FAILED = 'Failed parts are missing from the layers until they are cut out.';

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
      footerPhase: null, stoppedSentence: '', retryKeys: null, retryError: '', retryable: [], plateFailed: false,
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
      // While a retry runs the count is over the pieces being asked again, not over every row.
      const counted = st.retryKeys ? rows.filter((r) => st.retryKeys.has(r.key)) : rows;
      const done = counted.filter((r) => (st.progress.get(r.key) || {}).state === 'done').length;
      const list = h('ul', { class: 'progress' }, rows.map((r) => {
        const p = st.progress.get(r.key) || { state: 'waiting' };
        const ico = p.state === 'working' ? spinner()
          : p.state === 'done' ? h('span', { class: 'prow__ico', html: icon('check'), 'aria-hidden': 'true' })
            : p.state === 'failed' ? h('span', { class: 'prow__ico', html: icon('warning'), 'aria-hidden': 'true' })
              : h('span', { class: 'prow__dot', 'aria-hidden': 'true' });
        return h('li', { class: 'prow is-' + p.state, dataset: { part: String(r.key) } },
          ico,
          h('span', { class: 'prow__text' }, h('span', { class: 'prow__name', dir: 'auto' }, r.label),
            p.state === 'failed' && p.error ? h('span', { class: 'prow__err' }, p.error) : null),
          h('span', { class: 'prow__state' }, STATE_WORDS[p.state] || STATE_WORDS.waiting));
      }));
      let foot = null;
      if (st.phase === 'running') foot = statusLine('Cutting out ' + done + ' of ' + counted.length + '…');
      else if (st.phase === 'error') foot = errorLine(st.error);
      else if (st.phase === 'done') {
        const lines = [];
        if (st.stoppedSentence) lines.push(errorLine(st.stoppedSentence + ' The finished parts were kept.'));
        if (st.retryError) lines.push(errorLine(st.retryError));
        if (rows.some((r) => r.key !== 'background' && (st.progress.get(r.key) || {}).state === 'failed')) {
          lines.push(h('p', { class: 'note' }, NOTE_FAILED));
        }
        if (st.retryable.length) {
          const n = st.retryable.length;
          lines.push(h('p', { class: 'note' }, n + (n === 1 ? ' call' : ' calls') + ', about ' + money(actions.estimate('split', { size: st.size, parts: n - 1 })) + '.'));
        }
        foot = h('div', { class: 'dlg-info' }, lines);
      }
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
        } else if (st.retryable.length) {
          modal.footer.replaceChildren(
            button('Close', { act: 'close', onClick: () => modal.close() }),
            button('Try the failed parts again', { kind: 'primary', act: 'retry-failed', onClick: retryFailed }),
          );
        } else {
          modal.footer.replaceChildren(button('Close', { kind: 'primary', act: 'close', onClick: () => modal.close() }));
        }
      }
      modal.sync();
    }

    function onProgress(ev) {
      if (!ev || st.phase !== 'running' || !modal) return;
      st.progress.set(ev.part, { state: ev.state, error: ev.error ? sentence(ev.error, '') : '' });
      renderProgress();
    }

    /**
     * Reads a split result into the rows. Returns true when something is still missing (the partial-result state).
     * `only` is the Set of row keys that were asked this time (null = every row).
     */
    function settle(res, only) {
      // Failed parts travel by index (two parts can share a name). An older result with names only falls back to the names.
      const failedIdx = res && Array.isArray(res.failedIdx) ? new Set(res.failedIdx) : null;
      const failedNames = res && Array.isArray(res.failed) ? res.failed : [];
      st.stoppedSentence = res && typeof res.stopped === 'string' ? res.stopped : '';
      st.plateFailed = Boolean(res && res.plateFailed);
      st.retryError = '';
      const keys = [...st.submitted.map((_, i) => i), 'background'];
      for (const key of keys) {
        if (only && !only.has(key)) continue;
        const p = st.progress.get(key) || { state: 'waiting' };
        const named = key === 'background' ? st.plateFailed : failedIdx ? failedIdx.has(key) : failedNames.includes(st.submitted[key].name);
        // A row that is not done by now either failed or never ran (the run stopped before it).
        if (p.state === 'done' && !named) continue;
        if (named) st.progress.set(key, { state: p.state === 'stopped' ? 'stopped' : 'failed', error: p.error || '' });
        else if (p.state === 'waiting' || p.state === 'working') st.progress.set(key, { state: 'stopped', error: '' });
      }
      // Exactly the pieces that would be asked again: every part not done, the background when it failed.
      st.retryable = keys.filter((key) => {
        const state = (st.progress.get(key) || {}).state;
        return key === 'background' ? st.plateFailed && state !== 'done' : state !== 'done';
      });
      return st.retryable.length > 0 || Boolean(st.stoppedSentence);
    }

    async function retryFailed() {
      if (st.phase !== 'done' || !st.retryable.length) return;
      const keys = new Set(st.retryable);
      const before = new Map(st.progress);
      st.retryKeys = keys;
      for (const key of keys) st.progress.set(key, { state: 'waiting' });
      st.phase = 'running';
      st.stopping = false;
      st.retryError = '';
      st.controller = new AbortController();
      st.footerPhase = null;
      renderProgress();
      try {
        const res = await actions.splitRetry({ onProgress, signal: st.controller.signal });
        st.controller = null;
        if (!modal) return;
        const lost = res && Array.isArray(res.failed) ? res.failed.length + (res.plateFailed ? 1 : 0) : 0;
        const more = settle(res, keys);
        st.retryKeys = null;
        toast('Added ' + (res ? res.layers : '') + (res && res.layers === 1 ? ' layer' : ' layers') + ' · ' + money(res ? res.cost : 0) + (lost ? ' · ' + lost + ' failed' : ''), { kind: 'ok' });
        if (!more) {
          modal.close();
          return;
        }
        st.footerPhase = null;
        st.phase = 'done';
        renderProgress();
      } catch (err) {
        st.controller = null;
        st.retryKeys = null;
        if (!modal) return;
        // Stop or a failure: the rows go back to what they were before, nothing finished is lost.
        st.progress = before;
        const stopped = st.stopping || (Boolean(err) && !err.status && /^Stopped\./.test(String(err.message || '')));
        st.stopping = false;
        st.retryError = stopped ? '' : sentence(err);
        if (!stopped && /^Nothing to try again\./.test(st.retryError)) st.retryable = [];
        st.footerPhase = null;
        st.phase = 'done';
        renderProgress();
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
      st.stoppedSentence = '';
      st.retryError = '';
      st.retryable = [];
      st.retryKeys = null;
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
        const lost = failed.length + (res && res.plateFailed ? 1 : 0);
        toast('Split into ' + (res ? res.layers : '') + ' layers · ' + money(res ? res.cost : 0) + (lost ? ' · ' + lost + ' failed' : ''), { kind: 'ok' });
        if (!settle(res, null)) {
          modal.close();
          return;
        }
        st.footerPhase = null;
        st.phase = 'done';
        renderProgress();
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

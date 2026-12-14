// SMOKE-hook.js - runs inside the studio page before the studio's own scripts (installed with
// Page.addScriptToEvaluateOnNewDocument by SMOKE-run.mjs).
//
// 1. A PASSIVE recorder around fetch: every POST to /api/image and /api/detect still goes to the REAL server;
//    the request (without picture data) and the full answer are kept in window.__rec so the runner can save them.
// 2. A budget guard: window.__rec.allow.image / .detect say how many paid calls may still go out. At 0 the call is
//    answered with a 403 right here and never reaches the server, so a bug or a retry loop cannot spend money.
// 3. A UI watcher: polls what the user can read (toasts, busy chip, spend meter, dialog title, notes, progress, banner)
//    every 100 ms and logs each change with a time stamp.
(() => {
  if (window.__rec) return;
  const realFetch = window.fetch.bind(window);
  const T0 = performance.now();
  const now = () => Math.round(performance.now() - T0);
  const rec = (window.__rec = { calls: [], pics: {}, allow: { image: 0, detect: 0 }, ui: [], T0: Date.now() });

  const hash = (s) => {
    let h = 2166136261;
    for (let i = 0; i < s.length; i += 7) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return (h >>> 0).toString(16);
  };

  window.fetch = async function smokeFetch(input, init) {
    init = init || {};
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    const method = String(init.method || (typeof input !== 'string' && input.method) || 'GET').toUpperCase();
    const paid = method === 'POST' && (url.pathname === '/api/image' || url.pathname === '/api/detect');
    if (!paid) return realFetch(input, init);
    const kind = url.pathname === '/api/image' ? 'image' : 'detect';
    let body = null;
    try { body = JSON.parse(init.body); } catch { body = null; }
    const images = body && Array.isArray(body.images) ? body.images : (body && typeof body.image === 'string' ? [body.image] : []);
    const entry = {
      n: rec.calls.length + 1, kind, t0: now(),
      purpose: (body && body.purpose) || null, background: (body && body.background) || null,
      size: (body && body.size) || null, aspect: (body && body.aspect) || null,
      prompt: (body && body.prompt) || null,
      images: images.length, imageChars: images.map((s) => s.length), imageHash: images.map(hash),
      imageHead: images.map((s) => s.slice(0, 30)),
      status: null, ms: null, error: null, cost: null, mediaType: null, usage: null, answerChars: null, refused: false,
    };
    rec.calls.push(entry);
    if (!(rec.allow[kind] > 0)) {
      entry.refused = true;
      entry.status = 403;
      entry.error = 'SMOKE guard: no paid call is allowed right now.';
      return new Response(JSON.stringify({ error: entry.error }), { status: 403, headers: { 'Content-Type': 'application/json' } });
    }
    rec.allow[kind] -= 1;
    const started = performance.now();
    let res;
    try {
      res = await realFetch(input, init);
    } catch (e) {
      entry.status = 0;
      entry.error = String(e && e.message ? e.message : e);
      entry.ms = Math.round(performance.now() - started);
      throw e;
    }
    entry.status = res.status;
    try {
      const text = await res.clone().text();
      entry.ms = Math.round(performance.now() - started);
      entry.answerChars = text.length;
      let j = null;
      try { j = JSON.parse(text); } catch { j = null; }
      if (j) {
        if (typeof j.error === 'string') entry.error = j.error;
        if (typeof j.cost === 'number') entry.cost = j.cost;
        if (typeof j.mediaType === 'string') entry.mediaType = j.mediaType;
        if (j.usage) entry.usage = j.usage;
        if (typeof j.image === 'string') rec.pics[entry.n] = j.image;
        if (kind === 'detect') entry.detect = { parts: j.parts, background: j.background };
        if (typeof j.ms === 'number') entry.serverMs = j.ms;
      } else {
        entry.error = entry.error || ('not JSON: ' + text.slice(0, 120));
      }
    } catch (e) {
      entry.error = entry.error || ('could not read the answer: ' + String(e && e.message ? e.message : e));
    }
    return res;
  };

  // ---- what the user can read, with time stamps ----
  const q = (s) => document.querySelector(s);
  const txt = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : '');
  const read = {
    toasts: () => [...document.querySelectorAll('#toasts .toast')].map((t) => {
      const m = t.querySelector('.toast__msg');
      const a = t.querySelector('.toast__action');
      return (t.classList.contains('toast--error') ? '[error] ' : '') + (m ? m.textContent : '') + (a ? ' [button: ' + a.textContent + ']' : '');
    }).join(' || '),
    busy: () => {
      const e = document.getElementById('busy');
      return e && !e.hidden && getComputedStyle(e).display !== 'none' ? txt(e) : '';
    },
    spend: () => { const e = document.getElementById('spendBtn'); return e ? e.textContent.trim() : ''; },
    modalTitle: () => txt(q('#modalRoot .modal__title')),
    dlgInfo: () => txt(q('#modalRoot .dlg-info')),
    progress: () => txt(q('#modalRoot .progress')),
    banner: () => [...document.querySelectorAll('#modalRoot .msg--error')].map(txt).join(' || '),
    footer: () => [...document.querySelectorAll('#modalRoot .modal__footer button')].map((b) => b.textContent.trim() + (b.disabled || b.getAttribute('aria-disabled') === 'true' ? ' (off)' : '')).join(' | '),
  };
  const last = {};
  setInterval(() => {
    for (const [k, f] of Object.entries(read)) {
      let v = '';
      try { v = f(); } catch { v = ''; }
      if (v !== (last[k] === undefined ? '' : last[k])) {
        last[k] = v;
        rec.ui.push({ t: now(), at: new Date().toISOString().slice(11, 23), region: k, text: v });
      }
    }
  }, 100);
})();

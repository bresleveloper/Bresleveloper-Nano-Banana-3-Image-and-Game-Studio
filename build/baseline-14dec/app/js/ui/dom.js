// dom.js — small DOM helpers shared by every UI module (no framework).

const PROP_KEYS = new Set(['value', 'checked', 'disabled', 'selected', 'textContent']);
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
let counter = 0;

/**
 * Sets attributes, properties, styles and listeners on an element.
 * Keys: class, style (string or object, `--x` custom properties allowed), dataset, on (event map),
 * html (trusted markup only), tip / tipSide (tooltip), value/checked/disabled/selected (properties);
 * anything else is an attribute. `false`, null and undefined skip the key; `aria-*` booleans become strings.
 * @param {Element} el the element to change.
 * @param {object} props the properties to apply.
 * @returns {Element} el.
 */
export function setProps(el, props) {
  for (const [key, val] of Object.entries(props)) {
    if (key.startsWith('aria-') && typeof val === 'boolean') {
      el.setAttribute(key, String(val));
      continue;
    }
    if (val === undefined || val === null || val === false) continue;
    if (key === 'class') {
      el.className = val;
    } else if (key === 'style') {
      if (typeof val === 'string') el.style.cssText = val;
      else for (const [k, v] of Object.entries(val)) {
        if (k.startsWith('--')) el.style.setProperty(k, v);
        else el.style[k] = v;
      }
    } else if (key === 'dataset') {
      Object.assign(el.dataset, val);
    } else if (key === 'on') {
      for (const [ev, fn] of Object.entries(val)) el.addEventListener(ev, fn);
    } else if (key === 'html') {
      el.innerHTML = val;
    } else if (key === 'tip') {
      el.dataset.tip = val;
    } else if (key === 'tipSide') {
      el.dataset.tipSide = val;
    } else if (PROP_KEYS.has(key)) {
      el[key] = val;
    } else if (val === true) {
      el.setAttribute(key, '');
    } else {
      el.setAttribute(key, String(val));
    }
  }
  return el;
}

/**
 * Appends children: nodes as they are, strings and numbers as text, arrays flattened, falsy values skipped.
 * @param {Element|DocumentFragment} el the parent.
 * @param {Array} children what to append.
 * @returns {Element|DocumentFragment} el.
 */
export function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c === null || c === undefined || c === false || c === true) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

/**
 * Creates an element: `h('button', { class: 'btn', on: { click } }, 'Open')`.
 * @param {string} tag the tag name.
 * @param {object|null} [props] see setProps.
 * @param {...*} children see append.
 * @returns {HTMLElement} the new element.
 */
export function h(tag, props, ...children) {
  const el = document.createElement(tag);
  if (props) setProps(el, props);
  return append(el, children);
}

/**
 * Replaces every child of an element. Same rules as append: null and false are skipped, arrays are flattened.
 * (Element.replaceChildren would turn a null into the text "null".)
 * @param {Element} el the parent.
 * @param {...*} children what to put in it.
 * @returns {Element} el.
 */
export function replace(el, ...children) {
  el.replaceChildren();
  return append(el, children);
}

/**
 * Removes every child of an element.
 * @param {Element} el the element to empty.
 * @returns {Element} el.
 */
export function clear(el) {
  el.replaceChildren();
  return el;
}

/**
 * Limits a number to a range.
 * @param {number} v the value.
 * @param {number} lo lowest result.
 * @param {number} hi highest result.
 * @returns {number} v or the nearer limit.
 */
export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

/**
 * Rounds to a number of decimals without float noise.
 * @param {number} v the value.
 * @param {number} [decimals=0] digits after the point.
 * @returns {number} the rounded value (never -0).
 */
export function roundTo(v, decimals = 0) {
  const f = 10 ** decimals;
  const r = Math.round((v + Number.EPSILON * Math.sign(v)) * f) / f;
  return r === 0 ? 0 : r;
}

/**
 * Formats money the way the whole app does: `$0.00`, and `under $0.01` between zero and one cent.
 * @param {number} n dollars.
 * @returns {string} the text.
 */
export function money(n) {
  const v = Number(n);
  if (!Number.isFinite(v) || v <= 0) return '$0.00';
  if (v < 0.01) return 'under $0.01';
  return '$' + v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

/**
 * Makes an id that is unique on the page.
 * @param {string} [prefix='ui'] text in front of the number.
 * @returns {string} for example 'ui12'.
 */
export function uniq(prefix = 'ui') {
  counter += 1;
  return prefix + counter;
}

/**
 * True when the element is a place the user types text.
 * @param {EventTarget|null} t an event target.
 * @returns {boolean} true for input, textarea, select and contenteditable.
 */
export function isTyping(t) {
  if (!t || !t.tagName) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable === true;
}

/**
 * Lists the visible, tabbable elements inside a root, in DOM order.
 * @param {Element} root where to look.
 * @returns {HTMLElement[]} the focusable elements.
 */
export function focusables(root) {
  return [...root.querySelectorAll(FOCUSABLE)].filter((el) => el.getClientRects().length > 0 && el.tabIndex >= 0);
}

/**
 * Marks a control disabled without removing it from the pointer path, so its tooltip still shows.
 * @param {HTMLElement} el the control.
 * @param {boolean} on true to disable.
 */
export function setDisabled(el, on) {
  if (on) el.setAttribute('aria-disabled', 'true');
  else el.removeAttribute('aria-disabled');
  el.classList.toggle('is-disabled', Boolean(on));
}

/**
 * @param {HTMLElement} el a control.
 * @returns {boolean} true when setDisabled(el, true) is in effect.
 */
export function isDisabled(el) {
  return el.getAttribute('aria-disabled') === 'true';
}

/**
 * Adds a click handler that ignores clicks while the control is disabled.
 * @param {HTMLElement} el the control.
 * @param {Function} fn called with the click event.
 * @returns {HTMLElement} el.
 */
export function onPress(el, fn) {
  el.addEventListener('click', (e) => {
    if (isDisabled(el)) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    fn(e);
  });
  return el;
}

/**
 * Gives a box the height of its width divided by `ratio`, in whole pixels, and keeps it so when the width changes.
 * CSS aspect-ratio leaves fractions, which push everything below the box onto half pixels.
 * @param {HTMLElement} el the box (border-box sizing).
 * @param {number} ratio width / height of the picture it frames.
 * @param {number} [max=Infinity] tallest it may get, in px.
 * @returns {void}
 */
export function lockAspect(el, ratio, max = Infinity) {
  if (!(ratio > 0)) return;
  const fit = () => {
    const w = el.offsetWidth;
    if (w > 0) el.style.height = Math.min(max, Math.round(w / ratio)) + 'px';
  };
  fit();
  if (typeof ResizeObserver === 'function') new ResizeObserver(fit).observe(el);
}

/**
 * Turns a thrown value (an Error, or a plain string) into a sentence for the user.
 * @param {*} err what was thrown.
 * @param {string} [fallback] the sentence when err has no message.
 * @returns {string} a sentence.
 */
export function sentence(err, fallback = 'Something went wrong. Try again.') {
  if (typeof err === 'string') return err.trim() || fallback;
  const m = err && typeof err.message === 'string' ? err.message.trim() : '';
  return m || fallback;
}

/**
 * Formats a call-log time: local HH:MM, with "D MMM" in front when it is not today.
 * @param {string|number|Date} when an ISO string, a timestamp or a Date.
 * @param {Date} [now] the clock, for tests.
 * @returns {string} the text, or an empty string for an invalid date.
 */
export function formatWhen(when, now = new Date()) {
  const d = new Date(when);
  if (Number.isNaN(d.getTime())) return '';
  const hm = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  if (d.toDateString() === now.toDateString()) return hm;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  return d.getDate() + ' ' + months[d.getMonth()] + ' ' + hm;
}

/**
 * Last path segment of a Windows or POSIX path.
 * @param {string} path a file path.
 * @returns {string} the file name.
 */
export function baseName(path) {
  return String(path ?? '').split(/[\\/]/).filter(Boolean).pop() || '';
}

/**
 * True when the user asked the OS for less motion, or the page is in a still-capture mode.
 * @returns {boolean} true to skip animation.
 */
export function reducedMotion() {
  return document.documentElement.dataset.motion === 'off'
    || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
}

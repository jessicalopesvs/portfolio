/**
 * Shared helpers: a tiny DOM builder, an app-wide event bus, data loading,
 * safe localStorage, media-query helpers and URL sanitising.
 */

/* ------------------------------------------------------------------ bus -- */

/** App-wide event bus (window manager, media coordination, iframe focus). */
export const bus = new EventTarget();

export function emit(type, detail) {
  bus.dispatchEvent(new CustomEvent(type, { detail }));
}

/** Subscribe to a bus event. Returns an unsubscribe function. */
export function on(type, handler) {
  const fn = (e) => handler(e.detail);
  bus.addEventListener(type, fn);
  return () => bus.removeEventListener(type, fn);
}

/* ------------------------------------------------------------------ DOM -- */

/**
 * Create an element: h('button', { class: 'btn', onClick: fn }, 'Label').
 * - `class`, `style` (object), `dataset` (object), `html` (trusted markup only)
 * - `onXxx` functions become event listeners
 * - `true` becomes an empty attribute, `null`/`false` are skipped
 */
export function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs || {})) {
    if (value == null || value === false) continue;
    if (key === 'class') el.className = value;
    else if (key === 'style' && typeof value === 'object') Object.assign(el.style, value);
    else if (key === 'dataset') Object.assign(el.dataset, value);
    else if (key === 'html') el.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') el.addEventListener(key.slice(2).toLowerCase(), value);
    else el.setAttribute(key, value === true ? '' : value);
  }
  for (const child of children.flat(Infinity)) {
    if (child == null || child === false) continue;
    el.append(child instanceof Node ? child : String(child));
  }
  return el;
}

/** <img> for decorative icons (alt="" unless given). */
export function icon(src, size = 32, alt = '') {
  return h('img', { src, alt, width: size, height: size, draggable: 'false', decoding: 'async' });
}

/* ----------------------------------------------------------------- URLs -- */

/** Allow only http(s), mailto and same-site relative URLs. Returns null otherwise. */
export function safeUrl(url) {
  if (!url) return null;
  try {
    const u = new URL(url, location.href);
    return ['http:', 'https:', 'mailto:'].includes(u.protocol) ? u.href : null;
  } catch {
    return null;
  }
}

/** Link that opens in a new tab (or a disabled span if the URL is unsafe/empty). */
export function externalLink(url, label, attrs = {}) {
  const href = safeUrl(url);
  if (!href) return h('span', { ...attrs, 'aria-disabled': 'true' }, label);
  return h('a', { href, target: '_blank', rel: 'noopener noreferrer', ...attrs }, label);
}

/** True when a JSON value is still a template placeholder. */
export const isPlaceholder = (value) => !value || /REPLACE/i.test(String(value));

/** False while a data/dashboards.json entry is unfinished (TODO title or no embed URL yet). */
export const isPublishedDashboard = (d) => !/\bTODO\b/.test(d.title ?? '') && !isPlaceholder(d.embedUrl);

/* ----------------------------------------------------------------- data -- */

const cache = new Map();

/** Fetch + parse JSON once per path (relative to the page, so it works on sub-paths). */
export function fetchJSON(path) {
  if (!cache.has(path)) {
    const p = fetch(path)
      .then((res) => {
        if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
        return res.json();
      })
      .catch((err) => {
        cache.delete(path);
        throw err;
      });
    cache.set(path, p);
  }
  return cache.get(path);
}

export async function fetchText(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return res.text();
}

/* -------------------------------------------------------------- storage -- */

/** localStorage can throw (Safari private mode, blocked cookies) — never let it break the page. */
export const storage = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch { /* ignore */ }
  },
};

/* ------------------------------------------------------- media queries -- */

// "Mobile" = narrow screen, or a touch-only device (a decent proxy for "no physical keyboard").
const mobileMQ = matchMedia('(max-width: 767px), (hover: none) and (pointer: coarse)');
const reducedMQ = matchMedia('(prefers-reduced-motion: reduce)');

export const isMobile = () => mobileMQ.matches;
export const onMobileChange = (fn) => mobileMQ.addEventListener('change', fn);
export const reducedMotion = () => reducedMQ.matches;

/* --------------------------------------------------------------- misc -- */

export function formatDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : d.toLocaleDateString('en-IE', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Read a message to screen-reader users through the polite live region. */
export function announce(message) {
  const region = document.getElementById('sr-live');
  if (!region) return;
  region.textContent = '';
  requestAnimationFrame(() => { region.textContent = message; });
}

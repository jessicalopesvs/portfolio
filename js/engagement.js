/**
 * Reading and time tracking (sent through track(), so only after analytics consent).
 *
 * Content (an article, a project, a dashboard, the CV, About me) is "watched" while it is shown.
 * The site's pages never scroll: each window has its own scroll area, so depth is measured there.
 *
 *   content_scroll      once per depth (25, 50, 75, 90, 100) per view    content_type, content_name, app_id, percent_scrolled
 *   content_read        reached 90% and stayed long enough to read it     content_type, content_name, app_id, engaged_seconds
 *   content_engagement  the view ends (or the visitor leaves the tab)     content_type, content_name, app_id, engaged_seconds, percent_scrolled
 *   app_engagement      a window closes (or the visitor leaves the tab)   app_id, engaged_seconds
 *
 * Time only counts while the browser tab is visible, the window is the active one (not minimized),
 * the content is the one on screen (e.g. the selected browser tab), and the visitor did something
 * in the last 60 s, or is inside an iframe (the game, a dashboard), where we can't see input.
 * When the visitor leaves the browser tab, the time so far is sent and counting restarts from zero,
 * so one view can send several content_engagement events: in GA4, SUM engaged_seconds.
 * Content that fits without scrolling counts as 100%.
 */
import { track } from './analytics.js';
import { on } from './utils.js';

const DEPTHS = [25, 50, 75, 90, 100];
const READ_DEPTH = 90;
const IDLE_MS = 60_000;
const TICK_MS = 1000;
const SETTLE_MS = 1000; // let images and fonts load before deciding a page is "short"
const WORDS_PER_MINUTE = 230;
const MIN_SEND_MS = 1000; // don't send engagement for views shorter than this

let wm = null;
let lastInput = performance.now();
let lastTick = performance.now();
const watches = new Set();
const appMs = new Map(); // appId -> engaged ms not yet sent

const pageVisible = () => document.visibilityState === 'visible';
const notIdle = () => document.activeElement instanceof HTMLIFrameElement || performance.now() - lastInput < IDLE_MS;
const appInUse = (appId) => {
  const win = wm?.active;
  return !!win && win.opts.appId === appId && !win.minimized;
};
const onScreen = (w) => !w.ended && appInUse(w.appId) && w.isActive();
const seconds = (ms) => Math.round(ms / 1000);
const contentParams = (w) => ({ app_id: w.appId, content_type: w.type, content_name: w.name });

/** How far down the scroll area the visitor has seen, 0–100, or null while it is hidden. */
function depthOf(el) {
  if (!el.isConnected || el.clientHeight === 0) return null;
  const max = el.scrollHeight - el.clientHeight;
  if (max - el.scrollTop <= 4) return 100;
  return Math.min(100, Math.floor(((el.scrollTop + el.clientHeight) / el.scrollHeight) * 100));
}

/** Seconds needed to count as "read": 30% of the estimated reading time, between 10 s and 2 min. */
function readSecondsFor(el) {
  const words = (el.textContent ?? '').trim().split(/\s+/).filter(Boolean).length;
  return Math.min(120, Math.max(10, Math.round((words / WORDS_PER_MINUTE) * 60 * 0.3)));
}

function measure(w) {
  if (!w.scroll || !onScreen(w) || performance.now() - w.startedAt < SETTLE_MS) return;
  const depth = depthOf(w.scroller);
  if (depth == null || depth <= w.maxDepth) return;
  w.maxDepth = depth;
  for (const d of DEPTHS) {
    if (depth >= d && !w.reached.has(d)) {
      w.reached.add(d);
      track('content_scroll', { ...contentParams(w), percent_scrolled: d });
    }
  }
  checkRead(w);
}

function checkRead(w) {
  if (w.read || !w.scroll || w.maxDepth < READ_DEPTH) return;
  w.readSeconds ??= readSecondsFor(w.scroller);
  if (w.totalMs / 1000 < w.readSeconds) return;
  w.read = true;
  track('content_read', { ...contentParams(w), engaged_seconds: seconds(w.totalMs) });
}

function flushContent(w) {
  if (w.unsentMs < MIN_SEND_MS) return;
  track('content_engagement', {
    ...contentParams(w),
    engaged_seconds: seconds(w.unsentMs),
    percent_scrolled: w.scroll ? w.maxDepth : undefined,
  });
  w.unsentMs = 0;
}

function flushApp(appId) {
  const ms = appMs.get(appId) ?? 0;
  if (ms >= MIN_SEND_MS) track('app_engagement', { app_id: appId, engaged_seconds: seconds(ms) });
  appMs.delete(appId);
}

function flushAll() {
  watches.forEach(flushContent);
  [...appMs.keys()].forEach(flushApp);
}

function tick() {
  const now = performance.now();
  // Cap the step, so a sleeping laptop or a throttled background tab doesn't add hours.
  const step = Math.min(now - lastTick, TICK_MS * 2);
  lastTick = now;
  if (!pageVisible() || !notIdle()) return;

  const win = wm?.active;
  if (win && !win.minimized && win.opts.appId) {
    appMs.set(win.opts.appId, (appMs.get(win.opts.appId) ?? 0) + step);
  }
  for (const w of watches) {
    if (!onScreen(w)) continue;
    w.totalMs += step;
    w.unsentMs += step;
    measure(w); // also catches pages that grow, shrink or get resized
    checkRead(w);
  }
}

function stop(w) {
  if (w.ended) return;
  measure(w);
  w.ended = true;
  w.scroller.removeEventListener('scroll', w.onScroll);
  watches.delete(w);
  flushContent(w);
}

/**
 * Start measuring a piece of content. Returns a function that ends the view
 * (call it when the content is replaced). Closing the window ends it too.
 * @param {{ appId: string, type: string, name: string, scroller: Element,
 *           isActive?: () => boolean, scroll?: boolean }} opts
 *   isActive: whether this content is the one shown in its window (e.g. the selected tab)
 *   scroll:   false for content where depth means nothing (an embedded dashboard)
 */
export function watchContent({ appId, type, name, scroller, isActive = () => true, scroll = true }) {
  const w = {
    appId, type, name: String(name ?? '').slice(0, 100), scroller, isActive, scroll,
    startedAt: performance.now(), totalMs: 0, unsentMs: 0, maxDepth: 0, reached: new Set(),
    read: false, readSeconds: null, ended: false, frame: 0,
  };
  w.onScroll = () => {
    if (w.frame) return;
    w.frame = requestAnimationFrame(() => { w.frame = 0; measure(w); });
  };
  scroller.addEventListener('scroll', w.onScroll, { passive: true });
  watches.add(w);
  return () => stop(w);
}

/** The content a clicked element belongs to (inside it, or in the same window while it's shown). */
export function contentFor(el) {
  const winId = el.closest?.('[data-win-id]')?.dataset.winId;
  let sameWindow = null;
  for (const w of watches) {
    if (w.scroller.contains(el)) return { content_type: w.type, content_name: w.name };
    if (winId && w.appId === winId && w.isActive()) sameWindow = w;
  }
  return sameWindow ? { content_type: sameWindow.type, content_name: sameWindow.name } : {};
}

export function initEngagement(windowManager) {
  wm = windowManager;
  const markInput = () => { lastInput = performance.now(); };
  for (const type of ['pointerdown', 'pointermove', 'keydown', 'wheel', 'touchstart']) {
    document.addEventListener(type, markInput, { capture: true, passive: true });
  }
  document.addEventListener('scroll', markInput, { capture: true, passive: true });

  on('wm:closed', ({ appId }) => {
    for (const w of [...watches]) if (w.appId === appId) stop(w);
    flushApp(appId);
  });

  // Leaving the tab (switching, minimizing the browser, closing it): send what we have.
  document.addEventListener('visibilitychange', () => {
    if (!pageVisible()) flushAll();
    else lastTick = performance.now();
  });
  window.addEventListener('pagehide', flushAll);

  setInterval(tick, TICK_MS);
}

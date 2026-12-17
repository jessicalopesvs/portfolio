/**
 * Interaction tracking (sent to GTM's dataLayer only after analytics consent; see analytics.js).
 *
 * One delegated listener covers every button, link and menu item, so new UI is tracked
 * automatically as `ui_click`. Elements can opt into a named event instead:
 *   data-track="cv_download"            → event name
 *   data-track-label="LinkedIn"         → label to send (instead of the visible text)
 *   data-track="off"                    → don't track this element
 *
 * Events and parameters (also listed in the README):
 *   ui_click        ui_element, ui_type, ui_area, app_id, link_domain, content_type, content_name
 *   open_app        app_id, source
 *   close_app       app_id
 *   content_view    app_id, content_type, content_name
 *   cv_download     ui_element, ui_area, app_id, content_type, content_name
 *   contact_click   ui_element, ui_area, app_id, link_domain, content_type, content_name
 *   game_start      app_id
 * content_type / content_name: the article, project… the click happened in (see engagement.js).
 * Visible text is never sent if it looks like an e-mail address, and labels are capped at 80 chars.
 */
import { track } from './analytics.js';
import { contentFor } from './engagement.js';

const AREAS = [
  ['.consent-backdrop', null], // never track the consent wizard itself
  ['#start-menu', 'start_menu'],
  ['#taskbar, .tray-menu', 'taskbar'],
  ['.desktop-menu', 'desktop_menu'],
  ['#desktop-icons', 'desktop'],
  ['.balloon', 'notification'],
  ['.title-bar', 'window_controls'],
  ['.menu-bar, .menu-dropdown', 'window_menu'],
  ['.window', 'window'],
];

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/g;

export function cleanLabel(text) {
  return String(text ?? '').replace(EMAIL, '[email]').replace(/\s+/g, ' ').trim().slice(0, 80);
}

function areaOf(el) {
  for (const [sel, area] of AREAS) if (el.closest(sel)) return area;
  return 'page';
}

const appIdOf = (el) => el.closest('[data-win-id]')?.dataset.winId
  ?? el.closest('[data-app-id]')?.dataset.appId;

function labelOf(el) {
  return cleanLabel(el.dataset.trackLabel ?? el.getAttribute('aria-label') ?? el.title ?? el.textContent)
    || cleanLabel(el.textContent);
}

function typeOf(el) {
  if (el.closest('.desktop-icon')) return 'icon';
  if (el.getAttribute('role')?.startsWith('menuitem')) return 'menu_item';
  if (el.matches('a[href]')) return 'link';
  return 'button';
}

function linkDomain(el) {
  if (!el.matches('a[href]')) return undefined;
  try {
    const url = new URL(el.href, location.href);
    if (url.protocol === 'mailto:') return 'mailto';
    return url.origin === location.origin ? undefined : url.hostname;
  } catch {
    return undefined;
  }
}

/* Where the last user interaction happened, so open_app can say how a program was opened. */
let lastArea = null;
let lastAt = 0;
const note = (el) => {
  const area = areaOf(el);
  if (area) { lastArea = area; lastAt = performance.now(); }
};

/** How a program is being opened: the area just interacted with, a deep link, or automatically. */
export function openSource() {
  if (lastArea && performance.now() - lastAt < 1500) return lastArea;
  return location.hash ? 'deep_link' : 'auto';
}

export function initInteractionTracking() {
  // Capture phase: runs before the element's own handler (which may open a window or remove itself).
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('button, a[href], [role="menuitem"], [role="tab"]');
    if (!el) return;
    note(el);
    const area = areaOf(el);
    const mode = el.dataset.track;
    if (!area || mode === 'off' || el.disabled) return;
    // Desktop icons select on click and open on double-click: open_app covers them.
    if (el.closest('.desktop-icon')) return;
    // Explorer items open content: content_view covers them.
    if (el.classList.contains('ex-item')) return;

    track(mode || 'ui_click', {
      ui_element: labelOf(el),
      ui_type: typeOf(el),
      ui_area: area,
      app_id: appIdOf(el),
      link_domain: linkDomain(el),
      ...contentFor(el),
    });
  }, true);

  document.addEventListener('dblclick', (e) => { const el = e.target.closest?.('button'); if (el) note(el); }, true);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target instanceof Element) note(e.target);
  }, true);
}

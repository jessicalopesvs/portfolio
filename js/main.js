/**
 * Entry point: boot screen, desktop icons, start menu, taskbar, deep links,
 * keyboard shortcuts, iframe-focus tracking and lazy loading of programs.
 *
 * Programs live in js/apps/<module>.js and export `open(ctx)`; they are only
 * downloaded when first opened, which keeps the desktop shell small.
 */
import { WindowManager } from './window-manager.js';
import { Taskbar, startClock, showBalloon } from './taskbar.js';
import { StartMenu } from './start-menu.js';
import { renderDesktopIcons } from './desktop-icons.js';
import { initWallpaper } from './wallpaper.js';
import { readConsent, saveConsent, enableAnalytics, disableAnalytics, track, isAnalyticsConfigured } from './analytics.js';
import { showConsentWizard } from './consent.js';
import { initInteractionTracking, openSource } from './tracking.js';
import { initEngagement } from './engagement.js';
import { h, on, emit, fetchJSON, storage, isMobile, onMobileChange, reducedMotion, announce, safeUrl, isPlaceholder, isPublishedDashboard } from './utils.js';

const VISITED_KEY = 'jl-portfolio:visited';
const $ = (sel) => document.querySelector(sel);

// Vite turns this into one lazily-loaded chunk per program.
const appModules = import.meta.glob('./apps/*.js');

const wm = new WindowManager($('#windows'));
new Taskbar({ container: $('#taskbar-buttons'), wm });
startClock($('#clock'));
const wallpaperMenuItems = initWallpaper({ desktop: $('#desktop'), button: $('#tray-wallpaper') });

/** id/alias -> app entry from data/apps.json */
const registry = new Map();
let apps = [];
let profile = {};
let startMenu;

/* ------------------------------------------------------------ programs -- */

const pending = new Map();

/** The external URL an app goes straight to (`profileLink` in apps.json), or null if it opens a window. */
const externalUrlOf = (app) => {
  const url = app.profileLink && profile[app.profileLink];
  return isPlaceholder(url) ? null : safeUrl(url);
};

/** Open a URL in a new tab; without a user click (e.g. a #contact deep link) pop-ups are blocked, so use this tab. */
function goToExternal(app, url) {
  track('contact_click', { ui_element: app.title, app_id: app.id, link_domain: new URL(url).hostname });
  const tab = window.open(url, '_blank');
  if (tab) tab.opener = null;
  // Drop the hash, so "Back" returns to the desktop instead of redirecting again.
  if (appFromHash() === app) history.replaceState(null, '', location.pathname + location.search);
  if (!tab) location.assign(url);
}

/**
 * Open a program by id or alias. Opening something already open just focuses it.
 * @param {string} idOrAlias
 * @param {{ minimized?: boolean, path?: string }} [opts] `path`: what to show inside it (#articles/<path>)
 */
async function openApp(idOrAlias, { minimized = false, path = '' } = {}) {
  const app = registry.get(String(idOrAlias).toLowerCase());
  if (!app) return null;
  const externalUrl = externalUrlOf(app);
  if (externalUrl) {
    goToExternal(app, externalUrl);
    return null;
  }
  if (wm.has(app.id)) {
    if (!minimized) wm.focus(app.id, { moveFocus: true });
    if (path) wm.get(app.id).opts.onPath?.(path);
    return wm.get(app.id);
  }
  if (pending.has(app.id)) return pending.get(app.id);

  const task = (async () => {
    document.body.classList.add('is-loading');
    try {
      const load = appModules[`./apps/${app.module}.js`];
      if (!load) throw new Error(`Unknown module "${app.module}"`);
      const mod = await load();
      const win = await mod.open({ wm, app, profile, openApp, minimized, path });
      if (!minimized) track('open_app', { app_id: app.id, source: openSource() });
      return win;
    } catch (err) {
      console.error(err);
      wm.messageBox({
        title: app.title,
        icon: 'error',
        message: `“${app.title}” could not be opened. Please try again — or grab my CV from the Start menu.`,
      });
      return null;
    } finally {
      pending.delete(app.id);
      document.body.classList.remove('is-loading');
    }
  })();
  pending.set(app.id, task);
  return task;
}

/* --------------------------------------------------------------- boot -- */

/** Short boot screen on the first visit only (≤ 1.5 s, skippable). */
function runBoot() {
  const boot = $('#boot');
  if (storage.get(VISITED_KEY)) {
    boot.remove();
    return Promise.resolve();
  }
  storage.set(VISITED_KEY, '1');
  boot.hidden = false;
  return new Promise((resolve) => {
    const fade = reducedMotion() ? 0 : 250;
    const done = () => {
      clearTimeout(timer);
      document.removeEventListener('keydown', done);
      boot.classList.add('boot-out');
      setTimeout(() => boot.remove(), fade);
      resolve();
    };
    const timer = setTimeout(done, (reducedMotion() ? 600 : 1500) - fade);
    boot.querySelector('.boot-skip').addEventListener('click', done, { once: true });
    document.addEventListener('keydown', done, { once: true });
  });
}

/* ----------------------------------------------------------- shut down -- */

function shutDown() {
  [...wm.windows.keys()].forEach((id) => wm.close(id));
  const screen = h('div', { class: 'shutdown', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Shut down' });
  const say = (cls, ...children) => screen.replaceChildren(h('div', { class: cls }, ...children));
  document.body.append(screen);

  say('shutdown-saving', h('p', {}, 'Saving your settings…'));
  setTimeout(() => {
    const back = h('button', { class: 'btn', type: 'button', onClick: () => screen.remove() }, 'Turn it back on');
    say('shutdown-safe',
      h('p', {}, 'It is now safe to turn off your computer.'),
      h('p', { class: 'shutdown-small' }, '(Or hire the developer who built it.)'),
      back);
    back.focus();
  }, reducedMotion() ? 200 : 1400);
}

/* ---------------------------------------------------------- deep links -- */

/** #cv → { id: 'cv', path: '' }; #articles/my-post → { id: 'articles', path: 'my-post' } */
function readHash() {
  let hash = location.hash.slice(1);
  try { hash = decodeURIComponent(hash); } catch { /* malformed: use it as it is */ }
  const [id, ...rest] = hash.toLowerCase().split('/');
  return { id, path: rest.join('/') };
}

function appFromHash() {
  const { id } = readHash();
  return id ? registry.get(id) ?? null : null;
}

window.addEventListener('hashchange', () => {
  const app = appFromHash();
  if (app) openApp(app.id, { path: readHash().path });
});

// Keep the hash in sync with the active program so links can be shared (#cv, #articles/my-post…).
on('wm:closed', ({ appId }) => track('close_app', { app_id: appId }));

on('wm:change', ({ activeId }) => {
  const opts = activeId ? wm.get(activeId)?.opts : null;
  const appId = opts?.appId;
  const hash = `#${opts?.hash ?? appId}`;
  if (appId === 'cv') document.querySelector('.balloon')?.remove(); // its job is done
  const anyOpen = wm.list().some((w) => !w.minimized);
  document.body.classList.toggle('has-windows', anyOpen);
  if (appId && location.hash !== hash) history.replaceState(null, '', hash);
  else if (!wm.windows.size && location.hash) history.replaceState(null, '', location.pathname + location.search);
});

/* ------------------------------------------------------- iframe focus -- */

// Clicks inside cross-origin iframes never reach this document. The only signal is
// that our window blurs while document.activeElement becomes the iframe.
window.addEventListener('blur', () => {
  setTimeout(() => {
    const el = document.activeElement;
    if (!(el instanceof HTMLIFrameElement)) return;
    const winEl = el.closest('.window');
    if (winEl && wm.activeId !== winEl.dataset.winId) wm.focus(winEl.dataset.winId);
    emit('frame:focus', el);
  });
});
window.addEventListener('focus', () => emit('frame:blur'));

/* ------------------------------------------------------------ keyboard -- */

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  if (startMenu?.isOpen) { startMenu.close({ returnFocus: true }); return; }
  if (wm.closeMenus()) return;
  // Esc inside the game is the game's own pause key (and never reaches us anyway).
  if (document.activeElement instanceof HTMLIFrameElement) return;
  if (wm.active) wm.close(wm.active.id);
});

/* ----------------------------------------------------------- analytics -- */

/** data/analytics.json, or null when no valid GTM / GA4 ID is configured (then: no wizard, no tracking). */
let analyticsCfg = null;

async function loadAnalyticsConfig() {
  try {
    const cfg = await fetchJSON('data/analytics.json');
    analyticsCfg = isAnalyticsConfigured(cfg) ? cfg : null;
  } catch {
    analyticsCfg = null;
  }
}

/** Show the consent wizard and apply + store the answer (Esc = ask again next visit). */
async function askConsent() {
  if (!analyticsCfg) {
    wm.messageBox({ title: 'Privacy settings', icon: 'info', message: 'This site does not use analytics or tracking cookies.' });
    return;
  }
  const accepted = await showConsentWizard({ profile, config: analyticsCfg });
  if (accepted === null) return;
  saveConsent(accepted, analyticsCfg.consentVersion ?? 1);
  if (accepted) enableAnalytics(analyticsCfg);
  else disableAnalytics(analyticsCfg);
  announce(accepted ? 'Analytics enabled. Thank you!' : 'Analytics declined.');
}

/** On start-up: apply a stored choice, or ask (before any program opens). */
async function initAnalytics() {
  if (!analyticsCfg) return;
  const stored = readConsent(analyticsCfg.consentVersion ?? 1);
  if (stored) {
    if (stored.analytics) enableAnalytics(analyticsCfg);
    return;
  }
  await askConsent();
}

/* ---------------------------------------------------------------- init -- */

function syncMobileClass() {
  document.documentElement.classList.toggle('is-mobile', isMobile());
}

function showFatal(err) {
  console.error(err);
  // Fall back to the static HTML (name, role, CV and links).
  document.documentElement.classList.remove('js');
}

/** In production, drop the Dashboards program while every dashboard is still a TODO. */
async function hideUnfinishedApps(list) {
  if (!import.meta.env.PROD) return list;
  const { dashboards = [] } = await fetchJSON('data/dashboards.json').catch(() => ({}));
  return dashboards.some(isPublishedDashboard) ? list : list.filter((a) => a.id !== 'dashboards');
}

async function init() {
  syncMobileClass();
  onMobileChange(syncMobileClass);

  const booted = runBoot();

  try {
    const [appsData, profileData] = await Promise.all([fetchJSON('data/apps.json'), fetchJSON('data/profile.json'), loadAnalyticsConfig()]);
    apps = await hideUnfinishedApps(appsData.apps);
    profile = profileData;
  } catch (err) {
    await booted;
    showFatal(err);
    return;
  }

  for (const app of apps) {
    registry.set(app.id, app);
    for (const alias of app.aliases ?? []) registry.set(alias.toLowerCase(), app);
  }

  renderDesktopIcons({ list: $('#desktop-icons'), desktop: $('#desktop'), apps, openApp, wm, extraMenuItems: wallpaperMenuItems });
  startMenu = new StartMenu({
    button: $('#start-button'), menu: $('#start-menu'), apps, profile, openApp, onShutdown: shutDown, onPrivacy: askConsent,
  });
  $('#tray-cv').addEventListener('click', () => openApp('cv'));

  await booted;
  document.body.classList.add('ready');

  // GDPR: ask before anything is measured (and before the game grabs keyboard focus).
  await initAnalytics();
  initInteractionTracking();
  initEngagement(wm);

  const target = appFromHash();
  const { path } = readHash();
  if (isMobile()) {
    // No autoplaying multi-MB game on phones.
    if (target) await openApp(target.id, { path });
  } else if (target && target.id !== 'game') {
    // Deep link: open the requested program; the game waits minimized (not loaded yet).
    await openApp('game', { minimized: true });
    await openApp(target.id, { path });
  } else {
    await openApp('game');
  }

  if (target?.id !== 'cv') {
    setTimeout(() => showBalloon({
      title: 'Recruiter?',
      text: 'Everything professional is one click away.',
      actionLabel: 'Open my CV →',
      iconSrc: 'assets/icons/info.svg',
      onAction: () => openApp('cv'),
    }), reducedMotion() ? 0 : 900);
  }
  announce('Desktop ready.');
}

init();

/**
 * "Help Jessica Get a Job" — the game, loaded from its own deployment through an iframe.
 *
 * Desktop:
 *  - native 480×270, default window content 960×540 (2×), 16:9 kept while resizing,
 *    largest integer scale when maximized
 *  - keyboard focus goes into the iframe whenever the window is activated;
 *    a "Click to play" overlay covers the game while it doesn't have focus
 *  - minimize / close / playlist playing → postMessage({ type: 'pause' }) to the game
 *  - XP-style progress bar until the iframe fires `load`
 *    (or real progress if the game posts { source: 'job-seek-game', type: 'progress', value })
 * Mobile:
 *  - nothing heavy is loaded: preview video + "Best played on a computer" + mailto link
 *
 * Messages sent to the game: { source: 'jessica-portfolio', type: 'pause' | 'resume' }
 * (see docs/job-seek-game-tasks.md for the listener the game needs).
 */
import { h, on, emit, isMobile, reducedMotion, externalLink, announce, safeUrl, storage } from '../utils.js';
import { track } from '../analytics.js';

const NATIVE_W = 480;
const NATIVE_H = 270;
const RATIO = NATIVE_W / NATIVE_H;
const MSG_SOURCE = 'jessica-portfolio';

/**
 * Gameplay milestones posted by the game (its src/systems/portfolioBridge.js), forwarded
 * to analytics — which only sends anything after consent. Everything is validated:
 * the game is another site, so only known shapes get through.
 */
function trackGameEvent({ name, params }) {
  if (typeof name !== 'string' || !/^game_[a-z_]{2,30}$/.test(name)) return;
  const p = params && typeof params === 'object' ? params : {};
  const word = (v) => (typeof v === 'string' && /^[A-Za-z0-9_-]{1,24}$/.test(v) ? v : undefined);
  const int = (v, max) => (Number.isFinite(v) && v >= 0 && v <= max ? Math.round(v) : undefined);
  track(name, {
    app_id: 'game',
    game_stage: int(p.stage, 99),
    game_difficulty: word(p.difficulty),
    game_grade: word(p.grade),
    game_seconds: int(p.seconds, 86400),
    game_screen: word(p.screen),
  });
}
const GAME_SOURCE = 'job-seek-game';
const CRT_KEY = 'jl-portfolio:crt'; // tube-monitor texture over the game ('0' = off)

export function open(ctx) {
  return isMobile() ? openMobile(ctx) : openDesktop(ctx);
}

/* ---------------------------------------------------------------- desktop -- */

function openDesktop({ wm, app, openApp, minimized }) {
  const gameUrl = new URL(app.url, location.href);
  const origin = gameUrl.origin;

  // `src` is set lazily (see start()) so a minimized game costs nothing.
  const iframe = h('iframe', {
    class: 'game-frame',
    title: `${app.title} — playable game, keyboard controls`,
    allow: 'autoplay; fullscreen',
    allowfullscreen: true,
    loading: 'eager',
  });

  const bar = h('div', { class: 'xp-progress-bar' });
  const progress = h('div', { class: 'xp-progress is-indeterminate', role: 'progressbar', 'aria-label': 'Loading game' }, bar);
  const loaderText = h('p', { class: 'game-loader-text' }, 'Loading game…');
  const loader = h('div', { class: 'game-loader' },
    h('img', { src: app.icon, alt: '', width: 48, height: 48 }),
    h('p', { class: 'game-loader-title' }, app.title),
    progress,
    loaderText,
    h('p', { class: 'game-loader-hint' },
      'It’s a big download. Meanwhile, everything else works — ',
      h('button', { type: 'button', class: 'link-button', onClick: () => openApp('cv') }, 'open my CV'),
      '.'),
  );

  const overlay = h('button', { class: 'game-overlay', type: 'button', hidden: true, 'aria-label': 'Click to play' },
    h('span', { class: 'game-overlay-play' }, '▶ Click to play'),
    h('span', { class: 'game-overlay-hint' }, 'Keyboard only · A/D move · Space jump · Esc pause'));

  // Tube-monitor texture over the game only (click-through, see css/crt.css).
  const crt = h('div', { class: 'crt-overlay', 'aria-hidden': 'true' },
    h('div', { class: 'crt-mask' }), // RGB slot mask
    h('div', { class: 'crt-sweep' }, h('div', { class: 'crt-sweep-line' }))); // glowing scan line
  const stage = h('div', { class: 'game-stage' }, iframe, crt, loader, overlay);
  stage.classList.toggle('crt-on', storage.get(CRT_KEY) !== '0');
  const toggleCrt = () => {
    const enabled = stage.classList.toggle('crt-on');
    storage.set(CRT_KEY, enabled ? '1' : '0');
    announce(enabled ? 'CRT effect on.' : 'CRT effect off.');
    wm.focus(app.id); // give the keyboard back to the game
  };
  const viewport = h('div', { class: 'game-viewport' }, stage);

  let started = false;
  let loaded = false;
  let slowTimer;
  let win;

  /* --- messaging ---------------------------------------------------------- */

  const post = (type) => {
    if (!started) return;
    try { iframe.contentWindow?.postMessage({ source: MSG_SOURCE, type }, origin); } catch { /* not ready */ }
  };

  const onMessage = (e) => {
    if (e.source !== iframe.contentWindow || e.origin !== origin || e.data?.source !== GAME_SOURCE) return;
    if (e.data.type === 'progress' && typeof e.data.value === 'number') {
      progress.classList.remove('is-indeterminate');
      bar.style.width = `${Math.round(Math.min(1, Math.max(0, e.data.value)) * 100)}%`;
      progress.setAttribute('aria-valuenow', String(Math.round(e.data.value * 100)));
    } else if (e.data.type === 'ready') {
      bar.style.width = '100%';
    } else if (e.data.type === 'event') {
      trackGameEvent(e.data);
    }
  };
  window.addEventListener('message', onMessage);

  /* --- focus + overlay ----------------------------------------------------- */

  const syncOverlay = () => { overlay.hidden = !loaded || document.activeElement === iframe; };

  const focusGame = () => {
    if (!loaded) return;
    iframe.focus({ preventScroll: true });
    try { iframe.contentWindow?.focus(); } catch { /* cross-origin focus refused */ }
    emit('media:game-focus');
    setTimeout(syncOverlay, 50);
  };

  let gameStartTracked = false;
  overlay.addEventListener('click', () => {
    if (!gameStartTracked) { gameStartTracked = true; track('game_start', { app_id: app.id }); }
    focusGame();
    post('resume');
  });

  const offs = [
    on('frame:focus', syncOverlay),
    on('frame:blur', syncOverlay),
    on('media:playlist-play', () => post('pause')),
  ];

  /* --- loading ------------------------------------------------------------- */

  const showLoader = () => {
    loaded = false;
    loader.hidden = false;
    overlay.hidden = true;
    progress.classList.add('is-indeterminate');
    bar.style.width = '';
    loaderText.replaceChildren('Loading game…');
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => {
      loaderText.replaceChildren('Still loading… ', externalLink(gameUrl.href, 'open it in a new tab ↗'));
    }, 15000);
  };

  iframe.addEventListener('load', () => {
    if (!started) return;
    loaded = true;
    clearTimeout(slowTimer);
    loader.hidden = true;
    announce('Game loaded.');
    if (wm.activeId === app.id && !win?.minimized) focusGame();
    syncOverlay();
  });

  const start = () => {
    if (started) return;
    started = true;
    showLoader();
    iframe.src = gameUrl.href;
  };

  const restart = () => {
    if (!started) return start();
    showLoader();
    iframe.src = gameUrl.href;
  };

  /* --- layout -------------------------------------------------------------- */

  // Not maximized: fill the window (which is kept at 16:9).
  // Maximized: largest integer multiple of 480×270 that fits, letterboxed in black.
  const layout = () => {
    const W = viewport.clientWidth;
    const H = viewport.clientHeight;
    if (!W || !H) return;
    const k = Math.floor(Math.min(W / NATIVE_W, H / NATIVE_H));
    let w;
    let hgt;
    if (win?.maximized && k >= 1) {
      w = NATIVE_W * k;
      hgt = NATIVE_H * k;
    } else {
      w = Math.min(W, H * RATIO);
      hgt = w / RATIO;
    }
    stage.style.width = `${Math.floor(w)}px`;
    stage.style.height = `${Math.floor(hgt)}px`;
  };
  const ro = new ResizeObserver(layout);
  ro.observe(viewport);

  /* --- dialogs ------------------------------------------------------------- */

  const showControls = () => {
    // data/apps.json → controls: [{ "keys": ["A", "D", "←", "→"], "action": "Walk" }, …]
    const rows = (app.controls ?? []).map(({ keys, action }) => h('tr', {},
      h('td', { class: 'controls-keys' }, keys.map((k) => h('kbd', {}, k))),
      h('td', {}, action)));
    wm.messageBox({
      title: 'Controls',
      icon: 'info',
      message: h('div', {},
        h('table', { class: 'controls-table' }, h('tbody', {}, rows)),
        h('p', { class: 'muted' }, 'Click the game first so it receives your keyboard.')),
      buttons: [{ label: 'Play', primary: true, action: () => wm.focus(app.id) }],
    });
  };

  const showAbout = () => {
    const about = app.about ?? {};
    wm.messageBox({
      title: `About ${app.title}`,
      icon: 'info',
      width: 440,
      message: h('div', { class: 'about-game' },
        h('p', {}, h('strong', {}, app.title)),
        (about.paragraphs ?? []).map((p) => h('p', {}, p)),
        about.stack && h('p', { class: 'chips' }, about.stack.map((s) => h('span', { class: 'chip' }, s))),
        about.repo && h('p', {}, externalLink(about.repo, 'Source code on GitHub ↗'))),
    });
  };

  const fullscreen = () => {
    start();
    (iframe.requestFullscreen?.() ?? Promise.reject())
      .then(() => focusGame())
      .catch(() => window.open(gameUrl.href, '_blank', 'noopener'));
  };

  /* --- window -------------------------------------------------------------- */

  win = wm.create({
    id: app.id,
    appId: app.id,
    title: app.title,
    taskbarTitle: app.shortTitle,
    icon: app.icon,
    className: 'game-window',
    content: viewport,
    manageFocus: true,
    contentSize: { width: NATIVE_W * 2, height: NATIVE_H * 2, target: viewport },
    aspect: { ratio: RATIO, target: viewport },
    minimized,
    menu: [
      {
        label: 'Game',
        items: [
          { label: 'Restart', action: restart },
          { label: 'Full screen', action: fullscreen },
          { label: 'CRT effect on/off', action: toggleCrt },
          { label: 'Open in a new tab ↗', action: () => window.open(gameUrl.href, '_blank', 'noopener') },
          '-',
          { label: 'Close', action: () => wm.close(app.id) },
        ],
      },
      { label: 'Controls', action: showControls },
      {
        label: 'Help',
        items: [
          { label: 'Controls', action: showControls },
          { label: 'About this game', action: showAbout },
        ],
      },
    ],
    onActivate: () => { start(); focusGame(); },
    onRestore: start,
    onMinimize: () => post('pause'),
    onResize: layout,
    onClose: () => {
      post('pause');
      iframe.src = 'about:blank'; // stops audio for sure
      clearTimeout(slowTimer);
      ro.disconnect();
      window.removeEventListener('message', onMessage);
      offs.forEach((off) => off());
    },
  });
  return win;
}

/* ----------------------------------------------------------------- mobile -- */

function openMobile({ wm, app }) {
  const link = `${location.origin}${location.pathname}#${app.id}`;
  const mailto = `mailto:?subject=${encodeURIComponent(`Play “${app.title}” on a computer`)}`
    + `&body=${encodeURIComponent(`Reminder: play this on a computer with a keyboard:\n${link}`)}`;

  const fallbackImg = h('img', { class: 'game-preview', src: app.icon, alt: '' });
  let media = fallbackImg;
  if (safeUrl(app.previewVideo)) {
    const video = h('video', {
      class: 'game-preview',
      src: app.previewVideo,
      poster: app.previewPoster,
      playsinline: true,
      loop: true,
      preload: 'metadata',
      controls: reducedMotion(),
      'aria-label': 'Short gameplay preview',
    });
    video.muted = true; // muted + playsinline = allowed to autoplay like a GIF
    if (!reducedMotion()) video.autoplay = true;
    video.addEventListener('error', () => video.replaceWith(fallbackImg));
    media = video;
  }

  const content = h('div', { class: 'game-mobile' },
    media,
    h('h2', {}, 'Best played on a computer with a keyboard'),
    h('p', {}, app.mobileBlurb ?? 'A pixel-art platformer about job hunting.'),
    h('a', { class: 'btn btn-primary', href: mailto }, '✉ Send me the link'),
    externalLink(app.url, 'Open the game anyway ↗', { class: 'btn' }),
  );

  return wm.create({
    id: app.id, appId: app.id, title: app.title, icon: app.icon, content, width: 480, height: 560,
  });
}

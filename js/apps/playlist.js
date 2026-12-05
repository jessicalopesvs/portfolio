/**
 * Playlist — "JessAmp", a classic early-2000s media player skin (original artwork,
 * no third-party skin or logo) around a YouTube / YouTube Music playlist.
 *
 * Layout, like the classic players of the era:
 *   main panel  → LCD (state, time, spectrum, scrolling title, kbps/kHz),
 *                 volume, seek bar, transport (prev/play/pause/stop/next/eject),
 *                 shuffle/repeat, PL toggle
 *   video panel → the YouTube embed itself (it must stay visible: YouTube terms)
 *   playlist editor → the tracks of the playlist; double-click plays one
 *
 * The buttons drive the real player through the YouTube IFrame postMessage API
 * (no extra script). Nothing plays until the visitor presses play.
 * Shortcuts while the window is focused: Z prev · X play · C pause · V stop · B next.
 *
 * Media coordination: playing → emit `media:playlist-play` (the game pauses);
 * the game taking focus → `media:game-focus` → we pause.
 * Spotify URLs still work, with only play/pause (their embed has no richer API).
 */
import { h, on, emit, fetchJSON, externalLink, isPlaceholder, reducedMotion } from '../utils.js';

const YT_ORIGIN = 'https://www.youtube-nocookie.com';
const SPOTIFY_ORIGIN = 'https://open.spotify.com';
const STATE = { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 };

/** Turn a share URL (youtube.com, music.youtube.com, youtu.be, open.spotify.com) into an embed config. */
function toEmbed(url) {
  if (isPlaceholder(url)) return null;
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('spotify.com')) {
      const m = u.pathname.match(/\/(playlist|album|track)\/([A-Za-z0-9]+)/);
      return m && { provider: 'spotify', origin: SPOTIFY_ORIGIN, src: `${SPOTIFY_ORIGIN}/embed/${m[1]}/${m[2]}?theme=0` };
    }
    if (/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) {
      const params = new URLSearchParams({ enablejsapi: '1', rel: '0', playsinline: '1', origin: location.origin });
      const list = u.searchParams.get('list');
      const video = u.searchParams.get('v') || (u.hostname.endsWith('youtu.be') ? u.pathname.slice(1) : '');
      if (list) {
        params.set('list', list);
        return { provider: 'youtube', origin: YT_ORIGIN, src: `${YT_ORIGIN}/embed/videoseries?${params}`, list };
      }
      if (video) return { provider: 'youtube', origin: YT_ORIGIN, src: `${YT_ORIGIN}/embed/${encodeURIComponent(video)}?${params}` };
    }
  } catch { /* invalid URL */ }
  return null;
}

const fmt = (sec) => {
  if (!Number.isFinite(sec) || sec < 0) return '--:--';
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

/** Track titles via YouTube oEmbed (CORS-enabled), cached for the session. */
const titleCache = new Map();
function trackTitle(videoId) {
  if (!titleCache.has(videoId)) {
    const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`;
    titleCache.set(videoId, fetch(url).then((r) => (r.ok ? r.json() : null)).then((d) => d?.title ?? null).catch(() => null));
  }
  return titleCache.get(videoId);
}

export async function open({ wm, app }) {
  const cfg = await fetchJSON('data/playlist.json');
  const embed = toEmbed(cfg.url);
  const isYT = embed?.provider === 'youtube';

  /* --- state ----------------------------------------------------------------- */
  const st = {
    state: STATE.UNSTARTED, time: 0, duration: 0, title: '', volume: 80,
    ids: [], index: -1, shuffle: false, repeat: false, showRemaining: false, seeking: false,
  };

  /* --- LCD -------------------------------------------------------------------- */
  const statusIcon = h('span', { class: 'amp-status', 'aria-hidden': 'true' });
  const timeEl = h('button', { class: 'amp-time', type: 'button', title: 'Elapsed / remaining' }, '00:00');
  const vis = h('canvas', { class: 'amp-vis', width: 76, height: 16, 'aria-hidden': 'true' });
  const marqueeText = h('span', {});
  const marquee = h('div', { class: 'amp-marquee', 'aria-live': 'off' }, marqueeText);
  const stereo = h('span', { class: 'amp-flag' }, 'stereo');
  const mono = h('span', { class: 'amp-flag' }, 'mono');

  /* --- controls --------------------------------------------------------------- */
  const btn = (cls, label, onClick, key) => h('button', {
    class: `amp-tbtn ${cls}`, type: 'button', 'aria-label': label, title: key ? `${label} (${key})` : label,
    'aria-keyshortcuts': key, onClick,
  });
  const volume = h('input', { class: 'amp-range amp-volume', type: 'range', min: 0, max: 100, value: st.volume, 'aria-label': 'Volume' });
  const seek = h('input', { class: 'amp-range amp-seek', type: 'range', min: 0, max: 1000, value: 0, 'aria-label': 'Seek', disabled: !isYT });
  const shuffleBtn = h('button', { class: 'amp-toggle', type: 'button', 'aria-pressed': 'false', disabled: !isYT }, 'Shuffle');
  const repeatBtn = h('button', { class: 'amp-toggle amp-toggle-sm', type: 'button', 'aria-pressed': 'false', 'aria-label': 'Repeat', disabled: !isYT }, 'Rep');
  const plBtn = h('button', { class: 'amp-toggle amp-toggle-sm', type: 'button', 'aria-pressed': 'true', 'aria-label': 'Show playlist editor' }, 'PL');

  /* --- player ------------------------------------------------------------------ */
  let iframe = null;
  if (embed) {
    iframe = h('iframe', {
      src: embed.src,
      title: `${cfg.title ?? 'Playlist'} — ${isYT ? 'YouTube' : 'Spotify'} player`,
      allow: 'encrypted-media; clipboard-write; fullscreen; picture-in-picture',
      allowfullscreen: true,
    });
  }

  const send = (func, args = []) => {
    if (!iframe?.contentWindow || !embed) return;
    if (isYT) {
      iframe.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args, id: 'jessamp', channel: 'widget' }), embed.origin);
    } else {
      const map = { playVideo: 'resume', pauseVideo: 'pause', stopVideo: 'pause' };
      if (map[func]) iframe.contentWindow.postMessage({ command: map[func] }, embed.origin);
    }
  };

  const play = () => send('playVideo');
  const pause = () => send('pauseVideo');
  const stop = () => { send('stopVideo'); if (!isYT) setState(STATE.PAUSED); };
  const prev = () => send('previousVideo');
  const next = () => send('nextVideo');
  const eject = () => window.open(cfg.url, '_blank', 'noopener');

  /* --- playlist editor ---------------------------------------------------------- */
  const plList = h('ol', { class: 'amp-pl-list', role: 'listbox', 'aria-label': 'Playlist', tabindex: '0' });
  const plCount = h('span', { class: 'amp-pl-count' });
  const playlistPanel = h('section', { class: 'amp-pl', 'aria-label': 'Playlist editor' },
    h('div', { class: 'amp-strip' }, h('span', {}, 'Playlist editor')),
    plList,
    h('div', { class: 'amp-pl-foot' },
      externalLink(cfg.url, isYT ? 'Open in YouTube Music ↗' : 'Open in Spotify ↗', { class: 'amp-link' }),
      plCount));

  let renderedIds = '';
  function renderPlaylist() {
    const key = st.ids.join(',');
    if (key !== renderedIds) {
      renderedIds = key;
      plList.replaceChildren(...st.ids.map((vid, i) => {
        const name = h('span', { class: 'amp-pl-name' }, `Track ${i + 1}`);
        trackTitle(vid).then((t) => { if (t) name.textContent = t; });
        return h('li', {
          class: 'amp-pl-item', role: 'option', 'aria-selected': 'false', dataset: { index: String(i) },
          onDblclick: () => send('playVideoAt', [i]),
          onKeydown: (e) => { if (e.key === 'Enter') send('playVideoAt', [i]); },
          tabindex: '-1',
        }, h('span', { class: 'amp-pl-num' }, `${i + 1}.`), name);
      }));
      plCount.textContent = st.ids.length ? `${st.ids.length} tracks` : '';
    }
    plList.querySelectorAll('.amp-pl-item').forEach((li, i) => {
      const current = i === st.index;
      li.classList.toggle('is-current', current);
      li.setAttribute('aria-selected', String(current));
    });
    if (!st.ids.length) {
      plList.replaceChildren(h('li', { class: 'amp-pl-empty' }, embed
        ? (isYT ? 'Press play to load the track list.' : 'Track list available in the Spotify player above.')
        : 'No playlist configured — add a URL to data/playlist.json.'));
    }
  }

  /* --- rendering ------------------------------------------------------------------ */
  function renderLCD() {
    const playing = st.state === STATE.PLAYING || st.state === STATE.BUFFERING;
    statusIcon.dataset.state = playing ? 'play' : st.state === STATE.PAUSED ? 'pause' : 'stop';
    root.classList.toggle('is-playing', st.state === STATE.PLAYING);
    const t = st.showRemaining && st.duration ? -(st.duration - st.time) : st.time;
    timeEl.textContent = t < 0 ? `-${fmt(-t)}` : fmt(t);
    stereo.classList.toggle('is-on', playing);
    mono.classList.toggle('is-on', false);
    if (!st.seeking && st.duration) seek.value = String(Math.round((st.time / st.duration) * 1000));

    const n = st.index >= 0 ? `${st.index + 1}. ` : '';
    const title = st.title || cfg.title || 'JessAmp';
    const text = `${n}${title}${st.duration ? ` (${fmt(st.duration)})` : ''}  ***  `;
    if (marqueeText.dataset.text !== text) {
      marqueeText.dataset.text = text;
      // Two copies → seamless loop.
      marqueeText.textContent = text + text;
    }
  }

  function setState(s) {
    const wasPlaying = st.state === STATE.PLAYING;
    st.state = s;
    if (s === STATE.PLAYING && !wasPlaying) emit('media:playlist-play');
    renderLCD();
    if (s === STATE.PLAYING) startVis();
  }

  /* --- YouTube messages --------------------------------------------------------------- */
  let gotMessage = false;
  const onMessage = (e) => {
    if (!iframe || e.source !== iframe.contentWindow) return;
    let data = e.data;
    if (typeof data === 'string') {
      try { data = JSON.parse(data); } catch { return; }
    }
    gotMessage = true;
    if (!isYT) {
      if (data?.type === 'playback_update' && data.payload) {
        st.time = (data.payload.position ?? 0) / 1000;
        st.duration = (data.payload.duration ?? 0) / 1000;
        setState(data.payload.isPaused ? STATE.PAUSED : STATE.PLAYING);
      }
      return;
    }
    if (data?.event === 'onReady') {
      send('setVolume', [st.volume]);
    } else if (data?.event === 'onStateChange') {
      setState(data.info);
    } else if ((data?.event === 'infoDelivery' || data?.event === 'initialDelivery') && data.info) {
      const i = data.info;
      if (typeof i.currentTime === 'number') st.time = i.currentTime;
      if (typeof i.duration === 'number') st.duration = i.duration;
      if (i.videoData?.title) st.title = i.videoData.title;
      if (Array.isArray(i.playlist)) st.ids = i.playlist.slice(0, 200);
      if (typeof i.playlistIndex === 'number') st.index = i.playlistIndex;
      if (typeof i.volume === 'number' && document.activeElement !== volume) { st.volume = i.volume; volume.value = String(i.volume); }
      if (typeof i.playerState === 'number' && i.playerState !== st.state) setState(i.playerState);
      else renderLCD();
      if (Array.isArray(i.playlist) || typeof i.playlistIndex === 'number') renderPlaylist();
    }
  };
  window.addEventListener('message', onMessage);

  // The YouTube player only reports state after we say we're listening (repeat until it answers).
  let listenTimer;
  if (iframe && isYT) {
    iframe.addEventListener('load', () => {
      let tries = 0;
      clearInterval(listenTimer);
      listenTimer = setInterval(() => {
        if (gotMessage || ++tries > 20) { clearInterval(listenTimer); return; }
        iframe.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 'jessamp', channel: 'widget' }), embed.origin);
      }, 250);
    });
  }

  /* --- spectrum (simulated: cross-origin audio can't be analysed) ------------------------ */
  const ctx = vis.getContext('2d');
  const BARS = 19;
  const levels = new Array(BARS).fill(0);
  const peaks = new Array(BARS).fill(0);
  let raf = 0;
  function drawVis() {
    raf = 0;
    const playing = st.state === STATE.PLAYING;
    ctx.clearRect(0, 0, 76, 16);
    for (let b = 0; b < BARS; b++) {
      const target = playing ? Math.random() * (1 - b / (BARS * 1.4)) * (0.55 + Math.random() * 0.45) : 0;
      levels[b] = Math.max(target, levels[b] - 0.12);
      peaks[b] = Math.max(levels[b], peaks[b] - 0.03);
      const hgt = Math.round(levels[b] * 16);
      for (let y = 0; y < hgt; y++) {
        const r = y / 16;
        ctx.fillStyle = r > 0.75 ? '#ef3110' : r > 0.5 ? '#d6b521' : r > 0.25 ? '#29ce10' : '#18a518';
        ctx.fillRect(b * 4, 15 - y, 3, 1);
      }
      if (peaks[b] > 0.02) {
        ctx.fillStyle = '#9c9cad';
        ctx.fillRect(b * 4, 15 - Math.round(peaks[b] * 15), 3, 1);
      }
    }
    const still = levels.some((l) => l > 0) || peaks.some((p) => p > 0.02);
    if ((playing || still) && !reducedMotion()) raf = requestAnimationFrame(() => setTimeout(drawVis, 40));
  }
  const startVis = () => { if (!raf && !reducedMotion()) drawVis(); };

  /* --- wiring ---------------------------------------------------------------------------- */
  timeEl.addEventListener('click', () => { st.showRemaining = !st.showRemaining; renderLCD(); });
  volume.addEventListener('input', () => {
    st.volume = Number(volume.value);
    send('unMute');
    send('setVolume', [st.volume]);
  });
  seek.addEventListener('input', () => { st.seeking = true; });
  seek.addEventListener('change', () => {
    st.seeking = false;
    if (st.duration) send('seekTo', [(Number(seek.value) / 1000) * st.duration, true]);
  });
  shuffleBtn.addEventListener('click', () => {
    st.shuffle = !st.shuffle;
    shuffleBtn.setAttribute('aria-pressed', String(st.shuffle));
    send('setShuffle', [st.shuffle]);
  });
  repeatBtn.addEventListener('click', () => {
    st.repeat = !st.repeat;
    repeatBtn.setAttribute('aria-pressed', String(st.repeat));
    send('setLoop', [st.repeat]);
  });
  plBtn.addEventListener('click', () => {
    const show = playlistPanel.hidden;
    playlistPanel.hidden = !show;
    plBtn.setAttribute('aria-pressed', String(show));
  });

  const offs = [
    on('media:game-focus', pause),
    // Clicking into the embed is the strongest cross-origin hint that music is about to start.
    on('frame:focus', (el) => { if (el === iframe) emit('media:playlist-play'); }),
  ];

  /* --- DOM -------------------------------------------------------------------------------- */
  const disabledNav = !isYT;
  const root = h('div', { class: 'jessamp', tabindex: '-1' },
    h('section', { class: 'amp-main', 'aria-label': 'Player' },
      h('div', { class: 'amp-lcd' },
        h('div', { class: 'amp-lcd-left' },
          h('div', { class: 'amp-lcd-row' }, statusIcon, timeEl),
          vis),
        h('div', { class: 'amp-lcd-right' },
          marquee,
          h('div', { class: 'amp-lcd-info' },
            h('span', { class: 'amp-box' }, '128'), h('span', { class: 'amp-unit' }, 'kbps'),
            h('span', { class: 'amp-box amp-box-sm' }, '44'), h('span', { class: 'amp-unit' }, 'kHz'),
            h('span', { class: 'amp-flags' }, mono, stereo)))),
      h('div', { class: 'amp-row amp-row-sliders' },
        h('label', { class: 'amp-vol-wrap' }, h('span', { class: 'amp-mini' }, 'VOL'), volume),
        h('span', { class: 'amp-spacer' }),
        h('span', { class: 'amp-mini amp-eq-label', 'aria-hidden': 'true' }, 'EQ'),
        plBtn),
      seek,
      h('div', { class: 'amp-row amp-row-transport' },
        h('div', { class: 'amp-transport', role: 'group', 'aria-label': 'Transport' },
          Object.assign(btn('amp-prev', 'Previous track', prev, 'Z'), { disabled: disabledNav }),
          btn('amp-play', 'Play', play, 'X'),
          btn('amp-pause', 'Pause', pause, 'C'),
          btn('amp-stop', 'Stop', stop, 'V'),
          Object.assign(btn('amp-next', 'Next track', next, 'B'), { disabled: disabledNav }),
          btn('amp-eject', 'Open the playlist in a new tab', eject)),
        shuffleBtn, repeatBtn,
        h('span', { class: 'amp-badge', 'aria-hidden': 'true' }, 'J'))),

    h('section', { class: `amp-video${isYT ? '' : ' amp-video-spotify'}`, 'aria-label': 'Video' },
      h('div', { class: 'amp-strip' }, h('span', {}, isYT ? 'JessAmp video' : 'JessAmp')),
      iframe
        ? h('div', { class: 'amp-video-frame' }, iframe)
        : h('div', { class: 'amp-video-frame amp-empty' }, h('p', {}, 'No playlist configured yet.'))),

    playlistPanel,
  );

  // Classic keyboard shortcuts (only while focus is inside the player, not in the embed).
  root.addEventListener('keydown', (e) => {
    if (e.target.closest('input, .amp-pl-list') || e.ctrlKey || e.metaKey || e.altKey) return;
    const action = { z: prev, x: play, c: pause, v: stop, b: next }[e.key.toLowerCase()];
    if (action) { e.preventDefault(); action(); }
  });

  renderLCD();
  renderPlaylist();
  drawVis();

  // Keep the elapsed time ticking smoothly between YouTube's info updates.
  const tick = setInterval(() => {
    if (st.state === STATE.PLAYING) { st.time += 0.5; renderLCD(); }
  }, 500);

  return wm.create({
    id: app.id, appId: app.id, title: app.title, icon: app.icon, content: root, className: 'jessamp-window',
    width: app.width ?? 450, height: app.height ?? 700, maximizable: false,
    onClose: () => {
      window.removeEventListener('message', onMessage);
      clearInterval(listenTimer);
      clearInterval(tick);
      cancelAnimationFrame(raf);
      offs.forEach((off) => off());
    },
  });
}

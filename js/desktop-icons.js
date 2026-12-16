/**
 * Desktop icons, like a real desktop:
 *  - scattered at random on the first visit (no tidy column), avoiding the area
 *    where the game window opens, so they are not all hidden behind it
 *  - free placement: drag any icon anywhere with the mouse/pen
 *  - positions are remembered (localStorage), stored as fractions of the desktop
 *    size so they survive browser resizes
 *  - right-click on the empty desktop: "Shuffle icons" / "Line up icons" + wallpaper options
 *  - mobile: a plain grid, no dragging (CSS ignores the stored positions)
 *
 * Interaction: click selects, double-click (or Enter) opens, tap opens on touch/mobile.
 */
import { h, on, isMobile, onMobileChange, storage } from './utils.js';

const STORAGE_KEY = 'jl-portfolio:icon-positions';
const ICON_W = 88;
const ICON_H = 92;
const CELL_W = 112; // random scatter uses a loose grid of cells…
const CELL_H = 112;
const JITTER = 12; // …and nudges every icon a little inside its cell
const MARGIN = 8;
const DRAG_THRESHOLD = 5; // px before a press becomes a drag
// Area kept free on first visit: where the game window (960×540 + chrome) opens.
const GAME_AREA = { w: 980, h: 620 };

const clamp = (v, min, max) => Math.min(Math.max(v, min), Math.max(min, max));

function loadPositions() {
  try { return JSON.parse(storage.get(STORAGE_KEY)) ?? {}; } catch { return {}; }
}

export function renderDesktopIcons({ list, desktop, apps, openApp, wm, extraMenuItems }) {
  /** appId -> { fx, fy } (0..1 of the free space) */
  let positions = loadPositions();
  let z = 1;
  const items = new Map(); // appId -> <li>

  const area = () => ({ w: desktop.clientWidth - ICON_W - MARGIN * 2, h: desktop.clientHeight - ICON_H - MARGIN * 2 });
  const save = () => storage.set(STORAGE_KEY, JSON.stringify(positions));

  const select = (btn) => {
    list.querySelectorAll('.desktop-icon.selected').forEach((b) => b.classList.remove('selected'));
    btn?.classList.add('selected');
  };

  /* ------------------------------------------------------------ placement -- */

  /** Give every icon without a stored position a random free spot. */
  function scatter(ids) {
    const { w, h: hgt } = area();
    const cols = Math.max(1, Math.floor((w + ICON_W) / CELL_W));
    const rows = Math.max(1, Math.floor((hgt + ICON_H) / CELL_H));
    const W = desktop.clientWidth;
    const H = desktop.clientHeight;
    const avoid = {
      left: (W - GAME_AREA.w) / 2, right: (W + GAME_AREA.w) / 2,
      top: (H - GAME_AREA.h) / 2, bottom: (H + GAME_AREA.h) / 2,
    };

    const taken = new Set(Object.values(positions).map((p) => `${Math.round(p.fx * (cols - 1))},${Math.round(p.fy * (rows - 1))}`));
    const all = [];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        if (taken.has(`${c},${r}`)) continue;
        const x = MARGIN + c * CELL_W;
        const y = MARGIN + r * CELL_H;
        const hitsGame = x + ICON_W > avoid.left && x < avoid.right && y + ICON_H > avoid.top && y < avoid.bottom;
        all.push({ c, r, x, y, hitsGame });
      }
    }
    // Prefer cells outside the game area; fall back to any cell on small screens.
    const free = all.filter((cell) => !cell.hitsGame);
    const pool = free.length >= ids.length ? free : all;

    // Fisher–Yates shuffle.
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    ids.forEach((id, i) => {
      const cell = pool[i % Math.max(1, pool.length)] ?? { x: MARGIN, y: MARGIN };
      const x = clamp(cell.x + (Math.random() * 2 - 1) * JITTER, 0, w);
      const y = clamp(cell.y + (Math.random() * 2 - 1) * JITTER, 0, hgt);
      positions[id] = { fx: w > 0 ? x / w : 0, fy: hgt > 0 ? y / hgt : 0 };
    });
    save();
  }

  /** Classic tidy column layout (context menu → "Line up icons"). */
  function lineUp() {
    const { w, h: hgt } = area();
    const perCol = Math.max(1, Math.floor((hgt + ICON_H) / (ICON_H + 4)));
    [...items.keys()].forEach((id, i) => {
      const x = Math.floor(i / perCol) * (ICON_W + 6);
      const y = (i % perCol) * (ICON_H + 4);
      positions[id] = { fx: w > 0 ? x / w : 0, fy: hgt > 0 ? y / hgt : 0 };
    });
    save();
    layout();
  }

  function shuffle() {
    positions = {};
    scatter([...items.keys()]);
    layout();
  }

  /** Apply stored positions (desktop only; on mobile CSS shows a grid). */
  function layout() {
    const mobile = isMobile();
    const { w, h: hgt } = area();
    for (const [id, li] of items) {
      if (mobile) { li.style.left = ''; li.style.top = ''; continue; }
      const p = positions[id] ?? { fx: 0, fy: 0 };
      li.style.left = `${Math.round(MARGIN + clamp(p.fx, 0, 1) * Math.max(0, w))}px`;
      li.style.top = `${Math.round(MARGIN + clamp(p.fy, 0, 1) * Math.max(0, hgt))}px`;
    }
  }

  /* ---------------------------------------------------------------- icons -- */

  for (const app of apps.filter((a) => a.desktop !== false)) {
    const btn = h('button', {
      class: 'desktop-icon', type: 'button', dataset: { appId: app.id },
      title: `${app.title} — double-click or press Enter to open`,
    },
    h('img', { src: app.icon, alt: '', width: 40, height: 40, draggable: 'false' }),
    h('span', { class: 'desktop-icon-label' }, app.desktopTitle ?? app.title));
    const li = h('li', {}, btn);
    items.set(app.id, li);
    list.append(li);

    let lastPointer = 'mouse';
    let justDragged = false;

    btn.addEventListener('pointerdown', (e) => {
      lastPointer = e.pointerType;
      if (isMobile() || e.button !== 0 || e.pointerType === 'touch') return;

      const start = { x: e.clientX, y: e.clientY, left: li.offsetLeft, top: li.offsetTop };
      let dragging = false;
      btn.setPointerCapture(e.pointerId);

      const move = (ev) => {
        const dx = ev.clientX - start.x;
        const dy = ev.clientY - start.y;
        if (!dragging) {
          if (Math.hypot(dx, dy) < DRAG_THRESHOLD) return;
          dragging = true;
          select(btn);
          li.classList.add('dragging');
          li.style.zIndex = String(++z); // dragged icon on top of the others
        }
        li.style.left = `${clamp(start.left + dx, 0, desktop.clientWidth - ICON_W)}px`;
        li.style.top = `${clamp(start.top + dy, 0, desktop.clientHeight - ICON_H)}px`;
      };
      const end = () => {
        btn.removeEventListener('pointermove', move);
        btn.removeEventListener('pointerup', end);
        btn.removeEventListener('pointercancel', end);
        if (!dragging) return;
        li.classList.remove('dragging');
        justDragged = true; // the click that follows a drag must not count
        setTimeout(() => { justDragged = false; }, 0);
        const { w, h: hgt } = area();
        positions[app.id] = {
          fx: w > 0 ? clamp((li.offsetLeft - MARGIN) / w, 0, 1) : 0,
          fy: hgt > 0 ? clamp((li.offsetTop - MARGIN) / hgt, 0, 1) : 0,
        };
        save();
      };
      btn.addEventListener('pointermove', move);
      btn.addEventListener('pointerup', end);
      btn.addEventListener('pointercancel', end);
    });

    // Mouse: single click selects, double click opens. Touch/mobile: single tap opens.
    btn.addEventListener('click', () => {
      if (justDragged) return;
      select(btn);
      if (lastPointer === 'touch' || isMobile()) openApp(app.id);
    });
    btn.addEventListener('dblclick', () => { if (!justDragged) openApp(app.id); });
    btn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); openApp(app.id); }
    });
  }

  const missing = [...items.keys()].filter((id) => !positions[id]);
  if (missing.length) scatter(missing);
  layout();

  window.addEventListener('resize', layout);
  onMobileChange(layout);

  /* -------------------------------------------------------- desktop clicks -- */

  // Clicking the empty desktop deselects icons and deactivates windows.
  desktop.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.window, .desktop-icon, .desktop-menu')) return;
    select(null);
    closeMenu();
    wm.blurAll();
  });

  // Right-click on the empty desktop: a tiny context menu.
  let menu = null;
  function closeMenu() { menu?.remove(); menu = null; }
  desktop.addEventListener('contextmenu', (e) => {
    if (isMobile() || e.target.closest('.window')) return;
    e.preventDefault();
    closeMenu();
    const item = (label, action) => h('button', {
      class: 'menu-item', type: 'button', role: 'menuitem',
      onClick: () => { closeMenu(); action(); },
    }, label);
    const extra = extraMenuItems?.(closeMenu) ?? [];
    menu = h('div', { class: 'menu-dropdown desktop-menu', role: 'menu', 'aria-label': 'Desktop' },
      item('Shuffle icons', shuffle),
      item('Line up icons', lineUp),
      extra.length > 0 && h('div', { class: 'menu-sep', role: 'separator' }),
      extra);
    desktop.append(menu);
    menu.style.left = `${clamp(e.clientX, 0, desktop.clientWidth - menu.offsetWidth)}px`;
    menu.style.top = `${clamp(e.clientY, 0, desktop.clientHeight - menu.offsetHeight)}px`;
    menu.querySelector('.menu-item').focus();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

  // When a window closes and nothing is left, return keyboard focus to its icon.
  on('wm:closed', ({ appId }) => {
    if (!wm.active && appId) list.querySelector(`[data-app-id="${appId}"]`)?.focus({ preventScroll: true });
  });
}

/**
 * Desktop wallpaper (list in data/wallpapers.json).
 *  - random by default: every visit gets a different one from the last
 *  - tray icon or right-click on the desktop: next wallpaper, pick one, random on/off
 *  - picking a specific wallpaper turns random off, so the choice is kept on the next visit
 *  - the choice is remembered in localStorage
 */
import { h, on, fetchJSON, storage, announce } from './utils.js';

const STORAGE_KEY = 'jl-portfolio:wallpaper';

function loadState() {
  try {
    const s = JSON.parse(storage.get(STORAGE_KEY));
    return { random: s?.random !== false, id: s?.id ?? null };
  } catch {
    return { random: true, id: null };
  }
}

/**
 * @returns {(close: () => void) => Node[]} builds the wallpaper entries of a menu
 */
export function initWallpaper({ desktop, button }) {
  const state = loadState();
  let wallpapers = [];
  let request = 0;

  const save = () => storage.set(STORAGE_KEY, JSON.stringify(state));

  /** Show a wallpaper once its image has loaded, so the desktop never flashes empty. */
  function show(wallpaper) {
    state.id = wallpaper.id;
    save();
    const current = ++request;
    const img = new Image();
    img.onload = () => {
      if (current !== request) return; // another one was picked meanwhile
      desktop.style.backgroundImage = `url("${img.src}")`;
      desktop.style.backgroundColor = wallpaper.color ?? '';
      desktop.classList.toggle('wallpaper-logo', !!wallpaper.logo);
      desktop.classList.toggle('wallpaper-light', !!wallpaper.light);
    };
    img.src = wallpaper.src;
  }

  function showRandom() {
    const others = wallpapers.filter((w) => w.id !== state.id);
    const pool = others.length ? others : wallpapers;
    show(pool[Math.floor(Math.random() * pool.length)]);
  }

  function next() {
    const i = wallpapers.findIndex((w) => w.id === state.id);
    const wallpaper = wallpapers[(i + 1) % wallpapers.length];
    show(wallpaper);
    announce(`Wallpaper: ${wallpaper.title}`);
  }

  function pick(wallpaper) {
    state.random = false;
    show(wallpaper);
    announce(`Wallpaper: ${wallpaper.title}`);
  }

  function toggleRandom() {
    state.random = !state.random;
    save();
    if (state.random) showRandom();
    announce(`Random wallpaper ${state.random ? 'on' : 'off'}`);
  }

  function menuItems(close) {
    if (!wallpapers.length) return [];
    const item = (label, action, attrs = {}) => h('button', {
      class: 'menu-item', type: 'button', role: 'menuitem', ...attrs,
      onClick: () => { close(); action(); },
    }, label);
    const separator = () => h('div', { class: 'menu-sep', role: 'separator' });
    return [
      item('Next wallpaper', next),
      separator(),
      ...wallpapers.map((w) => item(w.title, () => pick(w), {
        role: 'menuitemradio', 'aria-checked': String(w.id === state.id),
      })),
      separator(),
      item('Random on every visit', toggleRandom, { role: 'menuitemcheckbox', 'aria-checked': String(state.random) }),
    ];
  }

  /* ------------------------------------------------------------ tray menu -- */

  let menu = null;

  function closeMenu({ returnFocus = false } = {}) {
    if (!menu) return;
    menu.remove();
    menu = null;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  }

  function openMenu() {
    const items = menuItems(() => closeMenu({ returnFocus: true }));
    if (!items.length) return;
    menu = h('div', { class: 'menu-dropdown tray-menu', role: 'menu', 'aria-label': 'Wallpaper' }, items);
    document.body.append(menu);
    const { left, width } = button.getBoundingClientRect();
    const max = document.documentElement.clientWidth - menu.offsetWidth - 4;
    menu.style.left = `${Math.max(4, Math.min(left + width / 2 - menu.offsetWidth / 2, max))}px`;
    button.setAttribute('aria-expanded', 'true');
    menu.querySelector('.menu-item').focus();

    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation(); // Esc would also close the active window
        closeMenu({ returnFocus: true });
      } else if (e.key === 'Tab') {
        closeMenu({ returnFocus: true });
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        const all = [...menu.querySelectorAll('.menu-item')];
        const i = all.indexOf(document.activeElement);
        all[(i + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length].focus();
      }
    });
  }

  const toggleMenu = () => (menu ? closeMenu({ returnFocus: true }) : openMenu());
  button.addEventListener('click', toggleMenu);
  button.addEventListener('contextmenu', (e) => { e.preventDefault(); toggleMenu(); });
  document.addEventListener('pointerdown', (e) => {
    if (menu && !menu.contains(e.target) && !button.contains(e.target)) closeMenu();
  });
  window.addEventListener('resize', () => closeMenu());
  on('frame:focus', () => closeMenu()); // clicks inside the game never reach this page

  /* ---------------------------------------------------------------- start -- */

  fetchJSON('data/wallpapers.json').then((data) => {
    wallpapers = data.wallpapers ?? [];
    if (!wallpapers.length) return;
    const saved = wallpapers.find((w) => w.id === state.id);
    if (state.random || !saved) showRandom();
    else show(saved);
    button.hidden = false;
  }).catch((err) => console.error(err)); // the CSS wallpaper stays

  return menuItems;
}

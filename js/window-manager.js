/**
 * Window manager.
 *
 * - Creates windows (<section role="dialog">) inside the windows layer.
 * - Drag by title bar, resize by corners/edges (aspect-locked windows: corners only).
 * - Minimize / maximize / close, z-order, active vs. inactive styling.
 * - Optional menu bar with dropdowns.
 * - Emits `wm:change` on the bus whenever the set of windows or their state changes
 *   (the taskbar and the URL hash listen to it).
 *
 * Window options (create):
 *   id, appId, title, icon, content (Node), menu, className,
 *   width, height                 default outer size (clamped to the screen)
 *   contentSize {width,height,target}  size the window so `target` gets exactly this size
 *   aspect {ratio, target}        keep `target` at this aspect ratio while resizing
 *   resizable, maximizable, minimizable, taskbar (show a taskbar button)
 *   minimized                     create without showing it (stays in the taskbar)
 *   manageFocus                   the app moves DOM focus itself (e.g. the game iframe)
 *   onActivate, onDeactivate, onMinimize, onRestore, onResize, onClose (return false to cancel)
 */
import { h, emit, isMobile } from './utils.js';

const MIN_W = 240;
const MIN_H = 150;
const CASCADE_STEP = 26;
const KEEP_VISIBLE = 80; // px of a window that must stay on screen while dragging

const clamp = (v, min, max) => Math.min(Math.max(v, min), Math.max(min, max));

export class WindowManager {
  constructor(layer) {
    this.layer = layer;
    /** @type {Map<string, object>} insertion order = taskbar order */
    this.windows = new Map();
    this.z = 100;
    this.activeId = null;
    this.cascade = 0;
    this.msgCount = 0;

    // Close open dropdown menus when clicking anywhere else.
    document.addEventListener('pointerdown', (e) => {
      if (!e.target.closest?.('.menu-wrap.open')) this.closeMenus();
    }, true);

    window.addEventListener('resize', () => this.#keepOnScreen());
  }

  /* ------------------------------------------------------------ queries -- */

  has(id) { return this.windows.has(id); }
  get(id) { return this.windows.get(id); }
  list() { return [...this.windows.values()]; }
  get active() { return this.activeId ? this.windows.get(this.activeId) ?? null : null; }

  #area() {
    return { w: this.layer.clientWidth, h: this.layer.clientHeight };
  }

  /* ------------------------------------------------------------- create -- */

  create(options) {
    const o = {
      width: 560, height: 420,
      resizable: true, maximizable: true, minimizable: true, taskbar: true,
      ...options,
    };
    if (this.windows.has(o.id)) {
      this.focus(o.id, { moveFocus: true });
      return this.windows.get(o.id);
    }

    const btnMin = o.minimizable && h('button', {
      class: 'tb-btn tb-min', type: 'button', 'aria-label': 'Minimize', title: 'Minimize',
      onClick: () => this.minimize(o.id),
    });
    const btnMax = o.maximizable && h('button', {
      class: 'tb-btn tb-max', type: 'button', 'aria-label': 'Maximize', title: 'Maximize',
      onClick: () => this.toggleMaximize(o.id),
    });
    const btnClose = h('button', {
      class: 'tb-btn tb-close', type: 'button', 'aria-label': 'Close', title: 'Close',
      onClick: () => this.close(o.id),
    });
    // Only visible on mobile (each program is full screen with a back button).
    const btnBack = h('button', {
      class: 'tb-back', type: 'button', 'aria-label': 'Back to desktop',
      onClick: () => this.close(o.id),
    }, '‹ Back');

    const titleBar = h('div', { class: 'title-bar' },
      btnBack,
      o.icon && h('img', { class: 'title-icon', src: o.icon, alt: '', width: 16, height: 16, draggable: 'false' }),
      h('span', { class: 'title-text' }, o.title),
      h('div', { class: 'title-controls' }, btnMin, btnMax, btnClose),
    );

    const body = h('div', { class: 'window-body' }, o.content);
    const el = h('section', {
      class: `window ${o.className ?? ''}`.trim(),
      role: 'dialog',
      'aria-modal': 'false',
      'aria-label': o.title,
      tabindex: '-1',
      dataset: { winId: o.id },
    }, titleBar, o.menu && this.#menuBar(o.menu), body);

    const win = { id: o.id, el, body, titleBar, btnMax, opts: o, minimized: false, maximized: false, prevRect: null };

    if (o.resizable) {
      const dirs = o.aspect ? ['nw', 'ne', 'sw', 'se'] : ['n', 's', 'e', 'w', 'nw', 'ne', 'sw', 'se'];
      for (const dir of dirs) {
        const handle = h('div', { class: `rh rh-${dir}`, 'aria-hidden': 'true' });
        handle.addEventListener('pointerdown', (e) => this.#startResize(win, dir, e));
        el.append(handle);
      }
    }

    // Any interaction inside the window activates it. Capture phase so it runs
    // before the target's own handlers. (Clicks *inside* iframes never reach us:
    // main.js detects those through window blur.)
    el.addEventListener('pointerdown', () => this.focus(o.id), true);
    titleBar.addEventListener('pointerdown', (e) => this.#startDrag(win, e));
    titleBar.addEventListener('dblclick', (e) => {
      if (o.maximizable && !e.target.closest('button') && !isMobile()) this.toggleMaximize(o.id);
    });

    this.windows.set(o.id, win);
    el.style.visibility = 'hidden';
    this.layer.append(el);
    this.#placeInitially(win);
    el.style.visibility = '';

    if (o.minimized) {
      win.minimized = true;
      el.classList.add('minimized', 'inactive');
      this.#changed();
    } else {
      this.focus(o.id, { moveFocus: true });
    }
    return win;
  }

  /** Size + centre a new window (cascading slightly so windows don't stack exactly). */
  #placeInitially(win) {
    const { el, opts: o } = win;
    const area = this.#area();
    let w = Math.min(o.width, area.w - 16);
    let hgt = o.autoHeight ? null : Math.min(o.height, area.h - 16);
    el.style.width = `${w}px`;
    if (hgt) el.style.height = `${hgt}px`;

    if (o.contentSize) {
      // Measure the window "chrome" around the target and size the window so the
      // target gets exactly contentSize — or the largest same-ratio size that fits.
      const t = o.contentSize.target;
      const chromeW = el.offsetWidth - t.clientWidth;
      const chromeH = el.offsetHeight - t.clientHeight;
      const scale = Math.min(1,
        (area.w - 16 - chromeW) / o.contentSize.width,
        (area.h - 16 - chromeH) / o.contentSize.height);
      w = Math.floor(o.contentSize.width * scale) + chromeW;
      hgt = Math.floor(o.contentSize.height * scale) + chromeH;
      el.style.width = `${w}px`;
      el.style.height = `${hgt}px`;
    }

    hgt = el.offsetHeight;
    const offset = (this.cascade++ % 6) * CASCADE_STEP;
    el.style.left = `${clamp(Math.round((area.w - w) / 2) + offset, 0, area.w - w)}px`;
    el.style.top = `${clamp(Math.round((area.h - hgt) / 2) + offset, 0, area.h - hgt)}px`;
  }

  /* ------------------------------------------------------- focus/state -- */

  /**
   * Bring a window to the front and mark it active (restoring it if minimized).
   * moveFocus: also move keyboard focus into the window (not for windows that
   * manage focus themselves, e.g. the game).
   */
  focus(id, { moveFocus = false } = {}) {
    const win = this.windows.get(id);
    if (!win) return;
    if (win.minimized) {
      win.minimized = false;
      win.el.classList.remove('minimized');
      win.opts.onRestore?.(win);
    }
    if (this.activeId && this.activeId !== id) this.#deactivate(this.windows.get(this.activeId));
    this.activeId = id;
    win.el.classList.remove('inactive');
    win.el.style.zIndex = String(++this.z);
    if (moveFocus && !win.opts.manageFocus && !win.el.contains(document.activeElement)) {
      win.el.focus({ preventScroll: true });
    }
    win.opts.onActivate?.(win);
    this.#changed();
  }

  /** Deactivate everything (clicking the empty desktop). */
  blurAll() {
    if (!this.activeId) return;
    this.#deactivate(this.windows.get(this.activeId));
    this.activeId = null;
    this.#changed();
  }

  #deactivate(win) {
    if (!win) return;
    win.el.classList.add('inactive');
    win.opts.onDeactivate?.(win);
  }

  minimize(id) {
    const win = this.windows.get(id);
    if (!win || win.minimized) return;
    win.minimized = true;
    win.el.classList.add('minimized', 'inactive');
    win.opts.onMinimize?.(win);
    if (this.activeId === id) {
      this.activeId = null;
      this.#activateTopmost();
    }
    this.#changed();
  }

  toggleMaximize(id) {
    const win = this.windows.get(id);
    if (!win || !win.opts.maximizable) return;
    const { el } = win;
    if (win.maximized) {
      const r = win.prevRect;
      Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
      el.classList.remove('maximized');
    } else {
      win.prevRect = { left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
      el.classList.add('maximized');
    }
    win.maximized = !win.maximized;
    win.btnMax?.setAttribute('aria-label', win.maximized ? 'Restore' : 'Maximize');
    win.btnMax?.setAttribute('title', win.maximized ? 'Restore' : 'Maximize');
    win.opts.onResize?.(win);
    this.focus(id);
  }

  close(id) {
    const win = this.windows.get(id);
    if (!win) return;
    if (win.opts.onClose?.(win) === false) return;
    win.el.remove();
    this.windows.delete(id);
    if (this.activeId === id) {
      this.activeId = null;
      this.#activateTopmost({ moveFocus: true });
    }
    emit('wm:closed', { id, appId: win.opts.appId });
    this.#changed();
  }

  #activateTopmost(opts) {
    const visible = this.list().filter((w) => !w.minimized);
    if (!visible.length) return;
    const top = visible.reduce((a, b) => (Number(a.el.style.zIndex) > Number(b.el.style.zIndex) ? a : b));
    this.focus(top.id, opts);
  }

  #changed() {
    emit('wm:change', { activeId: this.activeId });
  }

  /* ------------------------------------------------------ drag/resize -- */

  #startDrag(win, e) {
    if (e.button !== 0 || win.maximized || isMobile() || e.target.closest('button')) return;
    e.preventDefault(); // no text selection while dragging
    const { el } = win;
    const handle = e.currentTarget;
    const area = this.#area();
    const start = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop };

    handle.setPointerCapture(e.pointerId);
    this.layer.classList.add('wm-busy'); // iframes ignore the pointer while dragging

    const move = (ev) => {
      el.style.left = `${clamp(start.left + ev.clientX - start.x, KEEP_VISIBLE - el.offsetWidth, area.w - KEEP_VISIBLE)}px`;
      el.style.top = `${clamp(start.top + ev.clientY - start.y, 0, area.h - 30)}px`;
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.layer.classList.remove('wm-busy');
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  #startResize(win, dir, e) {
    if (e.button !== 0 || win.maximized || isMobile()) return;
    e.preventDefault();
    e.stopPropagation();
    this.focus(win.id);

    const { el, opts: o } = win;
    const handle = e.currentTarget;
    const area = this.#area();
    const r = { x: e.clientX, y: e.clientY, left: el.offsetLeft, top: el.offsetTop, width: el.offsetWidth, height: el.offsetHeight };
    // For aspect-locked windows: the window chrome around the target is constant.
    const chrome = o.aspect && {
      w: el.offsetWidth - o.aspect.target.clientWidth,
      h: el.offsetHeight - o.aspect.target.clientHeight,
    };

    handle.setPointerCapture(e.pointerId);
    this.layer.classList.add('wm-busy');

    const move = (ev) => {
      const dx = ev.clientX - r.x;
      const dy = ev.clientY - r.y;
      // Space available in the drag direction (window can't grow off-screen).
      const maxW = dir.includes('w') ? r.left + r.width : area.w - r.left;
      const maxH = dir.includes('n') ? r.top + r.height : area.h - r.top;

      let w = r.width + (dir.includes('e') ? dx : dir.includes('w') ? -dx : 0);
      let hgt = r.height + (dir.includes('s') ? dy : dir.includes('n') ? -dy : 0);
      w = clamp(w, MIN_W, maxW);
      hgt = clamp(hgt, MIN_H, maxH);

      if (chrome) {
        // Width drives height; if that is too tall, height drives width.
        hgt = chrome.h + (w - chrome.w) / o.aspect.ratio;
        if (hgt > maxH) {
          hgt = maxH;
          w = chrome.w + (hgt - chrome.h) * o.aspect.ratio;
        }
      }

      el.style.width = `${Math.round(w)}px`;
      el.style.height = `${Math.round(hgt)}px`;
      if (dir.includes('w')) el.style.left = `${Math.round(r.left + r.width - w)}px`;
      if (dir.includes('n')) el.style.top = `${Math.round(r.top + r.height - hgt)}px`;
      o.onResize?.(win);
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      this.layer.classList.remove('wm-busy');
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  /** After a browser resize, pull windows back on screen and shrink oversize ones. */
  #keepOnScreen() {
    const area = this.#area();
    for (const win of this.windows.values()) {
      if (win.maximized) { win.opts.onResize?.(win); continue; }
      const { el } = win;
      if (el.offsetWidth > area.w) el.style.width = `${Math.max(MIN_W, area.w)}px`;
      if (el.offsetHeight > area.h) el.style.height = `${Math.max(MIN_H, area.h)}px`;
      el.style.left = `${clamp(el.offsetLeft, KEEP_VISIBLE - el.offsetWidth, area.w - KEEP_VISIBLE)}px`;
      el.style.top = `${clamp(el.offsetTop, 0, area.h - 30)}px`;
      win.opts.onResize?.(win);
    }
  }

  /* --------------------------------------------------------------- menus -- */

  /**
   * menu: [{ label, action }]                 top-level button
   *     | [{ label, items: [{label, action} | '-'] }]   dropdown
   */
  #menuBar(menu) {
    const bar = h('div', { class: 'menu-bar', role: 'menubar' });
    for (const entry of menu) {
      if (!entry.items) {
        bar.append(h('button', {
          class: 'menu-top', type: 'button', role: 'menuitem',
          onClick: () => { this.closeMenus(); entry.action(); },
        }, entry.label));
        continue;
      }
      const wrap = h('div', { class: 'menu-wrap' });
      const top = h('button', {
        class: 'menu-top', type: 'button', role: 'menuitem', 'aria-haspopup': 'menu', 'aria-expanded': 'false',
        onClick: () => {
          const willOpen = !wrap.classList.contains('open');
          this.closeMenus();
          if (willOpen) {
            wrap.classList.add('open');
            top.setAttribute('aria-expanded', 'true');
            wrap.querySelector('.menu-item')?.focus();
          }
        },
      }, entry.label);
      const list = h('div', { class: 'menu-dropdown', role: 'menu', 'aria-label': entry.label },
        entry.items.map((item) => (item === '-'
          ? h('div', { class: 'menu-sep', role: 'separator' })
          : h('button', {
            class: 'menu-item', type: 'button', role: 'menuitem',
            onClick: () => { this.closeMenus(); item.action(); },
          }, item.label))),
      );
      // Arrow keys inside an open dropdown.
      list.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        e.preventDefault();
        const items = [...list.querySelectorAll('.menu-item')];
        const i = items.indexOf(document.activeElement);
        items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
      });
      wrap.append(top, list);
      bar.append(wrap);
    }
    return bar;
  }

  /** Close every open dropdown. Returns true if one was open. */
  closeMenus() {
    const open = this.layer.querySelectorAll('.menu-wrap.open');
    open.forEach((wrap) => {
      wrap.classList.remove('open');
      wrap.querySelector('.menu-top')?.setAttribute('aria-expanded', 'false');
    });
    return open.length > 0;
  }

  /* ---------------------------------------------------------- dialogs -- */

  /**
   * Small message box window.
   * buttons: [{ label, action?, primary? }] — the box closes, then `action` runs.
   */
  messageBox({ title, message, icon = 'info', buttons = [{ label: 'OK', primary: true }], width = 380 }) {
    const id = `msg-${++this.msgCount}`;
    const buttonEls = buttons.map((b) => h('button', {
      class: `btn${b.primary ? ' btn-primary' : ''}`, type: 'button',
      onClick: () => { this.close(id); b.action?.(); },
    }, b.label));
    const content = h('div', { class: 'msgbox' },
      h('div', { class: 'msgbox-body' },
        h('img', { class: 'msgbox-icon', src: `assets/icons/${icon}.svg`, alt: '', width: 32, height: 32 }),
        h('div', { class: 'msgbox-text' }, message)),
      h('div', { class: 'msgbox-buttons' }, buttonEls),
    );
    this.create({
      id, title, content, width, autoHeight: true, className: 'msgbox-window',
      resizable: false, maximizable: false, minimizable: false, taskbar: false,
    });
    (buttonEls.find((b) => b.classList.contains('btn-primary')) ?? buttonEls[0])?.focus();
    return id;
  }
}

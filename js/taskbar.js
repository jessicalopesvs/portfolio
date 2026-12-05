/**
 * Taskbar: one button per open window, the tray clock and tray balloons.
 */
import { h, on, reducedMotion } from './utils.js';

export class Taskbar {
  /**
   * @param {{ container: HTMLElement, wm: import('./window-manager.js').WindowManager }} opts
   */
  constructor({ container, wm }) {
    this.container = container;
    this.wm = wm;
    this.buttons = new Map(); // window id -> button
    on('wm:change', () => this.render());
  }

  render() {
    const wins = this.wm.list().filter((w) => w.opts.taskbar !== false);
    const ids = new Set(wins.map((w) => w.id));

    for (const [id, btn] of this.buttons) {
      if (!ids.has(id)) { btn.remove(); this.buttons.delete(id); }
    }
    for (const win of wins) {
      let btn = this.buttons.get(win.id);
      if (!btn) {
        btn = h('button', {
          class: 'task-btn', type: 'button', title: win.opts.title,
          onClick: () => this.#toggle(win.id),
        },
        win.opts.icon && h('img', { src: win.opts.icon, alt: '', width: 16, height: 16, draggable: 'false' }),
        h('span', {}, win.opts.taskbarTitle ?? win.opts.title));
        this.buttons.set(win.id, btn);
      }
      this.container.append(btn); // keeps DOM order = window creation order
      const pressed = this.wm.activeId === win.id && !win.minimized;
      btn.setAttribute('aria-pressed', String(pressed));
      btn.classList.toggle('is-minimized', win.minimized);
    }
  }

  /** Classic behaviour: clicking the active window's button minimizes it, otherwise restore + focus. */
  #toggle(id) {
    const win = this.wm.get(id);
    if (!win) return;
    if (this.wm.activeId === id && !win.minimized) this.wm.minimize(id);
    else this.wm.focus(id, { moveFocus: true });
  }
}

/** Real clock in the tray, re-rendered at the start of every minute. */
export function startClock(el) {
  const tick = () => {
    const now = new Date();
    el.textContent = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
    el.dateTime = now.toISOString();
    el.title = now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    setTimeout(tick, 60_000 - (now.getSeconds() * 1000 + now.getMilliseconds()) + 50);
  };
  tick();
}

/**
 * Notification balloon pointing at the tray. Disappears by itself after `timeout`
 * (the timer pauses while hovered/focused so it can still be read and clicked).
 */
export function showBalloon({ title, text, actionLabel, onAction, timeout = 8000, iconSrc }) {
  document.querySelector('.balloon')?.remove();
  let timer;

  const el = h('div', { class: 'balloon', role: 'status' });
  const close = () => {
    clearTimeout(timer);
    el.classList.add('is-leaving');
    setTimeout(() => el.remove(), reducedMotion() ? 0 : 200);
  };
  const arm = () => { clearTimeout(timer); timer = setTimeout(close, timeout); };

  el.append(
    h('button', { class: 'balloon-close', type: 'button', 'aria-label': 'Dismiss notification', onClick: close }, '×'),
    h('p', { class: 'balloon-title' }, iconSrc && h('img', { src: iconSrc, alt: '', width: 16, height: 16 }), title),
    text && h('p', { class: 'balloon-text' }, text),
    h('button', { class: 'balloon-action', type: 'button', onClick: () => { close(); onAction(); } }, actionLabel),
  );
  el.addEventListener('pointerenter', () => clearTimeout(timer));
  el.addEventListener('pointerleave', arm);
  el.addEventListener('focusin', () => clearTimeout(timer));
  el.addEventListener('focusout', arm);

  document.body.append(el);
  arm();
  return close;
}

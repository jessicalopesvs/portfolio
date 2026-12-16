/**
 * Start menu: programs on the left, quick links on the right, "Shut down" at the bottom.
 * Keyboard: Up/Down move between items, Esc closes (handled in main.js), focus leaving closes.
 */
import { h, safeUrl, isPlaceholder } from './utils.js';

export class StartMenu {
  constructor({ button, menu, apps, profile, openApp, onShutdown, onPrivacy }) {
    this.button = button;
    this.menu = menu;

    const item = (app) => h('button', {
      class: 'sm-item', type: 'button', role: 'menuitem',
      onClick: () => { this.close(); openApp(app.id); },
    }, h('img', { src: app.icon, alt: '', width: 28, height: 28 }), h('span', {}, app.title));

    const link = (label, href, iconSrc) => {
      const url = !isPlaceholder(href) && safeUrl(href);
      return url && h('a', {
        class: 'sm-item', role: 'menuitem', href: url, 'data-track': 'contact_click', 'data-track-label': label,
        ...(url.startsWith('mailto:') ? {} : { target: '_blank', rel: 'noopener noreferrer' }),
        onClick: () => this.close(),
      }, h('img', { src: iconSrc, alt: '', width: 22, height: 22 }), h('span', {}, label));
    };

    const byId = (id) => apps.find((a) => a.id === id);
    const quick = ['cv', 'projects', 'contact'].map(byId).filter(Boolean);

    const photo = h('img', { src: profile.photo || 'assets/icons/user.svg', alt: '', width: 44, height: 44 });
    photo.addEventListener('error', () => { photo.src = 'assets/icons/user.svg'; }, { once: true });

    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', 'Start menu');
    menu.replaceChildren(
      h('div', { class: 'sm-header' },
        photo,
        h('span', {}, profile.name ?? 'Jéssica Lopes')),
      h('div', { class: 'sm-body' },
        h('div', { class: 'sm-left' }, apps.filter((a) => a.startMenu !== false).map(item)),
        h('div', { class: 'sm-right' },
          quick.map((app) => h('button', {
            class: 'sm-item', type: 'button', role: 'menuitem',
            onClick: () => { this.close(); openApp(app.id); },
          }, h('img', { src: app.icon, alt: '', width: 22, height: 22 }), h('span', {}, app.title))),
          h('div', { class: 'sm-sep', role: 'separator' }),
          link('GitHub ↗', profile.github, 'assets/icons/link.svg'),
          link('LinkedIn ↗', profile.linkedin, 'assets/icons/link.svg'),
          profile.email && link('E-mail me', `mailto:${profile.email}`, 'assets/icons/contact.svg'),
        )),
      h('div', { class: 'sm-footer' },
        onPrivacy && h('button', {
          class: 'sm-power', type: 'button', role: 'menuitem',
          onClick: () => { this.close(); onPrivacy(); },
        }, h('img', { src: 'assets/icons/privacy.svg', alt: '', width: 22, height: 22 }), 'Privacy settings'),
        h('button', {
          class: 'sm-power', type: 'button', role: 'menuitem',
          onClick: () => { this.close(); onShutdown(); },
        }, h('img', { src: 'assets/icons/power.svg', alt: '', width: 22, height: 22 }), 'Shut down')),
    );

    button.addEventListener('click', () => this.toggle());
    // Click outside closes.
    document.addEventListener('pointerdown', (e) => {
      if (this.isOpen && !menu.contains(e.target) && !button.contains(e.target)) this.close();
    });
    // Keyboard navigation.
    menu.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...menu.querySelectorAll('[role="menuitem"]')];
      const i = items.indexOf(document.activeElement);
      items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus();
    });
    // Tabbing out of the menu closes it.
    menu.addEventListener('focusout', () => {
      setTimeout(() => {
        const a = document.activeElement;
        if (this.isOpen && !menu.contains(a) && a !== button) this.close({ returnFocus: false });
      });
    });
  }

  get isOpen() { return !this.menu.hidden; }

  open() {
    this.menu.hidden = false;
    this.button.setAttribute('aria-expanded', 'true');
    this.menu.querySelector('[role="menuitem"]')?.focus();
  }

  close({ returnFocus = false } = {}) {
    if (!this.isOpen) return;
    this.menu.hidden = true;
    this.button.setAttribute('aria-expanded', 'false');
    if (returnFocus) this.button.focus();
  }

  toggle() {
    if (this.isOpen) this.close();
    else this.open();
  }
}

/**
 * Reusable "file explorer" layout: toolbar (Back), address bar, blue task pane
 * on the left, content area and status bar. Used by Articles, Projects,
 * Dashboards and the Recycle Bin.
 */
import { h, icon, externalLink } from '../utils.js';

export function createExplorer({ address = '', addressIcon = 'assets/icons/folder.svg' } = {}) {
  let backHandler = null;

  const backBtn = h('button', { class: 'ex-tool', type: 'button', disabled: true, onClick: () => backHandler?.() },
    h('span', { class: 'ex-back-arrow', 'aria-hidden': 'true' }, '◀'), 'Back');
  const addrIcon = icon(addressIcon, 16);
  const addrText = h('span', { class: 'ex-address-text' }, address);
  const pane = h('aside', { class: 'ex-pane', 'aria-label': 'Tasks' });
  const main = h('div', { class: 'ex-main', tabindex: '-1' });
  const status = h('div', { class: 'ex-status', 'aria-live': 'polite' });

  const root = h('div', { class: 'explorer' },
    h('div', { class: 'ex-toolbar' }, backBtn),
    h('div', { class: 'ex-addressbar' },
      h('span', { class: 'ex-address-label' }, 'Address'),
      h('div', { class: 'ex-address' }, addrIcon, addrText)),
    h('div', { class: 'ex-content' }, pane, main),
    status,
  );

  return {
    root,
    main,
    setAddress(text, iconSrc) {
      addrText.textContent = text;
      if (iconSrc) addrIcon.src = iconSrc;
    },
    /** Pass a function to enable the Back button, or null to disable it. */
    setBack(fn) {
      backHandler = fn;
      backBtn.disabled = !fn;
    },
    setContent(...nodes) {
      main.replaceChildren(...nodes.flat().filter((n) => n != null && n !== false));
      main.scrollTop = 0;
    },
    setStatus(text) {
      status.textContent = text;
    },
    /**
     * sections: [{ title, links: [{ label, onClick?, href?, pressed?, icon? }] } | { title, body: Node }]
     */
    setPane(sections) {
      pane.replaceChildren(...sections.filter(Boolean).map((s) => h('section', { class: 'ex-pane-section' },
        h('h3', {}, s.title),
        s.body ?? h('ul', {}, s.links.filter(Boolean).map((l) => h('li', {},
          l.href
            ? externalLink(l.href, [l.icon && icon(l.icon, 16), l.label], { class: 'ex-pane-link' })
            : h('button', {
              class: 'ex-pane-link link-button', type: 'button', onClick: l.onClick,
              'aria-pressed': l.pressed == null ? null : String(l.pressed),
            }, l.icon && icon(l.icon, 16), l.label)))))));
    },
  };
}

/** One clickable item (file/folder) in the content area. */
export function fileItem({ iconSrc, title, sub, badge, onOpen, label }) {
  return h('button', { class: 'ex-item', type: 'button', onClick: onOpen, 'aria-label': label },
    icon(iconSrc, 32),
    h('span', { class: 'ex-item-text' },
      h('span', { class: 'ex-item-title' }, title, badge && h('span', { class: 'ex-badge' }, badge)),
      sub && h('span', { class: 'ex-item-sub' }, sub)));
}

/** Titled group of items ("Pinned", "All repositories"…). */
export function group(title, items, cls = 'ex-grid') {
  return h('section', { class: 'ex-group' },
    title && h('h2', { class: 'ex-group-title' }, title),
    h('div', { class: cls }, items));
}

/**
 * Contact — e-mail (mailto + copy), LinkedIn and GitHub. Deliberately no form.
 */
import { h, safeUrl, isPlaceholder, announce } from '../utils.js';

export function open({ wm, app, profile }) {
  const row = ({ iconSrc, label, value, href, external }) => {
    const url = safeUrl(href);
    if (!url || isPlaceholder(href)) return null;
    return h('a', {
      class: 'contact-row', href: url, 'data-track': 'contact_click', 'data-track-label': label,
      ...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {}),
    },
    h('img', { src: iconSrc, alt: '', width: 32, height: 32 }),
    h('span', {}, h('span', { class: 'contact-label' }, label), h('span', { class: 'contact-value' }, value)));
  };

  const hasEmail = profile.email && !isPlaceholder(profile.email);
  const copyBtn = hasEmail && h('button', {
    class: 'btn', type: 'button', 'data-track': 'contact_click', 'data-track-label': 'Copy e-mail',
    onClick: async () => {
      try {
        await navigator.clipboard.writeText(profile.email);
        copyBtn.textContent = 'Copied!';
        announce('E-mail address copied.');
      } catch {
        copyBtn.textContent = profile.email;
      }
      setTimeout(() => { copyBtn.textContent = 'Copy e-mail'; }, 2000);
    },
  }, 'Copy e-mail');

  const handle = (url) => url?.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

  const content = h('div', { class: 'contact' },
    h('p', { class: 'contact-intro' }, profile.availability ?? 'Happy to chat.', ' The fastest way to reach me:'),
    hasEmail && row({ iconSrc: 'assets/icons/contact.svg', label: 'E-mail', value: profile.email, href: `mailto:${profile.email}` }),
    row({ iconSrc: 'assets/icons/link.svg', label: 'LinkedIn', value: handle(profile.linkedin), href: profile.linkedin, external: true }),
    row({ iconSrc: 'assets/icons/projects.svg', label: 'GitHub', value: handle(profile.github), href: profile.github, external: true }),
    copyBtn && h('p', { class: 'contact-actions' }, copyBtn),
  );

  return wm.create({
    id: app.id, appId: app.id, title: app.title, icon: app.icon, content,
    width: app.width ?? 420, height: app.height ?? 380,
  });
}

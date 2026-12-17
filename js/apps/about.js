/**
 * About me / My Computer — photo, short bio, stack, languages and location
 * (all from data/profile.json), styled like a "System Properties" dialog.
 */
import { h } from '../utils.js';
import { watchContent } from '../engagement.js';

export function open({ wm, app, profile, openApp }) {
  const photo = h('img', {
    class: 'about-photo', src: profile.photo || 'assets/icons/user.svg', alt: `Photo of ${profile.name}`, width: 150, height: 150,
  });
  photo.addEventListener('error', () => { photo.src = 'assets/icons/user.svg'; }, { once: true });

  const content = h('div', { class: 'about' },
    h('div', { class: 'about-side' },
      photo,
      h('h2', {}, profile.name),
      h('p', { class: 'about-role' }, profile.role),
      profile.location && h('p', { class: 'about-loc' }, profile.location),
      h('div', { class: 'about-actions' },
        h('button', { class: 'btn btn-primary', type: 'button', onClick: () => openApp('cv') }, 'My CV'),
        h('button', { class: 'btn', type: 'button', onClick: () => openApp('contact') }, 'Contact'))),
    h('div', { class: 'about-main' },
      h('fieldset', { class: 'group' },
        h('legend', {}, 'About me'),
        (profile.bio ?? []).map((p) => h('p', {}, p))),
      profile.stack?.length > 0 && h('fieldset', { class: 'group' },
        h('legend', {}, 'Stack'),
        h('p', { class: 'chips' }, profile.stack.map((s) => h('span', { class: 'chip' }, s)))),
      profile.languages?.length > 0 && h('fieldset', { class: 'group' },
        h('legend', {}, 'Languages'),
        h('ul', { class: 'about-langs' }, profile.languages.map((l) => h('li', {}, h('strong', {}, l.name), ` — ${l.level}`)))),
      h('fieldset', { class: 'group' },
        h('legend', {}, 'System'),
        h('dl', { class: 'about-system' },
          h('dt', {}, 'Location'), h('dd', {}, profile.location ?? '—'),
          profile.availability && [h('dt', {}, 'Status'), h('dd', {}, profile.availability)],
          h('dt', {}, 'Uptime'), h('dd', {}, 'Since the first “Hello, world”'))),
    ));

  const win = wm.create({
    id: app.id, appId: app.id, title: app.title, icon: app.icon, content,
    width: app.width ?? 640, height: app.height ?? 520,
  });
  // Scroll depth and reading time; closing the window ends the view.
  watchContent({ appId: app.id, type: 'about', name: 'About me', scroller: content });
  return win;
}

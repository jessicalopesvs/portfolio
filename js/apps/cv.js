/**
 * My CV — a word-processor-style document ("JessPad") with the CV as real HTML
 * (from data/cv.json) plus a "Download PDF" button.
 */
import { h, fetchJSON, externalLink, safeUrl, isPlaceholder } from '../utils.js';
import { watchContent } from '../engagement.js';

/** The URL if it serves a real PDF, otherwise null. Add assets/cv.pdf and the buttons appear. */
async function pdfIfAvailable(url) {
  if (!url) return null;
  try {
    const res = await fetch(url, { method: 'HEAD' });
    return res.ok && /pdf/i.test(res.headers.get('content-type') ?? '') ? url : null;
  } catch {
    return null;
  }
}

export async function open({ wm, app, profile, openApp }) {
  const cv = await fetchJSON('data/cv.json');
  // Only offer the PDF if it really exists (a missing file would download the 404 HTML page).
  const pdf = await pdfIfAvailable(safeUrl(profile.cvPdf));

  const toolbar = h('div', { class: 'pad-toolbar' },
    pdf && h('a', { class: 'btn btn-primary', href: pdf, download: '', 'data-track': 'cv_download' },
      h('img', { src: 'assets/icons/download.svg', alt: '', width: 16, height: 16 }), 'Download PDF'),
    pdf && externalLink(pdf, 'Open PDF ↗', { class: 'btn' }),
    h('button', { class: 'btn', type: 'button', onClick: () => openApp('contact') }, 'Contact me'),
  );

  // Purely decorative word-processor chrome.
  const formatBar = h('div', { class: 'pad-format', 'aria-hidden': 'true' },
    h('span', { class: 'pad-select' }, 'Tahoma'),
    h('span', { class: 'pad-select pad-select-sm' }, '10'),
    h('span', { class: 'pad-fmt' }, h('b', {}, 'B')),
    h('span', { class: 'pad-fmt' }, h('i', {}, 'I')),
    h('span', { class: 'pad-fmt' }, h('u', {}, 'U')));
  const ruler = h('div', { class: 'pad-ruler', 'aria-hidden': 'true' });

  const contacts = [
    profile.location && h('span', {}, profile.location),
    profile.linkedin && !isPlaceholder(profile.linkedin) && externalLink(profile.linkedin, 'LinkedIn'),
    profile.github && externalLink(profile.github, 'GitHub'),
  ];

  const section = (title, ...children) => h('section', { class: 'cv-section' }, h('h2', {}, title), ...children);

  const page = h('article', { class: 'cv-page', 'aria-label': 'Curriculum vitae' },
    h('header', { class: 'cv-header' },
      h('h1', {}, profile.name),
      h('p', { class: 'cv-role' }, profile.role),
      h('p', { class: 'cv-contacts' }, contacts)),

    cv.summary && section('Profile', h('p', {}, cv.summary)),

    cv.experience?.length > 0 && section('Experience', cv.experience.map((job) => h('div', { class: 'cv-entry' },
      h('div', { class: 'cv-entry-head' },
        h('p', { class: 'cv-entry-title' }, h('strong', {}, job.role), job.company && ` · ${job.company}`),
        h('p', { class: 'cv-dates' }, [job.start, job.end].filter(Boolean).join(' – '), job.location && ` · ${job.location}`)),
      job.bullets?.length > 0 && h('ul', {}, job.bullets.map((b) => h('li', {}, b)))))),

    cv.projects?.length > 0 && section('Projects', cv.projects.map((p) => h('div', { class: 'cv-entry' },
      h('p', { class: 'cv-entry-title' }, h('strong', {}, p.name), p.url && [' · ', externalLink(p.url, 'link ↗')]),
      p.description && h('p', {}, p.description)))),

    cv.skills && section('Skills', h('dl', { class: 'cv-skills' },
      Object.entries(cv.skills).map(([group, items]) => [h('dt', {}, group), h('dd', {}, items.join(', '))]))),

    cv.education?.length > 0 && section('Education', cv.education.map((ed) => h('div', { class: 'cv-entry' },
      h('div', { class: 'cv-entry-head' },
        h('p', { class: 'cv-entry-title' }, h('strong', {}, ed.degree), ed.school && ` · ${ed.school}`),
        h('p', { class: 'cv-dates' }, [ed.start, ed.end].filter(Boolean).join(' – ')))))),

    cv.certifications?.length > 0 && section('Certifications', h('p', {}, cv.certifications.join(' · '))),

    profile.languages?.length > 0 && section('Languages',
      h('p', {}, profile.languages.map((l) => `${l.name} (${l.level})`).join(' · '))),
  );

  const scroller = h('div', { class: 'pad-scroll' }, page);
  const content = h('div', { class: 'pad' },
    toolbar, formatBar, ruler,
    scroller,
    h('div', { class: 'pad-status' }, cv.updated ? `Last updated ${cv.updated}` : 'Ready'));

  const win = wm.create({
    id: app.id, appId: app.id, title: `${app.title} - JessPad`, taskbarTitle: app.title,
    icon: app.icon, content, width: app.width ?? 760, height: app.height ?? 640,
  });
  // Scroll depth and reading time; closing the window ends the view.
  watchContent({ appId: app.id, type: 'cv', name: 'CV', scroller });
  return win;
}

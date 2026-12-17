/**
 * Dashboards — thumbnail gallery from data/dashboards.json. Opening one loads its
 * public embed (Power BI / Tableau Public / Looker Studio) in a lazy iframe.
 */
import { h, fetchJSON, externalLink, safeUrl, isPlaceholder, isPublishedDashboard } from '../utils.js';
import { track } from '../analytics.js';
import { createExplorer } from '../lib/explorer.js';
import { watchContent } from '../engagement.js';

const ROOT = 'C:\\Users\\Jessica\\Dashboards';

export async function open({ wm, app }) {
  const data = await fetchJSON('data/dashboards.json');
  // Unfinished entries are only visible in development.
  const items = (data.dashboards ?? []).filter((d) => !import.meta.env.PROD || isPublishedDashboard(d));
  const ex = createExplorer({ address: ROOT });
  let stopWatch = null; // the dashboard being viewed

  ex.setPane([
    { title: 'About these', body: h('p', { class: 'ex-pane-text' }, data.intro ?? 'Interactive dashboards. Click one to open the live version.') },
    { title: 'Tools', body: h('p', { class: 'chips' }, [...new Set(items.map((d) => d.tool))].map((t) => h('span', { class: 'chip' }, t))) },
  ]);

  const thumb = (d) => (safeUrl(d.thumbnail)
    ? h('img', { class: 'dash-thumb', src: d.thumbnail, alt: '', loading: 'lazy' })
    : h('span', { class: 'dash-thumb dash-thumb-empty', 'aria-hidden': 'true' }, d.tool));

  function showGallery() {
    stopWatch?.();
    stopWatch = null;
    ex.setBack(null);
    ex.setAddress(ROOT, 'assets/icons/folder.svg');
    ex.setContent(h('div', { class: 'dash-grid' }, items.map((d) => h('button', {
      class: 'dash-card', type: 'button', onClick: () => showDashboard(d),
    },
    thumb(d),
    h('span', { class: 'dash-title' }, d.title),
    h('span', { class: 'dash-sub' }, [d.tool, d.description].filter(Boolean).join(' · '))))));
    ex.setStatus(`${items.length} object(s)`);
  }

  function showDashboard(d) {
    track('content_view', { app_id: app.id, content_type: 'dashboard', content_name: d.title });
    ex.setBack(showGallery);
    ex.setAddress(`${ROOT}\\${d.title}`, 'assets/icons/dashboards.svg');
    const url = !isPlaceholder(d.embedUrl) && safeUrl(d.embedUrl);
    ex.setContent(h('div', { class: 'dash-view' },
      h('div', { class: 'dash-view-head' },
        h('h2', {}, d.title),
        url && externalLink(d.link ?? d.embedUrl, 'Open in a new tab ↗', { class: 'btn' })),
      d.description && h('p', {}, d.description),
      url
        ? h('iframe', { class: 'dash-frame', src: url, title: `${d.title} (${d.tool})`, loading: 'lazy', allowfullscreen: true })
        : h('p', { class: 'muted' }, 'Coming soon — this dashboard has not been published yet.')));
    ex.setStatus(d.title);
    stopWatch?.();
    // Time only: the dashboard lives in an iframe, so scroll depth means nothing here.
    stopWatch = watchContent({ appId: app.id, type: 'dashboard', name: d.title, scroller: ex.main, scroll: false });
  }

  showGallery();
  return wm.create({
    id: app.id, appId: app.id, title: app.title, icon: app.icon, content: ex.root,
    width: app.width ?? 880, height: app.height ?? 600,
  });
}

/**
 * Articles — explorer window over data/articles.json.
 * Items with `markdown` open in the internal reader; items with only `url` open externally.
 */
import { h, fetchJSON, fetchText, formatDate, safeUrl, externalLink } from '../utils.js';
import { track } from '../analytics.js';
import { createExplorer, fileItem, group } from '../lib/explorer.js';
import { renderMarkdown } from '../lib/markdown.js';

const ROOT = 'C:\\Users\\Jessica\\Documents\\Articles';

export async function open({ wm, app, openApp }) {
  const data = await fetchJSON('data/articles.json');
  const articles = [...(data.articles ?? [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tags = [...new Set(articles.flatMap((a) => a.tags ?? []))].sort();
  const ex = createExplorer({ address: ROOT });
  let activeTag = null;

  const openArticle = (a) => {
    track('content_view', { app_id: app.id, content_type: a.markdown ? 'article' : 'article_external', content_name: a.title });
    if (a.markdown) showReader(a);
    else if (safeUrl(a.url)) window.open(safeUrl(a.url), '_blank', 'noopener');
  };

  function renderPane() {
    ex.setPane([
      {
        title: 'Filter by tag',
        links: [
          { label: 'All articles', pressed: activeTag === null, onClick: () => { activeTag = null; showList(); } },
          ...tags.map((t) => ({ label: `#${t}`, pressed: activeTag === t, onClick: () => { activeTag = t; showList(); } })),
        ],
      },
      {
        title: 'Other places',
        links: [
          { label: 'Git / Projects', icon: 'assets/icons/projects.svg', onClick: () => openApp('projects') },
          { label: 'My CV', icon: 'assets/icons/cv.svg', onClick: () => openApp('cv') },
        ],
      },
    ]);
  }

  function showList() {
    const list = activeTag ? articles.filter((a) => a.tags?.includes(activeTag)) : articles;
    renderPane();
    ex.setBack(null);
    ex.setAddress(activeTag ? `${ROOT}\\#${activeTag}` : ROOT, 'assets/icons/folder.svg');
    ex.setContent(list.length
      ? group(null, list.map((a) => fileItem({
        iconSrc: a.markdown ? 'assets/icons/markdown.svg' : 'assets/icons/link.svg',
        title: a.title,
        sub: [formatDate(a.date), a.summary, a.tags?.length && a.tags.map((t) => `#${t}`).join(' ')].filter(Boolean).join(' · '),
        label: `${a.title}${a.markdown ? '' : ' (opens in a new tab)'}`,
        onOpen: () => openArticle(a),
      })), 'ex-list')
      : h('p', { class: 'muted' }, 'No articles yet.'));
    ex.setStatus(`${list.length} object(s)`);
  }

  async function showReader(a) {
    ex.setBack(showList);
    ex.setAddress(`${ROOT}\\${a.markdown.split('/').pop()}`, 'assets/icons/markdown.svg');
    ex.setContent(h('p', { class: 'muted' }, 'Opening…'));
    try {
      const md = await fetchText(a.markdown);
      ex.setContent(h('article', { class: 'md-reader' },
        h('p', { class: 'md-meta' }, [formatDate(a.date), ...(a.tags ?? []).map((t) => `#${t}`)].filter(Boolean).join(' · ')),
        h('div', { html: renderMarkdown(md) }),
        safeUrl(a.url) && h('p', { class: 'md-meta' }, externalLink(a.url, 'Also published here ↗'))));
      ex.setStatus(a.title);
      ex.main.focus({ preventScroll: true });
    } catch (err) {
      console.error(err);
      ex.setContent(h('p', {}, 'This article could not be loaded.'));
    }
  }

  showList();
  return wm.create({
    id: app.id, appId: app.id, title: app.title, icon: app.icon, content: ex.root,
    width: app.width ?? 760, height: app.height ?? 520,
  });
}

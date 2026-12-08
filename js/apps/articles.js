/**
 * Articles in "Jessysplorer", an early-2000s style web browser.
 *
 * Pages: home (all articles), tag pages, search results and the article reader.
 * Back / Forward / Refresh / Home keep a real history; Alt+← / Alt+→ work too.
 * The address bar shows jess://articles/... and doubles as a search box.
 * Items with `markdown` open in the browser; items with only `url` open in a new tab.
 */
import { h, fetchJSON, fetchText, formatDate, safeUrl, externalLink } from '../utils.js';
import { track } from '../analytics.js';
import { renderMarkdown } from '../lib/markdown.js';

const SCHEME = 'jess://articles';
const NAME = 'Jessysplorer';

export async function open({ wm, app, openApp, profile }) {
  const data = await fetchJSON('data/articles.json');
  const articles = [...(data.articles ?? [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tags = [...new Set(articles.flatMap((a) => a.tags ?? []))].sort();
  const byId = new Map(articles.map((a) => [a.id, a]));

  /* --- history ------------------------------------------------------------------ */
  // A page is { type: 'home' } | { type: 'tag', tag } | { type: 'search', q } | { type: 'article', id }
  const history = [];
  let index = -1;
  let win = null;

  /* --- chrome ------------------------------------------------------------------- */
  const tool = (cls, label, onClick, text) => h('button', {
    class: `br-tool ${cls}`, type: 'button', 'aria-label': label, title: label, onClick,
  }, h('span', { class: 'br-tool-icon', 'aria-hidden': 'true' }), text && h('span', { class: 'br-tool-text' }, text));

  const backBtn = tool('br-back', 'Back (Alt+Left)', () => go(index - 1), 'Back');
  const fwdBtn = tool('br-forward', 'Forward (Alt+Right)', () => go(index + 1));
  const refreshBtn = tool('br-refresh', 'Refresh', () => render(history[index]));
  const homeBtn = tool('br-home', 'Home', () => navigate({ type: 'home' }));
  const throbber = h('span', { class: 'br-throbber', 'aria-hidden': 'true' });

  const address = h('input', {
    class: 'br-address-input', type: 'text', value: SCHEME, spellcheck: 'false', autocomplete: 'off',
    'aria-label': 'Address. Type to search the articles, then press Enter.',
  });
  const goBtn = h('button', { class: 'br-go', type: 'button', onClick: () => submitAddress() }, 'Go');
  const addressForm = h('form', { class: 'br-addressbar', role: 'search', onSubmit: (e) => { e.preventDefault(); submitAddress(); } },
    h('label', { class: 'br-address-label' }, 'Address'),
    h('div', { class: 'br-address' }, h('img', { src: 'assets/icons/browser.svg', alt: '', width: 16, height: 16 }), address),
    goBtn);

  const linksBar = h('nav', { class: 'br-links', 'aria-label': 'Links' },
    h('span', { class: 'br-links-label' }, 'Links'),
    tags.map((t) => h('button', { class: 'br-link', type: 'button', onClick: () => navigate({ type: 'tag', tag: t }) }, `#${t}`)),
    h('span', { class: 'br-links-sep', 'aria-hidden': 'true' }),
    h('button', { class: 'br-link', type: 'button', onClick: () => openApp('cv') }, 'My CV'),
    h('button', { class: 'br-link', type: 'button', onClick: () => openApp('projects') }, 'Git / Projects'));

  const page = h('div', { class: 'br-page', tabindex: '-1' });
  const statusText = h('span', { class: 'br-status-text' }, 'Done');
  const status = h('div', { class: 'br-status', 'aria-live': 'polite' },
    h('img', { src: 'assets/icons/browser.svg', alt: '', width: 14, height: 14 }), statusText,
    h('span', { class: 'br-status-zone' }, 'Internet'));

  const root = h('div', { class: 'browser' },
    h('div', { class: 'br-toolbar' }, backBtn, fwdBtn, refreshBtn, homeBtn, h('span', { class: 'br-spacer' }), throbber),
    addressForm,
    linksBar,
    page,
    status);

  root.addEventListener('keydown', (e) => {
    if (!e.altKey) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(index - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(index + 1); }
  });

  /* --- navigation --------------------------------------------------------------- */
  function urlOf(p) {
    if (p.type === 'article' || p.type === 'missing') return `${SCHEME}/${p.id}`;
    if (p.type === 'tag') return `${SCHEME}?tag=${p.tag}`;
    if (p.type === 'search') return `${SCHEME}?q=${p.q}`;
    return SCHEME;
  }

  function navigate(p) {
    history.splice(index + 1);
    history.push(p);
    index = history.length - 1;
    render(p);
  }

  function go(i) {
    if (i < 0 || i >= history.length) return;
    index = i;
    render(history[i]);
  }

  function submitAddress() {
    const text = address.value.trim();
    const id = text.replace(/^jess:\/\/articles\/?/i, '').replace(/^\//, '');
    if (!text || text.toLowerCase() === SCHEME) navigate({ type: 'home' });
    else if (byId.has(id)) navigate({ type: 'article', id });
    else if (/^jess:\/\/articles\/[^?]/i.test(text)) navigate({ type: 'missing', id });
    else {
      const tag = text.match(/\?tag=([\w-]+)/)?.[1] ?? (text.startsWith('#') ? text.slice(1) : null);
      if (tag && tags.includes(tag)) navigate({ type: 'tag', tag });
      else navigate({ type: 'search', q: text.replace(/^jess:\/\/articles\/?\??(q=)?/i, '') });
    }
  }

  function setTitle(text) {
    const title = text ? `${text} - ${NAME}` : NAME;
    if (!win) return;
    win.opts.title = title;
    const el = win.el.querySelector('.title-text');
    if (el) el.textContent = title;
  }

  function setLoading(on) {
    root.classList.toggle('is-loading', on);
    if (on) statusText.textContent = 'Opening page…';
  }

  async function render(p) {
    backBtn.disabled = index <= 0;
    fwdBtn.disabled = index >= history.length - 1;
    address.value = urlOf(p);
    setLoading(true);
    // A short beat so the throbber and "Opening page…" feel like a page load.
    await new Promise((r) => setTimeout(r, 180));
    try {
      if (p.type === 'article') await showArticle(byId.get(p.id));
      else if (p.type === 'missing') showError();
      else if (p.type === 'tag') showList(articles.filter((a) => a.tags?.includes(p.tag)), `Tagged #${p.tag}`);
      else if (p.type === 'search') showList(search(p.q), `Results for “${p.q}”`);
      else showHome();
    } catch (err) {
      console.error(err);
      showError();
    }
    setLoading(false);
    page.scrollTop = 0;
  }

  /* --- pages -------------------------------------------------------------------- */
  const siteHeader = () => h('header', { class: 'br-site-header' },
    h('p', { class: 'br-site-name' }, h('button', { class: 'link-button', type: 'button', onClick: () => navigate({ type: 'home' }) }, `${profile?.name ?? 'Jéssica Lopes'} · Notes`)),
    h('p', { class: 'br-site-tagline' }, 'Writing about building things: games, front-ends and this very portfolio.'));

  const tagChips = (a) => (a.tags ?? []).map((t) => h('button', {
    class: 'br-tag', type: 'button', onClick: () => navigate({ type: 'tag', tag: t }),
  }, `#${t}`));

  const card = (a) => h('article', { class: 'br-card' },
    h('h2', { class: 'br-card-title' },
      h('button', {
        class: 'link-button', type: 'button', onClick: () => openArticle(a),
        'aria-label': `${a.title}${a.markdown ? '' : ' (opens in a new tab)'}`,
      }, a.title, a.markdown ? '' : ' ↗')),
    h('p', { class: 'br-card-meta' }, formatDate(a.date)),
    a.summary && h('p', { class: 'br-card-summary' }, a.summary),
    h('p', { class: 'br-card-tags' }, tagChips(a)));

  function showHome() {
    setTitle('Articles');
    page.replaceChildren(h('div', { class: 'br-site' }, siteHeader(),
      articles.length ? articles.map(card) : h('p', { class: 'muted' }, 'No articles yet.')));
    statusText.textContent = `Done · ${articles.length} article(s)`;
  }

  function showList(list, heading) {
    setTitle(heading);
    page.replaceChildren(h('div', { class: 'br-site' }, siteHeader(),
      h('h1', { class: 'br-list-heading' }, heading),
      list.length ? list.map(card) : h('p', { class: 'muted' }, 'Nothing found. Try another word, or go Home.')));
    statusText.textContent = `Done · ${list.length} article(s)`;
  }

  function search(q) {
    const needle = q.toLowerCase();
    return articles.filter((a) => [a.title, a.summary, ...(a.tags ?? [])].join(' ').toLowerCase().includes(needle));
  }

  async function showArticle(a) {
    if (!a) { showError(); return; }
    const md = await fetchText(a.markdown);
    setTitle(a.title);
    statusText.textContent = 'Done';
    page.replaceChildren(h('div', { class: 'br-site' }, siteHeader(),
      h('article', { class: 'md-reader br-article' },
        h('p', { class: 'md-meta' }, formatDate(a.date), ' · ', tagChips(a)),
        h('div', { html: renderMarkdown(md) }),
        safeUrl(a.url) && h('p', { class: 'md-meta' }, externalLink(a.url, 'Also published here ↗'))),
      h('p', { class: 'br-article-foot' },
        h('button', { class: 'link-button', type: 'button', onClick: () => navigate({ type: 'home' }) }, '← All articles'))));
    page.focus({ preventScroll: true });
  }

  function showError() {
    setTitle('Page not found');
    page.replaceChildren(h('div', { class: 'br-site br-error' },
      h('h1', {}, 'This page cannot be displayed'),
      h('p', {}, 'The article you are looking for might have been moved, or the address is mistyped.'),
      h('ul', {},
        h('li', {}, h('button', { class: 'link-button', type: 'button', onClick: () => navigate({ type: 'home' }) }, 'Go to the home page')),
        h('li', {}, 'Click the ', h('strong', {}, 'Back'), ' button to try another link.'))));
    statusText.textContent = 'Done';
  }

  function openArticle(a) {
    track('content_view', { app_id: app.id, content_type: a.markdown ? 'article' : 'article_external', content_name: a.title });
    if (a.markdown) navigate({ type: 'article', id: a.id });
    else if (safeUrl(a.url)) window.open(safeUrl(a.url), '_blank', 'noopener');
  }

  /* --- window ------------------------------------------------------------------- */
  win = wm.create({
    id: app.id, appId: app.id, title: NAME, taskbarTitle: NAME, icon: app.icon, content: root,
    className: 'browser-window',
    width: app.width ?? 820, height: app.height ?? 600,
    menu: [
      { label: 'File', items: [
        { label: 'Home', action: () => navigate({ type: 'home' }) },
        '-',
        { label: 'Close', action: () => wm.close(app.id) },
      ] },
      { label: 'Favorites', items: articles.filter((a) => a.markdown).map((a) => ({ label: a.title, action: () => openArticle(a) })) },
      { label: 'Help', items: [
        { label: `About ${NAME}`, action: () => wm.messageBox({
          title: `About ${NAME}`, icon: 'info',
          message: `${NAME} — a tiny pretend web browser for reading my articles. No tabs, no pop-ups, no plug-ins.`,
        }) },
      ] },
    ],
  });
  navigate({ type: 'home' });
  return win;
}

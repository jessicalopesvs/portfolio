/**
 * Articles in "Jessysplorer", a tabbed web browser in the style of Chrome.
 *
 * - Tab strip with "+" (new tab) and "×" (close); middle-click closes a tab.
 *   Ctrl/Cmd-click or middle-click on an article or tag opens it in a background tab.
 *   Closing the last tab closes the window, like a real browser.
 * - Each tab keeps its own history (Back / Forward, also Alt+← / Alt+→), title and scroll.
 * - Pages: new tab page, home (all articles), tag pages, search results, article reader,
 *   "This page cannot be displayed".
 * - The omnibox shows jess://articles/... and doubles as a search box.
 * - A status bubble (bottom left) shows the link under the mouse and "Waiting for…" while loading.
 * The site's own address follows the active tab (#articles/<id>), so an article can be shared.
 * Items with `markdown` open in the browser; items with only `url` open in a new real tab.
 */
import { h, emit, fetchJSON, fetchText, formatDate, safeUrl, externalLink } from '../utils.js';
import { track } from '../analytics.js';
import { watchContent } from '../engagement.js';
import { renderMarkdown } from '../lib/markdown.js';
import { parseFrontmatter } from '../lib/frontmatter.js';

const SCHEME = 'jess://articles';
const NEW_TAB_URL = 'jess://newtab';
const NAME = 'Jessysplorer';
const MAX_TABS = 10;

/* Toolbar icons (inline SVG, trusted markup). */
const svg = (d) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false"><path d="${d}"/></svg>`;
const ICONS = {
  back: svg('M20 11H7.8l5.6-5.6L12 4l-8 8 8 8 1.4-1.4L7.8 13H20z'),
  forward: svg('M4 11h12.2l-5.6-5.6L12 4l8 8-8 8-1.4-1.4 5.6-5.6H4z'),
  reload: svg('M17.65 6.35A7.96 7.96 0 0 0 12 4a8 8 0 1 0 7.73 10h-2.08A6 6 0 1 1 12 6c1.66 0 3.14.69 4.22 1.78L13 11h7V4z'),
  stop: svg('M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z'),
  home: svg('M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z'),
  plus: svg('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z'),
  close: svg('M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z'),
  search: svg('M15.5 14h-.8l-.3-.3A6.5 6.5 0 1 0 14 15.5l.3.3v.8l5 5 1.5-1.5zm-6 0a4.5 4.5 0 1 1 0-9 4.5 4.5 0 0 1 0 9z'),
};

export async function open({ wm, app, openApp, profile, path }) {
  const data = await fetchJSON('data/articles.json');
  const articles = [...(data.articles ?? [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const tags = [...new Set(articles.flatMap((a) => a.tags ?? []))].sort();
  const byId = new Map(articles.map((a) => [a.id, a]));

  // A page is { type: 'newtab' } | { type: 'home' } | { type: 'tag', tag } | { type: 'search', q }
  //         | { type: 'article', id } | { type: 'missing', id }
  // A tab is { id, history, index, title, loading, panel, tabEl, titleEl, faviconEl, loadSeq, stopWatch }
  const tabs = [];
  let active = null;
  let nextTabId = 1;
  let win = null;

  /* --- browser chrome ------------------------------------------------------------ */
  const iconButton = (cls, label, iconSvg, onClick) => h('button', {
    class: `ch-btn ${cls}`, type: 'button', 'aria-label': label, title: label, onClick,
  }, h('span', { class: 'ch-btn-icon', html: iconSvg }));

  const tabList = h('div', { class: 'ch-tabs', role: 'tablist', 'aria-label': 'Tabs' });
  const newTabBtn = iconButton('ch-newtab', 'New tab', ICONS.plus, () => addTab({ type: 'newtab' }));
  const tabStrip = h('div', { class: 'ch-tabstrip' }, tabList, newTabBtn);

  const backBtn = iconButton('ch-back', 'Back (Alt+Left)', ICONS.back, () => go(active.index - 1));
  const fwdBtn = iconButton('ch-forward', 'Forward (Alt+Right)', ICONS.forward, () => go(active.index + 1));
  const reloadBtn = iconButton('ch-reload', 'Reload', ICONS.reload, () => render(active, active.history[active.index]));
  const homeBtn = iconButton('ch-home', 'Home', ICONS.home, () => navigate({ type: 'home' }));

  const address = h('input', {
    class: 'ch-omnibox-input', type: 'text', value: SCHEME, spellcheck: 'false', autocomplete: 'off',
    'aria-label': 'Address and search bar. Type to search the articles, then press Enter.',
    onFocus: () => address.select(),
  });
  const omnibox = h('form', { class: 'ch-omnibox', role: 'search', onSubmit: (e) => { e.preventDefault(); submitAddress(); } },
    h('span', { class: 'ch-omnibox-chip', title: 'You are viewing a page from Jessysplorer' },
      h('img', { src: 'assets/icons/browser.svg', alt: '', width: 14, height: 14 })),
    address);

  const toolbar = h('div', { class: 'ch-toolbar' }, backBtn, fwdBtn, reloadBtn, homeBtn, omnibox);

  const bookmark = (label, onClick, href) => h('button', {
    class: 'ch-bookmark', type: 'button', onClick, dataset: href ? { href } : {},
  }, h('span', { class: 'ch-bookmark-icon', 'aria-hidden': 'true' }), label);
  const bookmarks = h('nav', { class: 'ch-bookmarks', 'aria-label': 'Bookmarks' },
    bookmark('Articles', () => navigate({ type: 'home' }), SCHEME),
    tags.map((t) => bookmark(`#${t}`, () => navigate({ type: 'tag', tag: t }), `${SCHEME}?tag=${t}`)),
    h('span', { class: 'ch-bookmarks-sep', 'aria-hidden': 'true' }),
    bookmark('My CV', () => openApp('cv')),
    bookmark('Git / Projects', () => openApp('projects')));

  const viewport = h('div', { class: 'ch-viewport' });
  const statusBubble = h('div', { class: 'ch-status', 'aria-live': 'polite' });

  const root = h('div', { class: 'browser' },
    tabStrip,
    toolbar,
    bookmarks,
    h('div', { class: 'ch-content' }, viewport, statusBubble));

  root.addEventListener('keydown', (e) => {
    if (!e.altKey) return;
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(active.index - 1); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); go(active.index + 1); }
  });

  // Status bubble: show where a link goes, like hovering a link in a real browser.
  let hoverHref = '';
  root.addEventListener('mouseover', (e) => {
    const href = e.target.closest?.('[data-href]')?.dataset.href ?? '';
    if (href !== hoverHref) { hoverHref = href; updateStatus(); }
  });
  root.addEventListener('mouseleave', () => { hoverHref = ''; updateStatus(); });

  function updateStatus() {
    const text = hoverHref || (active?.loading ? `Waiting for ${urlOf(active.history[active.index])}…` : '');
    statusBubble.textContent = text;
    statusBubble.classList.toggle('is-visible', Boolean(text));
  }

  /* --- tabs ---------------------------------------------------------------------- */
  function addTab(firstPage, { background = false } = {}) {
    if (tabs.length >= MAX_TABS) {
      wm.messageBox({ title: NAME, icon: 'info', message: `That's a lot of tabs! Close one first (the limit is ${MAX_TABS}).` });
      return null;
    }
    const id = nextTabId++;
    const panel = h('div', {
      class: 'ch-page', id: `${app.id}-tabpanel-${id}`, role: 'tabpanel', tabindex: '-1', hidden: true,
    });
    const faviconEl = h('span', { class: 'ch-tab-favicon', 'aria-hidden': 'true' });
    const titleEl = h('span', { class: 'ch-tab-title' }, 'New Tab');
    const tabBtn = h('button', {
      class: 'ch-tab-main', type: 'button', role: 'tab', id: `${app.id}-tab-${id}`,
      'aria-controls': panel.id, 'aria-selected': 'false', tabindex: '-1',
      onClick: () => selectTab(tab),
      onKeydown: (e) => onTabKey(e, tab),
    }, faviconEl, titleEl);
    const closeBtn = h('button', {
      class: 'ch-tab-close', type: 'button', 'aria-label': 'Close tab', title: 'Close tab',
      html: ICONS.close, onClick: (e) => { e.stopPropagation(); closeTab(tab); },
    });
    const tabEl = h('div', { class: 'ch-tab', role: 'presentation' }, tabBtn, closeBtn);
    // Middle-click closes the tab.
    tabEl.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); closeTab(tab); } });
    tabEl.addEventListener('mousedown', (e) => { if (e.button === 1) e.preventDefault(); });
    panel.setAttribute('aria-labelledby', tabBtn.id);

    const tab = { id, history: [], index: -1, title: 'New Tab', loading: false, panel, tabEl, tabBtn, titleEl, faviconEl, loadSeq: 0 };
    tabs.push(tab);
    tabList.append(tabEl);
    viewport.append(panel);
    newTabBtn.disabled = tabs.length >= MAX_TABS;

    if (!background || !active) selectTab(tab);
    navigateIn(tab, firstPage);
    if (!background && firstPage.type === 'newtab') requestAnimationFrame(() => address.focus());
    return tab;
  }

  function selectTab(tab) {
    if (active === tab) return;
    if (active) {
      active.tabEl.classList.remove('is-active');
      active.tabBtn.setAttribute('aria-selected', 'false');
      active.tabBtn.tabIndex = -1;
      active.panel.hidden = true;
    }
    active = tab;
    tab.tabEl.classList.add('is-active');
    tab.tabBtn.setAttribute('aria-selected', 'true');
    tab.tabBtn.tabIndex = 0;
    tab.panel.hidden = false;
    tab.tabEl.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    syncChrome();
  }

  function closeTab(tab) {
    const i = tabs.indexOf(tab);
    if (i < 0) return;
    if (tabs.length === 1) { wm.close(app.id); return; }
    tabs.splice(i, 1);
    tab.stopWatch?.();
    tab.tabEl.remove();
    tab.panel.remove();
    newTabBtn.disabled = false;
    if (active === tab) {
      active = null;
      const next = tabs[Math.min(i, tabs.length - 1)];
      selectTab(next);
      next.tabBtn.focus({ preventScroll: true });
    }
  }

  function onTabKey(e, tab) {
    const i = tabs.indexOf(tab);
    let target = null;
    if (e.key === 'ArrowRight') target = tabs[(i + 1) % tabs.length];
    else if (e.key === 'ArrowLeft') target = tabs[(i - 1 + tabs.length) % tabs.length];
    else if (e.key === 'Home') target = tabs[0];
    else if (e.key === 'End') target = tabs[tabs.length - 1];
    else if (e.key === 'Delete') { e.preventDefault(); closeTab(tab); return; }
    if (target && !e.altKey) { e.preventDefault(); selectTab(target); target.tabBtn.focus(); }
  }

  /** Update the toolbar, omnibox and window title from the active tab. */
  function syncChrome() {
    if (!active) return;
    const p = active.history[active.index];
    backBtn.disabled = active.index <= 0;
    fwdBtn.disabled = active.index >= active.history.length - 1;
    if (p && document.activeElement !== address) address.value = p.type === 'newtab' ? '' : urlOf(p);
    address.placeholder = 'Search the articles or type a jess:// address';
    reloadBtn.querySelector('.ch-btn-icon').innerHTML = active.loading ? ICONS.stop : ICONS.reload;
    reloadBtn.setAttribute('aria-label', active.loading ? 'Stop' : 'Reload');
    reloadBtn.title = active.loading ? 'Stop' : 'Reload';
    setWindowTitle(active.title);
    updateStatus();
    syncHash(p);
  }

  /** Tell the shell which address this window stands for (see `wm:change` in main.js). */
  function syncHash(p) {
    if (!win) return;
    const hash = p?.type === 'article' ? `${app.id}/${p.id}` : app.id;
    if (win.opts.hash === hash) return;
    win.opts.hash = hash;
    emit('wm:change', { activeId: wm.activeId });
  }

  function setWindowTitle(text) {
    const title = text && text !== 'New Tab' ? `${text} - ${NAME}` : NAME;
    if (!win) return;
    win.opts.title = title;
    const el = win.el.querySelector('.title-text');
    if (el) el.textContent = title;
  }

  function setTabTitle(tab, text) {
    tab.title = text;
    tab.titleEl.textContent = text;
    tab.tabEl.title = text;
    if (tab === active) setWindowTitle(text);
  }

  function setLoading(tab, on) {
    tab.loading = on;
    tab.tabEl.classList.toggle('is-loading', on);
    if (tab === active) syncChrome();
  }

  /* --- navigation --------------------------------------------------------------- */
  function urlOf(p) {
    if (!p) return SCHEME;
    if (p.type === 'newtab') return NEW_TAB_URL;
    if (p.type === 'article' || p.type === 'missing') return `${SCHEME}/${p.id}`;
    if (p.type === 'tag') return `${SCHEME}?tag=${p.tag}`;
    if (p.type === 'search') return `${SCHEME}?q=${p.q}`;
    return SCHEME;
  }

  const navigate = (p) => navigateIn(active, p);

  function navigateIn(tab, p) {
    tab.history.splice(tab.index + 1);
    tab.history.push(p);
    tab.index = tab.history.length - 1;
    render(tab, p);
  }

  function go(i) {
    if (i < 0 || i >= active.history.length) return;
    active.index = i;
    render(active, active.history[i]);
  }

  /** Open a page in a new background tab (Ctrl/Cmd-click or middle-click). */
  function openInNewTab(p) { addTab(p, { background: true }); }

  /** Click handler for in-browser links: plain click navigates, modified click opens a tab. */
  const linkTo = (p, before) => (e) => {
    before?.();
    if (e.ctrlKey || e.metaKey || e.button === 1) { e.preventDefault(); openInNewTab(p); }
    else navigate(p);
  };
  const linkAttrs = (p, before) => {
    const handler = linkTo(p, before);
    return {
      dataset: { href: urlOf(p) },
      onClick: handler,
      onAuxclick: (e) => { if (e.button === 1) handler(e); },
      onMousedown: (e) => { if (e.button === 1) e.preventDefault(); },
    };
  };

  function submitAddress() {
    const text = address.value.trim();
    address.blur();
    const id = text.replace(/^jess:\/\/articles\/?/i, '').replace(/^\//, '');
    if (text.toLowerCase() === NEW_TAB_URL) navigate({ type: 'newtab' });
    else if (!text || text.toLowerCase() === SCHEME) navigate({ type: 'home' });
    else if (byId.has(id)) navigate({ type: 'article', id });
    else if (/^jess:\/\/articles\/[^?]/i.test(text)) navigate({ type: 'missing', id });
    else {
      const tag = text.match(/\?tag=([\w-]+)/)?.[1] ?? (text.startsWith('#') ? text.slice(1) : null);
      if (tag && tags.includes(tag)) navigate({ type: 'tag', tag });
      else navigate({ type: 'search', q: text.replace(/^jess:\/\/articles\/?\??(q=)?/i, '') });
    }
  }
  address.addEventListener('blur', () => syncChrome());
  address.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.preventDefault(); address.blur(); syncChrome(); }
  });

  async function render(tab, p) {
    const seq = ++tab.loadSeq;
    // Leaving the page ends its reading view (scroll depth and time on page).
    tab.stopWatch?.();
    tab.stopWatch = null;
    setLoading(tab, true);
    if (tab === active) syncChrome();
    if (p.type !== 'newtab') {
      // A short beat so the spinner and "Waiting for…" feel like a page load.
      await new Promise((r) => setTimeout(r, 180));
      if (seq !== tab.loadSeq) return; // a newer navigation in this tab won
    }
    try {
      const view = await buildPage(tab, p);
      if (seq !== tab.loadSeq) return;
      tab.panel.replaceChildren(view);
    } catch (err) {
      console.error(err);
      if (seq !== tab.loadSeq) return;
      tab.panel.replaceChildren(errorPage(tab));
    }
    setLoading(tab, false);
    tab.panel.scrollTop = 0;
    if (tab === active && p.type === 'article') tab.panel.focus({ preventScroll: true });
    const a = p.type === 'article' ? byId.get(p.id) : null;
    if (a?.markdown) {
      tab.stopWatch = watchContent({
        appId: app.id, type: 'article', name: a.title, scroller: tab.panel,
        isActive: () => tab === active && tabs.includes(tab),
      });
    }
  }

  function buildPage(tab, p) {
    if (p.type === 'newtab') return newTabPage(tab);
    if (p.type === 'article') return articlePage(tab, byId.get(p.id));
    if (p.type === 'missing') return errorPage(tab);
    if (p.type === 'tag') return listPage(tab, articles.filter((a) => a.tags?.includes(p.tag)), `Tagged #${p.tag}`);
    if (p.type === 'search') return listPage(tab, search(p.q), `Results for “${p.q}”`);
    return homePage(tab);
  }

  /* --- pages -------------------------------------------------------------------- */
  const siteHeader = () => h('header', { class: 'br-site-header' },
    h('p', { class: 'br-site-name' }, h('button', { class: 'link-button', type: 'button', ...linkAttrs({ type: 'home' }) }, `${profile?.name ?? 'Jéssica Lopes'} · Notes`)),
    h('p', { class: 'br-site-tagline' }, 'Writing about building things: games, front-ends and this very portfolio.'));

  const tagChips = (a) => (a.tags ?? []).map((t) => h('button', {
    class: 'br-tag', type: 'button', ...linkAttrs({ type: 'tag', tag: t }),
  }, `#${t}`));

  /** Drafts and scheduled articles only exist in `npm run dev`. */
  const statusLabel = (a) => (a.status && a.status !== 'published' ? h('strong', {}, ` · ${a.status.toUpperCase()}`) : null);

  const articleLink = (a, cls, ...children) => {
    const label = `${a.title}${a.markdown ? '' : ' (opens in a new tab)'}`;
    if (!a.markdown) {
      return h('button', {
        class: cls, type: 'button', 'aria-label': label, dataset: { href: safeUrl(a.url) ?? '' },
        onClick: () => openArticle(a),
      }, ...children, ' ↗');
    }
    return h('button', { class: cls, type: 'button', 'aria-label': label, ...linkAttrs({ type: 'article', id: a.id }, () => trackView(a)) }, ...children);
  };

  const card = (a) => h('article', { class: 'br-card' },
    h('h2', { class: 'br-card-title' }, articleLink(a, 'link-button', a.title)),
    h('p', { class: 'br-card-meta' }, formatDate(a.date), statusLabel(a)),
    a.summary && h('p', { class: 'br-card-summary' }, a.summary),
    h('p', { class: 'br-card-tags' }, tagChips(a)));

  function newTabPage(tab) {
    setTabTitle(tab, 'New Tab');
    const q = h('input', {
      class: 'ch-ntp-input', type: 'search', placeholder: 'Search the articles', 'aria-label': 'Search the articles',
    });
    const tile = (label, sub, attrs) => h('button', { class: 'ch-ntp-tile', type: 'button', ...attrs },
      h('span', { class: 'ch-ntp-tile-icon', 'aria-hidden': 'true' }, label.replace('#', '').slice(0, 1).toUpperCase()),
      h('span', { class: 'ch-ntp-tile-label' }, label),
      sub && h('span', { class: 'sr-only' }, sub));
    return h('div', { class: 'ch-ntp' },
      h('h1', { class: 'ch-ntp-logo' }, NAME),
      h('form', { class: 'ch-ntp-search', role: 'search', onSubmit: (e) => {
        e.preventDefault();
        const text = q.value.trim();
        navigate(text ? { type: 'search', q: text } : { type: 'home' });
      } }, h('span', { class: 'ch-ntp-search-icon', html: ICONS.search }), q),
      h('div', { class: 'ch-ntp-tiles' },
        tile('Articles', 'home page', linkAttrs({ type: 'home' })),
        articles.filter((a) => a.markdown).slice(0, 3).map((a) =>
          tile(a.title, 'article', linkAttrs({ type: 'article', id: a.id }, () => trackView(a)))),
        tags.slice(0, 3).map((t) => tile(`#${t}`, 'tag', linkAttrs({ type: 'tag', tag: t }))),
        tile('My CV', 'opens the CV', { onClick: () => openApp('cv') })));
  }

  function homePage(tab) {
    setTabTitle(tab, 'Articles');
    return h('div', { class: 'br-site' }, siteHeader(),
      articles.length ? articles.map(card) : h('p', { class: 'muted' }, 'No articles yet.'));
  }

  function listPage(tab, list, heading) {
    setTabTitle(tab, heading);
    return h('div', { class: 'br-site' }, siteHeader(),
      h('h1', { class: 'br-list-heading' }, heading),
      list.length ? list.map(card) : h('p', { class: 'muted' }, 'Nothing found. Try another word, or go Home.'));
  }

  function search(q) {
    const needle = q.toLowerCase();
    return articles.filter((a) => [a.title, a.summary, ...(a.tags ?? [])].join(' ').toLowerCase().includes(needle));
  }

  async function articlePage(tab, a) {
    if (!a) return errorPage(tab);
    const md = await fetchText(a.markdown);
    setTabTitle(tab, a.title);
    return h('div', { class: 'br-site' }, siteHeader(),
      h('article', { class: 'md-reader br-article' },
        h('p', { class: 'md-meta' }, formatDate(a.date), statusLabel(a), ' · ', tagChips(a)),
        h('h1', {}, a.title),
        h('div', { html: renderMarkdown(parseFrontmatter(md).body) }),
        safeUrl(a.url) && h('p', { class: 'md-meta' }, externalLink(a.url, 'Also published here ↗'))),
      h('p', { class: 'br-article-foot' },
        h('button', { class: 'link-button', type: 'button', ...linkAttrs({ type: 'home' }) }, '← All articles')));
  }

  function errorPage(tab) {
    setTabTitle(tab, 'Page not found');
    return h('div', { class: 'br-site br-error' },
      h('h1', {}, 'This page cannot be displayed'),
      h('p', {}, 'The article you are looking for might have been moved, or the address is mistyped.'),
      h('ul', {},
        h('li', {}, h('button', { class: 'link-button', type: 'button', ...linkAttrs({ type: 'home' }) }, 'Go to the home page')),
        h('li', {}, 'Click the ', h('strong', {}, 'Back'), ' button to try another link.')));
  }

  function trackView(a) {
    track('content_view', { app_id: app.id, content_type: a.markdown ? 'article' : 'article_external', content_name: a.title });
  }

  function openArticle(a) {
    trackView(a);
    if (a.markdown) navigate({ type: 'article', id: a.id });
    else if (safeUrl(a.url)) window.open(safeUrl(a.url), '_blank', 'noopener');
  }

  /* --- window ------------------------------------------------------------------- */
  win = wm.create({
    id: app.id, appId: app.id, title: NAME, taskbarTitle: NAME, icon: app.icon, content: root,
    className: 'browser-window',
    width: app.width ?? 860, height: app.height ?? 620,
    menu: [
      { label: 'File', items: [
        { label: 'New tab', action: () => addTab({ type: 'newtab' }) },
        { label: 'Close tab', action: () => active && closeTab(active) },
        '-',
        { label: 'Home', action: () => navigate({ type: 'home' }) },
        '-',
        { label: 'Close', action: () => wm.close(app.id) },
      ] },
      { label: 'Bookmarks', items: articles.filter((a) => a.markdown).map((a) => ({ label: a.title, action: () => openArticle(a) })) },
      { label: 'Help', items: [
        { label: `About ${NAME}`, action: () => wm.messageBox({
          title: `About ${NAME}`, icon: 'info',
          message: `${NAME} — a tiny pretend web browser for reading my articles. Tabs included: Ctrl-click or middle-click a link to open it in a new tab.`,
        }) },
      ] },
    ],
  });
  /** Page for a shared address: #articles/<id>. */
  const pageFromPath = (id) => {
    const a = byId.get(id);
    if (a && !a.markdown) return { type: 'home' };
    if (a) trackView(a);
    return { type: a ? 'article' : 'missing', id };
  };
  win.opts.onPath = (id) => navigate(pageFromPath(id));
  addTab(path ? pageFromPath(path) : { type: 'home' });
  return win;
}

# Future ideas

## Jessysplorer with tabs: blog + website portfolio

Today, Jessysplorer (`js/apps/articles.js`) is a single-page browser that shows only the articles. The idea is to make it feel like a real browser with tabs, and to use it as the showcase for my web work.

- **Tabs**
  - a tab strip above the toolbar, with a "+" button for a new tab and "×" to close one
  - each tab keeps its own history (Back/Forward), address and title
  - keyboard: Ctrl+T new tab, Ctrl+W close tab, Ctrl+Tab next tab
  - on mobile: the tabs scroll sideways, or a "tabs" button lists them
- **Blog as the home page**
  - when Jessysplorer opens, the first tab shows the blog
  - **the layout is still to be designed** (we'll design it together): header, featured post, post list, tags, about box…
  - the blog keeps reading from `data/articles.json` and `data/articles/*.md`
- **Portfolio of websites I've built**
  - each site I've built gets a page inside the browser, as if you were visiting it, opened in its own tab
  - a "Websites" page or bookmark folder (e.g. under *Favorites*) lists them, with screenshots, a short description, the stack and my role
  - **the live site in a tab** (`<iframe>`) only for sites that allow being embedded. Otherwise, show screenshots and an "Open the real site ↗" button.
  - data in a new file, e.g. `data/websites.json`: name, url, screenshots, stack, year, description, and whether it can be embedded
- **Keep what works today**
  - `jess://` addresses
  - search from the address bar
  - the "This page cannot be displayed" page
  - `content_view` tracking: add a `content_type: website` for the portfolio sites
  - the `#articles` deep link, and maybe deep links to a specific tab or site

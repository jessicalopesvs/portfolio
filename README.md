# Jéssica Lopes — “Desktop XP-ish” portfolio

An interactive portfolio that looks and behaves like a desktop from the early 2000s:
blue taskbar, green start button, draggable windows, desktop icons, and at the centre the game
**“Help Jessica Get a Job”** (Phaser 3 + Vite, pixel art), loaded from its own repository.

The professional stuff (CV, projects, contact) is never more than one click away, even with the game open.

- Plain HTML, CSS and JavaScript modules. No framework, no backend.
- Vite is only the dev server and bundler.
- All content lives in JSON files in [`/data`](data).
- The desktop shell is about 60 KB (about 18 KB gzipped). Each program is a separate chunk loaded the first time it opens.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/
npm run preview    # serve dist/ at http://localhost:4173
```

Requires Node 20+.

## Project structure

```
index.html                 shell + no-JS fallback + Open Graph tags
css/
  xp-theme.css             tokens, buttons, progress bar, menus
  desktop.css              wallpaper, icons, taskbar, start menu, balloon, boot/shutdown
  windows.css              window chrome + styles of each program + mobile
  crt.css                  subtle tube-monitor texture over the game screen
js/
  main.js                  boot, desktop icons, deep links, keyboard, lazy-loads programs
  window-manager.js        drag/resize/minimize/maximize/z-order/menus/message boxes
  taskbar.js               taskbar buttons, clock, tray balloon
  start-menu.js            start menu + shut down
  desktop-icons.js         draggable icons, random first layout, saved positions, right-click menu
  wallpaper.js             random / chosen wallpaper, tray menu
  analytics.js             GA4 loader (only after consent), opt-out, custom events
  consent.js               "Privacy Setup Wizard" consent dialog (GDPR)
  tracking.js              interaction events (clicks, programs, content) for GTM / GA4
  utils.js                 DOM helper, event bus, fetch/storage helpers
  lib/explorer.js          shared "file explorer" layout
  lib/frontmatter.js       reads the header of an article
  lib/markdown.js          tiny Markdown renderer for the article reader
  apps/*.js                one module per program (export `open(ctx)`)
data/                      ← all content (edit these, not the code)
assets/                    icons, wallpaper, cv.pdf, og-image.png, game-preview.webm
scripts/article-*.mjs      create and publish articles
scripts/lib/articles.mjs   reads and checks data/articles/*.md (also used by the build)
scripts/fetch-repos.mjs    builds data/repos.json from the GitHub API
.github/workflows/         deploy.yml, update-repos.yml
docs/job-seek-game-tasks.md  changes needed in the game repository
```

## Editing content

| What | File |
|---|---|
| Name, role, bio, stack, languages, e-mail, LinkedIn, GitHub, CV path, photo | `data/profile.json` |
| CV content (rendered as HTML) | `data/cv.json` + the PDF at `assets/cv.pdf` (the Download/Open PDF buttons only appear once that file exists) |
| Programs on the desktop / Start menu, game URL, game controls & “About” | `data/apps.json` |
| Articles (shown in the *Jessysplorer* browser) | `data/articles/*.md`, see [Add an article](#add-an-article) |
| Projects | generated in `data/repos.json`; configure in `data/repos.config.json` |
| Dashboards | `data/dashboards.json` |
| Playlist (Spotify URL with play/pause only and no video panel, or YouTube / YouTube Music playlist URL) | `data/playlist.json` |
| Desktop wallpapers (`logo: true` = a logo on a plain `color`, shown whole on phones; `light: true` = dark icon labels) | `data/wallpapers.json` + images in `assets/desktop_wallpaper/` |
| Recycle Bin easter eggs | `data/recycle-bin.json` |
| Google Analytics ID + consent version | `data/analytics.json` |

Values containing `REPLACE_ME` are treated as “not configured” and hidden from the UI.

### Add an article

Each article is one file in `data/articles/`; the file name is its id and address.

```bash
npm run article:new -- "My new post"       # creates data/articles/my-new-post.md as a draft
npm run dev                                # shows everything, drafts and scheduled included
npm run article:publish -- my-new-post     # checks, asks, commits only the article + its images, pushes
```

```markdown
---
title: "My new post"
date: 2027-01-15
summary: One line that makes people want to click.
tags: [javascript]
cover: ../../assets/articles/my-new-post/cover.png
draft: true
---

Text…

![Description](../../assets/articles/my-new-post/photo.png)
```

- The title comes from the header, so don't repeat it as `# Title` in the text.
- `cover` (optional) is the picture of the link preview; without it, `assets/og-image.png` is used.
- `url` (optional) links to the same article elsewhere. With a `url` and no text, the article opens in a new tab.
- **Drafts** (`draft: true`) are never on the site. **Scheduled** articles (a future `date`) appear in the first daily deploy of that day.
  The repository is public, so both can be read on GitHub once committed.
- To update an article that is online, edit it and run `article:publish` again.
- **Links:** `/#articles/<id>` opens it in the desktop. `/articles/<id>/` is the one to share: it has its own preview, and with `utm_` parameters it forwards to the desktop (where consent and analytics live).

### Add or pin a project

Projects come from the GitHub API, so normally you don't edit `data/repos.json` by hand.

- To pin repos at the top, list them in `data/repos.config.json → featured`, in order.
- To hide repos, list them in `exclude`.
- To refresh the list right away, run *Actions → Update repos.json → Run workflow*, or locally:
  ```bash
  GITHUB_TOKEN=<optional token> npm run update-repos
  ```
- The live-demo button uses the repo's **Website** field on GitHub (`homepage`).

### Add a dashboard

Add an entry to `data/dashboards.json` with `title`, `tool`, `description`, an optional `thumbnail` (e.g. `assets/dashboards/sales.png`) and the public `embedUrl`:

- **Power BI**: *File → Embed report → Publish to web* (public data only!)
- **Tableau Public**: `https://public.tableau.com/views/<Workbook>/<Sheet>?:showVizHome=no&:embed=true`
- **Looker Studio**: *File → Embed report* → `https://lookerstudio.google.com/embed/reporting/…`

### Add a program

1. Create `js/apps/<name>.js` exporting `open({ wm, app, profile, openApp, minimized })`. It must create its window with `wm.create({ id: app.id, appId: app.id, … })`.
2. Add `{ "id": "<name>", "title": "…", "icon": "assets/icons/….svg", "module": "<name>" }` to `data/apps.json`.

## Desktop icons

On the first visit the icons are scattered at random, avoiding the area where the game window opens.
Visitors can drag them anywhere, and positions are saved in `localStorage` (key `jl-portfolio:icon-positions`).
Right-clicking the empty desktop offers **Shuffle icons** and **Line up icons**. On mobile, icons are a fixed grid.

## CRT effect

The game screen has a subtle tube-monitor look, built only from CSS layers inside the game window (`css/crt.css`):

- an **RGB slot mask**: R·G·B phosphor stripes in staggered "bricks", from an original 12×8 SVG tile
- a thin **glowing scan line** sweeping top to bottom every 20 s
- a light **phosphor** filter on the game iframe (contrast, saturation, brightness)
- a vignette, rounded corners, glass glare and a near-invisible flicker

It's click-through and doesn't touch the rest of the desktop. It's on by default.
**Game → CRT effect on/off** toggles it, and the choice is saved in `localStorage` (`jl-portfolio:crt`).
With *Reduce motion* there is no flicker and no moving line.

## Analytics & privacy (GDPR)

`data/analytics.json` accepts **either** a Google Tag Manager container **or** a GA4 ID. If both are set, GTM wins.

```json
{ "gtmContainerId": "GTM-XXXXXXX", "measurementId": "", "consentVersion": 1, "retention": "14 months" }
```

`gtmContainerId` can also be a list, e.g. `["GTM-AAAAAAA", "GTM-BBBBBBB"]`: all containers load after consent and receive the same events. Put the GA4 event tag in only one of them, or every event is counted twice.

Until one of them is filled in, there is no consent screen and nothing is tracked.
Don't paste Google's snippet into `index.html`: the site injects the same `gtm.js` / `gtag.js` script itself, and only after consent.
Google's `<noscript>` iframe is left out on purpose, because it would load without consent.

**With GTM (current setup):**
1. The container needs a **Google tag** with the GA4 ID `G-97JN0X0WEF`, firing on *Initialization – All Pages*. This is already set up.
2. Import the interaction tracking into the container:
   - go to *Admin → Import Container*, choose `docs/gtm/interaction-tracking.json` and a **new workspace**, then pick **Merge → Rename conflicting**
   - this creates 1 trigger, 1 GA4 Event tag and 15 Data Layer Variables (listed below)
   - **updating** a container that already has them: import the same file with **Merge → Overwrite conflicting tags, triggers and variables**, so the trigger and tag are replaced instead of duplicated
3. Test in **Preview** (Tag Assistant): click **Accept** in the wizard, click around the site, and check that *GA4 Event – Portfolio interactions* fires with its parameters. Then **Submit / Publish**.
4. Don't add advertising or remarketing tags without first updating the privacy notice (`js/consent.js`) and raising `consentVersion`.

### Tracked events

All of these are pushed to the `dataLayer` only after consent (`js/tracking.js`, `js/engagement.js` and `js/analytics.js`).

| Event | When | Parameters |
|---|---|---|
| `ui_click` | any button, link or menu item (new UI is tracked automatically) | `ui_element`, `ui_type`, `ui_area`, `app_id`, `link_domain`, `content_type`, `content_name` |
| `open_app` | a program opens | `app_id`, `source` (desktop, start_menu, taskbar, window, notification, deep_link, auto) |
| `close_app` | a window is closed | `app_id` |
| `app_engagement` | a window closes, or the visitor leaves the browser tab | `app_id`, `engaged_seconds` |
| `content_view` | an article, project or dashboard is opened | `app_id`, `content_type`, `content_name` |
| `content_scroll` | an article, project, the CV or About me is scrolled to 25, 50, 75, 90 or 100% (once each per view) | `app_id`, `content_type`, `content_name`, `percent_scrolled` |
| `content_read` | reached 90% **and** stayed long enough to read it (30% of the estimated reading time, 10 s – 2 min) | `app_id`, `content_type`, `content_name`, `engaged_seconds` |
| `content_engagement` | the view ends (another page, tab or window closed), or the visitor leaves the browser tab | `app_id`, `content_type`, `content_name`, `engaged_seconds`, `percent_scrolled` (deepest point) |
| `cv_download` | "Download PDF" in the CV | `ui_element`, `ui_area`, `app_id`, `content_type`, `content_name` |
| `contact_click` | e-mail, LinkedIn or GitHub links, or "Copy e-mail" | `ui_element`, `ui_area`, `app_id`, `link_domain`, `content_type`, `content_name` |
| `game_start` | first "Click to play" | `app_id` |
| `game_stage_start` | a stage starts (including retries) | `game_stage`, `game_difficulty` |
| `game_burnout` | Jessica burns out (game over) | `game_stage`, `game_difficulty` |
| `game_boss_defeated` | a boss is beaten | `game_stage`, `game_difficulty` |
| `game_stage_clear` | a stage is cleared | `game_stage`, `game_difficulty`, `game_grade`, `game_seconds` |
| `game_complete` | the last stage is cleared (she got the job) | `game_stage` |
| `game_quit` | the player quits to the title | `game_stage` |
| `game_menu` | a game menu screen opens (Settings, Controls, Credits, Degree, Pause) | `game_screen` |

**Reading and time (`js/engagement.js`).** The page itself never scrolls (every window has its own scroll area), so GA4's built-in scroll event can't measure this, and depth is measured inside each window instead.
- `content_type` is article, project, dashboard, cv or about. Dashboards only get time, not depth (they're iframes).
- Content that fits without scrolling counts as 100% (decided 1 s after it opens, once images have loaded).
- **Time only counts** while the browser tab is visible, the window is the active one, the content is on screen (the selected browser tab) and the visitor did something in the last 60 s. Inside the game or a dashboard iframe, the visitor counts as active.
- When the visitor leaves the browser tab, the time so far is sent and counting restarts, so one view can send several `content_engagement` / `app_engagement` events: in reports, **sum** `engaged_seconds`.
- Clicks carry `content_type` / `content_name` of the article or project they happen in, so you can see what people click while reading.
- To add a new reading view: `const stop = watchContent({ appId, type, name, scroller })`, and call `stop()` when the content is replaced (closing the window ends it automatically).

**The `game_*` events** come from the game itself (`job-seek-game/src/systems/portfolioBridge.js`). The game has no analytics of its own and sets no cookies: when it runs inside the portfolio, it posts each milestone to the page. `js/apps/game.js` accepts only messages from the game's iframe and origin, validates the name and every parameter, and forwards them through `track()`, so they're also only sent after consent. Played on its own, or embedded by another site, the game sends nothing.

- **Values:** `ui_area` is one of desktop, start_menu, taskbar, window_controls, window_menu, window, notification or desktop_menu. `ui_element` is the button's label; e-mail addresses are replaced by `[email]`, labels are capped at 80 characters, and nothing typed is ever sent.
- **Data attributes:**
  - `data-track="event_name"` sends a named event instead of `ui_click`
  - `data-track-label="…"` sets the label to send
  - `data-track="off"` skips the element
- **Not double-counted:** desktop icons and explorer items aren't sent as `ui_click`, because `open_app` and `content_view` already cover them.

**In GA4**, register the parameters so they show up in reports:
- go to *Admin → Custom definitions → Create custom dimension*, scope **Event**, for: `app_id`, `source`, `ui_element`, `ui_type`, `ui_area`, `link_domain`, `content_type`, `content_name`, `percent_scrolled`, `game_stage`, `game_difficulty`, `game_grade`, `game_screen`; for `game_seconds` and `engaged_seconds`, create a custom **metric** (unit: seconds)
- optionally, under *Admin → Key events*, mark `cv_download`, `contact_click` and `content_read` as key events
- optionally, in *Admin → Data streams → Enhanced measurement*, turn **Scrolls** off: it measures the page, which never scrolls here
- **Reports:** in *Explore → Free form*, rows `content_name`, columns `percent_scrolled`, values *Event count*, filtered on `content_scroll` gives a read-depth funnel per article; `content_engagement` with the *engaged_seconds* metric gives total and average time per page

**In Google Analytics** (*Admin → Data collection and modification*), set:
- **Data retention → 14 months**, matching the text shown to visitors
- **Google signals → off**

How it works:

- On the first visit the screen turns grey and a **Privacy Setup Wizard** shows the privacy notice, with **Decline** and **Accept** buttons of equal weight.
- `gtm.js` / `gtag.js` is only downloaded after **Accept**. With **Decline**, nothing from Google loads and no cookie is set.
- The choice is stored in `localStorage` (`jl-portfolio:consent`). The wizard asks again after about 13 months, or right away when you increase `consentVersion`; do that whenever the text or the purpose changes.
- **Start → Privacy settings** reopens the wizard at any time. Declining there deletes the `_ga` cookies.
- Esc closes the wizard without storing a choice, so it shows again on the next visit.
- Events: GA4's automatic page views, file downloads and outbound clicks (enhanced measurement), plus the interaction events listed above.

The notice text is in `js/consent.js`. Review it, and add your e-mail in `data/profile.json` so the "Who is responsible" section shows a contact address.

## Deep links

`#<id or alias>` opens a program directly, for example `#cv`, `#projects`, `#articles`, `#contact` or `#about`.
With a deep link, the game does not open in focus: it waits minimized in the taskbar and only loads when someone clicks it.
The hash follows the active window, so a copied URL opens the same program.

## Deploy (GitHub Pages, free)

1. Push this repository to GitHub as `portfolio`.
2. Go to *Settings → Pages → Build and deployment → Source* and choose **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/deploy.yml`, which runs `npm ci && npm run build` and publishes `dist/`.
4. `.github/workflows/update-repos.yml` runs daily, commits `data/repos.json` if it changed, and the deploy then runs automatically.

The build uses relative paths (`base: './'`), so it works on `user.github.io/portfolio/` and on a custom domain.
Netlify and Cloudflare Pages also work: use build command `npm run build` and output `dist`.

After the first deploy, update the absolute URLs in the Open Graph tags in `index.html`, then regenerate `assets/og-image.png` (1200×630 screenshot of the desktop).

## Game integration

- The game is **not** copied into this repo. `data/apps.json → apps[game].url` points to its own deployment, loaded in an `<iframe allow="autoplay; fullscreen">`.
- The window opens at 960×540 (2× the native 480×270) and keeps 16:9 when resized. When maximized, it uses the largest integer scale that fits the screen.
- Activating the window (opening it, clicking its title bar, clicking its taskbar button, or clicking “Click to play”) moves keyboard focus into the iframe.
- Minimizing or closing the window, or playing the playlist, sends `postMessage({ source: 'jessica-portfolio', type: 'pause' })` to the game. “Click to play” sends `resume`.
- If the game posts `{ source: 'job-seek-game', type: 'progress', value: 0..1 }`, the loading bar shows real progress.
- Required game-side changes: [docs/job-seek-game-tasks.md](docs/job-seek-game-tasks.md).

## Testing

Manual test checklist: [TESTING.md](TESTING.md).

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
  analytics.js             GA4 loader (only after consent), opt-out, custom events
  consent.js               "Privacy Setup Wizard" consent dialog (GDPR)
  utils.js                 DOM helper, event bus, fetch/storage helpers
  lib/explorer.js          shared "file explorer" layout
  lib/markdown.js          tiny Markdown renderer for the article reader
  apps/*.js                one module per program (export `open(ctx)`)
data/                      ← all content (edit these, not the code)
assets/                    icons, wallpaper, cv.pdf, og-image.png, game-preview.webm
scripts/fetch-repos.mjs    builds data/repos.json from the GitHub API
.github/workflows/         deploy.yml, update-repos.yml
docs/job-seek-game-tasks.md  changes needed in the game repository
```

## Editing content

| What | File |
|---|---|
| Name, role, bio, stack, languages, e-mail, LinkedIn, GitHub, CV path, photo | `data/profile.json` |
| CV content (rendered as HTML) | `data/cv.json` + the PDF at `assets/cv.pdf` |
| Programs on the desktop / Start menu, game URL, game controls & “About” | `data/apps.json` |
| Articles | `data/articles.json` (+ Markdown files in `data/articles/`) |
| Projects | generated in `data/repos.json`; configure in `data/repos.config.json` |
| Dashboards | `data/dashboards.json` |
| Playlist (YouTube / YouTube Music playlist URL, or Spotify with play/pause only) | `data/playlist.json` |
| Recycle Bin easter eggs | `data/recycle-bin.json` |
| Google Analytics ID + consent version | `data/analytics.json` |

Values containing `REPLACE_ME` are treated as “not configured” and hidden from the UI.

### Add an article

Add an entry to `data/articles.json`:

```json
{
  "id": "my-new-post",
  "title": "My new post",
  "date": "2027-01-15",
  "summary": "One line that makes people want to click.",
  "markdown": "data/articles/my-new-post.md",
  "url": "https://dev.to/…",
  "tags": ["javascript"]
}
```

- With `markdown`, the article opens in the built-in reader. If `url` is set too, the reader links to it.
- With only `url`, it opens in a new tab.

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

Until one of them is filled in, there is no consent screen and nothing is tracked.
Don't paste Google's snippet into `index.html`: the site injects the same `gtm.js` / `gtag.js` script itself, and only after consent.
Google's `<noscript>` iframe is left out on purpose, because it would load without consent.

**With GTM (current setup):**
1. In the container, add a **Google tag** with your GA4 *Measurement ID* (`G-…`), triggered on *Initialization – All Pages*.
2. For program opens, add a *Custom Event* trigger `open_app` and a **GA4 Event** tag named `open_app`, with the parameter `app_id = {{DLV – app_id}}` (a Data Layer Variable).
3. Don't add advertising or remarketing tags without updating the privacy notice (`js/consent.js`) and raising `consentVersion`.
4. Submit / **Publish** the container.

**In Google Analytics** (*Admin → Data collection and modification*), set:
- **Data retention → 14 months**, matching the text shown to visitors
- **Google signals → off**

How it works:

- On the first visit the screen turns grey and a **Privacy Setup Wizard** shows the privacy notice, with **Decline** and **Accept** buttons of equal weight.
- `gtm.js` / `gtag.js` is only downloaded after **Accept**. With **Decline**, nothing from Google loads and no cookie is set.
- The choice is stored in `localStorage` (`jl-portfolio:consent`). The wizard asks again after about 13 months, or right away when you increase `consentVersion`; do that whenever the text or the purpose changes.
- **Start → Privacy settings** reopens the wizard at any time. Declining there deletes the `_ga` cookies.
- Esc closes the wizard without storing a choice, so it shows again on the next visit.
- Events: GA4's automatic page views, file downloads and outbound clicks (enhanced measurement), plus `open_app` with `app_id` each time a program is opened (with GTM it is pushed to the `dataLayer` and needs the trigger/tag above).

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

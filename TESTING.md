# Manual test checklist

Run `npm run build && npm run preview`, then go through the list in **Chrome, Firefox and Safari**
(desktop), plus **iOS Safari** and **Android Chrome**.
Tip: to see the boot screen again, clear site data (or remove `jl-portfolio:visited` from localStorage).

## First load

- [ ] First visit: boot screen lasts ≤ 1.5 s; **Skip** (or any key) skips it.
- [ ] Second visit: no boot screen.
- [ ] Private window / storage blocked: the page still works (boot just shows every time).
- [ ] Desktop appears; the game window opens centred and active, with content at 960×540.
- [ ] While the game loads: the XP progress bar shows, and the other icons, Start menu and CV already work.
- [ ] After ~15 s without loading: an “open it in a new tab” link appears.
- [ ] The **“Recruiter? Open my CV →”** balloon appears near the tray, opens the CV in one click, and disappears by itself after 8 s (it pauses while hovered).
- [ ] DevTools → Network: shell (HTML + CSS + main JS) under 300 KB, and interactive in under 1.5 s on “Fast 4G”.

## Game & keyboard focus

- [ ] When the game finishes loading with its window active, the keyboard controls the game right away.
- [ ] Clicking the desktop or another window shows **“Click to play”** over the game; clicking it gives focus back and the keys work.
- [ ] Clicking the game's **title bar** or its **taskbar button** gives focus back to the game.
- [ ] Esc inside the game pauses the game and does **not** close the window.
- [ ] Menu **Controls** lists A/D or ←/→, Space, J, K, L, Esc/P. **Play** returns focus to the game.
- [ ] **Help → About this game** shows the stack and the repository link.
- [ ] **Game → Full screen** works; Esc leaves full screen.
- [ ] Resizing from a corner keeps 16:9, with no black bars inside the window.
- [ ] Maximize: the game uses the largest integer scale (1×, 2×, 3×…) with black letterbox; Restore returns to the previous size.
- [ ] Minimize: the game stops / music pauses (requires the listener from `docs/job-seek-game-tasks.md`).
- [ ] Close: the audio stops immediately. Reopening reloads the game.
- [ ] Playing the playlist pauses the game; focusing the game pauses the playlist.

## Window manager

- [ ] Drag windows by the title bar; a window can't be lost off-screen.
- [ ] Resize from corners and edges; there is a minimum size.
- [ ] Minimize / maximize / close buttons work. Double-clicking the title bar maximizes.
- [ ] Clicking a window brings it to the front; the active window has the stronger title bar.
- [ ] Every open window has a taskbar button. Clicking the active window's button minimizes it; clicking another restores and focuses it.
- [ ] Opening a program that is already open focuses it (no duplicate windows).
- [ ] Desktop icons: single click selects, double click opens. On touch devices a single tap opens.
- [ ] First visit: icons are scattered at random (not in a tidy column) and not hidden behind the game window.
- [ ] Icons can be dragged anywhere on the desktop; releasing a drag does **not** open the program.
- [ ] Reloading keeps the icons where they were left (positions are saved in localStorage).
- [ ] Right-click on the empty desktop → **Shuffle icons** / **Line up icons** work.
- [ ] Every reload shows a different wallpaper while **Random on every visit** is checked.
- [ ] The wallpaper icon in the tray (left or right click) and the desktop right-click menu both offer **Next wallpaper**, the list and **Random on every visit**.
- [ ] Picking a wallpaper unchecks random, and it is still there after a reload.
- [ ] Start menu lists every program; clicking outside or pressing Esc closes it.
- [ ] **Shut down** → “It is now safe to turn off your computer” → **Turn it back on** works.
- [ ] The tray clock shows the real time and the full date on hover.
- [ ] Resizing the browser keeps windows reachable.

## CRT effect (game screen only)

- [ ] The texture covers only the game area, not the desktop or other windows.
- [ ] Up close you can see the R·G·B stripe "bricks"; a thin glowing line crosses the screen every ~20 s; colours look slightly punchier but the pixel art stays faithful.
- [ ] The game still receives clicks and keyboard focus through it; "Click to play" and the loader show above it.
- [ ] **Game → CRT effect on/off** toggles it, gives focus back to the game, and the choice survives a reload.
- [ ] With *Reduce motion*: no flicker, no moving line.

## Articles

- [ ] `npm run dev` shows drafts and scheduled articles with a label; `npm run build && npm run preview` doesn't show them.
- [ ] `/#articles/<id>` opens the article, and the address follows the active tab, Back and Home.
- [ ] `/articles/<id>/` shows the text; with `?utm_source=test` it opens the article in the desktop and keeps the parameters.

## Analytics consent (with a real GA4 ID in data/analytics.json)

- [ ] First visit: the screen turns grey and the **Privacy Setup Wizard** opens before any program; focus starts inside it and Tab stays inside it.
- [ ] DevTools → Network, before choosing: no request to googletagmanager.com or google-analytics.com, and no `_ga` cookie.
- [ ] **Decline**: the wizard closes, the game opens, still no Google requests or cookies; a reload does not ask again.
- [ ] **Start → Privacy settings → Accept**: `gtag/js` loads, `_ga` cookies appear, and GA4 *Realtime* shows the visit plus `open_app` events.
- [ ] **Start → Privacy settings → Decline** after accepting: the `_ga` cookies are deleted.
- [ ] Esc closes the wizard without storing a choice (it shows again after reload).
- [ ] GTM Preview, after Accept: clicking buttons fires `ui_click`; opening programs fires `open_app` with the right `source`; the CV PDF fires `cv_download`; contact links fire `contact_click`; opening an article, project or dashboard fires `content_view`; "Click to play" fires `game_start`; closing a window fires `close_app`. No event contains an e-mail address.
- [ ] GTM Preview, with the game deployed with its portfolio bridge: starting a stage fires `game_stage_start`; burning out fires `game_burnout`; clearing a stage fires `game_stage_clear` with a grade; opening Settings or Controls in the game fires `game_menu`.
- [ ] GTM Preview, reading: open a long article and scroll slowly, `content_scroll` fires once each at 25, 50, 75, 90 and 100 (scrolling back up and down again sends nothing new). After reaching the end and waiting, `content_read` fires once. A short article or About me fires 100% about 1 s after opening.
- [ ] GTM Preview, time: going back to the article list, switching tabs to another article, or closing the window fires `content_engagement` with `engaged_seconds` and `percent_scrolled`; closing the window also fires `app_engagement`. Switching to another browser tab sends both right away.
- [ ] Time doesn't count for an article in a background Jessysplorer tab, a minimized window, or after 60 s without touching the mouse or keyboard.
- [ ] A button clicked inside an article or project sends `ui_click` with that `content_name`.
- [ ] Increasing `consentVersion` makes the wizard show again for everyone.
- [ ] Mobile: the wizard fits the screen and the buttons are easy to tap.
- [ ] With `measurementId` still `G-REPLACE_ME`: no wizard, and Privacy settings says no tracking is used.

## Deep links

- [ ] `/#cv` opens the CV focused. The game is minimized in the taskbar and **not loaded** (check the Network tab), and no balloon appears.
- [ ] `/#projects`, `/#articles`, `/#dashboards`, `/#about`, `/#playlist`, `/#contact` and `/#recycle-bin` each open the right program.
- [ ] Aliases work: `/#resume`, `/#git`, `/#me`, `/#music`.
- [ ] Changing the hash on an open page opens the program.
- [ ] The URL hash follows the active window. Closing every window clears it.
- [ ] An unknown hash (`/#nope`) opens the normal desktop with the game.

## Programs

- [ ] **My CV**: real, selectable text; **Download PDF** downloads `assets/cv.pdf`; links work.
- [ ] **Articles (Jessysplorer)**: Chrome-style browser with tabs. The first tab lists articles newest first. Clicking a title opens it in the same tab and the address shows `jess://articles/<id>`. **+** opens a New Tab page (search box + shortcut tiles); **×** or middle-click closes a tab; closing the last tab closes the window. Ctrl/Cmd-click or middle-click on an article or tag opens it in a background tab. Each tab has its own **Back**/**Forward** (also Alt+←/→); **Reload** turns into **Stop** while loading and the tab icon spins. Hovering a link shows its address in the bubble at the bottom left. The bookmarks bar and the #tags open tag pages. Typing in the address bar and pressing Enter searches. An unknown `jess://articles/...` shows "This page cannot be displayed". The window title follows the active tab. URL-only articles open in a real new tab.
- [ ] **Git / Projects**: pinned repos come first; clicking shows details with the Repository and Live demo buttons.
- [ ] **Dashboards**: the thumbnail grid shows; opening one lazy-loads its iframe; unfinished ones (TODO title or no `embedUrl`) show “Coming soon” in `npm run dev` and are hidden in the production build. With none finished, the Dashboards icon is hidden too.
- [ ] **JessAmp (Spotify URL)**: nothing plays automatically; there is no video panel; the Spotify track list shows inside the playlist editor; ▶ ❚❚ ■ control it and the time display counts; volume, seek, ⏮ ⏭, Shuffle and Rep are disabled; PL hides/shows the editor; ⏏ opens the playlist in Spotify.
- [ ] **JessAmp (YouTube URL)**: nothing plays automatically; ▶ ❚❚ ■ ⏮ ⏭ control the YouTube player; the time display counts (click it to toggle remaining time); the seek bar and volume work; Shuffle/Rep toggle; the playlist editor lists the tracks with names and double-click plays one; PL hides/shows the editor; Z/X/C/V/B shortcuts work while the player has focus; ⏏ opens the playlist in YouTube Music.
- [ ] **About me**: the photo shows (or the placeholder avatar if `assets/photo.jpg` is missing).
- [ ] **Contact** (desktop icon, Start menu, About me, CV) opens LinkedIn in a new tab; `/#contact` redirects to LinkedIn in the same tab.
- [ ] **Recycle Bin**: the `.txt` file opens in Notepad; the `.exe` and `.zip` files show message boxes; **Empty** refuses.

## Mobile (< 768 px or touch-only)

- [ ] The desktop is a grid of icons; nothing can be dragged.
- [ ] The game does **not** open or load automatically (check the Network tab: no request to the game URL).
- [ ] The game icon opens the preview video (muted, looping) with “Best played on a computer with a keyboard”.
- [ ] **Send me the link** opens the mail app with the site URL in the body.
- [ ] Every program opens full screen above the taskbar, and **‹ Back** returns to the desktop.
- [ ] The balloon fits on screen.
- [ ] Rotating the phone keeps the layout usable.

## Accessibility

- [ ] Tab moves through the Start button, desktop icons, taskbar and window content; Enter opens an icon.
- [ ] Esc closes the active window (but not while focus is inside the game) and closes open menus first.
- [ ] Focus is always visible (dotted outline).
- [ ] Screen reader (VoiceOver / NVDA): windows are announced as dialogs with their title; buttons have names.
- [ ] With **Reduce motion** on (OS setting): no animations, the boot screen is shorter, and the game preview doesn't autoplay.
- [ ] With JavaScript disabled: name, role, CV, GitHub, LinkedIn and game links are shown.
- [ ] Lighthouse: Accessibility ≥ 95, SEO ≥ 95, no console errors.

## Social / SEO

- [ ] Paste the URL into LinkedIn Post Inspector and the opengraph.xyz preview: title, description and `og-image.png` appear.

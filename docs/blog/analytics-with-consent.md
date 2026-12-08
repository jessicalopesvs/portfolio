---
title: "Counting visits without being creepy: GTM and GA4 behind a GDPR consent wizard"
date: 2026-12-08
tags: [analytics, gdpr, google-tag-manager, ga4, javascript, privacy]
summary: How I added Google Tag Manager and Google Analytics 4 to my desktop-style portfolio — loaded only after consent, with every click, program and game milestone tracked through one small dataLayer layer.
---

# Counting visits without being creepy: GTM and GA4 behind a GDPR consent wizard

My portfolio at [jessicalopes.eu](https://jessicalopes.eu) is a small desktop-style site. It has draggable icons, windows, a Start menu, a music player, and a game called *Help Jessica Get a Job* running in a window.
After launching it I wanted to know some simple things:

- Do recruiters open the CV?
- Does anyone play the game?
- In which stage do players give up?

To answer them I used Google Tag Manager (GTM) and Google Analytics 4 (GA4). The site is on a `.eu` domain and most visitors are in Europe, so the setup had to respect the GDPR and the ePrivacy Directive. In practice, that meant nothing from Google could load before the visitor said yes.

This post explains how the site does it, and why. It's vanilla JavaScript (ES modules, built with Vite), with no consent-management platform and no framework.

> Not legal advice. This is how I approached a personal site. Check your own situation.

---

## TL;DR

- **No Google before consent.** `gtm.js` is injected by JavaScript only after the visitor clicks **Accept**. If they decline, nothing from Google loads and no cookie is set.
- **A consent screen in the site's style.** The screen turns grey and a "Privacy Setup Wizard" shows the notice, with **Decline** and **Accept** buttons of equal weight. Nothing is pre-ticked.
- **One file to configure.** `data/analytics.json` holds the GTM container ID and a `consentVersion`.
- **One tracking layer.** A single delegated click listener tracks every button, link and menu item. A handful of named events cover the important moments, such as the CV download, contact clicks, content views and game progress.
- **The game reports through the page.** The game lives on another origin inside an iframe. It sends its milestones to the portfolio with `postMessage`, and the portfolio forwards them only if the visitor consented.
- **A small GTM setup.** One trigger, one GA4 event tag and some data layer variables, shipped as an importable JSON file.

---

## 1. The rules I set myself

Before writing any code, I wrote down what "doing it properly" meant for this site:

1. **Consent first.** No Google script and no `_ga` cookie until the visitor accepts.
2. **Real choice.** Accept and Decline look the same. Declining is not hidden behind "Settings". The site works exactly the same either way.
3. **Minimal data.**
   - Google signals off, ad personalisation off, no user-provided data collection
   - click labels only, never anything typed
   - e-mail addresses removed from anything sent
4. **Easy to change your mind.** *Start → Privacy settings* reopens the wizard at any time. Declining after accepting deletes the GA cookies.
5. **Honest notice.** The text explains:
   - who is responsible and what is collected
   - which cookies, and who receives the data
   - the legal basis and how long data is kept
   - the visitor's rights
6. **The settings match the words.** If the notice says "kept for 14 months", GA4 must be set to 14 months.

The last rule matters more than it seems. It's easy to write a good notice and then leave Google signals on.

---

## 2. The consent screen: an installer wizard

The site imitates an early-2000s desktop, so a standard cookie banner would look out of place. Instead, the consent screen looks like an old **setup wizard**:

- the desktop behind it goes greyscale with `backdrop-filter`
- a modal window shows a blue banner on the left
- the privacy notice sits in a scrollable "licence agreement" box
- Decline and Accept sit at the bottom right

```css
.consent-backdrop {
  position: fixed; inset: 0;
  background: rgba(40, 40, 40, .35);
  backdrop-filter: grayscale(1) brightness(.85);
}
```

It behaves like a proper modal dialog:

- `role="dialog"` and `aria-modal="true"`, labelled by its heading and described by its intro text
- focus starts inside the agreement box, and Tab is trapped inside the wizard
- **Esc closes it without storing anything**, so the visitor is simply asked again next time. Closing the dialog is not consent.
- on mobile the banner is hidden and the buttons become large, full-width tap targets

The wizard also appears **before** any program opens. The game in particular grabs keyboard focus, and the consent question shouldn't compete with it.

---

## 3. Loading GTM only after consent

Google's standard instructions tell you to paste two snippets into `index.html`: a `<script>` in the `<head>` and a `<noscript><iframe>` in the `<body>`. I used neither.

The site injects the same script itself, from `js/analytics.js`, and only once the visitor has accepted:

```js
export function enableAnalytics(cfg) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };

  // Consent Mode: analytics allowed (the visitor just said yes), ads always denied.
  window.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });

  // The official GTM snippet, minus the <noscript> iframe.
  window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(cfg.gtmContainerId)}`;
  document.head.append(script);
}
```

Two details:

- **The `<noscript>` iframe is left out on purpose.** It loads GTM for visitors without JavaScript, and those visitors can never see the consent wizard. Keeping it would mean tracking without consent.
- **Ad storage is always denied.** Even with consent, the site never enables advertising features.

The configuration lives in one JSON file, `data/analytics.json`, and the code never needs to change:

```json
{
  "gtmContainerId": "GTM-XXXXXXX",
  "measurementId": "",
  "consentVersion": 3,
  "retention": "14 months"
}
```

- While the ID is a placeholder, there is no wizard and no tracking. If the container ID is empty, the code falls back to plain `gtag.js` with a GA4 measurement ID.
- `retention` is shown in the notice text, so the notice and the GA4 setting can't drift apart unnoticed.

### Remembering the choice

The answer is stored in `localStorage` with the consent version and a timestamp:

```js
{ "analytics": true, "version": 3, "date": 1796477868318 }
```

The wizard shows again when:

- **the choice is about 13 months old**, a common re-consent interval in EU guidance;
- **`consentVersion` changes.** I increase it whenever the notice text or the data collected changes. Adding click tracking, and later game tracking, each meant a new version, so everyone is asked again with the updated text.

### Withdrawing consent

When the visitor declines after having accepted, `disableAnalytics()`:

- flips Consent Mode back to `analytics_storage: 'denied'`
- deletes the `_ga`, `_ga_<ID>` and `_gid` cookies, on the current host and every parent domain

```js
const parts = location.hostname.split('.');
for (const name of gaCookieNames) {
  document.cookie = `${name}=; Max-Age=0; path=/`;
  for (let i = 0; i < parts.length - 1; i++) {
    document.cookie = `${name}=; Max-Age=0; path=/; domain=.${parts.slice(i).join('.')}`;
  }
}
```

---

## 4. Tracking interactions with one listener

I didn't want `track()` calls in every button handler. Instead, `js/tracking.js` installs **one delegated click listener**, in the capture phase, on the whole document:

```js
document.addEventListener('click', (e) => {
  const el = e.target.closest?.('button, a[href], [role="menuitem"], [role="tab"]');
  if (!el) return;
  const area = areaOf(el);              // start_menu, taskbar, window_controls, window_menu, window…
  if (!area || el.dataset.track === 'off') return;

  track(el.dataset.track || 'ui_click', {
    ui_element: labelOf(el),            // aria-label / title / text, e-mails redacted, max 80 chars
    ui_type: typeOf(el),                // button, link, menu_item
    ui_area: area,
    app_id: appIdOf(el),                // which window it happened in
    link_domain: linkDomain(el),        // only for external links
  });
}, true);
```

Why it's built this way:

- **Capture phase.** The listener runs *before* the element's own handler, which might close a window or remove the button.
- **New UI is tracked automatically.** Any button added later is covered without extra code.
- **Data attributes for the exceptions:**
  - `data-track="cv_download"` turns a click into a named event, used for the CV download and contact links
  - `data-track-label="LinkedIn"` sets the label to send, for example instead of a visible e-mail address
  - `data-track="off"` skips the element
- **Labels are cleaned.** Anything that looks like an e-mail becomes `[email]`, and labels are capped at 80 characters. Input values are never read.
- **No double counting.** Desktop icons and file-explorer items aren't sent as `ui_click`, because `open_app` and `content_view` already describe what happened.

### Where did that window come from?

Programs open from many places: a desktop icon, the Start menu, the taskbar, a button inside another window, a deep link like `/#cv`. To know which, the listener remembers the **area of the last interaction**. `open_app` asks for it:

```js
export function openSource() {
  if (lastArea && performance.now() - lastAt < 1500) return lastArea;
  return location.hash ? 'deep_link' : 'auto';
}
```

So "CV opened from the *Contact me* button in the About window" arrives as `open_app` with `source: window`. A shared link arrives as `source: deep_link`.

### The dataLayer gotcha

GTM's data model **merges** every push into a persistent state. Suppose a `ui_click` sets `link_domain: 'github.com'` and a later `open_app` doesn't mention `link_domain`. The variable still returns `github.com`, and the wrong value ends up attached to the wrong event.

The fix is to reset every known parameter on every push:

```js
const PARAM_KEYS = ['app_id', 'source', 'ui_element', 'ui_type', 'ui_area', 'link_domain',
  'content_type', 'content_name', 'game_stage', 'game_difficulty', 'game_grade',
  'game_seconds', 'game_screen'];

export function track(name, params = {}) {
  if (!loaded) return; // no consent → nothing happens
  window.dataLayer.push({
    event: name,
    ...Object.fromEntries(PARAM_KEYS.map((k) => [k, undefined])),
    ...params,
  });
}
```

---

## 5. Tracking a game that lives on another origin

The game is a separate project, built with Phaser and deployed on its own GitHub Pages site. The portfolio embeds it in an `<iframe>`. Because it's **cross-origin**, the portfolio can't look inside it.

I didn't want to add analytics to the game itself, which would mean a second consent question and cookies for a different site. Instead, the game **reports milestones to the page that embeds it**, and the portfolio decides what to do with them.

### On the game side

The game already had an internal event bus: stage start, burnout, boss defeated, stage clear. A small module, `portfolioBridge.js`, listens to that bus and posts messages to the parent page, but only if the parent is the portfolio:

```js
const PORTFOLIO_ORIGINS = ['https://jessicalopes.eu', 'https://www.jessicalopes.eu', /* + localhost */];

export function portfolioOrigin(win = window) {
  if (win.parent === win) return null;                       // not in an iframe
  const origin = win.location.ancestorOrigins?.[0]
    ?? (win.document.referrer && new URL(win.document.referrer).origin);
  return PORTFOLIO_ORIGINS.includes(origin) ? origin : null;
}

export function reportEvent(name, params = {}) {
  if (!target) return;                                        // standalone or foreign site: nothing
  window.parent.postMessage({ source: 'job-seek-game', type: 'event', name, params }, target);
}

bus.on(EVENTS.STAGE_CLEAR, ({ stage }, results) => reportEvent('game_stage_clear', {
  stage, difficulty: Settings.get('difficulty'), grade: results.grade.key, seconds: Math.round(results.seconds),
}));
```

- The `targetOrigin` is always the exact portfolio origin, never `'*'`.
- Played on its own, or embedded by any other site, the game sends nothing.

### On the portfolio side

The game is another site, so its messages are treated as untrusted input. A message is accepted only if all of these hold:

- it comes from the game's own iframe (`e.source === iframe.contentWindow`)
- it comes from the game's origin (`e.origin`)
- it carries the expected `source` tag
- the event name matches `^game_[a-z_]{2,30}$`

Each parameter is also checked against a type and a pattern:

```js
track(name, {
  app_id: 'game',
  game_stage: int(p.stage, 99),
  game_difficulty: word(p.difficulty),   // /^[A-Za-z0-9_-]{1,24}$/
  game_grade: word(p.grade),
  game_seconds: int(p.seconds, 86400),
  game_screen: word(p.screen),
});
```

The message then goes through the same `track()`, so it's dropped silently unless the visitor accepted analytics.

The result is a funnel I can read in GA4: `game_start` → `game_stage_start` → `game_burnout` / `game_stage_clear` → `game_complete`, split by stage and difficulty.

---

## 6. The GTM side: one trigger, one tag

Because the site pushes clean, named events, the container stays small:

| GTM item | Configuration |
|---|---|
| **Google tag** | GA4 measurement ID, fires on *Initialization – All Pages* |
| **Trigger** *CE – Portfolio interactions* | Custom Event, regex: `^(ui_click\|open_app\|close_app\|content_view\|cv_download\|contact_click\|game_start\|game_[a-z_]+)$` |
| **Tag** *GA4 Event – Portfolio interactions* | Event name `{{Event}}`, plus one event parameter per data layer variable |
| **13 Data Layer Variables** | `DLV – app_id`, `DLV – ui_element`, … `DLV – game_screen` |

Using `{{Event}}` as the event name means a new event in the code needs **no GTM change**, as long as it matches the trigger.

To make this repeatable, the repo includes `docs/gtm/interaction-tracking.json`, a container export you can import:

- *Admin → Import Container*
- choose a new workspace
- pick **Merge**

Then test in **Preview** (Tag Assistant), and only publish after that.

---

## 7. The GA4 settings that make the notice true

| Setting | Value | Why |
|---|---|---|
| Google signals | **Off** | No linking to signed-in Google accounts |
| User-provided data collection | **Off** | Never collect e-mails or phone numbers |
| Ads personalisation | **0 of 307 regions** | Nothing is used for advertising |
| Granular location and device | On | The notice says "approximate location (country/city)" and "device type" |
| Event and user data retention | **14 months** | Matches `retention` in `analytics.json` and the notice |
| Reset retention on new activity | **Off** | Data is deleted 14 months after collection, as the notice says |

To see parameters in reports, they need to be registered:

- **Custom dimensions** (*Admin → Custom definitions*, scope *Event*):
  `app_id`, `source`, `ui_element`, `ui_type`, `ui_area`, `link_domain`, `content_type`, `content_name`, `game_stage`, `game_difficulty`, `game_grade`, `game_screen`
- **Custom metric:** `game_seconds`
- **Key events:** `cv_download` and `contact_click`, the two "conversions" a portfolio actually cares about

---

## 8. Testing it, and the surrogate surprise

I tested everything in headless Chrome, driven over the DevTools Protocol from a small Node script. Three tricks made the tests useful and kept them out of the real analytics:

- **Intercept the config.** The test returns a fake `data/analytics.json` with a test container ID.
- **Block the outgoing hits.** Requests to `google-analytics.com` are blocked, so test runs never pollute the real property.
- **Assert on the `dataLayer`.** Click through the site and check what was pushed:

```
- start menu: Git / Projects → ui_click {ui_area: start_menu} + open_app {app_id: projects, source: start_menu}
- open a repo                → content_view {content_type: project, content_name: job-seek-game}
- CV download                → cv_download {app_id: cv, ui_element: "Download PDF"}
- contact GitHub row         → contact_click {ui_element: GitHub, link_domain: github.com}
- game: clear stage 1        → game_stage_clear {game_stage: 1, game_grade: "3rd", game_difficulty: regular}
- spoofed postMessage        → ignored
```

The surprise came on the live site. GTM requested its container, but the container never ran. The cause wasn't in the site:

- My machine runs a VPN with "threat protection", and it **replaced `gtm.js` with a 9 KB stand-in script** that defines the GTM API and does nothing.
- `curl` received the real 550 KB file. The browser received the stand-in.

Two lessons from that:

- **Test GTM with blockers off.** That includes ad-blocking extensions, Brave Shields and VPN "threat protection".
- **Some visitors will never be counted.** That's fine; it's their choice too.

Also, the *"Test your installation"* button in GTM will say the tag isn't found. That's expected: it scans the HTML for the snippet, and here the snippet only exists after consent. Use **Tag Assistant / Preview**, click **Accept** in the wizard, and the tags show up.

---

## 9. Event reference

| Event | When | Parameters |
|---|---|---|
| `ui_click` | Any button, link or menu item | `ui_element`, `ui_type`, `ui_area`, `app_id`, `link_domain` |
| `open_app` | A program opens | `app_id`, `source` |
| `close_app` | A window closes | `app_id` |
| `content_view` | An article, project or dashboard is opened | `app_id`, `content_type`, `content_name` |
| `cv_download` | "Download PDF" in the CV | `ui_element`, `ui_area`, `app_id` |
| `contact_click` | E-mail, LinkedIn, GitHub, "Copy e-mail" | `ui_element`, `ui_area`, `app_id`, `link_domain` |
| `game_start` | First "Click to play" | `app_id` |
| `game_stage_start` | A stage starts (including retries) | `game_stage`, `game_difficulty` |
| `game_burnout` | Game over | `game_stage`, `game_difficulty` |
| `game_boss_defeated` | A boss is beaten | `game_stage`, `game_difficulty` |
| `game_stage_clear` | A stage is cleared | `game_stage`, `game_difficulty`, `game_grade`, `game_seconds` |
| `game_complete` | The final stage is cleared | `game_stage` |
| `game_quit` | Quit to title mid-stage | `game_stage` |
| `game_menu` | A game menu screen opens | `game_screen` |

GA4's enhanced measurement adds page views (including the `#cv`-style deep links), scrolls, outbound clicks and file downloads.

---

## 10. What I'd tell my past self

- **Decide the privacy rules first.** The code is the easy part. Writing the notice first made every later decision obvious: Google signals off, no `<noscript>` iframe, 14 months of retention.
- **Version your consent.** A single number in a JSON file makes "we changed what we collect, please decide again" a one-line change.
- **One listener beats fifty `track()` calls.** Delegation plus a few `data-` attributes kept the tracking out of the UI code.
- **Reset dataLayer keys on every push**, or GTM will quietly attach old values to new events.
- **Treat `postMessage` as untrusted input.** Check the source window, the origin, the shape and every value.
- **Check the settings against the notice.** The GA4 admin screens are where a good notice quietly becomes untrue.

The full implementation is in the portfolio repo:

- `js/analytics.js`, `js/consent.js` and `js/tracking.js`
- `js/apps/game.js`, the receiving end of the game bridge
- `docs/gtm/interaction-tracking.json`, the GTM import

The game side is in `src/systems/portfolioBridge.js` in the game repo.

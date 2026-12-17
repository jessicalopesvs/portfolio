/**
 * Google Analytics, GDPR-friendly, through either:
 *   - Google Tag Manager  (data/analytics.json → gtmContainerId: "GTM-XXXXXXX", or a list of IDs), or
 *   - GA4 gtag.js directly (data/analytics.json → measurementId: "G-XXXXXXXXXX")
 * If both are set, GTM wins (configure the GA4 tag inside the container).
 *
 *  - nothing from Google is loaded and no cookie is set until the visitor accepts
 *  - consent mode: analytics_storage granted only after Accept; ad storage always denied
 *  - withdrawing consent denies storage, disables GA and deletes its cookies
 *  - consent is stored locally with a version + date and asked again after ~13 months
 *    or whenever `consentVersion` in data/analytics.json is increased
 */
import { storage, isPlaceholder } from './utils.js';

const CONSENT_KEY = 'jl-portfolio:consent';
const MAX_AGE_MS = 395 * 24 * 60 * 60 * 1000; // ~13 months

let loaded = null; // 'gtm' | 'gtag' | null

export const isValidMeasurementId = (id) => !isPlaceholder(id) && /^G-[A-Z0-9]{4,}$/i.test(String(id ?? ''));
export const isValidGtmId = (id) => !isPlaceholder(id) && /^GTM-[A-Z0-9]{4,}$/i.test(String(id ?? ''));

/** The valid container IDs in `gtmContainerId` (one ID or a list). */
const gtmIds = (cfg) => [cfg?.gtmContainerId].flat().filter(isValidGtmId);

/** True when data/analytics.json has a usable GTM container or GA4 ID. */
export const isAnalyticsConfigured = (cfg) => !!cfg && (usesGtm(cfg) || isValidMeasurementId(cfg.measurementId));
export const usesGtm = (cfg) => gtmIds(cfg).length > 0;

/** Stored choice ({ analytics: boolean, version, date }) or null when we must ask. */
export function readConsent(version) {
  try {
    const c = JSON.parse(storage.get(CONSENT_KEY));
    if (!c || c.version !== version || Date.now() - c.date > MAX_AGE_MS) return null;
    return c;
  } catch {
    return null;
  }
}

export function saveConsent(analytics, version) {
  storage.set(CONSENT_KEY, JSON.stringify({ analytics, version, date: Date.now() }));
}

function initDataLayer() {
  window.dataLayer = window.dataLayer || [];
  // gtag must push the `arguments` object, hence a classic function.
  window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); }; // eslint-disable-line prefer-rest-params
}

function loadScript(src) {
  const script = document.createElement('script');
  script.async = true;
  script.src = src;
  document.head.append(script);
}

/** Load GTM or gtag.js and start measuring (only call after consent). */
export function enableAnalytics(cfg) {
  if (isValidMeasurementId(cfg.measurementId)) window[`ga-disable-${cfg.measurementId}`] = false;
  if (loaded) {
    window.gtag('consent', 'update', { analytics_storage: 'granted' });
    return;
  }
  initDataLayer();
  window.gtag('consent', 'default', {
    analytics_storage: 'granted',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
  });

  if (usesGtm(cfg)) {
    // Standard GTM snippet, without the <noscript> iframe (it would bypass consent).
    window.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    for (const id of gtmIds(cfg)) loadScript(`https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(id)}`);
    loaded = 'gtm';
  } else {
    window.gtag('js', new Date());
    window.gtag('config', cfg.measurementId, {
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
    });
    loadScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cfg.measurementId)}`);
    loaded = 'gtag';
  }
}

/** Stop measuring and remove GA cookies (consent declined or withdrawn). */
export function disableAnalytics(cfg) {
  if (isValidMeasurementId(cfg.measurementId)) window[`ga-disable-${cfg.measurementId}`] = true;
  if (loaded && window.gtag) window.gtag('consent', 'update', { analytics_storage: 'denied' });

  const names = document.cookie.split(';').map((c) => c.split('=')[0].trim())
    .filter((n) => n === '_ga' || n.startsWith('_ga_') || n === '_gid');
  const parts = location.hostname.split('.');
  for (const name of names) {
    document.cookie = `${name}=; Max-Age=0; path=/`;
    for (let i = 0; i < parts.length - 1; i++) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${parts.slice(i).join('.')}`;
    }
  }
}

/**
 * Send a custom event (no-op without consent).
 * GTM: pushed to the dataLayer as { event: name, ...params } (needs a trigger + GA4 event tag in GTM).
 * gtag: sent straight to GA4.
 */
// GTM's data model keeps keys between pushes, so every event resets all known parameters.
const PARAM_KEYS = ['app_id', 'source', 'ui_element', 'ui_type', 'ui_area', 'link_domain', 'content_type', 'content_name',
  'game_stage', 'game_difficulty', 'game_grade', 'game_seconds', 'game_screen', 'percent_scrolled', 'engaged_seconds'];

export function track(name, params = {}) {
  if (loaded === 'gtm') {
    window.dataLayer.push({ event: name, ...Object.fromEntries(PARAM_KEYS.map((k) => [k, undefined])), ...params });
  }
  else if (loaded === 'gtag') window.gtag('event', name, params);
}

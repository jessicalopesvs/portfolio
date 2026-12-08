/**
 * Cookie consent as an old-school "Setup Wizard": the whole screen turns grey
 * and a modal installer window shows the privacy notice in a scrollable
 * "agreement" box, with Decline / Accept buttons of equal weight
 * (no pre-ticked boxes, no nudging — GDPR / ePrivacy).
 *
 * Resolves with true (accept), false (decline) or null (closed with Esc:
 * nothing is stored, the wizard shows again on the next visit).
 */
import { h, isPlaceholder, safeUrl } from './utils.js';
import { usesGtm } from './analytics.js';

export function showConsentWizard({ profile = {}, config = {} }) {
  return new Promise((resolve) => {
    const previousFocus = document.activeElement;
    const name = profile.name ?? 'the site owner';
    const email = !isPlaceholder(profile.email) && profile.email;
    const via = usesGtm(config) ? ' (loaded through Google Tag Manager)' : '';

    const finish = (result) => {
      backdrop.remove();
      document.body.classList.remove('consent-open');
      previousFocus?.focus?.({ preventScroll: true });
      resolve(result);
    };

    const section = (title, ...text) => [h('h3', {}, title), h('p', {}, ...text)];

    const agreement = h('div', {
      class: 'wizard-license', tabindex: '0', role: 'document', 'aria-label': 'Privacy notice',
    },
    h('p', { class: 'wizard-license-title' }, 'PRIVACY NOTICE — ANALYTICS COOKIES'),
    section('Who is responsible',
      `${name}, owner of this portfolio, is the data controller. `,
      email ? ['Contact: ', h('a', { href: safeUrl(`mailto:${email}`) }, email), '.'] : 'Contact: see the Contact window on the desktop.'),
    section('What is collected, and why',
      `Only if you accept, this site loads Google Analytics 4${via} to understand how the portfolio is used: `,
      'pages and programs opened, buttons, links and menus clicked (their labels only, never what you type), ' +
      'progress in the game (stages started, cleared or failed, grade and time), files downloaded, ' +
      'device and browser type, approximate location (country/city) ',
      'and how you arrived (e.g. a link from LinkedIn). Google Analytics 4 does not log or store IP addresses. ',
      'Google signals and ad personalisation are switched off. Nothing is used for advertising or sold.'),
    section('Cookies',
      'Google Analytics sets the first-party cookies _ga and _ga_<ID> (expire after up to 2 years). ',
      'They are set only after you click Accept. If you decline, no Google script is loaded at all.'),
    section('Who receives the data',
      'Google Ireland Limited, as processor. Data may be transferred to Google LLC in the United States ',
      'under the EU–US Data Privacy Framework.'),
    section('Legal basis and retention',
      'Your consent (GDPR Art. 6(1)(a) and ePrivacy Directive Art. 5(3)). ',
      `Analytics data is kept for ${config.retention ?? '14 months'} and then deleted automatically.`),
    section('Your rights',
      'You can access, correct, erase, restrict or object to the processing of your data, and withdraw consent at any time ',
      'without affecting the use of this site. You can also complain to the Data Protection Commission (Ireland, ',
      h('a', { href: 'https://www.dataprotection.ie', target: '_blank', rel: 'noopener noreferrer' }, 'dataprotection.ie'), ').'),
    section('Changing your mind',
      'Open the Start menu → Privacy settings at any time to accept or decline again.'));

    const decline = h('button', { class: 'btn', type: 'button', onClick: () => finish(false) }, 'Decline');
    const accept = h('button', { class: 'btn', type: 'button', onClick: () => finish(true) }, 'Accept');

    const dialog = h('section', {
      class: 'window consent-window',
      role: 'dialog', 'aria-modal': 'true',
      'aria-labelledby': 'consent-title', 'aria-describedby': 'consent-desc',
    },
    h('div', { class: 'title-bar' },
      h('img', { class: 'title-icon', src: 'assets/icons/privacy.svg', alt: '', width: 16, height: 16 }),
      h('span', { class: 'title-text' }, 'Privacy Setup')),
    h('div', { class: 'window-body' },
      h('div', { class: 'wizard' },
        h('div', { class: 'wizard-main' },
          h('aside', { class: 'wizard-banner', 'aria-hidden': 'true' },
            h('img', { src: 'assets/icons/privacy.svg', alt: '', width: 72, height: 72 })),
          h('div', { class: 'wizard-content' },
            h('h2', { id: 'consent-title' }, 'Welcome to the Privacy Setup Wizard'),
            h('p', { id: 'consent-desc' },
              'Before you continue: this portfolio would like to use cookies to count visits with Google Analytics. ',
              'It is completely optional, and the site works the same either way.'),
            h('p', {}, 'Please read the following notice, then choose Accept or Decline.'),
            agreement,
            h('p', { class: 'wizard-note' }, 'You can change your choice at any time from Start → Privacy settings.'))),
        h('div', { class: 'wizard-buttons' }, decline, accept))));

    const backdrop = h('div', { class: 'consent-backdrop' }, dialog);

    // Keep keyboard focus inside the wizard; Esc closes without storing a choice.
    backdrop.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finish(null);
        return;
      }
      if (e.key !== 'Tab') return;
      const focusables = [...dialog.querySelectorAll('button, a[href], [tabindex="0"]')];
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    document.body.classList.add('consent-open');
    document.body.append(backdrop);
    agreement.focus({ preventScroll: true });
  });
}

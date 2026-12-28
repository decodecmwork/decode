/* DECODE consent manager — Meta Pixel, Google Analytics and LINE LAP are strictly opt-in. */
(function () {
  'use strict';

  const PIXEL_ID = '1590538323116585';
  const KEY = 'decode_tracking_consent_v3';
  const PREVIOUS_KEY = 'decode_tracking_consent_v2';
  const LINE_TAG_ID = '671033e3-febb-47c1-ab03-7bac4740e14f';
  const lineOnly = document.currentScript?.hasAttribute('data-line-only') === true;
  let lineStarted = false;
  const lineEventsSent = new Set();
  // V2.1: one intent event per document, aligned across the three platforms.
  const intentEventsSent = new Set();
  const VALID_FOR = 180 * 24 * 60 * 60 * 1000;
  // DECODE-owned GTM container. It loads strictly after new, explicit consent.
  // Existing Meta-only opt-ins must be reconfirmed for newly added Google analytics.
  const GTM_CONTAINER_ID = 'GTM-W5D87HLC';
  let gtmStarted = false;
  let choice = 'unset';
  let pixelStarted = false;

  function readChoice() {
    try {
      const value = JSON.parse(window.localStorage.getItem(KEY) || 'null');
      const previous = JSON.parse(window.localStorage.getItem(PREVIOUS_KEY) || 'null');
      const isValid = entry => {
        const age = Date.now() - Date.parse(entry && entry.updatedAt);
        return entry && (entry.status === 'accepted' || entry.status === 'rejected') &&
          Number.isFinite(age) && age >= 0 && age < VALID_FOR;
      };
      // A refusal made on a still-cached v2 page must override an older v3 opt-in.
      if (isValid(previous) && previous.status === 'rejected' &&
          (!isValid(value) || Date.parse(previous.updatedAt) > Date.parse(value.updatedAt))) return 'rejected';
      if (isValid(value)) return value.status;
    } catch (_) { /* localStorage may be unavailable; default to no tracking */ }
    return 'unset';
  }

  function storeChoice(value) {
    try {
      window.localStorage.setItem(KEY, JSON.stringify({
        status: value,
        updatedAt: new Date().toISOString(),
        version: 3
      }));
      // Prevent a cached older page from restoring a withdrawn consent.
      if (value === 'rejected') window.localStorage.setItem(PREVIOUS_KEY, JSON.stringify({
        status: 'rejected', updatedAt: new Date().toISOString(), version: 1
      }));
    } catch (_) { /* The choice still applies for this page view. */ }
  }

  function removeMetaCookies() {
    // Best-effort first-party cookie cleanup. It does not delete data already held by Meta.
    ['_fbp', '_fbc'].forEach(function (name) {
      const domains = ['', window.location.hostname, '.' + window.location.hostname, 'decode.com.tw', '.decode.com.tw'];
      const paths = ['/', window.location.pathname];
      domains.forEach(function (domain) {
        paths.forEach(function (path) {
          document.cookie = name + '=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=' + path +
            (domain ? '; domain=' + domain : '') + '; SameSite=Lax';
        });
      });
    });
  }

  function canTrack() {
    return choice === 'accepted';
  }

  // Google Consent Mode v2 — Basic Mode, nothing is loaded before opt-in.
  // We permit analytics_storage only; Google ads storage/personalization stay denied.
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });

  function startGoogleTagManager() {
    if (lineOnly || !canTrack() || gtmStarted || !/^GTM-[A-Z0-9]+$/.test(GTM_CONTAINER_ID)) return;
    window.gtag('consent', 'update', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });
    window.dataLayer.push({'gtm.start': Date.now(), event: 'gtm.js'});
    const tag = document.createElement('script');
    tag.async = true;
    tag.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(GTM_CONTAINER_ID);
    document.head.appendChild(tag);
    gtmStarted = true;
  }

  function sendGtmEvent(name, params) {
    if (!canTrack() || !gtmStarted) return;
    window.dataLayer.push(Object.assign({event: name}, params || {}));
  }

  function removeGoogleCookies() {
    // Best effort for first-party cookies; cannot erase data previously sent to Google.
    document.cookie.split(';').forEach(function (entry) {
      const name = entry.split('=')[0].trim();
      if (!/^(_ga($|_)|_gid$|_gat($|_)|_gcl_)/.test(name)) return;
      ['', window.location.hostname, '.' + window.location.hostname, 'decode.com.tw', '.decode.com.tw'].forEach(function (domain) {
        document.cookie = name + '=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' +
          (domain ? '; domain=' + domain : '') + '; SameSite=Lax';
      });
    });
  }

  function startPixel() {
    if (lineOnly || !canTrack() || pixelStarted) return;
    // No Facebook script, pixel initialization, or PageView before explicit consent.
    if (typeof window.fbq === 'function') {
      // Refuse to initialize a second Pixel if an external integration already did so.
      return;
    }
    !function(f,b,e,v,n,t,s)
    {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
    n.callMethod.apply(n,arguments):n.queue.push(arguments)};
    if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
    n.queue=[];t=b.createElement(e);t.async=!0;
    t.src=v;s=b.getElementsByTagName(e)[0];
    s.parentNode.insertBefore(t,s)}(window, document,'script',
    'https://connect.facebook.net/en_US/fbevents.js');

    window.fbq.disablePushState = true; // Avoid duplicate PageView on same-page anchors.
    window.fbq('set', 'autoConfig', false, PIXEL_ID); // Avoid automatic SubscribedButtonClick.
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
    pixelStarted = true;
  }

  function sendEvent(method, name, params) {
    if (!canTrack() || !pixelStarted || typeof window.fbq !== 'function') return;
    if (params) {
      window.fbq(method, name, params);
    } else {
      window.fbq(method, name);
    }
  }

  function removeLineStorage() {
    const isLineKey = name => /^(?:__lt__|_lt_|ldtag_cl$)/i.test(name);
    document.cookie.split(';').forEach(function (entry) {
      const name = entry.split('=')[0].trim();
      if (!isLineKey(name)) return;
      ['', window.location.hostname, '.' + window.location.hostname, 'decode.com.tw', '.decode.com.tw'].forEach(function (domain) {
        ['/', window.location.pathname].forEach(function (path) {
          document.cookie = name + '=; Max-Age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=' + path +
            (domain ? '; domain=' + domain : '') + '; SameSite=Lax';
        });
      });
    });
    [() => window.localStorage, () => window.sessionStorage].forEach(function (getStorage) {
      try {
        const storage = getStorage();
        Object.keys(storage).filter(isLineKey).forEach(name => storage.removeItem(name));
      } catch (_) { /* Storage may be unavailable. */ }
    });
  }

  function isCreativePlus() {
    return /^\/creative_plus(?:\/index\.html|\/)?$/.test(window.location.pathname);
  }

  function sendIntentOnce(name, callback) {
    if (!canTrack() || intentEventsSent.has(name)) return;
    intentEventsSent.add(name);
    callback();
  }

  function sendLineEvent(type) {
    if (!canTrack() || !lineStarted || typeof window._lt !== 'function' || lineEventsSent.has(type)) return;
    lineEventsSent.add(type);
    // Supplied LINE custom/conversion code; once per page and event type.
    window._lt('send', 'cv', {type: type}, [LINE_TAG_ID]);
  }

  function startLineTag() {
    if (!canTrack() || lineStarted) return;
    // Never initialize a second LINE SDK in an already instrumented document.
    if (typeof window._lt === 'function' || document.querySelector('script[src*="d.line-scdn.net/n/line_tag/"]')) return;
    // LINE Tag Base Code (supplied by DECODE); no noscript pixel because it would bypass opt-in.
    (function(g,d,o){
      g._ltq=g._ltq||[];g._lt=g._lt||function(){g._ltq.push(arguments)};
      var h='https://d.line-scdn.net';
      var s=d.createElement('script');s.async=1;
      s.src=o||h+'/n/line_tag/public/release/v1/lt.js';
      var t=d.getElementsByTagName('script')[0];t.parentNode.insertBefore(s,t);
    })(window, document);
    window._lt('init', {customerType: 'lap', tagId: LINE_TAG_ID});
    window._lt('send', 'pv', [LINE_TAG_ID]);
    lineStarted = true;
    if (isCreativePlus()) sendLineEvent('ViewItemDetail');
  }

  function showBanner(show) {
    const banner = document.getElementById('decode-consent-banner');
    if (banner) banner.hidden = !show;
  }

  function setChoice(value) {
    if (value !== 'accepted' && value !== 'rejected') return;
    const wasTracking = pixelStarted || gtmStarted || lineStarted || typeof window.fbq === 'function' || typeof window._lt === 'function';
    choice = value;
    storeChoice(value);
    if (value === 'accepted') {
      startPixel();
      startGoogleTagManager();
      startLineTag();
      showBanner(false);
    } else {
      removeMetaCookies();
      window.gtag('consent', 'update', {
        analytics_storage: 'denied',
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied'
      });
      removeGoogleCookies();
      removeLineStorage();
      if (wasTracking) {
        // Fully stop the third-party SDK on this page after withdrawal of consent.
        window.location.reload();
        return;
      }
      showBanner(false);
    }
  }

  function onClick(event) {
    const target = event.target instanceof Element ? event.target : event.target.parentElement;
    if (!target) return;

    if (target.closest('[data-consent-accept]')) {
      setChoice('accepted');
      return;
    }
    if (target.closest('[data-consent-reject]')) {
      setChoice('rejected');
      return;
    }
    if (target.closest('[data-cookie-settings]')) {
      event.preventDefault();
      showBanner(true);
      document.querySelector('#decode-consent-banner [data-consent-reject]')?.focus();
      return;
    }

    const link = target.closest('a[href]');
    if (!link || !canTrack()) return;

    if (link.getAttribute('href') === '#contact') {
      sendEvent('trackCustom', 'ContactSectionClick');
      sendGtmEvent('decode_contact_section_click', {section: 'contact'});
    } else if (link.getAttribute('href')?.toLowerCase().startsWith('mailto:contact@decode.com.tw')) {
      sendIntentOnce('email', function () {
        const service = isCreativePlus() ? 'creative_plus' : 'general';
        sendEvent('track', 'Contact', {contact_method: 'email', service: service});
        sendGtmEvent('decode_email_click', {contact_method: 'email', service: service});
        sendLineEvent('Conversion');
      });
    } else if (link.href === 'https://www.instagram.com/decode.tw/' ||
               link.href === 'https://www.instagram.com/decode.tw') {
      sendEvent('trackCustom', 'InstagramClick', {
        destination: 'instagram',
        link_location: link.closest('.contact-actions') ? 'contact_button' : 'contact_details'
      });
      sendGtmEvent('decode_instagram_click', {
        destination: 'instagram',
        link_location: link.closest('.contact-actions') ? 'contact_button' : 'contact_details'
      });
    }
  }

  choice = readChoice();
  if (choice !== 'accepted') { removeMetaCookies(); removeGoogleCookies(); removeLineStorage(); }

  function init() {
    document.addEventListener('click', onClick);
    // A withdrawal in another tab or an older cached page must stop this tab too.
    window.addEventListener('storage', function (event) {
      if ((event.key === KEY || event.key === PREVIOUS_KEY || event.key === null) &&
          choice === 'accepted' && readChoice() !== 'accepted') {
        choice = 'rejected';
        window.gtag('consent', 'update', {
          analytics_storage: 'denied', ad_storage: 'denied',
          ad_user_data: 'denied', ad_personalization: 'denied'
        });
        removeMetaCookies();
        removeGoogleCookies();
        removeLineStorage();
        window.location.reload();
      }
    });
    document.addEventListener('decode:creative-plus-calculated', function () {
      if (!isCreativePlus()) return;
      sendIntentOnce('creative_plus_calculated', function () {
        sendEvent('trackCustom', 'CreativePlusCalculator', {service: 'creative_plus'});
        sendGtmEvent('decode_creative_plus_calculated', {service: 'creative_plus'});
        sendLineEvent('CustomEvent');
      });
    });
    showBanner(choice === 'unset');
    if (choice === 'accepted') {
      startPixel();
      startGoogleTagManager();
      startLineTag();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, {once: true});
  } else {
    init();
  }

  window.DECODE_CONSENT = {
    canTrack: canTrack,
    getChoice: function () { return choice; },
    openSettings: function () { showBanner(true); },
    isGoogleTagManagerConfigured: function () { return /^GTM-[A-Z0-9]+$/.test(GTM_CONTAINER_ID); }
  };
})();

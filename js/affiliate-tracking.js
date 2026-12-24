/*
 * Two for the Row'd — affiliate click tracking for GA4 (G-H7SPF3M3X8)
 * ------------------------------------------------------------------
 * Sends ONE GA4 event, "affiliate_click", whenever a visitor clicks a link
 * to an affiliate partner, on any page. It never changes, delays or blocks
 * the link itself — it only listens.
 *
 * Event parameters sent:
 *   affiliate_partner  TourRadar | GetYourGuide | Klook | Amazon | Spacegoods | DriveFromHome
 *                      | Booking.com | DiscoverCars | Omio | Welcome Pickups | Radical Storage
 *                      | Compensair | GigSky (Travelpayouts links, tp.media / *.tpx.lt)
 *                      | Secret World (sworld.co.uk) | eSIM Prime (Awin, awinmid 131908)
 *                      TourRadar includes tr.tours short links.
 *
 * Clicks to our OWN Etsy shop send a separate "etsy_click" event instead
 * (parameters: link_url, link_text, link_section, product).
 * Buttons/links to our own pages marked data-cta="name" send "cta_click"
 * (parameters: cta, link_text, link_section).
 *   link_url           the page/product/tour the link points to (without tracking codes;
 *                      for Klook redirect links, the real Klook page)
 *   link_campaign      the utm_campaign tag on the link, if it has one (e.g. TourRadar)
 *   link_text          the visible text of the link / button / card (or image alt text)
 *   link_domain        the partner's web address domain
 *   link_section       the block's data-section name if it has one (homepage), otherwise
 *                      the heading of the section the link sits in (e.g. "Canary Islands")
 *   click_type         "link" for normal links, "widget" for GetYourGuide / TourRadar widgets
 *   page_location / page path are added by GA4 automatically.
 *
 * No personal data is collected: only link and page information.
 *
 * Testing: add ?ga_debug=1 to any page address and the events will show in
 * GA4 Admin → DebugView (and are logged in the browser console).
 */
(function () {
  'use strict';
  if (window.__trrAffiliateTracking) return; // never load twice
  window.__trrAffiliateTracking = true;

  var PARTNERS = [
    { name: 'TourRadar',     test: /(^|\.)(tourradar\.com|tr\.tours)$/i },  // tr.tours = TourRadar short links
    { name: 'GetYourGuide',  test: /(^|\.)(getyourguide\.[a-z.]+|gyg\.me)$/i },
    { name: 'Klook',         test: /(^|\.)klook\.(com|tpo\.?[a-z]*)$/i },
    { name: 'Amazon',        test: /(^|\.)(amzn\.to|amzn\.eu|link\.amazon|amazon\.[a-z.]+)$/i },
    { name: 'Spacegoods',    test: /(^|\.)spacegoods\.com$/i },
    { name: 'DriveFromHome', test: /(^|\.)drivefromhome\.com$/i },
    { name: 'GigSky',        test: /^gigsky\.tpx\.lt$/i },
    { name: 'Booking.com',   test: /^booking\.tpx\.lt$/i },
    { name: 'AirHelp',       test: /^airhelp\.tpx\.lt$/i },
    { name: 'Secret World',  test: /(^|\.)sworld\.co\.uk$/i },   // Digistore24 affiliate (#aff=twofortherowd)
    { name: 'Awin',          test: /(^|\.)awin1\.com$/i }        // partner refined from awinmid below
  ];

  // Awin links (awin1.com/cread.php?awinmid=…): advertiser worked out from awinmid.
  var AWIN_MERCHANTS = { '131908': 'eSIM Prime' };

  // Our own products (not affiliate commission): tracked as a separate "etsy_click" event.
  var OWN_SHOP = /(^|\.)etsy\.com$/i;
  // Readable names for our Etsy guides, so GA4 shows which guide was clicked.
  var ETSY_GUIDES = {
    '4633249696': 'Ireland in 14 Days',
    '4633276032': 'Wild Atlantic Way in 7 Days',
    '4633283842': 'Bundle: 14 Days + Wild Atlantic Way',
    '4633299177': 'Ireland in 10 Days',
    '4633300487': 'Ireland in 7 Days from Dublin',
    '4633301847': 'Collection of four guides'
  };
  function etsyProduct(path) {
    var m = path.match(/\/listing\/(\d+)(?:\/([^/?]+))?/);
    if (!m) return '(shop)';
    return clip(ETSY_GUIDES[m[1]] || m[2] || ('listing ' + m[1]), 100);
  }

  // Travelpayouts links (tp.media/r?campaign_id=…): partner worked out from campaign_id.
  var TP_CAMPAIGNS = {
    '84': 'Booking.com', '117': 'DiscoverCars', '91': 'Omio', '627': 'Welcome Pickups',
    '209': 'Radical Storage', '86': 'Compensair', '104': 'Agoda'
  };

  // Travelpayouts links appear as tp.media/r?… in our HTML, but Travelpayouts' own script
  // (emrldco.com/NjExNzQ2.js) rewrites them to emrldco.com/re?… when the page loads.
  // Both carry the same campaign_id and u (destination) codes, so treat them the same.
  var TP_HOST = /^(tp\.media|emrldco\.com)$/i;

  // Partner pages that are NOT affiliate links (e.g. TourRadar's testimonial page).
  var EXCLUDE = [/tourradar\.com\/mlp\/affiliates/i];

  var debug = false;
  try {
    if (/[?&]ga_debug=1/.test(location.search)) sessionStorage.setItem('trr_ga_debug', '1');
    debug = sessionStorage.getItem('trr_ga_debug') === '1';
  } catch (e) {}

  function clip(s, n) {
    s = (s || '').replace(/\s+/g, ' ').trim();
    return s.length > n ? s.slice(0, n) : s;
  }

  function partnerFor(url) {
    var u;
    try { u = new URL(url, location.href); } catch (e) { return null; }
    if (!/^https?:$/.test(u.protocol)) return null;
    if (u.hostname === location.hostname) return null;
    for (var i = 0; i < EXCLUDE.length; i++) if (EXCLUDE[i].test(u.href)) return null;
    if (TP_HOST.test(u.hostname)) {
      if (!/^\/re?\/?$/i.test(u.pathname)) return null; // only redirect links (/r, /re)
      return { name: TP_CAMPAIGNS[u.searchParams.get('campaign_id')] || 'Travelpayouts', url: u };
    }
    for (var j = 0; j < PARTNERS.length; j++) {
      if (PARTNERS[j].test.test(u.hostname)) {
        var name = PARTNERS[j].name;
        if (name === 'Awin') name = AWIN_MERCHANTS[u.searchParams.get('awinmid')] || 'Awin';
        return { name: name, url: u };
      }
    }
    return null;
  }

  // The product / tour address without tracking codes. Klook redirect links
  // carry the real Klook page in "k_site", so we use that instead.
  function destination(u) {
    var d = u;
    var ks = u.searchParams.get('k_site') || (TP_HOST.test(u.hostname) && u.searchParams.get('u'))
      || (/(^|\.)awin1\.com$/i.test(u.hostname) && u.searchParams.get('ued'));
    if (ks) { try { d = new URL(ks); } catch (e) {} }
    return clip(d.hostname.replace(/^www\./, '') + d.pathname, 100);
  }

  // Some partners (Secret World / Digistore24) put their codes after the # sign.
  function hashParam(u, key) {
    var m = (u.hash || '').match(new RegExp('[#&]' + key + '=([^&]*)'));
    return m ? decodeURIComponent(m[1]) : '';
  }

  function linkText(a) {
    var t = clip(a.innerText || a.textContent, 100);
    if (!t) {
      var img = a.querySelector && a.querySelector('img[alt]');
      t = clip(a.getAttribute('aria-label') || a.getAttribute('title') || (img && img.alt), 100);
    }
    return t || '(no text)';
  }

  function sectionFor(el) {
    // A block can name itself with data-section (used on the homepage); otherwise
    // the nearest h2/h3 heading that comes before the link on the page.
    var named = el.closest && el.closest('[data-section]');
    if (named) return clip(named.getAttribute('data-section'), 100);
    var hs = document.querySelectorAll('h2, h3'), found = null;
    for (var i = 0; i < hs.length; i++) {
      if (hs[i].compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) found = hs[i];
      else break;
    }
    return found ? clip(found.textContent, 100) : '(none)';
  }

  function send(params, eventName) {
    eventName = eventName || 'affiliate_click';
    if (debug) { params.debug_mode = true; console.log('[' + eventName + ']', params); }
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    } else {
      (window.dataLayer = window.dataLayer || []).push(['event', eventName, params]);
    }
  }

  // Our own Etsy shop: its own event, so shop clicks aren't mixed with affiliate commission clicks.
  function etsyFor(url) {
    var u;
    try { u = new URL(url, location.href); } catch (e) { return null; }
    return /^https?:$/.test(u.protocol) && OWN_SHOP.test(u.hostname) ? u : null;
  }

  var lastSent = { key: '', t: 0 };
  function handle(e) {
    if (e.type === 'auxclick' && e.button !== 1) return; // middle-click only
    var path = e.composedPath ? e.composedPath() : [];
    var a = null;
    for (var i = 0; i < path.length; i++) {
      if (path[i].tagName === 'A' && path[i].href) { a = path[i]; break; }
    }
    if (!a && e.target && e.target.closest) a = e.target.closest('a[href]');

    // Buttons and links to our own pages that carry data-cta (e.g. "See packages").
    var cta = e.target && e.target.closest ? e.target.closest('[data-cta]') : null;
    if (cta) {
      var ckey = 'cta:' + cta.getAttribute('data-cta'), cnow = Date.now();
      if (!(lastSent.key === ckey && cnow - lastSent.t < 1000)) {
        lastSent = { key: ckey, t: cnow };
        send({
          cta: clip(cta.getAttribute('data-cta'), 100),
          link_text: linkText(cta),
          link_section: sectionFor(cta)
        }, 'cta_click');
      }
      if (!a || a === cta) return;
    }
    if (!a) return;

    var etsy = etsyFor(a.href);
    if (etsy) {
      var ekey = etsy.href, enow = Date.now();
      if (lastSent.key === ekey && enow - lastSent.t < 1000) return;
      lastSent = { key: ekey, t: enow };
      send({
        link_url: clip(etsy.hostname.replace(/^www\./, '') + etsy.pathname, 100),
        link_text: linkText(a),
        link_section: sectionFor(a),
        product: etsyProduct(etsy.pathname)
      }, 'etsy_click');
      return;
    }

    var p = partnerFor(a.href);
    if (!p) return;

    // Ignore accidental double-fires within 1 second for the same link.
    var key = p.url.href, now = Date.now();
    if (lastSent.key === key && now - lastSent.t < 1000) return;
    lastSent = { key: key, t: now };

    send({
      affiliate_partner: p.name,
      link_url: destination(p.url),
      link_campaign: clip(p.url.searchParams.get('utm_campaign') || p.url.searchParams.get('sub_id') || hashParam(p.url, 'cam') || '(none)', 100),
      link_text: linkText(a),
      link_domain: TP_HOST.test(p.url.hostname) ? destination(p.url).split('/')[0] : p.url.hostname.replace(/^www\./, ''),
      link_section: sectionFor(a),
      click_type: 'link'
    });
  }

  document.addEventListener('click', handle, true);
  document.addEventListener('auxclick', handle, true);

  // Widgets (GetYourGuide / TourRadar) live inside frames we can't see into.
  // When the visitor clicks into one, the page loses focus to that frame —
  // we record that as a widget click for the partner.
  window.addEventListener('blur', function () {
    setTimeout(function () {
      var f = document.activeElement;
      if (!f || f.tagName !== 'IFRAME') return;
      var p = partnerFor(f.src || '');
      if (!p) return;
      send({
        affiliate_partner: p.name,
        link_url: destination(p.url),
        link_campaign: '(none)',
        link_text: '(widget)',
        link_domain: p.url.hostname.replace(/^www\./, ''),
        link_section: sectionFor(f),
        click_type: 'widget'
      });
    }, 0);
  });
})();

/* Time-limited offers: elements with data-show-until="YYYY-MM-DD" disappear after that
   day, and links with data-promo-href / data-promo-until use the promo link (and show
   their .tpPromo badge) only until that day. Dates are inclusive, Irish time. */
(function () {
  function endOf(d) { var p = (d || '').split('-'); return p.length === 3 ? Date.UTC(+p[0], +p[1] - 1, +p[2], 23, 59, 59) : 0; }
  function run() {
    var now = Date.now();
    document.querySelectorAll('[data-show-until]').forEach(function (el) {
      if (now > endOf(el.getAttribute('data-show-until'))) el.style.display = 'none';
    });
    document.querySelectorAll('a[data-promo-until]').forEach(function (a) {
      if (now <= endOf(a.getAttribute('data-promo-until'))) {
        a.setAttribute('href', a.getAttribute('data-promo-href'));
        var b = a.querySelector('.tpPromo'); if (b) b.hidden = false;
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
  // the homepage loads its tabs later, so check again when new content appears
  if (window.MutationObserver) {
    var t; new MutationObserver(function () { clearTimeout(t); t = setTimeout(run, 150); })
      .observe(document.documentElement, { childList: true, subtree: true });
  }
})();

/* Load the shared site header + footer (same top bar, menu and footer as the homepage).
   Edit js/site-chrome.js to change the menu or footer on every page at once. */
(function () {
  var s = document.createElement('script');
  s.src = '/js/site-chrome.js';
  s.defer = true;
  document.head.appendChild(s);
})();

/* Load the Passport Awards vote prompts (banner + end-of-guide card).
   js/passport-vote.js switches itself off after voting closes on 28 Feb 2027. */
(function () {
  if (Date.now() >= Date.UTC(2027, 2, 1)) return;
  var s = document.createElement('script');
  s.src = '/js/passport-vote.js';
  s.defer = true;
  document.head.appendChild(s);
})();

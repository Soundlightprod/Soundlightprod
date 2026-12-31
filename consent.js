/* SLP — mesure d'audience : choix du visiteur + identifiant de retour.
   Sans accord : aucune identification (seules les visites anonymes, par onglet, sont comptées).
   Avec accord : un identifiant aléatoire est gardé 13 mois max dans ce navigateur (localStorage + cookie
   du site déposé par /api/audience-choix, car Safari efface le localStorage après 7 jours) pour compter les retours. Le choix est conservé 6 mois, modifiable à tout moment.
   Injecté en tête de chaque page publique par le Worker (withVideoTracking). */
(function () {
  if (window.__slpConsentLoaded) return; window.__slpConsentLoaded = true;
  var LS;
  try { LS = window.localStorage; LS.getItem('slp_consent'); } catch (e) { return; }
  // Appareil exclu via /mes-visites : le cookie déposé par le serveur (400 jours) rétablit slp_notrack si le navigateur l'a effacé.
  try {
    if (/[?&]notrack=0/.test(location.search)) { document.cookie = 'slp_notrack=; Path=/; Max-Age=0; Secure; SameSite=Lax'; LS.removeItem('slp_notrack'); }
    else if (/(?:^|; )slp_notrack=1(?:;|$)/.test(document.cookie)) LS.setItem('slp_notrack', '1');
  } catch (e) {}
  // Navigateurs de l'admin ou de test : ni bandeau ni identifiant.
  try { if (LS.getItem('slp_admin_token') || LS.getItem('slp_notrack')) return; } catch (e) { return; }

  var KEY = 'slp_consent', VID = 'slp_vid', DAY = 24 * 3600 * 1000;
  var CHOICE_TTL = 182 * DAY, ID_TTL = 390 * DAY;

  // Copie du choix et de l'identifiant dans des cookies du site, déposés par le serveur : « valeur.date ».
  function readCookie(name) {
    try {
      var m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([A-Za-z0-9-]+)\\.(\\d{13})(?:;|$)'));
      return m ? { v: m[1], t: +m[2] } : null;
    } catch (e) { return null; }
  }
  function restore() {
    try {
      var c = readCookie(KEY), d = readCookie(VID);
      if (!c || LS.getItem(KEY)) return;
      if (c.v !== 'yes' && c.v !== 'no') return;
      LS.setItem(KEY, JSON.stringify({ v: c.v, t: c.t }));
      if (c.v === 'yes' && d && !LS.getItem(VID)) LS.setItem(VID, JSON.stringify({ id: d.v, t: d.t }));
    } catch (e) {}
  }
  function saveCookies() {
    try {
      var c = JSON.parse(LS.getItem(KEY) || 'null'), d = JSON.parse(LS.getItem(VID) || 'null');
      if (!c || !nativeFetch) return;
      nativeFetch.call(window, '/api/audience-choix', {
        method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ v: c.v, t: c.t, id: c.v === 'yes' && d ? d.id : null, idt: c.v === 'yes' && d ? d.t : null })
      }).catch(function () {});
    } catch (e) {}
  }

  function readChoice() {
    try {
      var c = JSON.parse(LS.getItem(KEY) || 'null');
      if (c && (c.v === 'yes' || c.v === 'no') && Date.now() - c.t < CHOICE_TTL) return c.v;
    } catch (e) {}
    return null;
  }
  function randomId() {
    try { if (window.crypto && crypto.randomUUID) return crypto.randomUUID(); } catch (e) {}
    var a = new Uint8Array(16), s = '';
    try { crypto.getRandomValues(a); } catch (e) { for (var i = 0; i < 16; i++) a[i] = Math.floor(Math.random() * 256); }
    for (var j = 0; j < 16; j++) s += (a[j] < 16 ? '0' : '') + a[j].toString(16);
    return s;
  }
  function visitorId() {
    try {
      var o = JSON.parse(LS.getItem(VID) || 'null');
      if (o && o.id && Date.now() - o.t < ID_TTL) return o.id;
    } catch (e) {}
    var id = randomId();
    try { LS.setItem(VID, JSON.stringify({ id: id, t: Date.now() })); } catch (e) {}
    return id;
  }
  function setChoice(v) {
    try {
      LS.setItem(KEY, JSON.stringify({ v: v, t: Date.now() }));
      if (v === 'no') LS.removeItem(VID); else visitorId();
    } catch (e) {}
    saveCookies();
  }

  // Ajoute l'identifiant aux envois de visite, uniquement si le visiteur a accepté.
  var nativeFetch = window.fetch;
  restore(); // avant l'envoi de la visite
  if (nativeFetch) {
    window.fetch = function (input, init) {
      try {
        var u = typeof input === 'string' ? input : (input && input.url) || '';
        if (u.indexOf('/api/track-visit') > -1 && init && typeof init.body === 'string' && readChoice() === 'yes') {
          var b = JSON.parse(init.body);
          b.visitor_id = visitorId();
          init = Object.assign({}, init, { body: JSON.stringify(b) });
        }
      } catch (e) {}
      return nativeFetch.call(this, input, init);
    };
  }

  // Pixel Meta : seulement sur SLP, SLP Digital et la boutique, et seulement après accord. Le bandeau « publicité »
  // n'est présenté qu'aux personnes arrivées par une publicité (utm_source=meta) ; sans accord, rien ne part vers Meta.
  var PIXEL = '1155089597490655', PUB = 'slp_consent_pub';
  var adSite = /(^|\.)(soundlightprod\.(fr|com)|slpdigital\.fr|slpstore\.fr)$/.test(location.hostname);
  var fromAd = false;
  try {
    if (/[?&]utm_source=meta(&|$)/.test(location.search)) sessionStorage.setItem('slp_pub', '1');
    fromAd = adSite && !!sessionStorage.getItem('slp_pub');
  } catch (e) { fromAd = adSite && /[?&]utm_source=meta(&|$)/.test(location.search); }
  function readPub() {
    try {
      var c = JSON.parse(LS.getItem(PUB) || 'null');
      if (c && (c.v === 'yes' || c.v === 'no') && Date.now() - c.t < CHOICE_TTL) return c.v;
    } catch (e) {}
    return null;
  }
  function loadPixel() {
    if (!adSite) return;
    if (window.fbq) { window.fbq('consent', 'grant'); return; }
    var n = window.fbq = function () { if (n.callMethod) n.callMethod.apply(n, arguments); else n.queue.push(arguments); };
    window._fbq = n; n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    var s = document.createElement('script');
    s.async = true; s.src = 'https://connect.facebook.net/en_US/fbevents.js';
    (document.head || document.documentElement).appendChild(s);
    n('set', 'autoConfig', false, PIXEL); // pas de collecte automatique des boutons ni des formulaires
    n('init', PIXEL);
    n('track', 'PageView');
  }
  function setPub(v) {
    try { LS.setItem(PUB, JSON.stringify({ v: v, t: Date.now() })); } catch (e) {}
    if (v === 'yes') loadPixel(); else if (window.fbq) window.fbq('consent', 'revoke');
  }
  // Clics de contact, appelé par les scripts de suivi des deux sites.
  window.slpPixel = function (action) {
    if (readPub() !== 'yes' || !window.fbq) return;
    if (action === 'panier') window.fbq('track', 'AddToCart');
    else if (/^(appel|whatsapp|mail|devis)$/.test(action)) window.fbq('track', 'Contact');
  };
  function askPub() { return adSite && (fromAd || readPub() !== null); }

  var lang = (document.documentElement.getAttribute('lang') || 'fr').slice(0, 2);
  if (['fr', 'en', 'es', 'it'].indexOf(lang) < 0) lang = 'fr';
  var T = {
    fr: { t: "Un petit oui pour nous aider ?", p: "Acceptez-vous le suivi de vos visites sur ce site ? Sans publicité ni partage.", yes: 'Oui, avec plaisir', no: 'Non merci', more: 'En savoir plus', foot: "Mesure d'audience" },
    en: { t: "A quick yes to help us?", p: "Do you agree to us tracking your visits to this site? No advertising, nothing shared.", yes: 'Yes, gladly', no: 'No, thanks', more: 'Learn more', foot: 'Audience measurement' },
    es: { t: "¿Un pequeño sí para ayudarnos?", p: "¿Acepta el seguimiento de sus visitas a este sitio? Sin publicidad ni datos compartidos.", yes: 'Sí, con gusto', no: 'No, gracias', more: 'Más información', foot: 'Medición de audiencia' },
    it: { t: "Un piccolo sì per aiutarci?", p: "Accetti il monitoraggio delle tue visite a questo sito? Niente pubblicità, nulla di condiviso.", yes: 'Sì, volentieri', no: 'No, grazie', more: 'Scopri di più', foot: 'Misurazione del pubblico' }
  }[lang];
  var P = {
    fr: { t: "Mesure d'audience et publicité", p: "Avec votre accord, nous reconnaissons vos retours sur ce site et le pixel de Meta (Facebook, Instagram) mesure l'efficacité de nos publicités : pages vues et clics de contact sont alors transmis à Meta, qui dépose des cookies." },
    en: { t: 'Audience measurement and advertising', p: 'With your consent, we recognise when you come back and the Meta pixel (Facebook, Instagram) measures our ads: page views and contact clicks are then sent to Meta, which sets cookies.' },
    es: { t: 'Medición de audiencia y publicidad', p: 'Con su consentimiento, reconocemos sus regresos y el píxel de Meta (Facebook, Instagram) mide nuestros anuncios: las páginas vistas y los clics de contacto se envían entonces a Meta, que instala cookies.' },
    it: { t: 'Misurazione del pubblico e pubblicità', p: 'Con il tuo consenso, riconosciamo i tuoi ritorni e il pixel di Meta (Facebook, Instagram) misura le nostre inserzioni: pagine viste e clic di contatto vengono allora inviati a Meta, che installa cookie.' }
  }[lang];
  // Page d'information : data-legal sur la balise <script> (sites sans mentions légales), sinon mentions légales de la langue.
  var cs = document.currentScript, legalAttr = cs && cs.getAttribute('data-legal');
  var legal = legalAttr || ((lang === 'fr' ? '' : '/' + lang) + '/mentions-legales');

  function closeBanner() {
    var b = document.getElementById('slp-consent');
    if (b && b.parentNode) b.parentNode.removeChild(b);
  }
  function showBanner() {
    closeBanner();
    var pub = askPub(), title0 = pub ? P.t : T.t;
    var box = document.createElement('div');
    box.id = 'slp-consent';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', title0);
    box.style.cssText = 'position:fixed;left:12px;right:12px;bottom:12px;max-width:560px;margin:0 auto;z-index:2147483000;background:#17142A;color:#F7F5F0;border:1px solid rgba(247,245,240,.18);border-radius:14px;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.5);font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif';
    var title = document.createElement('strong');
    title.textContent = title0;
    title.style.cssText = 'display:block;margin-bottom:4px;font-size:15px';
    var txt = document.createElement('p');
    txt.style.cssText = 'margin:0 0 12px';
    txt.textContent = (pub ? P.p : T.p) + ' ';
    var more = document.createElement('a');
    more.href = legal; more.textContent = T.more;
    more.style.cssText = 'color:#FBC608;text-decoration:underline';
    txt.appendChild(more);
    var row = document.createElement('div');
    row.style.cssText = 'display:flex;gap:10px';
    var btnCss = 'flex:1;padding:11px 14px;border-radius:10px;border:1px solid rgba(247,245,240,.35);background:#0C0A14;color:#F7F5F0;font:600 14px system-ui,-apple-system,Segoe UI,Roboto,sans-serif;cursor:pointer';
    function mk(label, v) {
      var b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.style.cssText = btnCss;
      b.addEventListener('click', function () { setChoice(v); if (pub) setPub(v); closeBanner(); if (v === 'yes') try { window.dispatchEvent(new Event('slp:consentement')); } catch (e) {} });
      return b;
    }
    // Mêmes taille, couleur et place pour le oui et le non.
    row.appendChild(mk(T.no, 'no'));
    row.appendChild(mk(T.yes, 'yes'));
    box.appendChild(title); box.appendChild(txt); box.appendChild(row);
    (document.body || document.documentElement).appendChild(box);
  }

  function addFooterLink() {
    var f = document.querySelector('footer');
    if (!f) { f = document.createElement('div'); f.style.cssText = 'padding:14px 0 18px;text-align:center'; (document.body || document.documentElement).appendChild(f); }
    if (f.querySelector('[data-slp-consent]')) return;
    var b = document.createElement('button');
    b.type = 'button'; b.setAttribute('data-slp-consent', '1'); b.textContent = T.foot;
    b.style.cssText = 'display:block;margin:10px auto 0;background:none;border:0;padding:0;color:inherit;opacity:.65;font:inherit;font-size:12px;text-decoration:underline;cursor:pointer';
    b.addEventListener('click', showBanner);
    f.appendChild(b);
  }

  function init() {
    addFooterLink();
    var choice = readChoice();
    if (choice === 'yes') visitorId();
    // Choix déjà donné avant l'arrivée des cookies, ou identifiant renouvelé : on les remet à jour.
    if (choice) {
      var ck = readCookie(KEY), cv = readCookie(VID), lv = null;
      try { lv = JSON.parse(LS.getItem(VID) || 'null'); } catch (e) {}
      if (!ck || ck.v !== choice || (choice === 'yes' && lv && (!cv || cv.v !== lv.id))) saveCookies();
    }
    if (readPub() === 'yes') loadPixel();
    if (readChoice() === null || (fromAd && readPub() === null)) showBanner();
  }
  window.slpConsent = { open: showBanner };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

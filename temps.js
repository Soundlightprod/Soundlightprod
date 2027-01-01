/* Temps passé sur chaque page (sites SLP et boutique, depuis le 01/01/2027). Compte les secondes où la page est affichée à l'écran :
   pause si l'onglet est caché ou le téléphone verrouillé, et après 5 minutes sans aucun geste. Rattaché à la visite déjà enregistrée
   (même numéro de session, aucun identifiant en plus). Rien si le visiteur a refusé la mesure d'audience ou si l'appareil est exclu.
   Chargé en tête de page, après /consent.js et avant l'envoi de la visite, dont il lit le nom de page et la session. */
(function () {
  if (window.__slpTemps || !window.fetch) return; window.__slpTemps = true;
  var visite = null, total = 0, debut = null, dernier = Date.now(), envoye = 0, INACTIF = 300000, MAX = 3600;
  function permis() {
    try {
      if (localStorage.getItem('slp_admin_token') || localStorage.getItem('slp_notrack')) return false;
      var c = JSON.parse(localStorage.getItem('slp_consent') || 'null'); return !(c && c.v === 'no');
    } catch (e) { return false; }
  }
  var suite = window.fetch;
  window.fetch = function (u, o) {
    try {
      if (!visite && String(typeof u === 'string' ? u : (u && u.url) || '').indexOf('/api/track-visit') > -1 && o && typeof o.body === 'string') {
        var b = JSON.parse(o.body); if (b.artist_slug && b.session_id) visite = { p: b.artist_slug, s: b.session_id };
      }
    } catch (e) {}
    return suite.apply(this, arguments);
  };
  function arreter() { if (debut === null) return; total += Math.max(0, Math.min(Date.now(), dernier + INACTIF) - debut); debut = null; }
  function reprendre() { if (debut === null && document.visibilityState === 'visible') { debut = Date.now(); dernier = debut; } }
  function envoyer() {
    var actif = debut !== null; arreter(); if (actif) { var d = dernier; if (Date.now() - d < INACTIF && document.visibilityState === 'visible') debut = Date.now(); }
    var sec = Math.min(MAX, Math.round(total / 1000));
    if (!visite || sec < 1 || sec === envoye || !permis()) return; envoye = sec;
    var corps = JSON.stringify({ session_id: visite.s, page: visite.p, s: sec });
    try { if (navigator.sendBeacon && navigator.sendBeacon('/api/temps', new Blob([corps], { type: 'application/json' }))) return; } catch (e) {}
    try { suite.call(window, '/api/temps', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: corps }).catch(function () {}); } catch (e) {}
  }
  function geste() { var n = Date.now(); if (debut !== null && n - dernier >= INACTIF) { arreter(); } dernier = n; reprendre(); }
  ['scroll', 'pointerdown', 'pointermove', 'touchstart', 'keydown'].forEach(function (e) { window.addEventListener(e, geste, { passive: true, capture: true }); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { envoyer(); arreter(); } else reprendre(); });
  window.addEventListener('pagehide', function () { envoyer(); arreter(); });
  window.addEventListener('pageshow', reprendre);
  // Points de sauvegarde, au cas où le téléphone ferme la page sans prévenir
  [15000, 60000, 180000].forEach(function (t) { setTimeout(envoyer, t); });
  reprendre();
})();

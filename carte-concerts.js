/* Carte « Des concerts près de chez vous ? » (à l'essai depuis le 31/12/2026) : site SLP, téléphones et tablettes.
   Choix séparé du bandeau d'audience, proposé seulement à ceux qui l'ont accepté. La position n'est demandée qu'après un appui sur
   le bouton, puis le téléphone demande sa propre autorisation. La réponse est retenue 6 mois (localStorage + cookie slp_carte déposé
   par le serveur). /api/carte-concerts ne garde que des totaux par jour. Pour la revoir : ajouter ?carte=1 à l'adresse. */
(function () {
  if (window.__slpCarte) return; window.__slpCarte = true;
  if (!navigator.geolocation || !window.matchMedia('(pointer: coarse)').matches) return;
  var test = /[?&]carte=1(&|$)/.test(location.search), KEY = 'slp_carte', TTL = 182 * 864e5;
  if (!test && /(^|\/)(contact|agenda|mentions-legales|mes-visites|cgv|retractation)[^\/]*$/.test(location.pathname)) return;
  var LANG = (document.documentElement.lang || 'fr').slice(0, 2);
  var T = {
    fr: { t: 'Des concerts près de chez vous ?', p: 'Partagez votre position approximative pour voir les dates les plus proches. Seul le nom de votre commune est compté dans nos statistiques.', more: 'En savoir plus', yes: 'Voir les concerts', no: 'Non merci', wait: 'Recherche…', ok: 'Les dates les plus proches', de: 'depuis', refus: 'Position non partagée. Toutes nos dates restent dans l’agenda.', err: 'Position introuvable pour le moment. Toutes nos dates sont dans l’agenda.', tout: 'Voir tout l’agenda', close: 'Fermer' },
    en: { t: 'Concerts near you?', p: 'Share your approximate location to see the nearest dates. Only the name of your town is counted in our statistics.', more: 'Learn more', yes: 'See concerts', no: 'No, thanks', wait: 'Searching…', ok: 'The nearest dates', de: 'from', refus: 'Location not shared. All our dates are on the events page.', err: 'Location unavailable right now. All our dates are on the events page.', tout: 'See all dates', close: 'Close' },
    es: { t: '¿Conciertos cerca de usted?', p: 'Comparta su ubicación aproximada para ver las fechas más cercanas. Solo se cuenta el nombre de su municipio en nuestras estadísticas.', more: 'Más información', yes: 'Ver conciertos', no: 'No, gracias', wait: 'Buscando…', ok: 'Las fechas más cercanas', de: 'desde', refus: 'Ubicación no compartida. Todas nuestras fechas están en la agenda.', err: 'Ubicación no disponible por el momento. Todas nuestras fechas están en la agenda.', tout: 'Ver toda la agenda', close: 'Cerrar' },
    it: { t: 'Concerti vicino a te?', p: 'Condividi la tua posizione approssimativa per vedere le date più vicine. Solo il nome del tuo comune viene contato nelle nostre statistiche.', more: 'Scopri di più', yes: 'Vedi i concerti', no: 'No, grazie', wait: 'Ricerca…', ok: 'Le date più vicine', de: 'da', refus: 'Posizione non condivisa. Tutte le nostre date sono in agenda.', err: 'Posizione non disponibile al momento. Tutte le nostre date sono in agenda.', tout: 'Vedi tutta l’agenda', close: 'Chiudi' }
  }[LANG];
  if (!T) return;
  function lire(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function exclu() { try { return !!(localStorage.getItem('slp_admin_token') || localStorage.getItem('slp_notrack')); } catch (e) { return true; } }
  function dejaRepondu() { var c = lire(KEY); return /(?:^|; )slp_carte=1(?:;|$)/.test(document.cookie) || !!(c && Date.now() - c.t < TTL); }
  function accepte() { var c = lire('slp_consent'); return !!(c && c.v === 'yes' && Date.now() - c.t < TTL); }
  function compter(r) { if (exclu()) return; try { fetch('/api/carte-concerts', { method: 'POST', keepalive: true, credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ r: r }) }).catch(function () {}); } catch (e) {} }
  function retenir() { try { localStorage.setItem(KEY, JSON.stringify({ t: Date.now() })); } catch (e) {} }
  function el(tag, css, txt) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (txt) e.textContent = txt; return e; }

  // Fonctions partagées avec « Concerts autour de moi » (concerts-autour.js), chargé ici s'il n'est pas déjà dans la page
  function module(suite) {
    if (window.SLPConcerts) return suite(window.SLPConcerts);
    var s = document.createElement('script'); s.src = '/concerts-autour.js?v=2';
    s.onload = function () { if (window.SLPConcerts) suite(window.SLPConcerts); }; document.head.appendChild(s);
  }
  var lance = false;
  function lancer() {
    if (lance || (!test && (exclu() || !accepte() || dejaRepondu()))) return; lance = true;
    module(function (M) { M.charger(function (d) { d = d.filter(function (e) { return e.lat != null; }); if (d.length >= 3) afficher(M, d); }); });
  }

  function afficher(M, dates) {
    if (document.getElementById('slp-consent')) return;
    var F = 'system-ui,-apple-system,Segoe UI,Roboto,sans-serif', racine = LANG === 'fr' ? '/' : '/' + LANG + '/';
    var btn = 'flex:1;min-height:46px;padding:11px 14px;border-radius:10px;border:1px solid rgba(247,245,240,.35);background:#0C0A14;color:#F7F5F0;font:600 14px ' + F + ';cursor:pointer';
    var box = el('div', 'position:fixed;left:12px;right:12px;bottom:12px;max-width:560px;max-height:80vh;overflow:auto;margin:0 auto;z-index:99980;background:#17142A;color:#F7F5F0;border:1px solid rgba(247,245,240,.18);border-radius:14px;padding:16px;box-shadow:0 10px 40px rgba(0,0,0,.5);font:14px/1.5 ' + F);
    box.id = 'slp-carte'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', T.t);
    var titre = el('strong', 'display:block;margin-bottom:4px;font-size:16px', T.t), txt = el('p', 'margin:0 0 12px', T.p + ' ');
    titre.setAttribute('aria-live', 'polite');
    var plus = el('a', 'color:#FBC608;text-decoration:underline', T.more); plus.href = racine + 'mentions-legales'; txt.appendChild(plus);
    var rang = el('div', 'display:flex;gap:10px'), non = el('button', btn, T.no), oui = el('button', btn, T.yes);
    non.type = oui.type = 'button'; rang.appendChild(non); rang.appendChild(oui);
    box.appendChild(titre); box.appendChild(txt); box.appendChild(rang); document.body.appendChild(box);
    compter('vue');
    function fermer() { box.remove(); }
    non.onclick = function () { retenir(); compter('non'); fermer(); };
    oui.onclick = function () {
      retenir(); compter('oui'); oui.disabled = non.disabled = true; oui.textContent = T.wait;
      navigator.geolocation.getCurrentPosition(resultat, function (e) { compter(e.code === 1 ? 'refus' : 'erreur'); fin(e.code === 1 ? T.refus : T.err); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
    };
    function fin(message) {
      if (message) { txt.textContent = message; } else txt.remove();
      rang.innerHTML = ''; var x = el('button', btn, T.close), a = el('a', btn + ';display:flex;align-items:center;justify-content:center;text-align:center;text-decoration:none;box-sizing:border-box', T.tout);
      x.type = 'button'; x.onclick = fermer; a.href = racine + 'agenda'; rang.appendChild(x); rang.appendChild(a);
    }
    function resultat(pos) {
      compter('accord');
      var la = pos.coords.latitude, lo = pos.coords.longitude;
      titre.textContent = T.ok;
      dates.map(function (e) { return { e: e, d: M.km(la, lo, e.lat, e.lon) }; }).sort(function (x, y) { return x.d - y.d; }).slice(0, 3).forEach(function (r) {
        var a = el('a', 'display:block;margin:10px 0 0;padding:11px 13px;border:1px solid rgba(247,245,240,.18);border-radius:10px;color:#F7F5F0;text-decoration:none'); a.href = racine + 'agenda#date-' + Number(r.e.id);
        a.appendChild(el('b', 'display:block', M.nom(r.e)));
        a.appendChild(el('span', 'display:block;color:#C9C5D6', M.jour(r.e) + (r.e.venue_city ? ', ' + r.e.venue_city : '')));
        a.appendChild(el('span', 'display:block;color:#FBC608;font-weight:600', M.distance(r.d)));
        box.insertBefore(a, rang);
      });
      rang.style.marginTop = '14px'; fin();
      M.commune(la, lo, function (c) { titre.textContent = T.ok + ' ' + T.de + ' ' + c; });
    }
  }

  // Juste après le « oui » au bandeau ; pour ceux qui l'avaient déjà donné, quelques secondes après l'ouverture de la page.
  window.addEventListener('slp:consentement', function () { setTimeout(lancer, 500); });
  function plusTard() { setTimeout(lancer, test ? 300 : 4000); }
  if (document.readyState === 'complete') plusTard(); else window.addEventListener('load', plusTard);
})();

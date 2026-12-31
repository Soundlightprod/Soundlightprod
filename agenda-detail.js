/* Page Agenda : fenêtre de détail d'une date (affiche, lieu, horaire, billetterie ou entrée gratuite).
   Utilisée par agenda.html dans les 4 langues. AgendaDetail.init(dates, { nom, titre, page }). */
(function () {
  var LANG = (document.documentElement.lang || 'fr').slice(0, 2);
  var TXT = {
    fr: { loc: 'fr-FR', date: 'Date', heure: 'Horaire', duree: 'Durée', lieu: 'Lieu', tarif: 'Tarif', book: 'Réserver mes places', free: 'Entrée gratuite', soon: 'Infos et réservations à venir', open: 'Ouverture de la billetterie', page: 'Découvrir le spectacle', close: 'Fermer', plan: 'Voir sur le plan', poster: 'Affiche', to: 'au', tab: 'nouvel onglet' },
    en: { loc: 'en-GB', date: 'Date', heure: 'Time', duree: 'Duration', lieu: 'Venue', tarif: 'Price', book: 'Book tickets', free: 'Free entry', soon: 'Details and booking coming soon', open: 'Booking opens', page: 'Discover the show', close: 'Close', plan: 'View on map', poster: 'Poster', to: 'to', tab: 'new tab' },
    es: { loc: 'es-ES', date: 'Fecha', heure: 'Hora', duree: 'Duración', lieu: 'Lugar', tarif: 'Precio', book: 'Reservar entradas', free: 'Entrada gratuita', soon: 'Información y reservas próximamente', open: 'Apertura de la taquilla:', page: 'Descubrir el espectáculo', close: 'Cerrar', plan: 'Ver en el mapa', poster: 'Cartel', to: 'al', tab: 'nueva pestaña' },
    it: { loc: 'it-IT', date: 'Data', heure: 'Orario', duree: 'Durata', lieu: 'Luogo', tarif: 'Prezzo', book: 'Prenota i biglietti', free: 'Ingresso gratuito', soon: 'Info e prenotazioni in arrivo', open: 'Apertura della biglietteria:', page: 'Scopri lo spettacolo', close: 'Chiudi', plan: 'Vedi sulla mappa', poster: 'Locandina', to: 'al', tab: 'nuova scheda' }
  };
  var T = TXT[LANG] || TXT.fr;

  var css = document.createElement('style');
  css.textContent =
    'a.event-card{cursor:pointer}' +
    '.agd{border:1px solid rgba(255,255,255,.14);border-radius:20px;padding:0;margin:auto;width:min(920px,calc(100vw - 32px));max-height:calc(100dvh - 32px);background:var(--ink-2,#17132a);color:var(--paper,#f8f7f2);overflow:auto;box-shadow:0 30px 90px rgba(0,0,0,.6)}' +
    '.agd::backdrop{background:rgba(5,4,12,.82)}' +
    '.agd-in{display:grid;grid-template-columns:1fr}' +
    '.agd.has-poster .agd-in{grid-template-columns:minmax(0,340px) minmax(0,1fr)}' +
    '.agd-poster{display:block;background:rgba(0,0,0,.35);padding:22px}' +
    '.agd-poster img{display:block;width:100%;height:auto;border-radius:12px}' +
    '.agd-body{padding:34px 34px 32px}' +
    '.agd-artist{font-family:"DM Mono",monospace;font-size:.78rem;letter-spacing:.1em;text-transform:uppercase;color:var(--gold,#fbc608);margin:0 44px 8px 0}' +
    '.agd h2{font-size:clamp(1.5rem,3.4vw,2.1rem);margin:0 44px 22px 0}' +
    '.agd dl{display:grid;grid-template-columns:auto 1fr;gap:12px 20px;margin:0 0 26px}' +
    '.agd dt{color:var(--muted,#a8a3b8);font-size:.88rem;padding-top:2px}.agd dd{margin:0}' +
    '.agd dd a{color:inherit;font-size:.88rem;text-underline-offset:3px}' +
    '.agd-cta{display:flex;flex-wrap:wrap;gap:14px 20px;align-items:center}' +
    '.agd-book{display:inline-block;background:linear-gradient(90deg,#ff0953,#fc8024,#fbc608);color:#0c0a14;font-weight:700;text-decoration:none;padding:13px 24px;border-radius:999px}' +
    '.agd-free{display:inline-block;border:1px solid #4ade80;color:#86efac;font-weight:700;padding:11px 22px;border-radius:999px}' +
    '.agd-soon{display:inline-block;border:1px solid rgba(251,198,8,.55);color:#fbd75a;font-weight:600;padding:11px 22px;border-radius:999px}' +
    '.agd-page{color:var(--paper,#f8f7f2);font-weight:600;text-underline-offset:4px}' +
    '.agd-close{display:block;position:sticky;top:14px;margin:14px 14px -58px auto;width:44px;height:44px;border-radius:50%;border:1px solid rgba(255,255,255,.2);background:#0c0a14;color:#fff;font-size:1.4rem;line-height:1;cursor:pointer;z-index:2}' +
    '.agd a:focus-visible,.agd button:focus-visible{outline:2px solid #fbc608;outline-offset:3px}' +
    '@media(max-width:720px){.agd.has-poster .agd-in{grid-template-columns:1fr}.agd-poster{padding:18px 18px 0}.agd-poster img{width:auto;max-width:100%;max-height:52vh;margin:0 auto}.agd-body{padding:26px 22px}.agd-poster+.agd-body .agd-artist,.agd-poster+.agd-body h2{margin-right:0}}';
  document.head.appendChild(css);

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function jour(iso) { var s = new Date(iso + 'T12:00:00').toLocaleDateString(T.loc, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); return s.charAt(0).toUpperCase() + s.slice(1); }
  function gratuit(p) { return /gratuit|entr[ée]e libre|free entry|^\s*0([.,]0+)?\s*(€|euros?)?\s*$/i.test(p || '') && !/\d/.test(String(p).replace(/^\s*0([.,]0+)?/, '')); }

  // « début janvier 2027 » est saisi en français dans l'admin : traduit ici pour les autres langues
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var QUAND = { en: { d: 'in early', m: 'in mid-', f: 'in late', '': 'in' }, es: { d: 'principios de', m: 'mediados de', f: 'finales de', '': '' }, it: { d: 'inizio', m: 'metà', f: 'fine', '': '' } };
  function ouverture(txt) {
    var m = String(txt).trim().toLowerCase().match(/^(?:en\s+)?(?:(début|mi|fin)[\s-]+)?([a-zéû]+)\s+(\d{4})$/);
    var i = m ? MOIS.indexOf(m[2]) : -1;
    if (LANG === 'fr' || i < 0 || !QUAND[LANG]) return T.open + ' ' + txt;
    var mois = new Date(2027, i, 15).toLocaleDateString(T.loc, { month: 'long' });
    var q = QUAND[LANG][m[1] ? m[1].charAt(0) : ''];
    return (T.open + ' ' + q + (/-$/.test(q) ? '' : ' ') + mois + (LANG === 'es' ? ' de ' : ' ') + m[3]).replace(/\s+/g, ' ');
  }

  var dlg, dates = [], opt = {}, origin = null;
  function creer() {
    dlg = document.createElement('dialog');
    dlg.className = 'agd';
    dlg.setAttribute('aria-labelledby', 'agdTitre');
    document.body.appendChild(dlg);
    dlg.addEventListener('click', function (e) { if (e.target === dlg || e.target.closest('.agd-close')) dlg.close(); });
    dlg.addEventListener('close', function () {
      document.documentElement.style.overflow = '';
      if (/^#date-/.test(location.hash)) history.replaceState(null, '', location.pathname + location.search);
      if (origin) origin.focus({ preventScroll: true });
    });
  }

  function ouvrir(id) {
    var e = dates.filter(function (d) { return String(d.id) === String(id); })[0];
    if (!e || !window.HTMLDialogElement) return false;
    if (!dlg) creer();
    var free = gratuit(e.ticket_price);
    var lien = /^https?:\/\//i.test(e.ticket_url || '') ? e.ticket_url : '';
    var quand = jour(e.event_date) + (e.event_end_date && e.event_end_date !== e.event_date ? ' ' + T.to + ' ' + jour(e.event_end_date).toLowerCase() : '');
    var ville = [e.venue_postal_code, e.venue_city].filter(Boolean).join(' ');
    var lignes = [e.venue_name, e.venue_address, ville].filter(Boolean).map(esc);
    var plan = (e.venue_address || e.venue_name) && e.venue_city
      ? '<br><a href="https://www.google.com/maps/search/?api=1&amp;query=' + encodeURIComponent([e.venue_address ? '' : e.venue_name, e.venue_address, ville].filter(Boolean).join(', ')) + '" target="_blank" rel="noopener">' + T.plan + '</a>' : '';
    var infos = [[T.date, esc(quand)], [T.heure, esc(e.event_time)], [T.duree, esc(e.duration)], [T.lieu, lignes.length ? lignes.join('<br>') + plan : ''], [T.tarif, free ? '' : esc(e.ticket_price)]]
      .filter(function (l) { return l[1]; }).map(function (l) { return '<dt>' + l[0] + '</dt><dd>' + l[1] + '</dd>'; }).join('');
    // Ni lien ni gratuité, et tarif ou salle pas encore connus : on l'annonce clairement
    var prive = /^[ée]v[ée]nement priv[ée]/i.test(e.text || ''); // pas de réservation à annoncer
    var bientot = !prive && !free && !lien && !(e.ticket_price && e.venue_name);
    var page = opt.page(e);
    dlg.classList.toggle('has-poster', !!e.photo_url);
    dlg.innerHTML = '<button type="button" class="agd-close" aria-label="' + T.close + '">×</button><div class="agd-in">' +
      (e.photo_url ? '<div class="agd-poster"><img src="' + esc(e.photo_url) + '" alt="' + esc(T.poster + ' : ' + opt.nom(e) + ', ' + opt.titre(e)) + '"></div>' : '') +
      '<div class="agd-body"><p class="agd-artist">' + esc(opt.nom(e)) + '</p><h2 id="agdTitre">' + esc(opt.titre(e)) + '</h2><dl>' + infos + '</dl><div class="agd-cta">' +
      (free ? '<span class="agd-free">' + T.free + '</span>' : e.ticket_open ? '<span class="agd-soon">' + esc(ouverture(e.ticket_open)) + '</span>' : lien ? '<a class="agd-book" href="' + esc(lien) + '" target="_blank" rel="noopener" aria-label="' + T.book + ' (' + T.tab + ')">' + T.book + '</a>' : bientot ? '<span class="agd-soon">' + T.soon + '</span>' : '') +
      (page ? '<a class="agd-page" href="' + esc(page) + '">' + T.page + '</a>' : '') + '</div></div></div>';
    document.documentElement.style.overflow = 'hidden';
    if (!dlg.open) dlg.showModal();
    dlg.scrollTop = 0;
    return true;
  }

  window.AgendaDetail = {
    init: function (liste, options) {
      dates = liste; opt = options;
      if (window.AgendaAutour) window.AgendaAutour(liste);
      document.getElementById('event-list').addEventListener('click', function (ev) {
        var c = ev.target.closest('.event-card[data-id]');
        if (!c || ev.metaKey || ev.ctrlKey) return;
        origin = c;
        if (ouvrir(c.dataset.id)) { ev.preventDefault(); history.replaceState(null, '', '#date-' + c.dataset.id); }
      });
      var h = location.hash.match(/^#date-(\d+)$/); // lien direct vers une date
      if (h) ouvrir(h[1]);
    }
  };
})();

/* « Concerts autour de moi » : sur téléphone et tablette, trie les dates par distance. Le calcul se fait dans le navigateur ;
   le serveur ne reçoit qu'une position arrondie à ~1 km, pour trouver la commune, et ne la conserve pas. */
(function () {
  var TXT = {
    fr: { btn: 'Concerts autour de moi', note: 'Votre position sert à trier les dates. Seul le nom de votre commune est compté dans nos statistiques de visite, jamais votre position exacte.', leg: 'En savoir plus', wait: 'Recherche de votre position…', ok: 'Du plus proche au plus loin', de: 'depuis', back: 'Revenir à l’ordre des dates', no: 'Position non partagée. Les concerts restent classés par date.', err: 'Position introuvable pour le moment. Les concerts restent classés par date.', km: 'à environ {n} km', near: 'à moins de 5 km' },
    en: { btn: 'Concerts near me', note: 'Your location is used to sort the dates. Only the name of your town is counted in our visit statistics, never your exact location.', leg: 'Find out more', wait: 'Finding your location…', ok: 'Nearest first', de: 'from', back: 'Back to date order', no: 'Location not shared. Concerts stay in date order.', err: 'Location unavailable right now. Concerts stay in date order.', km: 'about {n} km away', near: 'less than 5 km away' },
    es: { btn: 'Conciertos cerca de mí', note: 'Su ubicación sirve para ordenar las fechas. Solo se cuenta el nombre de su municipio en nuestras estadísticas de visitas, nunca su ubicación exacta.', leg: 'Más información', wait: 'Buscando su ubicación…', ok: 'Del más cercano al más lejano', de: 'desde', back: 'Volver al orden por fecha', no: 'Ubicación no compartida. Los conciertos siguen ordenados por fecha.', err: 'Ubicación no disponible por el momento. Los conciertos siguen ordenados por fecha.', km: 'a unos {n} km', near: 'a menos de 5 km' },
    it: { btn: 'Concerti vicino a me', note: 'La tua posizione serve a ordinare le date. Solo il nome del tuo comune viene contato nelle nostre statistiche di visita, mai la posizione esatta.', leg: 'Maggiori informazioni', wait: 'Ricerca della tua posizione…', ok: 'Dal più vicino al più lontano', de: 'da', back: 'Torna all’ordine per data', no: 'Posizione non condivisa. I concerti restano in ordine di data.', err: 'Posizione non disponibile al momento. I concerti restano in ordine di data.', km: 'a circa {n} km', near: 'a meno di 5 km' }
  };
  var T = TXT[(document.documentElement.lang || 'fr').slice(0, 2)] || TXT.fr;
  function km(a, b, c, d) { var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }
  // Pas de statistiques si le visiteur a refusé la mesure d'audience ou si l'appareil est exclu
  function statsOk() { try { if (localStorage.getItem('slp_admin_token') || localStorage.getItem('slp_notrack')) return false; var c = JSON.parse(localStorage.getItem('slp_consent') || 'null'); return !(c && c.v === 'no'); } catch (e) { return false; } }

  window.AgendaAutour = function (dates) {
    var liste = document.getElementById('event-list');
    if (!liste || !navigator.geolocation || !window.matchMedia('(pointer: coarse)').matches) return;
    if (dates.filter(function (d) { return d.lat != null; }).length < 2) return;
    var css = document.createElement('style');
    css.textContent = '.agp{margin:0 0 22px}.agp button{font:inherit;cursor:pointer;min-height:46px}' +
      '.agp-go{background:linear-gradient(90deg,#ff0953,#fc8024,#fbc608);color:#0c0a14;font-weight:700;border:0;border-radius:999px;padding:12px 24px}.agp-go[disabled]{opacity:.6}' +
      '.agp-back{background:none;border:0;color:var(--paper,#f8f7f2);text-decoration:underline;text-underline-offset:4px;padding:0}' +
      '.agp p{color:var(--muted,#a9a4bc);font-size:.84rem;margin-top:10px;max-width:60ch}.agp p a{color:inherit}.agp .agp-etat{color:var(--paper,#f8f7f2);font-size:1rem;margin:0 0 4px}' +
      '.agp button:focus-visible{outline:2px solid #fbc608;outline-offset:3px}.event-km{color:#fbc608!important;font-size:.86rem!important;font-weight:600;margin-top:4px}';
    document.head.appendChild(css);
    var box = document.createElement('div'), ordre = [].slice.call(liste.querySelectorAll('.event-card[data-id]'));
    box.className = 'agp'; box.setAttribute('aria-live', 'polite'); liste.parentNode.insertBefore(box, liste);

    function depart(msg) {
      box.innerHTML = (msg ? '<p class="agp-etat"></p>' : '') + '<button type="button" class="agp-go"></button><p></p>';
      if (msg) box.querySelector('.agp-etat').textContent = msg;
      box.querySelector('button').textContent = T.btn;
      var p = box.lastChild, a = document.createElement('a'); p.textContent = T.note + ' '; a.href = 'mentions-legales'; a.textContent = T.leg; p.appendChild(a);
      box.querySelector('button').onclick = chercher;
    }
    function remettre() { ordre.forEach(function (c) { var k = c.querySelector('.event-km'); if (k) k.remove(); liste.appendChild(c); }); }
    function chercher() {
      var b = box.querySelector('button'); b.disabled = true; b.textContent = T.wait;
      navigator.geolocation.getCurrentPosition(trier, function (e) { depart(e.code === 1 ? T.no : T.err); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
    }
    function trier(pos) {
      var la = pos.coords.latitude, lo = pos.coords.longitude, dist = {};
      dates.forEach(function (d) { if (d.lat != null) dist[d.id] = km(la, lo, d.lat, d.lon); });
      remettre();
      ordre.slice().sort(function (x, y) { var p = dist[x.dataset.id], q = dist[y.dataset.id]; return (p == null ? 1e9 : p) - (q == null ? 1e9 : q); }).forEach(function (c) {
        var d = dist[c.dataset.id]; liste.appendChild(c); if (d == null) return;
        var k = document.createElement('p'); k.className = 'event-km'; k.textContent = d < 5 ? T.near : T.km.replace('{n}', d < 100 ? Math.round(d / 5) * 5 : Math.round(d / 10) * 10);
        c.querySelector('.event-body').appendChild(k);
      });
      box.innerHTML = '<p class="agp-etat"></p><button type="button" class="agp-back"></button>';
      var etat = box.querySelector('.agp-etat'); etat.textContent = T.ok;
      box.querySelector('button').textContent = T.back; box.querySelector('button').onclick = function () { remettre(); depart(); };
      var sid = null; try { sid = sessionStorage.getItem('slp_visit_sid'); } catch (e) {}
      fetch('/api/autour', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat: Math.round(la * 100) / 100, lon: Math.round(lo * 100) / 100, session_id: sid, stats: statsOk() }) })
        .then(function (r) { return r.json(); }).then(function (r) { if (r && r.commune) etat.textContent = T.ok + ' ' + T.de + ' ' + r.commune; }).catch(function () {});
    }
    depart();
  };
})();

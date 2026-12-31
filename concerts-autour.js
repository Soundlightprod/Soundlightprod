/* « Concerts autour de moi » (Agenda, fiches des spectacles, accueil) : sur téléphone et tablette, trie les dates par distance. Le calcul se fait dans le navigateur ;
   le serveur ne reçoit qu'une position arrondie à ~1 km, pour trouver la commune, et ne la conserve pas. */
(function () {
  var TXT = {
    fr: { btn: 'Concerts autour de moi', note: 'Votre position sert à trier les dates. Seul le nom de votre commune est compté dans nos statistiques de visite, jamais votre position exacte.', leg: 'En savoir plus', wait: 'Recherche de votre position…', ok: 'Du plus proche au plus loin', de: 'depuis', back: 'Revenir à l’ordre des dates', no: 'Position non partagée. Les concerts restent classés par date.', err: 'Position introuvable pour le moment. Les concerts restent classés par date.', km: 'à environ {n} km', near: 'à moins de 5 km', titre: 'Nos concerts près de chez vous', tout: 'Voir tout l’agenda', hide: 'Masquer' },
    en: { btn: 'Concerts near me', note: 'Your location is used to sort the dates. Only the name of your town is counted in our visit statistics, never your exact location.', leg: 'Find out more', wait: 'Finding your location…', ok: 'Nearest first', de: 'from', back: 'Back to date order', no: 'Location not shared. Concerts stay in date order.', err: 'Location unavailable right now. Concerts stay in date order.', km: 'about {n} km away', near: 'less than 5 km away', titre: 'Our concerts near you', tout: 'See all dates', hide: 'Hide' },
    es: { btn: 'Conciertos cerca de mí', note: 'Su ubicación sirve para ordenar las fechas. Solo se cuenta el nombre de su municipio en nuestras estadísticas de visitas, nunca su ubicación exacta.', leg: 'Más información', wait: 'Buscando su ubicación…', ok: 'Del más cercano al más lejano', de: 'desde', back: 'Volver al orden por fecha', no: 'Ubicación no compartida. Los conciertos siguen ordenados por fecha.', err: 'Ubicación no disponible por el momento. Los conciertos siguen ordenados por fecha.', km: 'a unos {n} km', near: 'a menos de 5 km', titre: 'Nuestros conciertos cerca de usted', tout: 'Ver toda la agenda', hide: 'Ocultar' },
    it: { btn: 'Concerti vicino a me', note: 'La tua posizione serve a ordinare le date. Solo il nome del tuo comune viene contato nelle nostre statistiche di visita, mai la posizione esatta.', leg: 'Maggiori informazioni', wait: 'Ricerca della tua posizione…', ok: 'Dal più vicino al più lontano', de: 'da', back: 'Torna all’ordine per data', no: 'Posizione non condivisa. I concerti restano in ordine di data.', err: 'Posizione non disponibile al momento. I concerti restano in ordine di data.', km: 'a circa {n} km', near: 'a meno di 5 km', titre: 'I nostri concerti vicino a te', tout: 'Vedi tutta l’agenda', hide: 'Nascondi' }
  };
  var LANG = (document.documentElement.lang || 'fr').slice(0, 2), T = TXT[LANG] || TXT.fr;
  var LOC = { fr: 'fr-FR', en: 'en-GB', es: 'es-ES', it: 'it-IT' }[LANG] || 'fr-FR';
  var mobile = navigator.geolocation && window.matchMedia('(pointer: coarse)').matches;
  // Noms publics des spectacles : même liste que ARTIST_LABELS dans agenda.html
  var NOMS = { 'karaoke-live':'Karaoké live', 'show-disco':'Show 100 % disco', 'hip-hop-rnb-live':"Hip-Hop R'n'B Classics Live", 'boyband-legends':'Boyband Legends', 'supernova':'Supernova', 'tekila-the-band':'Tékila The Band', 'switch':'Switch', 'alchimie':'Alchimie', 'cache-candy':'Cache Candy', 'the-fine-allies':'The Fine Allies', 'noon-coverband':'NooN Coverband', 'panache':'Panache', 'bim-bam-boom':'Bim Bam Boom', 'clement-blouin':'Clément Blouin', 'voice-of-freedom':'Voice of Freedom', 'the-best-abba-tribute':'Tribute ABBA', 'calo2-0':'Tribute Calogero', 'tribute-matmatah':'Tribute Matmatah', 'tribute-celine-dion':'Tribute Céline Dion', 'tribute-kool-and-the-gang':'Tribute Kool & the Gang', 'tribute-bee-gees':'Tribute Bee Gees', 'tribute-phil-collins':'Tribute Phil Collins', 'tribute-balavoine':'Tribute Balavoine', 'tribute-barry-white':'Tribute Barry White', 'tribute-acdc':'Tribute AC/DC', 'tribute-goldman':'Tribute Jean-Jacques Goldman', 'tribute-police':'Tribute The Police', 'tribute-santana':'Tribute Santana', 'tribute-claude-francois':'Tribute Claude François', 'tribute-france-gall':'Tribute France Gall', 'animation':'Animation' };
  function km(a, b, c, d) { var r = Math.PI / 180, x = Math.sin((c - a) * r / 2), y = Math.sin((d - b) * r / 2); return 12742 * Math.asin(Math.sqrt(x * x + Math.cos(a * r) * Math.cos(c * r) * y * y)); }
  // Pas de statistiques si le visiteur a refusé la mesure d'audience ou si l'appareil est exclu
  function statsOk() { try { if (localStorage.getItem('slp_admin_token') || localStorage.getItem('slp_notrack')) return false; var c = JSON.parse(localStorage.getItem('slp_consent') || 'null'); return !(c && c.v === 'no'); } catch (e) { return false; } }

  function distance(d) { return d < 5 ? T.near : T.km.replace('{n}', d < 100 ? Math.round(d / 5) * 5 : Math.round(d / 10) * 10); }
  function nom(e) { return e.guest_name || NOMS[e.artist_slug] || e.artist_slug; }
  function jour(e) { return new Date(e.event_date + 'T12:00:00').toLocaleDateString(LOC, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); }
  // Envoie la position arrondie à ~1 km, reçoit le nom de la commune
  function commune(la, lo, suite) {
    var sid = null; try { sid = sessionStorage.getItem('slp_visit_sid'); } catch (e) {}
    fetch('/api/autour', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ lat: Math.round(la * 100) / 100, lon: Math.round(lo * 100) / 100, session_id: sid, stats: statsOk() }) })
      .then(function (r) { return r.json(); }).then(function (r) { if (r && r.commune) suite(r.commune); }).catch(function () {});
  }

  // o : { liste, cartes (sélecteur), id(carte), corps (sélecteur), min (dates situées nécessaires), max (cartes montrées après le tri) }
  function installer(dates, o) {
    var liste = o.liste;
    if (!liste || !mobile) return;
    if (dates.filter(function (d) { return d.lat != null; }).length < o.min) return;
    var css = document.createElement('style');
    css.textContent = '.agp{margin:0 0 22px}.agp button{font:inherit;cursor:pointer;min-height:46px}' +
      '.agp-go{background:linear-gradient(90deg,#ff0953,#fc8024,#fbc608);color:#0c0a14;font-weight:700;border:0;border-radius:999px;padding:12px 24px}.agp-go[disabled]{opacity:.6}' +
      '.agp-back{background:none;border:0;color:var(--paper,#f8f7f2);text-decoration:underline;text-underline-offset:4px;padding:0}' +
      '.agp p{color:var(--muted,#a9a4bc);font-size:.84rem;margin-top:10px;max-width:60ch}.agp p a{color:inherit}.agp .agp-etat{color:var(--paper,#f8f7f2);font-size:1rem;margin:0 0 4px}' +
      '.agp button:focus-visible{outline:2px solid #fbc608;outline-offset:3px}.event-km{color:#fbc608!important;font-size:.86rem!important;font-weight:600;margin-top:4px}';
    document.head.appendChild(css);
    var box = document.createElement('div'), ordre = [].slice.call(liste.querySelectorAll(o.cartes));
    box.className = 'agp'; box.setAttribute('aria-live', 'polite'); liste.parentNode.insertBefore(box, liste);

    function depart(msg) {
      box.innerHTML = (msg ? '<p class="agp-etat"></p>' : '') + '<button type="button" class="agp-go"></button><p></p>';
      if (msg) box.querySelector('.agp-etat').textContent = msg;
      box.querySelector('button').textContent = T.btn;
      var p = box.lastChild, a = document.createElement('a'); p.textContent = T.note + ' '; a.href = 'mentions-legales'; a.textContent = T.leg; p.appendChild(a);
      box.querySelector('button').onclick = chercher;
    }
    if (!ordre.length) return;
    function remettre() { if (o.max) liste.hidden = true; ordre.forEach(function (c) { var k = c.querySelector('.event-km'); if (k) k.remove(); c.hidden = false; liste.appendChild(c); }); }
    function chercher() {
      var b = box.querySelector('button'); b.disabled = true; b.textContent = T.wait;
      navigator.geolocation.getCurrentPosition(trier, function (e) { depart(e.code === 1 ? T.no : T.err); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 600000 });
    }
    function trier(pos) {
      var la = pos.coords.latitude, lo = pos.coords.longitude, dist = {};
      dates.forEach(function (d) { if (d.lat != null) dist[d.id] = km(la, lo, d.lat, d.lon); });
      remettre();
      ordre.slice().sort(function (x, y) { var p = dist[o.id(x)], q = dist[o.id(y)]; return (p == null ? 1e9 : p) - (q == null ? 1e9 : q); }).forEach(function (c, n) {
        var d = dist[o.id(c)]; liste.appendChild(c); c.hidden = !!o.max && (n >= o.max || d == null); if (d == null) return;
        var k = document.createElement('p'); k.className = 'event-km'; k.textContent = distance(d);
        ((o.corps && c.querySelector(o.corps)) || c).appendChild(k);
      });
      if (o.max) liste.hidden = false;
      box.innerHTML = '<p class="agp-etat"></p><button type="button" class="agp-back"></button>';
      var etat = box.querySelector('.agp-etat'); etat.textContent = T.ok;
      box.querySelector('button').textContent = o.max ? T.hide : T.back; box.querySelector('button').onclick = function () { remettre(); depart(); };
      commune(la, lo, function (c) { etat.textContent = T.ok + ' ' + T.de + ' ' + c; });
    }
    depart();
    return true;
  }

  // Page Agenda (appelé par agenda-detail.js)
  window.AgendaAutour = function (dates) {
    installer(dates, { liste: document.getElementById('event-list'), cartes: '.event-card[data-id]', id: function (c) { return c.dataset.id; }, corps: '.event-body', min: 2 });
  };

  if (!mobile) return;
  function idLien(c) { var m = /#date-(\d+)$/.exec(c.getAttribute('href') || ''); return m && m[1]; }
  function charger(suite) { fetch('/api/agenda-public').then(function (r) { return r.ok ? r.json() : []; }).then(function (d) { if (Array.isArray(d)) suite(d); }).catch(function () {}); }

  window.SLPConcerts = { km: km, distance: distance, nom: nom, jour: jour, commune: commune, charger: charger }; // pour carte-concerts.js

  // Fiches des spectacles : tri de la liste de dates déjà affichée, dès qu'elle est remplie
  var fiche = document.getElementById('actus-list');
  if (fiche) {
    var demarrer = function () {
      var ids = [].map.call(fiche.querySelectorAll('a.actu-item'), idLien).filter(Boolean);
      if (!ids.length) return false;
      charger(function (d) { installer(d.filter(function (e) { return ids.indexOf(String(e.id)) >= 0; }), { liste: fiche, cartes: 'a.actu-item', id: idLien, corps: '.actu-body', min: 1 }); });
      return true;
    };
    if (!demarrer()) { var mo = new MutationObserver(function () { if (demarrer()) mo.disconnect(); }); mo.observe(fiche, { childList: true }); }
  }

  // Accueil : les 3 dates les plus proches, affichées après l'accord du visiteur
  var zone = document.getElementById('concerts-proches');
  if (zone) charger(function (d) {
    var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
    zone.innerHTML = '<div class="pm-wrap"><h2 class="pm-h2" style="font-size:clamp(1.8rem,4vw,2.6rem);margin-bottom:18px">' + T.titre + '</h2><div class="acp" hidden>' + d.map(function (e) {
      return '<a class="acp-c" href="agenda#date-' + Number(e.id) + '"><b>' + esc(nom(e)) + '</b><span>' + esc(jour(e)) + '</span><span>' + esc([e.venue_name, e.venue_city].filter(Boolean).join(', ')) + '</span></a>';
    }).join('') + '</div><p class="acp-t"><a href="agenda">' + T.tout + '</a></p></div>';
    var css = document.createElement('style');
    css.textContent = '.acp{display:grid;gap:12px}.acp[hidden],.acp-c[hidden]{display:none}.acp-c{display:block;padding:16px 18px;border:1px solid rgba(255,255,255,.14);border-radius:16px;background:#17142a;color:#f8f7f2;text-decoration:none}.acp-c b,.acp-c span{display:block}.acp-c b{font-size:1.08rem;margin-bottom:4px}.acp-c span{color:#a9a4bc;font-size:.94rem}.acp-t{margin-top:16px}.acp-t a{color:#f8f7f2;text-underline-offset:4px}.acp-c:focus-visible,.acp-t a:focus-visible{outline:2px solid #fbc608;outline-offset:3px}';
    document.head.appendChild(css);
    if (installer(d, { liste: zone.querySelector('.acp'), cartes: '.acp-c', id: idLien, corps: null, min: 2, max: 3 })) zone.hidden = false;
  });
})();

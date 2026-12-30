/* Onglet « Communication » de l'admin SLP : publications, mails programmés et actions de la stratégie,
   partagés avec l'appli de communication. Chargé par admin.html (utilise la variable globale `token`). */
(function () {
  const APPLI = 'https://slp-social-planner.raspy-silence-d4c7.workers.dev/';
  const RES = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok' };
  const MARQUE = { soundlightprod: 'SLP', store: 'SLP Store', digital: 'SLP Digital', merlyn: 'Merlyn' };
  const STATUT = { draft: 'À valider', validated: 'Validée', scheduled: 'Programmée', published: 'Publiée', partial: 'Partie en partie', error: 'En erreur' };
  const ce = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dt = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const jour = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' });
  const quand = (d) => dt.format(new Date(d));
  let D = null;

  async function api(path, body) {
    const r = await fetch('/api/admin/communication' + path, { method: body ? 'POST' : 'GET', headers: Object.assign({ Authorization: 'Bearer ' + token }, body ? { 'Content-Type': 'application/json' } : {}), body: body && JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
    return j;
  }
  function reseaux(p) {
    return (p.reseaux || '').split(',').filter(Boolean).map((x) => { const [n, s] = x.split(':'); return (s === 'error' ? '⚠️ ' : s === 'published' ? '✓ ' : '') + (RES[n] || n); }).join(' · ');
  }
  function pub(p) {
    const alerte = p.erreur || p.statut === 'error' || p.statut === 'partial';
    return `<li class="com-l${alerte ? ' com-al' : ''}"><div class="com-q">${ce(quand(p.le))}</div><div class="com-c"><p>${/^video/.test(p.media || '') ? '🎬 ' : ''}${ce((p.texte || '').replace(/\s+/g, ' '))}${(p.texte || '').length >= 140 ? '…' : ''}</p><small>${ce(MARQUE[p.marque] || p.marque)} · ${ce(STATUT[p.statut] || p.statut)}${p.reseaux ? ' · ' + ce(reseaux(p)) : ''}</small>${p.erreur ? `<small class="com-err">${ce(p.erreur)}</small>` : ''}</div></li>`;
  }
  const bloc = (titre, corps, note) => `<section class="com-b"><h3>${titre}</h3>${note ? `<p class="com-n">${note}</p>` : ''}${corps}</section>`;
  const vide = (t) => `<p class="empty">${t}</p>`;

  function rendre() {
    const el = document.getElementById('tab-com'), s = D.strategie, m = D.mails;
    const actions = s ? s.priorites.map((p, i) => `<div class="com-p"><h4>${ce(p.titre)}</h4>${(p.actions || []).map((a, j) => { const k = `p${i}a${j}`; return `<label><input type="checkbox" data-cle="${k}"${s.fait[k] ? ' checked' : ''}><span>${ce(a)}</span></label>`; }).join('')}</div>`).join('') : '';
    el.innerHTML = `<style>
      #tab-com .com-h{display:flex;flex-wrap:wrap;gap:12px;align-items:center;justify-content:space-between;margin-bottom:20px}
      #tab-com .com-h p{margin:0;max-width:70ch;line-height:1.5}
      #tab-com .com-go{background:var(--amber);color:var(--ink);font-weight:700;padding:11px 18px;border-radius:10px;text-decoration:none;white-space:nowrap}
      #tab-com .com-g{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,360px),1fr));gap:28px}
      #tab-com .com-b h3{font-family:'Space Grotesk',sans-serif;margin:0 0 10px;font-size:1.1rem}
      #tab-com .com-n{color:var(--muted);font-size:.84rem;margin:0 0 10px}
      #tab-com ul{list-style:none;margin:0;padding:0}
      #tab-com .com-l{display:flex;gap:14px;padding:11px 0;border-bottom:1px solid var(--line)}
      #tab-com .com-q{flex:0 0 92px;color:var(--muted);font-size:.84rem}
      #tab-com .com-c{min-width:0;overflow-wrap:anywhere}
      #tab-com .com-c p{margin:0 0 3px;line-height:1.4;font-size:.92rem}
      #tab-com small{color:var(--muted);display:block;font-size:.8rem}
      #tab-com .com-err,#tab-com .com-al .com-q{color:var(--pink)}
      #tab-com .com-p{margin-bottom:16px}
      #tab-com .com-p h4{margin:0 0 6px;font-size:.95rem}
      #tab-com label{display:flex;gap:10px;align-items:flex-start;padding:7px 0;cursor:pointer;line-height:1.4;font-size:.92rem}
      #tab-com label input{width:20px;height:20px;flex:none;margin:0}
      #tab-com input:checked + span{color:var(--muted);text-decoration:line-through}
    </style>
    <div class="com-h"><p>${s ? ce(s.synthese) : 'Pas encore de stratégie enregistrée : lance-la dans l’appli.'}</p><a class="com-go" href="${APPLI}" target="_blank" rel="noopener">Ouvrir l’appli de communication</a></div>
    <div class="com-g">
      ${bloc('À faire', actions || vide('Les actions de la stratégie s’afficheront ici.'), s ? `Stratégie du ${ce(jour.format(new Date(s.maj.replace(' ', 'T') + 'Z')))}. Ce que tu coches ici l’est aussi dans l’appli.` : '')}
      <div style="display:grid;gap:28px;align-content:start">
      ${bloc('Publications à venir', D.venir.length ? '<ul>' + D.venir.map(pub).join('') + '</ul>' : vide('Aucune publication prévue.'))}
      ${bloc('Mails programmés', m && m.liste.length ? '<ul>' + m.liste.map((x) => `<li class="com-l"><div class="com-q">${ce(quand(x.le))}</div><div class="com-c"><p>${ce(x.objet || x.nom)}</p><small>${ce(x.nom)}</small></div></li>`).join('') + '</ul>' : vide(m ? 'Aucun mail programmé dans Brevo.' : 'Ouvre une fois l’onglet Stratégie de l’appli pour les afficher.'), m ? `Relevé dans Brevo le ${ce(quand(m.releve))}, à chaque ouverture de la stratégie dans l’appli.` : '')}
      </div>
      ${s && s.campagnes.length ? bloc('Campagnes proposées', '<ul>' + s.campagnes.map((c) => `<li class="com-l"><div class="com-q">dès le ${ce(jour.format(new Date(c.debut)))}</div><div class="com-c"><p>${ce(c.titre)}</p><small>${ce(c.message)}</small></div></li>`).join('') + '</ul>') : ''}
      ${bloc('Parties ces 14 derniers jours', D.parties.length ? '<ul>' + D.parties.map(pub).join('') + '</ul>' : vide('Rien de publié sur cette période.'))}
    </div>`;
    el.querySelectorAll('[data-cle]').forEach((c) => { c.onchange = async () => {
      c.disabled = true;
      try { s.fait = (await api('/fait', { id: s.id, cle: c.dataset.cle, v: c.checked })).fait; }
      catch (e) { c.checked = !c.checked; if (window.showToast) showToast(e.message); }
      c.disabled = false;
    }; });
  }
  window.comOpen = async function () {
    const el = document.getElementById('tab-com');
    if (!D) el.innerHTML = '<p class="empty">Chargement…</p>';
    try { D = await api(''); rendre(); } catch (e) { el.innerHTML = `<p class="empty">Impossible de charger la communication : ${ce(e.message)}</p>`; }
  };
})();

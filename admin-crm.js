/* Onglet « Prospects & clients » de l'admin SLP : une seule base, deux statuts, suivi des échanges et des devis, export Brevo.
   Chargé par admin.html après le script principal (utilise la variable globale `token`). */
(function () {
  const ETAPES = [['nouveau', 'Nouveau'], ['contacte', 'Contacté'], ['echange', 'Échange en cours'], ['proposition', 'Proposition envoyée'], ['devis', 'Devis envoyé'], ['negociation', 'Négociation']];
  const ETAPE_LBL = Object.fromEntries(ETAPES);
  const CATEGORIES = ['Mairie', 'Comité des fêtes', 'Association', 'Centre culturel', 'Entreprise', 'Particulier', 'Camping / hôtel', 'Artiste / groupe', 'Autre'];
  const TYPES_J = [['appel', '📞 Appel'], ['mail', '✉️ Mail'], ['whatsapp', '💬 WhatsApp'], ['rdv', '🤝 RDV'], ['note', '📝 Note']];
  const OFFRE_ST = [['brouillon', 'Prête à envoyer (pas encore envoyée)'], ['envoyee', 'Envoyée'], ['acceptee', 'Acceptée'], ['refusee', 'Refusée']];
  const DEVIS_ST = [['brouillon', 'Prêt à envoyer (pas encore envoyé)'], ['envoye', 'Envoyé'], ['accepte', 'Accepté'], ['refuse', 'Refusé']];

  let all = [], marque = 'slp', vue = 'prospect', filtreEtape = '', q = '', ready = false, cur = null;
  let stage = 'nouv', agOffres = [], agDevis = [], agMonth = '';
  // Une page par étape : chaque étape regroupe des catégories de la liste ; le contact passe d'une étape à l'autre quand tu avances
  const STAGES = [['nouv', '🆕 Nouvelles', ['nouv']], ['cours', '💬 Échange', ['cours']], ['prop', '📝 Proposition à faire / prête', ['oaf', 'opret']], ['propenv', '📨 Proposition envoyée', ['prop']],
    ['nego', '🔥 Négociation', ['nego']], ['oacc', '🤝 Offres acceptées', ['oacc']], ['devis', '📄 Devis', ['daf', 'dpret', 'devis']], ['signe', '✅ Offres confirmées', ['signe']], ['refus', '❌ Refusés / perdus', ['refus', 'perdu']], ['tous', "Vue d'ensemble", null]];
  const AG_STAGES = ['prop', 'propenv', 'nego', 'oacc', 'devis'];
  const $ = (id) => document.getElementById(id);
  const ce = (x) => String(x == null ? '' : x).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => new Date().toISOString().slice(0, 10);
  const plus7 = () => { const d = new Date(); d.setDate(d.getDate() + 7); return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(d); }; // relance par défaut : J+7
  const eur = (n) => (n || 0).toLocaleString('fr-FR', { maximumFractionDigits: 0 }) + ' €';
  const fmtD = (d) => (d ? d.slice(8, 10) + '/' + d.slice(5, 7) + '/' + d.slice(0, 4) : '');
  const fmtDT = (d) => (d ? fmtD(d.slice(0, 10)) + ' ' + d.slice(11, 16) : '');
  // heure de Paris au format « AAAA-MM-JJ HH:MM » ; les dates de saisie (cree_le) sont stockées en UTC
  const parisFmt = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
  const nowParis = () => parisFmt.format(new Date());
  const quand = (j) => j.date_echange || (j.cree_le ? parisFmt.format(new Date(j.cree_le.replace(' ', 'T') + 'Z')) : '');
  const plus = (t) => '+ ' + String(t).replace(/^\s*\+\s*/, '');
  const parDate = (list) => list.slice().sort((a, b) => quand(b).localeCompare(quand(a)) || b.id - a.id);
  const nomAff = (c) => c.organisation || [c.prenom, c.nom].filter(Boolean).join(' ') || c.email || c.telephone || 'Sans nom';
  const sousNom = (c) => (c.organisation ? [c.prenom, c.nom].filter(Boolean).join(' ') + (c.fonction ? ' (' + c.fonction + ')' : '') : '');

  async function api(path, opt) {
    opt = opt || {};
    const r = await fetch('/api/admin/crm' + path, { method: opt.method || 'GET', headers: Object.assign({ Authorization: 'Bearer ' + token }, opt.body ? { 'Content-Type': 'application/json' } : {}), body: opt.body ? JSON.stringify(opt.body) : undefined });
    if (opt.raw) return r;
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.error || 'Erreur ' + r.status); e.status = r.status; e.data = j; throw e; }
    return j;
  }

  function injectStyle() {
    const s = document.createElement('style');
    s.textContent = `
    #tab-crm .crm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0}
    #tab-crm .crm-kpi{background:var(--ink-2);border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}
    #tab-crm .crm-kpi b{font-family:'Space Grotesk',sans-serif;font-size:1.9rem;line-height:1.1;color:var(--paper)}
    #tab-crm .crm-kpi b small{font-size:.9rem;color:var(--amber)}
    #tab-crm .crm-kpi span{font-size:.95rem;color:var(--muted)}
    #tab-crm .crm-badge.money{font-size:.95rem;padding:4px 12px}
    #tab-crm .crm-stages .period-btn b{margin-left:4px;opacity:.85}
    #tab-crm .ag{background:var(--ink-2);border:1px solid var(--line);border-radius:14px;padding:12px;margin:8px 0 14px}
    #tab-crm .ag-h{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:8px}#tab-crm .ag-h b{font-family:'Space Grotesk',sans-serif;font-size:1.1rem;min-width:140px;text-align:center}
    #tab-crm .ag-leg{margin-left:auto;font-size:.8rem;color:var(--muted)}#tab-crm .ag-leg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin:0 4px 0 10px}
    #tab-crm .ag-g{display:grid;grid-template-columns:repeat(7,1fr);gap:4px}
    #tab-crm .ag-d{text-align:center;font-size:.78rem;color:var(--muted);padding:2px}
    #tab-crm .ag-c{min-height:68px;background:rgba(var(--tint),.03);border:1px solid var(--line);border-radius:8px;padding:3px;display:flex;flex-direction:column;gap:2px;overflow:hidden}
    #tab-crm .ag-c.off{background:none;border-color:transparent}#tab-crm .ag-c.now{border-color:var(--amber)}
    #tab-crm .ag-n{font-size:.72rem;color:var(--muted)}
    #tab-crm .ag-e{display:block;background:var(--c);color:#10131c;border-radius:5px;padding:1px 4px;font-size:.72rem;font-weight:700;line-height:1.15;text-decoration:none;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #tab-crm .ag-e small{display:block;font-weight:500;opacity:.85;overflow:hidden;text-overflow:ellipsis}
    #tab-crm .ag-more{font-size:.7rem;color:var(--muted)}
    @media (max-width:640px){#tab-crm .ag-c{min-height:54px}#tab-crm .ag-e small{display:none}}
    #tab-crm .crm-seg{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
    #tab-crm .crm-seg .period-btn.on,#tab-crm .crm-chip.on{background:var(--amber);color:#1b1300;border-color:var(--amber);font-weight:700}
    #tab-crm .crm-chip{background:var(--ink-2);border:1px solid var(--line);color:var(--muted);border-radius:100px;padding:5px 12px;font-size:.78rem;cursor:pointer}
    #tab-crm .crm-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}
    #tab-crm input,#tab-crm select,#tab-crm textarea,#crmModal input,#crmModal select,#crmModal textarea{background:var(--ink);border:1px solid var(--line);color:var(--paper);border-radius:10px;padding:10px 12px;font:inherit;font-size:16px;min-width:0}
    #tab-crm .crm-list{display:flex;flex-direction:column;gap:6px}
    #tab-crm .crm-row{display:grid;grid-template-columns:minmax(190px,1.5fr) minmax(130px,.8fr) minmax(200px,1.6fr) minmax(120px,.7fr) auto;gap:14px;align-items:center;background:var(--ink-2);border:1px solid var(--line);border-radius:12px;padding:12px 16px;cursor:pointer}
    #tab-crm .crm-row:hover{border-color:var(--amber)}
    #tab-crm .crm-row.head{background:none;border:0;cursor:default;padding:2px 16px;font-size:.78rem;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
    #tab-crm .crm-row h4{margin:0 0 2px;font-size:1.05rem;font-family:'Space Grotesk',sans-serif}
    #tab-crm .c-last{display:flex;flex-direction:column;gap:2px;font-size:.95rem}
    #tab-crm .c-money{display:flex;flex-direction:column;gap:4px;align-items:flex-start}
    #tab-crm .c-acts{display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end}
    #tab-crm .c-acts a{background:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 12px;color:var(--paper);text-decoration:none;font-size:.88rem;white-space:nowrap}
    #tab-crm .c-acts a.main{background:var(--amber);color:#1b1300;font-weight:700;border-color:var(--amber)}
    @media(max-width:900px){#tab-crm .crm-row{grid-template-columns:1fr 1fr}#tab-crm .crm-row.head{display:none}#tab-crm .c-acts{grid-column:1/-1;justify-content:flex-start}}
    @media(max-width:560px){#tab-crm .crm-row{grid-template-columns:1fr}}

    #tab-crm .crm-card{background:var(--ink-2);border:1px solid var(--line);border-radius:14px;padding:12px 14px;cursor:pointer}
    #tab-crm .crm-card:active{transform:scale(.99)}
    #tab-crm .crm-card h4{margin:0 0 2px;font-size:1rem;font-family:'Space Grotesk',sans-serif}
    #tab-crm .crm-sub{color:var(--muted);font-size:.9rem}
    #tab-crm .crm-badge{display:inline-block;border-radius:100px;padding:3px 11px;font-size:.82rem;font-weight:700;background:rgba(139,92,246,.25);color:#d6c6ff;margin-right:4px}
    #tab-crm .crm-badge.client{background:rgba(47,155,255,.25);color:#b9dcff}
    #tab-crm .crm-row.nouv{background:linear-gradient(90deg,rgba(255,176,32,.22),rgba(255,176,32,.08));border-color:var(--amber);box-shadow:inset 4px 0 0 var(--amber)}
    #tab-crm .crm-row.nego{background:linear-gradient(90deg,rgba(255,122,26,.26),rgba(255,122,26,.08));border-color:#ff7a1a;box-shadow:inset 4px 0 0 #ff7a1a}
    #tab-crm .crm-badge.nego{background:#ff7a1a;color:#1f0d00}
    #tab-crm .crm-row.prop{background:linear-gradient(90deg,rgba(168,85,247,.24),rgba(168,85,247,.08));border-color:#a855f7;box-shadow:inset 4px 0 0 #a855f7}
    #tab-crm .crm-row.devis{background:linear-gradient(90deg,rgba(47,155,255,.26),rgba(47,155,255,.08));border-color:#2f9bff;box-shadow:inset 4px 0 0 #2f9bff}
    #tab-crm .crm-row.signe{background:linear-gradient(90deg,rgba(34,197,94,.26),rgba(34,197,94,.08));border-color:#22c55e;box-shadow:inset 4px 0 0 #22c55e}
    #tab-crm .crm-row.daf{background:linear-gradient(90deg,rgba(239,68,68,.30),rgba(239,68,68,.10));border-color:#ef4444;box-shadow:inset 4px 0 0 #ef4444}
    #tab-crm .crm-row.daf .c-nom h4,#tab-crm .crm-row.daf .vil{color:#ff6b6b}
    #tab-crm .crm-cat.oaf{border-color:#ef4444;color:#ff6b6b}
    #tab-crm .crm-cat.daf{border-color:#ef4444;color:#ff6b6b}
    #tab-crm .crm-badge.prop{background:#a855f7;color:#fff}
    #tab-crm .crm-badge.devis{background:#2f9bff;color:#04121f}
    #tab-crm .crm-badge.signe{background:#22c55e;color:#04180b}
    #tab-crm .crm-cat{display:flex;justify-content:space-between;align-items:center;margin:18px 0 8px;padding:9px 14px;border-radius:10px;font-family:'Space Grotesk',sans-serif;font-weight:700;font-size:1rem;cursor:pointer;user-select:none;background:var(--ink-2);border-left:6px solid var(--muted)}
    #tab-crm .crm-cat b{background:rgba(var(--tint),.14);border-radius:100px;padding:1px 11px;font-size:.9rem}
    #tab-crm .crm-cat.nouv{border-color:var(--amber);color:var(--amber)}
    #tab-crm .crm-cat.opret{border-color:#a855f7;color:#d8b4fe;border-style:dashed}
    #tab-crm .crm-cat.dpret{border-color:#2f9bff;color:#b9dcff;border-style:dashed}
    #tab-crm .crm-cat.prop{border-color:#a855f7;color:#d8b4fe}
    #tab-crm .crm-cat.devis{border-color:#2f9bff;color:#b9dcff}
    #tab-crm .crm-cat.nego{border-color:#ff7a1a;color:#ffb27a}
    #tab-crm .crm-cat.cours{border-color:#8b8aa0}
    #tab-crm .crm-cat.signe{border-color:#22c55e;color:#86efac}
    #tab-crm .crm-cat.oacc{border-color:#14b8a6;color:#99f6e4}
    #tab-crm .crm-cat.refus{border-color:#ff4d7d;color:#ffc2d3;border-style:dashed}
    #tab-crm .crm-cat.perdu{border-color:#ff4d7d;color:#ffc2d3}
    #tab-crm .crm-badge.nouv{background:var(--amber);color:#1b1300}
    #tab-crm .crm-badge.late{background:rgba(255,77,125,.3);color:#ffc2d3}
    #tab-crm .crm-badge.prio{background:rgba(255,178,56,.3);color:#ffe0a8}
    #tab-crm .crm-acts{display:flex;gap:6px;margin-top:8px}
    #tab-crm .crm-acts a{flex:1;text-align:center;background:var(--ink);border:1px solid var(--line);border-radius:10px;padding:8px 4px;color:var(--paper);text-decoration:none;font-size:.85rem}
    #crmModal{position:fixed;inset:0;background:rgba(0,0,0,.7);z-index:9999;display:none;align-items:flex-start;justify-content:center;overflow:auto;padding:16px}
    #crmModal .crm-box{background:var(--ink-2);border:1px solid var(--line);border-radius:16px;width:100%;max-width:min(1100px,96vw);padding:16px;margin:auto;color:var(--paper)}
    #tab-crm .crm-kpi.clk{cursor:pointer;transition:border-color .15s}
    #tab-crm .crm-kpi.clk:hover{border-color:var(--amber)}
    #tab-crm .crm-kpi.clk span::after{content:' ›';color:var(--amber)}
    #crmModal .kd-t{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:4px}
    #crmModal .kd-t h3{margin:0;font-size:1.2rem;font-family:'Space Grotesk',sans-serif}
    #crmModal .kd-s{margin:0 0 10px;color:var(--muted);font-size:.9rem}
    #crmModal .kd-r{display:grid;grid-template-columns:1.4fr 1.5fr 105px 150px;gap:10px;align-items:center;padding:10px 12px;border:1px solid var(--line);border-left:4px solid var(--c,#888);border-radius:10px;background:var(--ink);margin-bottom:6px;cursor:pointer}
    #crmModal .kd-r:hover{background:var(--ink-3,#1c1f2a)}
    #crmModal .kd-r b{color:var(--paper)}
    #crmModal .kd-r small{display:block;color:var(--muted);font-size:.82rem;margin-top:2px}
    #crmModal .kd-m{text-align:right;font-family:'Space Grotesk',sans-serif;font-weight:700;color:var(--paper)}
    #crmModal .kd-st{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.78rem;font-weight:700;color:#10131c;background:var(--c,#888)}
    #crmModal .kd-tot{display:flex;justify-content:space-between;padding:12px;border-top:2px solid var(--amber);margin-top:8px;font-family:'Space Grotesk',sans-serif;font-size:1.15rem;font-weight:700}
    #crmModal .kd-h{margin:14px 0 6px;color:var(--muted);font-size:.85rem;text-transform:uppercase;letter-spacing:.06em}
    #crmModal .kd-r.off{opacity:.6}
    @media (max-width:820px){#crmModal .kd-r{grid-template-columns:1fr 1fr}#crmModal .kd-m{text-align:left}}
    #crmModal .row{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:8px}
    #crmModal .row.one{grid-template-columns:1fr}
    #crmModal label{font-size:.74rem;color:var(--muted);display:block;margin-bottom:2px}
    #crmModal input,#crmModal select,#crmModal textarea{width:100%}
    #crmModal textarea{resize:vertical;line-height:1.45}
    #crmModal #jTxt{min-height:180px;font-size:1rem}
    #crmModal #cf_notes{min-height:120px}
    #crmModal .crm-doc{border:1.5px solid var(--dc);border-radius:14px;padding:14px 16px;margin-top:22px;background:linear-gradient(180deg,color-mix(in srgb,var(--dc) 10%,transparent),transparent)}
    #crmModal .crm-doc.offre{--dc:#a855f7}
    #crmModal .crm-doc.devis{--dc:#2f9bff}
    #crmModal .crm-doc h4{color:var(--dc);font-size:1.1rem;margin:0 0 4px}
    #crmModal .crm-doc .crm-sub{margin:0 0 10px}
    #crmModal .crm-doc .crm-new{margin:16px 0 8px;padding-top:10px;border-top:1px dashed var(--dc);font-weight:700;color:var(--dc);font-size:.9rem}
    #crmModal .j{border-left:3px solid var(--violet);padding:4px 10px;margin:6px 0;font-size:.88rem;white-space:pre-wrap}
    #crmModal .j small{color:var(--muted);display:block}
    #crmModal .crm-sec{margin-top:16px;border-top:1px solid var(--line);padding-top:12px}
    #crmModal .crm-sticky{position:sticky;bottom:-16px;margin:16px -16px -16px;padding:10px 16px calc(10px + env(safe-area-inset-bottom));background:var(--ink-2);border-top:1px solid var(--line);border-radius:0 0 16px 16px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
    #crmModal .crm-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin:8px 0}
    #crmModal .crm-sub{color:var(--muted);font-size:.8rem}
    #crmModal .crm-badge{display:inline-block;border-radius:100px;padding:2px 10px;font-size:.72rem;font-weight:700;background:rgba(139,92,246,.25);color:#d6c6ff;margin-right:4px}
    #crmModal .crm-badge.client{background:rgba(47,155,255,.25);color:#b9dcff}
    #crmModal .crm-files{margin:4px 0;display:flex;flex-direction:column;gap:3px}
    #crmModal .crm-file a{color:var(--blue);text-decoration:underline;padding:4px 0;display:inline-block}
    #crmViewer{position:fixed;inset:0;z-index:10000;background:#000;display:flex;flex-direction:column}
    #crmViewer .vbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:calc(8px + env(safe-area-inset-top)) 10px 8px;background:var(--ink-2);color:var(--paper);border-bottom:1px solid var(--line)}
    #crmViewer .vbar b{font-size:.85rem;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
    #crmViewer .vbar a.period-btn{text-decoration:none}
    #crmViewer iframe{flex:1;border:0;background:#fff;width:100%}
    @media(max-width:560px){#crmModal .row{grid-template-columns:1fr}#crmModal{padding:6px}}`;
    document.head.appendChild(s);
  }

  function build() {
    const t = $('tab-crm');
    t.innerHTML = `
      <h2>Prospects & clients</h2>
      <p class="vz-sub">Une seule base : tu suis chaque contact jusqu'au devis accepté, il devient alors client automatiquement. Export prêt à importer dans Brevo.</p>
      <div class="crm-seg" id="crmMarque"></div>
      <div id="crmStats" class="crm-kpis"></div>
      <div class="crm-seg crm-stages" id="crmStages"></div>
      <div id="crmAgenda"></div>
      <div class="crm-seg" id="crmSeg"></div>
      <div class="crm-bar">
        <input id="crmQ" type="search" placeholder="Rechercher (nom, ville, email, tel…)" style="flex:1 1 220px">
        <button class="period-btn" type="button" id="crmNew">＋ Nouveau</button>
        <button class="period-btn" type="button" id="crmImp">⬆ Importer</button>
        <button class="period-btn" type="button" id="crmExp">⬇ Export Brevo</button>
      </div>
      <div class="crm-seg" id="crmChips"></div>
      <div id="crmList" class="crm-list"></div>`;
    $('crmQ').addEventListener('input', (e) => { q = e.target.value.toLowerCase(); render(); });
    $('crmNew').onclick = () => openForm(null);
    $('crmImp').onclick = openImport;
    $('crmExp').onclick = openExport;
    const m = document.createElement('div');
    m.id = 'crmModal';
    m.addEventListener('mousedown', (e) => { if (e.target === m) closeModal(); });
    document.body.appendChild(m);
    injectStyle();
  }

  const replie = {};
  const isNouv = (c) => c.statut === 'prospect' && c.etape === 'nouveau';
  const isDaf = (c) => !!c.devis_a_faire && !c.pdf_devis_id && !c.devis_prets && c.statut !== 'perdu'; // devis déjà joint en PDF = envoyé, plus à faire
  const isOaf = (c) => !!c.offre_a_faire && !c.pdf_offre_id && !c.offres_pretes && c.statut !== 'perdu'; // proposition déjà jointe en PDF = envoyée, plus à faire
  const clsEtat = (c) => isDaf(c) || isOaf(c) ? ' daf' : isNouv(c) ? ' nouv' : c.statut === 'client' || (c.statut !== 'perdu' && c.offres_acceptees > 0) ? ' signe' : c.statut === 'prospect' && c.etape === 'devis' ? ' devis' : c.statut === 'prospect' && c.etape === 'negociation' ? ' nego' : c.statut === 'prospect' && c.etape === 'proposition' ? ' prop' : '';
  // État du dossier d'un client : le plus avancé entre ce qui est choisi dans la fiche et ce que montrent les devis et contrats
  const DOSSIER = [['confirmee', 'Offre confirmée', '✅'], ['devis', 'Devis envoyé', '📄'], ['contrat_envoye', 'Contrat envoyé', '📨'], ['contrat_signe', 'Contrat signé', '✅']];
  const rangReel = (c) => c.signes ? 3 : c.contrats_envoyes ? 2 : c.devis_en_cours ? 1 : c.offres_acceptees > 0 ? 0 : -1;
  const rangClient = (c) => Math.max(DOSSIER.findIndex((x) => x[0] === c.etape), rangReel(c));
  const etatClient = (c) => { const x = DOSSIER[rangClient(c)]; return x ? x[2] + ' ' + x[1] : '✅ Client'; };
  // Mêmes compteurs que la liste, calculés depuis une fiche ouverte
  const compteurs = (d) => { const nb = (l, st) => (l || []).filter((x) => x.statut === st).length; return { signes: nb(d.devis, 'accepte') + nb(d.contrats, 'signe'), contrats_envoyes: nb(d.contrats, 'envoye'), devis_en_cours: nb(d.devis, 'envoye'), offres_acceptees: nb(d.offres, 'acceptee') }; };
  const isMarque = (c) => (c.marque || 'slp') === marque;
  const catOf = (c) => isOaf(c) ? 'oaf' : isDaf(c) ? 'daf' : c.statut !== 'perdu' && c.statut !== 'client' && c.offres_pretes ? 'opret' : c.statut !== 'perdu' && c.statut !== 'client' && c.devis_prets ? 'dpret' : c.statut !== 'perdu' && c.statut !== 'client' && c.offres_acceptees > 0 ? 'oacc' : c.statut !== 'client' && c.refus_nb && !c.offres_en_cours && !c.devis_en_cours ? 'perdu' : c.statut === 'perdu' ? 'perdu' : c.statut === 'client' ? 'signe' : c.etape === 'nouveau' ? 'nouv' : c.etape === 'devis' ? 'devis' : c.etape === 'proposition' ? 'prop' : c.etape === 'negociation' ? 'nego' : 'cours';
  const stageCats = () => (STAGES.find((x) => x[0] === stage) || [])[2];
  function filtered() {
    return all.filter((c) => {
      if (!isMarque(c)) return false;
      if (stageCats()) {
        if (!stageCats().includes(catOf(c))) return false;
        if (q && ![c.organisation, c.prenom, c.nom, c.ville, c.email, c.telephone, c.code_postal, c.evenement, c.categorie, c.source].join(' ').toLowerCase().includes(q)) return false;
        return true;
      }
      if (vue === 'relance') { if (c.statut === 'perdu' || !c.date_relance || c.date_relance > today()) return false; }
      else if (vue !== 'tous' && !(vue === 'prospect' && c.statut === 'perdu') && c.statut !== vue) return false; // un contact perdu reste un prospect
      if (filtreEtape && c.etape !== filtreEtape) return false;
      if (q) {
        const hay = [c.organisation, c.prenom, c.nom, c.ville, c.email, c.telephone, c.code_postal, c.evenement, c.categorie, c.source].join(' ').toLowerCase();
        if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
      }
      return true;
    });
  }

  // ----- Étape suivante : un clic fait passer le contact à l'étape d'après -----
  const NEXT = { nouv: ['Contacté'], cours: ['Proposition à faire'], oaf: ['Proposition envoyée'], opret: ['Proposition envoyée'], prop: ['Négociation'], nego: ['Devis à faire'], oacc: ['Devis à faire'], daf: ['Devis envoyé'], dpret: ['Devis envoyé'], devis: ['Devis signé'], refus: ['Nouvelle proposition'], perdu: ['Nouvelle proposition'] };
  async function nextStep(c) {
    const cat = catOf(c);
    try {
      let msg = '';
      if (cat === 'nouv') await api('/contacts/' + c.id, { method: 'PUT', body: { etape: 'contacte' } });
      else if (cat === 'cours') await api('/contacts/' + c.id, { method: 'PUT', body: { offre_a_faire: 1 } });
      else if (cat === 'oaf') await api('/contacts/' + c.id, { method: 'PUT', body: { offre_a_faire: 0, etape: 'proposition' } });
      else if (cat === 'opret') { const d = await api('/contacts/' + c.id); for (const o of (d.offres || []).filter((x) => x.statut === 'brouillon')) await api('/offres/' + o.id, { method: 'PUT', body: { statut: 'envoyee' } }); }
      else if (cat === 'prop') await api('/contacts/' + c.id, { method: 'PUT', body: { etape: 'negociation' } });
      else if (cat === 'nego' || cat === 'oacc') await api('/contacts/' + c.id, { method: 'PUT', body: { devis_a_faire: 1 } });
      else if (cat === 'daf') await api('/contacts/' + c.id, { method: 'PUT', body: { devis_a_faire: 0, etape: 'devis' } });
      else if (cat === 'dpret') { const d = await api('/contacts/' + c.id); for (const v of (d.devis || []).filter((x) => x.statut === 'brouillon')) await api('/devis/' + v.id, { method: 'PUT', body: { statut: 'envoye' } }); }
      else if (cat === 'devis') {
        if (!confirm('Marquer le devis comme signé ? Le contact devient client et le spectacle est ajouté à l\'agenda principal de SLP.')) return;
        const d = await api('/contacts/' + c.id); const v = (d.devis || []).find((x) => x.statut === 'envoye');
        if (!v) { alert("Aucun devis « envoyé » sur cette fiche : ouvre la fiche pour l'enregistrer."); return; }
        const r = await api('/devis/' + v.id, { method: 'PUT', body: { statut: 'accepte' } });
        msg = r.agenda && r.agenda.ajoute ? "✅ Devis signé : ajouté à l'agenda SLP le " + fmtD(r.agenda.date) + (r.agenda.conflit ? ' (attention : date déjà occupée pour ce spectacle)' : '')
          : r.agenda && r.agenda.manque ? "Devis signé. Pour l'ajouter à l'agenda SLP, ouvre la fiche et renseigne le spectacle et la date sur le devis (ou la proposition)." : 'Devis signé.';
      } else if (cat === 'refus' || cat === 'perdu') await api('/contacts/' + c.id, { method: 'PUT', body: { statut: 'prospect', etape: 'echange', offre_a_faire: 1 } });
      await load(); if (msg) alert(msg);
    } catch (e) { alert(e.message); }
  }

  // ----- Agenda : les propositions et les devis en cours, à la date de l'événement (ils passent dans l'agenda principal une fois le devis signé) -----
  async function loadAgenda() {
    try { const [o, d] = await Promise.all([api('/offres-liste'), api('/devis-liste')]); agOffres = o.offres || []; agDevis = d.devis || []; agMonth = ''; renderAgenda(); } catch (e) { /* l'agenda est facultatif */ }
  }
  const MOIS_AG = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
  function agItems() {
    const ok = (x) => (x.marque || 'slp') === 'slp';
    const art = (x) => (typeof ARTIST_LABELS !== 'undefined' && ARTIST_LABELS[x.artiste]) || x.objet || '';
    const lieuOf = (x) => x.organisation || x.ville || [x.prenom, x.nom].filter(Boolean).join(' ') || 'Sans nom';
    const items = [];
    agOffres.filter(ok).filter((x) => x.statut === 'brouillon' || x.statut === 'envoyee').forEach((x) => items.push({ k: 'prop', c: '#a855f7', date: x.date_evenement || x.contact_date_evenement || '', lieu: lieuOf(x), sp: art(x), cid: x.contact_id, st: x.statut === 'brouillon' ? 'proposition à envoyer' : 'proposition envoyée' }));
    agOffres.filter(ok).filter((x) => x.statut === 'acceptee' && x.contact_statut !== 'client').forEach((x) => items.push({ k: 'oacc', c: '#14b8a6', date: x.date_evenement || x.contact_date_evenement || '', lieu: lieuOf(x), sp: art(x), cid: x.contact_id, st: 'proposition acceptée' }));
    agDevis.filter(ok).filter((x) => x.statut === 'brouillon' || x.statut === 'envoye').forEach((x) => items.push({ k: 'devis', c: '#2f9bff', date: x.date_evenement || x.contact_date_evenement || '', lieu: lieuOf(x), sp: art(x), cid: x.contact_id, st: x.statut === 'brouillon' ? 'devis à envoyer' : 'devis envoyé' }));
    agDevis.filter(ok).filter((x) => x.statut === 'accepte').forEach((x) => items.push({ k: 'signe', c: '#22c55e', date: x.date_evenement || x.contact_date_evenement || '', lieu: lieuOf(x), sp: art(x), cid: x.contact_id, st: x.agenda_actu_id ? 'signé : dans l\'agenda SLP' : 'signé' }));
    return items;
  }
  function renderAgenda() {
    const box = $('crmAgenda'); if (!box) return;
    if (!AG_STAGES.includes(stage)) { box.innerHTML = ''; return; }
    const items = agItems();
    const dated = items.filter((i) => i.date);
    if (!agMonth) { const fut = dated.map((i) => i.date).filter((d) => d >= today()).sort()[0]; agMonth = (fut || today()).slice(0, 7); }
    const [Y, M] = agMonth.split('-').map(Number);
    const first = new Date(Date.UTC(Y, M - 1, 1)), nb = new Date(Date.UTC(Y, M, 0)).getUTCDate(), lead = (first.getUTCDay() + 6) % 7;
    const byDay = {}; dated.filter((i) => i.date.slice(0, 7) === agMonth).forEach((i) => { (byDay[+i.date.slice(8, 10)] = byDay[+i.date.slice(8, 10)] || []).push(i); });
    let cells = '';
    for (let i = 0; i < lead; i++) cells += '<div class="ag-c off"></div>';
    for (let d = 1; d <= nb; d++) {
      const l = byDay[d] || [], iso = agMonth + '-' + String(d).padStart(2, '0');
      cells += `<div class="ag-c${iso === today() ? ' now' : ''}"><span class="ag-n">${d}</span>${l.slice(0, 3).map((i) => `<a href="#" class="ag-e" data-cid="${i.cid}" style="--c:${i.c}" title="${ce(i.lieu + ' · ' + i.sp + ' · ' + i.st)}">${ce(i.lieu)}<small>${ce(i.sp)}</small></a>`).join('')}${l.length > 3 ? `<span class="ag-more">+${l.length - 3}</span>` : ''}</div>`;
    }
    const sans = items.filter((i) => !i.date && i.k !== 'signe').length;
    box.innerHTML = `<div class="ag"><div class="ag-h"><button type="button" class="period-btn" data-ag="-1">◀</button><b>${MOIS_AG[M - 1]} ${Y}</b><button type="button" class="period-btn" data-ag="1">▶</button><button type="button" class="period-btn" data-ag="0">Aujourd'hui</button>
      <span class="ag-leg"><i style="background:#a855f7"></i>proposition <i style="background:#14b8a6"></i>acceptée <i style="background:#2f9bff"></i>devis <i style="background:#22c55e"></i>signé</span></div>
      <div class="ag-g">${['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'].map((x) => `<div class="ag-d">${x}</div>`).join('')}${cells}</div>
      <p class="vz-note">Propositions et devis placés à la date de l'événement. Quand le devis est signé, le spectacle passe dans l'agenda principal de SLP.${sans ? ` ${sans} sans date d'événement (à renseigner sur la fiche).` : ''}</p></div>`;
    box.querySelectorAll('[data-ag]').forEach((b) => (b.onclick = () => { const v = +b.dataset.ag; if (!v) agMonth = today().slice(0, 7); else { const dt = new Date(Date.UTC(Y, M - 1 + v, 1)); agMonth = dt.toISOString().slice(0, 7); } renderAgenda(); }));
    box.querySelectorAll('.ag-e').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); openDetail(+a.dataset.cid); }));
  }

  function render() {
    const pool = all.filter(isMarque);
    const nSlp = all.length - all.filter((c) => c.marque === 'digital').length, nDig = all.length - nSlp;
    $('crmMarque').innerHTML = [['slp', 'SLP Sound Light Prod', nSlp], ['digital', 'SLP Digital', nDig]].map(([k, l, c]) => `<button type="button" class="period-btn${marque === k ? ' on' : ''}" data-m="${k}">${l} (${c})</button>`).join('');
    $('crmMarque').querySelectorAll('button').forEach((b) => (b.onclick = () => { marque = b.dataset.m; vue = 'prospect'; filtreEtape = ''; render(); }));
    const n = (f) => pool.filter(f).length;
    const nLate = n((c) => c.statut !== 'perdu' && c.date_relance && c.date_relance <= today());
    const ca = pool.reduce((s, c) => s + (c.ca_accepte || 0), 0), enc = pool.reduce((s, c) => s + (c.devis_en_cours || 0), 0);
    const offEnc = pool.reduce((s, c) => s + (c.offres_en_cours || 0), 0), offOk = pool.reduce((s, c) => s + (c.offres_acceptees || 0), 0);
    const kpi = (v, l, k) => `<div class="crm-kpi${k ? ' clk' : ''}"${k ? ` data-kpi="${k}" role="button" tabindex="0"` : ''}><b>${v}</b><span>${l}</span></div>`;
    $('crmStats').innerHTML = kpi(n((c) => c.statut === 'prospect' || c.statut === 'perdu'), 'prospects', 'v-prospect') + kpi(n((c) => c.statut === 'client'), 'clients', 'v-client')
      + kpi(eur(offEnc) + ' <small>HT</small>', 'propositions en attente', 'offres') + kpi(eur(offOk) + ' <small>HT</small>', 'propositions acceptées', 'offres-ok')
      + kpi(eur(enc) + ' <small>HT</small>', 'contrats en attente', 'devis') + kpi(eur(ca) + ' <small>HT</small>', 'contrats reçus signés', 'acceptes');
    $('crmStats').querySelectorAll('[data-kpi]').forEach((el) => { const go = () => { const k = el.dataset.kpi; if (k.startsWith('v-')) { stage = 'tous'; vue = k.slice(2); filtreEtape = ''; render(); const l = $('crmSeg'); if (l && l.scrollIntoView) l.scrollIntoView({ behavior: 'smooth', block: 'start' }); } else openKpi(k); }; el.onclick = go; el.onkeydown = (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } }; });
    const segs = [['prospect', 'Prospects'], ['client', 'Clients'], ['relance', '⏰ À relancer (' + nLate + ')'], ['perdu', 'Perdus'], ['tous', 'Tous']];
    $('crmSeg').innerHTML = segs.map(([k, l]) => `<button type="button" class="period-btn${vue === k ? ' on' : ''}" data-v="${k}">${l}</button>`).join('');
    $('crmSeg').querySelectorAll('button').forEach((b) => (b.onclick = () => { vue = b.dataset.v; filtreEtape = ''; render(); }));
    $('crmChips').innerHTML = vue === 'prospect' ? `<span class="crm-chip${!filtreEtape ? ' on' : ''}" data-e="">Toutes étapes</span>` + ETAPES.map(([k, l]) => `<span class="crm-chip${filtreEtape === k ? ' on' : ''}" data-e="${k}">${l} (${n((c) => c.statut === 'prospect' && c.etape === k)})</span>`).join('') : '';
    $('crmChips').querySelectorAll('.crm-chip').forEach((b) => (b.onclick = () => { filtreEtape = b.dataset.e; render(); }));
    // onglets par étape : nombre de contacts dans chaque étape (hors recherche)
    $('crmStages').innerHTML = STAGES.map(([k, l, cats]) => `<button type="button" class="period-btn${stage === k ? ' on' : ''}" data-stg="${k}">${l}${cats ? ' <b>' + n((c) => cats.includes(catOf(c))) + '</b>' : ''}</button>`).join('');
    $('crmStages').querySelectorAll('button').forEach((b) => (b.onclick = () => { stage = b.dataset.stg; render(); }));
    const enEtape = !!stageCats();
    $('crmSeg').style.display = enEtape ? 'none' : ''; $('crmChips').style.display = enEtape ? 'none' : '';
    renderAgenda();
    const last = (c) => { if (!c._dern) { try { c._dern = c.dernier ? JSON.parse(c.dernier) : 0; } catch (e) { c._dern = 0; } } return c._dern; };
    // date du tout premier contact : le plus ancien entre l'arrivée de la fiche (UTC → Paris) et le premier échange noté
    const origine = (c) => { const cr = c.cree_le ? parisFmt.format(new Date(c.cree_le.replace(' ', 'T') + 'Z')) : ''; const pe = c.premier_echange || ''; return (pe && (!cr || pe < cr) ? pe : cr) || ''; };
    const lastQ = (c) => { const d = last(c); return d ? quand({ date_echange: d.e, cree_le: d.c }) : ''; };
    const rows = filtered().sort((a, b) => {
      const ra = isOaf(a) ? 2 : isDaf(a) ? 1 : 0, rb = isOaf(b) ? 2 : isDaf(b) ? 1 : 0;
      if (ra !== rb) return rb - ra; // « Devis à faire » toujours en tête
      if (vue === 'relance') return (a.date_relance || '').localeCompare(b.date_relance || '');
      // nouvelles demandes en tête (la plus récente d'abord), puis les autres par dernier contact (le plus ancien d'abord)
      const na = isNouv(a), nb = isNouv(b);
      if (na !== nb) return na ? -1 : 1;
      if (na) return b.id - a.id;
      return lastQ(a).localeCompare(lastQ(b)) || a.id - b.id; // dernier contact : du plus ancien au plus récent
    });
    const TL = (t) => (TYPES_J.find((x) => x[0] === t) || [0, t])[1];
    const offLines = (c) => { let l = []; try { l = c.offres_json ? JSON.parse(c.offres_json) : []; } catch (e) { l = []; }
      return l.filter((o) => o.s !== 'refusee').map((o) => `<span class="crm-badge prio money">${o.e ? ce(o.e) + ' · ' : ''}${o.m != null ? eur(o.m) + ' HT' : 'montant ?'}${o.s === 'brouillon' ? ' · prête à envoyer' : ''}${o.s === 'acceptee' ? ' · ✅ acceptée' : ''}</span>${o.c ? `<span class="crm-sub">${ce(plus(o.c))}</span>` : ''}`).join(''); };
    const head = '<div class="crm-row head"><span>Contact</span><span>Étape</span><span>Premier / dernier contact</span><span>Montant</span><span></span></div>';
    const rowHtml = (c) => {
      const late = c.statut !== 'perdu' && c.date_relance && c.date_relance <= today();
      const wa = c.telephone ? 'https://wa.me/' + c.telephone.replace(/^0/, '33').replace(/^\+/, '') : '';
      const d = last(c), q = lastQ(c);
      const ex = d && d.x ? (d.x.length > 90 ? d.x.slice(0, 90) + '…' : d.x) : '';
      const sub = [ce(sousNom(c)), c.ville ? `<span class="vil">${ce(c.ville)}</span>` : '', ce(c.categorie)].filter(Boolean).join(' · ');
      return `<div class="crm-row${clsEtat(c)}" data-id="${c.id}">
        <div class="c-nom"><h4>${c.priorite ? '⭐ ' : ''}${ce(nomAff(c))}</h4><div class="crm-sub">${sub}</div>${c.prochaine_action ? `<div class="crm-sub">→ ${ce(c.prochaine_action)}</div>` : ''}</div>
        <div class="c-etape">${isNouv(c) ? '<span class="crm-badge nouv">🆕 Nouvelle demande</span>' : ''}${c.statut !== 'client' && c.statut !== 'perdu' && c.offres_acceptees > 0 ? '<span class="crm-badge signe">🤝 Offre acceptée</span>' : ''}${c.statut === 'client' ? `<span class="crm-badge signe">${etatClient(c)}</span>` : c.statut === 'perdu' ? '<span class="crm-badge">Perdu</span>' : isNouv(c) ? '' : `<span class="crm-badge${c.etape === 'devis' ? ' devis' : c.etape === 'proposition' ? ' prop' : c.etape === 'negociation' ? ' nego' : ''}">${ce(ETAPE_LBL[c.etape] || c.etape)}</span>`}
          ${c.offre_envoyee_le ? `<span class="crm-sub">📨 offre envoyée le ${fmtD(c.offre_envoyee_le)}</span>` : ''}${late ? `<span class="crm-badge late">⏰ relance ${fmtD(c.date_relance)}</span>` : c.date_relance ? `<span class="crm-sub">relance ${fmtD(c.date_relance)}</span>` : ''}</div>
        <div class="c-last"><span class="crm-sub">📅 Premier contact : <b>${fmtD(origine(c).slice(0, 10))}</b></span>${d ? `<b>Dernier contact : ${fmtDT(q)}</b><span class="crm-sub">${ce(TL(d.t))}${ex ? ' · ' + ce(ex) : ''}</span>` : '<span class="crm-sub">Aucun échange noté</span>'}</div>
        <div class="c-money">${offLines(c)}${c.devis_en_cours ? `<span class="crm-badge prio money">Devis ${eur(c.devis_en_cours)} HT</span>` : ''}${c.devis_prets ? `<span class="crm-badge prio money">Devis ${c.devis_prets_ht ? eur(c.devis_prets_ht) + ' HT' : 'montant ?'} · prêt à envoyer</span>` : ''}</div>
        <div class="c-acts" onclick="event.stopPropagation()">
          ${NEXT[catOf(c)] ? `<a href="#" data-next="${c.id}" style="background:#22c55e;color:#06210f;border-color:#22c55e;font-weight:700">➜ ${NEXT[catOf(c)][0]}</a>` : ''}
          ${c.pdf_devis_id ? '' : `<a href="#" data-daf="${c.id}" style="${c.devis_a_faire ? 'color:#ff6b6b;font-weight:700' : ''}">${c.devis_a_faire ? '☑' : '☐'} Devis à faire</a>`}
          ${c.pdf_offre_id ? '' : `<a href="#" data-oaf="${c.id}" style="${c.offre_a_faire ? 'color:#ff6b6b;font-weight:700' : ''}">${c.offre_a_faire ? '☑' : '☐'} Offre à faire</a>`}
          ${['oaf', 'opret', 'prop', 'nego'].includes(catOf(c)) ? `<a href="#" data-orefus="${c.id}">✖ Offre refusée</a>` : ''}
          <a href="#" data-resume="${c.id}" class="main">📋 Résumé</a>
          ${c.pdf_offre_id ? `<a href="#" data-pdf="${c.pdf_offre_id}" data-nom="${ce(c.pdf_offre_nom)}">👁 Proposition</a>` : ''}${c.pdf_devis_id ? `<a href="#" data-pdf="${c.pdf_devis_id}" data-nom="${ce(c.pdf_devis_nom)}">👁 Devis</a>` : ''}
          ${c.telephone ? `<a href="tel:${ce(c.telephone)}">📞</a>` : ''}${wa ? `<a href="${ce(wa)}" target="_blank" rel="noopener">💬</a>` : ''}${c.email ? `<a href="mailto:${ce(c.email)}">✉️</a>` : ''}
        </div></div>`;
    };
    // affichage par catégories (sauf la vue « À relancer », triée par date de relance)
    const catDe = (c) => isOaf(c) ? 'oaf' : isDaf(c) ? 'daf' : c.statut !== 'perdu' && c.statut !== 'client' && c.offres_pretes ? 'opret' : c.statut !== 'perdu' && c.statut !== 'client' && c.devis_prets ? 'dpret' : c.statut !== 'perdu' && c.statut !== 'client' && c.offres_acceptees > 0 ? 'oacc' : c.statut !== 'client' && c.refus_nb && !c.offres_en_cours && !c.devis_en_cours ? 'perdu' : c.statut === 'perdu' ? 'perdu' : c.statut === 'client' ? 'signe' : c.etape === 'nouveau' ? 'nouv' : c.etape === 'devis' ? 'devis' : c.etape === 'proposition' ? 'prop' : c.etape === 'negociation' ? 'nego' : 'cours';
    const CATS = [['oaf', '🔴 Offre commerciale à faire'], ['daf', '🔴 Devis à faire'], ['opret', '📬 Propositions commerciales prêtes à être envoyées'], ['dpret', '📬 Devis prêts à être envoyés'], ['oacc', '🤝 Offres acceptées : devis à faire'], ['nouv', '🆕 Nouvelles demandes'], ['nego', '🔥 Négociation : intéressés'], ['prop', '📨 PROPOSITION ENVOYÉE - À RELANCER'], ['devis', '📄 Devis envoyé'], ['cours', '💬 Contactés / échange en cours'], ['signe', '✅ Offres confirmées : clients'], ['perdu', '✖ Refusés / perdus (restent prospects : nouvelles offres possibles)']];
    const shown = rows.slice(0, 300);
    let html;
    if (vue === 'relance' && !enEtape) html = shown.map(rowHtml).join('');
    else html = CATS.filter(([k]) => !enEtape || stageCats().includes(k)).map(([k, titre]) => {
      const l = shown.filter((c) => catDe(c) === k); if (!l.length) return '';
      const off = replie[k];
      const villes = k === 'daf' || k === 'oaf' ? ' : ' + [...new Set(l.map((c) => c.ville).filter(Boolean))].map(ce).join(', ') : '';
      return `<div class="crm-cat ${k}" data-cat="${k}"><span>${off ? '▸' : '▾'} ${titre}${villes}</span><b>${l.length}</b></div>${off ? '' : l.map(rowHtml).join('')}`;
    }).join('');
    $('crmList').innerHTML = (html ? head : '') + html || '<p class="vz-note">Aucun contact ici. Utilise « ＋ Nouveau » ou « ⬆ Importer ».</p>';
    $('crmList').querySelectorAll('.crm-cat').forEach((el) => (el.onclick = () => { replie[el.dataset.cat] = !replie[el.dataset.cat]; render(); }));
    $('crmList').querySelectorAll('.crm-row[data-id]').forEach((el) => (el.onclick = () => openDetail(+el.dataset.id)));
    // « Offre refusée » : la proposition est classée refusée, le contact reste un prospect (jamais « perdu ») et pourra recevoir une nouvelle offre.
    $('crmList').querySelectorAll('[data-orefus]').forEach((el) => (el.onclick = async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const c = all.find((x) => x.id === +el.dataset.orefus); if (!c) return;
      if (!confirm("Classer l'offre comme refusée ? Le contact reste un prospect (pas « perdu ») et pourra recevoir de nouvelles offres.")) return;
      try {
        const d = await api('/contacts/' + c.id);
        const ouvertes = (d.offres || []).filter((x) => x.statut === 'brouillon' || x.statut === 'envoyee');
        for (const o of ouvertes) await api('/offres/' + o.id, { method: 'PUT', body: { statut: 'refusee' } });
        if (!ouvertes.length) await api('/contacts/' + c.id + '/offres', { method: 'POST', body: { statut: 'refusee', objet: 'Proposition commerciale' } });
        await api('/contacts/' + c.id, { method: 'PUT', body: { offre_a_faire: 0, date_relance: null } });
        await load();
      } catch (e) { alert(e.message); }
    }));
    $('crmList').querySelectorAll('[data-daf]').forEach((el) => (el.onclick = async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const c = all.find((x) => x.id === +el.dataset.daf); if (!c) return;
      const v = c.devis_a_faire ? 0 : 1;
      try { await api('/contacts/' + c.id, { method: 'PUT', body: { devis_a_faire: v } }); c.devis_a_faire = v; render(); } catch (e) { alert(e.message); }
    }));
    $('crmList').querySelectorAll('[data-oaf]').forEach((el) => (el.onclick = async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const c = all.find((x) => x.id === +el.dataset.oaf); if (!c) return;
      const v = c.offre_a_faire ? 0 : 1;
      try { await api('/contacts/' + c.id, { method: 'PUT', body: { offre_a_faire: v } }); c.offre_a_faire = v; render(); } catch (e) { alert(e.message); }
    }));
    $('crmList').querySelectorAll('[data-next]').forEach((el) => (el.onclick = async (ev) => {
      ev.preventDefault(); ev.stopPropagation();
      const c = all.find((x) => x.id === +el.dataset.next); if (c) nextStep(c);
    }));
    $('crmList').querySelectorAll('[data-resume]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); openResume(+a.dataset.resume); }));
    $('crmList').querySelectorAll('[data-pdf]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); viewFile(a.dataset.pdf, a.dataset.nom); }));
    if (rows.length > 300) $('crmList').insertAdjacentHTML('beforeend', `<p class="vz-note">300 premiers résultats sur ${rows.length} : affine la recherche.</p>`);
  }

  // Propositions au choix : plusieurs propositions pour un même événement (même contact) comptent pour leur MOYENNE (un seul montant par événement)
  function moyParEvt(list) {
    const g = {};
    list.forEach((o) => { const k = o.contact_id + '|' + (o.evenement || 'id' + o.id); (g[k] = g[k] || { items: [] }).items.push(o); });
    return Object.values(g).map((x) => { const v = x.items.map((o) => o.montant_ht).filter((m) => m != null); x.avg = v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length * 100) / 100 : 0; return x; }).sort((a, b) => b.avg - a.avg);
  }
  // Détail d'un montant du tableau de bord : les propositions / devis réellement comptés dans la case
  async function openKpi(kind) {
    modal('<p class="vz-note">Chargement…</p>');
    try {
      const rowsHtml = (list, st, tone) => list.map((o) => {
        const [lbl, col] = st[o.statut] || [o.statut, '#888'];
        const d = o.date_evenement || o.contact_date_evenement || '';
        const nom = o.organisation || o.ville || [o.prenom, o.nom].filter(Boolean).join(' ') || 'Sans nom';
        const sent = o.date_envoi ? 'envoyé le ' + fmtD(o.date_envoi) : (o.statut === 'brouillon' ? 'pas encore envoyé' : '');
        return `<div class="kd-r${tone || ''}" style="--c:${col}" data-cid="${o.contact_id}">
          <div><b>${ce(nom)}</b>${o.ville && o.organisation ? `<small>${ce(o.ville)}</small>` : ''}</div>
          <div>${ce(o.objet || o.artiste || o.ref || 'Sans titre')}${o.ref && (o.objet || o.artiste) ? `<small>${ce(o.ref)}</small>` : ''}<small>${d ? 'événement le ' + fmtD(d) : "date d'événement non renseignée"}</small></div>
          <div class="kd-m">${o.montant_ht != null ? eur(o.montant_ht) + ' HT' : 'montant ?'}</div>
          <div><span class="kd-st">${lbl}</span><small>${sent}</small></div></div>`;
      }).join('');
      const head = (titre, sub) => `<div class="kd-t"><h3>${titre}</h3><button type="button" class="period-btn" onclick="crmClose()">✕ Fermer</button></div><p class="kd-s">${sub}</p>`;
      let html;
      if (kind === 'offres') {
        const OST = { brouillon: ['À envoyer', '#f59e0b'], envoyee: ['Envoyée', '#a855f7'] };
        const base = (await api('/offres-liste')).offres.filter((o) => (o.marque || 'slp') === marque && (o.statut === 'brouillon' || o.statut === 'envoyee'));
        // même règle que le montant : un seul montant par contact et par événement = la moyenne des propositions au choix
        const groups = moyParEvt(base);
        const total = groups.reduce((s, g) => s + g.avg, 0);
        html = head('Propositions en attente', `${groups.length} événement${groups.length > 1 ? 's' : ''} compté${groups.length > 1 ? 's' : ''} (propositions envoyées ou prêtes à envoyer). Quand plusieurs propositions concernent le même événement (propositions au choix), c'est leur moyenne qui est comptée.`)
          + (groups.map((g) => g.items.length === 1 ? rowsHtml(g.items, OST) : `<div class="kd-h" style="color:var(--amber)">${ce(lieu(g.items[0]))} · ${ce(g.items[0].evenement || '')} : moyenne de ${g.items.length} propositions = ${eur(g.avg)} HT</div>${rowsHtml(g.items, OST, ' off')}`).join('') || '<p class="vz-note">Aucune proposition en attente.</p>')
          + `<div class="kd-tot"><span>Total</span><span>${eur(total)} HT</span></div>`;
      } else if (kind === 'offres-ok') {
        const OST = { acceptee: ['Acceptée', '#22c55e'] };
        const list = (await api('/offres-liste')).offres.filter((o) => (o.marque || 'slp') === marque && o.statut === 'acceptee').sort((a, b) => (b.montant_ht || 0) - (a.montant_ht || 0));
        const total = list.reduce((s, o) => s + (o.montant_ht || 0), 0);
        const ret = (o) => { try { return o.choix_ok ? JSON.parse(o.choix_ok) : []; } catch (e) { return []; } };
        html = head('Propositions acceptées', `${list.length} proposition${list.length > 1 ? 's' : ''} acceptée${list.length > 1 ? 's' : ''}. Le tarif définitif se modifie ici si besoin.`)
          + (list.map((o) => rowsHtml([o], OST) + `<div class="kd-h" data-nodrill="1" style="font-size:.92rem">${ret(o).length ? 'Retenus : ' + ret(o).map((x) => ce(x.n) + ' ' + eur(x.m) + ' HT').join(' · ') + ' — ' : ''}tarif définitif HT : <input class="kd-pr" data-oid="${o.id}" inputmode="decimal" value="${o.montant_ht != null ? o.montant_ht : ''}" style="width:110px;padding:4px 6px"> <button type="button" class="period-btn kd-sv" data-oid="${o.id}" style="padding:4px 10px;font-size:.8rem">Mettre à jour</button> <span class="kd-ok"></span></div>`).join('') || '<p class="vz-note">Aucune proposition acceptée.</p>')
          + `<div class="kd-tot"><span>Total</span><span>${eur(total)} HT</span></div>`;
      } else if (kind === 'devis') {
        const DST = { brouillon: ['À envoyer', '#f59e0b'], envoye: ['Envoyé', '#2f9bff'] };
        const list = (await api('/devis-liste')).devis.filter((o) => (o.marque || 'slp') === marque && o.statut === 'envoye').sort((a, b) => (b.montant_ht || 0) - (a.montant_ht || 0));
        const total = list.reduce((s, o) => s + (o.montant_ht || 0), 0);
        html = head('Contrats en attente', `${list.length} devis envoyé${list.length > 1 ? 's' : ''}, en attente de signature du client.`)
          + (rowsHtml(list, DST) || '<p class="vz-note">Aucun contrat en attente.</p>')
          + `<div class="kd-tot"><span>Total</span><span>${eur(total)} HT</span></div>`;
      } else {
        const DST = { accepte: ['Accepté', '#22c55e'] };
        const list = (await api('/devis-liste')).devis.filter((o) => (o.marque || 'slp') === marque && o.statut === 'accepte').sort((a, b) => (b.montant_ht || 0) - (a.montant_ht || 0));
        const total = list.reduce((s, o) => s + (o.montant_ht || 0), 0);
        html = head('Contrats reçus signés', `${list.length} devis accepté${list.length > 1 ? 's' : ''}.`)
          + (rowsHtml(list, DST) || '<p class="vz-note">Aucun contrat reçu signé.</p>')
          + `<div class="kd-tot"><span>Total</span><span>${eur(total)} HT</span></div>`;
      }
      modal(html);
      $('crmModal').querySelectorAll('.kd-r').forEach((r) => (r.onclick = () => { closeModal(); openDetail(+r.dataset.cid); }));
      // tarif définitif d'une proposition acceptée : modifiable directement ici
      $('crmModal').querySelectorAll('.kd-sv').forEach((b) => (b.onclick = async () => {
        const inp = b.parentNode.querySelector('.kd-pr'), msg = b.parentNode.querySelector('.kd-ok');
        try { await api('/offres/' + b.dataset.oid, { method: 'PUT', body: { montant_ht: inp.value } }); msg.textContent = '✓ mis à jour'; load(); setTimeout(() => openKpi('offres-ok'), 600); }
        catch (e) { msg.textContent = e.message; }
      }));
    } catch (e) { modal(`<div class="kd-t"><h3>Détail indisponible</h3><button type="button" class="period-btn" onclick="crmClose()">✕ Fermer</button></div><p class="vz-note">Erreur : ${ce(e.message)}</p>`); }
  }

  // Les prix des PDF joints aux propositions alimentent les calculs : toute proposition en cours avec un PDF mais sans prix lu est lue automatiquement.
  const pdfTried = new Set();
  async function syncPdfMontants() {
    try {
      const todo = (await api('/offres-liste')).offres.filter((o) => (o.statut === 'brouillon' || o.statut === 'envoyee') && o.pdf_id && !o.ajuste && !pdfTried.has(o.id)
        && !String(o.choix || '').split(/\r?\n/).some((l) => /:\s*\d/.test(l))).slice(0, 6);
      let n = 0;
      for (const o of todo) {
        pdfTried.add(o.id);
        try {
          const rr = await fetch('/api/admin/crm/fichiers/' + o.pdf_id, { headers: { Authorization: 'Bearer ' + token } });
          if (!rr.ok) continue;
          const txt = await pdfChoix(await rr.arrayBuffer());
          if (txt) { await api('/offres/' + o.id, { method: 'PUT', body: { choix: txt } }); n++; }
        } catch (e) { /* PDF illisible : on garde le montant saisi */ }
      }
      if (n) { all = (await api('/contacts')).contacts; render(); }
    } catch (e) { /* synchro facultative */ }
  }

  async function load() {
    try { all = (await api('/contacts')).contacts; render(); loadAgenda(); if (window.loadCrmRelances) window.loadCrmRelances(); syncPdfMontants(); }
    catch (e) { $('crmList').innerHTML = `<p class="vz-note">Erreur : ${ce(e.message)}</p>`; }
  }

  function modal(html) { const m = $('crmModal'); m.innerHTML = `<div class="crm-box">${html}</div>`; m.style.display = 'flex'; m.scrollTop = 0; }
  function closeModal() { $('crmModal').style.display = 'none'; $('crmModal').innerHTML = ''; cur = null; }
  window.crmClose = closeModal;

  const opt = (list, v) => list.map((x) => { const [k, l] = Array.isArray(x) ? x : [x, x]; return `<option value="${ce(k)}"${k === v ? ' selected' : ''}>${ce(l)}</option>`; }).join('');
  const fld = (id, lab, v, type) => `<div><label>${lab}</label><input id="cf_${id}" type="${type || 'text'}" value="${ce(v)}"></div>`;

  // Bloc « Infos pour le contrat » : tout ce que le contrat de cession reprend de la fiche
  const CI_OBL = ['siege_adr', 'siege_cp', 'siege_ville', 'siret', 'sign_nom', 'sign_prenom', 'sign_qualite', 'lieu_nom', 'lieu_adr', 'lieu_cp', 'lieu_ville', 'heure'];
  function infosHtml(c, quick) {
    const i = c.infos || {};
    const f = (k, l, t, ph) => `<div><label>${l}</label><input id="ci_${k}" type="${t || 'text'}" value="${ce(i[k])}"${ph ? ` placeholder="${ce(ph)}"` : ''}></div>`;
    const s = (k, l, o) => `<div><label>${l}</label><select id="ci_${k}"><option value="">À préciser</option>${opt(o, i[k])}</select></div>`;
    const t = (x, cp) => `<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:14px 0 6px"><b>${x}</b>${cp ? `<button type="button" class="period-btn" style="padding:4px 12px;font-size:.78rem" onclick="crmCopie('${cp[0]}')">${cp[1]}</button>` : ''}</div>`;
    const manque = CI_OBL.filter((k) => !(i[k] || (k === 'siret' && i.immat))).length;
    return `<details style="margin:12px 0;border:1px solid var(--line);border-radius:12px;padding:10px 14px"${!quick && (c.statut === 'client' || Object.values(i).some(Boolean)) ? ' open' : ''}>
      <summary style="cursor:pointer;font-weight:700;padding:4px 0">📝 Infos pour le contrat <span class="crm-sub" id="ciTitre">${manque ? manque + ' à compléter' : 'complètes'}</span></summary>
      ${t('Siège')}
      <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:0 0 8px"><button type="button" class="period-btn" onclick="crmMairie()">🔎 Chercher la mairie</button><span class="crm-sub">Remplit l'adresse, le SIRET et le maire.</span></div>
      <div id="ciMairie" class="crm-sub" role="status" style="margin:0 0 8px"></div>
      <div class="row one">${f('siege_adr', 'Adresse du siège (n° et rue)')}</div>
      <div class="row">${f('siege_cp', 'Code postal')}${f('siege_ville', 'Ville')}</div>
      <div class="row">${f('siret', 'SIRET')}${f('immat', 'RCS ou RNA (si concerné)')}</div>
      <div class="row">${s('forme', 'Type de structure', [['public', 'Mairie, collectivité'], ['prive', 'Association, entreprise']])}${f('licorg', 'Licence de spectacles', '', 'vide si non soumis')}</div>
      ${t('Signataire du contrat', ['sign', 'Reprendre le contact'])}
      <div class="row">${f('sign_prenom', 'Prénom')}${f('sign_nom', 'Nom')}</div>
      <div class="row">${f('sign_qualite', 'Qualité', '', 'Maire, président…')}${f('decision', 'Délibération ou décision du', '', 'facultatif')}</div>
      ${t('Lieu de la prestation', ['lieu', "Reprendre l'adresse du siège"])}
      <div class="row one">${f('lieu_nom', 'Nom du lieu', '', 'Salle des fêtes, place…')}</div>
      <div class="row one">${f('lieu_adr', 'Adresse du lieu (n° et rue)')}</div>
      <div class="row">${f('lieu_cp', 'Code postal')}${f('lieu_ville', 'Ville')}</div>
      <div class="row">${s('cadre', 'Salle ou plein air', [['salle', 'Salle'], ['air', 'Plein air']])}${f('jauge', 'Jauge (personnes)')}</div>
      <div class="row">${f('heure', 'Heure du spectacle', 'time')}${f('acces', 'Accès au lieu dès', 'time')}</div>
      ${t('Contact sur place le jour J (feuille de route)', ['jour', 'Reprendre le contact'])}
      <div class="row">${f('j_nom', 'Nom')}${f('j_tel', 'Téléphone', 'tel')}</div></details>`;
  }
  window.crmCopie = (q) => {
    const v = (id) => ($(id) ? $(id).value.trim() : ''), met = (o) => Object.entries(o).forEach(([k, x]) => { if (x) $('ci_' + k).value = x; });
    if (q === 'sign' && window.crmEstMairie(v('cf_categorie'), v('cf_organisation')) && !estMaire(v('cf_fonction'))) return window.crmMairie(); // mairie : c'est toujours le maire qui signe
    if (q === 'sign') met({ sign_prenom: v('cf_prenom'), sign_nom: v('cf_nom'), sign_qualite: v('cf_fonction') });
    if (q === 'lieu') met({ lieu_adr: v('ci_siege_adr'), lieu_cp: v('ci_siege_cp') || v('cf_code_postal'), lieu_ville: v('ci_siege_ville') || v('cf_ville') });
    if (q === 'jour') met({ j_nom: [v('cf_prenom'), v('cf_nom')].filter(Boolean).join(' '), j_tel: v('cf_telephone') });
  };

  // Mairies : SIRET, adresse et maire en exercice, lus dans l'annuaire officiel (recherche-entreprises.api.gouv.fr).
  // Appel direct depuis le navigateur : gratuit, sans clé, et aucune donnée du CRM n'est envoyée à part le nom de la commune.
  const sansAcc = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().replace(/\bst\b/g, 'saint').replace(/\bste\b/g, 'sainte');
  const PREF = /^(?:mairie|ville|commune|municipalite)\b(?: (?:de|d|du|des)\b)?\s*/;
  const cleVille = (t) => sansAcc(t).replace(PREF, '').replace(/^(?:le|la|les|l) /, '');
  const estMairie = (cat, org) => cat === 'Mairie' || (!cat && /^(?:mairie|municipalite|(?:ville|commune) (?:de|d|du|des)) /.test(sansAcc(org) + ' '));
  window.crmEstMairie = (cat, org) => estMairie(cat, org) && !/^(?:communaute|agglomeration|metropole|syndicat)\b/.test(sansAcc(org));
  const estMaire = (q) => /\bmaire\b/i.test(q || '') && !/adjoint|secr[ée]taire|direct/i.test(q);
  const ABR = { rd: 'RD', rte: 'route', pl: 'place', av: 'avenue', bd: 'boulevard', che: 'chemin', all: 'allée', imp: 'impasse', sq: 'square', r: 'rue', hotel: 'hôtel', eglise: 'église', chateau: 'château', republique: 'république', liberation: 'libération', resistance: 'résistance', general: 'général', marechal: 'maréchal', ecole: 'école', ecoles: 'écoles', liberte: 'liberté', europe: 'Europe' };
  const casse = (t) => String(t || '').toLowerCase().split(/([\s'-]+)/).map((m, i) => { m = ABR[m] || m; return i && /^(?:de|du|des|d|la|le|les|l|et|en|sur|sous|au|aux|lès|lez)$/.test(m) ? m : m.charAt(0).toUpperCase() + m.slice(1); }).join('');
  async function annuaire(p) {
    const u = 'https://recherche-entreprises.api.gouv.fr/search?' + new URLSearchParams({ nature_juridique: '7210,7229', per_page: '25', page: '1', minimal: 'true', include: 'siege,complements', ...p });
    for (let i = 0; ; i++) {
      try { const r = await fetch(u); if (r.ok) { const j = await r.json(), l = j.results || []; l.pages = j.total_pages || 1; return l; } if (r.status === 400) return []; throw new Error(); }
      catch (e) { if (i === 2) throw new Error("L'annuaire ne répond pas pour le moment. Réessaie dans une minute."); await new Promise((f) => setTimeout(f, 900 * (i + 1))); }
    }
  }
  const depDe = (cp) => (/^\d{2}/.test(cp) ? (/^9[78]/.test(cp) ? cp.slice(0, 3) : cp.slice(0, 2)) : '');
  // cp : code postal du formulaire, ou seulement le département (2 ou 3 chiffres). Dès qu'il est connu, on ne propose jamais une commune d'ailleurs.
  async function chercheMairie(nom, cp) {
    const cle = cleVille(nom), q = sansAcc(nom).replace(PREF, '') || cle, dep = depDe(cp);
    if (cle.length < 2) return { l: [] };
    const garde = (l) => {
      const vus = {}, ok = l.filter((r) => r.siege && r.siege.etat_administratif === 'A' && [r.nom_complet.replace(/\(.*$/, ''), r.siege.libelle_commune].some((x) => cleVille(x) === cle) && !vus[r.siren] && (vus[r.siren] = 1));
      const exact = ok.filter((r) => cleVille(r.nom_complet.replace(/\(.*$/, '')) === cle);
      return exact.length ? exact : ok;
    };
    let l = [];
    if (/^\d{5}$/.test(cp)) l = garde(await annuaire({ q, code_postal: cp }));
    if (!l.length && dep && dep !== '20') l = garde(await annuaire({ q, departement: dep })); // codes CEDEX, ou département seul
    if (!l.length && (!dep || dep === '20')) {
      // sans code postal : toutes les communes de ce nom, page par page, pour n'en oublier aucune
      const tout = await annuaire({ q });
      for (let p = 2; p <= Math.min(tout.pages, 6); p++) tout.push(...await annuaire({ q, page: String(p) }));
      l = garde(dep ? tout.filter((r) => String((r.siege || {}).code_postal || '').startsWith(dep)) : tout);
    }
    return { l: l.map(mairie), sur: l.length === 1 };
  }
  function mairie(r) {
    const s = r.siege, m = (((r.complements || {}).collectivite_territoriale || {}).elus || []).find((e) => e.fonction === 'Maire');
    return { siege_adr: casse(String(s.adresse || '').replace(/\s*\b\d{5}\s+\D+(?:\d{1,2})?$/, '')), siege_cp: s.code_postal || '', siege_ville: casse(String(s.libelle_commune || '').replace(/ \d{1,2}$/, '')), siret: String(s.siret || '').replace(/^(\d{3})(\d{3})(\d{3})(\d{5})$/, '$1 $2 $3 $4'),
      forme: 'public', sign_prenom: m ? m.prenoms || '' : '', sign_nom: m ? m.nom || '' : '', sign_qualite: m ? 'Maire' : '' };
  }
  // Pour le contrat (admin-contrat.js) : la mairie de cette fiche, ou null si elle est introuvable ou s'il y a un doute
  window.crmTrouveMairie = async (c) => {
    const i = c.infos || {}, cp = String(c.code_postal || i.siege_cp || '').replace(/\D/g, '') || ((c.organisation || '').match(/\b(\d{5}|9[78]\d|\d{2})\b/) || [])[1] || '';
    for (const n of [c.ville, i.siege_ville, c.organisation]) { if (!n) continue; const r = await chercheMairie(n, cp); if (r.l.length) return r.sur ? r.l[0] : null; }
    return null;
  };
  const G_MAIRIE = [['siege_adr', 'siege_cp', 'siege_ville'], ['siret'], ['forme'], ['sign_prenom', 'sign_nom', 'sign_qualite']];
  const egal = (a, b) => a.replace(/\W+/g, '').toLowerCase() === b.replace(/\W+/g, '').toLowerCase();
  // Remplit par groupes entiers, pour ne jamais mélanger deux adresses ou deux signataires
  function metMairie(x, tout) {
    const z = $('ciMairie'), diff = [];
    for (const g of G_MAIRIE) {
      if (!g.some((k) => x[k])) continue;
      if (tout || !g.some((k) => $('ci_' + k).value.trim()) || (g[0] === 'sign_prenom' && !estMaire($('ci_sign_qualite').value))) g.forEach((k) => { $('ci_' + k).value = x[k]; });
      else if (g.some((k) => !egal($('ci_' + k).value, x[k]))) diff.push(g.map((k) => (k === 'forme' ? 'type Mairie, collectivité' : x[k])).filter(Boolean).join(' '));
    }
    [['cf_ville', x.siege_ville], ['cf_code_postal', x.siege_cp]].forEach(([id, v]) => { if ($(id) && !$(id).value.trim()) $(id).value = v; });
    z.innerHTML = `✅ Mairie trouvée dans l'annuaire de l'État : ${ce(x.siege_ville)} (${ce(x.siege_cp)}). ${x.sign_nom ? 'Le maire est mis comme signataire, vérifie son nom' : "Le maire n'y figure pas : saisis le signataire"}, puis enregistre la fiche.${diff.length ? `<br>Tes cases déjà remplies sont conservées. L'annuaire indique : ${diff.map(ce).join(' ; ')}. <button type="button" class="period-btn" style="padding:4px 12px;font-size:.78rem">Prendre l'annuaire</button>` : ''}`;
    const b = z.querySelector('button'); if (b) b.onclick = () => metMairie(x, true);
    $('ciTitre').textContent = 'mairie trouvée, à vérifier';
  }
  let tourMairie = 0;
  window.crmMairie = async (auto) => {
    const z = $('ciMairie'); if (!z) return;
    const tour = ++tourMairie;
    const v = (id) => ($(id) ? $(id).value.trim() : ''), org = v('cf_organisation'), ville = v('cf_ville');
    // La ville et le code postal du formulaire d'abord ; à défaut, ceux du siège, puis le département écrit dans le nom : « Mairie de Saint-Aubin (91) »
    const cp = v('cf_code_postal').replace(/\D/g, '') || v('ci_siege_cp').replace(/\D/g, '') || ((org + ' ' + ville).match(/\b(\d{5}|9[78]\d|\d{2})\b/) || [])[1] || '';
    const noms = [ville, PREF.test(sansAcc(org)) && cleVille(org) ? org : '', v('ci_siege_ville'), estMairie(v('cf_categorie'), org) ? org : ''].filter((n, i, t) => n && t.findIndex((o) => cleVille(o) === cleVille(n)) === i);
    if (!noms.length) { if (!auto) z.textContent = 'Indique d\'abord la ville, ou « Mairie de… » dans Organisation.'; return; }
    z.textContent = 'Recherche dans l\'annuaire officiel…';
    try {
      let r = { l: [] };
      for (const n of noms) { r = await chercheMairie(n, cp); if (r.l.length) break; }
      if ($('ciMairie') !== z || tour !== tourMairie) return; // fiche fermée, ou recherche plus récente en cours
      if (r.sur) return metMairie(r.l[0]);
      if (!r.l.length) { z.textContent = `Aucune mairie « ${noms[0]} » trouvée${cp ? ' avec le code ' + cp : ''}. Vérifie la ville et le code postal du formulaire.`; return; }
      z.innerHTML = (cp ? 'Plusieurs communes possibles avec ce code postal :' : 'Plusieurs communes portent ce nom. Remplis le code postal du formulaire pour tomber directement sur la bonne, ou choisis :') + '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px"></div>';
      r.l.sort((a, b) => a.siege_cp.localeCompare(b.siege_cp)).forEach((x) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'period-btn'; b.textContent = x.siege_ville + ' (' + x.siege_cp + ')'; b.onclick = () => metMairie(x); z.lastElementChild.append(b); });
    } catch (e) { if ($('ciMairie') === z) z.textContent = e.message; }
  };

  function formHtml(c, quick) {
    c = c || { statut: 'prospect', etape: 'nouveau' };
    const adv = `
      <div class="row"><div><label>Catégorie</label><select id="cf_categorie"><option value=""></option>${opt(CATEGORIES, c.categorie)}</select></div>${fld('fonction', 'Fonction', c.fonction)}</div>
      <div class="row">${fld('ville', 'Ville', c.ville)}${fld('code_postal', 'Code postal', c.code_postal)}</div>
      <div class="row">${fld('date_evenement', "Date de l'événement", c.date_evenement, 'date')}${fld('budget', 'Budget annoncé', c.budget)}</div>
      <div class="row">${fld('source', 'Source', c.source)}${fld('prochaine_action', 'Prochaine action', c.prochaine_action)}</div>
      <div class="row one"><div><label>Marque</label><select id="cf_marque"><option value="slp"${(c.marque || marque) === 'slp' ? ' selected' : ''}>SLP Sound Light Prod</option><option value="digital"${(c.marque || marque) === 'digital' ? ' selected' : ''}>SLP Digital</option></select></div></div>
      ${c.statut === 'prospect' || !c.id ? `<div class="row one"><div><label>Étape</label><select id="cf_etape">${opt(ETAPES, c.etape)}</select></div></div>` : ''}
      <label style="display:block;margin:4px 0"><input type="checkbox" id="cf_priorite" style="width:auto"${c.priorite ? ' checked' : ''}> ⭐ Prioritaire</label>
      <label style="display:block;margin:4px 0"><input type="checkbox" id="cf_no_mailing" style="width:auto"${c.no_mailing ? ' checked' : ''}> Ne pas inclure dans les mailings (désinscrit / refus)</label>`;
    const rr = rangReel(c), rc = rangClient(c);
    const dossier = c.id && c.statut === 'client' && (c.marque || marque) !== 'digital' ? `<div class="row one"><div><label for="dDossier">État du dossier</label><select id="dDossier" data-avant="${rc}">${rc < 0 ? '<option value="">À préciser</option>' : ''}${DOSSIER.map((x, i) => `<option value="${x[0]}"${i === rc ? ' selected' : ''}${i < rr ? ' disabled' : ''}>${x[2]} ${x[1]}</option>`).join('')}</select></div></div>` : '';
    return `${dossier}
      <div class="row one"><div><label>Organisation / société</label><input id="cf_organisation" value="${ce(c.organisation)}" placeholder="Mairie de…, Comité des fêtes de…"></div></div>
      <div class="row">${fld('prenom', 'Prénom', c.prenom)}${fld('nom', 'Nom', c.nom)}</div>
      <div class="row">${fld('telephone', 'Téléphone', c.telephone, 'tel')}${fld('email', 'Email', c.email, 'email')}</div>
      <div class="row one">${fld('evenement', 'Événement / besoin', c.evenement)}</div>
      <div class="row">${fld('offre_envoyee_le', 'Offre commerciale envoyée le', c.offre_envoyee_le, 'date')}${fld('date_relance', 'Date de relance', c.id ? c.date_relance : (c.date_relance || plus7()), 'date')}</div>
      <label style="display:block;margin:6px 0;color:#ff6b6b;font-weight:700"><input type="checkbox" id="cf_devis_a_faire" style="width:auto"${c.devis_a_faire ? ' checked' : ''}> 🔴 Devis à faire</label>
      <label style="display:block;margin:6px 0;color:#ff6b6b;font-weight:700"><input type="checkbox" id="cf_offre_a_faire" style="width:auto"${c.offre_a_faire ? ' checked' : ''}> 🔴 Offre commerciale à faire</label>
      <div class="row one"><div><label>Notes</label><textarea id="cf_notes" rows="5">${ce(c.notes)}</textarea></div></div>
      ${quick ? `<details style="margin:6px 0"><summary class="vz-note" style="cursor:pointer;padding:6px 0">Plus de champs (ville, catégorie, budget…)</summary>${adv}</details>` : adv}
      ${(c.marque || marque) === 'digital' ? '' : infosHtml(c, quick)}`;
  }

  function readForm() {
    const g = (id) => { const el = $('cf_' + id); return el ? el.value : undefined; };
    const o = {};
    ['organisation', 'categorie', 'prenom', 'nom', 'fonction', 'telephone', 'email', 'ville', 'code_postal', 'evenement', 'date_evenement', 'budget', 'source', 'prochaine_action', 'offre_envoyee_le', 'date_relance', 'notes', 'etape', 'marque'].forEach((k) => { const v = g(k); if (v !== undefined) o[k] = v; });
    if (!o.marque) o.marque = marque;
    const ci = document.querySelectorAll('#crmModal [id^="ci_"]');
    if (ci.length) { o.infos = {}; ci.forEach((el) => { o.infos[el.id.slice(3)] = el.value.trim(); }); }
    o.devis_a_faire = $('cf_devis_a_faire').checked ? 1 : 0;
    o.offre_a_faire = $('cf_offre_a_faire').checked ? 1 : 0;
    o.priorite = $('cf_priorite').checked ? 1 : 0;
    o.no_mailing = $('cf_no_mailing').checked ? 1 : 0;
    return o;
  }

  function openForm(c) {
    modal(`<h3 style="margin-top:0">Nouveau contact</h3>${formHtml(null, true)}
      <div class="crm-bar"><button class="period-btn on" style="background:var(--amber);color:#1b1300" id="cfSave" type="button">Créer</button>
      <button class="period-btn" type="button" onclick="crmClose()">Annuler</button><span id="cfMsg" class="vz-note"></span></div>
      <label style="display:block;margin-top:8px"><input type="checkbox" id="cfClient" style="width:auto"> C'est déjà un client</label>`);
    $('cfSave').onclick = async () => {
      const b = readForm(); if ($('cfClient').checked) b.statut = 'client';
      try { await api('/contacts', { method: 'POST', body: b }); closeModal(); await load(); }
      catch (e) { $('cfMsg').textContent = e.message; if (e.status === 409 && e.data.id) { $('cfMsg').innerHTML = ce(e.message) + ' — <a href="#" id="cfOpen">ouvrir la fiche</a>'; $('cfOpen').onclick = (ev) => { ev.preventDefault(); openDetail(e.data.id); }; } }
    };
  }

  const ko = (n) => (n ? (n >= 1048576 ? (n / 1048576).toFixed(1) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko') : '');

  // Bloc « Propositions commerciales » ou « Devis » : liste, statut, PDF joints (cliquables), ajout.
  const artOpts = (sel) => '<option value="">— spectacle (pour l\'agenda SLP) —</option>' + Object.entries(typeof ARTIST_LABELS !== 'undefined' ? ARTIST_LABELS : {}).filter(([k]) => k !== 'voice-of-freedom').map(([k, l]) => `<option value="${ce(k)}"${k === sel ? ' selected' : ''}>${ce(l)}</option>`).join('');
  function docSection(d, kind, titre, items, statuts, defSt, refPh, note) {
    const p = kind === 'offre' ? 'o' : 'v';
    const sing = kind === 'devis' ? 'le devis' : 'la proposition';
    const col = kind === 'devis' ? '#2f9bff' : '#a855f7';
    const meta = kind === 'devis'
      ? { h: '② 📄 Devis', exp: "Document chiffré officiel, envoyé après l'accord de principe sur la proposition. Une fois accepté, le contact devient client.", nw: 'Nouveau devis', add: 'Ajouter un devis' }
      : { h: '① 📨 Propositions commerciales', exp: "PDF visuel d'une page par spectacle, envoyé en premier pour présenter le spectacle et le tarif. Ce n'est pas un devis.", nw: 'Nouvelle proposition commerciale', add: 'Ajouter une proposition commerciale' };
    const files = (pid) => (d.fichiers || []).filter((f) => f.kind === kind && f.parent_id === pid);
    const line = (v) => `<div class="j" style="border-color:${col}"><b>${ce(v.ref || (kind === 'devis' ? 'Devis' : 'Proposition'))}</b> ${ce(v.objet || '')} — <b style="font-size:1.05rem">${v.montant_ht != null ? eur(v.montant_ht) + ' HT' : 'montant ?'}</b>${v.date_envoi ? ' · envoyé(e) le ' + fmtD(v.date_envoi) : ''}
        ${v.complement ? `<div style="font-size:.95rem;color:var(--amber)">${ce(plus(v.complement))}</div>` : ''}
        ${v.ajuste ? (() => { const a = String(v.choix || '').split(/\n/).map((l) => parseFloat(l.slice(l.lastIndexOf(':') + 1).replace(/[\s\u00a0€]/g, '').replace(',', '.'))).filter(Number.isFinite); return `<div style="font-size:.9rem;color:var(--amber)">✏️ Prix final ajusté à la main${a.length ? ' (prix du PDF : ' + eur(Math.round(a.reduce((x, y) => x + y, 0) / a.length * 100) / 100) + ' HT en moyenne)' : ''}</div>`; })() : ''}
        ${v.choix_ok ? (() => { let r = []; try { r = JSON.parse(v.choix_ok); } catch (e) { /* ignoré */ } return `<div style="font-size:.95rem;margin:4px 0;color:#86efac">✅ Retenu${r.length > 1 ? 's' : ''} : ${r.map((x) => ce(x.n) + ' ' + eur(x.m) + ' HT').join(' · ')}<br><b>Tarif définitif : ${eur(v.montant_ht)} HT</b> <small>(modifiable via ✏️ modifier)</small></div>`; })() : v.choix ? `<div style="font-size:.9rem;margin:4px 0">${String(v.choix).split(/\n/).filter((l) => l.trim()).map((l) => '• ' + ce(l.trim())).join('<br>')}<br><b style="color:var(--amber)">Montant = moyenne des spectacles proposés (automatique)</b></div>` : ''}
        <div class="crm-files">${files(v.id).map((f) => `<span class="crm-file"><a href="#" data-fv="${f.id}" data-fn="${ce(f.nom)}">📄 ${ce(f.nom)}</a> <small>${ko(f.taille)}</small> <a href="#" data-fd="${f.id}" style="color:var(--pink)" title="Retirer ce PDF">✕</a>${kind === 'offre' ? ` <a href="#" data-fx="${f.id}:${v.id}" style="font-size:.8rem" title="Lit le PDF : un spectacle et son prix HT par page, et remplit les spectacles au choix + le montant moyen">🔄 remplir les spectacles depuis ce PDF</a>` : ''}</span>`).join('') || '<span class="vz-note">Aucun PDF joint</span>'}</div>
        <div class="crm-bar" style="margin:4px 0 0"><button class="period-btn" type="button" data-view="${kind}:${v.id}" style="padding:6px 14px;font-size:.85rem;background:var(--blue);color:#06121f;font-weight:700;border-color:var(--blue)">👁 Voir ${kind === 'devis' ? 'le devis' : 'la proposition'}</button>
          <select data-st="${kind}:${v.id}" style="padding:6px 8px;font-size:14px">${opt(statuts, v.statut)}</select>
          <button class="period-btn" type="button" data-up="${kind}:${v.id}" style="padding:5px 12px;font-size:.78rem">📎 Joindre un PDF</button>
          <a href="#" data-edit="${kind}:${v.id}" style="font-size:.8rem">✏️ modifier</a>
          <a href="#" data-del="${kind}:${v.id}" style="color:var(--pink);font-size:.8rem">supprimer</a></div></div>`;
    let lines;
    if (kind === 'offre') {
      const groups = [];
      items.forEach((v) => { const k = (v.evenement || '').trim(); let g = groups.find((x) => x.k === k && k); if (!g) { g = { k, date: v.date_evenement, list: [] }; groups.push(g); } g.list.push(v); });
      lines = groups.map((g) => (g.k ? `<div style="margin:12px 0 2px;font-size:1.02rem"><b>🎪 ${ce(g.k)}</b>${g.date ? ' · ' + fmtD(g.date) : ''}${g.list.length > 1 ? ` <span class="crm-badge prio">${g.list.length} propositions au choix</span> <span class="crm-badge" style="background:var(--amber);color:#1a1200;font-weight:700">Moyenne comptée : ${eur(moyParEvt(g.list)[0].avg)} HT</span>` : ''}</div>` : '') + g.list.map(line).join('')).join('');
      const stot = moyParEvt(items.filter((v) => v.statut === 'brouillon' || v.statut === 'envoyee')).reduce((x, g) => x + g.avg, 0);
      if (stot > 0) lines += `<p class="vz-note" style="margin-top:10px"><b>Montant compté pour ce contact (propositions en attente) : ${eur(stot)} HT</b> — calculé automatiquement, 1 montant par événement (moyenne des propositions au choix).</p>`;
    } else lines = items.map(line).join('');
    const evts = kind === 'offre' ? [...new Set([d.contact.evenement].concat(items.map((v) => v.evenement)).filter(Boolean))] : [];
    return `<div class="crm-sec crm-doc ${kind}"><h4>${meta.h}</h4><p class="crm-sub">${meta.exp}</p>
        <div>${lines || `<p class="vz-note">Aucun${kind === 'devis' ? ' devis' : 'e proposition'}.</p>`}</div>
        <div class="crm-new" id="${p}NewT" data-def="＋ ${meta.nw}">＋ ${meta.nw}</div>
        <div class="row"><div><label>Réf.</label><input id="${p}Ref" placeholder="${refPh}"></div><div><label>Montant HT (€)</label><input id="${p}Mt" inputmode="decimal"></div></div>
        ${kind === 'offre' ? `<label style="display:block;margin:6px 0"><input type="checkbox" id="oAdj" style="width:auto"> J'ajuste le prix final <small>(coché : le montant HT saisi à la main est le bon ; sinon le prix du PDF est pris en compte)</small></label>` : ''}
        <div class="row"><div><label>Objet</label><input id="${p}Obj" placeholder="Soirée, mariage, fête du village…"></div><div><label>Statut</label><select id="${p}St">${opt(statuts, defSt)}</select></div></div>
        <div class="row"><div><label>Spectacle (pour l'agenda SLP)</label><select id="${p}Art">${artOpts('')}</select></div>${kind === 'devis' ? `<div><label>Date de l'événement</label><input id="vEvD" type="date"></div>` : '<div></div>'}</div>
        ${kind === 'devis' ? `<div class="row one"><div><label>Événement concerné</label><input id="vEvt" placeholder="ex. Foire de Sens"></div></div>` : ''}
        ${kind === 'offre' ? `<div class="row"><div><label>Événement concerné</label><input id="oEvt" list="oEvtL" placeholder="ex. Noël 2026, fête du village 2027">
          <datalist id="oEvtL">${evts.map((e) => `<option value="${ce(e)}">`).join('')}</datalist></div><div><label>Date de l'événement</label><input id="oEvD" type="date"></div></div>
          <div class="row one"><div><label>En plus du tarif / conditions</label><input id="oCpl" placeholder="ex. + VHR + SACD + technique, TVA 5,5 %"></div></div>
          <div class="row one"><div><label>Spectacles proposés au choix (un par ligne : Nom : montant HT) — le montant HT ci-dessus devient leur moyenne, automatiquement</label><textarea id="oChx" rows="5" placeholder="Supernova : 5980&#10;Tribute Goldman : 6290&#10;Tribute Bee Gees : 6490"></textarea></div></div>
          <p class="vz-note">Même événement = propositions au choix (leur moyenne est comptée). Autre événement = autre ligne, même dans l'année.</p>` : ''}
        <div class="row one"><div><label>PDF à joindre (facultatif)</label><input id="${p}File" type="file" accept="application/pdf,.pdf"></div></div>
        <button class="period-btn" type="button" id="${p}Add" data-def="${meta.add}">${meta.add}</button> <button class="period-btn" type="button" id="${p}Cancel" style="display:none">Annuler la modification</button>
        <p class="vz-note">${note}</p></div>`;
  }

  async function upload(kind, parentId, file) {
    if (file.size > 15 * 1024 * 1024) throw new Error('Fichier trop lourd (15 Mo maximum)');
    const r = await fetch('/api/admin/crm/fichiers?kind=' + kind + '&parent=' + parentId + '&nom=' + encodeURIComponent(file.name), { method: 'POST', headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/pdf' }, body: file });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || 'Erreur ' + r.status);
    return j;
  }

  // Lecteur de PDF : récupère le fichier avec le mot de passe admin puis l'affiche dans la page.
  // Lecture d'un PDF de proposition (un spectacle par page) : « Titre : montant HT » pour chaque page qui porte un prix HT
  let pdfjsP;
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return pdfjsP || (pdfjsP = new Promise((ok, ko) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = () => { pdfjsP = null; ko(new Error('lecteur PDF indisponible')); };
      document.head.appendChild(s);
    }));
  }
  async function pdfChoix(buf) {
    const lib = await loadPdfJs();
    const doc = await lib.getDocument({ data: buf }).promise;
    const out = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const tc = await (await doc.getPage(n)).getTextContent();
      const its = tc.items.filter((i) => i.str && i.str.trim());
      const all = its.map((i) => i.str).join(' ').replace(/\s+/g, ' ');
      if (!/ HT( |$)/.test(all)) continue;
      const pr = its.filter((i) => /^[\d \u00a0\u202f.,]+ ?€$/.test(i.str.trim())).sort((x, y) => (y.height || 0) - (x.height || 0))[0]; // le gros prix HT de la page (les TTC et TVA sont plus petits)
      let price = pr ? parseFloat(pr.str.replace(/[\s\u00a0\u202f€]/g, '').replace(',', '.')) : NaN;
      if (!Number.isFinite(price)) { // prix et « HT » dans le même bloc de texte (ex. « 6 990 € HT ») : premier montant suivi de HT
        const mm = all.match(/(\d{1,3}(?:[ \u00a0\u202f.]\d{3})*(?:,\d+)?)\s*€\s*HT/);
        price = mm ? parseFloat(mm[1].replace(/[\s\u00a0\u202f.]/g, '').replace(',', '.')) : NaN;
      }
      const cand = its.filter((i) => !/€/.test(i.str));
      const mx = Math.max(...cand.map((i) => i.height || 0));
      const title = cand.filter((i) => Math.abs((i.height || 0) - mx) < 0.6).map((i) => i.str).join(' ').replace(/\s+/g, ' ').split(',')[0].trim();
      if (Number.isFinite(price)) {
        out.push((title || 'Spectacle ' + n) + ' : ' + price);
        // le même PDF peut porter deux offres : prix de base et prix avec option (« Soit 3 990 € HT … avec l'option »)
        const so = /option/i.test(all) && all.match(/Soit\s+(\d{1,3}(?:[ \u00a0\u202f.]\d{3})*(?:,\d+)?)\s*€\s*HT/i);
        const p2 = so ? parseFloat(so[1].replace(/[\s\u00a0\u202f.]/g, '').replace(',', '.')) : NaN;
        if (Number.isFinite(p2) && p2 > price) out.push((title || 'Spectacle ' + n) + ' avec option : ' + p2);
      }
    }
    return out.join('\n');
  }

  async function viewFile(fid, nom) {
    let url;
    try {
      const r = await fetch('/api/admin/crm/fichiers/' + fid, { headers: { Authorization: 'Bearer ' + token } });
      if (!r.ok) throw new Error('Erreur ' + r.status);
      url = URL.createObjectURL(await r.blob());
    } catch (e) { alert("Impossible d'ouvrir ce PDF : " + e.message); return; }
    const v = document.createElement('div');
    v.id = 'crmViewer';
    v.innerHTML = `<div class="vbar"><b>${ce(nom)}</b><span style="flex:1"></span><a class="period-btn" href="${url}" target="_blank" rel="noopener">Ouvrir en grand</a><a class="period-btn" href="${url}" download="${ce(nom)}">Télécharger</a><button class="period-btn" type="button" id="vClose">✕ Fermer</button></div><iframe src="${url}" title="${ce(nom)}"></iframe>`;
    document.body.appendChild(v);
    $('vClose').onclick = () => { v.remove(); URL.revokeObjectURL(url); };
  }

  // Résumé des échanges d'un contact : reprend le suivi, du plus ancien au plus récent, prêt à lire ou à copier.
  async function openResume(id) {
    let d;
    try { d = await api('/contacts/' + id); } catch (e) { alert(e.message); return; }
    const c = d.contact, TL = (t) => (TYPES_J.find((x) => x[0] === t) || [0, t])[1].replace(/^\S+\s/, '');
    const echanges = parDate(d.journal).reverse();
    const docs = [].concat((d.offres || []).map((o) => ['Proposition', o]), (d.devis || []).map((o) => ['Devis', o]));
    const head = [nomAff(c) + (c.ville ? ' (' + c.ville + ')' : ''), c.evenement ? 'Besoin : ' + c.evenement : '',
      'Statut : ' + (c.statut === 'client' ? 'client' : c.statut === 'perdu' ? 'perdu' : (ETAPE_LBL[c.etape] || c.etape)),
      c.offre_envoyee_le ? 'Offre commerciale envoyée le ' + fmtD(c.offre_envoyee_le) : '',
      c.date_relance ? 'Prochaine relance : ' + fmtD(c.date_relance) : ''].filter(Boolean);
    const docLines = docs.map(([k, o]) => k + (o.ref ? ' ' + o.ref : '') + (o.evenement ? ' [' + o.evenement + (o.date_evenement ? ', ' + fmtD(o.date_evenement) : '') + ']' : '') + (o.montant_ht != null ? ' : ' + eur(o.montant_ht) + ' HT' : '') + (o.complement ? ' ' + plus(o.complement) : '') + ' (' + String(o.statut).toLowerCase() + ')');
    const lines = echanges.map((j) => fmtDT(quand(j)) + ' · ' + TL(j.type) + (j.texte ? ' : ' + j.texte : ''));
    const txt = head.join('\n') + (docLines.length ? '\n\n' + docLines.join('\n') : '') + '\n\nÉchanges :\n' + (lines.join('\n') || 'Aucun échange noté.');
    modal(`<div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start"><h3 style="margin:0">Résumé des échanges</h3><button class="period-btn" type="button" onclick="crmClose()">✕</button></div>
      <p style="font-size:1.05rem;margin:10px 0 2px"><b>${ce(head[0])}</b></p>
      <p class="crm-sub" style="font-size:.95rem">${ce(head.slice(1).join(' · '))}</p>
      ${docLines.length ? `<div class="crm-sec" style="margin-top:10px;padding-top:8px">${docLines.map((l) => `<div style="font-size:1rem;margin:4px 0">${ce(l)}</div>`).join('')}</div>` : ''}
      <div class="crm-sec" style="margin-top:10px">${echanges.map((j) => `<div class="j" style="font-size:1rem"><small style="font-size:.85rem">${fmtDT(quand(j))} · ${ce(TL(j.type))}</small>${ce(j.texte)}</div>`).join('') || '<p class="vz-note">Aucun échange noté.</p>'}</div>
      <div class="crm-bar" style="margin-top:12px"><button class="period-btn" style="background:var(--amber);color:#1b1300;font-weight:700" id="rsCopy" type="button">Copier le résumé</button>
      <button class="period-btn" type="button" id="rsOpen">Ouvrir la fiche</button><span id="rsMsg" class="vz-note"></span></div>`);
    $('rsCopy').onclick = async () => { try { await navigator.clipboard.writeText(txt); $('rsMsg').textContent = 'Copié ✓'; } catch (e) { $('rsMsg').textContent = 'Copie impossible'; } };
    $('rsOpen').onclick = () => openDetail(id);
  }

  // Origine de la demande : provenance de la visite et mots clés Google probables (rapprochés par SuiviStats).
  function motsHtml(k) {
    const note = (t) => `<p class="vz-note" style="margin:4px 0">${t}</p>`;
    if (!k || k.status === 'indisponible') return note('Mots clés Google indisponibles pour le moment.');
    if (k.status === 'non_configure') return note('Mots clés Google : la connexion à la Search Console n\'est pas encore configurée.');
    if (k.status === 'sans_propriete') return note('Mots clés Google : ' + ce(k.domain) + ' n\'est pas accessible dans la Search Console.');
    if (k.status === 'aucun_clic') return note((k.ageDays >= 3
      ? 'Mots clés Google : aucun clic de recherche Google enregistré par la Search Console pour cette page ce jour-là. La visite ne vient probablement pas d\'une recherche Google classique, ou la recherche est trop rare pour être communiquée.'
      : 'Mots clés Google : aucun clic correspondant pour l\'instant. Les données peuvent mettre 1 à 3 jours à arriver, rouvre cette fiche plus tard.'));
    if (k.status === 'masque') return note('Mots clés Google : ' + ce(k.totalClicks) + ' clic(s) retrouvé(s), mais Google masque la recherche (trop rare).');
    if (k.status !== 'probable' && k.status !== 'candidats') return '';
    return `<p style="margin:4px 0"><b>${k.status === 'probable' ? 'Recherche Google très probable' : 'Recherches Google possibles'}</b></p>` +
      (k.queries || []).map((q) => `<div>« ${ce(q.query)} » <span class="vz-note">${ce(q.clicks)} clic(s)${q.position ? ' · position ' + String(q.position).replace('.', ',') : ''}</span></div>`).join('') +
      note('Estimation : même jour, même page, même pays, même type d\'appareil.');
  }
  async function loadOrigine(id) {
    try {
      const d = await api('/contacts/' + id + '/origine');
      if (!(d.demandes || []).length || !$('oriBox')) return;
      $('oriBox').innerHTML = d.demandes.map((r) => {
        const v = r.visite;
        if (!v) return `<div class="j"><small>Demande du ${fmtDT(r.cree_le)}</small><span class="vz-note">Visite d'origine introuvable.</span></div>`;
        const prov = r.google ? 'Google' : (v.referrer ? ce(v.referrer) : 'accès direct');
        return `<div class="j"><small>Demande du ${fmtDT(r.cree_le)} · visite du ${fmtDT(v.visited_at)} · ${ce([v.city, v.device].filter(Boolean).join(' · '))}</small>Arrivé via <b>${prov}</b> sur « ${ce(v.page || 'accueil')} »${r.google ? motsHtml(r.mots) : ''}</div>`;
      }).join('');
      $('oriSec').style.display = '';
    } catch (e) { /* bloc facultatif : la fiche reste utilisable sans lui */ }
  }

  async function openDetail(id) {
    modal('<p class="vz-note">Chargement…</p>');
    let d;
    try { d = await api('/contacts/' + id); } catch (e) { modal(`<p>${ce(e.message)}</p><button class="period-btn" onclick="crmClose()">Fermer</button>`); return; }
    cur = d; const c = d.contact;
    const wa = c.telephone ? 'https://wa.me/' + c.telephone.replace(/^0/, '33').replace(/^\+/, '') : '';
    modal(`
      <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start">
        <div><h3 style="margin:0">${ce(nomAff(c))}</h3>
          <span class="crm-badge ${c.statut === 'client' ? 'client signe' : ''}">${c.statut === 'client' ? 'Client' + (c.client_depuis ? ' depuis ' + fmtD(c.client_depuis) : '') + ((c.marque || 'slp') === 'digital' ? '' : ' · ' + etatClient({ ...c, ...compteurs(d) })) : c.statut === 'perdu' ? 'Perdu' + (c.perdu_raison ? ' : ' + ce(c.perdu_raison) : '') : ce(ETAPE_LBL[c.etape] || c.etape)}</span>
          ${c.brevo_le ? `<span class="crm-sub">exporté Brevo ${fmtD(c.brevo_le.slice(0, 10))}</span>` : ''}</div>
        <button class="period-btn" type="button" onclick="crmClose()">✕</button></div>
      <div class="crm-bar" style="margin-top:10px">
        ${c.statut !== 'client' ? '<button class="period-btn" type="button" id="dClient">✅ Passer en client</button>' : '<button class="period-btn" type="button" id="dProsp">↩ Remettre en prospect</button>'}
        ${c.statut !== 'perdu' ? '<button class="period-btn" type="button" id="dPerdu">✖ Perdu</button>' : '<button class="period-btn" type="button" id="dProsp">↩ Remettre en prospect</button>'}
        ${c.telephone ? `<a class="period-btn" style="text-decoration:none" href="tel:${ce(c.telephone)}">📞</a>` : ''}${wa ? `<a class="period-btn" style="text-decoration:none" href="${ce(wa)}" target="_blank" rel="noopener">💬</a>` : ''}${c.email ? `<a class="period-btn" style="text-decoration:none" href="mailto:${ce(c.email)}">✉️</a>` : ''}
      </div>
      <div class="crm-sec"><h4 style="margin:0 0 8px">Fiche</h4>${formHtml({ ...c, ...compteurs(d) })}
        <div class="crm-bar"><button class="period-btn" style="background:var(--amber);color:#1b1300" id="dSave" type="button">Enregistrer</button><span id="dMsg" class="vz-note"></span></div></div>
      <div class="crm-sec" id="oriSec" style="display:none"><h4 style="margin:0 0 8px">Origine de la demande</h4><div id="oriBox"></div></div>
      <div class="crm-sec"><h4 style="margin:0 0 8px">Suivi des échanges</h4>
        <div class="row"><div><label>Type d'échange</label><select id="jType">${opt(TYPES_J, 'appel')}</select></div><div><label>Date et heure de l'échange</label><input id="jWhen" type="datetime-local" value="${nowParis().replace(' ', 'T')}"></div></div>
        <div class="row one"><textarea id="jTxt" rows="7" placeholder="Ce qui s'est dit, ce qui est convenu…"></textarea></div>
        <div class="row"><div><label>Prochaine relance (facultatif)</label><input id="jRel" type="date" value="${plus7()}"></div><div></div></div>
        <button class="period-btn" type="button" id="jAdd">Ajouter au suivi</button>
        <div id="jList">${parDate(d.journal).map((j) => `<div class="j"><small>${fmtDT(quand(j))} · ${ce((TYPES_J.find((t) => t[0] === j.type) || [0, j.type])[1])} <a href="#" data-jd="${j.id}" style="color:var(--pink)">suppr.</a></small>${ce(j.texte)}</div>`).join('') || '<p class="vz-note">Aucun échange noté.</p>'}</div></div>
      ${docSection(d, 'offre', 'Propositions commerciales', d.offres || [], OFFRE_ST, 'envoyee', 'ex. P-2026-007', "Proposition « Envoyée » → le prospect passe à l'étape Proposition envoyée. « Prête à envoyer » : tu peux l'enregistrer avant l'envoi ; elle apparaît dans la section « prêtes à être envoyées » et son montant est compté dans « propositions en attente ».")}
      ${docSection(d, 'devis', 'Devis', d.devis, DEVIS_ST, 'envoye', 'ex. D-2026-014', "Devis « Envoyé » → le prospect passe à l'étape Devis. Devis « Accepté » → il devient client.")}
      <div id="ctrBloc"></div>
      <input type="file" id="fileIn" accept="application/pdf,.pdf" style="display:none">
      <div class="crm-sec"><button class="period-btn" type="button" id="dDel" style="color:var(--pink)">🗑 Supprimer ce contact</button></div>
      <div class="crm-sticky"><button class="period-btn" style="background:var(--amber);color:#1b1300;font-weight:700;flex:1" id="dSave2" type="button">💾 Enregistrer les infos de la fiche</button><span id="dMsg2" class="vz-note"></span></div>`);
    loadOrigine(id);
    const refresh = async () => { const y = $('crmModal').scrollTop; await openDetail(id); $('crmModal').scrollTop = y; load(); };
    // Ville ou code postal corrigé dans le formulaire : la recherche repart toute seule tant que le SIRET est vide
    ['cf_ville', 'cf_code_postal'].forEach((id) => { if ($(id)) $(id).addEventListener('change', () => { if ($('ci_siret') && !$('ci_siret').value.trim() && estMairie($('cf_categorie').value, $('cf_organisation').value)) crmMairie(true); }); });
    if ($('ciMairie') && estMairie(d.contact.categorie, d.contact.organisation) && (!(d.contact.infos || {}).siret || (window.crmEstMairie(d.contact.categorie, d.contact.organisation) && !estMaire(d.contact.infos.sign_qualite)))) crmMairie(true); // mairie sans SIRET ou sans maire : recherche dès l'ouverture
    if (window.slpContratBloc) slpContratBloc($('ctrBloc'), d, () => { refresh(); if (typeof loadActus === 'function') loadActus(); }, viewFile, () => api('/contacts/' + id, { method: 'PUT', body: readForm() })); // contrats de cession (admin-contrat.js)
    const docSubmit = {}; // enregistrement des formulaires « proposition » / « devis » du bas de la fiche (rempli plus bas)
    // « État du dossier » changé : le contrat (ou le devis) de la fiche suit, pour que montants, agenda et liste disent la même chose
    const majDossier = async () => {
      const e = $('dDossier'); if (!e || !e.value) return '';
      const v = e.value, rang = DOSSIER.findIndex((x) => x[0] === v); if (rang === +e.dataset.avant) return '';
      let suivi = false; // vrai si un contrat ou un devis porte l'état : « nouveau » laisse alors l'affichage le suivre tout seul
      const st = v === 'contrat_envoye' ? 'envoye' : v === 'contrat_signe' ? 'signe' : '';
      if (st) {
        const k = (d.contrats || []).filter((x) => x.statut !== 'signe');
        if (k.length > 1) throw new Error('Il y a plusieurs contrats sur cette fiche : ouvre le bon et change son statut.');
        if (st === 'signe' && !confirm(k.length ? "Contrat signé par le client ?\n\nLe montant compte dans les contrats signés et la date est ajoutée ou validée dans l'agenda SLP." : "Aucun contrat n'est enregistré sur cette fiche : seul l'état affiché change, le montant et l'agenda ne bougent pas. Continuer ?")) throw new Error('Rien enregistré : contrat non marqué signé.');
        if (k.length) { suivi = true; if (k[0].statut !== st) await api('/contrats/' + k[0].id, { method: 'PUT', body: { statut: st } }); }
      } else if (v === 'devis') {
        const b = (d.devis || []).filter((x) => x.statut === 'brouillon');
        if (b.length === 1) { suivi = true; await api('/devis/' + b[0].id, { method: 'PUT', body: { statut: 'envoye' } }); }
      }
      return suivi ? 'nouveau' : v;
    };
    const saveFiche = async () => {
      const set = (t) => { $('dMsg').textContent = t; $('dMsg2').textContent = t; };
      try {
        // Une proposition ou un devis en cours de modification (ou saisi) mais pas encore « enregistré » est enregistré en même temps (sinon l'ancien montant restait compté).
        let docSaved = 0;
        for (const k of ['offre', 'devis']) if (docSubmit[k] && docSubmit[k].pending()) { await docSubmit[k].run(); docSaved++; }
        // Un échange tapé mais pas encore « ajouté au suivi » est ajouté en même temps (sinon il était perdu à l'enregistrement de la fiche).
        const txt = $('jTxt') ? $('jTxt').value.trim() : '';
        if (txt) {
          const b = { type: $('jType').value, texte: txt }; if ($('jRel').value) b.date_relance = $('jRel').value; if ($('jWhen').value) b.date_echange = $('jWhen').value;
          await api('/contacts/' + id + '/journal', { method: 'POST', body: b });
        }
        const fiche = readForm(), etatDos = await majDossier();
        if (etatDos) fiche.etape = etatDos;
        await api('/contacts/' + id, { method: 'PUT', body: fiche }); set(txt || docSaved ? 'Enregistré ✓' + (docSaved ? ' (proposition / devis enregistré)' : '') + (txt ? ' (échange ajouté au suivi)' : '') : 'Enregistré ✓');
        if (txt || docSaved || etatDos) refresh(); else load();
        if (etatDos && typeof loadActus === 'function') loadActus();
      }
      catch (e) { set(e.message); }
    };
    $('dSave').onclick = saveFiche;
    $('dSave2').onclick = saveFiche;
    const stat = (statut, raison) => api('/contacts/' + id + '/statut', { method: 'POST', body: { statut, raison } }).then(refresh);
    if ($('dClient')) $('dClient').onclick = () => stat('client');
    if ($('dProsp')) $('dProsp').onclick = () => stat('prospect');
    if ($('dPerdu')) $('dPerdu').onclick = () => { const r = prompt('Raison (facultatif) : prix, date prise, pas de réponse…', ''); if (r !== null) stat('perdu', r); };
    $('jAdd').onclick = async () => {
      const b = { type: $('jType').value, texte: $('jTxt').value }; if ($('jRel').value) b.date_relance = $('jRel').value; if ($('jWhen').value) b.date_echange = $('jWhen').value;
      try { await api('/contacts/' + id + '/journal', { method: 'POST', body: b }); refresh(); } catch (e) { alert(e.message); }
    };
    $('jList').querySelectorAll('[data-jd]').forEach((a) => (a.onclick = async (ev) => { ev.preventDefault(); if (confirm('Supprimer cette ligne du suivi ?')) { await api('/journal/' + a.dataset.jd, { method: 'DELETE' }); refresh(); } }));
    const BASE = { offre: 'offres', devis: 'devis' };
    const editing = { offre: null, devis: null };
    // spectacles au choix : le montant HT de la proposition = la moyenne des lignes « Nom : montant », recalculée à chaque frappe
    const syncChx = () => {
      const ta = $('oChx'), mt = $('oMt'); if (!ta || !mt) return;
      const v = []; ta.value.split(/\r?\n/).forEach((l) => { const i = l.lastIndexOf(':'); if (i < 0) return; const m = parseFloat(l.slice(i + 1).replace(/[\s\u00a0€]/g, '').replace(',', '.')); if (Number.isFinite(m)) v.push(m); });
      const adj = $('oAdj') && $('oAdj').checked;
      if (v.length && !adj) { mt.value = String(Math.round(v.reduce((x, y) => x + y, 0) / v.length * 100) / 100); mt.readOnly = true; mt.title = 'Calculé automatiquement : moyenne des prix du PDF / des spectacles proposés'; }
      else { mt.readOnly = false; mt.title = adj ? 'Prix final ajusté à la main' : ''; }
    };
    if ($('oChx')) $('oChx').oninput = syncChx;
    if ($('oAdj')) $('oAdj').onchange = syncChx;
    if ($('oFile')) $('oFile').onchange = async () => { // PDF choisi : on lit les spectacles et leurs prix, et on remplit le formulaire
      const fl = $('oFile').files[0]; if (!fl) return;
      try {
        const txt = await pdfChoix(await fl.arrayBuffer());
        if (txt && (!$('oChx').value.trim() || confirm('Remplacer les spectacles au choix par ceux du PDF ?\n\n' + txt))) { $('oChx').value = txt; syncChx(); }
        if (!txt) alert("Aucun spectacle avec un prix HT n'a été trouvé dans ce PDF : renseigne-les à la main (un par ligne : Nom : montant).");
      } catch (e) { alert('Lecture automatique du PDF impossible (' + e.message + ') : renseigne les spectacles à la main.'); }
    };
    ['offre', 'devis'].forEach((kind) => {
      const p = kind === 'offre' ? 'o' : 'v';
      // le même formulaire sert à créer et à modifier : editing[kind] = id de l'élément en cours de modification
      const resetForm = () => {
        editing[kind] = null;
        [p + 'Ref', p + 'Mt', p + 'Obj', p + 'File', p + 'Art'].concat(kind === 'offre' ? ['oEvt', 'oEvD', 'oCpl', 'oChx'] : ['vEvt', 'vEvD']).forEach((x) => { $(x).value = ''; });
        $(p + 'St').value = kind === 'offre' ? 'envoyee' : 'envoye';
        if (kind === 'offre') { $('oAdj').checked = false; syncChx(); }
        $(p + 'NewT').textContent = $(p + 'NewT').dataset.def; $(p + 'Add').textContent = $(p + 'Add').dataset.def; $(p + 'Cancel').style.display = 'none';
      };
      $(p + 'Cancel').onclick = resetForm;
      docSubmit[kind] = {
        pending: () => !!editing[kind] || !!($(p + 'Mt').value.trim() || (kind === 'offre' && $('oChx').value.trim()) || $(p + 'Ref').value.trim() || $(p + 'Obj').value.trim()),
        run: async () => {
          const data = Object.assign({ ref: $(p + 'Ref').value, objet: $(p + 'Obj').value, montant_ht: $(p + 'Mt').value, statut: $(p + 'St').value, artiste: $(p + 'Art').value }, kind === 'offre' ? { evenement: $('oEvt').value, date_evenement: $('oEvD').value, complement: $('oCpl').value, choix: $('oChx').value, ajuste: $('oAdj').checked ? 1 : 0 } : { evenement: $('vEvt').value, date_evenement: $('vEvD').value });
          let rid, ag;
          if (editing[kind]) { ag = (await api('/' + BASE[kind] + '/' + editing[kind], { method: 'PUT', body: data })).agenda; rid = editing[kind]; }
          else { const r = await api('/contacts/' + id + '/' + BASE[kind], { method: 'POST', body: data }); rid = r.id; ag = r.agenda; }
          if (ag && ag.ajoute) alert("✅ Ajouté à l'agenda principal de SLP le " + fmtD(ag.date) + (ag.conflit ? ' (attention : date déjà occupée pour ce spectacle)' : ''));
          else if (ag && ag.manque) alert("Devis accepté, mais il manque le spectacle ou la date de l'événement pour l'ajouter à l'agenda SLP. Renseigne-les sur le devis.");
          const f = $(p + 'File').files[0];
          if (f) {
            await upload(kind, rid, f);
            if (kind === 'offre' && !$('oChx').value.trim()) { // les prix du PDF alimentent les calculs
              try { const txt = await pdfChoix(await f.arrayBuffer()); if (txt) await api('/offres/' + rid, { method: 'PUT', body: { choix: txt } }); } catch (e) { /* lecture impossible : montant saisi à la main */ }
            }
          }
        },
      };
      $(p + 'Add').onclick = async () => {
        const btn = $(p + 'Add'); btn.disabled = true;
        try { await docSubmit[kind].run(); refresh(); } catch (e) { alert(e.message); btn.disabled = false; }
      };
    });
    const root = $('crmModal');
    // Acceptation d'une proposition qui en contient plusieurs (spectacles au choix, ou plusieurs propositions pour le même événement) :
    // on choisit celles qui sont acceptées et on peut ajuster le tarif définitif de chacune.
    const num = (v) => { const m = parseFloat(String(v).replace(/[\s\u00a0€]/g, '').replace(',', '.')); return Number.isFinite(m) ? m : null; };
    const parseShows = (t) => { const out = []; String(t || '').split(/\r?\n/).forEach((l) => { const i = l.lastIndexOf(':'); if (i < 0) return; const m = num(l.slice(i + 1)); if (m != null && l.slice(0, i).trim()) out.push({ n: l.slice(0, i).trim(), m }); }); return out; };
    // Récap des offres (celles du PDF, ou les propositions du même événement) : on choisit l'offre retenue, on ajuste le prix si besoin, puis la proposition passe en « Acceptée ».
    async function accepterOffre(o) {
      let shows = parseShows(o.choix);
      if (shows.length < 2) { // pas de liste enregistrée : on relit le PDF joint
        const f = (d.fichiers || []).filter((x) => x.kind === 'offre' && x.parent_id === o.id).sort((a, b) => b.id - a.id)[0];
        if (f) {
          modal('<p class="vz-note">Lecture du PDF…</p>');
          try { const rr = await fetch('/api/admin/crm/fichiers/' + f.id, { headers: { Authorization: 'Bearer ' + token } }); if (rr.ok) { const s2 = parseShows(await pdfChoix(await rr.arrayBuffer())); if (s2.length > shows.length) shows = s2; } } catch (e) { /* PDF illisible */ }
        }
      }
      const evt = (o.evenement || '').trim();
      const sibs = evt ? (d.offres || []).filter((x) => x.id !== o.id && (x.evenement || '').trim() === evt && (x.statut === 'brouillon' || x.statut === 'envoyee')) : [];
      if (shows.length < 2 && !sibs.length) return false;
      const cands = shows.length > 1 ? shows.map((x, i) => ({ key: 's' + i, label: x.n, m: x.m })) : [{ key: 'self', label: o.ref || o.objet || 'Cette proposition', m: o.montant_ht }];
      sibs.forEach((x) => cands.push({ key: 'r' + x.id, label: [x.ref, x.objet, x.artiste].filter(Boolean).join(' · ') || 'Proposition', m: x.montant_ht, sib: x }));
      const sel = {}, fin = {}; cands.forEach((c) => { fin[c.key] = c.m; });
      let multi = false;
      const draw = () => {
        modal(`<div class="kd-t"><h3>Quelle offre est retenue ?</h3><button type="button" class="period-btn" id="acNo">✕ Annuler</button></div>
          <p class="kd-s">${ce(evt || 'Proposition')} — ① choisis l'offre retenue (prix lus dans le PDF), ② ajuste le prix final si besoin, ③ valide : la proposition passe en « Acceptée ».${sibs.length ? ' Les autres propositions du même événement non retenues seront classées refusées.' : ''}</p>
          ${cands.map((c) => { const ch = !!sel[c.key], diff = ch && num(fin[c.key]) !== c.m; return `<div class="ac-r" style="display:flex;gap:10px;align-items:center;margin:9px 0;font-size:1.02rem;padding:6px 8px;border-radius:10px;${ch ? 'background:rgba(34,197,94,.12)' : ''}">
            <label style="display:flex;gap:10px;align-items:center;flex:1;cursor:pointer"><input type="${multi ? 'checkbox' : 'radio'}" name="acSel" data-ac="${c.key}" style="width:auto"${ch ? ' checked' : ''}><span>${ce(c.label)} <small style="color:var(--muted)">prix du PDF : ${c.m != null ? eur(c.m) + ' HT' : '?'}</small></span></label>
            ${ch ? `<span><small>prix final</small> <input data-pr="${c.key}" inputmode="decimal" value="${fin[c.key] != null ? fin[c.key] : ''}" style="width:105px;padding:5px 7px"> <small>€ HT</small>${diff ? ' <small style="color:var(--amber)">✏️ ajusté</small>' : ''}</span>` : ''}</div>`; }).join('')}
          <p class="vz-note"><a href="#" id="acMulti">${multi ? 'Une seule offre retenue' : 'Plusieurs offres retenues'}</a></p>
          <div class="kd-tot"><span>Total accepté</span><span id="acTot"></span></div>
          <div class="crm-bar" style="margin-top:12px"><button type="button" class="period-btn" id="acOk" style="background:var(--amber);color:#1b1300;font-weight:700">✅ Valider et passer en acceptée</button><span class="vz-note" id="acMsg"></span></div>`);
        const box = $('crmModal');
        const tot = () => { let t = 0; cands.forEach((c) => { if (sel[c.key]) t += num(fin[c.key]) || 0; }); $('acTot').textContent = eur(Math.round(t * 100) / 100) + ' HT'; };
        tot();
        box.querySelectorAll('[data-ac]').forEach((x) => (x.onchange = () => { if (!multi) Object.keys(sel).forEach((k) => delete sel[k]); sel[x.dataset.ac] = x.checked; if (multi && !x.checked) delete sel[x.dataset.ac]; draw(); }));
        box.querySelectorAll('[data-pr]').forEach((x) => (x.oninput = () => { fin[x.dataset.pr] = x.value; tot(); }, x.onchange = () => draw()));
        $('acMulti').onclick = (ev) => { ev.preventDefault(); multi = !multi; if (!multi) { const k = Object.keys(sel)[0]; Object.keys(sel).forEach((x) => delete sel[x]); if (k) sel[k] = true; } draw(); };
        $('acNo').onclick = () => refresh();
        $('acOk').onclick = async () => {
          const chosen = cands.filter((c) => sel[c.key]);
          if (!chosen.length) { $('acMsg').textContent = "Choisis l'offre retenue."; return; }
          if (chosen.some((c) => num(fin[c.key]) == null)) { $('acMsg').textContent = 'Indique le prix final de chaque offre retenue.'; return; }
          $('acOk').disabled = true;
          try {
            const mine = chosen.filter((c) => !c.sib);
            const ajuste = mine.some((c) => num(fin[c.key]) !== c.m) ? 1 : 0;
            if (shows.length > 1) {
              if (mine.length) await api('/offres/' + o.id, { method: 'PUT', body: { statut: 'acceptee', choix: shows.map((x) => x.n + ' : ' + x.m).join('\n'), ajuste, choix_ok: mine.map((c) => ({ n: c.label, m: num(fin[c.key]) })) } });
              else await api('/offres/' + o.id, { method: 'PUT', body: { statut: 'refusee' } });
            } else if (mine.length) await api('/offres/' + o.id, { method: 'PUT', body: { statut: 'acceptee', montant_ht: num(fin.self), ajuste } });
            else await api('/offres/' + o.id, { method: 'PUT', body: { statut: 'refusee' } });
            for (const c of cands.filter((x) => x.sib)) await api('/offres/' + c.sib.id, { method: 'PUT', body: sel[c.key] ? { statut: 'acceptee', montant_ht: num(fin[c.key]), ajuste: num(fin[c.key]) !== c.m ? 1 : 0 } : { statut: 'refusee' } });
            refresh();
          } catch (e) { $('acMsg').textContent = e.message; $('acOk').disabled = false; }
        };
      };
      draw();
      return true;
    }
    root.querySelectorAll('select[data-st]').forEach((sel) => (sel.onchange = async () => {
      const [k, pid] = sel.dataset.st.split(':');
      if (k === 'offre' && sel.value === 'acceptee') { const o = (d.offres || []).find((x) => String(x.id) === pid); if (o && await accepterOffre(o)) return; }
      await api('/' + BASE[k] + '/' + pid, { method: 'PUT', body: { statut: sel.value } }); refresh();
    }));
    root.querySelectorAll('[data-del]').forEach((a) => (a.onclick = async (ev) => { ev.preventDefault(); const [k, pid] = a.dataset.del.split(':'); if (confirm('Supprimer ' + (k === 'devis' ? 'ce devis' : 'cette proposition') + ' et ses PDF ?')) { await api('/' + BASE[k] + '/' + pid, { method: 'DELETE' }); refresh(); } }));
    // « modifier » : remet la proposition (ou le devis) dans le formulaire du bas, tous les champs sont modifiables
    root.querySelectorAll('[data-edit]').forEach((a) => (a.onclick = (ev) => {
      ev.preventDefault();
      const [k, eid] = a.dataset.edit.split(':'), p = k === 'offre' ? 'o' : 'v';
      const o = ((k === 'offre' ? d.offres : d.devis) || []).find((x) => String(x.id) === eid); if (!o) return;
      $(p + 'Ref').value = o.ref || ''; $(p + 'Obj').value = o.objet || ''; $(p + 'Mt').value = o.montant_ht != null ? o.montant_ht : ''; $(p + 'St').value = o.statut;
      $(p + 'Art').value = o.artiste || '';
      if (k === 'offre') { $('oEvt').value = o.evenement || ''; $('oEvD').value = o.date_evenement || ''; $('oCpl').value = o.complement || ''; $('oChx').value = o.choix || ''; $('oAdj').checked = !!o.ajuste; syncChx(); if (o.choix_ok) { $('oMt').readOnly = false; $('oMt').title = 'Tarif définitif (modifiable)'; } }
      else { $('vEvt').value = o.evenement || ''; $('vEvD').value = o.date_evenement || ''; }
      editing[k] = o.id;
      $(p + 'NewT').textContent = '✏️ Modification : ' + (o.ref || (k === 'offre' ? 'proposition' : 'devis')); $(p + 'Add').textContent = '💾 Enregistrer les modifications'; $(p + 'Cancel').style.display = '';
      $(p + 'NewT').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }));
    root.querySelectorAll('[data-fx]').forEach((a) => (a.onclick = async (ev) => {
      ev.preventDefault();
      const [fid, oid] = a.dataset.fx.split(':'); const old = a.textContent; a.textContent = '… lecture du PDF';
      try {
        const rr = await fetch('/api/admin/crm/fichiers/' + fid, { headers: { Authorization: 'Bearer ' + token } });
        if (!rr.ok) throw new Error('Erreur ' + rr.status);
        const txt = await pdfChoix(await rr.arrayBuffer());
        if (!txt) { alert("Aucun spectacle avec un prix HT n'a été trouvé dans ce PDF."); a.textContent = old; return; }
        if (!confirm('Spectacles trouvés dans le PDF :\n\n' + txt + '\n\nLes enregistrer dans la proposition ? Le montant HT deviendra leur moyenne.')) { a.textContent = old; return; }
        await api('/offres/' + oid, { method: 'PUT', body: { choix: txt } });
        refresh();
      } catch (e) { alert('Lecture du PDF impossible : ' + e.message); a.textContent = old; }
    }));
    root.querySelectorAll('[data-fv]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); viewFile(a.dataset.fv, a.dataset.fn); }));
    root.querySelectorAll('[data-fd]').forEach((a) => (a.onclick = async (ev) => { ev.preventDefault(); if (confirm('Retirer ce PDF ?')) { await api('/fichiers/' + a.dataset.fd, { method: 'DELETE' }); refresh(); } }));
    let pend = null;
    // « Voir » : ouvre le PDF le plus récent de l'élément ; s'il n'y en a pas, propose d'en joindre un.
    root.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => {
      const [k, pid] = b.dataset.view.split(':');
      const fs = (d.fichiers || []).filter((f) => f.kind === k && String(f.parent_id) === pid);
      if (fs.length) { const f = fs[fs.length - 1]; viewFile(f.id, f.nom); return; }
      if (confirm('Aucun PDF n\'est joint à ' + (k === 'devis' ? 'ce devis' : 'cette proposition') + '. En joindre un maintenant ?')) { pend = { kind: k, id: +pid }; $('fileIn').value = ''; $('fileIn').click(); }
    }));
    root.querySelectorAll('[data-up]').forEach((b) => (b.onclick = () => { const [k, pid] = b.dataset.up.split(':'); pend = { kind: k, id: +pid }; $('fileIn').value = ''; $('fileIn').click(); }));
    $('fileIn').onchange = async () => {
      const f = $('fileIn').files[0]; if (!f || !pend) return;
      try { await upload(pend.kind, pend.id, f); refresh(); } catch (e) { alert(e.message); }
    };
    $('dDel').onclick = async () => { if (confirm('Supprimer définitivement ce contact, son suivi et ses devis ?')) { await api('/contacts/' + id, { method: 'DELETE' }); closeModal(); load(); } };
  }

  // ---- Import : demandes du site + fichier CSV ----
  function parseCsv(text) {
    text = text.replace(/^﻿/, '');
    const first = text.split(/\r?\n/)[0] || '';
    const sep = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : (first.includes('\t') ? '\t' : ',');
    const rows = []; let row = [], cell = '', inQ = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQ) { if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else inQ = false; } else cell += ch; }
      else if (ch === '"') inQ = true;
      else if (ch === sep) { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell || row.length) { row.push(cell); rows.push(row); }
    return rows.filter((r) => r.some((x) => x.trim()));
  }
  const ALIAS = {
    organisation: ['organisation', 'société', 'societe', 'entreprise', 'structure', 'raison sociale', 'collectivité', 'mairie', 'nom de la structure'],
    prenom: ['prenom', 'prénom', 'firstname', 'first name'], nom: ['nom', 'lastname', 'last name', 'nom de famille'],
    email: ['email', 'e-mail', 'mail', 'courriel', 'adresse email'], telephone: ['telephone', 'téléphone', 'tel', 'tél', 'mobile', 'portable', 'sms', 'phone'],
    ville: ['ville', 'commune', 'city'], code_postal: ['code_postal', 'code postal', 'cp', 'codepostal', 'zip'], departement: ['departement', 'département', 'dept'],
    categorie: ['categorie', 'catégorie', 'type'], fonction: ['fonction', 'poste', 'job_title', 'titre'], notes: ['notes', 'note', 'commentaire', 'commentaires', 'remarques'],
    source: ['source'], evenement: ['evenement', 'événement', 'besoin'], budget: ['budget'],
  };
  function mapRows(rows) {
    const head = rows[0].map((h) => h.trim().toLowerCase());
    const idx = {};
    Object.entries(ALIAS).forEach(([k, names]) => { const i = head.findIndex((h) => names.includes(h)); if (i >= 0) idx[k] = i; });
    return rows.slice(1).map((r) => { const o = {}; Object.entries(idx).forEach(([k, i]) => { o[k] = (r[i] || '').trim(); }); return o; });
  }

  function openImport() {
    modal(`<h3 style="margin-top:0">Importer des contacts</h3>
      <div class="vz-card"><b>Demandes reçues par le site</b>
        <p class="vz-note">Crée un prospect pour chaque demande du formulaire de contact (une seule fois chacune, sans doublon).</p>
        <button class="period-btn" type="button" id="iSite">Importer les demandes du site</button></div>
      <div class="vz-card"><b>Fichier CSV / Excel enregistré en CSV</b>
        <p class="vz-note">Colonnes reconnues : organisation, prénom, nom, email, téléphone, ville, code postal, catégorie, notes… Les emails déjà présents sont ignorés.</p>
        <select id="iStatut"><option value="prospect">Ce sont des prospects</option><option value="client">Ce sont des clients</option></select>
        <input type="file" id="iFile" accept=".csv,.txt,text/csv" style="margin-top:8px;width:100%">
        <div id="iPrev" class="vz-note" style="margin:8px 0"></div>
        <button class="period-btn" type="button" id="iGo" style="display:none">Lancer l'import</button></div>
      <div id="iMsg" class="vz-note"></div>
      <button class="period-btn" type="button" onclick="crmClose()">Fermer</button>`);
    let rows = [];
    $('iSite').onclick = async () => { $('iMsg').textContent = 'Import…'; try { const r = await api('/import-site', { method: 'POST', body: {} }); $('iMsg').textContent = `${r.ajoutes} nouveau(x) prospect(s), ${r.existants} demande(s) rattachée(s) à une fiche existante.`; load(); } catch (e) { $('iMsg').textContent = e.message; } };
    $('iFile').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      rows = mapRows(parseCsv(await f.text()));
      $('iPrev').textContent = rows.length ? `${rows.length} ligne(s) lues. Exemple : ${Object.values(rows[0]).filter(Boolean).slice(0, 4).join(' · ')}` : 'Aucune ligne reconnue (vérifie la ligne d\'en-tête).';
      $('iGo').style.display = rows.length ? '' : 'none';
    };
    $('iGo').onclick = async () => {
      $('iMsg').textContent = 'Import en cours…'; let tot = { ajoutes: 0, doublons: 0, vides: 0 };
      try { for (let i = 0; i < rows.length; i += 300) { const r = await api('/import', { method: 'POST', body: { rows: rows.slice(i, i + 300), statut: $('iStatut').value, marque } }); tot.ajoutes += r.ajoutes; tot.doublons += r.doublons; tot.vides += r.vides; $('iMsg').textContent = `${i + 300 >= rows.length ? 'Terminé' : 'En cours'} : ${tot.ajoutes} ajoutés, ${tot.doublons} doublons ignorés.`; }
        load(); } catch (e) { $('iMsg').textContent = e.message; }
    };
  }

  // ---- Export CSV pour Brevo ----
  function openExport() {
    const depts = [...new Set(all.filter(isMarque).map((c) => c.departement).filter(Boolean))].sort();
    modal(`<h3 style="margin-top:0">Export pour Brevo : ${marque === 'digital' ? 'SLP Digital' : 'SLP Sound Light Prod'}</h3>
      <p class="vz-note">Génère un fichier CSV (EMAIL, PRENOM, NOM, ORGANISATION, CATEGORIE, DEPARTEMENT, CODE_POSTAL, CITY, SMS) à importer dans Brevo → Contacts → Importer, vers la liste de ton choix. Les contacts sans email, « perdus » ou marqués « ne pas inclure dans les mailings » sont exclus.</p>
      <div class="row"><div><label>Qui ?</label><select id="xSt"><option value="prospect">Prospects</option><option value="client">Clients</option><option value="all">Prospects + clients</option></select></div>
        <div><label>Étape (prospects)</label><select id="xEt"><option value="">Toutes</option>${opt(ETAPES, '')}</select></div></div>
      <div class="row"><div><label>Département</label><select id="xDp"><option value="">Tous</option>${opt(depts, '')}</select></div>
        <div><label>Catégorie</label><select id="xCt"><option value="">Toutes</option>${opt(CATEGORIES, '')}</select></div></div>
      <label style="display:block;margin:6px 0"><input type="checkbox" id="xMark" style="width:auto" checked> Marquer ces contacts comme « exportés vers Brevo » (affiché sur leur fiche)</label>
      <div class="crm-bar"><button class="period-btn" style="background:var(--amber);color:#1b1300" type="button" id="xGo">⬇ Télécharger le CSV</button><button class="period-btn" type="button" onclick="crmClose()">Annuler</button></div>
      <div id="xMsg" class="vz-note"></div>`);
    $('xGo').onclick = async () => {
      const p = new URLSearchParams(); p.set('statut', $('xSt').value); p.set('marque', marque);
      if ($('xEt').value) p.set('etape', $('xEt').value); if ($('xDp').value) p.set('dept', $('xDp').value); if ($('xCt').value) p.set('categorie', $('xCt').value);
      if ($('xMark').checked) p.set('mark', '1');
      try {
        const r = await api('/export?' + p.toString(), { raw: true }); if (!r.ok) throw new Error('Erreur ' + r.status);
        const n = r.headers.get('X-Nb-Contacts'); const blob = await r.blob();
        if (n === '0') { $('xMsg').textContent = 'Aucun contact avec email pour ce filtre.'; return; }
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
        a.download = (r.headers.get('Content-Disposition') || '').match(/filename="([^"]+)"/)?.[1] || 'contacts-slp.csv';
        document.body.appendChild(a); a.click(); a.remove();
        $('xMsg').textContent = `${n} contact(s) exporté(s). Dans Brevo : Contacts → Importer → Fichier, puis choisis ta liste.`; load();
      } catch (e) { $('xMsg').textContent = e.message; }
    };
  }


  // ===== Onglet « Propositions & dates » : tout ce qui est proposé, pour quel événement, et envoyé quand =====
  let props = [], pSeg = 'suivre', pQ = '';
  const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  const PST = { brouillon: ['À envoyer', '#f59e0b'], envoyee: ['Envoyée', '#a855f7'], acceptee: ['Acceptée', '#22c55e'], refusee: ['Refusée', '#ef4444'] };
  const joursDepuis = (d) => (d ? Math.floor((Date.parse(today()) - Date.parse(d)) / 86400000) : null);
  const dEvt = (o) => o.date_evenement || o.contact_date_evenement || '';
  const lieu = (o) => o.organisation || o.ville || [o.prenom, o.nom].filter(Boolean).join(' ') || 'Sans nom';
  function propStyle() {
    if (document.getElementById('crmPropStyle')) return;
    const s = document.createElement('style'); s.id = 'crmPropStyle';
    s.textContent = `
    #tab-crmprop .crm-kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:14px 0}
    #tab-crmprop .crm-kpi{background:var(--ink-2);border:1px solid var(--line);border-radius:14px;padding:14px 16px;display:flex;flex-direction:column;gap:4px}
    #tab-crmprop .crm-kpi b{font-family:'Space Grotesk',sans-serif;font-size:1.8rem;line-height:1.1;color:var(--paper)}
    #tab-crmprop .crm-kpi b small{font-size:.9rem;color:var(--amber)}
    #tab-crmprop .crm-kpi span{font-size:.95rem;color:var(--muted)}
    #tab-crmprop .crm-seg{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}
    #tab-crmprop .crm-seg .period-btn.on{background:var(--amber);color:#1b1300;border-color:var(--amber);font-weight:700}
    #tab-crmprop input[type=search]{background:var(--ink-2);border:1px solid var(--line);color:var(--paper);border-radius:12px;padding:10px 14px;font-size:1rem}
    #tab-crmprop .pm-h{margin:22px 0 8px;font-size:1.15rem;text-transform:capitalize;color:var(--amber);font-family:'Space Grotesk',sans-serif}
    #tab-crmprop .pm-r{display:grid;grid-template-columns:120px 1.5fr 1.4fr 110px 190px 60px;gap:10px;align-items:center;padding:11px 14px;border:1px solid var(--line);border-left:4px solid var(--c,#888);border-radius:12px;background:var(--ink-2);margin-bottom:6px;cursor:pointer}
    #tab-crmprop .pm-r:hover{background:var(--ink-3,#1c1f2a)}
    #tab-crmprop .pm-r b{color:var(--paper)}
    #tab-crmprop .pm-r small{display:block;color:var(--muted);font-size:.82rem;margin-top:2px}
    #tab-crmprop .pm-d{font-family:'Space Grotesk',sans-serif;font-size:1.05rem}
    #tab-crmprop .pm-m{text-align:right;font-family:'Space Grotesk',sans-serif;font-weight:700;color:var(--paper)}
    #tab-crmprop .pm-st{display:inline-block;padding:2px 10px;border-radius:999px;font-size:.78rem;font-weight:700;color:#10131c;background:var(--c,#888)}
    #tab-crmprop .pm-late{color:#ff6b6b;font-weight:700}
    #tab-crmprop .pm-pdf{color:var(--blue);text-decoration:none;font-weight:700;text-align:center}
    @media (max-width:820px){#tab-crmprop .pm-r{grid-template-columns:1fr 1fr}#tab-crmprop .pm-m{text-align:left}}`;
    document.head.appendChild(s);
  }
  function propRender() {
    const t = $('crmPropList'); if (!t) return;
    const base = props.filter((o) => (o.marque || 'slp') === 'slp');
    const enAtt = base.filter((o) => o.statut === 'brouillon' || o.statut === 'envoyee');
    const total = moyParEvt(enAtt).reduce((x, g) => x + g.avg, 0); // même événement = propositions au choix : la moyenne est comptée, comme dans la liste des contacts
    const aRelancer = base.filter((o) => o.statut === 'envoyee' && joursDepuis(o.date_envoi) >= 7).length;
    const kpi = (v, l, k) => `<div class="crm-kpi" data-k="${k}" style="cursor:pointer${pSeg === k ? ';outline:2px solid var(--accent,#2563eb)' : ''}" title="Cliquer pour voir le détail"><b>${v}</b><span>${l}</span></div>`;
    $('crmPropStats').innerHTML = kpi(base.filter((o) => o.statut === 'envoyee').length, 'envoyées, en attente de réponse', 'envoyee') + kpi(base.filter((o) => o.statut === 'brouillon').length, 'prêtes / à envoyer', 'brouillon')
      + kpi(eur(total) + ' <small>HT</small>', 'montant en attente', 'montant') + kpi(aRelancer, 'sans réponse depuis 7 jours et +', 'relancer') + kpi(base.filter((o) => o.statut === 'acceptee').length, 'acceptées', 'acceptee');
    $('crmPropStats').querySelectorAll('[data-k]').forEach((b) => (b.onclick = () => { pSeg = pSeg === b.dataset.k ? 'suivre' : b.dataset.k; propRender(); }));
    const segs = [['suivre', 'En cours (' + enAtt.length + ')'], ['acceptee', 'Acceptées'], ['refusee', 'Refusées'], ['toutes', 'Toutes (' + base.length + ')']];
    $('crmPropSeg').innerHTML = segs.map(([k, l]) => `<button type="button" class="period-btn${pSeg === k ? ' on' : ''}" data-s="${k}">${l}</button>`).join('');
    $('crmPropSeg').querySelectorAll('button').forEach((b) => (b.onclick = () => { pSeg = b.dataset.s; propRender(); }));
    const rows = base.filter((o) => (pSeg === 'toutes' ? true : (pSeg === 'suivre' || pSeg === 'montant') ? (o.statut === 'brouillon' || o.statut === 'envoyee') : pSeg === 'relancer' ? (o.statut === 'envoyee' && joursDepuis(o.date_envoi) >= 7) : o.statut === pSeg)
      && (!pQ || [lieu(o), o.ville, o.objet, o.evenement, o.contact_evenement, o.ref].join(' ').toLowerCase().includes(pQ)))
      .sort((a, b) => (dEvt(a) || '9999').localeCompare(dEvt(b) || '9999') || (a.date_envoi || '').localeCompare(b.date_envoi || '') || a.id - b.id);
    if (!rows.length) { t.innerHTML = '<p class="vz-note">Aucune proposition dans cette vue.</p>'; return; }
    let html = '', mois = null;
    if (pSeg === 'montant') { // détail du montant en attente : un montant compté par événement (la moyenne si propositions au choix)
      const lst = moyParEvt(rows);
      html += `<div class="vz-card" style="margin:8px 0"><b>Détail du montant en attente : ${eur(lst.reduce((x, g) => x + g.avg, 0))} HT</b>` + lst.map((g) => { const o = g.items[0]; return `<div style="display:flex;justify-content:space-between;gap:10px;padding:5px 0;border-top:1px solid var(--line)"><span>${ce(lieu(o))}${o.evenement || o.contact_evenement ? ' · ' + ce(o.evenement || o.contact_evenement) : ''}${g.items.length > 1 ? ` <small>(moyenne de ${g.items.length} propositions)</small>` : ''}</span><b>${g.items.some((x) => x.montant_ht != null) ? eur(g.avg) + ' HT' : 'montant ?'}</b></div>`; }).join('') + '</div>';
    }
    rows.forEach((o) => {
      const d = dEvt(o), m = d ? MOIS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4) : "Date d'événement non renseignée";
      if (m !== mois) { mois = m; html += `<h3 class="pm-h">${ce(m)}</h3>`; }
      const [lbl, col] = PST[o.statut] || [o.statut, '#888'];
      const j = o.statut === 'envoyee' ? joursDepuis(o.date_envoi) : null;
      const sent = o.date_envoi ? 'envoyée le ' + fmtD(o.date_envoi) + (j != null && o.statut === 'envoyee' ? ` · <span class="${j >= 7 ? 'pm-late' : ''}">il y a ${j} j</span>` : '') : (o.statut === 'brouillon' ? 'pas encore envoyée' : '');
      html += `<div class="pm-r" style="--c:${col}" data-c="${o.contact_id}">
        <div class="pm-d">${d ? fmtD(d) : '—'}<small>${o.evenement || o.contact_evenement ? ce(o.evenement || o.contact_evenement) : 'événement'}</small></div>
        <div><b>${ce(lieu(o))}</b>${o.ville && o.organisation ? `<small>${ce(o.ville)}</small>` : ''}</div>
        <div>${ce(o.objet || o.ref || 'Proposition')}${o.ref && o.objet ? `<small>${ce(o.ref)}</small>` : ''}${o.complement ? `<small>${ce(o.complement)}</small>` : ''}</div>
        <div class="pm-m">${o.montant_ht != null ? eur(o.montant_ht) + ' HT' : 'montant ?'}</div>
        <div><span class="pm-st">${lbl}</span><small>${sent}</small></div>
        <div>${o.pdf_id ? `<a class="pm-pdf" href="#" data-pdf="${o.pdf_id}" data-nom="${ce(o.pdf_nom)}">👁 PDF</a>` : ''}</div></div>`;
    });
    t.innerHTML = html;
    t.querySelectorAll('.pm-r').forEach((r) => (r.onclick = () => openDetail(+r.dataset.c)));
    t.querySelectorAll('[data-pdf]').forEach((a) => (a.onclick = (ev) => { ev.preventDefault(); ev.stopPropagation(); viewFile(a.dataset.pdf, a.dataset.nom); }));
  }
  async function propLoad() {
    try { props = (await api('/offres-liste')).offres; propRender(); }
    catch (e) { $('crmPropList').innerHTML = `<p class="vz-note">Erreur : ${ce(e.message)}</p>`; }
  }
  window.crmPropOpen = function () {
    if (!ready) { build(); ready = true; load(); }
    propStyle();
    const t = $('tab-crmprop');
    if (!$('crmPropList')) {
      t.innerHTML = `<h2>Propositions & dates</h2>
        <p class="vz-sub">Toutes les propositions commerciales : ce que tu proposes, pour quel événement (date), et quand elle a été envoyée. Classées par date d'événement ; clique sur une ligne pour ouvrir la fiche du contact.</p>
        <div id="crmPropStats" class="crm-kpis"></div><div class="crm-seg" id="crmPropSeg"></div>
        <input id="crmPropQ" type="search" placeholder="Rechercher (commune, événement, spectacle…)" style="width:100%;max-width:420px;margin:6px 0 4px"><div id="crmPropList"><p class="vz-note">Chargement…</p></div>`;
      $('crmPropQ').oninput = (e) => { pQ = e.target.value.trim().toLowerCase(); propRender(); };
    }
    return propLoad();
  };

  // Planning général : rappels / rendez-vous téléphoniques des prospects et clients (date de relance de la fiche)
  window.crmRelances = async function () {
    const j = await api('/contacts');
    return (j.contacts || []).filter((c) => (c.marque || 'slp') === 'slp' && c.statut !== 'perdu' && c.date_relance && /^\d{4}-\d{2}-\d{2}/.test(c.date_relance))
      .map((c) => ({ id: c.id, date: c.date_relance.slice(0, 10), nom: nomAff(c), tel: c.telephone || '', action: c.prochaine_action || '', evt: c.evenement || '' }));
  };
  window.crmFiche = async function (id) { if (!ready) { build(); ready = true; await load(); } await openDetail(id); };

  window.crmNew = function () { if (!ready) { build(); ready = true; } load(); openForm(null); };
  window.crmOpen = function () { if (!ready) { build(); ready = true; } return load(); };
  window.crmView = function (v) { vue = v; filtreEtape = ''; if (ready) render(); };
})();

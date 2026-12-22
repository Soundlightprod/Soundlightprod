// Statistiques Meta de l'admin SLP : comptes Facebook et Instagram (SLP, SLP Store, SLP Digital) et publicités.
// Un seul secret à poser sur le Worker soundlightprodv2 : META_ACCESS_TOKEN (utilisateur système, lecture seule).
//   Autorisations : pages_show_list, pages_read_engagement, read_insights, instagram_basic, instagram_manage_insights, ads_read
// Sans ce secret, seuls les abonnés remontent, repris de l'appli de publications (base SOCIAL_DB, lue sans jamais y écrire).

const API = "https://graph.facebook.com/v27.0/";
const PAGES = { "1225517957316922": "", "1412745488584871": "store-", "1514941955025863": "digital-" };
const MARQUES = { soundlightprod: "", store: "store-", digital: "digital-" };
const COMPTE_PUB = "act_387269805728794";
const CAMPAGNES = { "120255234057430184": "slp-2027", "120255234676720184": "digital-tpe" };
const RESEAUX = ["facebook", "instagram"];

const jourParis = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit" }).format(d || new Date());
const entier = (v) => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));

async function meta(token, chemin, params = {}) {
  const r = await fetch(API + chemin + "?" + new URLSearchParams(params), { headers: { Authorization: "Bearer " + token } });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) { const e = new Error((j.error && j.error.message) || "Meta ne répond pas (" + r.status + ")"); e.code = j.error && j.error.code; throw e; }
  return j;
}
// Une statistique absente ou refusée ne bloque pas les autres
async function mesure(token, chemin, params) {
  try {
    const d = (await meta(token, chemin + "/insights", params)).data || [], o = {};
    for (const x of d) { const v = x.total_value ? x.total_value.value : x.values && x.values.length ? x.values[x.values.length - 1].value : null; o[x.name] = entier(v); }
    return o;
  } catch (e) {
    const noms = params.metric.split(",");
    if (noms.length === 1 || e.code !== 100) return { _err: e.message };
    // une mesure retirée par Meta fait échouer tout le lot : on les demande alors une par une
    const l = await Promise.all(noms.map((m) => mesure(token, chemin, { ...params, metric: m })));
    return Object.assign({}, ...l);
  }
}

export async function preparePubCouts(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS pub_couts (campagne TEXT NOT NULL, jour TEXT NOT NULL, depense REAL NOT NULL DEFAULT 0, impressions INTEGER NOT NULL DEFAULT 0, clics INTEGER NOT NULL DEFAULT 0, maj_le TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (campagne, jour))").run();
  try { await env.DB.prepare("ALTER TABLE pub_couts ADD COLUMN nom TEXT").run(); } catch (e) { /* colonne déjà là */ }
}

// Abonnés relevés par l'appli de publications : un relevé automatique n'écrase jamais une saisie manuelle
export async function reprendAbonnes(env) {
  if (!env.SOCIAL_DB) return 0;
  const { results } = await env.SOCIAL_DB.prepare("SELECT brand, network, followers, captured_at FROM account_metrics_snapshots WHERE followers IS NOT NULL AND captured_at >= datetime('now', '-15 days') ORDER BY id").all();
  const derniers = {};
  for (const r of results || []) {
    if (!(r.brand in MARQUES) || !RESEAUX.includes(r.network)) continue;
    derniers[jourParis(new Date(r.captured_at.replace(" ", "T") + "Z")) + "|" + MARQUES[r.brand] + r.network] = r.followers;
  }
  const l = Object.entries(derniers).map(([k, n]) => env.DB.prepare("INSERT INTO social_stats (day, platform, followers, source) VALUES (?, ?, ?, 'outil') ON CONFLICT(day, platform) DO UPDATE SET followers = excluded.followers WHERE source = 'outil'").bind(...k.split("|"), n));
  if (l.length) await env.DB.batch(l);
  return l.length;
}

async function releveComptes(env, token, enregistre) {
  const out = {}, jour = jourParis(), fin = Math.floor(Date.now() / 1000), debut = fin - 28 * 86400;
  const pages = (await meta(token, "me/accounts", { fields: "id,name,access_token,followers_count,fan_count,instagram_business_account{id,username,followers_count}", limit: "50" })).data || [];
  const vues = pages.filter((p) => p.id in PAGES);
  if (!vues.length) throw new Error("La clé ne donne accès à aucune des pages SLP. Il faut les attribuer à l'utilisateur système.");
  for (const p of vues) {
    const pre = PAGES[p.id], t = p.access_token || token;
    try {
      const a = await mesure(t, p.id, { metric: "page_media_view,page_total_media_view_unique", period: "days_28" });
      const b = await mesure(t, p.id, { metric: "page_actions_post_reactions_like_total,page_post_engagements", period: "days_28" });
      const note = [b.page_post_engagements != null ? b.page_post_engagements + " interactions" : "", a._err ? "vues : " + a._err : ""].filter(Boolean).join(" ; ");
      await enregistre(env, jour, pre + "facebook", { followers: entier(p.followers_count ?? p.fan_count), views: a.page_media_view ?? null, reach: a.page_total_media_view_unique ?? null, likes: b.page_actions_post_reactions_like_total ?? null, note: note || null });
      out[pre + "facebook"] = a._err || "ok";
    } catch (e) { out[pre + "facebook"] = e.message; }
    const ig = p.instagram_business_account;
    if (!ig) continue;
    try {
      const a = await mesure(t, ig.id, { metric: "reach,views,likes,shares,total_interactions", period: "day", metric_type: "total_value", since: String(debut), until: String(fin) });
      const note = [a.total_interactions != null ? a.total_interactions + " interactions" : "", a._err ? "vues : " + a._err : ""].filter(Boolean).join(" ; ");
      await enregistre(env, jour, pre + "instagram", { followers: entier(ig.followers_count), reach: a.reach ?? null, views: a.views ?? null, likes: a.likes ?? null, shares: a.shares ?? null, note: note || null });
      out[pre + "instagram"] = a._err || "ok";
    } catch (e) { out[pre + "instagram"] = e.message; }
  }
  return out;
}

const cleCampagne = (id, nom) => CAMPAGNES[id] || (/\b(store|boutique)\b/i.test(nom) ? "store" : "c" + id);
async function relevePubs(env, token) {
  await preparePubCouts(env);
  // 35 jours glissants : Meta corrige ses chiffres après coup
  const depuis = jourParis(new Date(Date.now() - 35 * 864e5)), jours = {};
  let apres = "";
  for (let i = 0; i < 10; i++) {
    const j = await meta(token, COMPTE_PUB + "/insights", { level: "campaign", time_increment: "1", fields: "campaign_id,campaign_name,spend,impressions,inline_link_clicks", time_range: JSON.stringify({ since: depuis, until: jourParis() }), limit: "200", ...(apres ? { after: apres } : {}) });
    for (const x of j.data || []) {
      const c = cleCampagne(x.campaign_id, x.campaign_name || ""), k = c + "|" + x.date_start, o = (jours[k] ??= { c, d: x.date_start, nom: x.campaign_name || "", s: 0, i: 0, l: 0 });
      o.s += Number(x.spend) || 0; o.i += Number(x.impressions) || 0; o.l += Number(x.inline_link_clicks) || 0;
    }
    apres = j.paging && j.paging.next && j.paging.cursors ? j.paging.cursors.after : "";
    if (!apres) break;
  }
  const l = Object.values(jours).map((o) => env.DB.prepare("INSERT INTO pub_couts (campagne, jour, depense, impressions, clics, nom) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(campagne, jour) DO UPDATE SET depense = excluded.depense, impressions = excluded.impressions, clics = excluded.clics, nom = excluded.nom, maj_le = datetime('now')").bind(o.c, o.d, Math.round(o.s * 100) / 100, o.i, o.l, o.nom));
  if (l.length) await env.DB.batch(l);
  return l.length;
}

const clair = (e) => (e.code === 190 ? "la clé Meta n'est plus valable, il faut en créer une nouvelle" : [10, 200, 294].includes(e.code) ? "la clé Meta n'a pas l'autorisation nécessaire" : e.message);
// Relevé complet ; le résultat est gardé (platform = 'etat') pour l'afficher dans l'admin
export async function releveMeta(env, enregistre) {
  const r = { comptes: {}, pubs: null, erreurs: [] };
  try { r.repris = await reprendAbonnes(env); } catch (e) { r.erreurs.push("Appli de publications : " + e.message); }
  if (env.META_ACCESS_TOKEN) {
    const token = String(env.META_ACCESS_TOKEN).trim();
    try { r.comptes = await releveComptes(env, token, enregistre); for (const [k, v] of Object.entries(r.comptes)) if (v !== "ok") r.erreurs.push(k + " : " + v); } catch (e) { r.erreurs.push("Comptes : " + clair(e)); }
    try { r.pubs = await relevePubs(env, token); } catch (e) { r.erreurs.push("Publicités : " + clair(e)); }
  }
  await env.DB.prepare("INSERT OR REPLACE INTO social_stats (day, platform, source, note) VALUES ('0000-00-00', 'etat', 'auto', ?)").bind(JSON.stringify({ le: new Date().toISOString(), cle: !!env.META_ACCESS_TOKEN, pubs: r.pubs, erreurs: r.erreurs })).run();
  return r;
}

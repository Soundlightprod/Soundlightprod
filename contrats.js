// Contrats de cession (admin SLP) : préremplis depuis la fiche CRM, ils complètent la feuille de route de l'événement.
// Routes /api/admin/crm/contrats*, appelées par handleCrm (crm.js), donc déjà protégées par le mot de passe admin.

const STATUTS = ["brouillon", "envoye", "signe"];
const CLES = ["num", "spectacle", "artiste", "ht", "tva", "acompte", "type", "client", "adresse", "siret", "immat", "rep", "qualite", "decision", "tel", "email", "licorg",
  "date", "heure", "lieu_nom", "lieu_adr", "lieu_cp", "lieu_ville", "cadre", "entree", "places", "jauge", "duree", "acces", "balances", "demontage", "artistes", "techs",
  "voyages", "hotel", "nhotel", "repas", "nrepas", "technique", "backline", "a1", "a2", "a3", "csur", "ctel", "cslp", "ctslp", "fait", "fdate", "signer", "plus"];

const FACT = ["ac_num", "ac_date", "ac_paye", "ac_ttc", "so_num", "so_date", "so_paye", "service", "engagement"];

let pret = false;
export async function ensureContrats(env) {
  if (pret) return;
  await env.DB.batch([
    env.DB.prepare(`CREATE TABLE IF NOT EXISTS crm_contrats (
      id INTEGER PRIMARY KEY AUTOINCREMENT, contact_id INTEGER NOT NULL, devis_id INTEGER, offre_id INTEGER, num TEXT,
      statut TEXT NOT NULL DEFAULT 'brouillon', data TEXT NOT NULL, actu_id INTEGER, route TEXT,
      cree_le TEXT NOT NULL DEFAULT (datetime('now')), maj_le TEXT NOT NULL DEFAULT (datetime('now')))`),
    env.DB.prepare("CREATE INDEX IF NOT EXISTS crm_contrats_contact ON crm_contrats(contact_id)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS crm_reglages (k TEXT PRIMARY KEY, v TEXT)"),
  ]);
  // Suivi des factures éditées dans Indy (numéros, dates, règlements)
  try { await env.DB.prepare("ALTER TABLE crm_contrats ADD COLUMN fact TEXT").run(); } catch (e) { /* colonne déjà là */ }
  pret = true;
}

const lire = (t) => { try { return JSON.parse(t) || {}; } catch (e) { return {}; } };
function nettoie(d) {
  const o = {};
  for (const k of CLES) o[k] = String((d && d[k]) ?? "").trim().slice(0, k === "plus" ? 4000 : 300);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(o.date)) o.date = "";
  if (!/^[a-z0-9][a-z0-9.-]{0,59}$/.test(o.artiste)) o.artiste = "";
  return o;
}
const nombre = (v) => { const n = parseFloat(String(v || "").replace(/[\s\u00a0\u202f€]/g, "").replace(",", ".")); return Number.isFinite(n) ? n : null; };
const heure = (v) => (/^\d{2}:\d{2}$/.test(v) ? v.replace(/^0/, "").replace(":", "h") : v);

async function prochainNumero(env) {
  const an = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris", year: "numeric" }).format(new Date());
  const r = await env.DB.prepare("SELECT MAX(CAST(substr(num, 6) AS INTEGER)) AS n FROM crm_contrats WHERE num LIKE ?").bind(an + "-%").first();
  return an + "-" + String(((r && r.n) || 0) + 1).padStart(3, "0");
}

// ---- Feuille de route ----
// Jamais de prix ici : le groupe consulte la feuille de route.
const ETAPES = [["acces", "Arrivée artiste(s) sur site"], ["balances", "Installation / balances"], ["", "Repas"], ["heure", "Début de prestation"], ["", "Fin de prestation"], ["demontage", "Démontage / départ"]];
function champsRoute(d) {
  return {
    venue_name: d.lieu_nom, venue_address: d.lieu_adr, venue_postal_code: d.lieu_cp, venue_city: d.lieu_ville,
    event_time: heure(d.heure), arrival_time: heure(d.acces), duration: d.duree,
    technical_notes: d.technique === "slp" ? "Son et lumière fournis par SLP" + (d.backline === "slp" ? ", backline comprise" : "") : d.backline === "slp" ? "Backline fournie par SLP" : "",
    meal_count: d.repas === "so" ? "" : d.nrepas, hotel_rooms: d.hotel === "so" ? "" : d.nhotel,
    venue_contact_name: d.csur, venue_contact_phone: d.ctel, slp_contact_name: d.cslp, slp_contact_phone: d.ctslp,
  };
}
// Règle : une valeur du contrat ne remplace une valeur déjà saisie que si elle a changé depuis le dernier passage.
// Une correction faite à la main dans la feuille de route est donc conservée.
const garde = (nouv, actuel, dernier) => !nouv || (actuel && actuel !== dernier && nouv === dernier);

const parDate = (env, artiste, date) => env.DB.prepare("SELECT u.* FROM artist_agenda a JOIN actualites u ON u.id = a.source_actu_id WHERE a.artist_slug = ? AND a.date = ? AND u.type != 'actu' ORDER BY u.id DESC LIMIT 1").bind(artiste, date).first();
async function trouveEvenement(env, c, d) {
  const lit = (id) => (id ? env.DB.prepare("SELECT * FROM actualites WHERE id = ?").bind(id).first() : null);
  if (d.artiste && d.date) { const e = await parDate(env, d.artiste, d.date); if (e) return e; }
  let ev = await lit(c.actu_id);
  if (!ev && c.devis_id) { const v = await env.DB.prepare("SELECT agenda_actu_id FROM crm_devis WHERE id = ?").bind(c.devis_id).first(); ev = await lit(v && v.agenda_actu_id); }
  return ev || null;
}

export async function majRoute(env, contratId) {
  await ensureContrats(env);
  const c = await env.DB.prepare("SELECT * FROM crm_contrats WHERE id = ?").bind(contratId).first();
  if (!c) return null;
  const d = lire(c.data), ev = await trouveEvenement(env, c, d);
  if (!ev) return { etat: "attente" };
  if ((d.date && ev.event_date && (d.date < ev.event_date || d.date > (ev.event_end_date || ev.event_date))) || (d.artiste && ev.artist_slug !== d.artiste)) return { etat: "different", date: ev.event_date, artiste: ev.artist_slug };
  const memo = c.actu_id === ev.id ? lire(c.route) : {}, nouv = champsRoute(d), set = {};
  for (const [k, v] of Object.entries(nouv)) if (!(k === "technical_notes" && ev[k] && ev[k] !== memo[k]) && !garde(v, ev[k], memo[k]) && v !== ev[k]) set[k] = v;
  let pas = []; try { pas = JSON.parse(ev.timing_steps) || []; } catch (e) { pas = []; }
  if (!pas.length) pas = ETAPES.map((e) => ({ heure: "", etape: e[1] }));
  let change = false;
  for (const [k, nom] of ETAPES) {
    const v = k ? heure(d[k]) : ""; if (!v) continue;
    nouv["t_" + k] = v;
    const l = pas.find((p) => p.etape === nom);
    if (!l) { if (memo["t_" + k] === v) continue; pas.push({ heure: v, etape: nom }); change = true; } else if (!garde(v, l.heure, memo["t_" + k]) && l.heure !== v) { l.heure = v; change = true; }
  }
  if (change) set.timing_steps = JSON.stringify(pas);
  let conf = []; try { conf = JSON.parse(ev.comfort_flags) || []; } catch (e) { conf = []; }
  if (!Array.isArray(conf)) conf = [];
  // « Repas prévu » seulement : un hôtel n'est coché « réservé » qu'à la main, une fois la réservation faite
  nouv.meal = d.repas === "so" ? "non" : "oui";
  if (nouv.meal !== memo.meal) {
    const a = conf.includes("meal");
    if (nouv.meal === "oui" && !a) set.comfort_flags = JSON.stringify(conf.concat("meal"));
    if (nouv.meal === "non" && a && memo.meal) set.comfort_flags = JSON.stringify(conf.filter((x) => x !== "meal"));
  }
  const cles = Object.keys(set);
  if (cles.length) await env.DB.prepare(`UPDATE actualites SET ${cles.map((k) => k + " = ?").join(", ")} WHERE id = ?`).bind(...cles.map((k) => set[k]), ev.id).run();
  await env.DB.prepare("UPDATE crm_contrats SET actu_id = ?, route = ? WHERE id = ?").bind(ev.id, JSON.stringify(nouv), c.id).run();
  return { etat: "ok", actu_id: ev.id, modifies: cles.length };
}
// Après l'ajout à l'agenda d'un devis signé : les contrats liés remplissent la feuille de route créée.
export async function majRouteDevis(env, devisId) {
  await ensureContrats(env);
  for (const c of (await env.DB.prepare("SELECT id FROM crm_contrats WHERE devis_id = ?").bind(devisId).all()).results || []) await majRoute(env, c.id);
}

const COLS = "k.id, k.contact_id, k.devis_id, k.offre_id, k.num, k.statut, k.data, k.actu_id, k.fact, k.cree_le, k.maj_le";
const sort = (r) => ({ ...r, data: lire(r.data), fact: lire(r.fact) });
export async function contratsDuContact(env, contactId) {
  await ensureContrats(env);
  return ((await env.DB.prepare(`SELECT ${COLS} FROM crm_contrats k WHERE k.contact_id = ? ORDER BY k.id DESC`).bind(contactId).all()).results || []).map(sort);
}

// Ce qui est saisi dans le contrat complète la fiche client, uniquement là où elle est vide
async function completeFiche(env, contactId, d) {
  const c = await env.DB.prepare("SELECT infos FROM crm_contacts WHERE id = ?").bind(contactId).first();
  if (!c) return;
  const i = lire(c.infos), avant = JSON.stringify(i), met = (k, v) => { if (v && !i[k]) i[k] = String(v).slice(0, 200); };
  if (!i.siege_adr && !i.siege_cp && !i.siege_ville) {
    const m = d.adresse.match(/^(.*?)[,\s]*\b(\d{5})\s+(.+)$/);
    if (m && m[1]) { met("siege_adr", m[1].trim()); met("siege_cp", m[2]); met("siege_ville", m[3].trim()); }
  }
  if (!i.sign_nom && !i.sign_prenom && d.rep) { const p = d.rep.split(/\s+/); if (p.length === 2) { met("sign_prenom", p[0]); met("sign_nom", p[1]); } else met("sign_nom", d.rep); }
  met("sign_qualite", d.qualite); met("j_nom", d.csur); met("j_tel", d.ctel); met("forme", d.type);
  for (const k of ["siret", "immat", "licorg", "decision", "lieu_nom", "lieu_adr", "lieu_cp", "lieu_ville", "cadre", "entree", "places", "jauge", "heure", "acces"]) met(k, d[k]);
  const apres = JSON.stringify(i);
  if (apres !== avant) await env.DB.prepare("UPDATE crm_contacts SET infos = ? WHERE id = ?").bind(apres, contactId).run();
}

export async function handleContrats({ env, path, query, method, body, rep, crm }) {
  if (!/^\/contrats(\/|$|-)/.test(path) && !/^\/contacts\/\d+\/contrats$/.test(path)) return null;
  await ensureContrats(env);
  let m;
  if (path === "/contrats-reglages") {
    if (method === "PUT") {
      const b = await body();
      // Signature du gérant : gardée en base, servie seulement ici (mot de passe admin), jamais dans les fichiers du site
      if (b.signature !== undefined) {
        const g = String(b.signature || "");
        if (g && (g.length > 200000 || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(g))) return rep({ error: "Image de signature illisible ou trop lourde" }, 400);
        await env.DB.prepare("INSERT INTO crm_reglages (k, v) VALUES ('signature', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(g).run();
      }
      for (const k of ["lic2", "lic3"]) if (b[k] !== undefined) await env.DB.prepare("INSERT INTO crm_reglages (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, String(b[k] || "").trim().slice(0, 80)).run();
    }
    const o = { lic2: "", lic3: "", signature: "" };
    for (const r of (await env.DB.prepare("SELECT k, v FROM crm_reglages WHERE k IN ('lic2','lic3','signature')").all()).results || []) o[r.k] = r.v || "";
    return rep(o);
  }
  // Valeurs déjà saisies dans la feuille de route : elles préremplissent le contrat
  if (path === "/contrats-route" && method === "GET") {
    const a = query.get("artiste") || "", j = query.get("date") || "";
    const ev = a && j ? await parDate(env, a, j) : null;
    if (!ev) return rep({ route: null });
    const o = {};
    for (const k of ["venue_name", "venue_address", "venue_postal_code", "venue_city", "event_time", "arrival_time", "duration", "meal_count", "hotel_rooms", "venue_contact_name", "venue_contact_phone", "slp_contact_name", "slp_contact_phone", "timing_steps"]) o[k] = ev[k] || "";
    return rep({ route: o });
  }
  if (path === "/contrats" && method === "GET") {
    const { results } = await env.DB.prepare(`SELECT ${COLS}, c.organisation, c.prenom, c.nom, c.ville FROM crm_contrats k JOIN crm_contacts c ON c.id = k.contact_id ORDER BY k.id DESC LIMIT 1000`).all();
    return rep({ contrats: (results || []).map(sort) });
  }
  if ((m = path.match(/^\/contacts\/(\d+)\/contrats$/)) && method === "POST") {
    const cid = +m[1], b = await body(), d = nettoie(b.data);
    if (!(await env.DB.prepare("SELECT id FROM crm_contacts WHERE id = ?").bind(cid).first())) return rep({ error: "Contact introuvable" }, 404);
    // le devis ou la proposition doit appartenir à ce contact
    const lien = async (table, id) => (+id > 0 && (await env.DB.prepare(`SELECT id FROM ${table} WHERE id = ? AND contact_id = ?`).bind(+id, cid).first()) ? +id : null);
    if (!d.num) d.num = await prochainNumero(env);
    const r = await env.DB.prepare("INSERT INTO crm_contrats (contact_id, devis_id, offre_id, num, data) VALUES (?, ?, ?, ?, ?)").bind(cid, await lien("crm_devis", b.devis_id), await lien("crm_offres", b.offre_id), d.num, JSON.stringify(d)).run();
    const id = r.meta.last_row_id;
    await crm.logEvent(env, cid, "note", `Contrat ${d.num} préparé`);
    await completeFiche(env, cid, d);
    return rep({ id, num: d.num, statut: "brouillon", route: await majRoute(env, id) }, 201);
  }
  if ((m = path.match(/^\/contrats\/(\d+)\/facture$/)) && method === "PUT") {
    const id = +m[1], cur = await env.DB.prepare("SELECT contact_id, num, fact FROM crm_contrats WHERE id = ?").bind(id).first();
    if (!cur) return rep({ error: "Contrat introuvable" }, 404);
    const b = await body(), av = lire(cur.fact), f = { ...av };
    for (const k of FACT) if (b[k] !== undefined) f[k] = String(b[k] || "").trim().slice(0, 80);
    for (const k of ["ac_date", "ac_paye", "so_date", "so_paye"]) if (f[k] && !/^\d{4}-\d{2}-\d{2}$/.test(f[k])) f[k] = "";
    await env.DB.prepare("UPDATE crm_contrats SET fact = ? WHERE id = ?").bind(JSON.stringify(f), id).run();
    const fr = (d) => d.split("-").reverse().join("/");
    for (const [k, nom] of [["ac", "Facture d'acompte"], ["so", "Facture de solde"]]) {
      if (f[k + "_num"] && f[k + "_num"] !== av[k + "_num"]) await crm.logEvent(env, cur.contact_id, "note", `${nom} ${f[k + "_num"]} éditée dans Indy (contrat ${cur.num})`);
      if (f[k + "_paye"] && !av[k + "_paye"]) await crm.logEvent(env, cur.contact_id, "note", `${nom} ${f[k + "_num"] || ""} réglée le ${fr(f[k + "_paye"])} (contrat ${cur.num})`.replace("  ", " "));
    }
    return rep({ ok: true, fact: f });
  }
  if ((m = path.match(/^\/contrats\/(\d+)$/))) {
    const id = +m[1], cur = await env.DB.prepare("SELECT * FROM crm_contrats WHERE id = ?").bind(id).first();
    if (!cur) return rep({ error: "Contrat introuvable" }, 404);
    if (method === "GET") return rep({ ...sort(cur), fichiers: (await env.DB.prepare("SELECT id, kind, nom FROM crm_fichiers WHERE kind IN ('acompte', 'solde') AND parent_id = ? ORDER BY id").bind(id).all()).results || [] });
    if (method === "DELETE") {
      await crm.removeFiles(env, "kind IN ('contrat', 'acompte', 'solde') AND parent_id = ?", id);
      await env.DB.prepare("DELETE FROM crm_contrats WHERE id = ?").bind(id).run();
      return rep({ ok: true });
    }
    if (method === "PUT") {
      const b = await body(), d = b.data ? nettoie(b.data) : lire(cur.data), st = STATUTS.includes(b.statut) ? b.statut : cur.statut;
      if (!d.num) d.num = cur.num;
      const signe = st === "signe" && cur.statut !== "signe", ht = nombre(d.ht);
      if (signe && (ht === null || !d.date)) return rep({ error: "Pour passer le contrat en signé, il faut le tarif et la date." }, 400);
      await env.DB.prepare("UPDATE crm_contrats SET data = ?, num = ?, statut = ?, maj_le = datetime('now') WHERE id = ?").bind(JSON.stringify(d), d.num, st, id).run();
      if (b.data) await completeFiche(env, cur.contact_id, d);
      let agenda = null;
      if (signe) {
        // Le contrat signé vaut devis accepté : même suivi (client, montant signé, agenda SLP)
        let dv = cur.devis_id ? await env.DB.prepare("SELECT id, statut FROM crm_devis WHERE id = ?").bind(cur.devis_id).first() : null;
        if (!dv) {
          const r = await env.DB.prepare("INSERT INTO crm_devis (contact_id, ref, objet, statut) VALUES (?, ?, ?, 'brouillon')").bind(cur.contact_id, "Contrat " + d.num, d.spectacle || null).run();
          dv = { id: r.meta.last_row_id, statut: "brouillon" };
          await env.DB.prepare("UPDATE crm_contrats SET devis_id = ? WHERE id = ?").bind(dv.id, id).run();
        }
        await env.DB.prepare("UPDATE crm_devis SET montant_ht = ?, date_evenement = ?, artiste = COALESCE(?, artiste), statut = 'accepte' WHERE id = ?").bind(ht, d.date, d.artiste || null, dv.id).run();
        if (dv.statut !== "accepte") await crm.afterDevis(env, cur.contact_id, "accepte", "Contrat " + d.num);
        agenda = await crm.syncAgenda(env, dv.id);
      } else if (st !== cur.statut) await crm.logEvent(env, cur.contact_id, "note", `Contrat ${d.num} : ${st === "envoye" ? "envoyé" : "repassé en brouillon"}`);
      return rep({ ok: true, num: d.num, statut: st, agenda, route: await majRoute(env, id) });
    }
  }
  return null;
}

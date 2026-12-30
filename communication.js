// Onglet « Communication » de l'admin SLP : lit les mêmes données que l'appli de communication (worker slp-social-planner).
// GET  /api/admin/communication        publications à venir / parties, mails programmés, dernière stratégie
// POST /api/admin/communication/fait   coche ou décoche une action de la stratégie {id, cle, v}
// Lecture seule pour le reste : rien n'est publié ni envoyé d'ici.
const PUBS = `SELECT p.id, p.brand marque, p.status statut, p.scheduled_at le, substr(p.text,1,140) texte, p.media_type media,
  group_concat(t.network || ':' || t.status, ',') reseaux, max(CASE WHEN t.status='error' THEN substr(t.error,1,200) END) erreur
  FROM posts p LEFT JOIN post_targets t ON t.post_id=p.id`;
const lire = (v) => { try { return JSON.parse(v); } catch (e) { return null; } };

export async function handleCommunication(request, env, url, repondre) {
  const A = env.ATELIER_DB, S = env.SOCIAL_DB;
  if (!A || !S) return repondre({ error: "Appli de communication non reliée" }, 503);
  if (url.pathname === "/api/admin/communication" && request.method === "GET") {
    const now = new Date().toISOString();
    const [venir, parties, strat, prevus] = await Promise.all([
      S.prepare(`${PUBS} WHERE p.scheduled_at > ? AND p.status IN ('draft','validated','scheduled') GROUP BY p.id ORDER BY p.scheduled_at LIMIT 30`).bind(now).all(),
      S.prepare(`${PUBS} WHERE p.scheduled_at <= ? AND p.scheduled_at > ? GROUP BY p.id ORDER BY p.scheduled_at DESC LIMIT 15`).bind(now, new Date(Date.now() - 14 * 864e5).toISOString()).all(),
      A.prepare("SELECT id, data, maj FROM contenus WHERE brand='soundlightprod' AND type='strategie' ORDER BY id DESC LIMIT 1").first(),
      A.prepare("SELECT v FROM reglages WHERE k='prevus'").first(),
    ]);
    const d = strat && lire(strat.data), m = prevus && lire(prevus.v);
    return repondre({
      venir: venir.results || [], parties: parties.results || [],
      mails: m ? { releve: m.le, liste: (m.liste || []).filter((x) => new Date(x.le) > new Date()) } : null,
      strategie: d ? { id: strat.id, maj: strat.maj, synthese: d.synthese, priorites: d.priorites || [], campagnes: (d.campagnes || []).map((c) => ({ titre: c.titre, debut: c.debut, message: c.message })), fait: d.fait || {} } : null,
    });
  }
  if (url.pathname === "/api/admin/communication/fait" && request.method === "POST") {
    const b = await request.json().catch(() => ({}));
    if (!/^p\da\d$/.test(b.cle || "") || !Number.isInteger(b.id)) return repondre({ error: "Action inconnue" }, 400);
    const r = await A.prepare("SELECT id, data FROM contenus WHERE brand='soundlightprod' AND type='strategie' ORDER BY id DESC LIMIT 1").first();
    if (!r || r.id !== b.id) return repondre({ error: "La stratégie a changé entre-temps, recharge la page" }, 409);
    const d = lire(r.data) || {};
    d.fait = { ...d.fait };
    if (b.v) d.fait[b.cle] = new Date().toISOString().slice(0, 10); else delete d.fait[b.cle];
    await A.prepare("UPDATE contenus SET data=? WHERE id=?").bind(JSON.stringify(d), r.id).run();
    return repondre({ fait: d.fait });
  }
  return repondre({ error: "Introuvable" }, 404);
}

// Rétractation en ligne (art. L. 221-21 et D. 221-5 du code de la consommation) : boutique slpstore.fr et SLP Digital.
// La déclaration est enregistrée dans D1, puis un accusé de réception (contenu, date et heure) part par email.
const SITES = {
  store: { nom: "SLP Store", from: "Boutique SLP <contact@slpstore.fr>", to: "contact@slpstore.fr" },
  digital: { nom: "SLP Digital", from: "SLP Digital <contact@slpdigital.fr>", to: "contact@slpdigital.fr" },
};
const esc = (x) => String(x || "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const clean = (v, n) => String(v || "").replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, n);

export function retractationDate(iso, lang) {
  const d = new Date(iso);
  const f = (o) => new Intl.DateTimeFormat(lang === "en" ? "en-GB" : "fr-FR", { timeZone: "Europe/Paris", ...o }).format(d);
  const jour = f({ day: "numeric", month: "long", year: "numeric" });
  const heure = f({ hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  return lang === "en" ? `${jour} at ${heure} (Paris time)` : `${jour} à ${heure} (heure de Paris)`;
}

async function ensureSchema(env) {
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS retractations (id INTEGER PRIMARY KEY AUTOINCREMENT, reference TEXT, site TEXT, lang TEXT, nom TEXT, email TEXT, contrat TEXT, details TEXT, recu_le TEXT, ip_hash TEXT, cle TEXT UNIQUE, ar_envoye INTEGER DEFAULT 0, avis_envoye INTEGER DEFAULT 0, essais INTEGER DEFAULT 0, erreur TEXT)").run();
}

async function send(env, key, mail) {
  const resendKey = typeof env.RESEND_API_KEY?.get === "function" ? await env.RESEND_API_KEY.get() : env.RESEND_API_KEY;
  if (!resendKey) throw new Error("clé Resend absente");
  const res = await fetch(env.RESEND_API_URL || "https://api.resend.com/emails", {
    method: "POST",
    headers: { "Authorization": `Bearer ${resendKey}`, "Content-Type": "application/json", "Idempotency-Key": key },
    body: JSON.stringify(mail),
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text()).slice(0, 200)}`);
}

function tableau(r, en) {
  const ligne = (k, v) => v ? `<tr><td style="padding:4px 12px 4px 0;color:#666;vertical-align:top">${k}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>` : "";
  return `<table>${ligne(en ? "Reference" : "Référence", r.reference)}${ligne(en ? "Received on" : "Reçue le", retractationDate(r.recu_le, r.lang))}${ligne(en ? "Name" : "Nom", r.nom)}${ligne("Email", r.email)}${ligne(r.site === "digital" ? (en ? "Subscription" : "Abonnement") : (en ? "Order" : "Commande"), r.contrat)}${ligne(en ? "Details" : "Précisions", r.details)}</table>`;
}

async function envoyer(env, r) {
  const s = SITES[r.site], en = r.lang === "en";
  let ar = r.ar_envoye ? 1 : 0, avis = r.avis_envoye ? 1 : 0, err = null;
  if (!ar) {
    try {
      await send(env, `retractation-ar-${r.reference}`, {
        from: s.from, to: [r.email], reply_to: s.to,
        subject: en ? `Acknowledgement of your withdrawal ${r.reference}` : `Accusé de réception de votre rétractation ${r.reference}`,
        html: (en
          ? `<p>Hello,</p><p>We have received your withdrawal statement, shown below. Please keep this email.</p>${tableau(r, true)}<p>Statement: « I hereby give notice that I withdraw from the contract identified above. »</p><p>Questions: reply to this email or write to ${s.to}.</p>`
          : `<p>Bonjour,</p><p>Nous avons bien reçu votre déclaration de rétractation, reproduite ci-dessous. Conservez ce message.</p>${tableau(r, false)}<p>Déclaration : « Je vous notifie par la présente ma rétractation du contrat identifié ci-dessus. »</p><p>Pour toute question, répondez à ce message ou écrivez à ${s.to}.</p>`)
          + `<p style="color:#666;font-size:13px">SLP, SARL au capital de 2 500 €, RCS Paris 130 415 045, 173 rue de Courcelles, 75017 Paris</p>`,
      });
      ar = 1;
    } catch (e) { err = String((e && e.message) || e).slice(0, 200); }
  }
  if (!avis) {
    try {
      await send(env, `retractation-avis-${r.reference}`, {
        from: s.from, to: [s.to], reply_to: r.email,
        subject: `Rétractation ${r.reference} (${s.nom}) : ${r.nom}`,
        html: `<p>Une rétractation vient d'être notifiée en ligne. Le délai de remboursement de 14 jours court à partir de sa réception.</p>${tableau({ ...r, lang: "fr" }, false)}`,
      });
      avis = 1;
    } catch (e) { err = String((e && e.message) || e).slice(0, 200); }
  }
  await env.DB.prepare("UPDATE retractations SET ar_envoye = ?, avis_envoye = ?, essais = COALESCE(essais, 0) + 1, erreur = ? WHERE id = ?").bind(ar, avis, err, r.id).run();
  return ar === 1;
}

// Reprise des emails non partis (appelée par le cron).
export async function retryRetractations(env) {
  await ensureSchema(env);
  const { results } = await env.DB.prepare("SELECT * FROM retractations WHERE (ar_envoye = 0 OR avis_envoye = 0) AND essais < 30 ORDER BY id LIMIT 10").all();
  for (const r of results || []) await envoyer(env, r);
}

// POST /api/retractation — renvoie { status, data } ; alerte est appelée après un nouvel enregistrement.
export async function handleRetractation(env, body, { ipHash, origin, alerte }) {
  if (clean(body.site_web, 200)) return { status: 200, data: { ok: true } }; // champ piège
  const site = String(origin || "").includes("slpdigital") ? "digital" : "store";
  const d = { nom: clean(body.nom, 120), email: clean(body.email, 160), contrat: clean(body.contrat, 160), details: clean(body.details, 500), lang: body.lang === "en" ? "en" : "fr" };
  const en = d.lang === "en";
  const ko = (champ, fr, anglais, status = 400) => ({ status, data: { ok: false, champ, error: en ? anglais : fr } });
  if (!d.nom) return ko("nom", "Indiquez votre nom.", "Enter your name.");
  if (!d.contrat) return ko("contrat", "Indiquez la commande ou l'abonnement concerné.", "Tell us which order or subscription this is about.");
  if (!/^[^@\s<>,;]+@[^@\s<>,;]+\.[^@\s<>,;]{2,}$/.test(d.email)) return ko("email", "L'adresse email semble incomplète.", "The email address looks incomplete.");
  if (body.confirme !== true) return ko("confirme", "Confirmez la rétractation.", "Please confirm the withdrawal.");
  await ensureSchema(env);
  const cle = /^[A-Za-z0-9._-]{8,100}$/.test(String(body.cle || "")) ? String(body.cle) : crypto.randomUUID();
  let r = await env.DB.prepare("SELECT * FROM retractations WHERE cle = ?").bind(cle).first();
  if (!r) {
    // Freins contre les abus (l'accusé de réception part vers l'adresse saisie) ; le courriel reste toujours possible.
    const depuis = new Date(Date.now() - 3600000).toISOString(), jour = new Date(Date.now() - 86400000).toISOString();
    const nIp = ipHash ? (await env.DB.prepare("SELECT COUNT(*) AS n FROM retractations WHERE ip_hash = ? AND recu_le >= ?").bind(ipHash, depuis).first()).n : 0;
    const nMail = (await env.DB.prepare("SELECT COUNT(*) AS n FROM retractations WHERE email = ? AND recu_le >= ?").bind(d.email, jour).first()).n;
    if (nIp >= 5 || nMail >= 5) return ko("", `Trop d'envois rapprochés. Écrivez à ${SITES[site].to} : votre courriel vaut notification.`, `Too many submissions. Write to ${SITES[site].to}: your email counts as notice.`, 429);
    const recu = new Date().toISOString();
    const ins = await env.DB.prepare("INSERT INTO retractations (site, lang, nom, email, contrat, details, recu_le, ip_hash, cle) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(site, d.lang, d.nom, d.email, d.contrat, d.details || null, recu, ipHash, cle).run();
    const id = ins.meta.last_row_id;
    const reference = `RET-${recu.slice(0, 4)}-${String(id).padStart(5, "0")}`;
    await env.DB.prepare("UPDATE retractations SET reference = ? WHERE id = ?").bind(reference, id).run();
    r = await env.DB.prepare("SELECT * FROM retractations WHERE id = ?").bind(id).first();
    if (alerte) { try { await alerte(r); } catch (e) { console.error("retractation: alerte", e && e.message); } }
  }
  const ar = await envoyer(env, r).catch((e) => { console.error("retractation: email", e && e.message); return false; });
  return { status: 200, data: { ok: true, reference: r.reference, recu_le: retractationDate(r.recu_le, r.lang), email_envoye: ar, contenu: { nom: r.nom, email: r.email, contrat: r.contrat, details: r.details || "" } } };
}

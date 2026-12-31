// Actualités et conseils : articles écrits dans SLP Atelier, validés par l'admin, puis affichés ici.
// Rien n'apparaît sans validation : seules les lignes de la table « articles » (base slp-atelier-db) sont lues.
const SITE = "https://soundlightprod.fr";
const GABARIT = "/animation-repas-des-anciens";
const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const paras = (t) => String(t || "").split(/\n+/).filter((x) => x.trim()).map((x) => `<p>${e(x)}</p>`).join("");
const jour = (d) => new Date(d.replace(" ", "T") + "Z").toLocaleDateString("fr-FR", { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
const sur = (u) => { try { const x = new URL(u); return x.origin === SITE ? x.pathname : ""; } catch { return ""; } };

let cache = { t: 0, l: [] };
export async function listeArticles(env) {
  if (!env.ATELIER_DB) return [];
  if (Date.now() - cache.t < 60000) return cache.l;
  try {
    const { results } = await env.ATELIER_DB.prepare("SELECT slug, data, publie, maj FROM articles WHERE brand = 'soundlightprod' ORDER BY publie DESC LIMIT 200").all();
    cache = { t: Date.now(), l: results.map((r) => ({ ...r, d: JSON.parse(r.data) })) };
  } catch (err) { cache = { t: Date.now(), l: [] }; } // table pas encore créée : aucun article
  return cache.l;
}

export async function planDuSite(rep, env) {
  const l = await listeArticles(env);
  if (!l.length || !rep.ok) return rep;
  const x = (await rep.text()).replace("</urlset>", `  <url><loc>${SITE}/actualites</loc><changefreq>weekly</changefreq><priority>0.6</priority></url>\n${l.map((a) => `  <url><loc>${SITE}/actualites/${a.slug}</loc><lastmod>${a.maj.slice(0, 10)}</lastmod><priority>0.6</priority></url>\n`).join("")}</urlset>`);
  return new Response(x, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}

// Bloc « renfort » validé dans SLP Atelier : argument principal et bouton de devis, juste sous le haut de la page
let cacheR = { t: 0, l: [] };
export async function renfortDuSpectacle(chemin, env) {
  if (!env.ATELIER_DB) return "";
  if (Date.now() - cacheR.t > 60000) {
    try {
      const { results } = await env.ATELIER_DB.prepare("SELECT page, data FROM renforts WHERE brand = 'soundlightprod' LIMIT 100").all();
      cacheR = { t: Date.now(), l: results.map((x) => ({ p: sur(x.page), d: JSON.parse(x.data) })) };
    } catch (err) { cacheR = { t: Date.now(), l: [] }; }
  }
  const x = cacheR.l.find((y) => y.p === chemin);
  if (!x) return "";
  return `<section class="renfort"><style>.renfort{padding:36px 20px;background:rgba(255,255,255,.04);border-block:1px solid var(--line)}.renfort>div{max-width:920px;margin:auto}.renfort h2{margin:0 0 14px;font-size:clamp(1.5rem,3.4vw,2.2rem);line-height:1.15}.renfort ul{margin:0 0 18px;padding-left:20px;line-height:1.6}.renfort .rf{display:flex;flex-wrap:wrap;gap:12px;margin-top:18px}@media (max-width:760px){body:has(.ctabar) .renfort .rf{display:none}}</style><div><h2>${e(x.d.titre)}</h2><ul>${(x.d.points || []).map((t) => `<li>${e(t)}</li>`).join("")}</ul><p>${e(x.d.invite)}</p><div class="rf"><a class="btn btn-primary" href="/contact?artiste=${e(chemin.slice(1))}" data-contact="devis">Demander un devis gratuit</a><a class="btn btn-ghost" href="tel:+33631949653" data-contact="appel">Appeler</a></div></div></section>`;
}

// /bio : lien permanent pour les bios Instagram et TikTok. Il mène toujours au spectacle mis en avant dans le plan en cours.
export async function lienBio(env) {
  let page = "/artistes";
  try {
    const r = await env.ATELIER_DB.prepare("SELECT data FROM contenus WHERE brand = 'soundlightprod' AND type = 'strategie' ORDER BY id DESC LIMIT 1").first();
    const l = JSON.parse(r.data).plan?.items || [], auj = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }), dec = (d, n) => new Date(Date.parse(d + "T12:00Z") + n * 864e5).toISOString().slice(0, 10);
    const x = l.filter((i) => i.t === "mail" && dec(i.le.slice(0, 10), -4) <= auj && auj <= dec(i.le.slice(0, 10), 9)).at(-1) || l.filter((i) => i.t === "post" && i.le.slice(0, 10) <= auj).at(-1);
    if (x && sur(x.page)) page = sur(x.page);
  } catch (err) { /* pas de plan : page des artistes */ }
  return new Response(null, { status: 302, headers: { Location: `${SITE}${page}?utm_source=bio&utm_medium=social`, "Cache-Control": "no-store" } });
}

// Sur la page d'un spectacle : un lien vers les articles qui en parlent
export async function articlesDuSpectacle(chemin, env) {
  const l = (await listeArticles(env)).filter((a) => a.d.sujets?.some((s) => sur(s.page) === chemin)).slice(0, 3);
  return l.length ? `<section><div class="wrap tight narrow"><div class="section-head"><span class="label">À lire</span><h2>Nos conseils</h2></div><div class="trib-seo">${l.map((a) => `<p><a href="/actualites/${a.slug}">${e(a.d.titre)}</a></p>`).join("")}</div></div></section>` : "";
}

export async function pageActualites(url, env) {
  const slug = decodeURI(url.pathname).replace(/^\/actualites\/?/, "").replace(/\/$/, "");
  const l = await listeArticles(env), a = slug ? l.find((x) => x.slug === slug) : null;
  if (slug && !a) return null;
  const rep = await env.ASSETS.fetch(new Request(new URL(GABARIT, url.origin)));
  if (!rep.ok) return null;
  let h = await rep.text();
  const d = a?.d, chemin = "/actualites" + (a ? "/" + a.slug : ""), adresse = SITE + chemin;
  const titre = a ? d.titre : "Actualités et conseils pour vos événements", desc = a ? d.meta : "Conseils pour choisir et programmer un spectacle, un concert ou une animation, par SLP Sound Light Prod.";
  const image = (a && d.sujets?.[0]?.images?.find((u) => sur(u))) || SITE + "/images/abba-photo-2-1200.webp", spect = (d?.sujets || []).filter((s) => sur(s.page));
  const ld = a ? { "@context": "https://schema.org", "@type": "Article", headline: d.titre, description: d.meta, image: [image], datePublished: a.publie.replace(" ", "T") + "Z", dateModified: a.maj.replace(" ", "T") + "Z", inLanguage: "fr", mainEntityOfPage: adresse, author: { "@type": "Organization", name: "Sound Light Prod", url: SITE }, publisher: { "@type": "Organization", name: "Sound Light Prod", logo: { "@type": "ImageObject", url: SITE + "/favicon-512.png" } } } : { "@context": "https://schema.org", "@type": "CollectionPage", name: titre, url: adresse };
  const tete = `<title>${e(titre)} | SLP</title>`;
  h = h.replace(/<head>/i, '<head><base href="/">')
    .replace(/<title>[\s\S]*?<\/title>/i, () => tete)
    .replace(/<meta name="description"[^>]*>/i, () => `<meta name="description" content="${e(desc)}">`)
    .replace(/<link rel="alternate" hreflang[^>]*>\s*/g, "")
    .replace(/<div class="lang-switch"[\s\S]*?<\/div>/, "")
    .replace(/<link rel="canonical"[^>]*>/, () => `<link rel="canonical" href="${e(adresse)}">${l.length ? "" : '<meta name="robots" content="noindex">'}`)
    .replace(/<meta (?:property="og|name="twitter):[^>]*>/g, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace(/<\/head>/i, () => `<meta property="og:type" content="${a ? "article" : "website"}"><meta property="og:site_name" content="Sound Light Prod"><meta property="og:locale" content="fr_FR"><meta property="og:title" content="${e(titre)}"><meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${e(adresse)}"><meta property="og:image" content="${e(image)}"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script><style>.art p{margin:0 0 18px;line-height:1.7;max-width:68ch}.art h2{margin:36px 0 14px;font-size:clamp(1.4rem,3vw,1.9rem)}.art-l{display:block;padding:22px 0;border-top:1px solid var(--line);text-decoration:none;color:inherit}.art-l h2{margin:0 0 8px;font-size:1.4rem}.art-l p{margin:0;opacity:.8}</style></head>`)
    .replace(/(artist_slug:\s*|var slug = )"animation-repas-des-anciens"/g, '$1"actualites"');
  const hero = `<section class="page-hero pm-cinepage pm-has-slides"><div class="pm-slides" aria-hidden="true"><div class="pm-slide on"><img src="${e(sur(image))}" alt="" fetchpriority="high"></div></div><div class="page-hero-inner"><span class="breadcrumb"><a href="${a ? "/actualites" : "/artistes"}">← ${a ? "Toutes les actualités" : "Nos artistes et spectacles"}</a></span><span class="label">${a ? e(jour(a.publie)) : "Actualités"}</span><h1>${e(titre)}</h1>${a ? "" : `<p>${e(desc)}</p>`}</div></section>`;
  const corps = a
    ? `<section><div class="wrap tight narrow art">${paras(d.intro)}${(d.sections || []).map((s) => `<h2>${e(s.titre)}</h2>${paras(s.texte)}`).join("")}${paras(d.conclusion)}${spect.length ? `<p style="margin-top:32px">${spect.map((s) => `<a class="btn btn-primary" href="${e(sur(s.page))}">Découvrir : ${e(s.titre)}</a>`).join(" ")}</p>` : ""}</div></section>`
    : `<section><div class="wrap tight narrow">${l.map((x) => `<a class="art-l" href="/actualites/${x.slug}"><h2>${e(x.d.titre)}</h2><p>${e(x.d.meta)}</p></a>`).join("") || "<p>Nos premiers conseils arrivent bientôt.</p>"}</div></section>`;
  const i = h.indexOf("</header>") + 9, j = h.indexOf('<section class="cta-band">');
  if (i < 9 || j < i) return null;
  return new Response(h.slice(0, i) + "\n" + hero + corps + h.slice(j), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}

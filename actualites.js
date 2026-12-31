// Actualités et conseils : articles écrits dans SLP Atelier, validés par l'admin, puis affichés ici.
// Rien n'apparaît sans validation : seules les lignes de la table « articles » (base slp-atelier-db) sont lues.
const SITE = "https://soundlightprod.fr", COM = "https://soundlightprod.com";
const GABARIT = "/animation-repas-des-anciens";
const e = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const paras = (t) => String(t || "").split(/\n+/).filter((x) => x.trim()).map((x) => `<p>${e(x)}</p>`).join("");
const jour = (d, loc = "fr-FR") => new Date(d.replace(" ", "T") + "Z").toLocaleDateString(loc, { timeZone: "Europe/Paris", day: "numeric", month: "long", year: "numeric" });
const sur = (u) => { try { const x = new URL(u); return x.origin === SITE ? x.pathname : ""; } catch { return ""; } };

// Textes de l'habillage des pages, par langue. Le français est sur le .fr, les autres langues sur le .com.
const L = {
  fr: { base: "/", dir: "actualites", loc: "fr-FR", og: "fr_FR", titre: "Actualités et conseils pour vos événements", desc: "Conseils pour choisir et programmer un spectacle, un concert ou une animation, par SLP Sound Light Prod.", retour: "Toutes les actualités", artistes: "Nos artistes et spectacles", label: "Actualités", voir: "Découvrir :", lire: "À lire", conseils: "Nos conseils", vide: "Nos premiers conseils arrivent bientôt." },
  en: { base: "/en/", dir: "news", loc: "en-GB", og: "en_GB", titre: "News and advice for your events", desc: "Advice on choosing and booking a show, a concert or live entertainment, by SLP Sound Light Prod.", retour: "All articles", artistes: "Our artists and shows", label: "News", voir: "Discover:", lire: "Read", conseils: "Our advice", vide: "Our first articles are coming soon." },
  es: { base: "/es/", dir: "noticias", loc: "es-ES", og: "es_ES", titre: "Noticias y consejos para sus eventos", desc: "Consejos para elegir y programar un espectáculo, un concierto o una animación, por SLP Sound Light Prod.", retour: "Todos los artículos", artistes: "Nuestros artistas y espectáculos", label: "Noticias", voir: "Descubrir:", lire: "Para leer", conseils: "Nuestros consejos", vide: "Nuestros primeros artículos llegarán pronto." },
  it: { base: "/it/", dir: "notizie", loc: "it-IT", og: "it_IT", titre: "Notizie e consigli per i vostri eventi", desc: "Consigli per scegliere e programmare uno spettacolo, un concerto o un’animazione, a cura di SLP Sound Light Prod.", retour: "Tutti gli articoli", artistes: "I nostri artisti e spettacoli", label: "Notizie", voir: "Scoprire:", lire: "Da leggere", conseils: "I nostri consigli", vide: "I nostri primi articoli arrivano presto." },
};
// « Tribute Jean-Jacques Goldman » → « Jean-Jacques Goldman tribute » en anglais
const nomSpectacle = (s, lang) => lang === "en" ? String(s.titre).replace(/^Tribute (?!to )(.+)$/i, "$1 tribute") : s.titre;
const adr = (lang, slug) => (lang === "fr" ? SITE : COM) + L[lang].base + L[lang].dir + (slug ? "/" + slug : "");

// Traductions contrôlées par SLP Atelier : seulement celles d'un contenu toujours en ligne en français
let cacheT = { t: 0, l: [] };
async function traductions(env) {
  if (!env.ATELIER_DB) return [];
  if (Date.now() - cacheT.t < 60000) return cacheT.l;
  try {
    const { results } = await env.ATELIER_DB.prepare("SELECT t.id, t.lang, t.slug, t.data, t.maj, coalesce(a.publie, r.publie) publie, a.slug fr, r.page FROM traductions t LEFT JOIN articles a ON a.id = t.id LEFT JOIN renforts r ON r.id = t.id WHERE a.id IS NOT NULL OR r.id IS NOT NULL ORDER BY publie DESC LIMIT 600").all();
    cacheT = { t: Date.now(), l: results.filter((r) => L[r.lang]).map((r) => ({ ...r, d: JSON.parse(r.data) })) };
  } catch (err) { cacheT = { t: Date.now(), l: [] }; } // table pas encore créée : aucune traduction
  return cacheT.l;
}
const articles = async (env, lang) => lang === "fr" ? await listeArticles(env) : (await traductions(env)).filter((t) => t.lang === lang && t.fr);
// Les autres versions d'un même article : [langue, adresse]
async function versions(env, a) {
  const T = await traductions(env);
  if (!a) return Object.keys(L).filter((l) => l === "fr" || T.some((t) => t.lang === l && t.fr)).map((l) => [l, adr(l)]);
  return [["fr", adr("fr", a.fr || a.slug)], ...T.filter((t) => t.fr === (a.fr || a.slug)).map((t) => [t.lang, adr(t.lang, t.slug)])];
}
const cheminLangue = (p) => { const m = /^\/(en|es|it)(\/.*)$/.exec(p); return m ? [m[1], m[2]] : ["fr", p]; };

let cache = { t: 0, l: [] };
export async function listeArticles(env) {
  if (!env.ATELIER_DB) return [];
  if (Date.now() - cache.t < 60000) return cache.l;
  try {
    const { results } = await env.ATELIER_DB.prepare("SELECT id, slug, data, publie, maj FROM articles WHERE brand = 'soundlightprod' ORDER BY publie DESC LIMIT 200").all();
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

export async function planInternational(rep, env) {
  const l = (await traductions(env)).filter((t) => t.fr);
  if (!l.length || !rep.ok) return rep;
  const langues = [...new Set(l.map((t) => t.lang))];
  const x = (await rep.text()).replace("</urlset>", `${langues.map((g) => `  <url><loc>${adr(g)}</loc><changefreq>weekly</changefreq><priority>0.5</priority></url>\n`).join("")}${l.map((t) => `  <url><loc>${adr(t.lang, t.slug)}</loc><lastmod>${t.maj.slice(0, 10)}</lastmod><priority>0.5</priority></url>\n`).join("")}</urlset>`);
  return new Response(x, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}

// Bloc « renfort » validé dans SLP Atelier : argument principal et atouts, juste sous le haut de la page (le bouton de devis y est déjà)
let cacheR = { t: 0, l: [] };
export async function renfortDuSpectacle(url, env) {
  if (!env.ATELIER_DB) return "";
  const [lang, chemin] = cheminLangue(url);
  if (Date.now() - cacheR.t > 60000) {
    try {
      const { results } = await env.ATELIER_DB.prepare("SELECT page, data FROM renforts WHERE brand = 'soundlightprod' LIMIT 100").all();
      cacheR = { t: Date.now(), l: results.map((x) => ({ p: sur(x.page), d: JSON.parse(x.data) })) };
    } catch (err) { cacheR = { t: Date.now(), l: [] }; }
  }
  const x = lang === "fr" ? cacheR.l.find((y) => y.p === chemin) : (await traductions(env)).find((t) => t.lang === lang && t.page && sur(t.page) === chemin);
  if (!x) return "";
  return `<section class="renfort"><style>.renfort{padding:36px 20px;background:rgba(255,255,255,.04);border-block:1px solid var(--line)}.renfort>div{max-width:920px;margin:auto}.renfort h2{margin:0 0 14px;font-size:clamp(1.5rem,3.4vw,2.2rem);line-height:1.15}.renfort ul{margin:0 0 18px;padding-left:20px;line-height:1.6}</style><div><h2>${e(x.d.titre)}</h2><ul>${(x.d.points || []).map((t) => `<li>${e(t)}</li>`).join("")}</ul><p>${e(x.d.invite)}</p></div></section>`;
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
export async function articlesDuSpectacle(url, env) {
  const [lang, chemin] = cheminLangue(url), T = L[lang];
  const l = (await articles(env, lang)).filter((a) => a.d.sujets?.some((s) => sur(s.page) === chemin)).slice(0, 3);
  return l.length ? `<section><div class="wrap tight narrow"><div class="section-head"><span class="label">${T.lire}</span><h2>${T.conseils}</h2></div><div class="trib-seo">${l.map((a) => `<p><a href="${T.base}${T.dir}/${a.slug}">${e(a.d.titre)}</a></p>`).join("")}</div></div></section>` : "";
}

export async function pageActualites(url, env) {
  const [lang, reste] = cheminLangue(decodeURI(url.pathname)), T = L[lang];
  const slug = reste.replace(/^\/[a-z]+\/?/, "").replace(/\/$/, "");
  const l = await articles(env, lang), a = slug ? l.find((x) => x.slug === slug) : null;
  if (slug && !a) return null;
  const rep = await env.ASSETS.fetch(new Request(new URL((lang === "fr" ? "" : "/" + lang) + GABARIT, url.origin)));
  if (!rep.ok) return null;
  let h = await rep.text();
  const d = a?.d, adresse = adr(lang, a?.slug), V = await versions(env, a);
  const titre = a ? d.titre : T.titre, desc = a ? d.meta : T.desc;
  const image = (a && d.sujets?.[0]?.images?.find((u) => sur(u))) || SITE + "/images/abba-photo-2-1200.webp", spect = (d?.sujets || []).filter((s) => sur(s.page));
  const ld = a ? { "@context": "https://schema.org", "@type": "Article", headline: d.titre, description: d.meta, image: [image], datePublished: a.publie.replace(" ", "T") + "Z", dateModified: a.maj.replace(" ", "T") + "Z", inLanguage: lang, mainEntityOfPage: adresse, author: { "@type": "Organization", name: "Sound Light Prod", url: SITE }, publisher: { "@type": "Organization", name: "Sound Light Prod", logo: { "@type": "ImageObject", url: SITE + "/favicon-512.png" } } } : { "@context": "https://schema.org", "@type": "CollectionPage", name: titre, url: adresse };
  const tete = `<title>${e(titre)} | SLP</title>`;
  h = h.replace(/<head>/i, `<head><base href="${T.base}">`)
    .replace(/<title>[\s\S]*?<\/title>/i, () => tete)
    .replace(/<meta name="description"[^>]*>/i, () => `<meta name="description" content="${e(desc)}">`)
    .replace(/<link rel="alternate" hreflang[^>]*>\s*/g, "")
    .replace(/(<div class="lang-switch"[^>]*>)[\s\S]*?<\/div>/, (_, o) => V.length < 2 ? "" : `${o}${V.map(([g, u]) => `<a href="${e(u)}" hreflang="${g}" lang="${g}"${g === lang ? ' class="on" aria-current="true"' : ""}>${g.toUpperCase()}</a>`).join("")}</div>`)
    .replace(/<link rel="canonical"[^>]*>/, () => `<link rel="canonical" href="${e(adresse)}">${V.length > 1 ? V.map(([g, u]) => `<link rel="alternate" hreflang="${g}" href="${e(u)}">`).join("") + `<link rel="alternate" hreflang="x-default" href="${e(V[0][1])}">` : ""}${l.length ? "" : '<meta name="robots" content="noindex">'}`)
    .replace(/<meta (?:property="og|name="twitter):[^>]*>/g, "")
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>/g, "")
    .replace(/<\/head>/i, () => `<meta property="og:type" content="${a ? "article" : "website"}"><meta property="og:site_name" content="Sound Light Prod"><meta property="og:locale" content="${T.og}"><meta property="og:title" content="${e(titre)}"><meta property="og:description" content="${e(desc)}"><meta property="og:url" content="${e(adresse)}"><meta property="og:image" content="${e(image)}"><meta name="twitter:card" content="summary_large_image"><script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script><style>.art p{margin:0 0 18px;line-height:1.7;max-width:68ch}.art h2{margin:36px 0 14px;font-size:clamp(1.4rem,3vw,1.9rem)}.art-l{display:block;padding:22px 0;border-top:1px solid var(--line);text-decoration:none;color:inherit}.art-l h2{margin:0 0 8px;font-size:1.4rem}.art-l p{margin:0;opacity:.8}</style></head>`)
    .replace(/(artist_slug:\s*|var slug = )"((?:en|es|it)\/)?animation-repas-des-anciens"/g, '$1"$2actualites"');
  const hero = `<section class="page-hero pm-cinepage pm-has-slides"><div class="pm-slides" aria-hidden="true"><div class="pm-slide on"><img src="${e(sur(image))}" alt="" fetchpriority="high"></div></div><div class="page-hero-inner"><span class="breadcrumb"><a href="${T.base}${a ? T.dir : "artistes"}">← ${a ? T.retour : T.artistes}</a></span><span class="label">${a ? e(jour(a.publie, T.loc)) : T.label}</span><h1>${e(titre)}</h1>${a ? "" : `<p>${e(desc)}</p>`}</div></section>`;
  const corps = a
    ? `<section><div class="wrap tight narrow art">${paras(d.intro)}${(d.sections || []).map((s) => `<h2>${e(s.titre)}</h2>${paras(s.texte)}`).join("")}${paras(d.conclusion)}${spect.length ? `<p style="margin-top:32px">${spect.map((s) => `<a class="btn btn-primary" href="${e((lang === "fr" ? "" : "/" + lang) + sur(s.page))}">${T.voir} ${e(nomSpectacle(s, lang))}</a>`).join(" ")}</p>` : ""}</div></section>`
    : `<section><div class="wrap tight narrow">${l.map((x) => `<a class="art-l" href="${T.base}${T.dir}/${x.slug}"><h2>${e(x.d.titre)}</h2><p>${e(x.d.meta)}</p></a>`).join("") || `<p>${T.vide}</p>`}</div></section>`;
  const i = h.indexOf("</header>") + 9, j = h.indexOf('<section class="cta-band">');
  if (i < 9 || j < i) return null;
  return new Response(h.slice(0, i) + "\n" + hero + corps + h.slice(j), { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=60" } });
}

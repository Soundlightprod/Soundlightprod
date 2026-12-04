#!/usr/bin/env python3
"""Génère les pages produit statiques de la boutique SLP (référencement Google).

Source : l'API publique de la boutique (même catalogue que l'admin).
Sorties :
  produits/<slug>.html          une page par produit, avec données structurées Product/Offer
  produits/flux-google.xml      flux produits pour Google Merchant Center (fiches gratuites)
  boutique.html                 bloc « Toutes nos références » + données structurées du magasin
  sitemap.xml                   une entrée par produit (avec image)

Usage : python3 _boutique/build.py [fichier.json | URL]   (défaut : l'API en ligne)
"""
import unicodedata
import urllib.parse
import datetime, html, json, pathlib, re, sys, urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
SITE = 'https://slpstore.fr'   # domaine de la boutique
ORG = 'https://soundlightprod.fr'       # site de l'entreprise
API = 'https://slp-api.raspy-silence-d4c7.workers.dev/api/products'
CATS = {'son': 'Son', 'lumiere': 'Lumière', 'effets': 'Effets', 'consommables': 'Consommables'}
CAT_FULL = {'son': 'Sonorisation', 'lumiere': 'Éclairage scénique', 'effets': 'Machines à effets', 'consommables': 'Consommables'}
GOOGLE_CAT = {'son': 'Électronique > Audio > Composants audio', 'lumiere': 'Arts et loisirs > Arts du spectacle > Éclairage de scène',
              'effets': 'Arts et loisirs > Fêtes et célébrations > Articles de fête',
              'consommables': 'Arts et loisirs > Fêtes et célébrations > Articles de fête'}
EMPTY = {'', 'descriptif en préparation'}
# Photos supplémentaires (la base n'a qu'une image par produit) : slug -> [fichiers du site]
# Vidéos de présentation (YouTube, non répertoriées) : slug -> identifiant
try:
    VIDEOS = json.loads((pathlib.Path(__file__).parent / 'videos_youtube.json').read_text(encoding='utf-8'))
except Exception:
    VIDEOS = {}

def video_block(p):
    vid = VIDEOS.get(p['slug'])
    if not vid:
        return ''
    nm = esc(p['name'])
    return ('<h2 style="margin-top:22px">Vidéo de présentation</h2><div class="pp-video"><button type="button" class="pp-video-btn" data-vid="' + vid + '" '
            'aria-label="Lire la vidéo : ' + nm + '" onclick="var d=this.parentNode,f=document.createElement(\'iframe\');'
            'f.src=\'https://www.youtube-nocookie.com/embed/\'+this.dataset.vid+\'?autoplay=1&rel=0\';f.title=this.getAttribute(\'aria-label\');'
            'f.allow=\'autoplay; encrypted-media; picture-in-picture; fullscreen\';f.allowFullscreen=true;f.loading=\'lazy\';d.replaceChildren(f);">'
            '<img loading="lazy" src="https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg" alt="' + nm + ' — vidéo"><span class="pp-play" aria-hidden="true">▶</span></button></div>')

EXTRA_IMAGES = {
    'machine-etincelles-800w': ['/machine-etincelles-800w-hauteurs.png'],
    'machine-etincelles-800w-x2': ['/machine-etincelles-800w-hauteurs.png'],
    'machine-etincelles-800w-x4': ['/machine-etincelles-800w-hauteurs.png'],
}
# Photo principale forcée (slug -> fichier du site), quand celle de la base est mauvaise
IMAGE_OVERRIDES = {
    'jet-de-scene-2m-30s-or': '/jet-de-scene-or.png',
    'jet-de-scene-3m-30s-or': '/jet-de-scene-or.png',
}
# Photos du fournisseur téléchargées par _boutique/fetch_images.py (workflow « Photos produits »)
_gal = ROOT / 'galerie-produits' / 'index.json'
if _gal.exists():
    for _slug, _files in json.loads(_gal.read_text(encoding='utf-8')).items():
        EXTRA_IMAGES.setdefault(_slug, []).extend(f for f in _files if f not in EXTRA_IMAGES.get(_slug, []))


def load(src):
    if src.startswith('http'):
        req = urllib.request.Request(src, headers={'User-Agent': 'slp-boutique-build'})
        data = json.load(urllib.request.urlopen(req, timeout=30))
    else:
        data = json.loads(pathlib.Path(src).read_text(encoding='utf-8'))
    if isinstance(data, dict):
        data = data.get('products') or data.get('results') or []
    prods = [p for p in data if p.get('slug') and p.get('active', 1)]
    for p in prods:  # la base a la photo argent pour les jets or : on force la bonne photo
        if p['slug'] in IMAGE_OVERRIDES:
            p['image'] = IMAGE_OVERRIDES[p['slug']]
    return prods


def esc(s):
    return html.escape(str(s or ''), quote=True)


try:
    TO_CONFIRM = json.loads((pathlib.Path(__file__).parent / 'fiches_a_confirmer.json').read_text(encoding='utf-8'))
except Exception:
    TO_CONFIRM = {}


try:
    TEXTES = json.loads((pathlib.Path(__file__).parent / 'textes_slp.json').read_text(encoding='utf-8'))
except Exception:
    TEXTES = {}


def lead_html(p):
    t = TEXTES.get(p.get('slug'))
    return f'<h2>Présentation</h2><p class="pp-lead">{esc(t)}</p>' if t else ''


def specs(p):
    d = (p.get('description') or '').strip()
    if d.lower() in EMPTY:
        return []
    parts = [s.strip() for s in d.split('|')] if '|' in d else [d]
    masked = TO_CONFIRM.get(p.get('slug'), {}).get('retirer_lignes', [])
    return [s for s in parts if s and not any(s.startswith(m) for m in masked)]


def spec_table(sp):
    """Caractéristiques en tableau : « Libellé : valeur » en deux colonnes, les autres lignes en liste simple.
    Aucune valeur n'est déduite ni reformulée, on ne fait que mettre en forme le texte de la fiche."""
    lab, other = [], []
    for s in sp:
        m = re.match(r'^([^:|]{2,32}?)\s*:\s*(\S.*)$', s)
        (lab if m else other).append(m.groups() if m else s)
    out = ''
    if lab:
        out += '<table class="pp-table"><tbody>' + ''.join(f'<tr><th scope="row">{esc(k)}</th><td>{esc(v)}</td></tr>' for k, v in lab) + '</tbody></table>'
    if other:
        out += ('<table class="pp-table"><tbody>' + ''.join(f'<tr><td>{esc(s)}</td></tr>' for s in other) + '</tbody></table>')
    return f'<div class="pp-table-wrap">{out}</div>'


CAT_KW = {
    'son': ['matériel de sonorisation', 'sono', 'enceinte active', 'système son', 'sono DJ', 'sonorisation concert', 'acheter matériel son'],
    'lumiere': ['éclairage scénique', 'projecteur LED', 'matériel lumière', 'jeu de lumière', 'lumière DJ', 'éclairage soirée', 'acheter éclairage scène'],
    'effets': ['machine à effets', 'effets spéciaux scène', 'effet de scène', 'matériel DJ', 'animation soirée mariage'],
    'consommables': ['consommable scène', 'liquide machine', 'accessoires scène'],
}
TERM_KW = [  # (mot dans le NOM du produit, synonymes / requêtes fréquentes) — le 1er synonyme sert de libellé de type
    ('poudre', ['poudre pour machine à étincelles', 'poudre étincelles froides', 'consommable étincelles']),
    ('lot de', ['lot', 'pack']),
    ('moving', ['lyre LED', 'moving head', 'lyre asservie', 'lyre DMX']),
    ('lyre', ['lyre LED', 'moving head', 'lyre asservie', 'lyre DMX']),
    ('projecteur mobile', ['lyre LED', 'moving head', 'lyre asservie', 'lyre DMX']),
    ('wash', ['projecteur wash', 'wash LED']),
    ('beam', ['projecteur beam', 'beam LED']),
    ('spot', ['projecteur spot']),
    ('par', ['par LED', 'projecteur PAR LED', 'par LED DMX']),
    ('bee eye', ['lyre LED', 'lyre bee eye', 'moving head', 'lyre zoom']),
    ('bee-eye', ['lyre LED', 'lyre bee eye', 'moving head', 'lyre zoom']),
    ('barre', ['barre LED', 'barre LED pixel', 'rampe LED']),
    ('sunstrip', ['barre sunstrip', 'barre halogène', 'blinder halogène', 'effet rétro']),
    ('strobe', ['stroboscope', 'strobe LED']),
    ('laser', ['laser de scène', 'laser DJ', 'laser RGB']),
    ('canon à confettis', ['canon à confettis', 'effet confettis', 'effet mariage']),
    ('jet de scène', ['jet de scène', 'jet CO2 scène', 'effet de scène']),
    ('étincelle', ['machine à étincelles', 'étincelles froides', 'fontaine à étincelles', 'effet mariage']),
    ('répartiteur', ['splitter DMX', 'répartiteur DMX', 'distribution DMX']),
    ('fumée', ['machine à fumée', 'fumigène']),
    ('fog', ['machine à fumée', 'fumigène']),
    ('haze', ['machine à brume', 'brumisateur scène']),
    ('enceinte', ['enceinte active', 'haut-parleur', 'enceinte sono']),
    ('speaker', ['enceinte active', 'haut-parleur']),
    ('subwoofer', ['caisson de basse', 'sub actif']),
    ('caisson', ['caisson de basse', 'sub actif']),
    ('micro', ['microphone', 'micro sans fil']),
    ('table de mixage', ['table de mixage', 'console de mixage']),
    ('ip65', ['projecteur étanche', 'éclairage extérieur IP65']),
    ('projecteur', ['projecteur LED']),
]
EXACT_KW = {'par', 'wash', 'beam', 'spot', 'moving', 'fog', 'micro'}
GENERIC_KW = {'lot de', 'ip65', 'projecteur'}


def _matches(p):
    n = p['name'].lower()
    res = []
    for k, syn in TERM_KW:
        if re.search(r'(?<![a-z0-9])' + re.escape(k) + (r'(?![a-z0-9])' if k in EXACT_KW else ''), n):
            if k.startswith('bee') and any(m[0] == 'par' for m in res):
                syn = ['bee eye', 'zoom bee eye']  # un PAR bee-eye n'est pas une lyre
            res.append((k, syn))
            if k == 'poudre':
                break
    return res


def type_label(p):
    """Type de matériel d'après le nom du produit seulement (jamais un autre matériel)."""
    for k, syn in _matches(p):
        if k in GENERIC_KW or k in ('wash', 'beam', 'spot'):
            continue
        lab = syn[0][0].upper() + syn[0][1:]
        return lab if lab.split()[0].lower() not in p['name'].lower() else None
    return None


def keywords(p):
    out = [p['name']]
    ms = _matches(p)
    for k, syn in ms:
        out += syn
    if ms and ms[0][0] == 'poudre':
        out += ['consommable scène']
    else:
        out += CAT_KW.get(p['category'], [])
    out += ['matériel son et lumière', 'boutique SLP', 'livraison France', 'garantie 2 ans']
    seen, res = set(), []
    for k in out:
        if k.lower() not in seen:
            seen.add(k.lower()); res.append(k)
    return ', '.join(res)


def _trim_desc(s, n=158):
    s = re.sub(r'\s+', ' ', s).strip()
    if len(s) <= n:
        return s
    return s[:n].rsplit(' ', 1)[0].rstrip(' ,;:—-') + '…'


def summary(p):
    sp = specs(p)
    cat = CAT_FULL.get(p['category'], 'Matériel')
    _tl = type_label(p)
    base = f"{p['name']} : " + (f"{_tl.lower()}, " if _tl else '') + f"{cat.lower()} professionnel"
    if sp and len(sp) > 1:
        return f"{base} — {', '.join(sp[:3])}. Garantie 2 ans, livraison partout en France."
    if sp:
        return f"{sp[0]} Garantie 2 ans, livraison partout en France."
    return f"{base}, garanti 2 ans, livré partout en France par SLP."


def price(p):
    return f"{p['price_cents'] / 100:.2f}"


def fr_price(p):
    return f"{p['price_cents'] / 100:.2f}".replace('.', ',') + ' €'


try:
    PROMO = json.loads((ROOT / 'promos.json').read_text(encoding='utf-8'))
except Exception:
    PROMO = None


def promo_was(p):
    """Ancien prix (centimes) à barrer tant que la promo de promos.json est en cours, sinon 0."""
    if not PROMO:
        return 0
    was = PROMO.get('prix_barres', {}).get(p['slug'], 0)
    end = datetime.datetime.fromisoformat(PROMO['jusqu_au'])
    now = datetime.datetime.now(datetime.timezone.utc)
    return was if (was > p['price_cents'] and now <= end) else 0


def promo_html(p):
    was = promo_was(p)
    if not was:
        return ''
    pct = round((1 - p['price_cents'] / was) * 100)
    _end = datetime.datetime.fromisoformat(PROMO['jusqu_au'])
    _fin = f" · jusqu'au {_end.day:02d}/{_end.month:02d}"
    return (f'<span class="pp-was">{was / 100:.2f}'.replace('.', ',') + ' €</span>'
            f'<span class="pp-promo">{esc(PROMO["nom"])} −{pct} %{_fin}</span>')


def fr_price_ht(p):
    # Prix hors taxe (TVA 20 %), affiché en petit sous le prix TTC
    return f"{p['price_cents'] / 120:.2f}".replace('.', ',') + ' € HT'


def photo_note(p):
    # Poudres : la photo montre deux variantes ; chaque référence = un sachet de 200 g de la variante indiquée.
    if p['slug'].startswith('poudre-machine-etincelles'):
        return '<p class="pp-photo-note">Photo d\'illustration : elle présente les deux variantes (Indoor et Outdoor). Chaque référence correspond à un seul sachet de 200 g, de la variante indiquée dans le titre.</p>'
    return ''


def delivery_days(slug):
    # Délai estimé affiché (livraison.json : défaut + exceptions par produit) ; jamais présenté comme un engagement.
    try:
        cfg = json.loads((ROOT / 'livraison.json').read_text(encoding='utf-8'))
    except Exception:
        cfg = {}
    v = (cfg.get('par_produit') or {}).get(slug)
    return int(v) if isinstance(v, (int, float)) and v > 0 else int(cfg.get('delai_estime_jours') or 10)


def in_stock(p):
    return int(p.get('stock_qty') or 0) > 0


def absolutize(fragment):
    """Les pages produit sont dans /produits/ : liens et images du site en chemins absolus."""
    fragment = re.sub(r'(href|src)="(?!https?:|mailto:|tel:|/|#|data:)([^"]+)"', r'\1="/\2"', fragment)
    return fragment


def template():
    s = (ROOT / 'boutique.html').read_text(encoding='utf-8')
    head = s[:s.index('</head>')]
    header = s[s.index('<header'):s.index('</header>') + len('</header>')]
    footer = s[s.index('<footer'):s.index('</footer>') + len('</footer>')]
    style = re.search(r'<style>.*?</style>', head, re.S).group(0)
    links = '\n'.join(l for l in re.findall(r'<link [^>]*>|<meta name="theme-color"[^>]*>', head)
                      if 'hreflang' not in l and 'canonical' not in l)
    shopbar = re.search(r'<!-- shopbar:start -->.*?<!-- shopbar:end -->', s, re.S).group(0)
    return style, absolutize(links), absolutize(header), absolutize(footer), absolutize(shopbar)


PAGE_CSS = """<style>
.pp-wa{display:inline-flex;align-items:center;gap:8px;margin-top:14px;color:var(--paper);text-decoration:none;font-weight:700;font-size:.92rem;padding:10px 16px;border-radius:999px;border:1px solid rgba(37,211,102,.55);background:rgba(37,211,102,.1)}
.pp-wa:hover,.pp-wa:focus-visible{background:rgba(37,211,102,.24);outline:none}
.pp-video{position:relative;aspect-ratio:16/9;max-width:100%;border-radius:12px;overflow:hidden;background:#000;margin:8px 0 18px}
.pp-video-btn{all:unset;cursor:pointer;display:block;width:100%;height:100%;position:relative}
.pp-video-btn img{width:100%;height:100%;object-fit:cover;display:block;opacity:.9}
.pp-play{position:absolute;inset:0;margin:auto;width:64px;height:64px;border-radius:50%;background:rgba(0,0,0,.65);color:#fff;font-size:26px;display:flex;align-items:center;justify-content:center;padding-left:4px}
.pp-video-btn:hover .pp-play{background:#e11d48}
.pp-video iframe{width:100%;height:100%;border:0}
  .pp{max-width:none; margin:0 auto; padding:40px clamp(24px,3.5vw,72px) 80px;}
  .pp-crumb{font-family:'DM Mono',monospace; font-size:.78rem; letter-spacing:.06em; color:var(--muted); margin-bottom:26px;}
  .pp-crumb a{color:var(--muted); text-decoration:none;} .pp-crumb a:hover{color:var(--paper);}
  .pp-grid{display:grid; grid-template-columns:1.05fr 1fr; gap:48px; align-items:start;}
  @media (max-width:860px){ .pp-grid{grid-template-columns:1fr; gap:28px;} }
  .pp-img{background:#fff; border-radius:18px; aspect-ratio:1; display:flex; align-items:center; justify-content:center; overflow:hidden; border:1px solid var(--line);}
  .pp-img img{width:100%; height:100%; object-fit:contain; padding:6%;}
  .pp-thumbs{display:flex; flex-wrap:wrap; gap:10px; margin-top:12px;}
  .pp-grid>div{min-width:0;}
  .pp-thumbs button{width:76px; height:76px; padding:4px; background:#fff; border:2px solid var(--line); border-radius:10px; cursor:pointer; opacity:.7;}
  .pp-thumbs button.on, .pp-thumbs button:hover{border-color:var(--paper); opacity:1;}
  .pp-thumbs img{width:100%; height:100%; object-fit:contain; display:block;}
  .pp h1{font-size:clamp(1.9rem,4vw,3rem); margin:10px 0 18px; text-transform:none; line-height:1.02;}
  .pp-price{font-family:'League Spartan',sans-serif; font-weight:900; font-size:2.3rem; margin:6px 0 4px;}
  .pp-was{display:block; font-family:'Instrument Sans',sans-serif; font-weight:600; font-size:1.05rem; text-decoration:line-through; opacity:.6; line-height:1.2;}
  .pp-promo{display:inline-block; background:#0c0a14; color:#ffd400; font-family:'Instrument Sans',sans-serif; font-size:.7rem; font-weight:800; letter-spacing:.06em; text-transform:uppercase; padding:4px 10px; border-radius:100px; margin-right:10px; vertical-align:middle;}
  .pp-ttc{color:var(--muted); font-size:.85rem;}
  .pp-stock{display:inline-flex; align-items:center; gap:8px; font-size:.9rem; margin:16px 0 24px;}
  .pp-stock::before{content:''; width:9px; height:9px; border-radius:50%; background:#3ddc84; box-shadow:0 0 8px #3ddc84;}
  .pp-photo-note{font-size:.82rem; color:var(--muted); margin:8px 2px 0;}
  .pp-eta{font-size:.92rem; color:var(--paper); margin:-8px 0 22px;}
  .pp-stock.out::before{background:#ff5a5a; box-shadow:0 0 8px #ff5a5a;}
  .pp-actions{display:flex; gap:12px; flex-wrap:wrap; margin-bottom:28px;}
  .pp-trust{display:grid; grid-template-columns:repeat(3,1fr); gap:10px; margin-bottom:30px;}
  .pp-trust div{background:var(--ink-2); border:1px solid var(--line); border-radius:12px; padding:12px; font-size:.82rem; color:var(--muted);}
  .pp-trust b{display:block; color:var(--paper); font-size:.9rem; margin-bottom:2px;}
  @media (max-width:520px){ .pp-trust{grid-template-columns:1fr;} }
  .pp h2{font-size:1.25rem; text-transform:none; margin:0 0 14px;}
  .pp-specs{list-style:none; padding:0; margin:0; border-top:1px solid var(--line);}
  .pp-specs li{padding:10px 0; border-bottom:1px solid var(--line); font-size:.93rem; color:var(--paper);}
  .pp-intro{color:var(--muted); margin-bottom:22px;}
  .pp-table-wrap{overflow-x:auto; margin-bottom:6px;}
  .pp-table{width:100%; border-collapse:collapse; font-size:.93rem; margin-bottom:14px;}
  .pp-table th, .pp-table td{text-align:left; padding:10px 12px; border-bottom:1px solid var(--line); vertical-align:top; color:var(--paper);}
  .pp-table th{width:36%; font-weight:600; color:var(--muted); background:var(--ink-2);}
  .pp-more{margin-top:70px;}
  .pp-more-grid{display:grid; grid-template-columns:repeat(4,1fr); gap:16px;}
  @media (max-width:860px){ .pp-more-grid{grid-template-columns:repeat(2,1fr);} }
  .pp-more a{display:block; text-decoration:none; color:var(--paper); background:var(--ink-2); border:1px solid var(--line); border-radius:14px; overflow:hidden; transition:transform .25s, border-color .25s;}
  .pp-more a:hover{transform:translateY(-4px); border-color:rgba(255,255,255,.3);}
  .pp-more .im{background:#fff; aspect-ratio:1;} .pp-more .im img{width:100%; height:100%; object-fit:contain; padding:8%;}
  .pp-more .tx{padding:12px 14px;} .pp-more .tx b{display:block; font-size:.9rem; line-height:1.25;} .pp-more .tx span{color:var(--muted); font-size:.85rem;}
  .pp-need{margin:26px 0 8px; padding:18px; border:1px solid var(--line); border-radius:14px; background:var(--ink-2);}
  .pp-need h2{margin:0 0 6px !important;} .pp-need p{color:var(--muted); font-size:.88rem; margin:0 0 12px;}
  .pp-need-i{display:flex; align-items:center; gap:12px; padding:10px 0; border-top:1px solid var(--line);}
  .pp-need-i .nm{display:flex; align-items:center; gap:12px; flex:1; text-decoration:none; color:var(--paper); min-width:0;}
  .pp-need-i .im{width:54px; height:54px; background:#fff; border-radius:10px; flex:none;} .pp-need-i .im img{width:100%; height:100%; object-fit:contain; padding:4px;}
  .pp-need-i b{font-size:.92rem; line-height:1.25;} .pp-need-i .pr{font-weight:700; white-space:nowrap;}
  .pp-need-i .btn{padding:9px 16px; font-size:.85rem;}
  .pp-lots{margin:0 0 22px;}
  .pp-lots h2{font-size:1rem !important; text-transform:uppercase; letter-spacing:.08em; margin:0 0 10px !important;}
  .pp-lots-grid{display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:12px;}
  .lot{position:relative; background:#fff; border:1.5px solid var(--line); border-radius:14px; padding:16px 14px 14px; display:flex; flex-direction:column; gap:4px;}
  .lot-top{border-color:#14213d; box-shadow:0 4px 16px rgba(20,33,61,.12);}
  .lot-best{position:absolute; top:-10px; left:12px; background:#ff0953; color:#fff; font-size:.64rem; font-weight:800; letter-spacing:.06em; text-transform:uppercase; padding:3px 10px; border-radius:100px;}
  .lot-t{font-weight:800; font-size:1.05rem; color:var(--paper); text-decoration:none;}
  .lot-p{display:flex; align-items:baseline; gap:8px; flex-wrap:wrap;} .lot-p b{font-family:'League Spartan',sans-serif; font-weight:900; font-size:1.7rem; line-height:1.1;}
  .lot-was{font-size:.9rem; font-weight:600; opacity:.55;}
  .lot-u{font-size:.85rem; color:var(--muted);}
  .lot-eco{display:inline-block; align-self:flex-start; background:#e3f5ea; color:#1d7a46; font-weight:700; font-size:.78rem; padding:3px 10px; border-radius:100px; margin:2px 0 6px;}
  .lot-b{margin-top:auto; text-align:center; padding:10px 14px; font-size:.88rem;}
  .pp-need-links{display:flex; flex-wrap:wrap; gap:8px;} .pp-need-links a{padding:8px 14px; border:1px solid var(--line); border-radius:100px; text-decoration:none; color:var(--paper); font-size:.88rem;}
.pp-price{color:#14213d}
.pp-promo{background:#d6063f;color:#fff}
.pp-actions .btn-primary{background:#3259be;color:#fff;border-radius:10px;min-height:52px;padding:0 30px;font-weight:800;letter-spacing:.02em}
.pp-actions .btn-primary:hover{background:#27489f}
.pp-actions .btn-ghost{border-radius:10px;min-height:52px}
.pp-lead{font-size:1rem;line-height:1.65;color:var(--paper);margin:0 0 26px;max-width:62ch}
.pp-img{border-radius:14px}
.pp-trust div{background:#fff;border-radius:10px}
.pp-trust b{color:#14213d}
@media (max-width:860px){.pp-actions .btn{flex:1 1 100%;justify-content:center;text-align:center}}
</style>"""


def SHIP(rate, min_order, max_order):
    cond = {'@type': 'ShippingConditions', 'orderValue': {'@type': 'MonetaryAmount', 'currency': 'EUR'}}
    if min_order is not None: cond['orderValue']['minValue'] = min_order
    if max_order is not None: cond['orderValue']['maxValue'] = max_order
    return {'@type': 'OfferShippingDetails',
            'shippingRate': {'@type': 'MonetaryAmount', 'value': rate, 'currency': 'EUR'},
            'shippingDestination': {'@type': 'DefinedRegion', 'addressCountry': 'FR'},
            'deliveryTime': {'@type': 'ShippingDeliveryTime',
                             'handlingTime': {'@type': 'QuantitativeValue', 'minValue': 0, 'maxValue': 2, 'unitCode': 'DAY'},
                             'transitTime': {'@type': 'QuantitativeValue', 'minValue': 1, 'maxValue': 8, 'unitCode': 'DAY'}},
            'shippingConditions': cond}


def jsonld(p):
    offer = {
        '@type': 'Offer', 'url': f"{SITE}/produits/{p['slug']}", 'priceCurrency': 'EUR', 'price': price(p),
        'availability': 'https://schema.org/InStock' if in_stock(p) else 'https://schema.org/OutOfStock',
        'itemCondition': 'https://schema.org/NewCondition',
        'seller': {'@type': 'Organization', 'name': 'SLP Sound Light Prod', 'url': ORG + '/'},
        'shippingDetails': [SHIP(6.99, None, 20), SHIP(14.99, 20.01, 99.99), SHIP(0, 100, None)],  # 6,99 € jusqu'à 20 €, 14,99 € de 20 à 99,99 €, offerte dès 100 €
        'hasMerchantReturnPolicy': {'@type': 'MerchantReturnPolicy', 'applicableCountry': 'FR',
                                    'returnPolicyCategory': 'https://schema.org/MerchantReturnFiniteReturnWindow',
                                    'merchantReturnDays': 14, 'returnMethod': 'https://schema.org/ReturnByMail',
                                    'returnFees': 'https://schema.org/ReturnFeesCustomerResponsibility'},
    }
    prod = {'@context': 'https://schema.org', '@type': 'Product', 'name': p['name'], 'sku': f"SLP-{p['id']}",
            'description': summary(p), 'category': CAT_FULL.get(p['category'], ''),
            'brand': {'@type': 'Brand', 'name': 'SLP Sound Light Prod'}, 'offers': offer}
    if p.get('image'):
        prod['image'] = [SITE + p['image']]
    crumbs = {'@context': 'https://schema.org', '@type': 'BreadcrumbList', 'itemListElement': [
        {'@type': 'ListItem', 'position': 1, 'name': 'Accueil', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 2, 'name': 'Boutique', 'item': SITE + '/'},
        {'@type': 'ListItem', 'position': 3, 'name': p['name'], 'item': f"{SITE}/produits/{p['slug']}"}]}
    return ('<script type="application/ld+json">' + json.dumps(prod, ensure_ascii=False) + '</script>\n'
            '<script type="application/ld+json">' + json.dumps(crumbs, ensure_ascii=False) + '</script>')


# --- Produits associés : une machine à effets nécessite un consommable (poudre, liquide…) ---
FX_KEYS = ('etincelles', 'fumee', 'brouillard', 'mousse', 'bulles')


def _norm(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s or '') if not unicodedata.combining(c)).lower()


def is_acc(p):
    return bool(re.match(r'(poudre|liquide|fluide|recharge)\b', _norm(p['name'])))


def fx_key(p):
    n = _norm(p['name'])
    return next((k for k in FX_KEYS if k in n), None)


def related(p, products):
    """('acc', [consommables]) pour une machine, ('machines', [machines]) pour un consommable, sinon None."""
    k = fx_key(p)
    if not k:
        return None
    acc = is_acc(p)
    others = [q for q in products if q['slug'] != p['slug'] and fx_key(q) == k and is_acc(q) != acc
              and not (acc and _norm(q['name']).startswith('lot de'))]
    return ('machines' if acc else 'acc', others) if others else None


def need_block(p, products):
    r = related(p, products)
    if not r:
        return ''
    kind, items = r
    if kind == 'acc':
        rows = ''.join(
            f'<div class="pp-need-i"><a class="nm" href="/produits/{esc(q["slug"])}">'
            f'<span class="im"><img src="{esc(q.get("image") or "")}" alt="" loading="lazy"></span><b>{esc(q["name"])}</b></a>'
            f'<span class="pr">{fr_price(q)}</span>'
            f'<a class="btn btn-primary" href="/boutique.html?ajouter={esc(q["slug"])}">Ajouter</a></div>' for q in items)
        return ('<section class="pp-need"><h2>À prévoir avec cette machine</h2>'
                '<p>Consommable nécessaire à son fonctionnement, vendu séparément.</p>' + rows + '</section>')
    links = ''.join(f'<a href="/produits/{esc(q["slug"])}">{esc(q["name"])}</a>' for q in items)
    return f'<section class="pp-need"><h2>Compatible avec</h2><div class="pp-need-links">{links}</div></section>'


def pack_block(p, products):
    """Sur la fiche d'un produit unitaire : propose ses lots (slug-x2, slug-x4…) au-dessus du bouton d'achat."""
    if re.search(r'-x[0-9]+$', p['slug']):
        return ''
    packs = []
    for q in products:
        m = re.fullmatch(re.escape(p['slug']) + r'-x([0-9]+)', q['slug'])
        if m and in_stock(q):
            packs.append((int(m.group(1)), q))
    if not packs:
        return ''
    packs.sort(key=lambda t: t[0])
    pct = lambda n, q: (p['price_cents'] * n - q['price_cents']) / (p['price_cents'] * n)
    best = max(packs, key=lambda t: pct(*t))[0] if len(packs) > 1 else 0
    tiles = ''
    for n, q in packs:
        unit = round(q['price_cents'] / n)
        save = p['price_cents'] * n - q['price_cents']
        was = promo_was(q)
        old = (f'<s class="lot-was">{was / 100:.2f}'.replace('.', ',') + ' €</s>') if was else ''
        eco = (f'<span class="lot-eco">−{save / 100:.2f}'.replace('.', ',') + ' € d\'économie</span>') if save > 0 else ''
        flag = '<span class="lot-best">Meilleure offre</span>' if n == best else ''
        tiles += (f'<div class="lot{" lot-top" if n == best else ""}">{flag}'
                  f'<a class="lot-t" href="/produits/{esc(q["slug"])}">Lot de {n}</a>'
                  f'<div class="lot-p">{old}<b>{fr_price(q)}</b></div>'
                  f'<div class="lot-u">soit {unit / 100:.2f}'.replace('.', ',') + f' € l\'unité</div>{eco}'
                  f'<a class="btn btn-primary lot-b" href="/boutique.html?ajouter={esc(q["slug"])}">Ajouter le lot</a></div>')
    return ('<section class="pp-lots"><h2>Offres en lot</h2>'
            f'<div class="pp-lots-grid">{tiles}</div></section>')


TRACK_JS = """<script>
(function(){
  try{ if(localStorage.getItem('slp_admin_token')||localStorage.getItem('slp_notrack')) return; }catch(e){}
  var sid=null; try{ sid=sessionStorage.getItem('slp_visit_sid'); if(!sid){ sid=Date.now().toString(36)+Math.random().toString(36).slice(2); sessionStorage.setItem('slp_visit_sid',sid); } }catch(e){}
  fetch('https://soundlightprod.fr/api/track-visit',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({artist_slug:'boutique/__SLUG__',session_id:sid,ref:document.referrer})}).catch(function(){});
})();
</script>"""

def page(p, products, tpl):
    style, links, header, footer, shopbar = tpl
    url = f"{SITE}/produits/{p['slug']}"
    cat = CATS.get(p['category'], p['category'])
    _tl = type_label(p)
    title = f"{p['name']} — " + (f"{_tl}, " if _tl else '') + f"{CAT_FULL.get(p['category'], 'Matériel')} | Boutique SLP"
    desc = _trim_desc(TEXTES.get(p['slug']) or summary(p))
    sp = specs(p)
    spec_html = spec_table(sp) if len(sp) > 1 else ''
    intro = f'<p class="pp-intro">{esc(sp[0])}</p>' if len(sp) == 1 else ''
    days = delivery_days(p['slug'])
    eta = (f'<p class="pp-eta"><b>Livraison estimée : environ {days} jour{"s" if days > 1 else ""} après la commande.</b></p>' if in_stock(p) else '')
    stock = ('<span class="pp-stock">En stock</span>' if in_stock(p)
             else '<span class="pp-stock out">Bientôt de retour en stock</span>')
    buy = (f'<a class="btn btn-primary" href="/boutique.html?ajouter={esc(p["slug"])}">Ajouter au panier</a>' if in_stock(p)
           else f'<a class="btn btn-primary" href="/contact-boutique?motif=disponibilite&amp;produit={esc(p["slug"])}">Être prévenu du retour</a>')
    same = [q for q in products if q['category'] == p['category'] and q['slug'] != p['slug']]
    others = (same + [q for q in products if q['category'] != p['category']])[:4]
    more = ''.join(
        f'<a href="/produits/{esc(q["slug"])}"><div class="im"><img src="{esc(q.get("image") or "")}" alt="{esc(q["name"])}" loading="lazy"></div>'
        f'<div class="tx"><b>{esc(q["name"])}</b><span>{fr_price(q)}</span></div></a>' for q in others)
    _wa_txt = f"Bonjour, j'ai une question sur : {p['name']} (réf. SLP-{p['id']}) — boutique SLP"
    wa = ('<a class="pp-wa" href="https://wa.me/33631949653?text=' + urllib.parse.quote(_wa_txt) + '" target="_blank" rel="noopener">'
          '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.2 14.2c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.2-4.6-4-4.7-4.2-.1-.2-1.1-1.5-1.1-2.8s.7-2 .9-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.9 2.1c.1.2.1.4 0 .5l-.4.6c-.1.2-.3.3-.1.6.2.3.8 1.3 1.7 2.1 1.2 1 2.1 1.3 2.4 1.5.3.1.5.1.6-.1l.9-1.1c.2-.3.4-.2.7-.1l2 .9c.3.1.5.2.5.4.1.2.1.8-.1 1.4z"/></svg>'
          'Une question ? Écrivez-nous sur WhatsApp</a>')
    img = f'<img id="ppMain" src="{esc(p["image"])}" alt="{esc(p["name"])}">' if p.get('image') else ''
    extras = EXTRA_IMAGES.get(p['slug'], [])
    thumbs = ''
    if extras and p.get('image'):
        js = ("var m=document.getElementById('ppMain');m.src=this.dataset.src;"
              "document.querySelectorAll('.pp-thumbs button').forEach(function(b){b.classList.remove('on')});this.classList.add('on')")
        btns = []
        for i, u in enumerate([p['image']] + extras):
            cls = 'on' if i == 0 else ''
            alt = esc(p['name']) + ' – photo ' + str(i + 1)
            btns.append(f'<button type="button" class="{cls}" data-src="{esc(u)}" onclick="{js}"><img src="{esc(u)}" alt="{alt}"></button>')
        thumbs = '<div class="pp-thumbs">' + ''.join(btns) + '</div>'
    shopbar = shopbar.replace(f'href="{SITE}/en/" lang="en"', f'href="{SITE}/en/produits/{p["slug"]}" lang="en"')
    return f"""<!DOCTYPE html>
<html lang="fr">
<head>
<script src="https://soundlightprod.fr/consent.js" data-legal="/mentions-legales-boutique"></script><meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="index, follow">
<link rel="canonical" href="{url}">
<link rel="alternate" hreflang="fr" href="{url}"><link rel="alternate" hreflang="en" href="{SITE}/en/produits/{p['slug']}"><link rel="alternate" hreflang="x-default" href="{url}">
<meta property="og:type" content="product">
<meta property="og:title" content="{esc(p['name'])}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
{f'<meta property="og:image" content="{SITE}{esc(p["image"])}">' if p.get('image') else ''}
<meta property="product:price:amount" content="{price(p)}">
<meta property="product:price:currency" content="EUR">
{style}
{PAGE_CSS}
{links}
{jsonld(p)}
</head>
<body>
<!-- Page générée automatiquement par _boutique/build.py — ne pas modifier à la main -->
{header}

<div class="shop-light">
{shopbar}
<main class="pp">
  <nav class="pp-crumb" aria-label="Fil d'Ariane"><a href="/">Accueil</a> / <a href="/boutique.html">Boutique</a> / <a href="/boutique.html#{esc(p['category'])}">{esc(cat)}</a> / {esc(p['name'])}</nav>
  <div class="pp-grid">
    <div><div class="pp-img">{img}</div>{thumbs}{photo_note(p)}{video_block(p)}</div>
    <div>
      <span class="label">{esc(CAT_FULL.get(p['category'], cat))}</span>
      <h1>{esc(p['name'])}</h1>
      <div class="pp-price">{promo_html(p)}{fr_price(p)}</div>
      <div class="pp-ttc">Prix TTC · soit {fr_price_ht(p)} · Réf. SLP-{p['id']}</div>
      {stock}
      {eta}
      {pack_block(p, products)}
      <div class="pp-actions">{buy}<a class="btn btn-ghost" href="/boutique.html">Toute la boutique</a></div>
      {wa}
      <div class="pp-trust"><div><b>Garantie 2 ans</b>Matériel sélectionné par SLP</div><div><b>Livraison France</b>Expédition soignée</div><div><b>Paiement sécurisé</b>Carte bancaire via Stripe</div></div>
      {lead_html(p)}
      {intro}
      {f'<h2>Caractéristiques techniques</h2>{spec_html}' if spec_html else ''}
      {need_block(p, products)}
      {'' if sp else '<p class="pp-intro">Fiche technique détaillée sur demande : <a href="/contact-boutique?motif=conseil&amp;produit={esc(p["slug"])}" style="color:var(--paper)">contactez-nous</a>.</p>'}
    </div>
  </div>
  <section class="pp-more">
    <h2>Vous aimerez aussi</h2>
    <div class="pp-more-grid">{more}</div>
  </section>
</main>
</div>

{footer}
{TRACK_JS.replace('__SLUG__', p['slug'])}
</body>
</html>
"""


def feed(products):
    items = []
    for p in products:
        u = f"{SITE}/produits/{p['slug']}"
        items.append(f"""  <item>
    <g:id>SLP-{p['id']}</g:id>
    <g:title>{esc(p['name'])}</g:title>
    <g:description>{esc(summary(p))}</g:description>
    <g:link>{u}</g:link>
    {f'<g:image_link>{SITE}{esc(p["image"])}</g:image_link>' if p.get('image') else ''}
    <g:availability>{'in_stock' if in_stock(p) else 'out_of_stock'}</g:availability>
    <g:price>{price(p)} EUR</g:price>
    <g:condition>new</g:condition>
    <g:brand>SLP Sound Light Prod</g:brand>
    <g:identifier_exists>no</g:identifier_exists>
    <g:google_product_category>{esc(GOOGLE_CAT.get(p['category'], ''))}</g:google_product_category>
    <g:product_type>{esc(CAT_FULL.get(p['category'], ''))}</g:product_type>
  </item>""")
    return ('<?xml version="1.0" encoding="UTF-8"?>\n<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">\n<channel>\n'
            f'  <title>Boutique SLP Sound Light Prod</title>\n  <link>{SITE}/</link>\n'
            '  <description>Matériel son et lumière garanti 2 ans</description>\n' + '\n'.join(items) + '\n</channel>\n</rss>\n')


def update_boutique(products):
    f = ROOT / 'boutique.html'
    s = f.read_text(encoding='utf-8')
    groups = []
    for c in ('lumiere', 'son', 'effets', 'consommables'):
        ps = [p for p in products if p['category'] == c]
        if ps:
            groups.append(f'<div class="refs-col"><h3>{CAT_FULL[c]}</h3><ul>' + ''.join(
                f'<li><a href="/produits/{esc(p["slug"])}">{esc(p["name"])}</a> <span>{fr_price(p)}</span></li>' for p in ps) + '</ul></div>')
    store = {'@context': 'https://schema.org', '@type': 'OnlineStore', 'name': 'Boutique SLP Sound Light Prod',
             'url': SITE + '/', 'description': 'Matériel son et lumière professionnel garanti 2 ans, livré partout en France.',
             'parentOrganization': {'@type': 'Organization', 'name': 'SLP Sound Light Prod', 'url': ORG + '/'},
             'hasMerchantReturnPolicy': {'@type': 'MerchantReturnPolicy', 'applicableCountry': 'FR',
                                         'returnPolicyCategory': 'https://schema.org/MerchantReturnFiniteReturnWindow', 'merchantReturnDays': 14}}
    itemlist = {'@context': 'https://schema.org', '@type': 'ItemList', 'name': 'Catalogue de la boutique SLP',
                'itemListElement': [{'@type': 'ListItem', 'position': i, 'url': f"{SITE}/produits/{p['slug']}", 'name': p['name']}
                                    for i, p in enumerate(products, 1)]}
    # Liste des références repliée par défaut (page épurée) : les liens restent dans le HTML pour que Google trouve toutes les fiches
    block = ('<!-- refs:start (généré par _boutique/build.py) -->\n<section class="refs refs-fold">\n  <div class="wrap">\n'
             f'    <details><summary>Toutes nos références ({len(products)})</summary>\n    <div class="refs-grid">'
             + ''.join(groups) + '</div>\n    </details>\n  </div>\n</section>\n'
             '<script type="application/ld+json">' + json.dumps(store, ensure_ascii=False) + '</script>\n'
             '<script type="application/ld+json">' + json.dumps(itemlist, ensure_ascii=False) + '</script>\n<!-- refs:end -->')
    if '<!-- refs:start' in s:
        s = re.sub(r'<!-- refs:start.*?<!-- refs:end -->', lambda _: block, s, flags=re.S)
    else:
        s = s.replace('<footer>', block + '\n\n<footer>', 1)
    f.write_text(s, encoding='utf-8')


def update_sitemap(products):
    """Sitemap de la boutique (domaine .store) ; le sitemap du .fr ne liste plus la boutique ni les fiches."""
    f = ROOT / 'sitemap.xml'
    s = f.read_text(encoding='utf-8')
    s = re.sub(r'\s*<!-- produits:start -->.*?<!-- produits:end -->', '', s, flags=re.S)
    s = re.sub(r'\s*<url><loc>https://soundlightprod\.fr/boutique</loc>.*?</url>', '', s, flags=re.S)
    f.write_text(s, encoding='utf-8')
    urls = (f"\n  <url><loc>{SITE}/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url>" + ''.join(
        f"\n  <url><loc>{SITE}/produits/{p['slug']}</loc><changefreq>weekly</changefreq><priority>0.7</priority>"
        + (f"<image:image><image:loc>{SITE}{esc(p['image'])}</image:loc></image:image>" if p.get('image') else '') + '</url>'
        for p in products)
        + f"\n  <url><loc>{SITE}/contact-boutique</loc><changefreq>yearly</changefreq><priority>0.4</priority></url>"
        + ''.join(f"\n  <url><loc>{SITE}/en/{u}</loc><changefreq>weekly</changefreq><priority>0.5</priority></url>"
                  for u in [''] + [f"produits/{p['slug']}" for p in products] + ['contact-boutique']))
    (ROOT / 'sitemap-store.xml').write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" '
        'xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">' + urls + '\n</urlset>\n', encoding='utf-8')


def main():
    products = load(sys.argv[1] if len(sys.argv) > 1 else API)
    if not products:
        sys.exit('Catalogue vide : rien à générer (API indisponible ?)')
    order = {'lumiere': 0, 'son': 1, 'effets': 2, 'consommables': 3}
    products.sort(key=lambda p: (order.get(p['category'], 9), p['id']))
    out = ROOT / 'produits'
    out.mkdir(exist_ok=True)
    keep = set()
    tpl = template()
    for p in products:
        fn = out / f"{p['slug']}.html"
        fn.write_text(page(p, products, tpl), encoding='utf-8')
        keep.add(fn.name)
    for old in out.glob('*.html'):
        if old.name not in keep:
            old.unlink()
    (out / 'flux-google.xml').write_text(feed(products), encoding='utf-8')
    update_boutique(products)
    update_sitemap(products)
    try:  # une erreur sur l'anglais ne doit jamais bloquer la boutique française
        sys.path.insert(0, str(pathlib.Path(__file__).parent))
        import build_en
        build_en.build(products)
    except Exception as e:
        print('::warning::Version anglaise non régénérée :', repr(e))
    print(f'{len(products)} produits générés')


if __name__ == '__main__':
    main()

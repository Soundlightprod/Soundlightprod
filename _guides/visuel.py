"""Visuel Facebook et Instagram d'un guide (1080 × 1350).
Usage : python3 _guides/visuel.py "Titre court" "Point 1" "Point 2" … guides/nom-du-guide.jpg   (5 à 8 points, 45 caractères maximum chacun)
"""
import sys, html, pathlib
from playwright.sync_api import sync_playwright
R = pathlib.Path(__file__).resolve().parent.parent
titre, points, sortie = sys.argv[1], sys.argv[2:-1], sys.argv[-1]
assert 5 <= len(points) <= 8 and all(len(p) <= 45 for p in points) and len(titre) <= 60, "5 à 8 points de 45 caractères, titre de 60 maximum"
e = html.escape
titre = titre.replace(' :', '\u00a0:').replace(' ?', '\u00a0?')  # pas de ponctuation seule en début de ligne
page = f"""<style>@font-face{{font-family:LS;src:url(fonts/league-spartan-latin-900-normal.woff2)}}*{{margin:0;box-sizing:border-box}}
body{{width:1080px;height:1350px;background:radial-gradient(circle at 85% 0,#46205a,#0c0a14 62%);color:#f7f4ef;font-family:Inter,'Instrument Sans',Arial,sans-serif;padding:64px 70px;display:flex;flex-direction:column}}
.l{{height:100px;align-self:flex-start}}h1{{font:900 74px/76px LS,Arial;margin:44px 0 40px;text-transform:uppercase;letter-spacing:-1px;text-wrap:balance}}
ul{{list-style:none;padding:0;flex:1;display:flex;flex-direction:column;justify-content:space-evenly}}li{{font-size:36px;line-height:44px;display:flex;gap:24px;align-items:center}}li::before{{content:"";flex:none;width:36px;height:36px;border:4px solid #fc8024;border-radius:9px}}
.b{{height:8px;background:linear-gradient(90deg,#8c3290,#ff0953,#fc8024);margin:36px 0 26px}}p{{font-size:31px;font-weight:600;display:flex;justify-content:space-between}}</style>
<img class="l" src="slp-logo-dark.png"><h1>{e(titre)}</h1><ul>{''.join(f'<li>{e(x)}</li>' for x in points)}</ul><div class="b"></div><p><span>Enregistrez cette liste</span><span>soundlightprod.fr</span></p>"""
t = R / "_guides" / "_tmp.html"
t.write_text(f'<!doctype html><meta charset="utf-8"><base href="{R.as_uri()}/">{page}', encoding="utf-8")
try:
    with sync_playwright() as p:
        b = p.chromium.launch(); g = b.new_page(viewport=dict(width=1080, height=1350))
        g.goto(t.as_uri()); g.wait_for_timeout(500)
        assert g.evaluate("document.documentElement.scrollHeight") <= 1350, "Trop de texte pour l'image"
        g.screenshot(path=str(R / sortie), type="jpeg", quality=90); b.close()
finally:
    t.unlink()

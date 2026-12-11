"""Lee tablas de campeones de Wikipedia (en inglés) y resuelve el id de Wikidata de cada campeón."""
import json, os, re, sys, time, hashlib, urllib.parse, subprocess
from bs4 import BeautifulSoup

UA = "GoleroBot/1.0 (https://golero.net; contacto en el sitio)"
CACHE = "/home/claude/wp/cache"
os.makedirs(CACHE, exist_ok=True)


def get(url):
    for i in range(8):
        r = subprocess.run(["curl", "-sS", "-m", "60", "-w", "\n%{http_code}", "-H", f"User-Agent: {UA}", url], capture_output=True, text=True)
        body, _, code = r.stdout.rpartition("\n")
        if code == "200":
            return body
        time.sleep(10 * (i + 1))
    raise RuntimeError(f"fallo {url[:100]} {code}")


def pagina(titulo, lang="en"):
    f = os.path.join(CACHE, hashlib.md5((lang + titulo).encode()).hexdigest() + ".json")
    if os.path.exists(f):
        return json.load(open(f))
    url = f"https://{lang}.wikipedia.org/w/api.php?" + urllib.parse.urlencode(dict(action="parse", page=titulo, prop="text", format="json", formatversion=2, redirects=1))
    j = json.loads(get(url))
    time.sleep(1.5)
    if "parse" not in j:
        raise RuntimeError(f"sin página {titulo}")
    d = {"title": j["parse"]["title"], "html": j["parse"]["text"]}
    json.dump(d, open(f, "w"))
    return d


def limpiar(s):
    s = re.sub(r"\[[^\]]*\]", "", s)
    s = re.sub(r"\(\d+\)\s*$", "", s.strip())
    return re.sub(r"\s+", " ", s).strip()


def grilla(tabla):
    filas = tabla.find_all("tr")
    g = []
    for ri, tr in enumerate(filas):
        while len(g) <= ri:
            g.append({})
        ci = 0
        for c in tr.find_all(["td", "th"], recursive=False):
            while ci in g[ri]:
                ci += 1
            rs = int(c.get("rowspan", 1) or 1) if str(c.get("rowspan", "1")).isdigit() else 1
            cs = int(c.get("colspan", 1) or 1) if str(c.get("colspan", "1")).isdigit() else 1
            for a in range(rs):
                while len(g) <= ri + a:
                    g.append({})
                for b in range(cs):
                    g[ri + a][ci + b] = c
            ci += cs
    return [[r.get(i) for i in range(max(r.keys()) + 1)] if r else [] for r in g]


def tablas(titulo):
    soup = BeautifulSoup(pagina(titulo)["html"], "lxml")
    out = []
    for i, t in enumerate(soup.select("table.wikitable")):
        g = grilla(t)
        hr = next((k for k, r in enumerate(g) if r and any(c is not None and c.name == "th" and re.search(r"champion|winner|campe", c.get_text(), re.I) for c in r)), -1)
        if hr < 0:
            continue
        hdr = [limpiar(c.get_text(" ")) if c is not None else "" for c in g[hr]]
        prev = t.find_previous(["h2", "h3", "h4"])
        out.append(dict(i=i, hr=hr, hdr=hdr, n=len(g) - hr - 1, sec=limpiar(prev.get_text()) if prev else ""))
    return out


def filas(titulo, ti, sc, cc, hr=0):
    soup = BeautifulSoup(pagina(titulo)["html"], "lxml")
    t = soup.select("table.wikitable")[ti]
    g = grilla(t)
    scs = sc if isinstance(sc, list) else [sc]
    out, vistas = [], set()
    for r in g[hr + 1:]:
        if not r or len(r) <= cc or r[cc] is None or any(len(r) <= i or r[i] is None for i in scs):
            continue
        partes = []
        for i in scs:
            v = limpiar(r[i].get_text(" "))
            if v and v not in partes:
                partes.append(v)
        s = " ".join(partes)
        if not re.search(r"(1[89]\d\d|20\d\d)", s):
            continue
        celda = r[cc]
        if id(celda) in vistas:
            continue
        vistas.add(id(celda))
        for sup in celda.find_all("sup"):
            sup.decompose()
        nombre = limpiar(celda.get_text(" "))
        if not nombre or nombre == s or re.search(r"not held|cancel|abandon|suspend|no champion|unfinished|not awarded|not played|^[–—-]$|^\(", nombre, re.I):
            continue
        links = [a for a in celda.find_all("a", href=True) if a["href"].startswith("/wiki/") and not re.match(r"/wiki/(File|Help|Image):", a["href"]) and len(a.get_text().strip()) > 1]
        links.sort(key=lambda a: -len(a.get_text()))
        titulo_link = urllib.parse.unquote(links[0]["href"][6:].split("#")[0]) if links else None
        out.append([s, nombre, titulo_link])
    return out


def qids(titulos):
    titulos = [t for t in dict.fromkeys(titulos) if t]
    res = {}
    for k in range(0, len(titulos), 50):
        lote = titulos[k:k + 50]
        url = "https://en.wikipedia.org/w/api.php?" + urllib.parse.urlencode(dict(action="query", prop="pageprops", ppprop="wikibase_item", redirects=1, format="json", titles="|".join(lote)))
        j = json.loads(get(url))
        time.sleep(1)
        mapa = {}
        for n in j["query"].get("normalized", []) + j["query"].get("redirects", []):
            mapa[n["from"]] = n["to"]
        por_titulo = {p["title"]: p.get("pageprops", {}).get("wikibase_item") for p in j["query"]["pages"].values()}
        for t0 in lote:
            t = t0.replace("_", " ")
            for _ in range(3):
                if t in mapa:
                    t = mapa[t]
            res[t0] = por_titulo.get(t)
    return res


if __name__ == "__main__":
    for p in sys.argv[1:]:
        try:
            d = pagina(p)
            print("=====", p, "=>", d["title"])
            for x in tablas(p):
                print(f"  #{x['i']} h{x['hr']} n{x['n']} [{x['sec'][:40]}] {' / '.join(x['hdr'])[:110]}")
        except Exception as e:
            print("=====", p, "ERROR", e)


def qids_wd(titulos):
    """Ids de Wikidata de artículos de en.wikipedia, por la API de Wikidata (sigue redirecciones)."""
    titulos = [t for t in dict.fromkeys(titulos) if t]
    res = {}
    for k in range(0, len(titulos), 50):
        lote = titulos[k:k + 50]
        url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode(dict(action="wbgetentities", sites="enwiki", titles="|".join(t.replace("_", " ") for t in lote), props="sitelinks", sitefilter="enwiki", normalize=1, redirects="yes", format="json"))
        j = json.loads(get(url))
        time.sleep(1)
        por = {}
        for q, e in j.get("entities", {}).items():
            if q.startswith("Q") and "sitelinks" in e and "enwiki" in e["sitelinks"]:
                por[e["sitelinks"]["enwiki"]["title"]] = q
        norm = {n["from"]: n["to"] for n in j.get("normalized", {}).get("n", [])} if isinstance(j.get("normalized"), dict) else {}
        for t0 in lote:
            t = t0.replace("_", " ")
            t = norm.get(t, t)
            res[t0] = por.get(t)
        # los que no aparecieron (redirecciones): resolver uno por uno con la API de Wikipedia más tarde
    return res


def sparql(q):
    url = "https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": q, "format": "json"})
    for i in range(6):
        r = subprocess.run(["curl", "-sS", "-m", "120", "-w", "\n%{http_code}", "-H", f"User-Agent: {UA}", "-H", "Accept: application/sparql-results+json", url], capture_output=True, text=True)
        body, _, code = r.stdout.rpartition("\n")
        if code == "200":
            return json.loads(body)["results"]["bindings"]
        time.sleep(15 * (i + 1))
    raise RuntimeError("sparql " + code)


def qids_sparql(titulos):
    """Por el título del artículo (sitelink de en.wikipedia) y, si es una redirección,
    por la etiqueta o un alias en inglés de un club o selección."""
    titulos = [t.replace("_", " ") for t in dict.fromkeys(titulos) if t]
    res = {}
    def lit(t):
        return '"' + t.replace("\\", "\\\\").replace('"', '\\"') + '"@en'
    for k in range(0, len(titulos), 80):
        lote = titulos[k:k + 80]
        vals = " ".join(lit(t) for t in lote)
        filas = sparql(f"""SELECT ?t ?item WHERE {{ VALUES ?t {{ {vals} }}
          ?art schema:about ?item; schema:isPartOf <https://en.wikipedia.org/>; schema:name ?t. }}""")
        for f in filas:
            res[f["t"]["value"]] = f["item"]["value"].split("/")[-1]
        faltan = []  # sin búsqueda por etiqueta: puede dar un club homónimo
        if faltan:
            vals = " ".join(lit(t) for t in faltan)
            filas = sparql(f"""SELECT ?t ?item WHERE {{ VALUES ?t {{ {vals} }}
              {{ ?item rdfs:label ?t }} UNION {{ ?item skos:altLabel ?t }}
              ?item wdt:P31/wdt:P279* ?tipo. VALUES ?tipo {{ wd:Q476028 wd:Q6979593 wd:Q847017 }} }}""")
            for f in filas:
                res.setdefault(f["t"]["value"], f["item"]["value"].split("/")[-1])
        time.sleep(2)
    return {t: res.get(t.replace("_", " ")) for t in res} | {t: res.get(t) for t in titulos}


def tablas_todas(titulo):
    soup = BeautifulSoup(pagina(titulo)["html"], "lxml")
    out = []
    for i, t in enumerate(soup.select("table.wikitable")):
        g = grilla(t)
        if not g or not g[0]:
            continue
        hdr = [limpiar(c.get_text(" ")) if c is not None else "" for c in g[0]]
        prev = t.find_previous(["h2", "h3", "h4"])
        out.append(dict(i=i, hdr=hdr, n=len(g) - 1, sec=limpiar(prev.get_text()) if prev else ""))
    return out


def por_club(titulo, ti, club_col, anios_col, hr=0):
    """Tablas «por club»: el club y la lista de años o temporadas que ganó."""
    soup = BeautifulSoup(pagina(titulo)["html"], "lxml")
    t = soup.select("table.wikitable")[ti]
    g = grilla(t)
    out = []
    for r in g[hr + 1:]:
        if not r or len(r) <= max(club_col, anios_col) or r[club_col] is None or r[anios_col] is None:
            continue
        celda = r[club_col]
        for sup in celda.find_all("sup"):
            sup.decompose()
        nombre = limpiar(celda.get_text(" "))
        links = [a for a in celda.find_all("a", href=True) if a["href"].startswith("/wiki/") and not re.match(r"/wiki/(File|Help|Image):", a["href"]) and len(a.get_text().strip()) > 1]
        links.sort(key=lambda a: -len(a.get_text()))
        tl = urllib.parse.unquote(links[0]["href"][6:].split("#")[0]) if links else None
        texto = limpiar(r[anios_col].get_text(" "))
        for m in re.finditer(r"(1[89]\d{2}|20\d{2})(?:\s*[–-]\s*(\d{2,4}))?", texto):
            s = m.group(0).replace(" ", "")
            out.append([s, nombre, tl])
    return out

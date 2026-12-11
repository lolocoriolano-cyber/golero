"""Segunda tanda: listas de Wikipedia que reemplazan a las de Wikidata y copas nuevas
(Recopa, supercopas, Mundial de Clubes, copas viejas de Conmebol y de Argentina).
Se suma a manual.json (lo que ya estaba, salvo lo que se reemplaza acá)."""
import json, re, subprocess, urllib.parse
import extraer as E

W = "https://en.wikipedia.org/wiki/"
MANUAL = "/home/claude/golero/lib/campeones/manual.json"
BASURA = re.compile(r"(won|aggregate|not played|not concluded|pandemic|not awarded|shared|^NOTA$|^Champions$)", re.I)

# slug: (nombre o None si tiene página en Golero, página, [(tipo, args...)], opciones)
SPEC = {
    # Reemplazos de Wikidata
    "copa-libertadores": (None, "List of Copa Libertadores finals", [("f", 1, 0, 2)], {}),
    "champions-league": (None, "List of European Cup and UEFA Champions League finals", [("f", 1, 0, 2)], {}),
    "europa-league": (None, "List of UEFA Cup and Europa League finals", [("f", 1, 0, 2)], {}),
    "premier-league": (None, "List of English football champions", [("f", 0, 1, 2)], {}),
    "laliga": (None, "List of Spanish football champions", [("f", 1, 0, 1)], {}),
    "serie-a": (None, "List of Italian football champions", [("f", 0, 0, 1), ("f", 1, 0, 1), ("f", 2, 0, 1), ("f", 3, 0, 1), ("f", 5, 0, 1)], {}),
    "bundesliga": (None, "List of German football champions", [("f", 0, 0, 1), ("f", 2, 0, 1), ("f", 3, 0, 1), ("f", 6, 0, 1)], {}),
    "ligue-1": (None, "List of French football champions", [("f", 1, 1, 2)], {"desde": 1933}),
    "eredivisie": (None, "List of Dutch football champions", [("f", 0, 0, 1), ("f", 1, 0, 1)], {}),
    "mundial": (None, "List of FIFA World Cup finals", [("f", 1, 0, 1)], {"selecciones": True}),
    "eurocopa": (None, "List of UEFA European Championship finals", [("f", 1, 0, 1)], {"selecciones": True}),
    "carabao-cup": (None, "List of EFL Cup finals", [("f", 1, 0, 1)], {}),
    "copa-del-rey": (None, "List of Copa del Rey finals", [("f", 0, 0, 1, -1)], {}),
    "dfb-pokal": (None, "List of DFB-Pokal finals", [("f", 0, 0, 1)], {}),
    "coupe-de-france": (None, "List of Coupe de France finals", [("f", 0, 0, 1)], {}),
    "championship": (None, "EFL Championship", [("f", 1, 0, 1)], {"sin_puntos": True}),
    "ligue-2": (None, "Ligue 2", [("c", 2, 0, 3)], {}),
    "copa-venezuela": (None, "Copa Venezuela", [("f", 0, 1, 2)], {}),
    # Copas nuevas, sin página propia en Golero
    "conference-league": ("UEFA Conference League", "List of UEFA Conference League finals", [("f", 1, 0, 2)], {}),
    "recopa-sudamericana": ("Recopa Sudamericana", "Recopa Sudamericana", [("c", 0, 0, 3)], {}),
    "supercopa-uefa": ("Supercopa de Europa", "List of UEFA Super Cup matches", [("f", 1, 0, 2)], {}),
    "recopa-europa": ("Recopa de Europa", "UEFA Cup Winners' Cup", [("f", 0, 0, 1)], {}),
    "supercopa-libertadores": ("Supercopa Libertadores", "Supercopa Libertadores", [("c", 1, 0, 3)], {}),
    "copa-conmebol": ("Copa Conmebol", "Copa CONMEBOL", [("c", 1, 0, 3)], {}),
    "copa-mercosur": ("Copa Mercosur", "Copa Mercosur", [("c", 1, 0, 3)], {}),
    "copa-merconorte": ("Copa Merconorte", "Copa Merconorte", [("c", 2, 0, 3)], {}),
    "copa-de-oro": ("Copa de Oro Nicolás Leoz", "Copa de Oro Nicolás Leoz", [("c", 1, 0, 3)], {}),
    "copa-interamericana": ("Copa Interamericana", "Copa Interamericana", [("c", 2, 0, 3)], {}),
    "copa-master-supercopa": ("Copa Máster de Supercopa", "Copa Master de Supercopa", [("c", 1, 0, 3)], {}),
    "copa-ganadores-de-copa": ("Copa Ganadores de Copa", "Copa Ganadores de Copa", [("f", 0, 0, 1)], {}),
    "copa-suruga": ("Copa Suruga Bank", "Suruga Bank Championship", [("c", 1, 0, 3)], {}),
    "supercopa-espana": ("Supercopa de España", "Supercopa de España", [("c", 4, 0, 4)], {}),
    "supercopa-italia": ("Supercopa de Italia", "Supercoppa Italiana", [("c", 3, 0, 4)], {}),
    "supercopa-alemania": ("Supercopa de Alemania", "DFL-Supercup", [("c", 1, 0, 3)], {}),
    "community-shield": ("Community Shield", "List of FA Community Shield matches", [("f", 1, 1, 2, -1)], {}),
    "supercopa-francia": ("Supercopa de Francia", "Trophée des Champions", [("c", 1, 0, 3)], {}),
    "supercopa-portugal": ("Supercopa de Portugal", "Supertaça Cândido de Oliveira", [("c", 3, 0, 3)], {}),
    "supercopa-paises-bajos": ("Supercopa de Países Bajos", "Johan Cruyff Shield", [("c", 2, 0, 3)], {}),
    "supercopa-argentina": ("Supercopa Argentina", "Supercopa Argentina", [("f", 0, 1, 2)], {}),
    "trofeo-de-campeones": ("Trofeo de Campeones", "Trofeo de Campeones de la Liga Profesional", [("f", 0, 1, 2)], {}),
    "copa-de-la-liga-profesional": ("Copa de la Liga Profesional", "Copa de la Liga Profesional", [("f", 0, 1, 2, -1)], {}),
    "supercopa-internacional": ("Supercopa Internacional", "Supercopa Internacional", [("f", 0, 1, 2)], {}),
    "copa-de-la-superliga": ("Copa de la Superliga", "Copa de la Superliga", [("f", 0, 1, 2)], {}),
    "copa-jockey-club": ("Copa de Competencia Jockey Club", "Copa de Competencia Jockey Club", [("c", 1, 1, 3, -1)], {}),
    "copa-de-honor-mcba": ("Copa de Honor Municipalidad de Buenos Aires", "Copa de Honor Municipalidad de Buenos Aires", [("c", 1, 1, 3, -1)], {}),
    "copa-ibarguren": ("Copa Ibarguren", "Copa Ibarguren", [("c", 1, 1, 3, -1)], {}),
    "copa-escobar": ("Copa Adrián C. Escobar", "Copa Adrián C. Escobar", [("c", 1, 1, 3, -1)], {}),
    "copa-la-nacion": ("Copa de Competencia La Nación", "Copa de Competencia La Nación", [("f", 0, 1, 2)], {}),
    "copa-estimulo": ("Copa Estímulo", "Copa Estímulo", [("f", 0, 1, 2)], {}),
    "copa-aldao": ("Copa Aldao (Río de la Plata)", "Copa Aldao", [("c", 1, 0, 2, -1)], {}),
    "copa-cousenier": ("Copa de Honor Cousenier", "Copa de Honor Cousenier", [("c", 1, 0, 2, -1)], {}),
}
# Ediciones únicas, leídas del texto de su artículo en Wikipedia.
SUELTAS = {
    "copa-master-conmebol": ("Copa Máster de Conmebol", "Copa Master de CONMEBOL", [("1996", "São Paulo", "São Paulo FC")]),
    "copa-suecia": ("Copa Suecia", "Copa Suecia", [("1958", "Atlanta", "Club Atlético Atlanta")]),
    "copa-centenario": ("Copa Centenario de la AFA", "Copa Centenario de la AFA", [("1993", "Gimnasia y Esgrima (LP)", "Club de Gimnasia y Esgrima La Plata")]),
}
PREF = {"Ape": "Apertura", "Cla": "Clausura"}


def temporada(s):
    s = s.strip()
    m = re.search(r"(1[89]\d{2}|20\d{2})(?:\s*[–-]\s*(\d{4}|\d{2})\b)?", s)
    y0 = int(m.group(1)); fin = m.group(2)
    if fin:
        y1 = int(fin) if len(fin) == 4 else (y0 // 100) * 100 + int(fin)
        if y1 < y0:
            y1 += 100
        if y1 - y0 > 1:  # «1921–24»: período, no temporada
            return f"{y0}-{str(y1)[2:]}", y1
        return f"{y0}-{str(y1)[2:]}", y1
    return str(y0), y0


def limpiar_nombre(n, sin_puntos=False):
    n = re.sub(r"[*§‡#†]+", "", n)
    n = re.sub(r"\(\s*\d+\s*\)", "", n)
    n = re.sub(r"\((CCI|FIGC|ULIC)\)", "", n)
    if sin_puntos:
        n = re.sub(r"\s+\d{2,3}$", "", n)
    return re.sub(r"\s+", " ", n).strip()


def main():
    actual = json.load(open(MANUAL))
    filas_por = {}
    titulos = set()
    for slug, (nombre, pagina, tablas, op) in SPEC.items():
        rows = []
        for t in tablas:
            if t[0] == "f":
                rows += E.filas(pagina, *t[1:])
            else:
                rows += E.por_club(pagina, *t[1:])
        filas_por[slug] = rows
        for s, n, tl in rows:
            if tl:
                titulos.add(tl.replace("_", " "))
    for slug, (nombre, pagina, eds) in SUELTAS.items():
        for _, _, tl in eds:
            titulos.add(tl)
    q = E.qids_sparql(sorted(titulos))

    for slug, (nombre, pagina, tablas, op) in SPEC.items():
        eds = []
        for s, n, tl in filas_por[slug]:
            if BASURA.search(n):
                continue
            t, a = temporada(s)
            if op.get("desde") and a < op["desde"]:
                continue
            c = limpiar_nombre(n, op.get("sin_puntos"))
            e = {"t": t, "a": a, "c": c}
            if tl and q.get(tl.replace("_", " ")):
                e["q"] = q[tl.replace("_", " ")]
            if op.get("selecciones") and tl and "national" in tl:
                e["p"] = tl.replace("_", " ").replace(" national football team", "").replace(" national under-23 football team", "")
            if "(CCI)" in s or "CCI" in n:
                e["n"] = "Confederazione Calcistica Italiana"
            eds.append(e)
        # temporadas con más de un campeón (salvo copas «por club» con años repetidos legítimos)
        por = {}
        for e in eds:
            por.setdefault(e["t"], []).append(e)
        for t, es in por.items():
            if len(es) > 1:
                for e in es:
                    e.setdefault("n", "más de un campeón en la temporada")
        eds = [e for _, e in sorted(enumerate(eds), key=lambda x: (-x[1]["a"], -x[0]))]
        lista = {"fuente": "wikipedia", "url": W + urllib.parse.quote(pagina.replace(" ", "_")), "incompleta": False, "ediciones": eds}
        if nombre:
            lista["nombre"] = nombre
        actual[slug] = lista
    for slug, (nombre, pagina, eds) in SUELTAS.items():
        actual[slug] = {"nombre": nombre, "fuente": "wikipedia", "url": W + urllib.parse.quote(pagina.replace(" ", "_")), "incompleta": False,
                        "ediciones": [dict(t=s, a=int(s), c=c, **({"q": q[tl]} if q.get(tl) else {})) for s, c, tl in eds]}
    # Sin enlace en la tabla: el id de otra fila con el mismo nombre (misma
    # competición primero, después cualquiera), solo si no hay ambigüedad.
    def mapa(listas):
        m = {}
        for L in listas:
            for e in L["ediciones"]:
                if e.get("q"):
                    m.setdefault(e["c"], set()).add(e["q"])
        return {k: next(iter(v)) for k, v in m.items() if len(v) == 1}
    glob = mapa(actual.values())
    for slug in SPEC:
        loc = mapa([actual[slug]])
        for e in actual[slug]["ediciones"]:
            if "q" not in e:
                qq = loc.get(e["c"]) or glob.get(e["c"])
                if qq:
                    e["q"] = qq
    json.dump(actual, open(MANUAL, "w"), ensure_ascii=False, indent=0)
    for slug in list(SPEC) + list(SUELTAS):
        L = actual[slug]
        sinq = sum(1 for e in L["ediciones"] if "q" not in e)
        print(f"{slug:28s} {len(L['ediciones']):4d} sin_qid={sinq:3d} {[(e['t'], e['c']) for e in L['ediciones'][:2]]}")


main()

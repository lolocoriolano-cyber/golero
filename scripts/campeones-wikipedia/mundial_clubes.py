import json, re, urllib.parse
import extraer as E
MANUAL = "/home/claude/golero/lib/campeones/manual.json"
actual = json.load(open(MANUAL))
cwc = E.filas("List of FIFA Club World Cup finals", 1, 0, 2)
q = E.qids_sparql([tl.replace("_", " ") for _, _, tl in cwc if tl])
eds = []
for s, n, tl in cwc:
    y = int(re.search(r"\d{4}", s).group(0))
    e = {"t": str(y), "a": y, "c": n, "n": "Mundial de Clubes FIFA"}
    if tl and q.get(tl.replace("_", " ")): e["q"] = q[tl.replace("_", " ")]
    eds.append(e)
rows = E.sparql("""SELECT ?s ?y ?w ?wl WHERE { ?s wdt:P3450 wd:Q182473; wdt:P1346 ?w. OPTIONAL{?s wdt:P585 ?pit} OPTIONAL{?s wdt:P580 ?ini}
  BIND(YEAR(COALESCE(?pit, ?ini)) AS ?y) ?w rdfs:label ?wl FILTER(lang(?wl)="en") }""")
inter = {}
for r in rows:
    y = int(r["y"]["value"]) if "y" in r else None
    inter.setdefault(y, set()).add((r["wl"]["value"], r["w"]["value"].split("/")[-1]))
print(sorted((k, v) for k, v in inter.items() if k)[:5], len(inter), sorted(k for k in inter if k))
for y, ws in inter.items():
    if not y: continue
    for wl, qq in ws:
        eds.append({"t": str(y), "a": y, "c": wl, "q": qq, "n": "Copa Intercontinental"})
eds.sort(key=lambda e: -e["a"])
actual["mundial-de-clubes"] = {"nombre": "Mundial de Clubes (con la Copa Intercontinental 1960-2004)", "fuente": "wikipedia",
  "url": "https://en.wikipedia.org/wiki/List_of_FIFA_Club_World_Cup_finals", "incompleta": False, "ediciones": eds}
json.dump(actual, open(MANUAL, "w"), ensure_ascii=False, indent=0)
print(len(eds))

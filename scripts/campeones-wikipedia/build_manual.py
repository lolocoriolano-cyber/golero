import json, re
W = "https://en.wikipedia.org/wiki/"
SLUG = {
 "ARG": ("liga-profesional-argentina", "List_of_Argentine_Primera_Divisi%C3%B3n_champions"),
 "S": ("copa-sudamericana", "List_of_Copa_Sudamericana_finals"), "B": ("brasileirao", "List_of_Brazilian_football_champions"),
 "M": ("mls", "List_of_MLS_Cup_finals"), "L": ("leagues-cup", "Leagues_Cup"), "I": ("copa-intercontinental", "FIFA_Intercontinental_Cup"),
 "A": ("copa-argentina", "Copa_Argentina"), "F": ("torneo-federal-a", "Torneo_Federal_A"),
 "U": ("liga-uruguaya", "Liga_AUF_Uruguaya"), "CH": ("liga-chilena", "Liga_de_Primera"), "CO": ("liga-colombiana", "Liga_DIMAYOR"),
 "PY": ("liga-paraguaya", "APF_Divisi%C3%B3n_de_Honor"), "EC": ("liga-ecuatoriana", "LigaPro_Serie_A"), "BO": ("liga-boliviana", "FBF_Divisi%C3%B3n_Profesional"),
 "PE": ("liga-peruana", "List_of_Peruvian_football_champions"), "MX": ("liga-mx", "List_of_Mexican_football_champions"),
 "LE": ("liga-expansion-mx", "List_of_Mexican_football_champions"), "CMX": ("copa-mx", "Copa_MX"), "PN": ("primera-nacional", "Primera_Nacional"),
 "BM": ("primera-b-metro", "Primera_B_Metropolitana"), "PC": ("primera-c", "Primera_C"),
 "IT": ("coppa-italia", "List_of_Coppa_Italia_finals"), "TP": ("taca-de-portugal", "List_of_Ta%C3%A7a_de_Portugal_finals"), "KN": ("knvb-beker", "KNVB_Cup"),
 "CCH": ("copa-chile", "Copa_Chile"), "CCO": ("copa-colombia", "Copa_Colombia"),
 "SB": ("serie-b", "Serie_B"), "2B": ("2-bundesliga", "2._Bundesliga"), "LP2": ("liga-portugal-2", "Liga_Portugal_2"),
 "CB": ("copa-do-brasil", "Copa_do_Brasil"), "CC": ("concacaf-champions-cup", "List_of_CONCACAF_Champions_Cup_and_Champions_League_finals"), "PL": ("primeira-liga", "List_of_Portuguese_football_champions"), "VE": ("liga-venezolana", "Liga_FUTVE"), "SBB": ("brasileirao-serie-b", "Campeonato_Brasileiro_S%C3%A9rie_B"), "L2": ("laliga-2", "Segunda_Divisi%C3%B3n"), "ED": ("eerste-divisie", "Eerste_Divisie"),
 "SU": ("segunda-uruguay", "Uruguayan_Segunda_Divisi%C3%B3n"), "BCH": ("primera-b-chile", "Primera_B_de_Chile"), "BCO": ("primera-b-colombia", "Categor%C3%ADa_Primera_B"),
}
PREF = {"Ape": "Apertura", "Cla": "Clausura", "Inv": "Invierno", "Ver": "Verano", "Bic": "Bicentenario", "Guard": "Guardianes", "Mex": "México", "Prode": "Prode"}
TORNEO_ES = {"(H)": "Copa de Honor", "(C)": "Copa Campeonato", "(O)": "Copa de Oro", "Liga": "Campeonato de Liga", "Segundo Torneo": "Segundo Torneo"}
DISIDENTE = {"FAF": "FAF", "AAmF": "AAmF", "AAm": "AAmF", "LAF": "LAF"}
BASURA = re.compile(r"(won|aggregate|not played|not concluded|pandemic|not awarded|^NOTA$|^Champions$|Northern champions)", re.I)

def temporada(s):
    s = s.strip()
    m = re.match(r"^([A-Za-zé]+)–(\d{4})$", s)
    if m:
        return f"{PREF.get(m.group(1), m.group(1))} {m.group(2)}", int(m.group(2)), None
    m = re.search(r"(1[89]\d{2}|20\d{2})(?:\s*[–-]\s*(\d{4}|\d{2}|I{1,2})\b)?", s)
    y0 = int(m.group(1)); fin = m.group(2)
    if fin and fin.startswith("I"):
        t, a = f"{y0}-{fin}", y0
    elif fin:
        y1 = int(fin) if len(fin) == 4 else (y0 // 100) * 100 + int(fin)
        if y1 < y0: y1 += 100
        t, a = f"{y0}-{str(y1)[2:]}", y1
    else:
        t, a = str(y0), y0
    resto = (s[:m.start()] + " " + s[m.end():]).strip()
    resto = re.sub(r"\b(1[89]\d{2}|20\d{2})\b", "", resto).strip()
    nota = None
    for k, v in DISIDENTE.items():
        if re.fullmatch(k, resto):
            return t, a, f"asociación disidente {v}"
    if resto:
        resto = TORNEO_ES.get(resto, resto)
        t = f"{resto} {t}"
    return t, a, nota

def limpiar(nombre, q):
    n = re.sub(r"\s*[*§‡#]+", "", nombre).replace("(LIB)", "").strip()
    if re.search(r"\b(II|III|IV)\b|\(Res\.\)", n):
        q = None
        n = re.sub(r"\s*\(Res\.\)", "", n)
    n = re.sub(r"\s+\d$", "", n).strip()
    return n, (q or None)

listas = {}
def agregar(code, s, nombre, q):
    if not nombre or BASURA.search(nombre): return
    slug, page = SLUG[code]
    t, a, nota = temporada(s)
    n, q = limpiar(nombre, q)
    L = listas.setdefault(slug, {"fuente": "wikipedia", "url": W + page, "incompleta": False, "ediciones": []})
    e = {"t": t, "a": a, "c": n}
    if q: e["q"] = q
    if nota: e["n"] = nota
    L["ediciones"].append(e)

for line in open("arg.txt"):
    s, n, q = line.rstrip("\n").split("|"); agregar("ARG", s, n, q)
for line in open("lote1.txt"):
    c, s, n, q = line.rstrip("\n").split("|"); agregar(c, s, n, q)
for line in open("lote2.txt"):
    c, s, n, q = line.rstrip("\n").split("|"); agregar(c, s, n, q)
for f in ["lote3.txt", "lote4.txt", "lote5.txt", "lote6.txt", "lote7.txt", "lote8.txt"]:
    clubs = {}
    for line in open(f):
        line = line.rstrip("\n")
        if line.startswith("CLUBS "):
            for m in re.finditer(r"(\d+):(.*?)\|(Q\d+)?(?=;\d+:|$)", line[6:]):
                clubs[m.group(1)] = (m.group(2), m.group(3) or "")
        elif line.startswith("#"):
            code, body = line[1:].split(" ", 1)
            for par in body.split(";"):
                s, i = par.rsplit("=", 1); agregar(code, s, *clubs[i])

# Notas por temporadas con más de un campeón
for slug, L in listas.items():
    por = {}
    for e in L["ediciones"]: por.setdefault(e["t"], []).append(e)
    for t, es in por.items():
        if len(es) < 2: continue
        # Un campeón oficial y otro de una asociación disidente: ya está aclarado.
        if any(e.get("n", "").startswith("asociación disidente") for e in es): continue
        if slug == "2-bundesliga":
            for e, g in zip(es, ["Norte", "Sur"]): e["n"] = g
        elif slug == "brasileirao":
            for e in es: e["n"] = "Taça Brasil y Torneo Roberto Gomes Pedrosa"
        else:
            for e in es: e.setdefault("n", "co-campeones" if slug == "concacaf-champions-cup" else "más de un campeón en la temporada")
    # orden: más nuevos primero, estable
    L["ediciones"] = [e for _, e in sorted(enumerate(L["ediciones"]), key=lambda x: (-x[1]["a"], -x[0]))]
json.dump(listas, open("/home/claude/golero/lib/campeones/manual.json", "w"), ensure_ascii=False, indent=0)
for slug, L in listas.items():
    sinq = sum(1 for e in L["ediciones"] if "q" not in e)
    print(f"{slug:28s} {len(L['ediciones']):4d} sin_qid={sinq:3d}  {[ (e['t'], e['c'], e.get('n')) for e in L['ediciones'][:2]]}")

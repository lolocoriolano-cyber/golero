"""Convierte el wikitexto de las tablas a HTML simple para reusar extraer.py."""
import json, hashlib, os, html, re
import mwparserfromhell as mw

def celda_html(code):
    partes = []
    for n in code.nodes:
        if isinstance(n, mw.nodes.Wikilink):
            t = str(n.title).strip()
            if re.match(r"(File|Image|Archivo|Category):", t, re.I):
                continue
            txt = n.text.strip_code() if n.text else t
            partes.append(f'<a href="/wiki/{html.escape(t.replace(" ", "_"))}">{html.escape(txt)}</a>')
        elif isinstance(n, mw.nodes.Template):
            name = str(n.name).strip().lower()
            # plantillas que muestran texto: sortname, nowrap, fbaicon... tomar el último parámetro textual
            if name in ("nowrap", "small", "nobr"):
                partes.append(celda_html(n.params[0].value) if n.params else "")
            elif name in ("sortname",):
                ps = [str(p.value).strip() for p in n.params if not p.showkey]
                partes.append(html.escape(" ".join(ps[:2])))
            elif name.startswith("fb") or name.startswith("flag") or name in ("efn", "refn", "ref", "sfn", "cite web", "nts", "hs"):
                continue
            else:
                continue
        elif isinstance(n, mw.nodes.Tag):
            tag = str(n.tag).lower()
            if tag in ("ref", "sup"):
                continue
            if tag == "br":
                partes.append(" ")
            elif n.contents is not None:
                partes.append(celda_html(n.contents))
        elif isinstance(n, (mw.nodes.Comment,)):
            continue
        else:
            partes.append(html.escape(str(n.value) if hasattr(n, "value") else str(n)))
    return "".join(partes)

def tabla_html(tag):
    out = ['<table class="wikitable">']
    for row in tag.contents.nodes:
        if not isinstance(row, mw.nodes.Tag) or str(row.tag) != "tr":
            continue
        out.append("<tr>")
        for c in row.contents.nodes:
            if not isinstance(c, mw.nodes.Tag) or str(c.tag) not in ("td", "th"):
                continue
            attrs = ""
            for a in c.attributes:
                k = str(a.name).strip().lower()
                if k in ("rowspan", "colspan"):
                    v = re.sub(r"\D", "", str(a.value))
                    if v:
                        attrs += f' {k}="{v}"'
            out.append(f"<{c.tag}{attrs}>{celda_html(c.contents)}</{c.tag}>")
        out.append("</tr>")
    out.append("</table>")
    return "".join(out)

def convertir(wikitexto):
    code = mw.parse(wikitexto)
    partes = []
    for node in code.nodes:
        if isinstance(node, mw.nodes.Heading):
            partes.append(f"<h3>{html.escape(node.title.strip_code())}</h3>")
        elif isinstance(node, mw.nodes.Tag) and str(node.tag) == "table":
            partes.append(tabla_html(node))
    return "".join(partes)

if __name__ == "__main__":
    j = json.load(open("wt.json"))
    alias = {}
    for r in j["query"].get("normalized", []) + j["query"].get("redirects", []):
        alias.setdefault(r["to"], []).append(r["from"])
    for p in j["query"]["pages"]:
        if "missing" in p:
            print("MISSING", p["title"]); continue
        wt = p["revisions"][0]["slots"]["main"]["content"]
        h = convertir(wt)
        nombres = [p["title"]] + alias.get(p["title"], [])
        # cadenas de redirección
        for n in list(nombres):
            nombres += alias.get(n, [])
        for n in set(nombres):
            f = os.path.join("cache", hashlib.md5(("en" + n).encode()).hexdigest() + ".json")
            json.dump({"title": p["title"], "html": h}, open(f, "w"))
        print("ok", p["title"], len(h), "tablas:", h.count("<table"))

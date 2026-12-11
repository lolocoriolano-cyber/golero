import json, re
from wt2html import convertir
from bs4 import BeautifulSoup
import extraer as E
j=json.load(open("wt_es.json"))
wt=[p for p in j["query"]["pages"] if p["title"]=="Copa Intercontinental"][0]["revisions"][0]["slots"]["main"]["content"]
s=BeautifulSoup(convertir(wt),"lxml"); g=E.grilla(s.select("table.wikitable")[1])
rows=[]
for r in g[1:]:
    if len(r)<4 or not r[0]: continue
    a=r[0].find("a"); tl=a["href"][6:].replace("_"," ") if a else None
    for y in re.findall(r"(19\d\d|20\d\d)", r[3].get_text(" ")): rows.append((int(y), E.limpiar(r[0].get_text(" ")), tl))
vals=" ".join('"'+t.replace('"','\\"')+'"@es' for t in sorted({tl for *_,tl in rows if tl}))
q={r["t"]["value"]:r["item"]["value"].split("/")[-1] for r in E.sparql(f'SELECT ?t ?item WHERE {{ VALUES ?t {{ {vals} }} ?art schema:about ?item; schema:isPartOf <https://es.wikipedia.org/>; schema:name ?t. }}')}
q["Football Club Internazionale Milano"]="Q631"; q["Juventus Football Club"]="Q1422"
M="/home/claude/golero/lib/campeones/manual.json"; a=json.load(open(M))
L=a["mundial-de-clubes"]; L["ediciones"]=[e for e in L["ediciones"] if e.get("n")!="Copa Intercontinental"]
for y,c,tl in rows:
    e={"t":str(y),"a":y,"c":c,"n":"Copa Intercontinental"}
    if tl and q.get(tl): e["q"]=q[tl]
    L["ediciones"].append(e)
L["ediciones"].sort(key=lambda e:-e["a"])
SUF=re.compile(r"\s*\((TC|PD|CA|CLP|CDL|SA|SC|LPF|CL|CP)\)")
for k,LL in a.items():
    for e in LL["ediciones"]:
        e["c"]=SUF.sub("",e["c"]).replace(" nbsp","").replace("nbsp","").strip()
        if e["c"]=="England World Cup XI": e.pop("q",None)
json.dump(a,open(M,"w"),ensure_ascii=False,indent=0)

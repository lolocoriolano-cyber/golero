import json, re
M="/home/claude/golero/lib/campeones/manual.json"; a=json.load(open(M))
m={}
for L in a.values():
    for e in L["ediciones"]:
        if e.get("q"): m.setdefault(e["c"], set()).add(e["q"])
glob={k:next(iter(v)) for k,v in m.items() if len(v)==1}
n=0
for L in a.values():
    for e in L["ediciones"]:
        if "q" not in e and glob.get(e["c"]) and e["c"]!="England World Cup XI":
            e["q"]=glob[e["c"]]; n+=1
json.dump(a,open(M,"w"),ensure_ascii=False,indent=0)
print("completados", n)

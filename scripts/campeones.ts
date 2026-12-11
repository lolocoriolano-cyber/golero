/**
 * Arma lib/campeones/datos.json: los campeones de cada competición que sigue
 * Golero, año por año.
 *
 *   NODE_USE_ENV_PROXY=1 npx tsx scripts/campeones.ts
 *
 * De dónde sale cada lista:
 * - Wikidata (temporadas de la competición con su ganador, propiedad P1346).
 *   Se descartan ganadores que son equipos femeninos o juveniles, que a veces
 *   están mal cargados en la temporada de los varones.
 * - Listas cargadas a mano desde Wikipedia (lib/campeones/manual.ts), para las
 *   competiciones en que Wikidata tiene muchos huecos. Si una competición tiene
 *   lista manual, se usa esa y no la de Wikidata.
 *
 * Se corre a mano cuando haga falta actualizar (por ejemplo, al terminar las
 * temporadas). No se corre en el servidor: las páginas leen el JSON.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { MANUAL } from "../lib/campeones/manual";
import type { Edicion, ListaCampeones } from "../lib/campeones/tipos";

/**
 * Qué ítems de Wikidata son cada competición. `hasta`: de ese ítem solo se
 * toman las temporadas que terminan ese año o antes (competiciones anteriores
 * que la actual reemplazó: la First Division antes de la Premier, la Copa UEFA
 * antes de la Europa League). `nombre`: cómo se aclara en la lista.
 */
type Fuente = { qid: string; hasta?: number; nombre?: string };
const WIKIDATA: Record<string, Fuente[]> = {
  "liga-profesional-argentina": [{ qid: "Q223170" }],
  "copa-libertadores": [{ qid: "Q184795" }],
  "copa-sudamericana": [{ qid: "Q60585" }],
  "champions-league": [{ qid: "Q18756" }],
  "europa-league": [{ qid: "Q18760" }, { qid: "Q715496", hasta: 2009, nombre: "Copa UEFA" }],
  "premier-league": [{ qid: "Q9448" }, { qid: "Q754839", hasta: 1992, nombre: "First Division" }],
  laliga: [{ qid: "Q324867" }],
  "serie-a": [{ qid: "Q15804" }],
  bundesliga: [{ qid: "Q82595" }, { qid: "Q15805431", hasta: 1963, nombre: "Campeonato alemán" }],
  "ligue-1": [{ qid: "Q13394" }],
  "primeira-liga": [{ qid: "Q182994" }],
  eredivisie: [{ qid: "Q167541" }],
  brasileirao: [{ qid: "Q206813" }],
  mls: [{ qid: "Q18543" }],
  "liga-mx": [{ qid: "Q764690" }],
  "liga-expansion-mx": [{ qid: "Q92292023" }],
  "copa-mx": [{ qid: "Q1130376" }],
  "campeon-de-campeones-mx": [{ qid: "Q1031000" }],
  "concacaf-champions-cup": [{ qid: "Q83335" }],
  "leagues-cup": [{ qid: "Q64162670" }],
  "copa-intercontinental": [{ qid: "Q116796566" }],
  mundial: [{ qid: "Q19317" }],
  eurocopa: [{ qid: "Q260858" }],
  "copa-america": [{ qid: "Q178750" }],
  "primera-nacional": [{ qid: "Q934724" }],
  "primera-b-metro": [{ qid: "Q1146403" }],
  "torneo-federal-a": [{ qid: "Q17446411" }],
  "primera-c": [{ qid: "Q845412" }],
  "copa-argentina": [{ qid: "Q531635" }],
  "liga-uruguaya": [{ qid: "Q287453" }],
  "liga-chilena": [{ qid: "Q606832" }],
  "liga-colombiana": [{ qid: "Q1033349" }],
  "liga-paraguaya": [{ qid: "Q954911" }],
  "liga-peruana": [{ qid: "Q606652" }],
  "liga-ecuatoriana": [{ qid: "Q2289847" }],
  "liga-boliviana": [{ qid: "Q1622667" }],
  "liga-venezolana": [{ qid: "Q1033339" }],
  "copa-do-brasil": [{ qid: "Q843989" }],
  "fa-cup": [{ qid: "Q11151" }],
  "carabao-cup": [{ qid: "Q11152" }],
  "copa-del-rey": [{ qid: "Q483794" }],
  "coppa-italia": [{ qid: "Q169918" }],
  "dfb-pokal": [{ qid: "Q150880" }],
  "coupe-de-france": [{ qid: "Q212412" }],
  "taca-de-portugal": [{ qid: "Q29224" }],
  "knvb-beker": [{ qid: "Q216858" }],
  "copa-chile": [{ qid: "Q1130037" }],
  "copa-colombia": [{ qid: "Q1543206" }],
  "copa-venezuela": [{ qid: "Q2568268" }],
  "brasileirao-serie-b": [{ qid: "Q610175" }],
  championship: [{ qid: "Q19510" }],
  "laliga-2": [{ qid: "Q35615" }],
  "serie-b": [{ qid: "Q194052" }],
  "2-bundesliga": [{ qid: "Q152665" }],
  "ligue-2": [{ qid: "Q217374" }],
  "liga-portugal-2": [{ qid: "Q754488" }],
  "eerste-divisie": [{ qid: "Q610823" }],
  "segunda-uruguay": [{ qid: "Q1033083" }],
  "primera-b-chile": [{ qid: "Q2686290" }],
  "primera-b-colombia": [{ qid: "Q635198" }],
};

const UA = "GoleroBot/1.0 (https://golero.net; campeones)";
const ANIO_ACTUAL = new Date().getUTCFullYear();

async function sparql(consulta: string): Promise<Array<Record<string, { value: string }>>> {
  for (let intento = 0; intento < 5; intento++) {
    try {
      const res = await fetch(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(consulta)}`, {
        headers: { "user-agent": UA, accept: "application/sparql-results+json" },
        signal: AbortSignal.timeout(90_000),
      });
      if (res.ok) {
        const j = (await res.json()) as { results: { bindings: Array<Record<string, { value: string }>> } };
        return j.results.bindings;
      }
    } catch {
      /* se reintenta */
    }
    await new Promise((r) => setTimeout(r, 4000 * (intento + 1)));
  }
  throw new Error("Wikidata no respondió");
}

const qid = (uri?: string) => uri?.split("/").pop();
const anioDe = (fecha?: string) => (fecha ? Number(fecha.slice(0, 4)) : undefined);
// Equipos que no son el primer equipo masculino: a veces aparecen como ganador por error.
const NO_SIRVE = /(women|ladies|femenin|feminin|féminin|frauen|vrouwen|\bW\.?F\.?C\b|\bu-?\d{2}\b|\bsub-?\d{2}\b|juvenil|youth)/i;
const TORNEO = /\b(Apertura|Clausura|Inicial|Final|Metropolitano|Nacional|Transición|Transicion|Invierno|Verano|Copa de la Liga|Primera Etapa|Segunda Etapa)\b/i;

/** «Premier League 2024-25» → «2024-25»; «Torneo Apertura 2009 (Argentina)» → «Apertura 2009». */
function temporadaDe(etiqueta: string, inicio?: number, fin?: number): { t: string; a: number } | null {
  const rango = etiqueta.match(/(\d{4})\s*[-–/]\s*(\d{2,4})/);
  const torneo = etiqueta.match(TORNEO)?.[1];
  let t: string;
  let a: number;
  if (rango) {
    const y0 = Number(rango[1]);
    let y1 = Number(rango[2]);
    if (y1 < 100) y1 = Math.floor(y0 / 100) * 100 + y1;
    t = `${y0}-${String(y1).slice(2)}`;
    a = y1;
  } else {
    const solo = etiqueta.match(/\b(1[89]\d{2}|20\d{2})\b/);
    const y = solo ? Number(solo[1]) : (fin ?? inicio);
    if (!y) return null;
    t = String(y);
    a = y;
  }
  if (torneo) t = `${torneo[0].toUpperCase()}${torneo.slice(1).toLowerCase()} ${t}`;
  return { t, a };
}

async function desdeWikidata(slug: string, fuentes: Fuente[]): Promise<ListaCampeones> {
  const ediciones: Edicion[] = [];
  let terminadas = 0;
  let conCampeon = 0;
  const vistas = new Set<string>();
  for (const f of fuentes) {
    const filas = await sparql(`SELECT ?s ?sl ?slen ?ini ?fin ?pit ?w ?wl ?wlen ?wpais ?wpaises ?calif WHERE {
      ?s wdt:P3450 wd:${f.qid}.
      OPTIONAL { ?s rdfs:label ?sl FILTER(lang(?sl) = "es") }
      OPTIONAL { ?s rdfs:label ?slen FILTER(lang(?slen) = "en") }
      OPTIONAL { ?s wdt:P580 ?ini } OPTIONAL { ?s wdt:P582 ?fin } OPTIONAL { ?s wdt:P585 ?pit }
      OPTIONAL { ?s p:P1346 ?dec. ?dec ps:P1346 ?w. OPTIONAL { ?dec ?pq ?calif. ?calificador wikibase:qualifier ?pq. FILTER(?pq != pq:P1545) }
        OPTIONAL { ?w rdfs:label ?wl FILTER(lang(?wl) = "es") }
        OPTIONAL { ?w rdfs:label ?wlen FILTER(lang(?wlen) = "en") }
        OPTIONAL { ?w wdt:P1532 ?pr. ?pr rdfs:label ?wpais FILTER(lang(?wpais) = "en"). OPTIONAL { ?pr rdfs:label ?wpaises FILTER(lang(?wpaises) = "es") } } }
    }`);
    // Una fila por temporada y ganador.
    const porTemporada = new Map<string, typeof filas>();
    for (const r of filas) {
      const k = r.s.value;
      if (!porTemporada.has(k)) porTemporada.set(k, []);
      porTemporada.get(k)!.push(r);
    }
    for (const [s, rs] of porTemporada) {
      const r0 = rs[0];
      const etiqueta = r0.slen?.value ?? r0.sl?.value ?? "";
      // Clasificatorias y temporadas femeninas o juveniles no son ediciones.
      if (/qualif|clasificaci|women|femenin|youth|juvenil|U-?\d{2}/i.test(etiqueta)) continue;
      const ini = anioDe(r0.ini?.value);
      const fin = anioDe(r0.fin?.value) ?? anioDe(r0.pit?.value);
      const tmp = temporadaDe(etiqueta, ini, fin);
      if (!tmp) continue;
      if (f.hasta && tmp.a > f.hasta) continue;
      const terminada = tmp.a < ANIO_ACTUAL || (fin !== undefined && fin < ANIO_ACTUAL);
      const ganadores = new Map<string, Edicion>();
      // Si hay ganadores con aclaración (por ejemplo, el de la fase regular) y
      // otros sin ella, el campeón es el que no la tiene.
      const sinCalificar = rs.some((r) => r.w && !r.calif);
      for (const r of rs) {
        if (!r.w) continue;
        if (sinCalificar && r.calif) continue;
        // Selecciones: el nombre del país en castellano. Clubes: el nombre en inglés,
        // que suele ser el oficial (el castellano a veces traduce «Football Club»).
        const nombre = r.wpaises?.value ?? r.wlen?.value ?? r.wl?.value;
        if (!nombre || NO_SIRVE.test(nombre) || NO_SIRVE.test(r.wlen?.value ?? "")) continue;
        const q = qid(r.w.value)!;
        if (ganadores.has(q)) continue;
        ganadores.set(q, { t: tmp.t, a: tmp.a, c: nombre, q, ...(r.wpais ? { p: r.wpais.value } : {}), ...(f.nombre ? { n: f.nombre } : {}) });
      }
      if (terminada) terminadas++;
      if (ganadores.size > 0) {
        if (terminada) conCampeon++;
        for (const g of ganadores.values()) {
          const clave = `${g.t}|${g.q}`;
          if (vistas.has(clave)) continue;
          vistas.add(clave);
          if (ganadores.size > 1) g.n = [g.n, "título compartido"].filter(Boolean).join(" · ");
          ediciones.push(g);
        }
      }
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  ediciones.sort((x, y) => y.a - x.a || y.t.localeCompare(x.t));
  return {
    fuente: "wikidata",
    url: `https://www.wikidata.org/wiki/${fuentes[0].qid}`,
    incompleta: terminadas > 0 && conCampeon / terminadas < 0.85,
    ediciones,
  };
}

/**
 * Errores de Wikidata revisados a mano contra Wikipedia (diciembre de 2026):
 * ganadores que no corresponden y listas que se verificaron completas aunque
 * el conteo automático diga otra cosa.
 */
const QUITAR: Record<string, Array<{ t: string; q: string }>> = {
  laliga: [{ t: "2014-15", q: "Q8723" }], // el Betis ganó la Segunda, no la Primera
  bundesliga: [{ t: "2024-25", q: "Q97905919" }], // no es el primer equipo del Bayern
  eurocopa: [{ t: "2004", q: "Q267245" }], // Portugal fue subcampeón
  "copa-america": [{ t: "1993", q: "Q212564" }], // Colombia no ganó en 1993: fue Argentina
};
/** Campeones que faltan en Wikidata, con su fuente. */
const AGREGAR: Record<string, Edicion[]> = {
  "copa-america": [
    { t: "1993", a: 1993, c: "Argentina", q: "Q79800", p: "Argentina" }, // en.wikipedia.org/wiki/List_of_Copa_América_finals
    { t: "1919", a: 1919, c: "Brasil", q: "Q83459", p: "Brazil" }, // en.wikipedia.org/wiki/1919_South_American_Championship
  ],
};
const VERIFICADAS_COMPLETAS = new Set(["champions-league", "europa-league", "mundial", "eurocopa", "copa-america"]);
const MARCAR_INCOMPLETAS = new Set(["copa-venezuela"]);
// Con tan pocos campeones cargados la lista confunde más de lo que informa.
const SIN_LISTA = new Set(["campeon-de-campeones-mx"]);
const NOTAS: Record<string, Record<string, string>> = {
  "copa-america": { "1959": "ese año se jugaron dos ediciones" },
  "copa-del-rey": { "1910": "dos torneos ese año, de federaciones distintas", "1913": "dos torneos ese año, de federaciones distintas" },
  "serie-a": { "1921-22": "dos campeonatos ese año, de federaciones distintas" },
  "ligue-2": { "1945-46": "campeones de grupo" },
};

function corregir(slug: string, lista: ListaCampeones): ListaCampeones {
  const quitar = QUITAR[slug] ?? [];
  const notas = NOTAS[slug] ?? {};
  const ediciones = lista.ediciones
    .filter((e) => !quitar.some((x) => x.t === e.t && x.q === e.q))
    .map((e) => (notas[e.t] ? { ...e, n: notas[e.t] } : e))
    .concat(AGREGAR[slug] ?? [])
    .sort((x, y) => y.a - x.a);
  const incompleta = VERIFICADAS_COMPLETAS.has(slug) ? false : MARCAR_INCOMPLETAS.has(slug) ? true : lista.incompleta;
  return { ...lista, ediciones, incompleta };
}

async function main() {
  const salida: Record<string, ListaCampeones> = {};
  const soloEstas = process.argv.slice(2);
  for (const [slug, fuentes] of Object.entries(WIKIDATA)) {
    if (soloEstas.length && !soloEstas.includes(slug)) continue;
    if (MANUAL[slug]) {
      salida[slug] = MANUAL[slug];
      console.log(`${slug}: manual (${MANUAL[slug].ediciones.length})`);
      continue;
    }
    if (SIN_LISTA.has(slug)) continue;
    const lista = corregir(slug, await desdeWikidata(slug, fuentes));
    salida[slug] = lista;
    console.log(`${slug}: ${lista.ediciones.length} campeones${lista.incompleta ? " · INCOMPLETA" : ""}`);
  }
  for (const [slug, lista] of Object.entries(MANUAL)) if (!salida[slug]) salida[slug] = lista;
  writeFileSync(join(process.cwd(), "lib", "campeones", "datos.json"), JSON.stringify({ generado: new Date().toISOString().slice(0, 10), competiciones: salida }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});

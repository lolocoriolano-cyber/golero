/**
 * Búsqueda de clubes en Wikidata, sin nada de base de datos (ver lib/wikidata.ts).
 */
/** Países que la API pone a los clubes que conoce por copas internacionales: no sirven. */
export function paisUtil(p: string | null | undefined): string | null {
  if (!p) return null;
  return /^(world|international|internacional|europe|south america|north america|africa|asia)$/i.test(p.trim()) ? null : p;
}

/** ¿Es el mismo país? Si falta alguno de los dos, no se puede saber y se acepta. */
export function mismoPais(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return true;
  const n = (x: string) => {
    const p = x.trim().toLowerCase();
    if (["england", "scotland", "wales", "northern ireland", "united kingdom"].includes(p)) return "uk";
    if (["usa", "united states", "united states of america"].includes(p)) return "usa";
    return p;
  };
  return n(a) === n(b);
}

const UA = "GoleroBot/1.0 (https://golero.net; datos de clubes)";
const TIMEOUT_MS = 15_000;

async function pedir(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "application/json" },
    signal: AbortSignal.timeout(TIMEOUT_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Wikidata respondió ${res.status}`);
  return res.json();
}

async function sparql(consulta: string): Promise<Array<Record<string, { value: string }>>> {
  const r = (await pedir(`https://query.wikidata.org/sparql?format=json&query=${encodeURIComponent(consulta)}`)) as {
    results?: { bindings?: Array<Record<string, { value: string }>> };
  };
  return r.results?.bindings ?? [];
}

/** Sin tildes, minúsculas y sin palabras de relleno, para comparar nombres. */
function palabras(texto: string): Set<string> {
  const relleno = new Set(["estadio", "stadium", "stadion", "stade", "stadio", "de", "del", "la", "el", "the", "club", "fc", "cf", "ca", "y"]);
  return new Set(
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((p) => p.length > 1 && !relleno.has(p)),
  );
}

/**
 * Dos nombres de estadio se parecen si comparten al menos dos palabras (o
 * una, si alguno tiene una sola): «Estadio Alberto J. Armando» y «La
 * Bombonera» no, pero «Estadio Monumental» y «Monumental Stadium» sí. Así
 * una palabra común como «Municipal» sola no alcanza.
 */
function separecen(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const pa = palabras(a);
  const pb = palabras(b);
  let comunes = 0;
  for (const p of pa) if (pb.has(p)) comunes++;
  return comunes >= Math.min(2, pa.size, pb.size) && comunes > 0;
}

/** La API usa nombres de país en inglés; Wikidata, el del Estado. */
function paisWikidata(pais: string): string {
  const p = pais.trim().toLowerCase();
  if (["england", "scotland", "wales", "northern ireland"].includes(p)) return "united kingdom";
  if (p === "usa" || p === "united states of america") return "united states";
  return p;
}

/** Fecha de Wikidata con su precisión: 11 = día, 10 = mes, 9 = año. */
function fecha(valor?: string, precision?: string): string | null {
  if (!valor) return null;
  const m = /^\+?(\d{4})-(\d{2})-(\d{2})/.exec(valor);
  if (!m) return null;
  const p = Number(precision ?? 11);
  if (p >= 11) return `${m[1]}-${m[2]}-${m[3]}`;
  if (p === 10) return `${m[1]}-${m[2]}`;
  if (p === 9) return m[1];
  return null;
}

type Estadio = { nombres: string[]; inauguracion: string | null };

type Candidato = {
  qid: string;
  /** Figura como club de fútbol (y no solo como club polideportivo). */
  futbol: boolean;
  nombres: string[];
  pais: string | null;
  fundacion: string | null;
  estadios: Estadio[];
};

/** Lo que se guarda: el club y el estadio elegido. */
export type Elegido = { qid: string; fundacion: string | null; estadio: string | null; inauguracion: string | null };

async function datosDe(qids: string[]): Promise<Candidato[]> {
  if (qids.length === 0) return [];
  const valores = qids.map((q) => `wd:${q}`).join(" ");
  const filas = await sparql(`
    SELECT ?club ?tipo ?nombre ?paisLabel ?fund ?fundPrec ?estadio ?estNombre ?inau ?inauPrec ?inicio ?inicioPrec WHERE {
      VALUES ?club { ${valores} }
      # Club de fútbol, o club polideportivo cuyo deporte es el fútbol (Boca
      # figura así, no como «club de fútbol»).
      { ?club wdt:P31/wdt:P279* wd:Q476028 BIND(1 AS ?tipo) }
      UNION { ?club wdt:P31/wdt:P279* wd:Q847017 ; wdt:P641 wd:Q2736 BIND(2 AS ?tipo) }
      OPTIONAL { ?club rdfs:label ?nombre FILTER(LANG(?nombre) IN ("es", "en")) }
      OPTIONAL { ?club wdt:P17 ?pais }
      OPTIONAL { ?club p:P571/psv:P571 [ wikibase:timeValue ?fund; wikibase:timePrecision ?fundPrec ] }
      OPTIONAL {
        ?club p:P115 ?st . ?st ps:P115 ?estadio .
        FILTER NOT EXISTS { ?st pq:P582 [] }
        OPTIONAL { ?estadio rdfs:label ?estNombre FILTER(LANG(?estNombre) IN ("es", "en")) }
        OPTIONAL { ?estadio p:P1619/psv:P1619 [ wikibase:timeValue ?inau; wikibase:timePrecision ?inauPrec ] }
        OPTIONAL { ?estadio p:P571/psv:P571 [ wikibase:timeValue ?inicio; wikibase:timePrecision ?inicioPrec ] }
      }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "en". }
    }`);

  const porQid = new Map<string, Candidato & { _estadios: Map<string, Estadio> }>();
  for (const f of filas) {
    const qid = f.club.value.split("/").pop() as string;
    let c = porQid.get(qid);
    if (!c) {
      c = {
        qid,
        futbol: false,
        nombres: [],
        pais: f.paisLabel?.value ?? null,
        fundacion: fecha(f.fund?.value, f.fundPrec?.value),
        estadios: [],
        _estadios: new Map(),
      };
      porQid.set(qid, c);
    }
    if (f.tipo?.value === "1") c.futbol = true;
    if (f.nombre?.value && !c.nombres.includes(f.nombre.value)) c.nombres.push(f.nombre.value);
    if (f.estadio?.value) {
      const e = c._estadios.get(f.estadio.value) ?? {
        nombres: [],
        inauguracion: fecha(f.inau?.value, f.inauPrec?.value) ?? fecha(f.inicio?.value, f.inicioPrec?.value),
      };
      if (f.estNombre?.value && !e.nombres.includes(f.estNombre.value)) e.nombres.push(f.estNombre.value);
      c._estadios.set(f.estadio.value, e);
    }
  }
  return qids
    .map((q) => porQid.get(q))
    .filter((c): c is Candidato & { _estadios: Map<string, Estadio> } => Boolean(c))
    .map(({ _estadios, ...c }) => ({ ...c, estadios: [..._estadios.values()] }));
}

/**
 * Candidatos de tres búsquedas juntas: por nombre en inglés y en castellano,
 * y la búsqueda de texto entre los clubes de fútbol. Ninguna sola alcanza:
 * «Boca Juniors» en castellano no devuelve a Boca entre los primeros.
 */
async function buscar(nombre: string): Promise<string[]> {
  const variantes = [nombre];
  const sinAbreviaturas = nombre.replace(/\b\p{L}+\.\s*/gu, "").trim();
  if (sinAbreviaturas && sinAbreviaturas !== nombre) variantes.push(sinAbreviaturas);

  const ids: string[] = [];
  for (const v of variantes) {
    for (const lengua of ["en", "es"]) {
      const r = (await pedir(
        `https://www.wikidata.org/w/api.php?origin=*&action=wbsearchentities&type=item&limit=8&format=json&language=${lengua}&search=${encodeURIComponent(v)}`,
      )) as { search?: Array<{ id: string }> };
      ids.push(...(r.search ?? []).map((x) => x.id));
    }
    const t = (await pedir(
      `https://www.wikidata.org/w/api.php?origin=*&action=query&list=search&format=json&srlimit=8&srsearch=${encodeURIComponent(`${v} haswbstatement:P641=Q2736`)}`,
    )) as { query?: { search?: Array<{ title: string }> } };
    ids.push(...(t.query?.search ?? []).map((x) => x.title));
  }
  return [...new Set(ids)].slice(0, 30);
}

/**
 * Todas las palabras del nombre de la API están en algún nombre del
 * candidato. Las abreviadas («Independ.», «M.») tienen que ser el comienzo
 * de alguna palabra: «Independ. Rivadavia» es Independiente Rivadavia.
 */
function nombreCoincide(nombreApi: string, c: Candidato): boolean {
  const completas = [...palabras(nombreApi.replace(/\b\p{L}+\./gu, " "))];
  const abreviadas = [...nombreApi.matchAll(/\b(\p{L}+)\./gu)].map((m) =>
    m[1].normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(),
  );
  if (completas.length === 0) return false;
  return c.nombres.some((n) => {
    const tiene = palabras(n);
    const lista = [...tiene];
    return completas.every((p) => tiene.has(p)) && abreviadas.every((a) => lista.some((p) => p.startsWith(a)));
  });
}

/** El estadio que se parece al de la API; si no, el inaugurado más recientemente. */
function elegirEstadio(c: Candidato, estadioApi: string | null): Estadio | null {
  const parecido = c.estadios.find((e) => e.nombres.some((n) => separecen(n, estadioApi)));
  if (parecido) return parecido;
  return [...c.estadios].sort((a, b) => (b.inauguracion ?? "").localeCompare(a.inauguracion ?? ""))[0] ?? null;
}

export async function encontrarClub(nombre: string, pais: string | null, estadioApi: string | null): Promise<Elegido | null> {
  if (!pais) return null;
  const candidatos = await datosDe(await buscar(nombre));
  // Fuera los equipos femeninos, de reserva y juveniles del mismo club.
  const noPrincipal = /women|femenin|reserva|reserve|academ|youth|juvenil|\bu-?\d|sub-?\d/i;
  const delPais = candidatos.filter(
    (c) => c.pais && c.pais.toLowerCase() === paisWikidata(pais) && !c.nombres.some((n) => noPrincipal.test(n)),
  );
  if (delPais.length === 0) return null;

  // 1) El estadio coincide con el de la API: es ese club.
  let elegido = delPais.find((c) => c.estadios.some((e) => e.nombres.some((n) => separecen(n, estadioApi))));
  // 2) Si no, un único club del país cuyo nombre tiene todas las palabras.
  if (!elegido) {
    const porNombre = delPais.filter((c) => nombreCoincide(nombre, c));
    // Si aparece el club de fútbol y también el polideportivo, el de fútbol.
    const deFutbol = porNombre.filter((c) => c.futbol);
    if (porNombre.length === 1) elegido = porNombre[0];
    else if (deFutbol.length === 1) elegido = deFutbol[0];
  }
  if (!elegido) return null;

  const estadio = elegirEstadio(elegido, estadioApi);
  const nombreEstadio = estadio?.nombres.find((n) => /[áéíóúñ]|estadio/i.test(n)) ?? estadio?.nombres[0] ?? null;
  return {
    qid: elegido.qid,
    fundacion: elegido.fundacion,
    estadio: nombreEstadio,
    inauguracion: estadio?.inauguracion ?? null,
  };
}


/**
 * Resumen del artículo de Wikipedia en castellano del club (el primer
 * párrafo, como lo da la API de Wikipedia). El texto es CC BY-SA: la página
 * lo muestra citando la fuente con su enlace y la licencia.
 * Si el club no tiene artículo en castellano, no se muestra nada.
 */
export async function resumenWikipedia(qid: string): Promise<{ texto: string; url: string } | null> {
  const filas = await sparql(`
    SELECT ?art WHERE { ?art schema:about wd:${qid} ; schema:isPartOf <https://es.wikipedia.org/> . } LIMIT 1`);
  const art = filas[0]?.art?.value;
  if (!art) return null;
  const titulo = art.split("/wiki/")[1];
  if (!titulo) return null;
  // El título viene codificado en la dirección; se normaliza para no codificarlo dos veces.
  let limpio = titulo;
  try {
    limpio = decodeURIComponent(titulo);
  } catch {
    /* queda como vino */
  }
  const r = (await pedir(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(limpio.replace(/ /g, "_"))}`)) as {
    type?: string;
    extract?: string;
    content_urls?: { desktop?: { page?: string } };
  };
  const texto = (r.extract ?? "").trim();
  if (r.type !== "standard" || texto.length < 80) return null;
  return { texto: texto.slice(0, 1500), url: r.content_urls?.desktop?.page ?? art };
}

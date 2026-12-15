/**
 * Perfil de cada jugador: lo que da la API (/players/{id} y
 * /players/{id}/statistics) guardado en player_profiles, más los títulos que
 * ganó, calculados con las listas de campeones de Golero.
 *
 * Un título cuenta cuando el jugador jugó al menos un partido de esa
 * competición en esa temporada con el equipo que salió campeón. Por eso solo
 * aparecen las competiciones y temporadas que la API tiene en sus estadísticas.
 */
import { eq, inArray, sql } from "drizzle-orm";
import { apiGet } from "@/lib/api/client";
import { limiteVigente, remaining } from "@/lib/api/budget";
import { db } from "@/lib/db";
import { playerProfiles, teams, teamWikidata } from "@/lib/db/schema";
import { listasDeCampeones } from "@/lib/campeones";
import type { Edicion } from "@/lib/campeones/tipos";
import { competitions as semilla } from "@/lib/site";
import { resumenWikipedia, sparql } from "@/lib/wikidata-clubes";
import { limpiarNombre, parecido } from "@/lib/jugadores/clubes";

const VIGENCIA_MS = 7 * 24 * 60 * 60 * 1000;
const DESDE_DESCRIPCIONES = new Date("2026-12-11T07:00:00Z");

type Transfer = { from?: string; to?: string; season?: string; transferDate?: string; type?: string; fee?: string };
type PorCompeticion = { club?: string; type?: string; league?: string; season?: string; goals?: number; assists?: number; gamesPlayed?: number };
type PorClub = { club?: string; goals?: number; assists?: number; gamesPlayed?: number };

export type Perfil = typeof playerProfiles.$inferSelect;

const txt = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const primero = <T>(x: unknown): T | undefined => (Array.isArray(x) ? (x[0] as T) : (x as T | undefined));

/** La ficha guardada; si no está o tiene más de siete días, la pide a la API. */
export async function perfilDeJugador(playerId: number): Promise<Perfil | undefined> {
  let guardado: Perfil | undefined;
  try {
    guardado = (await db.select().from(playerProfiles).where(eq(playerProfiles.playerId, playerId)).limit(1))[0];
  } catch (e) {
    console.error("[jugador:leer]", e instanceof Error ? e.message : e);
    return undefined;
  }
  // Las fichas guardadas antes de que hubiera descripciones se renuevan una vez.
  const sinDescripcionVieja = guardado && !guardado.qid && guardado.fetchedAt < DESDE_DESCRIPCIONES;
  if (guardado && !sinDescripcionVieja && Date.now() - guardado.fetchedAt.getTime() < VIGENCIA_MS) return guardado;
  // Las fichas se traen cuando alguien (o un robot de Google) abre la página.
  // Para que eso no deje sin consultas a los partidos del día, se reserva
  // buena parte del plan: una ficha vieja se renueva solo si queda más del
  // 50 % del día, y una nueva solo si queda más del 30 %.
  try {
    const [quedan, limite] = await Promise.all([remaining(), limiteVigente()]);
    if (quedan < limite * (guardado ? 0.5 : 0.3)) return guardado;
  } catch {
    return guardado;
  }
  try {
    const [resumen, estadisticas] = await Promise.all([
      apiGet(`players/${playerId}`),
      apiGet(`players/${playerId}/statistics`).catch(() => undefined),
    ]);
    const r = primero<Record<string, unknown>>(resumen) ?? {};
    const prof = (r.profile ?? {}) as Record<string, unknown>;
    const pos = (prof.position ?? {}) as Record<string, unknown>;
    const club = (prof.club ?? {}) as Record<string, unknown>;
    const est = primero<Record<string, unknown>>(estadisticas) ?? {};
    const fila = {
      playerId,
      name: txt(r.name, 120),
      fullName: txt(prof.fullName ?? r.fullName, 160),
      photo: txt(r.logo, 400),
      birthDate: txt(prof.birthDate, 20),
      birthPlace: txt(prof.birthPlace, 160),
      citizenship: txt(prof.citizenship, 160),
      position: txt(pos.main, 60),
      height: txt(prof.height, 20),
      foot: txt(prof.foot, 20),
      currentClub: txt(club.current, 120),
      joinedAt: txt(club.joinedAt, 20),
      contractExpiry: txt(club.contractExpiry, 20),
      transfers: JSON.stringify(Array.isArray(r.transfers) ? r.transfers : []),
      perCompetition: JSON.stringify(Array.isArray(est.perCompetition) ? est.perCompetition : []),
      perClub: JSON.stringify(Array.isArray(est.perClub) ? est.perClub : []),
      fetchedAt: new Date(),
      error: null,
    };
    // Descripción: su artículo de Wikipedia, buscado en Wikidata por fecha de
    // nacimiento y apellido (así no se confunde con otro jugador del mismo nombre).
    let wiki: { qid: string | null; description: string | null; wikiUrl: string | null } = {
      qid: guardado?.qid ?? null,
      description: guardado?.description ?? null,
      wikiUrl: guardado?.wikiUrl ?? null,
    };
    try {
      const qid = guardado?.qid ?? (await buscarEnWikidata(fila.fullName ?? fila.name, fila.birthDate));
      if (qid) {
        const r = await resumenWikipedia(qid);
        wiki = { qid, description: r?.texto ?? null, wikiUrl: r?.url ?? null };
      }
    } catch (e) {
      console.error("[jugador:wikipedia]", e instanceof Error ? e.message : e);
    }
    const completa = { ...fila, ...wiki };
    await db.insert(playerProfiles).values(completa).onDuplicateKeyUpdate({ set: completa });
    return completa;
  } catch (e) {
    console.error("[jugador:api]", e instanceof Error ? e.message : e);
    return guardado; // mejor la ficha vieja que nada
  }
}

/** Futbolista de Wikidata nacido ese día cuyo nombre incluye el apellido. */
async function buscarEnWikidata(nombre: string | null, nacimiento: string | null): Promise<string | null> {
  const p = partesFecha(nacimiento);
  if (!nombre || !p || p[1] === 1 && p[2] === 1 && !/^\d{4}-01-01/.test(nacimiento ?? "")) return null;
  const dia = `${p[0]}-${String(p[1]).padStart(2, "0")}-${String(p[2]).padStart(2, "0")}T00:00:00Z`;
  const filas = await sparql(`SELECT ?p ?l WHERE {
    ?p wdt:P569 "${dia}"^^xsd:dateTime; wdt:P106 wd:Q937857.
    ?p rdfs:label ?l FILTER(LANG(?l) IN ("es", "en")) }`);
  const palabras = normal(nombre).split(" ").filter((x) => x.length > 2);
  const apellido = palabras[palabras.length - 1];
  const candidatos = new Set(filas.filter((f) => normal(f.l.value).split(" ").some((w) => palabras.includes(w) && (w === apellido || palabras.length < 3))).map((f) => f.p.value.split("/").pop() as string));
  return candidatos.size === 1 ? [...candidatos][0] : null;
}

const leer = <T>(s: string | null): T[] => {
  try {
    const v = JSON.parse(s ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const normal = (s?: string | null) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\b(fc|cf|ca|club|atletico|de|sc|ac)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

const MESES: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };

/**
 * Fecha de la API en cualquiera de sus formatos («2026-07-17», «17/07/2026»,
 * «Jul 17, 2026») → [año, mes, día], o null.
 */
export function partesFecha(f?: string | null): [number, number, number] | null {
  if (!f) return null;
  let m = f.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  m = f.match(/^(\d{1,2})[/.](\d{1,2})[/.](\d{4})/);
  if (m) return [Number(m[3]), Number(m[2]), Number(m[1])];
  m = f.match(/([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
  if (m && MESES[m[1].toLowerCase()]) return [Number(m[3]), MESES[m[1].toLowerCase()], Number(m[2])];
  m = f.match(/(\d{4})/);
  return m ? [Number(m[1]), 1, 1] : null;
}

/** «17/7/2026» para mostrar. */
export function fechaCorta(f?: string | null): string | null {
  const p = partesFecha(f);
  return p ? `${p[2]}/${p[1]}/${p[0]}` : (f ?? null);
}

const ordenable = (f?: string | null) => {
  const p = partesFecha(f);
  return p ? p[0] * 10000 + p[1] * 100 + p[2] : 0;
};

/** Edad cumplida hoy. */
export function edad(fecha?: string | null): number | null {
  const p = partesFecha(fecha);
  if (!p) return null;
  const hoy = new Date();
  let a = hoy.getUTCFullYear() - p[0];
  if (hoy.getUTCMonth() + 1 < p[1] || (hoy.getUTCMonth() + 1 === p[1] && hoy.getUTCDate() < p[2])) a--;
  return a;
}

export type EtapaCarrera = { club: string; base: string; categoria: "Juveniles" | "Reserva" | null; desde: string | null; hasta: string | null; tipo: string | null; partidos?: number; goles?: number };

/** La carrera, armada con las transferencias en orden: cada club desde que llegó hasta que se fue. */
export function carrera(p: Perfil): EtapaCarrera[] {
  const tr = leer<Transfer>(p.transfers)
    .filter((t) => t.to && t.transferDate)
    .sort((a, b) => ordenable(a.transferDate) - ordenable(b.transferDate));
  const anio = (f?: string) => (partesFecha(f)?.[0] ?? null)?.toString() ?? null;
  const porClub = new Map(leer<PorClub>(p.perClub).map((c) => [normal(c.club), c]));
  const etapas: EtapaCarrera[] = [];
  if (tr[0]?.from && !/without club|retired|career break/i.test(tr[0].from)) {
    etapas.push({ club: tr[0].from, ...limpiarNombre(tr[0].from), desde: null, hasta: anio(tr[0].transferDate), tipo: null });
  }
  tr.forEach((t, i) => {
    if (/without club|retired|career break/i.test(t.to ?? "")) return;
    const sig = tr[i + 1];
    etapas.push({
      club: t.to!,
      ...limpiarNombre(t.to!),
      desde: anio(t.transferDate),
      hasta: sig ? anio(sig.transferDate) : null,
      tipo: /end of loan/i.test(t.type ?? "") ? "Vuelta de préstamo" : /loan/i.test(t.type ?? "") ? "Préstamo" : null,
    });
  });
  // Dos etapas seguidas en el mismo club (préstamo y después compra) son una sola.
  const unidas: EtapaCarrera[] = [];
  for (const e of etapas) {
    const ant = unidas[unidas.length - 1];
    if (ant && normal(ant.club) === normal(e.club)) {
      ant.hasta = e.hasta;
      if (!e.tipo || e.tipo === "Vuelta de préstamo") ant.tipo = null;
    } else unidas.push({ ...e });
  }
  // Partidos y goles por club: totales de la API (nombres completos, como
  // «Paris Saint-Germain»), en la etapa más reciente del primer equipo de ese club.
  const usados = new Set<string>();
  const clubes = [...porClub.values()];
  for (const e of [...unidas].reverse()) {
    if (e.categoria || e.tipo === "Vuelta de préstamo") continue;
    let mejor: PorClub | undefined;
    let puntos = 0;
    for (const c of clubes) {
      const p = normal(c.club) === normal(e.base) ? 2 : parecido(e.base, c.club ?? "");
      if (p > puntos) {
        puntos = p;
        mejor = c;
      }
    }
    const k = normal(mejor?.club);
    if (mejor && puntos >= 0.34 && !usados.has(k)) {
      usados.add(k);
      e.partidos = mejor.gamesPlayed;
      e.goles = mejor.goals;
    }
  }
  return unidas.reverse();
}

/** Nombres con que la API puede llamar a cada competición que tiene lista de campeones. */
const NOMBRES_API: Record<string, string[]> = {
  "recopa-sudamericana": ["CONMEBOL Recopa", "Recopa Sudamericana"],
  "supercopa-uefa": ["UEFA Super Cup"],
  "mundial-de-clubes": ["FIFA Club World Cup", "Club World Cup"],
  "conference-league": ["UEFA Europa Conference League", "UEFA Conference League"],
  "nations-league": ["UEFA Nations League"],
  "copa-de-la-liga-profesional": ["Copa de la Liga Profesional"],
  "supercopa-argentina": ["Supercopa Argentina", "Supercopa"],
  "trofeo-de-campeones": ["Trofeo de Campeones"],
  "supercopa-internacional": ["Supercopa Internacional"],
  "supercopa-espana": ["Supercopa de Espana", "Super Cup Spain", "Supercopa"],
  "supercopa-italia": ["Supercoppa Italiana", "Super Cup Italy"],
  "supercopa-alemania": ["DFL Supercup", "Super Cup Germany"],
  "community-shield": ["Community Shield", "FA Community Shield"],
  "supercopa-francia": ["Trophee des Champions"],
  "supercopa-portugal": ["Supertaca Candido de Oliveira", "Super Cup Portugal"],
  "supercopa-paises-bajos": ["Johan Cruijff Schaal", "Johan Cruyff Shield"],
};

function nombresDe(slug: string): string[] {
  const c = semilla.find((x) => x.slug === slug);
  return [c?.apiQuery, c?.name, ...(c?.alias ?? []), ...(NOMBRES_API[slug] ?? [])].filter((x): x is string => Boolean(x)).map(normal);
}

/** Copas cuya lista usa el año de la final aunque la temporada cruce el año (la Copa de Francia 2021 es la de 2020/21). */
const AÑO_DE_LA_FINAL = new Set(["coupe-de-france", "carabao-cup", "copa-del-rey", "dfb-pokal", "coppa-italia", "taca-de-portugal", "knvb-beker"]);

export type TituloJugador = { slug: string; edicion: Edicion; club: string };

/**
 * Años de una temporada de la API: «20/21» o «2020/2021» → inicio 2020, fin
 * 2021; «2024» → 2024 y 2024. Las listas por temporada («2020-21») se comparan
 * con el fin; las de un año («2020»: supercopas, Mundial de Clubes), con el inicio.
 */
function aniosDe(season?: string): { ini: number; fin: number } | null {
  if (!season) return null;
  const siglo = (y: number) => (y < 100 ? (y > 50 ? 1900 : 2000) + y : y);
  const m = season.match(/(\d{2,4})\s*[/-]\s*(\d{2,4})/);
  if (m) return { ini: siglo(Number(m[1])), fin: siglo(Number(m[2])) };
  const y = Number(season.match(/\d{4}/)?.[0]);
  return y ? { ini: y, fin: y } : null;
}

/** Títulos: temporadas en que jugó para el equipo que salió campeón de esa competición. */
export async function titulosDelJugador(p: Perfil): Promise<TituloJugador[]> {
  const stats = leer<PorCompeticion>(p.perCompetition).filter((s) => (s.gamesPlayed ?? 0) > 0 && s.league && s.club);
  const listas = listasDeCampeones();
  // Club de la API → id de Wikidata, por los equipos que Golero ya tiene.
  const nombresClub = [...new Set(stats.map((s) => s.club!))];
  const qidDe = new Map<string, string>();
  try {
    const filas = await db
      .select({ name: teams.name, qid: teamWikidata.qid })
      .from(teams)
      .innerJoin(teamWikidata, eq(teamWikidata.teamId, teams.id))
      .where(inArray(teams.name, nombresClub));
    for (const f of filas) if (f.qid) qidDe.set(f.name, f.qid);
  } catch {
    /* sin vínculo se compara por nombre */
  }
  const nombresPorSlug = new Map(Object.keys(listas).map((slug) => [slug, nombresDe(slug)]));
  const vistos = new Set<string>();
  const out: TituloJugador[] = [];
  for (const s of stats) {
    const liga = normal(s.league);
    const anios = aniosDe(s.season);
    if (!anios) continue;
    const qid = qidDe.get(s.club!);
    const club = normal(s.club);
    for (const [slug, lista] of Object.entries(listas)) {
      const nombres = nombresPorSlug.get(slug)!;
      if (!nombres.some((n) => n === liga || (n.length >= 12 && liga.includes(n)))) continue;
      for (const e of lista.ediciones) {
        if (e.a !== (e.t.includes("-") || AÑO_DE_LA_FINAL.has(slug) ? anios.fin : anios.ini)) continue;
        const mismo = (qid && e.q === qid) || normal(e.c) === club || (e.p && normal(e.p) === club);
        if (!mismo) continue;
        const k = `${slug}|${e.t}|${e.c}`;
        if (vistos.has(k)) continue;
        vistos.add(k);
        out.push({ slug, edicion: e, club: s.club! });
      }
    }
  }
  // Selección: la API no trae sus partidos en las estadísticas, así que se
  // miran las formaciones guardadas de Mundial, Copa América, Eurocopa,
  // Nations League y Finalissima en las que estuvo (titular o suplente).
  try {
    const patron = `%"id":${p.playerId},%`;
    const filas = (await db.execute(sql`
      SELECT c.slug AS slug, YEAR(m.kickoff_at) AS y, t.name AS equipo
      FROM match_lineups ml
      JOIN matches m ON m.id = ml.match_id
      JOIN competitions c ON c.id = m.competition_id
      JOIN teams t ON t.id = ml.team_id
      WHERE c.slug IN ('mundial', 'eurocopa', 'copa-america', 'nations-league', 'finalissima')
        AND (ml.titulares LIKE ${patron} OR ml.suplentes LIKE ${patron})
      GROUP BY c.slug, YEAR(m.kickoff_at), t.name`)) as unknown as Array<Array<{ slug: string; y: number; equipo: string }>>;
    for (const f of filas[0] ?? []) {
      const lista = listas[f.slug];
      const e = lista?.ediciones.find((x) => x.p && normal(x.p) === normal(f.equipo) && x.a === Number(f.y));
      if (!e) continue;
      const k = `${f.slug}|${e.t}|${e.c}`;
      if (vistos.has(k)) continue;
      vistos.add(k);
      out.push({ slug: f.slug, edicion: e, club: f.equipo });
    }
  } catch (e) {
    console.error("[jugador:seleccion]", e instanceof Error ? e.message : e);
  }
  return out.sort((a, b) => b.edicion.a - a.edicion.a);
}

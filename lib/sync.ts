import { and, asc, desc, eq, gt, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm";
import { PARTIDOS_INVERTIDOS } from "@/lib/correcciones";
import { apiGet, RequestCounter } from "@/lib/api/client";
import { BudgetExhausted, remaining } from "@/lib/api/budget";
import {
  type ApiMatch,
  type ApiStandingRow,
  mapEvent,
  mapMatch,
  mapStatus,
  parseScore,
  mapStandingRow,
  normalizarTipo,
  unwrapList,
} from "@/lib/api/map";
import { db } from "@/lib/db";
import { competitions, dateSyncs, headToHead, matchStats, matchDetails, matchEvents, matches, matchLineups, standings, syncRuns, teams } from "@/lib/db/schema";
import { competitions as semilla } from "@/lib/site";
import { paisDelClub } from "@/lib/pais-club";
import { mismoPais } from "@/lib/wikidata-clubes";

/**
 * Las competiciones de Highlightly tienen id positivo; las de ESPN (lib/espn.ts),
 * negativo. Las tareas de este archivo consultan Highlightly, así que saltean
 * las de ESPN: si no, gastarían consultas pidiendo ids que la API no conoce.
 */
const DE_HIGHLIGHTLY = gt(competitions.id, 0);

const PAGINAS_MAX = 3;
const POR_PAGINA = 100;

type Equipo = NonNullable<ReturnType<typeof mapMatch>>["teams"][number];

async function guardarEquipos(lista: Equipo[]) {
  const unicos = new Map(lista.map((t) => [t.id, t]));
  if (unicos.size === 0) return;
  await db
    .insert(teams)
    .values([...unicos.values()])
    .onDuplicateKeyUpdate({
      set: {
        name: sql`VALUES(name)`,
        logoUrl: sql`VALUES(logo_url)`,
        kind: sql`VALUES(kind)`,
        countryName: sql`COALESCE(VALUES(country_name), country_name)`,
      },
    });
}

/**
 * Temporada a pedir cuando la competición todavía no tiene una guardada.
 * Las ligas que arrancan a mitad de año (Europa, México) se nombran por el año
 * en que empiezan: en enero todavía corre la del año anterior.
 */
const AREAS_MITAD_DE_ANIO = new Set(["Europa", "Inglaterra", "España", "Italia", "Alemania", "Francia", "Portugal", "Países Bajos", "México"]);
export function temporadaPorDefecto(slug: string, fecha = new Date()): number {
  const anio = fecha.getUTCFullYear();
  const c = semilla.find((x) => x.slug === slug);
  // Torneos cada N años: la edición más reciente que ya empezó o empieza este año.
  if (c?.edicionCada && c.edicionBase) {
    return c.edicionBase + Math.floor((anio - c.edicionBase) / c.edicionCada) * c.edicionCada;
  }
  const area = c?.area ?? "";
  if (AREAS_MITAD_DE_ANIO.has(area)) return fecha.getUTCMonth() >= 6 ? anio : anio - 1;
  return anio;
}

/** La edición anterior: el año previo, o N años antes en los torneos que no son anuales. */
export function temporadaAnterior(slug: string, temporada: number): number {
  const cada = semilla.find((x) => x.slug === slug)?.edicionCada;
  return temporada - (cada ?? 1);
}

/**
 * Qué temporadas pedir, en orden. Con una guardada, esa; pero en los torneos
 * que no son anuales, si ya llegó una edición más nueva se prueba primero esa
 * (así la Eurocopa pasa sola de 2024 a 2028). Sin guardada, la que corresponde
 * por fecha y, si viene vacía, la anterior.
 */
export function temporadasAProbar(comp: { slug: string; season: number | null }): number[] {
  const porFecha = temporadaPorDefecto(comp.slug);
  if (comp.season !== null) {
    const noAnual = Boolean(semilla.find((x) => x.slug === comp.slug)?.edicionCada);
    return noAnual && porFecha > comp.season ? [porFecha, comp.season] : [comp.season];
  }
  return [porFecha, temporadaAnterior(comp.slug, porFecha)];
}

/** Ids de las competiciones que seguimos; lo demás se descarta. */
async function idsSeguidos(): Promise<Set<number>> {
  const filas = await db.select({ id: competitions.id }).from(competitions);
  return new Set(filas.map((f) => f.id));
}

type Fila = NonNullable<ReturnType<typeof mapMatch>>;

/** Guarda partidos (y sus equipos), actualizando los que ya estaban. */
async function guardarPartidos(filas: Fila[]) {
  if (filas.length === 0) return;
  await guardarEquipos(filas.flatMap((f) => f.teams));
  // Logo de la competición: las que se cargaron con id fijo no lo tienen.
  const logos = new Map<number, string>();
  for (const f of filas) if (f.leagueLogo) logos.set(f.match.competitionId, f.leagueLogo);
  for (const [id, logo] of logos) {
    await db.update(competitions).set({ logoUrl: logo }).where(and(eq(competitions.id, id), or(isNull(competitions.logoUrl), eq(competitions.logoUrl, ""))));
  }
  await db
    .insert(matches)
    .values(filas.map((f) => f.match))
    .onDuplicateKeyUpdate({
      set: {
        status: sql`VALUES(status)`,
        statusText: sql`VALUES(status_text)`,
        clock: sql`VALUES(clock)`,
        homeGoals: sql`VALUES(home_goals)`,
        awayGoals: sql`VALUES(away_goals)`,
        penalties: sql`VALUES(penalties)`,
        kickoffAt: sql`VALUES(kickoff_at)`,
        round: sql`VALUES(round)`,
        season: sql`VALUES(season)`,
        fetchedAt: sql`VALUES(fetched_at)`,
      },
    });
}

/** Un día UTC a `desplazamiento` días de hoy, como AAAA-MM-DD. */
export function diaUtc(desplazamiento = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + desplazamiento);
  return d.toISOString().slice(0, 10);
}

/**
 * Partidos de un día, liga por liga: una consulta por competición. Es lo que
 * se usa con un plan grande, porque así ninguna liga queda afuera (la
 * consulta general de un día trae cientos de partidos del mundo y con pocas
 * páginas se pierden los de las ligas que seguimos).
 */
export async function syncMatchesPorLiga(fecha: string, counter: RequestCounter) {
  const ligas = await db
    .select({ id: competitions.id })
    .from(competitions)
    .where(DE_HIGHLIGHTLY)
    .orderBy(asc(competitions.priority));
  const ahora = new Date();
  let guardados = 0;

  for (const { id } of ligas) {
    if ((await remaining()) <= 3) break;
    const payload = await apiGet(
      "matches",
      { leagueId: id, date: fecha, limit: POR_PAGINA, timezone: "Etc/UTC" },
      counter,
    );
    const filas = unwrapList<ApiMatch>(payload)
      .map((m) => mapMatch(m, ahora))
      .filter((x): x is Fila => x !== null)
      .filter((x) => x.match.competitionId === id);
    await guardarPartidos(filas);
    guardados += filas.length;
  }

  return { fecha, ligas: ligas.length, guardados };
}

/**
 * La temporada entera de una competición, página por página (100 partidos
 * cada una): resultados pasados, fixture futuro y las rondas de eliminación
 * para el cuadro. Con un plan grande es mucho más barato que ir día por día:
 * una liga de 380 partidos son 4 consultas.
 */
export async function syncTemporada(counter: RequestCounter, maxPaginas = 12) {
  const hace = new Date(Date.now() - 12 * 60 * 60 * 1000);
  const filas = await db
    .select({ id: competitions.id, season: competitions.season, name: competitions.name, slug: competitions.slug })
    .from(competitions)
    .where(and(DE_HIGHLIGHTLY, or(isNull(competitions.matchesSyncedAt), lte(competitions.matchesSyncedAt, hace))))
    .orderBy(sql`${competitions.matchesSyncedAt} IS NOT NULL`, asc(competitions.matchesSyncedAt), asc(competitions.priority))
    .limit(1);
  const comp = filas[0];
  if (!comp) return { completo: true };
  // Sin temporada guardada (las de id fijo), se prueba la que corresponde por
  // fecha y, si la API no trae nada, la anterior (ver temporadasAProbar).
  const probar = temporadasAProbar(comp);
  let temporada = probar[0];

  const ahora = new Date();
  let guardados = 0;
  let paginas = 0;
  for (let pagina = 0; pagina < maxPaginas; pagina++) {
    if ((await remaining()) <= 3) break;
    const payload = await apiGet(
      "matches",
      { leagueId: comp.id, season: temporada, limit: POR_PAGINA, offset: pagina * POR_PAGINA, timezone: "Etc/UTC" },
      counter,
    );
    paginas++;
    const crudos = unwrapList<ApiMatch>(payload);
    if (pagina === 0 && crudos.length === 0 && probar.length > 1 && temporada === probar[0]) {
      temporada = probar[1];
      pagina = -1;
      continue;
    }
    const lote = crudos
      .map((m) => mapMatch(m, ahora))
      .filter((x): x is Fila => x !== null)
      .filter((x) => x.match.competitionId === comp.id);
    await guardarPartidos(lote);
    guardados += lote.length;
    if (crudos.length < POR_PAGINA) break;
  }

  await db
    .update(competitions)
    .set(guardados > 0 && comp.season !== temporada ? { matchesSyncedAt: ahora, season: temporada } : { matchesSyncedAt: ahora })
    .where(eq(competitions.id, comp.id));
  return { competicion: comp.name, temporada, paginas, guardados };
}

/**
 * Partidos de un día. Una consulta por página, con tope, porque en un día
 * hay cientos de partidos en el mundo y el plan tiene 100 consultas.
 */
export async function syncMatchesForDate(fecha: string, counter: RequestCounter, paginasMax = PAGINAS_MAX) {
  const seguidos = await idsSeguidos();
  const ahora = new Date();
  let guardados = 0;
  let vistos = 0;
  let truncado = false;

  for (let pagina = 0; pagina < paginasMax; pagina++) {
    const payload = await apiGet(
      "matches",
      { date: fecha, limit: POR_PAGINA, offset: pagina * POR_PAGINA, timezone: "Etc/UTC" },
      counter,
    );
    const crudos = unwrapList<ApiMatch>(payload);
    vistos += crudos.length;

    const filas = crudos
      .map((m) => mapMatch(m, ahora))
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .filter((x) => seguidos.has(x.match.competitionId));

    if (filas.length > 0) {
      await guardarPartidos(filas);
      guardados += filas.length;
    }

    if (crudos.length < POR_PAGINA) return { guardados, vistos, truncado: false };
    truncado = pagina === paginasMax - 1;
  }

  return { guardados, vistos, truncado };
}

/**
 * Las competiciones con algún partido en curso según lo ya guardado:
 * los que la API marcó en vivo, más los que están por empezar o
 * deberían haber terminado y todavía no lo dicen.
 */
export async function competicionesEnJuego(): Promise<number[]> {
  const desde = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const hasta = new Date(Date.now() + 30 * 60 * 1000);
  const filas = await db
    .selectDistinct({ id: matches.competitionId, priority: competitions.priority })
    .from(matches)
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .where(
      and(DE_HIGHLIGHTLY, or(
        eq(matches.status, "live"),
        and(
          gte(matches.kickoffAt, desde),
          lte(matches.kickoffAt, hasta),
          inArray(matches.status, ["scheduled", "unknown"]),
        ),
      )),
    )
    .orderBy(competitions.priority);
  return filas.map((f) => f.id);
}

/**
 * Refresca solo las ligas que están jugando. Así el costo del vivo depende
 * de cuántos partidos hay, no de cuántas competiciones seguimos.
 *
 * Pide cada liga con la fecha UTC en que empezó su partido: un partido que
 * arrancó a las 23:00 UTC sigue en juego pasada la medianoche, y si se
 * pidiera la fecha nueva no aparecería.
 */
export async function syncLive(counter: RequestCounter, maxLigas = 6) {
  const desde = new Date(Date.now() - 4 * 60 * 60 * 1000);
  const hasta = new Date(Date.now() + 30 * 60 * 1000);
  const pares = await db
    .selectDistinct({
      leagueId: matches.competitionId,
      fecha: sql<string>`DATE_FORMAT(${matches.kickoffAt}, '%Y-%m-%d')`,
      priority: competitions.priority,
    })
    .from(matches)
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .where(
      and(DE_HIGHLIGHTLY, or(
        eq(matches.status, "live"),
        and(
          gte(matches.kickoffAt, desde),
          lte(matches.kickoffAt, hasta),
          inArray(matches.status, ["scheduled", "unknown"]),
        ),
      )),
    )
    .orderBy(competitions.priority)
    .limit(maxLigas);

  const ahora = new Date();
  let actualizados = 0;

  for (const { leagueId, fecha } of pares) {
    const payload = await apiGet(
      "matches",
      { leagueId, date: fecha, limit: POR_PAGINA, timezone: "Etc/UTC" },
      counter,
    );
    const filas = unwrapList<ApiMatch>(payload)
      .map((m) => mapMatch(m, ahora))
      .filter((x): x is Fila => x !== null);
    await guardarPartidos(filas);
    actualizados += filas.length;
  }

  return { ligas: pares.length, actualizados };
}

/** Tabla de posiciones de una competición: una consulta. */
export async function syncStandings(competitionId: number, season: number, counter: RequestCounter) {
  const payload = await apiGet("standings", { leagueId: competitionId, season }, counter);
  const ahora = new Date();

  // La respuesta trae grupos; cada grupo tiene su propio array de filas.
  const grupos: Array<{ name?: string; standings?: ApiStandingRow[] }> = Array.isArray(payload)
    ? (payload as Array<{ name?: string; standings?: ApiStandingRow[] }>)
    : unwrapList<{ name?: string; standings?: ApiStandingRow[] }>(payload);

  const procesadas = grupos.flatMap((g) =>
    (g.standings ?? []).map((r) => mapStandingRow(r, competitionId, season, g.name ?? "", ahora)),
  );
  const filas = procesadas.filter((x): x is NonNullable<typeof x> => x !== null);

  if (filas.length > 0) {
    await guardarEquipos(filas.map((f) => f.team));
    await db
      .insert(standings)
      .values(filas.map((f) => f.row))
      .onDuplicateKeyUpdate({
        set: {
          position: sql`VALUES(position)`,
          points: sql`VALUES(points)`,
          played: sql`VALUES(played)`,
          wins: sql`VALUES(wins)`,
          draws: sql`VALUES(draws)`,
          losses: sql`VALUES(losses)`,
          goalsFor: sql`VALUES(goals_for)`,
          goalsAgainst: sql`VALUES(goals_against)`,
          fetchedAt: sql`VALUES(fetched_at)`,
        },
      });
  }

  // Siempre se marca el intento: las que quedan sin tabla (copas sin grupos)
  // siguen yendo primero, pero rotan entre ellas en vez de trabar la cola
  // repitiendo siempre la misma. La temporada solo se guarda si trajo filas.
  await db
    .update(competitions)
    .set(filas.length > 0 ? { standingsSyncedAt: ahora, season } : { standingsSyncedAt: ahora })
    .where(eq(competitions.id, competitionId));

  return { filas: filas.length, grupos: grupos.length };
}

/** La competición cuya tabla lleva más tiempo sin actualizarse. */
export async function competicionMasVieja() {
  const filas = await db
    .select({ id: competitions.id, season: competitions.season, name: competitions.name, slug: competitions.slug, standingsSyncedAt: competitions.standingsSyncedAt })
    .from(competitions)
    .where(DE_HIGHLIGHTLY)
    .orderBy(
      // Primero las nunca intentadas; después, la que lleva más tiempo sin
      // actualizarse, tenga tabla o no (así todas rotan parejo).
      sql`standings_synced_at IS NOT NULL,
          standings_synced_at ASC,
          priority ASC`,
    )
    .limit(1);
  return filas[0];
}

/**
 * Busca en la API los ids de las competiciones de lib/site.ts.
 * Las que tienen país se eligen de la lista de ligas de ese país (una o dos
 * consultas por país); las demás, por nombre. Lo que no aparece queda anotado
 * en `sinResultado` con las ligas que sí tiene ese país, para fijar el id a mano.
 */
export async function discoverCompetitions(counter: RequestCounter, soloFaltantes = true) {
  const yaEstan = await idsSeguidos();
  const existentes = await db.select({ slug: competitions.slug }).from(competitions);
  const slugs = new Set(existentes.map((e) => e.slug));

  const encontradas: Array<{ slug: string; id: number; name: string; candidatos: string[] }> = [];
  const sinResultado: string[] = [];
  const corregidas: string[] = [];

  const normal = (s?: string | null) =>
    (s ?? "").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").trim();

  // Tope de búsquedas por corrida: lo que falte se busca en la siguiente.
  let busquedas = 0;
  const MAX_BUSQUEDAS = 40;
  // Equipos femeninos, juveniles y reservas no son lo que buscamos.
  const noSirve = /women|femenin|youth|\bu-?\d{2}\b|reserve|sub-?\d{2}/i;

  type LigaApi = { id?: number; name?: string; country?: { name?: string; code?: string }; logo?: string; season?: number };
  // Una sola lista por país en cada corrida, aunque se busquen varias ligas de ahí.
  const porPais = new Map<string, LigaApi[]>();
  const usados = await db.select({ id: competitions.id, slug: competitions.slug }).from(competitions);
  const idsUsados = new Map(usados.map((u) => [u.id, u.slug]));

  for (const [i, c] of semilla.entries()) {
    // Las que vienen de otra fuente (ESPN) no se buscan en Highlightly.
    if (c.fuente) continue;
    if (soloFaltantes && slugs.has(c.slug)) {
      // Ya cargada: si en lib/site.ts se le cambió el nombre, se actualiza sin consultar la API.
      if (typeof c.apiId === "number") {
        await db.update(competitions).set({ name: c.name }).where(and(eq(competitions.id, c.apiId), eq(competitions.slug, c.slug)));
      }
      continue;
    }
    if (typeof c.apiId === "number") idsUsados.set(c.apiId, c.slug);

    // Si ya sabemos el id (fijado a mano tras revisar los candidatos), no se gasta consulta.
    if (typeof c.apiId === "number") {
      // El slug es único: si lo ocupa otro id (porque antes se detectó mal, como
      // la Serie A de Brasil en lugar de la de Italia), se libera junto con sus datos.
      const ocupado = await db
        .select({ id: competitions.id })
        .from(competitions)
        .where(and(eq(competitions.slug, c.slug), ne(competitions.id, c.apiId)));

      for (const viejo of ocupado) {
        await db.delete(standings).where(eq(standings.competitionId, viejo.id));
        await db.delete(matches).where(eq(matches.competitionId, viejo.id));
        await db.delete(competitions).where(eq(competitions.id, viejo.id));
        corregidas.push(`${c.slug}: ${viejo.id} -> ${c.apiId}`);
      }

      await db
        .insert(competitions)
        .values({ id: c.apiId, slug: c.slug, name: c.name, countryName: c.area.slice(0, 80), priority: i })
        .onDuplicateKeyUpdate({ set: { slug: sql`VALUES(slug)`, name: sql`VALUES(name)`, priority: sql`VALUES(priority)` } });
      encontradas.push({ slug: c.slug, id: c.apiId, name: c.name, candidatos: ["id fijado en lib/site.ts"] });
      continue;
    }

    if ((await remaining()) <= 2) break;
    if (busquedas >= MAX_BUSQUEDAS) break;

    const buscado = c.apiQuery ?? c.name;
    const nombres = [buscado, ...(c.alias ?? [])].map(normal);
    let lista: LigaApi[];

    if (c.pais) {
      // Con país conocido se pide la lista entera de ese país y se elige acá.
      // Antes se buscaba por nombre con tope de 40 y recién después se filtraba
      // por país: hay decenas de «Primera Division» en el mundo y la de Uruguay
      // o Chile quedaba fuera de esos 40, así que nunca aparecía.
      let delPais = porPais.get(normal(c.pais));
      if (!delPais) {
        delPais = [];
        for (let pagina = 0; pagina < 4; pagina++) {
          if ((await remaining()) <= 2 || busquedas >= MAX_BUSQUEDAS) break;
          busquedas++;
          const payload = await apiGet("leagues", { countryName: c.pais, limit: 100, offset: pagina * 100 }, counter);
          const parte = unwrapList<LigaApi>(payload);
          delPais.push(...parte);
          if (parte.length < 100) break;
        }
        porPais.set(normal(c.pais), delPais);
      }
      lista = delPais.filter((l) => normal(l.country?.name) === normal(c.pais) && !noSirve.test(l.name ?? ""));

      // Si el país no trajo nada (puede llamarse distinto en la API), se vuelve
      // a la búsqueda por nombre, ahora con el nombre y el país juntos.
      if (lista.length === 0 && busquedas < MAX_BUSQUEDAS) {
        busquedas++;
        const payload = await apiGet("leagues", { leagueName: buscado, limit: 100 }, counter);
        lista = unwrapList<LigaApi>(payload).filter(
          (l) => normal(l.country?.name) === normal(c.pais) && !noSirve.test(l.name ?? ""),
        );
      }
    } else {
      // Sin país: por el nombre y, si no aparece parecido, por cada nombre
      // alternativo (la API puede pedir el nombre completo, como «FIFA …»).
      lista = [];
      for (const nombre of [buscado, ...(c.alias ?? [])].slice(0, 4)) {
        if ((await remaining()) <= 2 || busquedas >= MAX_BUSQUEDAS) break;
        busquedas++;
        const payload = await apiGet("leagues", { leagueName: nombre, limit: 50 }, counter);
        const parte = unwrapList<LigaApi>(payload).filter((l) => !noSirve.test(l.name ?? ""));
        lista.push(...parte);
        if (parte.some((l) => nombres.some((n) => normal(l.name).includes(n)))) break;
      }
    }

    // No reusar un id que ya ocupa otra competición nuestra (la «Primera B» de
    // Chile no puede quedar también como la de Colombia, por ejemplo).
    const conId = lista.filter((l) => typeof l.id === "number" && (!idsUsados.has(l.id) || idsUsados.get(l.id) === c.slug));

    // Del más seguro al menos seguro: nombre exacto, empieza igual, lo contiene.
    // Con país, nunca se elige «la primera que vino»: si no hay parecido, se
    // deja anotado qué ligas tiene ese país para fijar el id a mano.
    const elegida =
      conId.find((l) => nombres.includes(normal(l.name))) ??
      conId.find((l) => nombres.some((n) => normal(l.name).startsWith(n))) ??
      conId.find((l) => nombres.some((n) => normal(l.name).includes(n))) ??
      // Sin país ni nombres alternativos, la primera que vino; con alternativos, solo si coincide alguno.
      (c.pais || c.alias ? undefined : conId[0]);

    if (!elegida || typeof elegida.id !== "number") {
      const vistas = lista.slice(0, 30).map((l) => `${l.name ?? "?"} (${l.id ?? "?"})`);
      sinResultado.push(vistas.length ? `${c.name} — en ${c.pais ?? "la API"} hay: ${vistas.join(", ")}` : `${c.name} — la API no devolvió ligas`);
      continue;
    }
    idsUsados.set(elegida.id, c.slug);

    await db
      .insert(competitions)
      .values({
        id: elegida.id,
        slug: c.slug,
        name: c.name,
        countryName: elegida.country?.name?.slice(0, 80) ?? c.area.slice(0, 80),
        countryCode: elegida.country?.code?.slice(0, 8) ?? null,
        logoUrl: elegida.logo?.slice(0, 400) ?? null,
        season: typeof elegida.season === "number" ? elegida.season : null,
        priority: i,
      })
      .onDuplicateKeyUpdate({
        set: { slug: sql`VALUES(slug)`, name: sql`VALUES(name)`, logoUrl: sql`VALUES(logo_url)`, priority: sql`VALUES(priority)` },
      });

    encontradas.push({
      slug: c.slug,
      id: elegida.id,
      name: c.name,
      candidatos: lista.map((l) => `${l.name ?? "?"} (${l.id ?? "?"}, ${l.country?.name ?? "?"})`),
    });
  }

  return { encontradas, sinResultado, corregidas, yaEstaban: yaEstan.size };
}

/**
 * Completa el histórico y el calendario de a poco, un día por corrida.
 * Con 100 consultas diarias no se puede traer una temporada entera de golpe,
 * así que cada corrida toma el día que falta más cercano a hoy y lo guarda.
 * Los días pasados se traen una sola vez: sus resultados ya no cambian.
 */
export async function syncHistorico(
  counter: RequestCounter,
  { atras = 90, adelante = 30, porCorrida = 3, porLiga = false } = {},
) {
  const hechas = new Set((await db.select({ day: dateSyncs.day }).from(dateSyncs)).map((f) => f.day));
  const hoy = new Date();
  const dia = (desplazamiento: number) => {
    const d = new Date(hoy);
    d.setUTCDate(d.getUTCDate() + desplazamiento);
    return d.toISOString().slice(0, 10);
  };

  // Orden: lo más cercano a hoy primero; en empate, el pasado antes que el futuro.
  const candidatos: number[] = [];
  for (let i = 1; i <= Math.max(atras, adelante); i++) {
    if (i <= atras) candidatos.push(-i);
    if (i <= adelante) candidatos.push(i);
  }

  const pendientes = candidatos.map(dia).filter((d) => !hechas.has(d)).slice(0, porCorrida);
  if (pendientes.length === 0) {
    return { completo: true, faltan: 0, dias: [] as string[] };
  }

  const dias: Array<{ dia: string; guardados: number; vistos: number }> = [];
  for (const d of pendientes) {
    if ((await remaining()) <= 3) break;
    const r = porLiga
      ? { ...(await syncMatchesPorLiga(d, counter)), vistos: 0 }
      : await syncMatchesForDate(d, counter, 2);
    await db
      .insert(dateSyncs)
      .values({ day: d, syncedAt: new Date(), saved: r.guardados, seen: r.vistos })
      .onDuplicateKeyUpdate({
        set: { syncedAt: sql`VALUES(synced_at)`, saved: sql`VALUES(saved)`, seen: sql`VALUES(seen)` },
      });
    dias.push({ dia: d, guardados: r.guardados, vistos: r.vistos });
  }

  const faltan = candidatos.map(dia).filter((d) => !hechas.has(d)).length - dias.length;
  return { completo: false, faltan, dias };
}

/** Eventos crudos de la API → filas de match_events, con el tipo normalizado. */
function eventosDe(crudos: unknown[] | undefined, matchId: number, ahora: Date) {
  return (crudos ?? [])
    .map((e) => mapEvent(e, matchId, ahora))
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .map((e) => ({ ...e, kind: normalizarTipo(e.kind) }));
}

/**
 * Reemplaza los eventos de un partido por los nuevos. Se borran los
 * anteriores porque, durante el partido, un gol puede anularse (VAR) y no
 * debe quedar el viejo.
 */
async function guardarEventos(matchId: number, filas: ReturnType<typeof eventosDe>) {
  if (filas.length === 0) return;
  await db.transaction(async (tx) => {
    await tx.delete(matchEvents).where(eq(matchEvents.matchId, matchId));
    await tx
      .insert(matchEvents)
      .values(filas)
      .onDuplicateKeyUpdate({
        set: { detail: sql`VALUES(detail)`, assistName: sql`VALUES(assist_name)`, fetchedAt: sql`VALUES(fetched_at)` },
      });
  });
}

/** Guarda la formación de los dos equipos de un partido, tal como vino. */
async function guardarFormaciones(
  matchId: number,
  ids: { home: number; away: number },
  payload: { homeTeam?: LadoFormacion & { formation?: unknown }; awayTeam?: LadoFormacion & { formation?: unknown } },
) {
  const ahora = new Date();
  const limpiar = (j: JugadorFormacion) => ({
    id: Number(j?.id) || null,
    nombre: typeof j?.name === "string" ? j.name.trim().slice(0, 120) : "",
    numero: Number.isFinite(Number(j?.number)) ? Number(j.number) : null,
    puesto: typeof j?.position === "string" ? j.position.slice(0, 40) : null,
  });
  let guardadas = 0;
  const invertido = PARTIDOS_INVERTIDOS.has(matchId);
  for (const [lado, teamId] of [
    [invertido ? payload?.awayTeam : payload?.homeTeam, ids.home],
    [invertido ? payload?.homeTeam : payload?.awayTeam, ids.away],
  ] as const) {
    if (!lado) continue;
    const lineas = (lado.initialLineup ?? []).map((l) => (l ?? []).map(limpiar).filter((j) => j.nombre));
    if (lineas.flat().length === 0) continue;
    const suplentes = (lado.substitutes ?? []).map(limpiar).filter((j) => j.nombre);
    const formation = typeof lado.formation === "string" ? lado.formation.slice(0, 20) : null;
    await db
      .insert(matchLineups)
      .values({ matchId, teamId, formation, titulares: JSON.stringify(lineas), suplentes: JSON.stringify(suplentes), fetchedAt: ahora })
      .onDuplicateKeyUpdate({
        set: {
          formation: sql`VALUES(formation)`,
          titulares: sql`VALUES(titulares)`,
          suplentes: sql`VALUES(suplentes)`,
          fetchedAt: sql`VALUES(fetched_at)`,
        },
      });
    guardadas++;
  }
  return guardadas;
}

/**
 * Formaciones y goles de los partidos que se están jugando o están por
 * empezar (la API publica las formaciones alrededor de una hora antes), y
 * formaciones de los terminados en la última semana que todavía no las
 * tengan. Los eventos de un partido en juego se refrescan cada 3 minutos.
 */
/** Guarda las estadísticas de los dos equipos que trae el detalle del partido. */
/** Número de la API: 0.55, 12 o «55%». */
function numeroStat(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.replace("%", "").replace(",", ".").trim());
    if (Number.isFinite(n)) return v.includes("%") ? n / 100 : n;
  }
  return null;
}

async function guardarEstadisticas(matchId: number, crudo: unknown) {
  if (!Array.isArray(crudo)) return 0;
  const ahora = new Date();
  let guardadas = 0;
  for (const lado of crudo as Array<{ team?: { id?: unknown }; statistics?: unknown }>) {
    const teamId = Number(lado?.team?.id);
    if (!Number.isInteger(teamId) || !Array.isArray(lado.statistics)) continue;
    const lista = (lado.statistics as Array<{ displayName?: unknown; name?: unknown; type?: unknown; value?: unknown }>)
      .map((x) => ({ n: x?.displayName ?? x?.name ?? x?.type, v: numeroStat(x?.value) }))
      .filter((x): x is { n: string; v: number } => typeof x.n === "string" && x.v !== null)
      .map((x) => ({ n: x.n.slice(0, 60), v: x.v }));
    if (lista.length === 0) continue;
    const stats = JSON.stringify(lista).slice(0, 60000);
    await db
      .insert(matchStats)
      .values({ matchId, teamId, stats, fetchedAt: ahora })
      .onDuplicateKeyUpdate({ set: { stats: sql`VALUES(stats)`, fetchedAt: sql`VALUES(fetched_at)` } });
    guardadas++;
  }
  return guardadas;
}

export type PartidoHistorial = {
  id: number;
  fecha: string;
  competicion: string | null;
  localId: number;
  local: string;
  localLogo: string | null;
  visitanteId: number;
  visitante: string;
  visitanteLogo: string | null;
  gl: number;
  gv: number;
};


/**
 * Goles, tarjetas, cambios y estadísticas de los partidos en juego: una
 * consulta por partido, cada 2 minutos como mucho. La llama la tarea «live»,
 * que corre a cada minuto.
 */
export async function detalleEnVivo(counter: RequestCounter, maximo = 25) {
  const hace2 = new Date(Date.now() - 2 * 60 * 1000);
  const recientes = new Date(Date.now() - 5 * 60 * 60 * 1000);
  const enJuego = await db
    .select({ id: matches.id })
    .from(matches)
    .leftJoin(matchDetails, eq(matchDetails.matchId, matches.id))
    .where(
      and(
        eq(matches.status, "live"),
        gt(matches.competitionId, 0),
        gte(matches.kickoffAt, recientes),
        or(isNull(matchDetails.eventsSyncedAt), lte(matchDetails.eventsSyncedAt, hace2)),
      ),
    )
    .orderBy(asc(matchDetails.eventsSyncedAt))
    .limit(maximo);

  let eventos = 0;
  for (const { id } of enJuego) {
    if ((await remaining()) <= 3) break;
    try {
      const payload = await apiGet(`matches/${id}`, {}, counter);
      const detalle = (Array.isArray(payload) ? payload[0] : payload) as { events?: unknown[]; statistics?: unknown } | undefined;
      const filas = eventosDe(detalle?.events, id, new Date());
      await guardarEventos(id, filas);
      await guardarEstadisticas(id, detalle?.statistics);
      await db
        .insert(matchDetails)
        .values({ matchId: id, eventsSyncedAt: new Date(), eventsCount: filas.length })
        .onDuplicateKeyUpdate({ set: { eventsSyncedAt: sql`VALUES(events_synced_at)`, eventsCount: sql`VALUES(events_count)` } });
      eventos += filas.length;
    } catch (e) {
      if (e instanceof BudgetExhausted) throw e;
    }
  }
  // Formaciones de los partidos en juego que todavía no la tienen.
  const sinFormacion = await db.execute(sql`
    SELECT m.id, m.home_team_id AS home, m.away_team_id AS away
    FROM matches m
      LEFT JOIN match_lineups l ON l.match_id = m.id AND l.team_id = m.home_team_id
    WHERE m.status = 'live' AND m.competition_id > 0 AND m.kickoff_at >= ${recientes} AND l.match_id IS NULL
    LIMIT 10`);
  let formaciones = 0;
  for (const f of (sinFormacion as unknown as Array<Array<{ id: number; home: number; away: number }>>)[0] ?? []) {
    if ((await remaining()) <= 3) break;
    try {
      const payload = (await apiGet(`lineups/${f.id}`, {}, counter)) as Parameters<typeof guardarFormaciones>[2];
      formaciones += (await guardarFormaciones(f.id, { home: f.home, away: f.away }, payload)) ?? 0;
    } catch (e) {
      if (e instanceof BudgetExhausted) throw e;
    }
  }
  return { partidos: enJuego.length, eventos, formaciones };
}

/** Pide a la API el historial entre dos equipos y lo guarda resumido (solo partidos terminados). */
async function guardarHistorial(a: number, b: number, counter: RequestCounter) {
  const [low, high] = a < b ? [a, b] : [b, a];
  const payload = await apiGet("head-2-head", { teamIdOne: low, teamIdTwo: high }, counter);
  const lista: PartidoHistorial[] = [];
  for (const m of unwrapList<ApiMatch>(payload)) {
    if (typeof m?.id !== "number" || !m.date) continue;
    if (mapStatus(m.state?.description, m.state?.clock) !== "finished") continue;
    const [gl, gv] = parseScore(m.state?.score?.current);
    const hid = Number(m.homeTeam?.id);
    const aid = Number(m.awayTeam?.id);
    if (gl === null || gv === null || !hid || !aid) continue;
    lista.push({
      id: m.id,
      fecha: new Date(m.date).toISOString(),
      competicion: m.league?.name?.slice(0, 120) ?? null,
      localId: hid,
      local: String(m.homeTeam?.name ?? "").slice(0, 120),
      localLogo: m.homeTeam?.logo ?? null,
      visitanteId: aid,
      visitante: String(m.awayTeam?.name ?? "").slice(0, 120),
      visitanteLogo: m.awayTeam?.logo ?? null,
      gl,
      gv,
    });
  }
  lista.sort((x, y) => y.fecha.localeCompare(x.fecha));
  await db
    .insert(headToHead)
    .values({ teamLow: low, teamHigh: high, data: JSON.stringify(lista.slice(0, 20)), fetchedAt: new Date() })
    .onDuplicateKeyUpdate({ set: { data: sql`VALUES(data)`, fetchedAt: sql`VALUES(fetched_at)` } });
  return lista.length;
}

export async function syncFormaciones(counter: RequestCounter, porCorrida = 10) {
  const ahora = Date.now();
  const desde = new Date(ahora - 150 * 60 * 1000);
  const hasta = new Date(ahora + 70 * 60 * 1000);
  const semana = new Date(ahora - 7 * 24 * 60 * 60 * 1000);
  const hace10 = new Date(ahora - 10 * 60 * 1000);

  // Formaciones: en juego o por empezar sin formación (o con una de hace más
  // de 10 minutos, por si cambió), y terminados de la semana sin formación.
  const sinFormacion = await db.execute(sql`
    SELECT m.id, m.home_team_id AS home, m.away_team_id AS away
    FROM matches m
      JOIN competitions c ON c.id = m.competition_id
      LEFT JOIN match_lineups l ON l.match_id = m.id AND l.team_id = m.home_team_id
    WHERE m.competition_id > 0 AND (
        (m.kickoff_at BETWEEN ${desde} AND ${hasta} AND m.status IN ('scheduled', 'live', 'unknown')
          AND (l.match_id IS NULL OR (l.fetched_at < ${hace10} AND m.status <> 'live')))
        OR (m.status = 'finished' AND m.kickoff_at >= ${semana} AND l.match_id IS NULL)
      )
    ORDER BY (m.status = 'live') DESC, (m.status = 'finished') ASC, m.kickoff_at DESC
    LIMIT ${porCorrida}`);
  const filasF = (sinFormacion as unknown as Array<Array<{ id: number; home: number; away: number }>>)[0] ?? [];

  let formaciones = 0;
  for (const f of filasF) {
    if ((await remaining()) <= 3) break;
    const payload = (await apiGet(`lineups/${f.id}`, {}, counter)) as Parameters<typeof guardarFormaciones>[2];
    formaciones += (await guardarFormaciones(f.id, { home: f.home, away: f.away }, payload)) ?? 0;
  }

  // Los goles, tarjetas y estadísticas en vivo los trae la tarea «live» (detalleEnVivo).
  const eventos = 0;

  // Historial entre los equipos de los partidos de los próximos 3 días (o en
  // juego) que no lo tengan o lo tengan de hace más de una semana.
  const tres = new Date(ahora + 3 * 24 * 60 * 60 * 1000);
  const sinHistorial = await db.execute(sql`
    SELECT DISTINCT LEAST(m.home_team_id, m.away_team_id) AS low, GREATEST(m.home_team_id, m.away_team_id) AS high
    FROM matches m
      LEFT JOIN head_to_head h ON h.team_low = LEAST(m.home_team_id, m.away_team_id) AND h.team_high = GREATEST(m.home_team_id, m.away_team_id)
    WHERE m.competition_id > 0 AND m.kickoff_at BETWEEN ${desde} AND ${tres} AND m.status IN ('scheduled', 'live', 'unknown')
      AND (h.team_low IS NULL OR h.fetched_at < ${semana})
    LIMIT 3`);
  const parejas = (sinHistorial as unknown as Array<Array<{ low: number; high: number }>>)[0] ?? [];
  let historiales = 0;
  for (const p of parejas) {
    if ((await remaining()) <= 3) break;
    try {
      await guardarHistorial(p.low, p.high, counter);
      historiales++;
    } catch (e) {
      console.error("historial", p.low, p.high, e instanceof Error ? e.message : e);
    }
  }

  return { formaciones, eventos, historiales };
}

/**
 * Goles, tarjetas y cambios de los partidos ya terminados, y de paso el
 * estadio del local. Se pide el detalle del partido (matches/{id}), que trae
 * los eventos y la sede en una sola consulta.
 * Avanza de a poco, empezando por los más recientes de las competiciones más
 * prioritarias. De acá salen los goleadores y asistidores: la API no tiene
 * un endpoint que los dé hechos.
 */
export async function syncEventos(counter: RequestCounter, porCorrida = 4) {
  const pendientes = await db
    .select({ id: matches.id, homeTeamId: matches.homeTeamId })
    .from(matches)
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .leftJoin(matchDetails, eq(matchDetails.matchId, matches.id))
    .where(
      and(
        eq(matches.status, "finished"),
        gt(matches.competitionId, 0),
        or(
          isNull(matchDetails.matchId),
          isNull(matchDetails.eventsSyncedAt),
          // Se trajeron mientras se jugaba: falta la versión final.
          sql`${matchDetails.eventsSyncedAt} < ${matches.kickoffAt} + INTERVAL 150 MINUTE`,
        ),
      ),
    )
    // Primero los de los últimos 3 días (los que la gente mira), después el
    // histórico por prioridad de la competición.
    .orderBy(
      sql`${matches.kickoffAt} >= NOW() - INTERVAL 3 DAY DESC`,
      asc(competitions.priority),
      desc(matches.kickoffAt),
    )
    .limit(porCorrida);

  if (pendientes.length === 0) return { completo: true, partidos: 0, eventos: 0 };

  const ahora = new Date();
  let totalEventos = 0;
  let estadios = 0;

  for (const { id, homeTeamId } of pendientes) {
    if ((await remaining()) <= 3) break;

    const payload = await apiGet(`matches/${id}`, {}, counter);
    const detalle = (Array.isArray(payload) ? payload[0] : unwrapList<Record<string, unknown>>(payload)[0] ?? payload) as
      | { events?: unknown[]; statistics?: unknown; venue?: { name?: unknown; city?: unknown; country?: unknown; capacity?: unknown } | null }
      | undefined;

    const filas = eventosDe(detalle?.events, id, ahora);

    await guardarEventos(id, filas);
    await guardarEstadisticas(id, detalle?.statistics);

    const v = detalle?.venue;
    // Solo se toma como estadio del club si queda en su país: en copas o
    // partidos en cancha neutral la API a veces trae la sede del rival, y así
    // Independiente de Avellaneda había quedado «en Sucre, Bolivia».
    const paisClub = await paisDelClub(homeTeamId);
    const paisSede = v && typeof v.country === "string" ? v.country : null;
    if (v && typeof v.name === "string" && v.name.trim() && mismoPais(paisClub, paisSede)) {
      const capacidad = Number(v.capacity);
      const fila = {
        teamId: homeTeamId,
        name: String(v.name).slice(0, 160),
        city: typeof v.city === "string" ? v.city.slice(0, 120) : null,
        country: typeof v.country === "string" ? v.country.slice(0, 80) : null,
        capacity: Number.isFinite(capacidad) && capacidad > 0 ? Math.round(capacidad) : null,
        matchId: id,
        seenAt: ahora,
      };
      // Se queda con el del partido más reciente: un club puede mudarse.
      await db.execute(sql`
        INSERT INTO team_venues (team_id, name, city, country, capacity, match_id, seen_at)
        VALUES (${fila.teamId}, ${fila.name}, ${fila.city}, ${fila.country}, ${fila.capacity}, ${fila.matchId}, ${fila.seenAt})
        ON DUPLICATE KEY UPDATE
          name = IF(VALUES(match_id) >= match_id OR match_id IS NULL, VALUES(name), name),
          city = IF(VALUES(match_id) >= match_id OR match_id IS NULL, VALUES(city), city),
          country = IF(VALUES(match_id) >= match_id OR match_id IS NULL, VALUES(country), country),
          capacity = IF(VALUES(match_id) >= match_id OR match_id IS NULL, VALUES(capacity), capacity),
          seen_at = VALUES(seen_at),
          match_id = GREATEST(match_id, VALUES(match_id))`);
      estadios++;
    }

    await db
      .insert(matchDetails)
      .values({ matchId: id, eventsSyncedAt: ahora, eventsCount: filas.length })
      .onDuplicateKeyUpdate({
        set: { eventsSyncedAt: sql`VALUES(events_synced_at)`, eventsCount: sql`VALUES(events_count)` },
      });

    totalEventos += filas.length;
  }

  return { completo: false, partidos: pendientes.length, eventos: totalEventos, estadios };
}

type JugadorFormacion = { id?: unknown; name?: unknown; number?: unknown; position?: unknown };
type LadoFormacion = { initialLineup?: JugadorFormacion[][] | null; substitutes?: JugadorFormacion[] | null };

/**
 * Planteles: las formaciones (titulares y suplentes) de los partidos
 * terminados en los últimos 120 días. Una consulta por partido, y cada una
 * suma a los dos equipos.
 */
export async function syncPlanteles(counter: RequestCounter, porCorrida = 10) {
  const desde = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
  const pendientes = await db
    .select({ id: matches.id, home: matches.homeTeamId, away: matches.awayTeamId, kickoffAt: matches.kickoffAt })
    .from(matches)
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .leftJoin(matchDetails, eq(matchDetails.matchId, matches.id))
    .where(and(eq(matches.status, "finished"), gt(matches.competitionId, 0), gte(matches.kickoffAt, desde), isNull(matchDetails.lineupsSyncedAt)))
    .orderBy(desc(matches.kickoffAt))
    .limit(porCorrida);

  if (pendientes.length === 0) return { completo: true, partidos: 0, jugadores: 0 };

  let jugadores = 0;
  for (const p of pendientes) {
    if ((await remaining()) <= 3) break;
    const payload = (await apiGet(`lineups/${p.id}`, {}, counter)) as { homeTeam?: LadoFormacion; awayTeam?: LadoFormacion };
    await guardarFormaciones(p.id, { home: p.home, away: p.away }, payload);

    const invertido = PARTIDOS_INVERTIDOS.has(p.id);
    for (const [lado, teamId] of [
      [invertido ? payload?.awayTeam : payload?.homeTeam, p.home],
      [invertido ? payload?.homeTeam : payload?.awayTeam, p.away],
    ] as const) {
      if (!lado) continue;
      const titulares = (lado.initialLineup ?? []).flat();
      const suplentes = lado.substitutes ?? [];
      const todos = [
        ...titulares.map((j) => ({ j, titular: 1 })),
        ...suplentes.map((j) => ({ j, titular: 0 })),
      ];
      for (const { j, titular } of todos) {
        const playerId = Number(j?.id);
        const nombre = typeof j?.name === "string" ? j.name.trim().slice(0, 120) : "";
        if (!Number.isInteger(playerId) || !nombre) continue;
        const numero = Number(j.number);
        const posicion = typeof j.position === "string" ? j.position.slice(0, 40) : null;
        // El número y la posición se actualizan solo si el partido es más
        // nuevo que el último en que lo vimos.
        await db.execute(sql`
          INSERT INTO team_players (team_id, player_id, name, number, position, convocatorias, titularidades, last_seen_at)
          VALUES (${teamId}, ${playerId}, ${nombre}, ${Number.isFinite(numero) ? numero : null}, ${posicion}, 1, ${titular}, ${p.kickoffAt})
          ON DUPLICATE KEY UPDATE
            name = IF(VALUES(last_seen_at) >= last_seen_at, VALUES(name), name),
            number = IF(VALUES(last_seen_at) >= last_seen_at, VALUES(number), number),
            position = IF(VALUES(last_seen_at) >= last_seen_at, VALUES(position), position),
            convocatorias = convocatorias + 1,
            titularidades = titularidades + VALUES(titularidades),
            last_seen_at = GREATEST(last_seen_at, VALUES(last_seen_at))`);
        jugadores++;
      }
    }

    await db
      .insert(matchDetails)
      .values({ matchId: p.id, lineupsSyncedAt: new Date(), eventsCount: 0 })
      .onDuplicateKeyUpdate({ set: { lineupsSyncedAt: sql`VALUES(lineups_synced_at)` } });
  }

  return { completo: false, partidos: pendientes.length, jugadores };
}

/** Envuelve una tarea y deja constancia en sync_runs, también si falla. */
export async function runTask<T>(task: string, fn: (c: RequestCounter) => Promise<T>) {
  const counter = new RequestCounter();
  const startedAt = new Date();
  const [insertado] = await db.insert(syncRuns).values({ task, startedAt }).$returningId();

  try {
    const resultado = await fn(counter);
    await db
      .update(syncRuns)
      .set({ finishedAt: new Date(), ok: true, requests: counter.used, message: JSON.stringify(resultado).slice(0, 2000) })
      .where(eq(syncRuns.id, insertado.id));
    return { ok: true as const, resultado, requests: counter.used };
  } catch (e) {
    const agotado = e instanceof BudgetExhausted;
    const message = e instanceof Error ? e.message : String(e);
    await db
      .update(syncRuns)
      .set({ finishedAt: new Date(), ok: agotado, requests: counter.used, message: message.slice(0, 2000) })
      .where(eq(syncRuns.id, insertado.id));
    return { ok: false as const, error: message, agotado, requests: counter.used };
  }
}

/** Dirección del logo de una liga en Highlightly, armada con su id. */
export const logoPorId = (id: number) => `https://highlightly.net/soccer/images/leagues/${id}.png`;

/**
 * Pone los logos propios de lib/site.ts (`logo`) sobre los de la API. Corre
 * en cada vuelta del cron: son unas pocas actualizaciones en la base y no
 * gasta consultas. Así ningún otro paso los puede pisar por mucho tiempo.
 */
export async function aplicarLogosPropios() {
  for (const c of semilla) {
    if (!c.logo) continue;
    await db
      .update(competitions)
      .set({ logoUrl: c.logo })
      .where(and(eq(competitions.slug, c.slug), or(isNull(competitions.logoUrl), ne(competitions.logoUrl, c.logo))));
  }
}

/**
 * Completa el logo de las competiciones que no lo tienen, pidiendo cada una
 * a la API (leagues/{id}): una consulta por competición, pocas por vez.
 */
export async function completarLogos(counter: RequestCounter, cantidad = 10) {
  const faltan = await db
    .select({ id: competitions.id })
    .from(competitions)
    .where(and(DE_HIGHLIGHTLY, isNull(competitions.logoUrl)))
    .orderBy(asc(competitions.priority))
    .limit(cantidad);
  let puestos = 0;
  for (const { id } of faltan) {
    if ((await remaining()) <= 3) break;
    // Si la API falla con una liga (no la tiene, error pasajero), se sigue con
    // la dirección por id: un logo nunca debe frenar la tarea de tablas.
    let logo: string | null = null;
    try {
      const payload = await apiGet(`leagues/${id}`, {}, counter);
      const liga = (Array.isArray(payload) ? payload[0] : (unwrapList<{ logo?: unknown }>(payload)[0] ?? payload)) as
        | { logo?: unknown }
        | undefined;
      logo = typeof liga?.logo === "string" && liga.logo.startsWith("http") ? liga.logo.slice(0, 400) : null;
    } catch (e) {
      if (e instanceof BudgetExhausted) throw e;
    }
    // Si la API no lo da, se usa la dirección donde Highlightly guarda los logos
    // de las ligas (la misma que usa para el resto). Lo pidió así el dueño del sitio.
    await db.update(competitions).set({ logoUrl: logo ?? logoPorId(id) }).where(eq(competitions.id, id));
    if (logo) puestos++;
  }
  return { revisadas: faltan.length, conLogo: puestos };
}

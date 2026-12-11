/**
 * Fundación del club y estadio con su fecha de inauguración, desde Wikidata
 * (la base de datos abierta de Wikipedia). Highlightly no tiene estos datos.
 *
 * No usa el presupuesto de Highlightly: son consultas a Wikidata, que es
 * gratuita. Pide poco y con un User-Agent propio, como piden sus reglas.
 *
 * Lo delicado es encontrar el club correcto: «River Plate» es un club de
 * Argentina, otro de Uruguay y un estuario. Se acepta un candidato solo si
 * Wikidata dice que es un club de fútbol, si su país coincide con el que
 * informa la API y, además, si su estadio se parece al de la API o es el
 * primer club que devuelve la búsqueda. Ante la duda, no se muestra nada.
 *
 * Los títulos no se toman de acá a propósito: en Wikidata están incompletos
 * (River figura con 22 ligas) y mezclados con torneos juveniles.
 */
import { and, eq, inArray, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { competitions, matches, standings, teams, teamVenues, teamWikidata } from "@/lib/db/schema";
import { paisDelClub } from "@/lib/pais-club";
import { cobertura, encontrarClub, mismoPais, resumenWikipedia, type Elegido } from "@/lib/wikidata-clubes";

/**
 * Clubes que la búsqueda confunde con otro más conocido del mismo nombre: el
 * nombre de la API (sin tildes, en minúsculas) → su id de Wikidata.
 */
const FIJOS: Array<[RegExp, string]> = [
  [/^estudiantes( de)? caseros$|^estudiantes \(ba\)$|^estudiantes ba$|^ca estudiantes$/, "Q2333719"],
];

/**
 * Cuándo se mejoró la búsqueda (otros nombres y desempate por cantidad de
 * artículos). Los clubes no encontrados antes de esta fecha se vuelven a
 * buscar enseguida, sin esperar los 30 días.
 */
const BUSQUEDA_MEJORADA = new Date("2026-12-10T15:00:00Z");

/**
 * Completa de a pocos clubes por vez. Los encontrados se revisan cada 90
 * días; los no encontrados se reintentan a los 30. Corta al llegar a
 * `cantidad` o al pasar `hastaMs` milisegundos, lo que ocurra primero.
 */
export async function completarWikidata(cantidad = 3, hastaMs = Number.POSITIVE_INFINITY) {
  const ahora = new Date();
  const hace = (dias: number) => new Date(ahora.getTime() - dias * 24 * 60 * 60 * 1000);
  const inicio = Date.now();

  // Clubes de las competiciones que seguimos (no selecciones): los que están
  // en alguna tabla y también los que solo jugaron copas (sin tabla), como
  // los equipos chicos de la Copa Argentina o la FA Cup.
  const enTablas = db
    .selectDistinct({ id: standings.teamId })
    .from(standings)
    .innerJoin(competitions, eq(competitions.id, standings.competitionId));
  const deLocal = db.selectDistinct({ id: matches.homeTeamId }).from(matches);
  const deVisita = db.selectDistinct({ id: matches.awayTeamId }).from(matches);

  const pendientes = await db
    .select({ id: teams.id, name: teams.name, country: teams.countryName, estadio: teamVenues.name, paisEstadio: teamVenues.country })
    .from(teams)
    .leftJoin(teamWikidata, eq(teamWikidata.teamId, teams.id))
    .leftJoin(teamVenues, eq(teamVenues.teamId, teams.id))
    .where(
      and(
        or(inArray(teams.id, enTablas), inArray(teams.id, deLocal), inArray(teams.id, deVisita)),
        or(isNull(teams.kind), eq(teams.kind, "club")),
        or(
          isNull(teamWikidata.teamId),
          and(isNull(teamWikidata.qid), or(lt(teamWikidata.checkedAt, hace(30)), lt(teamWikidata.checkedAt, BUSQUEDA_MEJORADA))),
          lt(teamWikidata.checkedAt, hace(90)),
        ),
      ),
    )
    // Primero los clubes de liga (los que están en alguna tabla), después los
    // que solo jugaron copas; dentro de cada grupo, los nunca buscados primero.
    .orderBy(
      sql`${teams.id} NOT IN (SELECT DISTINCT ${standings.teamId} FROM ${standings})`,
      sql`${teamWikidata.teamId} IS NOT NULL`,
      sql`${teamVenues.name} IS NULL`,
    )
    .limit(cantidad);

  const hechos: Array<{ equipo: string; qid: string | null }> = [];
  for (const t of pendientes) {
    if (Date.now() - inicio > hastaMs) break;
    // Manda el país del club. El del estadio solo si el club no tiene país, y
    // el estadio no se usa para comparar si queda en otro país.
    const paisClub = await paisDelClub(t.id);
    const pais = paisClub ?? t.paisEstadio;
    const estadio = mismoPais(paisClub, t.paisEstadio) ? t.estadio : null;
    let c: Elegido | null = null;
    const llano = t.name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
    const fijo = FIJOS.find(([re]) => re.test(llano))?.[1];
    try {
      c = fijo ? { qid: fijo, fundacion: null, estadio: null, inauguracion: null } : await encontrarClub(t.name, pais, estadio);
    } catch (e) {
      console.error("wikidata", t.name, e);
      continue; // falla pasajera: se reintenta en la próxima vuelta
    }
    // Un mismo club de Wikidata no puede ser dos equipos: si otro ya lo tiene,
    // se lo queda el que tiene el nombre más parecido y el otro queda sin vincular.
    if (c && !fijo) {
      const otros = await db
        .select({ teamId: teamWikidata.teamId, name: teams.name })
        .from(teamWikidata)
        .innerJoin(teams, eq(teams.id, teamWikidata.teamId))
        .where(and(eq(teamWikidata.qid, c.qid), sql`${teamWikidata.teamId} <> ${t.id}`));
      if (otros.length > 0) {
        const nombres = c.nombres ?? [];
        const mio = cobertura(t.name, nombres);
        const suyo = Math.max(...otros.map((o) => cobertura(o.name, nombres)));
        if (mio > suyo) {
          await db
            .update(teamWikidata)
            .set({ qid: null, description: null, wikiUrl: null, founded: null, venueName: null, venueOpened: null, checkedAt: ahora })
            .where(inArray(teamWikidata.teamId, otros.map((o) => o.teamId)));
        } else {
          c = null;
        }
      }
    }
    const fila = {
      teamId: t.id,
      qid: c?.qid ?? null,
      founded: c?.fundacion ?? null,
      venueName: c?.estadio?.slice(0, 160) ?? null,
      venueOpened: c?.inauguracion ?? null,
      checkedAt: ahora,
    };
    await db
      .insert(teamWikidata)
      .values(fila)
      .onDuplicateKeyUpdate({
        set: {
          qid: fila.qid,
          founded: fila.founded,
          venueName: fila.venueName,
          venueOpened: fila.venueOpened,
          checkedAt: fila.checkedAt,
        },
      });
    hechos.push({ equipo: t.name, qid: fila.qid });
  }
  return hechos;
}

/**
 * Descripciones de los clubes ya encontrados en Wikidata, de a pocos por
 * vez. Se revisan cada 60 días por si el artículo cambió.
 */
export async function completarDescripciones(cantidad = 3) {
  const ahora = new Date();
  const hace60 = new Date(ahora.getTime() - 60 * 24 * 60 * 60 * 1000);
  const pendientes = await db
    .select({ teamId: teamWikidata.teamId, qid: teamWikidata.qid })
    .from(teamWikidata)
    .where(and(isNotNull(teamWikidata.qid), or(isNull(teamWikidata.descChecked), lt(teamWikidata.descChecked, hace60))))
    .limit(cantidad);

  let hechas = 0;
  for (const p of pendientes) {
    let r: Awaited<ReturnType<typeof resumenWikipedia>> = null;
    try {
      r = await resumenWikipedia(p.qid as string);
    } catch (e) {
      // Se anota como revisado igual: si no, el mismo club fallaba en cada vuelta del cron.
      console.error("wikipedia", p.qid, e);
      await db.update(teamWikidata).set({ descChecked: ahora }).where(eq(teamWikidata.teamId, p.teamId));
      continue;
    }
    await db
      .update(teamWikidata)
      .set({ description: r?.texto ?? null, wikiUrl: r?.url ?? null, descChecked: ahora })
      .where(eq(teamWikidata.teamId, p.teamId));
    if (r) hechas++;
  }
  return { revisados: pendientes.length, conDescripcion: hechas };
}

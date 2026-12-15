import { ordenMinuto } from "@/lib/minuto";
import { PARTIDOS_INVERTIDOS } from "@/lib/correcciones";
import { arreglarTexto, arreglarTextos } from "@/lib/texto";
import { fasePorDefecto, fasesDe, separarFase, traducirGrupo } from "@/lib/fases";
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, like, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db } from "@/lib/db";
import { paisesQueCoinciden } from "@/lib/traducir";
import { competitions, dateSyncs, headToHead, matchStats, matchEvents, matches, standings, syncRuns, matchLineups, teamPlayers, teams, teamVenues, teamWikidata, users } from "@/lib/db/schema";

const homeTeams = alias(teams, "home_t");
const awayTeams = alias(teams, "away_t");

/**
 * Si la base no responde, la página muestra "Dato no disponible" en lugar de
 * romperse. Así el despliegue no depende de que la base esté lista al compilar.
 */
async function safe<T>(etiqueta: string, fallback: T, fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.error(`[consulta:${etiqueta}]`, e instanceof Error ? e.message : e);
    return fallback;
  }
}

export type MatchRow = {
  id: number;
  kickoffAt: Date;
  status: string;
  statusText: string | null;
  clock: number | null;
  homeGoals: number | null;
  awayGoals: number | null;
  penalties: string | null;
  competitionId: number;
  competitionName: string;
  competitionSlug: string;
  competitionLogo: string | null;
  homeName: string;
  awayName: string;
  homeLogo: string | null;
  awayLogo: string | null;
  homeTeamId: number;
  awayTeamId: number;
  round: string | null;
  fetchedAt: Date;
};

/** Un partido con los nombres ya resueltos, listo para mostrar. */
function selectMatches() {
  return db
    .select({
      id: matches.id,
      kickoffAt: matches.kickoffAt,
      status: matches.status,
      statusText: matches.statusText,
      clock: matches.clock,
      homeGoals: matches.homeGoals,
      awayGoals: matches.awayGoals,
      // Corrección de lib/correcciones.ts también al leer, por si la base
      // todavía tiene el dato viejo de la API.
      penalties: sql<string | null>`CASE WHEN ${matches.id} IN (${sql.join([...PARTIDOS_INVERTIDOS].map((id) => sql`${id}`), sql`, `)}) AND ${matches.penalties} REGEXP '^[0-9]+-[0-9]+$' AND CAST(SUBSTRING_INDEX(${matches.penalties}, '-', 1) AS UNSIGNED) < CAST(SUBSTRING_INDEX(${matches.penalties}, '-', -1) AS UNSIGNED) THEN CONCAT(SUBSTRING_INDEX(${matches.penalties}, '-', -1), '-', SUBSTRING_INDEX(${matches.penalties}, '-', 1)) ELSE ${matches.penalties} END`,
      competitionId: matches.competitionId,
      competitionName: competitions.name,
      competitionSlug: competitions.slug,
      competitionLogo: competitions.logoUrl,
      homeName: homeTeams.name,
      awayName: awayTeams.name,
      homeLogo: homeTeams.logoUrl,
      awayLogo: awayTeams.logoUrl,
      homeTeamId: matches.homeTeamId,
      awayTeamId: matches.awayTeamId,
      round: matches.round,
      fetchedAt: matches.fetchedAt,
    })
    .from(matches)
    .innerJoin(competitions, eq(competitions.id, matches.competitionId))
    .innerJoin(homeTeams, eq(homeTeams.id, matches.homeTeamId))
    .innerJoin(awayTeams, eq(awayTeams.id, matches.awayTeamId));
}

export function matchesOfDay(day: Date, limit = 120): Promise<MatchRow[]> {
  return safe("partidos-del-dia", [], () => {
    const desde = new Date(day);
    desde.setUTCHours(0, 0, 0, 0);
    const hasta = new Date(desde);
    hasta.setUTCDate(hasta.getUTCDate() + 1);

    return selectMatches()
      .where(and(gte(matches.kickoffAt, desde), lt(matches.kickoffAt, hasta)))
      .orderBy(asc(competitions.priority), asc(matches.kickoffAt))
      .limit(limit);
  });
}

export function liveMatches(limit = 60): Promise<MatchRow[]> {
  return safe("en-vivo", [], () =>
    selectMatches()
      // Un partido que la API dejó «en vivo» hace más de 5 horas no se muestra.
      .where(and(eq(matches.status, "live"), gte(matches.kickoffAt, new Date(Date.now() - 5 * 60 * 60 * 1000))))
      .orderBy(asc(competitions.priority), asc(matches.kickoffAt))
      .limit(limit),
  );
}

export function finishedMatches(limit = 60): Promise<MatchRow[]> {
  return safe("finalizados", [], () =>
    selectMatches().where(eq(matches.status, "finished")).orderBy(desc(matches.kickoffAt)).limit(limit),
  );
}

/**
 * Próximos partidos (y los que se están jugando), de acá a `dias` días.
 * Con `competitionId`, solo esa competición.
 */
export function upcomingMatches(limit = 60, competitionId?: number, dias = 45): Promise<MatchRow[]> {
  return safe("proximos", [], () => {
    const desde = new Date(Date.now() - 3 * 60 * 60 * 1000);
    const hasta = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
    const condiciones = [
      gte(matches.kickoffAt, desde),
      lt(matches.kickoffAt, hasta),
      inArray(matches.status, ["scheduled", "unknown", "live", "postponed"]),
    ];
    if (competitionId) condiciones.push(eq(matches.competitionId, competitionId));
    return selectMatches()
      .where(and(...condiciones))
      .orderBy(asc(matches.kickoffAt), asc(competitions.priority))
      .limit(limit);
  });
}

/** Últimos resultados de una competición. */
/**
 * Partidos terminados, del más nuevo al más viejo. Sin `competitionId`, los
 * de todas las ligas de los últimos `dias` días; con él, toda la temporada
 * cargada de esa competición (`dias` se ignora).
 */
export function finishedRecent(dias = 3, competitionId?: number, limit = 1500): Promise<MatchRow[]> {
  return safe("terminados", [], () => {
    const condiciones = [eq(matches.status, "finished")];
    if (competitionId) condiciones.push(eq(matches.competitionId, competitionId));
    else condiciones.push(gte(matches.kickoffAt, new Date(Date.now() - dias * 24 * 60 * 60 * 1000)));
    return selectMatches()
      .where(and(...condiciones))
      .orderBy(desc(matches.kickoffAt), asc(competitions.priority))
      .limit(limit);
  });
}

export function finishedOfCompetition(competitionId: number, limit = 20): Promise<MatchRow[]> {
  return safe("resultados-de-liga", [], () =>
    selectMatches()
      .where(and(eq(matches.competitionId, competitionId), eq(matches.status, "finished")))
      .orderBy(desc(matches.kickoffAt))
      .limit(limit),
  );
}

export function matchesOfCompetition(competitionId: number, limit = 40): Promise<MatchRow[]> {
  return safe("partidos-de-liga", [], () =>
    selectMatches().where(eq(matches.competitionId, competitionId)).orderBy(desc(matches.kickoffAt)).limit(limit),
  );
}

/**
 * Partidos con ronda de la temporada, para armar el cuadro de eliminación.
 * Trae todos (también los de grupos); lib/cuadro.ts se queda con los que
 * son de eliminación.
 */
export function matchesWithRound(competitionId: number, season: number | null): Promise<MatchRow[]> {
  return safe("partidos-con-ronda", [], () =>
    selectMatches()
      .where(
        and(
          eq(matches.competitionId, competitionId),
          season ? eq(matches.season, season) : sql`TRUE`,
          sql`${matches.round} IS NOT NULL`,
        ),
      )
      .orderBy(asc(matches.kickoffAt))
      .limit(1000),
  );
}

export function competitionBySlug(slug: string) {
  return safe("liga-por-slug", undefined, async () => {
    const filas = await db.select().from(competitions).where(eq(competitions.slug, slug)).limit(1);
    return filas[0];
  });
}

export function listCompetitions() {
  return safe("lista-de-ligas", [] as Array<typeof competitions.$inferSelect>, () =>
    db.select().from(competitions).orderBy(asc(competitions.priority)),
  );
}

export type StandingView = {
  groupName: string;
  position: number;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  teamName: string;
  teamId: number;
  teamLogo: string | null;
  fetchedAt: Date;
  /** Zona de la tabla (copa, playoffs, descenso), si la liga la tiene cargada en lib/zonas.ts. */
  zonaColor?: string;
  zonaTexto?: string;
};

export function standingsOf(competitionId: number, season?: number | null): Promise<StandingView[]> {
  return safe("tabla", [], () => {
    const cond = season
      ? and(eq(standings.competitionId, competitionId), eq(standings.season, season))
      : eq(standings.competitionId, competitionId);

    return db
      .select({
        groupName: standings.groupName,
        position: standings.position,
        points: standings.points,
        played: standings.played,
        wins: standings.wins,
        draws: standings.draws,
        losses: standings.losses,
        goalsFor: standings.goalsFor,
        goalsAgainst: standings.goalsAgainst,
        teamName: teams.name,
        teamId: teams.id,
        teamLogo: teams.logoUrl,
        fetchedAt: standings.fetchedAt,
      })
      .from(standings)
      .innerJoin(teams, eq(teams.id, standings.teamId))
      .where(cond)
      .orderBy(asc(standings.groupName), asc(standings.position));
  });
}

/** Para la portada: la tabla de la competición más prioritaria que tenga datos. */
export function featuredStandings() {
  return safe("tabla-destacada", null, async () => {
    const filas = await db
      .selectDistinct({
        id: competitions.id,
        name: competitions.name,
        slug: competitions.slug,
        season: competitions.season,
        priority: competitions.priority,
      })
      .from(competitions)
      .innerJoin(standings, eq(standings.competitionId, competitions.id))
      .orderBy(asc(competitions.priority))
      .limit(1);

    const comp = filas[0];
    if (!comp) return null;
    // Con varias fases (Apertura, Clausura, anual) se muestra la misma que
    // abre por defecto la página de la liga, y solo su primer grupo.
    const todas = await standingsOf(comp.id, comp.season);
    const fase = fasePorDefecto(fasesDe(todas.map((r) => r.groupName)));
    const deLaFase = todas.filter((r) => separarFase(r.groupName).fase === fase);
    const primerGrupo = deLaFase[0]?.groupName;
    const tabla = deLaFase
      .filter((r) => r.groupName === primerGrupo)
      .slice(0, 6)
      .map((r) => {
        const { fase: f, grupo } = separarFase(r.groupName);
        return { ...r, groupName: traducirGrupo(grupo ? `${f} · ${grupo}` : f) };
      });
    return { competition: comp, rows: tabla };
  });
}

export type ResultadosBusqueda = {
  competitions: Array<{ slug: string; name: string; countryName: string | null }>;
  teams: Array<{ id: number; name: string; logoUrl: string | null; countryName: string | null }>;
  players: Array<{ playerId: number; name: string; position: string | null; teamId: number; teamName: string; teamLogo: string | null }>;
};

/** Pone a salir primero lo que empieza igual, después las palabras que empiezan igual. */
function relevancia(columna: Parameters<typeof like>[0], q: string) {
  const exacto = q;
  const empieza = `${q.replace(/[\\%_]/g, "\\$&")}%`;
  const palabra = `% ${q.replace(/[\\%_]/g, "\\$&")}%`;
  return sql`CASE WHEN ${columna} = ${exacto} THEN 0 WHEN ${columna} LIKE ${empieza} THEN 1 WHEN ${columna} LIKE ${palabra} THEN 2 ELSE 3 END`;
}

/**
 * Busca entre lo que ya está cargado: competiciones, equipos y jugadores.
 * Entiende los países en castellano ("Brasil") y no distingue tildes ni
 * mayúsculas. Lo más parecido al texto sale primero.
 */
export function searchAll(q: string, limite = { competiciones: 10, equipos: 24, jugadores: 24 }) {
  const vacio: ResultadosBusqueda = { competitions: [], teams: [], players: [] };
  return safe("busqueda", vacio, async () => {
    const limpio = q.trim();
    if (!limpio) return vacio;
    const term = `%${limpio.replace(/[\\%_]/g, "\\$&")}%`;
    const paises = paisesQueCoinciden(limpio);
    const porPais = (col: typeof teams.countryName | typeof competitions.countryName) => (paises.length ? [inArray(col, paises)] : []);
    const desde = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);

    const [comps, equipos, jugadores] = await Promise.all([
      db
        .select({ slug: competitions.slug, name: competitions.name, countryName: competitions.countryName })
        .from(competitions)
        .where(or(like(competitions.name, term), like(competitions.countryName, term), ...porPais(competitions.countryName)))
        .orderBy(relevancia(competitions.name, limpio), asc(competitions.priority))
        .limit(limite.competiciones),
      db
        .select({ id: teams.id, name: teams.name, logoUrl: teams.logoUrl, countryName: teams.countryName })
        .from(teams)
        .where(or(like(teams.name, term), ...porPais(teams.countryName)))
        .orderBy(relevancia(teams.name, limpio), asc(teams.name))
        .limit(limite.equipos),
      db
        .select({
          playerId: teamPlayers.playerId,
          name: teamPlayers.name,
          position: teamPlayers.position,
          teamId: teams.id,
          teamName: teams.name,
          teamLogo: teams.logoUrl,
        })
        .from(teamPlayers)
        .innerJoin(teams, eq(teams.id, teamPlayers.teamId))
        .where(and(like(teamPlayers.name, term), gt(teamPlayers.lastSeenAt, desde)))
        .orderBy(relevancia(teamPlayers.name, limpio), desc(teamPlayers.titularidades))
        .limit(limite.jugadores * 2),
    ]);

    const vistos = new Set<number>();
    const unicos = jugadores.filter((j) => (vistos.has(j.playerId) ? false : (vistos.add(j.playerId), true))).slice(0, limite.jugadores);
    return { competitions: comps, teams: equipos, players: unicos };
  });
}

/** Cuándo se actualizaron los datos por última vez, para mostrarlo en la página. */
export function lastSync() {
  return safe("ultima-sincronizacion", null, async () => {
    const filas = await db
      .select({ task: syncRuns.task, startedAt: syncRuns.startedAt, ok: syncRuns.ok })
      .from(syncRuns)
      .where(eq(syncRuns.ok, true))
      .orderBy(desc(syncRuns.startedAt))
      .limit(1);
    return filas[0] ?? null;
  });
}

// ---------------------------------------------------------------------------
// Equipos
// ---------------------------------------------------------------------------

export function teamById(id: number) {
  return safe("equipo", undefined, async () => {
    const filas = await db.select().from(teams).where(eq(teams.id, id)).limit(1);
    return filas[0];
  });
}

/** Equipos que ya tienen algún partido o fila de tabla cargada. */
export function listTeams(limit = 300) {
  return safe("lista-de-equipos", [] as Array<{ id: number; name: string; logoUrl: string | null; partidos: number }>, () =>
    db
      .select({
        id: teams.id,
        name: teams.name,
        logoUrl: teams.logoUrl,
        partidos: sql<number>`(
          SELECT COUNT(*) FROM matches m
          WHERE m.home_team_id = ${teams.id} OR m.away_team_id = ${teams.id}
        )`,
      })
      .from(teams)
      .orderBy(desc(sql`partidos`), asc(teams.name))
      .limit(limit),
  );
}

export function teamMatches(id: number, limit = 30): Promise<MatchRow[]> {
  return safe("partidos-de-equipo", [], () =>
    selectMatches()
      .where(or(eq(matches.homeTeamId, id), eq(matches.awayTeamId, id)))
      .orderBy(desc(matches.kickoffAt))
      .limit(limit),
  );
}

/** Próximos partidos de un equipo (y el que esté jugando). */
export function teamUpcoming(id: number, limit = 10): Promise<MatchRow[]> {
  return safe("proximos-de-equipo", [], () =>
    selectMatches()
      .where(
        and(
          or(eq(matches.homeTeamId, id), eq(matches.awayTeamId, id)),
          gte(matches.kickoffAt, new Date(Date.now() - 3 * 60 * 60 * 1000)),
          inArray(matches.status, ["scheduled", "unknown", "live", "postponed"]),
        ),
      )
      .orderBy(asc(matches.kickoffAt))
      .limit(limit),
  );
}

/** Últimos resultados de un equipo. */
export function teamFinished(id: number, limit = 15): Promise<MatchRow[]> {
  return safe("resultados-de-equipo", [], () =>
    selectMatches()
      .where(and(or(eq(matches.homeTeamId, id), eq(matches.awayTeamId, id)), eq(matches.status, "finished")))
      .orderBy(desc(matches.kickoffAt))
      .limit(limit),
  );
}

/** En qué tablas aparece el equipo y en qué puesto. */
export function teamStandings(id: number) {
  return safe("posiciones-de-equipo", [] as Array<{
    competitionName: string;
    competitionSlug: string;
    groupName: string;
    position: number;
    points: number;
    played: number;
    wins: number;
    draws: number;
    losses: number;
    goalsFor: number;
    goalsAgainst: number;
  }>, () =>
    db
      .select({
        competitionName: competitions.name,
        competitionSlug: competitions.slug,
        groupName: standings.groupName,
        position: standings.position,
        points: standings.points,
        played: standings.played,
        wins: standings.wins,
        draws: standings.draws,
        losses: standings.losses,
        goalsFor: standings.goalsFor,
        goalsAgainst: standings.goalsAgainst,
      })
      .from(standings)
      .innerJoin(competitions, eq(competitions.id, standings.competitionId))
      // Solo la temporada actual de cada competición: antes se mezclaban tablas viejas.
      .where(and(eq(standings.teamId, id), sql`(${competitions.season} IS NULL OR ${standings.season} = ${competitions.season})`))
      .orderBy(asc(competitions.priority))
      .then((filas) => {
        // La API a veces manda la misma tabla con dos nombres («Primera Division 2026»
        // y «Primera División»): si los números son idénticos, se muestra una sola vez.
        const vistas = new Set<string>();
        return filas.filter((f) => {
          const clave = [f.competitionSlug, f.position, f.points, f.played, f.wins, f.draws, f.losses, f.goalsFor, f.goalsAgainst].join("|");
          if (vistas.has(clave)) return false;
          vistas.add(clave);
          return true;
        });
      }),
  );
}

// ---------------------------------------------------------------------------
// Estadísticas
// ---------------------------------------------------------------------------

/**
 * Goleadores. La API no tiene un endpoint de goleadores, así que se arman
 * sumando los goles de los eventos de cada partido ya sincronizado.
 */
export type FilaJugador = { playerName: string; total: number; equipo: string | null; equipoId: number | null; escudo: string | null };

/**
 * Goleadores o asistidores, de los eventos ya cargados. Con `competitionId`,
 * solo los de esa competición (y de su temporada actual, si se pasa).
 * Los goles en contra no cuentan; los penales convertidos sí.
 */
function rankingJugadores(tipo: "goles" | "asistencias", limit: number, competitionId?: number, season?: number | null) {
  const columna = tipo === "goles" ? sql`e.player_name` : sql`e.assist_name`;
  const filtroComp = competitionId ? sql`AND m.competition_id = ${competitionId}` : sql``;
  // Sin competición, cada liga cuenta solo su temporada actual: si no, se
  // sumaban los goles de todas las temporadas cargadas.
  const filtroTemp = competitionId
    ? season ? sql`AND m.season = ${season}` : sql``
    : sql`AND (c.season IS NULL OR m.season IS NULL OR m.season = c.season)`;
  return safe(`ranking-${tipo}`, [] as FilaJugador[], async () => {
    // Se agrupa por nombre y equipo: la API abrevia los nombres («C. Gonzalez»)
    // y agrupando solo por nombre se juntaban jugadores distintos de otros clubes.
    const res = await db.execute(sql`
      SELECT ${columna} AS playerName, COUNT(*) AS total, e.team_id AS equipoId
      FROM match_events e
        JOIN matches m ON m.id = e.match_id
        JOIN competitions c ON c.id = m.competition_id
      WHERE e.kind IN ('goal', 'penalty') AND ${columna} IS NOT NULL AND ${columna} <> ''
        ${filtroComp} ${filtroTemp}
      GROUP BY ${columna}, e.team_id
      ORDER BY total DESC, playerName ASC
      LIMIT ${limit}`);
    const filas = (res as unknown as Array<Array<{ playerName: string; total: number; equipoId: string | null }>>)[0] ?? [];
    const ids = [...new Set(filas.map((f) => Number(f.equipoId)).filter((n) => Number.isFinite(n) && n > 0))];
    const equipos = ids.length
      ? await db.select({ id: teams.id, name: teams.name, logoUrl: teams.logoUrl }).from(teams).where(inArray(teams.id, ids))
      : [];
    const porId = new Map(equipos.map((t) => [t.id, t]));
    return filas.map((f) => {
      const t = porId.get(Number(f.equipoId));
      return { playerName: f.playerName, total: Number(f.total), equipo: t?.name ?? null, equipoId: t?.id ?? null, escudo: t?.logoUrl ?? null };
    });
  });
}

export const topScorers = (limit = 20, competitionId?: number, season?: number | null) =>
  rankingJugadores("goles", limit, competitionId, season);
export const topAssists = (limit = 20, competitionId?: number, season?: number | null) =>
  rankingJugadores("asistencias", limit, competitionId, season);

/** Cuántos partidos terminados de una competición tienen sus eventos cargados. */
export function coberturaEventos(competitionId: number, season?: number | null) {
  return safe("cobertura-eventos", { terminados: 0, conEventos: 0 }, async () => {
    const res = await db.execute(sql`
      SELECT COUNT(*) AS terminados, SUM(d.events_synced_at IS NOT NULL) AS conEventos
      FROM matches m LEFT JOIN match_details d ON d.match_id = m.id
      WHERE m.competition_id = ${competitionId} AND m.status = 'finished'
        ${season ? sql`AND m.season = ${season}` : sql``}`);
    const f = (res as unknown as Array<Array<{ terminados: number; conEventos: number | null }>>)[0]?.[0];
    return { terminados: Number(f?.terminados ?? 0), conEventos: Number(f?.conEventos ?? 0) };
  });
}

/** Tarjetas por jugador en una competición. */
export function topTarjetas(competitionId: number, season: number | null, limit = 10) {
  return safe("tarjetas", [] as Array<{ playerName: string; amarillas: number; rojas: number }>, async () => {
    const res = await db.execute(sql`
      SELECT e.player_name AS playerName,
             SUM(e.kind = 'yellow card') AS amarillas, SUM(e.kind = 'red card') AS rojas
      FROM match_events e JOIN matches m ON m.id = e.match_id
      WHERE e.kind IN ('yellow card', 'red card') AND e.player_name IS NOT NULL
        AND m.competition_id = ${competitionId} ${season ? sql`AND m.season = ${season}` : sql``}
      GROUP BY e.player_name
      ORDER BY rojas DESC, amarillas DESC, playerName ASC
      LIMIT ${limit}`);
    return ((res as unknown as Array<Array<{ playerName: string; amarillas: number; rojas: number }>>)[0] ?? []).map((f) => ({
      playerName: f.playerName,
      amarillas: Number(f.amarillas),
      rojas: Number(f.rojas),
    }));
  });
}

/** Mejores ataques y defensas, calculados de las tablas ya cargadas. */
export type FilaEquipoRanking = {
  teamId: number;
  teamName: string;
  teamLogo: string | null;
  competitionName: string;
  goalsFor: number;
  goalsAgainst: number;
  played: number;
};

/**
 * Mejores ataques y defensas, de las tablas ya cargadas. Con `competitionId`,
 * solo esa competición. Si una liga tiene varias tablas (Apertura, Clausura,
 * anual), de cada equipo se toma la fila con más partidos jugados.
 */
export function teamRankings(limit = 10, competitionId?: number, season?: number | null) {
  return safe("ranking-de-equipos", { ataque: [], defensa: [] } as { ataque: FilaEquipoRanking[]; defensa: FilaEquipoRanking[] }, async () => {
    const condiciones = [gte(standings.played, 1)];
    if (competitionId) condiciones.push(eq(standings.competitionId, competitionId));
    if (competitionId && season) condiciones.push(eq(standings.season, season));
    const filas = await db
      .select({
        teamId: teams.id,
        teamName: teams.name,
        teamLogo: teams.logoUrl,
        competitionId: competitions.id,
        competitionName: competitions.name,
        goalsFor: standings.goalsFor,
        goalsAgainst: standings.goalsAgainst,
        played: standings.played,
      })
      .from(standings)
      .innerJoin(teams, eq(teams.id, standings.teamId))
      .innerJoin(competitions, eq(competitions.id, standings.competitionId))
      .where(and(...condiciones));

    const mejor = new Map<string, FilaEquipoRanking>();
    for (const f of filas) {
      const k = `${f.competitionId}-${f.teamId}`;
      const previo = mejor.get(k);
      if (!previo || f.played > previo.played) mejor.set(k, f);
    }
    const lista = [...mejor.values()];
    return {
      ataque: [...lista].sort((a, b) => b.goalsFor - a.goalsFor || a.played - b.played).slice(0, limit),
      defensa: [...lista].sort((a, b) => a.goalsAgainst - b.goalsAgainst || b.played - a.played).slice(0, limit),
    };
  });
}

/** Cuántos días de calendario ya se trajeron, para informarlo en la página. */
export function coberturaFechas() {
  return safe("cobertura", null as { dias: number; desde: string; hasta: string } | null, async () => {
    const filas = await db
      .select({
        dias: sql<number>`COUNT(*)`,
        desde: sql<string>`MIN(day)`,
        hasta: sql<string>`MAX(day)`,
      })
      .from(dateSyncs);
    const f = filas[0];
    if (!f || Number(f.dias) === 0) return null;
    return { dias: Number(f.dias), desde: f.desde, hasta: f.hasta };
  });
}

// ---------------------------------------------------------------------------
// Detalle de partido
// ---------------------------------------------------------------------------

export function matchById(id: number): Promise<MatchRow | undefined> {
  return safe("partido", undefined, async () => {
    const filas = await selectMatches().where(eq(matches.id, id)).limit(1);
    return filas[0];
  });
}

export function eventsOfMatch(id: number) {
  return safe("eventos", [] as Array<{
    minute: number | null;
    kind: string;
    detail: string | null;
    playerName: string | null;
    assistName: string | null;
    teamId: number | null;
  }>, async () =>
    (await db
      .select({
        minute: matchEvents.minute,
        kind: matchEvents.kind,
        detail: matchEvents.detail,
        playerName: matchEvents.playerName,
        assistName: matchEvents.assistName,
        teamId: matchEvents.teamId,
      })
      .from(matchEvents)
      .where(eq(matchEvents.matchId, id))
      .orderBy(asc(matchEvents.minute))).sort((a, b) => ordenMinuto(a.minute) - ordenMinuto(b.minute)),
  );
}

/**
 * Equipos de una competición, con lo que ya está guardado: los que figuran
 * en su tabla de posiciones y los que jugaron algún partido suyo.
 * No consulta la API.
 */
export function teamsOfCompetition(competitionId: number) {
  return safe("equipos-de-liga", [] as Array<{
    id: number;
    name: string;
    logoUrl: string | null;
    position: number | null;
    groupName: string | null;
  }>, async () => {
    const deTabla = await db
      .select({
        id: teams.id,
        name: teams.name,
        logoUrl: teams.logoUrl,
        position: standings.position,
        groupName: standings.groupName,
      })
      .from(standings)
      .innerJoin(teams, eq(teams.id, standings.teamId))
      .where(eq(standings.competitionId, competitionId))
      .orderBy(asc(standings.groupName), asc(standings.position));

    // Una liga puede tener varias tablas (Apertura, Clausura, anual): cada
    // equipo va una sola vez.
    const unicos = new Map<number, (typeof deTabla)[number]>();
    for (const t of deTabla) if (!unicos.has(t.id)) unicos.set(t.id, t);
    const yaEstan = new Set(unicos.keys());

    // Equipos que jugaron en la competición pero todavía no figuran en su tabla
    // (copas sin tabla, grupos que aún no empezaron).
    const dePartidos = await db
      .selectDistinct({ id: teams.id, name: teams.name, logoUrl: teams.logoUrl })
      .from(matches)
      .innerJoin(
        teams,
        or(eq(teams.id, matches.homeTeamId), eq(teams.id, matches.awayTeamId)),
      )
      .where(eq(matches.competitionId, competitionId))
      .orderBy(asc(teams.name));

    const extra = dePartidos
      .filter((t) => !yaEstan.has(t.id))
      .map((t) => ({ ...t, position: null, groupName: null }));

    return [...unicos.values(), ...extra].sort((a, b) => a.name.localeCompare(b.name, "es"));
  });
}

/** Cuántos equipos tiene cargada cada competición. */
export function teamCountByCompetition() {
  return safe("equipos-por-liga", [] as Array<{ slug: string; name: string; equipos: number }>, () =>
    db
      .select({
        slug: competitions.slug,
        name: competitions.name,
        equipos: sql<number>`(SELECT COUNT(*) FROM standings s WHERE s.competition_id = ${competitions.id})`,
      })
      .from(competitions)
      .orderBy(asc(competitions.priority)),
  );
}

/** Estadio del club, como lo informó la API en su último partido de local. */
export function teamVenue(teamId: number) {
  return safe("estadio", undefined, async () => {
    const filas = await db.select().from(teamVenues).where(eq(teamVenues.teamId, teamId)).limit(1);
    return filas[0];
  });
}

export type JugadorPlantel = {
  playerId: number;
  name: string;
  number: number | null;
  position: string | null;
  convocatorias: number;
  titularidades: number;
  lastSeenAt: Date;
};

/** Jugadores que estuvieron en las formaciones del club en los últimos 120 días. */
export function teamSquad(teamId: number) {
  return safe("plantel", [] as JugadorPlantel[], () =>
    db
      .select({
        playerId: teamPlayers.playerId,
        name: teamPlayers.name,
        number: teamPlayers.number,
        position: teamPlayers.position,
        convocatorias: teamPlayers.convocatorias,
        titularidades: teamPlayers.titularidades,
        lastSeenAt: teamPlayers.lastSeenAt,
      })
      .from(teamPlayers)
      .where(and(eq(teamPlayers.teamId, teamId), gt(teamPlayers.lastSeenAt, new Date(Date.now() - 120 * 24 * 60 * 60 * 1000))))
      .orderBy(desc(teamPlayers.titularidades), desc(teamPlayers.convocatorias))
      .then((filas) => filas.map((f) => ({ ...f, name: arreglarTexto(f.name) }))),
  );
}

/** Goles y asistencias de los jugadores de un club, en todas las competiciones cargadas. */
export function teamScorers(teamId: number, limit = 10) {
  return safe("goleadores-del-club", [] as Array<{ playerName: string; goles: number }>, async () => {
    const res = await db.execute(sql`
      SELECT player_name AS playerName, COUNT(*) AS goles
      FROM match_events
      WHERE team_id = ${teamId} AND kind IN ('goal', 'penalty') AND player_name IS NOT NULL
      GROUP BY player_name ORDER BY goles DESC, playerName ASC LIMIT ${limit}`);
    return ((res as unknown as Array<Array<{ playerName: string; goles: number }>>)[0] ?? []).map((f) => ({
      playerName: f.playerName,
      goles: Number(f.goles),
    }));
  });
}

export type FilaCenso = { teamId: number; name: string; logoUrl: string | null; hinchas: number };

/** El censo: cuántos usuarios eligieron cada equipo. Solo números, nunca quiénes. */
export function censoDeHinchas(limit = 100) {
  return safe("censo", { filas: [] as FilaCenso[], total: 0, sinEquipo: 0 }, async () => {
    const filas = await db
      .select({ teamId: teams.id, name: teams.name, logoUrl: teams.logoUrl, hinchas: sql<number>`COUNT(*)` })
      .from(users)
      .innerJoin(teams, eq(teams.id, users.favoriteTeamId))
      .groupBy(teams.id, teams.name, teams.logoUrl)
      .orderBy(desc(sql`COUNT(*)`), asc(teams.name))
      .limit(limit);
    const tot = await db
      .select({
        total: sql<number>`SUM(${users.favoriteTeamId} IS NOT NULL)`,
        sinEquipo: sql<number>`SUM(${users.favoriteTeamId} = 0)`,
      })
      .from(users);
    return {
      filas: filas.map((f) => ({ ...f, hinchas: Number(f.hinchas) })),
      total: Number(tot[0]?.total ?? 0),
      sinEquipo: Number(tot[0]?.sinEquipo ?? 0),
    };
  });
}

/** Hinchas de un club, para su perfil. */
export function hinchasDe(teamId: number) {
  return safe("hinchas", 0, async () => {
    const f = await db.select({ n: sql<number>`COUNT(*)` }).from(users).where(eq(users.favoriteTeamId, teamId));
    return Number(f[0]?.n ?? 0);
  });
}

/**
 * Equipos para elegir en el registro, agrupados por competición: los de las
 * tablas cargadas (sin repetir) y, para las copas sin tabla, los que jugaron.
 * Cada equipo aparece en su primera competición según la prioridad del sitio.
 */
export function equiposParaElegir() {
  return safe("equipos-para-elegir", [] as Array<{ competicion: string; equipos: Array<{ id: number; name: string }> }>, async () => {
    const res = await db.execute(sql`
      SELECT c.name AS competicion, c.priority, t.id, t.name
      FROM competitions c
        JOIN (
          SELECT competition_id, team_id FROM standings
          UNION SELECT competition_id, home_team_id FROM matches
          UNION SELECT competition_id, away_team_id FROM matches
        ) x ON x.competition_id = c.id
        JOIN teams t ON t.id = x.team_id
      WHERE t.kind IS NULL OR t.kind = 'club'
      ORDER BY c.priority, t.name`);
    const filas = (res as unknown as Array<Array<{ competicion: string; id: number; name: string }>>)[0] ?? [];
    const vistos = new Set<number>();
    const grupos = new Map<string, Array<{ id: number; name: string }>>();
    for (const f of filas) {
      if (vistos.has(f.id)) continue;
      vistos.add(f.id);
      grupos.set(f.competicion, [...(grupos.get(f.competicion) ?? []), { id: f.id, name: f.name }]);
    }
    return [...grupos.entries()].map(([competicion, equipos]) => ({ competicion, equipos }));
  });
}

/** Fundación e inauguración del estadio, de Wikidata (si se encontró el club con seguridad). */
export function teamWiki(teamId: number) {
  return safe("wikidata", undefined, async () => {
    const filas = await db.select().from(teamWikidata).where(eq(teamWikidata.teamId, teamId)).limit(1);
    return filas[0]?.qid ? filas[0] : undefined;
  });
}

export type JugadorFormacion = { id: number | null; nombre: string; numero: number | null; puesto: string | null };
export type FormacionEquipo = {
  teamId: number;
  formation: string | null;
  titulares: JugadorFormacion[][];
  suplentes: JugadorFormacion[];
};

/** Formaciones de un partido (una por equipo), si la API ya las publicó. */
export function lineupsOfMatch(matchId: number) {
  return safe("formaciones", [] as FormacionEquipo[], async () => {
    const filas = await db.select().from(matchLineups).where(eq(matchLineups.matchId, matchId));
    // Si la corrección de la base (migración 0037) todavía no corrió, las
    // formaciones de un partido invertido se dan vuelta acá.
    let cambiar: Map<number, number> | null = null;
    if (PARTIDOS_INVERTIDOS.has(matchId)) {
      const [m] = await db.select({ home: matches.homeTeamId, away: matches.awayTeamId, pen: matches.penalties }).from(matches).where(eq(matches.id, matchId));
      if (m && m.pen === "2-4") cambiar = new Map([[m.home, m.away], [m.away, m.home]]);
    }
    return filas.map((f) => ({
      teamId: cambiar?.get(f.teamId) ?? f.teamId,
      formation: f.formation,
      titulares: arreglarTextos(JSON.parse(f.titulares) as JugadorFormacion[][]),
      suplentes: arreglarTextos(JSON.parse(f.suplentes) as JugadorFormacion[]),
    }));
  });
}

/** Estadísticas del partido por equipo: { teamId: [{ n, v }] }. */
export function statsOfMatch(id: number) {
  return safe("estadisticas-partido", new Map<number, Array<{ n: string; v: number }>>(), async () => {
    const filas = await db.select().from(matchStats).where(eq(matchStats.matchId, id));
    const m = new Map<number, Array<{ n: string; v: number }>>();
    for (const f of filas) {
      try {
        m.set(f.teamId, JSON.parse(f.stats));
      } catch {
        /* fila dañada: se ignora */
      }
    }
    return m;
  });
}

export type PartidoPrevio = {
  id: number;
  fecha: Date;
  competicion: string | null;
  localId: number;
  local: string;
  localLogo: string | null;
  visitanteId: number;
  visitante: string;
  visitanteLogo: string | null;
  gl: number;
  gv: number;
  /** El partido está en nuestra base: se puede enlazar. */
  enBase: boolean;
};

/**
 * Historial entre dos equipos, del más nuevo al más viejo: el de la API si
 * ya se trajo, sumado a los partidos terminados entre ellos que tenemos en
 * la base. Sin repetir y sin el partido que se está mirando.
 */
export function historialEntre(a: number, b: number, excluir: number, limite = 10) {
  return safe("historial", [] as PartidoPrevio[], async () => {
    const [low, high] = a < b ? [a, b] : [b, a];
    const deApi = await db
      .select({ data: headToHead.data })
      .from(headToHead)
      .where(and(eq(headToHead.teamLow, low), eq(headToHead.teamHigh, high)))
      .limit(1);

    const propios = await selectMatches()
      .where(
        and(
          eq(matches.status, "finished"),
          or(
            and(eq(matches.homeTeamId, a), eq(matches.awayTeamId, b)),
            and(eq(matches.homeTeamId, b), eq(matches.awayTeamId, a)),
          ),
        ),
      )
      .orderBy(desc(matches.kickoffAt))
      .limit(20);

    const porId = new Map<number, PartidoPrevio>();
    for (const m of propios) {
      if (m.homeGoals === null || m.awayGoals === null) continue;
      porId.set(m.id, {
        id: m.id,
        fecha: m.kickoffAt,
        competicion: m.competitionName,
        localId: m.homeTeamId,
        local: m.homeName,
        localLogo: m.homeLogo,
        visitanteId: m.awayTeamId,
        visitante: m.awayName,
        visitanteLogo: m.awayLogo,
        gl: m.homeGoals,
        gv: m.awayGoals,
        enBase: true,
      });
    }
    if (deApi[0]) {
      try {
        const lista = JSON.parse(deApi[0].data) as Array<Omit<PartidoPrevio, "fecha" | "enBase"> & { fecha: string }>;
        for (const x of lista) {
          if (!porId.has(x.id)) porId.set(x.id, { ...x, fecha: new Date(x.fecha), enBase: false });
        }
      } catch {
        /* dato dañado: queda solo lo propio */
      }
    }
    porId.delete(excluir);
    // Los de la API que también están en la base se pueden enlazar.
    const sinMarcar = [...porId.values()].filter((p) => !p.enBase).map((p) => p.id);
    if (sinMarcar.length) {
      const existen = await db.select({ id: matches.id }).from(matches).where(inArray(matches.id, sinMarcar));
      for (const e of existen) {
        const p = porId.get(e.id);
        if (p) p.enBase = true;
      }
    }
    return [...porId.values()].sort((x, y) => y.fecha.getTime() - x.fecha.getTime()).slice(0, limite);
  });
}

/** Competiciones de selecciones: si un equipo jugó en alguna, es una selección. */
const COMPETICIONES_DE_SELECCIONES = ["mundial", "eurocopa", "copa-america", "nations-league", "repechaje-mundial"];

/**
 * ¿Es una selección? La API no siempre lo marca (`kind`), así que también
 * cuenta haber jugado un Mundial, una Eurocopa, una Copa América o la Nations League.
 */
export function esSeleccion(teamId: number, kind: string | null) {
  if (kind === "national") return Promise.resolve(true);
  return safe("es-seleccion", false, async () => {
    const filas = await db
      .select({ id: matches.id })
      .from(matches)
      .innerJoin(competitions, eq(competitions.id, matches.competitionId))
      .where(and(or(eq(matches.homeTeamId, teamId), eq(matches.awayTeamId, teamId)), inArray(competitions.slug, COMPETICIONES_DE_SELECCIONES)))
      .limit(1);
    return filas.length > 0;
  });
}

/** Confederación de una selección, por las competiciones que jugó. */
export function confederacionDe(teamId: number) {
  return safe("confederacion", null as string | null, async () => {
    const filas = await db
      .selectDistinct({ slug: competitions.slug })
      .from(matches)
      .innerJoin(competitions, eq(competitions.id, matches.competitionId))
      .where(and(or(eq(matches.homeTeamId, teamId), eq(matches.awayTeamId, teamId)), inArray(competitions.slug, ["copa-america", "eurocopa", "nations-league"])));
    const s = new Set(filas.map((f) => f.slug));
    if (s.has("eurocopa") || s.has("nations-league")) return "UEFA";
    if (s.has("copa-america")) return "Conmebol";
    return null;
  });
}

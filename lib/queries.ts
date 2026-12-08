import { and, asc, desc, eq, gte, inArray, isNotNull, like, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db } from "@/lib/db";
import { competitions, dateSyncs, matchEvents, matches, standings, syncRuns, teams } from "@/lib/db/schema";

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
      penalties: matches.penalties,
      competitionId: matches.competitionId,
      competitionName: competitions.name,
      competitionSlug: competitions.slug,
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
      .where(eq(matches.status, "live"))
      .orderBy(asc(competitions.priority), asc(matches.kickoffAt))
      .limit(limit),
  );
}

export function finishedMatches(limit = 60): Promise<MatchRow[]> {
  return safe("finalizados", [], () =>
    selectMatches().where(eq(matches.status, "finished")).orderBy(desc(matches.kickoffAt)).limit(limit),
  );
}

export function upcomingMatches(limit = 60): Promise<MatchRow[]> {
  return safe("proximos", [], () =>
    selectMatches()
      .where(and(gte(matches.kickoffAt, new Date()), inArray(matches.status, ["scheduled", "unknown"])))
      .orderBy(asc(matches.kickoffAt))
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
    const tabla = (await standingsOf(comp.id, comp.season)).slice(0, 6);
    return { competition: comp, rows: tabla };
  });
}

export function searchAll(q: string) {
  return safe("busqueda", { competitions: [], teams: [] }, async () => {
    const term = `%${q}%`;
    const [comps, equipos] = await Promise.all([
      db
        .select({ slug: competitions.slug, name: competitions.name, countryName: competitions.countryName })
        .from(competitions)
        .where(or(like(competitions.name, term), like(competitions.countryName, term)))
        .limit(10),
      db
        .select({ id: teams.id, name: teams.name, countryName: teams.countryName })
        .from(teams)
        .where(like(teams.name, term))
        .limit(20),
    ]);
    return { competitions: comps, teams: equipos };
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
      .where(eq(standings.teamId, id))
      .orderBy(asc(competitions.priority)),
  );
}

// ---------------------------------------------------------------------------
// Estadísticas
// ---------------------------------------------------------------------------

/**
 * Goleadores. La API no tiene un endpoint de goleadores, así que se arman
 * sumando los goles de los eventos de cada partido ya sincronizado.
 */
export function topScorers(limit = 20) {
  return safe("goleadores", [] as Array<{ playerName: string; goles: number; equipos: string | null }>, () =>
    db
      .select({
        playerName: sql<string>`player_name`,
        goles: sql<number>`COUNT(*)`,
        equipos: sql<string | null>`GROUP_CONCAT(DISTINCT (SELECT name FROM teams WHERE teams.id = match_events.team_id))`,
      })
      .from(matchEvents)
      .where(and(eq(matchEvents.kind, "goal"), isNotNull(matchEvents.playerName)))
      .groupBy(sql`player_name`)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(limit),
  );
}

export function topAssists(limit = 20) {
  return safe("asistentes", [] as Array<{ playerName: string; asistencias: number }>, () =>
    db
      .select({
        playerName: sql<string>`assist_name`,
        asistencias: sql<number>`COUNT(*)`,
      })
      .from(matchEvents)
      .where(and(eq(matchEvents.kind, "goal"), isNotNull(matchEvents.assistName)))
      .groupBy(sql`assist_name`)
      .orderBy(desc(sql`COUNT(*)`))
      .limit(limit),
  );
}

/** Mejores ataques y defensas, calculados de las tablas ya cargadas. */
export function teamRankings(limit = 10) {
  return safe("ranking-de-equipos", { ataque: [], defensa: [] } as {
    ataque: Array<{ teamName: string; teamLogo: string | null; competitionName: string; goalsFor: number; played: number }>;
    defensa: Array<{ teamName: string; teamLogo: string | null; competitionName: string; goalsAgainst: number; played: number }>;
  }, async () => {
    const base = () =>
      db
        .select({
          teamName: teams.name,
          teamLogo: teams.logoUrl,
          competitionName: competitions.name,
          goalsFor: standings.goalsFor,
          goalsAgainst: standings.goalsAgainst,
          played: standings.played,
        })
        .from(standings)
        .innerJoin(teams, eq(teams.id, standings.teamId))
        .innerJoin(competitions, eq(competitions.id, standings.competitionId))
        .where(gte(standings.played, 1));

    const [ataque, defensa] = await Promise.all([
      base().orderBy(desc(standings.goalsFor)).limit(limit),
      base().orderBy(asc(standings.goalsAgainst)).limit(limit),
    ]);
    return { ataque, defensa };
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
  }>, () =>
    db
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
      .orderBy(asc(matchEvents.minute)),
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

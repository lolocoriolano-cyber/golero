import { and, asc, desc, eq, gte, inArray, like, lt, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/mysql-core";
import { db } from "@/lib/db";
import { competitions, matches, standings, syncRuns, teams } from "@/lib/db/schema";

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

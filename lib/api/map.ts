/**
 * Traduce lo que devuelve la API a nuestras filas.
 * Regla: si un dato no se entiende, queda nulo y se guarda el texto original.
 * Nunca se completa por nuestra cuenta.
 */

export type ApiMatch = {
  id: number;
  round?: string | null;
  date?: string | null;
  country?: { code?: string | null; name?: string | null } | null;
  homeTeam?: ApiTeam | null;
  awayTeam?: ApiTeam | null;
  league?: { id?: number; season?: number; name?: string; logo?: string | null } | null;
  state?: {
    description?: string | null;
    clock?: number | string | null;
    score?: { current?: string | null; penalties?: string | null } | null;
  } | null;
};

export type ApiTeam = { id?: number; name?: string; logo?: string | null; type?: string | null };

export type MatchStatus = "scheduled" | "live" | "finished" | "postponed" | "unknown";

const num = (v: unknown): number | null => {
  const n = typeof v === "string" ? Number(v.replace(/[^\d-]/g, "")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

const str = (v: unknown, max: number): string | null =>
  typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null;

/** La API no publica la lista de estados, así que se agrupan por palabra y lo demás queda "unknown". */
export function mapStatus(description: unknown, clock: unknown): MatchStatus {
  const d = typeof description === "string" ? description.toLowerCase().trim() : "";
  if (!d) return num(clock) ? "live" : "unknown";

  if (/(postpon|cancel|aband|suspend|awarded|walkover)/.test(d)) return "postponed";
  if (/(finish|ended|full.?time|after extra|after pen|aet|^ft$|^aet$)/.test(d)) return "finished";
  if (/(not started|scheduled|upcoming|^ns$|^tbd$|to be)/.test(d)) return "scheduled";
  if (/(half|^1h$|^2h$|^ht$|^et$|extra time|penalt|in progress|live|break|interrupt)/.test(d)) return "live";

  return num(clock) ? "live" : "unknown";
}

/** "2 - 1" -> [2, 1]. Cualquier otra forma devuelve nulos. */
export function parseScore(current: unknown): [number | null, number | null] {
  if (typeof current !== "string") return [null, null];
  const m = current.match(/^\s*(\d{1,3})\s*[-–:]\s*(\d{1,3})\s*$/);
  if (!m) return [null, null];
  return [Number(m[1]), Number(m[2])];
}

export function mapTeam(t: ApiTeam | null | undefined, countryName?: string | null) {
  if (!t || typeof t.id !== "number") return null;
  return {
    id: t.id,
    name: str(t.name, 120) ?? `Equipo ${t.id}`,
    logoUrl: str(t.logo, 400),
    kind: str(t.type, 40),
    countryName: str(countryName, 80),
  };
}

export function mapMatch(m: ApiMatch, fetchedAt: Date) {
  if (typeof m.id !== "number") return null;
  const competitionId = m.league?.id;
  if (typeof competitionId !== "number") return null;

  const kickoff = m.date ? new Date(m.date) : null;
  if (!kickoff || Number.isNaN(kickoff.getTime())) return null;

  const home = mapTeam(m.homeTeam, m.country?.name);
  const away = mapTeam(m.awayTeam, m.country?.name);
  if (!home || !away) return null;

  const [homeGoals, awayGoals] = parseScore(m.state?.score?.current);
  const status = mapStatus(m.state?.description, m.state?.clock);

  return {
    match: {
      id: m.id,
      competitionId,
      season: num(m.league?.season),
      round: str(m.round, 120),
      kickoffAt: kickoff,
      homeTeamId: home.id,
      awayTeamId: away.id,
      status,
      statusText: str(m.state?.description, 80),
      clock: status === "live" ? num(m.state?.clock) : null,
      homeGoals,
      awayGoals,
      penalties: str(m.state?.score?.penalties, 40),
      fetchedAt,
    },
    teams: [home, away],
  };
}

export type ApiStandingRow = {
  position?: number;
  points?: number;
  team?: ApiTeam | null;
  total?: ApiRecord | null;
};

type ApiRecord = {
  games?: number;
  wins?: number;
  draws?: number;
  loses?: number;
  scoredGoals?: number;
  receivedGoals?: number;
};

export function mapStandingRow(
  r: ApiStandingRow,
  competitionId: number,
  season: number,
  groupName: string,
  fetchedAt: Date,
) {
  const team = mapTeam(r.team);
  const t = r.total;
  if (!team || !t) return null;
  const pos = num(r.position);
  const pts = num(r.points);
  if (pos === null || pts === null) return null;

  return {
    row: {
      competitionId,
      season,
      groupName: groupName.slice(0, 80),
      teamId: team.id,
      position: pos,
      points: pts,
      played: num(t.games) ?? 0,
      wins: num(t.wins) ?? 0,
      draws: num(t.draws) ?? 0,
      losses: num(t.loses) ?? 0,
      goalsFor: num(t.scoredGoals) ?? 0,
      goalsAgainst: num(t.receivedGoals) ?? 0,
      fetchedAt,
    },
    team,
  };
}

/** La API devuelve a veces {data:[...]} y a veces el array suelto. */
export function unwrapList<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    for (const k of ["data", "groups", "matches", "results", "standings", "leagues", "response"]) {
      const v = (payload as Record<string, unknown>)[k];
      if (Array.isArray(v)) return v as T[];
    }
  }
  return [];
}

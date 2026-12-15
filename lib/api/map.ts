import { PARTIDOS_INVERTIDOS, darVueltaPenales } from "@/lib/correcciones";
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
      penalties: PARTIDOS_INVERTIDOS.has(Number(m.id)) ? darVueltaPenales(str(m.state?.score?.penalties, 40)) : str(m.state?.score?.penalties, 40),
      fetchedAt,
    },
    teams: [home, away],
    /** Logo de la competición, para completar el de las que se cargaron sin él. */
    leagueLogo: str(m.league?.logo, 400),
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

// ---------------------------------------------------------------------------
// Eventos de un partido (goles, tarjetas, cambios)
// ---------------------------------------------------------------------------

/** Un campo que puede venir como texto o como objeto con `name`. */
function nombreDe(v: unknown, max = 120): string | null {
  if (typeof v === "string") return str(v, max);
  if (v && typeof v === "object") {
    const o = v as Record<string, unknown>;
    return str(o.name ?? o.fullName ?? o.player, max);
  }
  return null;
}

function idDe(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (v && typeof v === "object") return num((v as Record<string, unknown>).id);
  return null;
}

/**
 * La API no documenta la forma de los eventos, así que se buscan los campos
 * en los nombres más habituales. Lo que no aparece queda nulo: no se completa
 * con suposiciones.
 */
export function mapEvent(raw: unknown, matchId: number, fetchedAt: Date) {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;

  const kind = (str(o.type ?? o.kind ?? o.event ?? o.eventType ?? o.category, 40) ?? "").toLowerCase();
  if (!kind) return null;

  const tiempo = o.time;
  const minute =
    num(o.minute ?? o.elapsed ?? o.min) ??
    (tiempo && typeof tiempo === "object" ? num((tiempo as Record<string, unknown>).elapsed) : num(tiempo));

  const playerName = nombreDe(o.player ?? o.playerName ?? o.scorer ?? o.playerIn);
  // En los cambios, «substituted» es el que sale.
  const assistName = nombreDe(o.assist ?? o.substituted ?? o.assistName ?? o.assistBy ?? o.playerOut);
  const teamId = idDe(o.team ?? o.teamId ?? o.club);
  const detail = str(o.detail ?? o.description ?? o.comments ?? o.subType, 80);

  return { matchId, teamId, minute, kind, detail, playerName, assistName, fetchedAt };
}

/** Normaliza los nombres de tipo más comunes a los que usa la página. */
export function normalizarTipo(kind: string): string {
  const k = kind.toLowerCase().trim();
  if (/own.?goal/.test(k)) return "own goal";
  if (/missed|failed/.test(k) && /pen/.test(k)) return "missed penalty";
  // Antes que «goal»: «VAR Goal Cancelled» no es un gol.
  if (/var|cancel|disallow/.test(k)) return "var";
  if (/goal|score/.test(k)) return "goal";
  if (/yellow/.test(k)) return "yellow card";
  if (/red/.test(k)) return "red card";
  if (/subst/.test(k)) return "substitution";
  if (/var/.test(k)) return "var";
  return k.slice(0, 40);
}

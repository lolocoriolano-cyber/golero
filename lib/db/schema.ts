import {
  boolean,
  datetime,
  index,
  int,
  mysqlTable,
  primaryKey,
  text,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/** Competiciones que seguimos. El id es el que usa la API. */
export const competitions = mysqlTable(
  "competitions",
  {
    id: int("id").primaryKey(),
    slug: varchar("slug", { length: 80 }).notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    countryName: varchar("country_name", { length: 80 }),
    countryCode: varchar("country_code", { length: 8 }),
    logoUrl: varchar("logo_url", { length: 400 }),
    season: int("season"),
    priority: int("priority").notNull().default(100),
    standingsSyncedAt: datetime("standings_synced_at", { mode: "date" }),
  },
  (t) => [uniqueIndex("competitions_slug_idx").on(t.slug), index("competitions_priority_idx").on(t.priority)],
);

export const teams = mysqlTable(
  "teams",
  {
    id: int("id").primaryKey(),
    name: varchar("name", { length: 120 }).notNull(),
    logoUrl: varchar("logo_url", { length: 400 }),
    kind: varchar("kind", { length: 40 }),
    countryName: varchar("country_name", { length: 80 }),
  },
  (t) => [index("teams_name_idx").on(t.name)],
);

/** status: scheduled | live | finished | postponed | unknown */
export const matches = mysqlTable(
  "matches",
  {
    id: int("id").primaryKey(),
    competitionId: int("competition_id").notNull(),
    season: int("season"),
    round: varchar("round", { length: 120 }),
    kickoffAt: datetime("kickoff_at", { mode: "date" }).notNull(),
    homeTeamId: int("home_team_id").notNull(),
    awayTeamId: int("away_team_id").notNull(),
    status: varchar("status", { length: 24 }).notNull().default("scheduled"),
    statusText: varchar("status_text", { length: 80 }),
    clock: int("clock"),
    homeGoals: int("home_goals"),
    awayGoals: int("away_goals"),
    penalties: varchar("penalties", { length: 40 }),
    fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  },
  (t) => [
    index("matches_kickoff_idx").on(t.kickoffAt),
    index("matches_status_kickoff_idx").on(t.status, t.kickoffAt),
    index("matches_competition_kickoff_idx").on(t.competitionId, t.kickoffAt),
  ],
);

export const standings = mysqlTable(
  "standings",
  {
    competitionId: int("competition_id").notNull(),
    season: int("season").notNull(),
    groupName: varchar("group_name", { length: 80 }).notNull().default(""),
    teamId: int("team_id").notNull(),
    position: int("position").notNull(),
    points: int("points").notNull(),
    played: int("played").notNull(),
    wins: int("wins").notNull(),
    draws: int("draws").notNull(),
    losses: int("losses").notNull(),
    goalsFor: int("goals_for").notNull(),
    goalsAgainst: int("goals_against").notNull(),
    fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.competitionId, t.season, t.groupName, t.teamId] }),
    index("standings_order_idx").on(t.competitionId, t.season, t.position),
  ],
);

/** Una fila por día (UTC): cuántas consultas del plan gastamos. */
export const apiBudget = mysqlTable("api_budget", {
  day: varchar("day", { length: 10 }).primaryKey(),
  used: int("used").notNull().default(0),
  dailyLimit: int("daily_limit").notNull().default(100),
  updatedAt: datetime("updated_at", { mode: "date" }).notNull(),
});

export const syncRuns = mysqlTable(
  "sync_runs",
  {
    id: int("id").autoincrement().primaryKey(),
    task: varchar("task", { length: 40 }).notNull(),
    startedAt: datetime("started_at", { mode: "date" }).notNull(),
    finishedAt: datetime("finished_at", { mode: "date" }),
    ok: boolean("ok").notNull().default(false),
    requests: int("requests").notNull().default(0),
    message: text("message"),
  },
  (t) => [index("sync_runs_task_idx").on(t.task, t.startedAt)],
);

/** Qué días ya se trajeron de la API, para ir completando el histórico de a poco. */
export const dateSyncs = mysqlTable("date_syncs", {
  day: varchar("day", { length: 10 }).primaryKey(),
  syncedAt: datetime("synced_at", { mode: "date" }).notNull(),
  saved: int("saved").notNull().default(0),
  seen: int("seen").notNull().default(0),
});

/** Goles, tarjetas y cambios de un partido. */
export const matchEvents = mysqlTable(
  "match_events",
  {
    id: int("id").autoincrement().primaryKey(),
    matchId: int("match_id").notNull(),
    teamId: int("team_id"),
    minute: int("minute"),
    kind: varchar("kind", { length: 40 }).notNull(),
    detail: varchar("detail", { length: 80 }),
    playerName: varchar("player_name", { length: 120 }),
    assistName: varchar("assist_name", { length: 120 }),
    fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  },
  (t) => [
    uniqueIndex("match_events_unico_idx").on(t.matchId, t.minute, t.kind, t.playerName),
    index("match_events_match_idx").on(t.matchId),
    index("match_events_jugador_idx").on(t.kind, t.playerName),
  ],
);

/** Qué partidos ya tienen sus eventos traídos. */
export const matchDetails = mysqlTable("match_details", {
  matchId: int("match_id").primaryKey(),
  eventsSyncedAt: datetime("events_synced_at", { mode: "date" }),
  eventsCount: int("events_count").notNull().default(0),
});

// ---------------------------------------------------------------------------
// Cuentas de usuario
// ---------------------------------------------------------------------------

/**
 * El correo se guarda en minúsculas y recortado a 190 caracteres: con utf8mb4
 * ese es el largo máximo que admite un índice único en MySQL.
 * La contraseña nunca se guarda: solo el resultado de scrypt con su sal.
 */
export const users = mysqlTable(
  "users",
  {
    id: int("id").autoincrement().primaryKey(),
    email: varchar("email", { length: 190 }).notNull(),
    passwordHash: varchar("password_hash", { length: 255 }).notNull(),
    displayName: varchar("display_name", { length: 40 }),
    /** Fichas para los minijuegos. Se recargan solas; ver lib/cuentas/fichas.ts */
    fichas: int("fichas").notNull().default(0),
    /** Desde cuándo se cuentan los ciclos de recarga. */
    fichasAt: datetime("fichas_at", { mode: "date" }).notNull(),
    createdAt: datetime("created_at", { mode: "date" }).notNull(),
    lastLoginAt: datetime("last_login_at", { mode: "date" }),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

/**
 * Una fila por sesión abierta. `id` es el sha256 del valor que viaja en la
 * cookie, no el valor en sí: si alguien llegara a leer la base, no puede
 * hacerse pasar por un usuario con lo que encuentre ahí.
 */
export const sessions = mysqlTable(
  "sessions",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: int("user_id").notNull(),
    createdAt: datetime("created_at", { mode: "date" }).notNull(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
  },
  (t) => [index("sessions_user_idx").on(t.userId), index("sessions_expira_idx").on(t.expiresAt)],
);

/** Intentos fallidos de ingreso, para frenar a quien pruebe contraseñas al azar. */
export const loginAttempts = mysqlTable("login_attempts", {
  /** sha256 del correo normalizado: no repetimos el correo en otra tabla. */
  clave: varchar("clave", { length: 64 }).primaryKey(),
  fallos: int("fallos").notNull().default(0),
  desde: datetime("desde", { mode: "date" }).notNull(),
});

export type Competition = typeof competitions.$inferSelect;
export type Team = typeof teams.$inferSelect;
export type Match = typeof matches.$inferSelect;
export type StandingRow = typeof standings.$inferSelect;
export type User = typeof users.$inferSelect;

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
    /** Última vez que se trajo la temporada entera (solo con un plan grande). */
    matchesSyncedAt: datetime("matches_synced_at", { mode: "date" }),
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
  /** Cuándo se trajeron las formaciones (de ahí salen los planteles). */
  lineupsSyncedAt: datetime("lineups_synced_at", { mode: "date" }),
});

/**
 * Formación de cada equipo en un partido, tal como la manda la API:
 * `titulares` es una lista de líneas (arquero, defensores, mediocampistas,
 * delanteros) y `suplentes` una lista simple. Ambas en JSON.
 */
export const matchLineups = mysqlTable(
  "match_lineups",
  {
    matchId: int("match_id").notNull(),
    teamId: int("team_id").notNull(),
    formation: varchar("formation", { length: 20 }),
    titulares: text("titulares").notNull(),
    suplentes: text("suplentes").notNull(),
    fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.teamId] })],
);

/**
 * Estadio de cada club: el del último partido que jugó de local, como lo
 * informa la API en el detalle del partido (nombre, ciudad, país, capacidad).
 */
export const teamVenues = mysqlTable("team_venues", {
  teamId: int("team_id").primaryKey(),
  name: varchar("name", { length: 160 }),
  city: varchar("city", { length: 120 }),
  country: varchar("country", { length: 80 }),
  capacity: int("capacity"),
  matchId: int("match_id").notNull(),
  seenAt: datetime("seen_at", { mode: "date" }).notNull(),
});

/**
 * Datos del club que la API deportiva no tiene, tomados de Wikidata: fecha
 * de fundación y estadio con su inauguración. Las fechas se guardan con la
 * precisión que tiene Wikidata: "1901-05-25", "1901-05" o "1901".
 * `qid` vacío significa que se buscó y no se encontró con seguridad.
 */
export const teamWikidata = mysqlTable("team_wikidata", {
  teamId: int("team_id").primaryKey(),
  qid: varchar("qid", { length: 20 }),
  founded: varchar("founded", { length: 10 }),
  venueName: varchar("venue_name", { length: 160 }),
  venueOpened: varchar("venue_opened", { length: 10 }),
  checkedAt: datetime("checked_at", { mode: "date" }).notNull(),
  /** Resumen del artículo de Wikipedia del club (CC BY-SA), con su dirección. */
  description: text("description"),
  wikiUrl: varchar("wiki_url", { length: 300 }),
  descChecked: datetime("desc_checked_at", { mode: "date" }),
});

/**
 * Plantel de cada club, armado con las formaciones de sus partidos: cada
 * jugador que estuvo entre los titulares o los suplentes. La API no tiene
 * un listado de plantel por equipo, así que se construye así.
 */
export const teamPlayers = mysqlTable(
  "team_players",
  {
    teamId: int("team_id").notNull(),
    playerId: int("player_id").notNull(),
    name: varchar("name", { length: 120 }).notNull(),
    number: int("number"),
    position: varchar("position", { length: 40 }),
    convocatorias: int("convocatorias").notNull().default(0),
    titularidades: int("titularidades").notNull().default(0),
    lastSeenAt: datetime("last_seen_at", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.teamId, t.playerId] }), index("team_players_equipo_idx").on(t.teamId, t.lastSeenAt)],
);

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
    /** El equipo del que es hincha, para el censo. 0 = de ninguno; null = no eligió. */
    favoriteTeamId: int("favorite_team_id"),
    /** Nombre público para el perfil y los amigos: minúsculas, números y guion bajo. Único; null = todavía no eligió. */
    username: varchar("username", { length: 20 }),
  },
  (t) => [
    uniqueIndex("users_email_idx").on(t.email),
    index("users_equipo_idx").on(t.favoriteTeamId),
    uniqueIndex("users_username_idx").on(t.username),
  ],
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

/**
 * Cuentas creadas por día desde cada IP, para frenar el registro masivo de
 * robots. No se guarda la IP: `clave` es el sha256 de la IP con el día.
 */
export const signupLimits = mysqlTable("signup_limits", {
  clave: varchar("clave", { length: 64 }).primaryKey(),
  cuentas: int("cuentas").notNull().default(0),
  dia: varchar("dia", { length: 10 }).notNull(),
});

/**
 * Pedidos de «Olvidé mi contraseña». El enlace del correo lleva un valor al
 * azar; acá se guarda solo su sha256, igual que con las sesiones. Sirve una
 * sola vez y vence a la hora.
 */
export const passwordResets = mysqlTable(
  "password_resets",
  {
    tokenHash: varchar("token_hash", { length: 64 }).primaryKey(),
    userId: int("user_id").notNull(),
    createdAt: datetime("created_at", { mode: "date" }).notNull(),
    expiresAt: datetime("expires_at", { mode: "date" }).notNull(),
    usedAt: datetime("used_at", { mode: "date" }),
  },
  (t) => [index("password_resets_user_idx").on(t.userId, t.createdAt)],
);

// ---------------------------------------------------------------------------
// Amigos y desafíos
// ---------------------------------------------------------------------------

/**
 * Una fila por pareja. `userLow` es siempre el id menor, así la pareja no se
 * puede repetir al revés. `requestedBy` es quien mandó la solicitud.
 * status: pendiente | aceptada
 */
export const friendships = mysqlTable(
  "friendships",
  {
    userLow: int("user_low").notNull(),
    userHigh: int("user_high").notNull(),
    requestedBy: int("requested_by").notNull(),
    status: varchar("status", { length: 12 }).notNull().default("pendiente"),
    createdAt: datetime("created_at", { mode: "date" }).notNull(),
    acceptedAt: datetime("accepted_at", { mode: "date" }),
  },
  (t) => [primaryKey({ columns: [t.userLow, t.userHigh] }), index("friendships_high_idx").on(t.userHigh)],
);

/**
 * Desafío en vivo entre dos amigos: adivinar de qué equipo es cada escudo.
 * status: invitado | jugando | terminado | rechazado | cancelado | vencido
 * `currentRound` es la pregunta en curso (1, 2, ...); 0 mientras no empezó.
 * `roundEndedAt` queda vacío mientras la pregunta está abierta.
 */
export const duels = mysqlTable(
  "duels",
  {
    id: int("id").autoincrement().primaryKey(),
    challengerId: int("challenger_id").notNull(),
    opponentId: int("opponent_id").notNull(),
    status: varchar("status", { length: 12 }).notNull().default("invitado"),
    /** Tipo de desafío: escudos | ganador | tabla | campana | mixto. */
    kind: varchar("kind", { length: 16 }).notNull().default("escudos"),
    totalRounds: int("total_rounds").notNull().default(10),
    currentRound: int("current_round").notNull().default(0),
    roundStartedAt: datetime("round_started_at", { mode: "date", fsp: 3 }),
    roundEndedAt: datetime("round_ended_at", { mode: "date", fsp: 3 }),
    scoreChallenger: int("score_challenger").notNull().default(0),
    scoreOpponent: int("score_opponent").notNull().default(0),
    winnerId: int("winner_id"),
    createdAt: datetime("created_at", { mode: "date" }).notNull(),
    startedAt: datetime("started_at", { mode: "date" }),
    finishedAt: datetime("finished_at", { mode: "date" }),
    challengerSeenAt: datetime("challenger_seen_at", { mode: "date" }),
    opponentSeenAt: datetime("opponent_seen_at", { mode: "date" }),
  },
  (t) => [index("duels_challenger_idx").on(t.challengerId, t.status), index("duels_opponent_idx").on(t.opponentId, t.status)],
);

/** Los escudos del desafío, sorteados al aceptar. La respuesta nunca sale de la base hasta que cierra la ronda. */
export const duelRounds = mysqlTable(
  "duel_rounds",
  {
    duelId: int("duel_id").notNull(),
    n: int("n").notNull(),
    // Solo en «Escudos»; las preguntas de opciones usan `question`.
    teamId: int("team_id"),
    teamName: varchar("team_name", { length: 120 }),
    logoUrl: varchar("logo_url", { length: 400 }),
    /** Preguntas de opciones: enunciado, contexto, datos y opciones (sin la respuesta), en JSON. */
    question: text("question"),
    /** Id de la opción correcta. No sale del servidor hasta que cierra la ronda. */
    correctId: varchar("correct_id", { length: 40 }),
    /** Qué se muestra al revelar (título, líneas y fuente), en JSON. */
    reveal: text("reveal"),
  },
  (t) => [primaryKey({ columns: [t.duelId, t.n] })],
);

export const duelAnswers = mysqlTable(
  "duel_answers",
  {
    duelId: int("duel_id").notNull(),
    n: int("n").notNull(),
    userId: int("user_id").notNull(),
    answer: varchar("answer", { length: 80 }).notNull(),
    correct: boolean("correct").notNull(),
    points: int("points").notNull().default(0),
    answeredAt: datetime("answered_at", { mode: "date", fsp: 3 }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.duelId, t.n, t.userId] })],
);

/**
 * Misiones reclamadas. La clave (usuario, misión, período) impide cobrar la
 * misma dos veces: `periodo` es el día ("2026-12-08") o la semana ("2026-S50").
 */
export const missionClaims = mysqlTable(
  "mission_claims",
  {
    userId: int("user_id").notNull(),
    misionId: varchar("mision_id", { length: 40 }).notNull(),
    periodo: varchar("periodo", { length: 12 }).notNull(),
    fichas: int("fichas").notNull(),
    claimedAt: datetime("claimed_at", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.misionId, t.periodo] })],
);

// ---------------------------------------------------------------------------
// Minijuegos
// ---------------------------------------------------------------------------

/**
 * Partidos históricos del minijuego. NO vienen de la API: se cargan desde
 * lib/juegos/partidos-historicos.ts y viven aparte para no mezclarse ni
 * duplicarse con los partidos reales de las ligas, que usan otros ids.
 */
export const triviaMatches = mysqlTable(
  "trivia_matches",
  {
    id: int("id").autoincrement().primaryKey(),
    /** Identifica el partido entre cargas, para no duplicarlo. */
    clave: varchar("clave", { length: 190 }).notNull(),
    anio: int("anio").notNull(),
    competicion: varchar("competicion", { length: 80 }).notNull(),
    instancia: varchar("instancia", { length: 60 }).notNull(),
    equipoA: varchar("equipo_a", { length: 80 }).notNull(),
    golesA: int("goles_a").notNull(),
    golesB: int("goles_b").notNull(),
    equipoB: varchar("equipo_b", { length: 80 }).notNull(),
    dificultad: int("dificultad").notNull(),
    sede: varchar("sede", { length: 80 }),
    nota: varchar("nota", { length: 160 }),
    fecha: varchar("fecha", { length: 10 }),
    fuente: varchar("fuente", { length: 40 }).notNull(),
  },
  (t) => [
    uniqueIndex("trivia_clave_idx").on(t.clave),
    index("trivia_dificultad_idx").on(t.dificultad),
    index("trivia_equipo_a_idx").on(t.equipoA),
    index("trivia_equipo_b_idx").on(t.equipoB),
  ],
);

/**
 * Una jugada: una pregunta servida a un usuario, que ya le costó una ficha.
 * La respuesta correcta nunca sale de acá; el navegador solo recibe el id.
 * `venceEl` es el límite real: lo controla el servidor, no el reloj de la
 * pantalla. Si vence sin respuesta cuenta como error.
 */
export const gameRounds = mysqlTable(
  "game_rounds",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    juego: varchar("juego", { length: 40 }).notNull().default("resultado"),
    triviaMatchId: int("trivia_match_id").notNull(),
    dificultad: int("dificultad").notNull(),
    equipoFiltro: varchar("equipo_filtro", { length: 80 }),
    servidaEl: datetime("servida_el", { mode: "date" }).notNull(),
    venceEl: datetime("vence_el", { mode: "date" }).notNull(),
    respondidaEl: datetime("respondida_el", { mode: "date" }),
    respuestaA: int("respuesta_a"),
    respuestaB: int("respuesta_b"),
    acerto: boolean("acerto"),
    eloDelta: int("elo_delta"),
    /** abierta | respondida | vencida */
    estado: varchar("estado", { length: 20 }).notNull().default("abierta"),
  },
  (t) => [
    index("rounds_usuario_idx").on(t.userId, t.juego, t.servidaEl),
    index("rounds_abiertas_idx").on(t.estado, t.venceEl),
    index("rounds_vistas_idx").on(t.userId, t.triviaMatchId),
  ],
);

/** ELO acumulado de cada usuario en cada minijuego. */
export const gameScores = mysqlTable(
  "game_scores",
  {
    userId: int("user_id").notNull(),
    juego: varchar("juego", { length: 40 }).notNull(),
    elo: int("elo").notNull().default(1000),
    jugadas: int("jugadas").notNull().default(0),
    aciertos: int("aciertos").notNull().default(0),
    actualizadoEl: datetime("actualizado_el", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.juego] }), index("scores_ranking_idx").on(t.juego, t.elo)],
);

/**
 * ELO ganado en un período, para los rankings semanal y mensual.
 * Se guarda el acumulado del período en vez de recorrer todas las jugadas.
 * `clave` es "2026-S50" para la semana y "2026-12" para el mes, calculadas
 * con la hora de Argentina.
 */
export const gamePeriodScores = mysqlTable(
  "game_period_scores",
  {
    userId: int("user_id").notNull(),
    juego: varchar("juego", { length: 40 }).notNull(),
    tipo: varchar("tipo", { length: 10 }).notNull(),
    clave: varchar("clave", { length: 12 }).notNull(),
    elo: int("elo").notNull().default(0),
    jugadas: int("jugadas").notNull().default(0),
    aciertos: int("aciertos").notNull().default(0),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.juego, t.tipo, t.clave] }),
    index("periodo_ranking_idx").on(t.juego, t.tipo, t.clave, t.elo),
  ],
);

/**
 * Jugadas de los minijuegos de opciones («¿Quién ganó?», «¿Quién tiene más
 * puntos?», «¿De quién es esta campaña?»). Un solo formato para todos: la
 * pregunta que ve el navegador va en `pregunta`, la respuesta correcta en
 * `correcta` y lo que se muestra después de contestar en `revelado`.
 * `correcta` y `revelado` nunca salen del servidor antes de responder.
 * `ref` identifica de dónde salió la pregunta, para no repetirla.
 */
export const quizRounds = mysqlTable(
  "quiz_rounds",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    juego: varchar("juego", { length: 40 }).notNull(),
    ref: varchar("ref", { length: 120 }).notNull(),
    pregunta: text("pregunta").notNull(),
    correcta: varchar("correcta", { length: 40 }).notNull(),
    revelado: text("revelado").notNull(),
    servidaEl: datetime("servida_el", { mode: "date" }).notNull(),
    venceEl: datetime("vence_el", { mode: "date" }).notNull(),
    respondidaEl: datetime("respondida_el", { mode: "date" }),
    respuesta: varchar("respuesta", { length: 40 }),
    acerto: boolean("acerto"),
    eloDelta: int("elo_delta"),
    /** abierta | respondida | vencida */
    estado: varchar("estado", { length: 20 }).notNull().default("abierta"),
  },
  (t) => [
    index("quiz_usuario_idx").on(t.userId, t.juego, t.estado),
    index("quiz_vistas_idx").on(t.userId, t.juego, t.ref),
  ],
);

export type Competition = typeof competitions.$inferSelect;
export type Team = typeof teams.$inferSelect;
export type Match = typeof matches.$inferSelect;
export type StandingRow = typeof standings.$inferSelect;
export type User = typeof users.$inferSelect;

/**
 * Predicciones de resultado de cada partido. Una por usuario y partido, que se
 * puede cambiar hasta que arranca. `settledAt` marca que ya se liquidó: es lo
 * que impide cobrar las fichas dos veces.
 */
export const matchPredictions = mysqlTable(
  "match_predictions",
  {
    userId: int("user_id").notNull(),
    matchId: int("match_id").notNull(),
    homeGoals: int("home_goals").notNull(),
    awayGoals: int("away_goals").notNull(),
    createdAt: datetime("created_at", { mode: "date" }).notNull(),
    settledAt: datetime("settled_at", { mode: "date" }),
    /** Fichas que ganó con esta predicción (0 si erró). */
    reward: int("reward").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.userId, t.matchId] }), index("match_predictions_match_idx").on(t.matchId, t.settledAt)],
);

/** La carrera de futbolista en juego (una por usuario). `state` es el JSON de lib/carrera/reglas.ts. */
export const careerRuns = mysqlTable("career_runs", {
  userId: int("user_id").primaryKey(),
  state: text("state").notNull(),
  /** Se guardó el resultado en el ranking. */
  recorded: boolean("recorded").notNull().default(false),
  updatedAt: datetime("updated_at", { mode: "date" }).notNull(),
});

/** Carreras terminadas, para el ranking. */
export const careerResults = mysqlTable(
  "career_results",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    goals: int("goals").notNull(),
    peak: int("peak").notNull(),
    clubs: int("clubs").notNull(),
    score: int("score").notNull(),
    endedAt: datetime("ended_at", { mode: "date" }).notNull(),
    country: varchar("country", { length: 40 }).notNull().default(""),
    position: varchar("position", { length: 16 }).notNull().default(""),
    trophies: int("trophies").notNull().default(0),
    ballons: int("ballons").notNull().default(0),
    assists: int("assists").notNull().default(0),
  },
  (t) => [index("career_results_score_idx").on(t.score), index("career_results_user_idx").on(t.userId)],
);

/** El equipo de Fantasy de cada usuario. `squad` es el JSON de 17 lugares de lib/fantasy/reglas.ts. */
export const fantasyTeams = mysqlTable(
  "fantasy_teams",
  {
    userId: int("user_id").primaryKey(),
    squad: text("squad").notNull(),
    points: int("points").notNull().default(0),
    updatedAt: datetime("updated_at", { mode: "date" }).notNull(),
  },
  (t) => [index("fantasy_teams_points_idx").on(t.points)],
);

/** Qué jugadores ya sumaron puntos en qué partido: impide contarlos dos veces. */
export const fantasySettled = mysqlTable(
  "fantasy_settled",
  {
    userId: int("user_id").notNull(),
    matchId: int("match_id").notNull(),
    playerId: int("player_id").notNull(),
    points: int("points").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.matchId, t.playerId] })],
);

/** El torneo offline en curso de cada usuario. `state` es el JSON de lib/fantasy/torneo.ts. */
export const fantasyTorneos = mysqlTable("fantasy_torneos", {
  userId: int("user_id").primaryKey(),
  state: text("state").notNull(),
  /** Ya se guardó el resultado en el ranking. */
  recorded: boolean("recorded").notNull().default(false),
  updatedAt: datetime("updated_at", { mode: "date" }).notNull(),
});

/** Torneos terminados, para el ranking. */
export const fantasyResultados = mysqlTable(
  "fantasy_resultados",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    valoracion: int("valoracion").notNull(),
    rondas: int("rondas").notNull(),
    campeon: boolean("campeon").notNull().default(false),
    endedAt: datetime("ended_at", { mode: "date" }).notNull(),
  },
  (t) => [index("fantasy_resultados_user_idx").on(t.userId)],
);

// ---------------------------------------------------------------------------
// Estadísticas del partido e historial entre equipos
// ---------------------------------------------------------------------------

/**
 * Estadísticas de un equipo en un partido (posesión, remates, faltas…), tal
 * como vienen en el detalle del partido: `stats` es JSON con una lista de
 * { n: nombre en inglés, v: valor }.
 */
export const matchStats = mysqlTable(
  "match_stats",
  {
    matchId: int("match_id").notNull(),
    teamId: int("team_id").notNull(),
    stats: text("stats").notNull(),
    fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.matchId, t.teamId] })],
);

/**
 * Historial entre dos equipos, de la API (head-2-head). Una fila por pareja,
 * con el id menor primero; `data` es JSON con los partidos ya resumidos.
 */
export const headToHead = mysqlTable(
  "head_to_head",
  {
    teamLow: int("team_low").notNull(),
    teamHigh: int("team_high").notNull(),
    data: text("data").notNull(),
    fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.teamLow, t.teamHigh] })],
);

/**
 * Titulares de diarios (por RSS) para la sección de noticias. Solo el título,
 * el enlace y la fecha: la nota completa se lee en el diario.
 */
export const news = mysqlTable(
  "news",
  {
    /** sha256 del enlace: la misma nota no se guarda dos veces. */
    id: varchar("id", { length: 64 }).primaryKey(),
    source: varchar("source", { length: 60 }).notNull(),
    title: varchar("title", { length: 300 }).notNull(),
    link: varchar("link", { length: 600 }).notNull(),
    publishedAt: datetime("published_at", { mode: "date" }).notNull(),
    /** El título habla de pases, refuerzos o contratos. */
    fichaje: boolean("fichaje").notNull().default(false),
    fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  },
  (t) => [index("news_fecha_idx").on(t.publishedAt)],
);

/** Partidos de «Picadito» contra la computadora: se abren al empezar y se cierran al terminar. */
export const picaditoPartidos = mysqlTable(
  "picadito_partidos",
  {
    id: int("id").autoincrement().primaryKey(),
    userId: int("user_id").notNull(),
    porEquipo: int("por_equipo").notNull(),
    dificultad: varchar("dificultad", { length: 10 }).notNull(),
    clubId: int("club_id"),
    startedAt: datetime("started_at", { mode: "date" }).notNull(),
    finishedAt: datetime("finished_at", { mode: "date" }),
    golesFavor: int("goles_favor"),
    golesContra: int("goles_contra"),
    puntos: int("puntos").notNull().default(0),
  },
  (t) => [index("picadito_user_idx").on(t.userId, t.startedAt)],
);

/**
 * Salas de «Picadito» online. Golero solo guarda lo necesario para que los dos
 * navegadores se conecten directo entre sí (WebRTC): la oferta del anfitrión
 * y la respuesta del invitado. El partido no pasa por el servidor.
 */
export const picaditoSalas = mysqlTable(
  "picadito_salas",
  {
    codigo: varchar("codigo", { length: 8 }).primaryKey(),
    hostId: int("host_id").notNull(),
    invitadoId: int("invitado_id"),
    /** abierta, llena, jugando o cerrada. */
    estado: varchar("estado", { length: 12 }).notNull(),
    publica: boolean("publica").notNull().default(true),
    /** Cuántas personas entran: 2 (1 contra 1) o 4 (2 contra 2). */
    capacidad: int("capacidad").notNull().default(2),
    oferta: text("oferta"),
    respuesta: text("respuesta"),
    creada: datetime("creada", { mode: "date" }).notNull(),
    actualizada: datetime("actualizada", { mode: "date" }).notNull(),
    empezada: datetime("empezada", { mode: "date" }),
    /** Resultado que informa cada uno, desde su lado («3-2»). */
    resultadoHost: varchar("resultado_host", { length: 10 }),
    resultadoInvitado: varchar("resultado_invitado", { length: 10 }),
  },
  (t) => [index("picadito_salas_estado_idx").on(t.estado, t.actualizada)],
);

/**
 * Lugares de una sala de «Picadito» online (los invitados: 1 a 3). Cada uno
 * tiene su propia oferta y respuesta para conectarse con el anfitrión.
 * Lugar 1 y 3 juegan para la visita; 2, para el local (con el anfitrión).
 */
export const picaditoLugares = mysqlTable(
  "picadito_lugares",
  {
    codigo: varchar("codigo", { length: 8 }).notNull(),
    lugar: int("lugar").notNull(),
    userId: int("user_id").notNull(),
    oferta: text("oferta"),
    respuesta: text("respuesta"),
    resultado: varchar("resultado", { length: 10 }),
    unido: datetime("unido", { mode: "date" }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.codigo, t.lugar] }), index("picadito_lugares_user_idx").on(t.userId)],
);

/**
 * Ficha de cada jugador, tal como la da la API (/players/{id} y
 * /players/{id}/statistics): nacimiento, club actual, transferencias y
 * estadísticas por temporada. Se pide la primera vez que alguien abre el perfil
 * y se renueva cada siete días.
 */
export const playerProfiles = mysqlTable("player_profiles", {
  playerId: int("player_id").primaryKey(),
  name: varchar("name", { length: 120 }),
  fullName: varchar("full_name", { length: 160 }),
  photo: varchar("photo", { length: 400 }),
  birthDate: varchar("birth_date", { length: 20 }),
  birthPlace: varchar("birth_place", { length: 160 }),
  citizenship: varchar("citizenship", { length: 160 }),
  position: varchar("position", { length: 60 }),
  height: varchar("height", { length: 20 }),
  foot: varchar("foot", { length: 20 }),
  currentClub: varchar("current_club", { length: 120 }),
  joinedAt: varchar("joined_at", { length: 20 }),
  contractExpiry: varchar("contract_expiry", { length: 20 }),
  /** JSON: transferencias [{ from, to, season, transferDate, type, fee }]. */
  transfers: text("transfers"),
  /** JSON: estadísticas por competición y temporada. */
  perCompetition: text("per_competition"),
  /** JSON: estadísticas por club. */
  perClub: text("per_club"),
  fetchedAt: datetime("fetched_at", { mode: "date" }).notNull(),
  error: varchar("error", { length: 200 }),
  /** Id de Wikidata, encontrado por nombre y fecha de nacimiento. */
  qid: varchar("qid", { length: 20 }),
  /** Primer párrafo de su artículo de Wikipedia en castellano (CC BY-SA). */
  description: text("description"),
  wikiUrl: varchar("wiki_url", { length: 300 }),
});

/**
 * Escudos de campeones que no son equipos de Golero (clubes de otras ligas o
 * que ya no existen): se buscan por nombre en la API una sola vez. `clave` es
 * el id de Wikidata del campeón o «n:» + su nombre. `logo` nulo: se buscó y no
 * hubo un equipo con ese nombre exacto.
 */
export const championCrests = mysqlTable("champion_crests", {
  clave: varchar("clave", { length: 140 }).primaryKey(),
  nombre: varchar("nombre", { length: 160 }).notNull(),
  logo: varchar("logo", { length: 400 }),
  teamId: int("team_id"),
  checkedAt: datetime("checked_at", { mode: "date" }).notNull(),
});

/**
 * Visitantes de la página, para el panel de administración. Una fila por
 * visitante y día (hora de Argentina). El visitante es un id al azar que
 * guarda el navegador: no se guarda la IP ni nada que identifique a la persona.
 * «Conectados ahora» son los que mandaron señal en los últimos minutos.
 */
export const siteVisitors = mysqlTable(
  "site_visitors",
  {
    visitorId: varchar("visitor_id", { length: 36 }).notNull(),
    day: varchar("day", { length: 10 }).notNull(),
    userId: int("user_id"),
    firstAt: datetime("first_at", { mode: "date" }).notNull(),
    lastAt: datetime("last_at", { mode: "date" }).notNull(),
    path: varchar("path", { length: 190 }),
    pages: int("pages").notNull().default(1),
    device: varchar("device", { length: 12 }),
  },
  (t) => [primaryKey({ columns: [t.visitorId, t.day] }), index("site_visitors_last_idx").on(t.lastAt), index("site_visitors_day_idx").on(t.day)],
);

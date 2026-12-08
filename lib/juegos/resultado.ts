/**
 * Minijuego "Adiviná el resultado".
 *
 * Reglas del juego, y por qué están así:
 *
 * - Cada pregunta cuesta una ficha y se cobra al servirla, no al responder.
 *   Si se cobrara al responder, se podría mirar la pregunta y abandonar las
 *   difíciles gratis.
 * - Que se acabe el tiempo cuenta como error, por el mismo motivo: si no,
 *   convendría dejar vencer todas las que uno no sabe.
 * - La respuesta correcta nunca sale del servidor. Al navegador solo le
 *   llegan los equipos, la competencia y el año; la comparación se hace acá.
 * - El límite de 20 segundos lo controla el servidor con `venceEl`. El reloj
 *   de la pantalla es solo para que el jugador lo vea: aunque lo trucara, el
 *   servidor igual rechaza la respuesta tardía.
 * - No se repite un partido que ese usuario ya haya jugado, hasta que haya
 *   jugado todos los que entran en el filtro que eligió.
 *
 * Los premios y castigos están calculados para que repetir siempre el
 * marcador más común (1-0, que sale en el 18% al 30% de los partidos según
 * la dificultad) dé ELO negativo. Ver scripts/revisar-historicos.ts.
 */
import { and, desc, eq, lt, sql } from "drizzle-orm";
import { calcularFichas } from "@/lib/cuentas/fichas";
import { db } from "@/lib/db";
import { gamePeriodScores, gameRounds, gameScores, triviaMatches, users } from "@/lib/db/schema";
import { periodosDe } from "./periodos";

/** Margen para que no pierda quien tiene internet lenta. */
const MARGEN_MS = 3000;
import {
  castigoDe,
  ELO_INICIAL,
  JUEGO,
  type PreguntaVisible,
  premioDe,
  type Resolucion,
  SEGUNDOS,
} from "./reglas";

export * from "./reglas";

// ---------------------------------------------------------------------------

/** Suma el resultado de una jugada al total y a los rankings del período. */
async function anotar(
  tx: typeof db,
  userId: number,
  delta: number,
  acerto: boolean,
  ahora: Date,
): Promise<number> {
  const acierto = acerto ? 1 : 0;

  await tx
    .insert(gameScores)
    .values({
      userId,
      juego: JUEGO,
      elo: Math.max(0, ELO_INICIAL + delta),
      jugadas: 1,
      aciertos: acierto,
      actualizadoEl: ahora,
    })
    .onDuplicateKeyUpdate({
      set: {
        elo: sql`GREATEST(0, ${gameScores.elo} + ${delta})`,
        jugadas: sql`${gameScores.jugadas} + 1`,
        aciertos: sql`${gameScores.aciertos} + ${acierto}`,
        actualizadoEl: ahora,
      },
    });

  for (const p of periodosDe(ahora)) {
    await tx
      .insert(gamePeriodScores)
      .values({ userId, juego: JUEGO, tipo: p.tipo, clave: p.clave, elo: delta, jugadas: 1, aciertos: acierto })
      .onDuplicateKeyUpdate({
        set: {
          elo: sql`${gamePeriodScores.elo} + ${delta}`,
          jugadas: sql`${gamePeriodScores.jugadas} + 1`,
          aciertos: sql`${gamePeriodScores.aciertos} + ${acierto}`,
        },
      });
  }

  const fila = await tx
    .select({ elo: gameScores.elo })
    .from(gameScores)
    .where(and(eq(gameScores.userId, userId), eq(gameScores.juego, JUEGO)))
    .limit(1);
  return fila[0]?.elo ?? ELO_INICIAL;
}

/**
 * Cierra como error las jugadas a las que se les acabó el tiempo.
 * Se llama al entrar al juego: así no hace falta una tarea programada.
 */
export async function cerrarVencidas(userId: number): Promise<number> {
  const ahora = new Date();
  const vencidas = await db
    .select({ id: gameRounds.id, dificultad: gameRounds.dificultad })
    .from(gameRounds)
    .where(
      and(eq(gameRounds.userId, userId), eq(gameRounds.estado, "abierta"), lt(gameRounds.venceEl, ahora)),
    );

  for (const v of vencidas) {
    const delta = -castigoDe(v.dificultad);
    await db
      .update(gameRounds)
      .set({ estado: "vencida", respondidaEl: ahora, acerto: false, eloDelta: delta })
      .where(and(eq(gameRounds.id, v.id), eq(gameRounds.estado, "abierta")));
    await anotar(db, userId, delta, false, ahora);
  }
  return vencidas.length;
}

/** La pregunta que el usuario tiene abierta, si todavía está a tiempo. */
export async function rondaAbierta(userId: number): Promise<PreguntaVisible | null> {
  const filas = await db
    .select({
      rondaId: gameRounds.id,
      venceEl: gameRounds.venceEl,
      dificultad: gameRounds.dificultad,
      equipoA: triviaMatches.equipoA,
      equipoB: triviaMatches.equipoB,
      competicion: triviaMatches.competicion,
      instancia: triviaMatches.instancia,
      anio: triviaMatches.anio,
      sede: triviaMatches.sede,
      fecha: triviaMatches.fecha,
    })
    .from(gameRounds)
    .innerJoin(triviaMatches, eq(triviaMatches.id, gameRounds.triviaMatchId))
    .where(and(eq(gameRounds.userId, userId), eq(gameRounds.estado, "abierta")))
    .orderBy(desc(gameRounds.id))
    .limit(1);

  const r = filas[0];
  if (!r) return null;
  const restaMs = r.venceEl.getTime() - Date.now();
  if (restaMs <= 0) return null;

  return {
    rondaId: r.rondaId,
    equipoA: r.equipoA,
    equipoB: r.equipoB,
    competicion: r.competicion,
    instancia: r.instancia,
    anio: r.anio,
    sede: r.sede,
    fecha: r.fecha,
    dificultad: r.dificultad,
    // Se descuenta el margen para que el reloj que ve el jugador sea el de 20 s.
    restaMs: Math.max(0, restaMs - MARGEN_MS),
  };
}

export type InicioRonda = { ok: true; rondaId: number } | { ok: false; error: string };

/** Cobra la ficha, elige un partido y abre la jugada. Todo en una transacción. */
export async function nuevaRonda(
  userId: number,
  dificultad: number,
  equipo: string | null,
): Promise<InicioRonda> {
  if (![1, 2, 3].includes(dificultad)) return { ok: false, error: "Dificultad inválida." };

  const yaAbierta = await rondaAbierta(userId);
  if (yaAbierta) return { ok: true, rondaId: yaAbierta.rondaId };

  const elegido = await elegirPartido(userId, dificultad, equipo);
  if (!elegido) {
    return {
      ok: false,
      error: equipo
        ? `No tenemos más partidos de ${equipo} en esa dificultad. Probá con otro equipo o con otra dificultad.`
        : "No tenemos partidos cargados en esa dificultad todavía.",
    };
  }

  const ahora = new Date();
  const vence = new Date(ahora.getTime() + SEGUNDOS * 1000 + MARGEN_MS);

  return db.transaction(async (tx) => {
    const filas = await tx
      .select({ fichas: users.fichas, fichasAt: users.fichasAt })
      .from(users)
      .where(eq(users.id, userId))
      .for("update")
      .limit(1);

    const u = filas[0];
    if (!u) return { ok: false as const, error: "La cuenta no existe." };

    const estado = calcularFichas(u.fichas, u.fichasAt, ahora);
    if (estado.fichas < 1) {
      if (estado.cambio) {
        await tx.update(users).set({ fichas: estado.fichas, fichasAt: estado.fichasAt }).where(eq(users.id, userId));
      }
      return { ok: false as const, error: "Te quedaste sin fichas. Esperá a la próxima recarga." };
    }

    await tx
      .update(users)
      .set({ fichas: estado.fichas - 1, fichasAt: estado.fichasAt })
      .where(eq(users.id, userId));

    const res = await tx.insert(gameRounds).values({
      userId,
      juego: JUEGO,
      triviaMatchId: elegido,
      dificultad,
      equipoFiltro: equipo,
      servidaEl: ahora,
      venceEl: vence,
    });
    const id = (res as unknown as Array<{ insertId?: number }>)[0]?.insertId;
    if (!id) return { ok: false as const, error: "No se pudo abrir la jugada." };
    return { ok: true as const, rondaId: Number(id) };
  });
}

/** Un partido al azar que el usuario no haya jugado. Si ya los jugó todos, repite. */
async function elegirPartido(userId: number, dificultad: number, equipo: string | null): Promise<number | null> {
  const filtroEquipo = equipo
    ? sql`AND (equipo_a = ${equipo} OR equipo_b = ${equipo})`
    : sql``;

  for (const evitarRepetidos of [true, false]) {
    const sinRepetir = evitarRepetidos
      ? sql`AND id NOT IN (SELECT trivia_match_id FROM game_rounds WHERE user_id = ${userId})`
      : sql``;
    const filas = await db.execute(
      sql`SELECT id FROM trivia_matches WHERE dificultad = ${dificultad} ${filtroEquipo} ${sinRepetir} ORDER BY RAND() LIMIT 1`,
    );
    const lista = (filas as unknown as Array<Array<{ id: number }>>)[0] ?? [];
    if (lista[0]?.id) return Number(lista[0].id);
  }
  return null;
}

/** Corrige la respuesta y mueve el ELO. */
export async function responder(
  userId: number,
  rondaId: number,
  a: number,
  b: number,
  /** El navegador avisa que se le acabó el reloj de los 20 segundos. */
  avisoDeTiempo = false,
): Promise<Resolucion | null> {
  const ahora = new Date();

  const filas = await db
    .select({
      ronda: gameRounds,
      m: triviaMatches,
    })
    .from(gameRounds)
    .innerJoin(triviaMatches, eq(triviaMatches.id, gameRounds.triviaMatchId))
    .where(and(eq(gameRounds.id, rondaId), eq(gameRounds.userId, userId), eq(gameRounds.estado, "abierta")))
    .limit(1);

  const fila = filas[0];
  if (!fila) return null;
  const { ronda, m } = fila;

  // Dos relojes: el del navegador, que avisa a los 20 segundos, y el del
  // servidor, que tiene 3 segundos más de margen por la demora de la red.
  // El del servidor manda para rechazar respuestas tardías; el aviso del
  // navegador solo puede cerrar la jugada antes, nunca alargarla.
  const dentroDelMargen = ahora.getTime() <= ronda.venceEl.getTime();
  const aTiempo = dentroDelMargen && !avisoDeTiempo;
  const acerto = aTiempo && a === m.golesA && b === m.golesB;
  const delta = acerto ? premioDe(ronda.dificultad) : -castigoDe(ronda.dificultad);

  // El WHERE repite el estado: si llegaran dos respuestas juntas, solo una anota.
  const upd = await db
    .update(gameRounds)
    .set({
      estado: aTiempo ? "respondida" : "vencida",
      respondidaEl: ahora,
      respuestaA: a,
      respuestaB: b,
      acerto,
      eloDelta: delta,
    })
    .where(and(eq(gameRounds.id, rondaId), eq(gameRounds.estado, "abierta")));

  const tocadas = (upd as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
  if (tocadas === 0) return null;

  const eloNuevo = await anotar(db, userId, delta, acerto, ahora);

  return {
    acerto,
    porTiempo: !aTiempo,
    golesA: m.golesA,
    golesB: m.golesB,
    equipoA: m.equipoA,
    equipoB: m.equipoB,
    competicion: m.competicion,
    instancia: m.instancia,
    anio: m.anio,
    nota: m.nota,
    fuente: m.fuente,
    eloDelta: delta,
    eloNuevo,
  };
}

export type Puntaje = { elo: number; jugadas: number; aciertos: number };

export async function puntajeDe(userId: number): Promise<Puntaje> {
  const filas = await db
    .select({ elo: gameScores.elo, jugadas: gameScores.jugadas, aciertos: gameScores.aciertos })
    .from(gameScores)
    .where(and(eq(gameScores.userId, userId), eq(gameScores.juego, JUEGO)))
    .limit(1);
  return filas[0] ?? { elo: ELO_INICIAL, jugadas: 0, aciertos: 0 };
}

/** Equipos con suficientes partidos como para elegirlos en el filtro. */
export async function equiposDisponibles(dificultad: number): Promise<Array<{ equipo: string; n: number }>> {
  const filas = await db.execute(
    sql`SELECT equipo, COUNT(*) AS n FROM (
          SELECT equipo_a AS equipo FROM trivia_matches WHERE dificultad = ${dificultad}
          UNION ALL
          SELECT equipo_b AS equipo FROM trivia_matches WHERE dificultad = ${dificultad}
        ) x GROUP BY equipo HAVING n >= 2 ORDER BY n DESC, equipo ASC`,
  );
  const lista = (filas as unknown as Array<Array<{ equipo: string; n: number }>>)[0] ?? [];
  return lista.map((f) => ({ equipo: f.equipo, n: Number(f.n) }));
}

/** Cuántos partidos hay cargados, para avisar cuando todavía no hay nada. */
export async function cuantosPartidos(): Promise<number> {
  const filas = await db.select({ n: sql<number>`COUNT(*)` }).from(triviaMatches);
  return Number(filas[0]?.n ?? 0);
}

/** La última jugada cerrada, para mostrar cómo le fue al volver. */
export async function ultimaJugada(userId: number): Promise<Resolucion | null> {
  const filas = await db
    .select({ ronda: gameRounds, m: triviaMatches })
    .from(gameRounds)
    .innerJoin(triviaMatches, eq(triviaMatches.id, gameRounds.triviaMatchId))
    .where(eq(gameRounds.userId, userId))
    .orderBy(desc(gameRounds.id))
    .limit(1);

  const fila = filas[0];
  if (!fila || fila.ronda.estado === "abierta") return null;
  const { ronda, m } = fila;
  const { elo } = await puntajeDe(userId);

  return {
    acerto: Boolean(ronda.acerto),
    porTiempo: ronda.estado === "vencida",
    golesA: m.golesA,
    golesB: m.golesB,
    equipoA: m.equipoA,
    equipoB: m.equipoB,
    competicion: m.competicion,
    instancia: m.instancia,
    anio: m.anio,
    nota: m.nota,
    fuente: m.fuente,
    eloDelta: ronda.eloDelta ?? 0,
    eloNuevo: elo,
  };
}

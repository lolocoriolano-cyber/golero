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
import { db } from "@/lib/db";
import { gameRounds, triviaMatches } from "@/lib/db/schema";
import { anotar as anotarComun, cobrarFicha, puntajeDe as puntajeComun, type Puntaje } from "./puntaje";

/** Margen para que no pierda quien tiene internet lenta. */
const MARGEN_MS = 3000;
import {
  castigoDe,
  JUEGO,
  type PreguntaVisible,
  premioDe,
  type Resolucion,
  SEGUNDOS,
} from "./reglas";

export * from "./reglas";

// ---------------------------------------------------------------------------

/** El ELO de este juego, con las reglas comunes de lib/juegos/puntaje.ts. */
const anotar = (tx: typeof db, userId: number, delta: number, acerto: boolean, ahora: Date) =>
  anotarComun(tx, JUEGO, userId, delta, acerto, ahora);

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
  /** Si se elige un club, solo salen partidos de ese club. */
  club: string | null = null,
): Promise<InicioRonda> {
  if (![1, 2, 3].includes(dificultad)) return { ok: false, error: "Dificultad inválida." };

  const yaAbierta = await rondaAbierta(userId);
  if (yaAbierta) return { ok: true, rondaId: yaAbierta.rondaId };

  const elegido = await elegirPartido(userId, dificultad, club);
  if (!elegido) {
    return {
      ok: false,
      error: club ? `No tenemos partidos cargados de ${club}.` : "No tenemos partidos cargados en esa dificultad todavía.",
    };
  }

  const ahora = new Date();
  const vence = new Date(ahora.getTime() + SEGUNDOS * 1000 + MARGEN_MS);

  return db.transaction(async (tx) => {
    const problema = await cobrarFicha(tx, userId, ahora);
    if (problema) return { ok: false as const, error: problema };

    const res = await tx.insert(gameRounds).values({
      userId,
      juego: JUEGO,
      triviaMatchId: elegido.id,
      // Con un club elegido puede tocar un partido de otra dificultad: se
      // anota la del partido, que es la que define premio y castigo.
      dificultad: elegido.dificultad,
      servidaEl: ahora,
      venceEl: vence,
    });
    const id = (res as unknown as Array<{ insertId?: number }>)[0]?.insertId;
    if (!id) return { ok: false as const, error: "No se pudo abrir la jugada." };
    return { ok: true as const, rondaId: Number(id) };
  });
}

/**
 * Un partido al azar que el usuario no haya jugado. Si ya los jugó todos,
 * repite. Con un club elegido, primero busca en la dificultad pedida y, si
 * de ese club no hay, en cualquiera.
 */
async function elegirPartido(userId: number, dificultad: number, club: string | null): Promise<{ id: number; dificultad: number } | null> {
  const delClub = club ? sql`AND (equipo_a = ${club} OR equipo_b = ${club})` : sql``;
  const niveles = club ? [true, false] : [true];
  for (const mismaDificultad of niveles) {
    const nivel = mismaDificultad ? sql`AND dificultad = ${dificultad}` : sql``;
    for (const evitarRepetidos of [true, false]) {
      const sinRepetir = evitarRepetidos
        ? sql`AND id NOT IN (SELECT trivia_match_id FROM game_rounds WHERE user_id = ${userId})`
        : sql``;
      const filas = await db.execute(
        sql`SELECT id, dificultad FROM trivia_matches WHERE 1 = 1 ${nivel} ${delClub} ${sinRepetir} ORDER BY RAND() LIMIT 1`,
      );
      const lista = (filas as unknown as Array<Array<{ id: number; dificultad: number }>>)[0] ?? [];
      if (lista[0]?.id) return { id: Number(lista[0].id), dificultad: Number(lista[0].dificultad) };
    }
  }
  return null;
}

/** Los clubes con al menos `minimo` partidos cargados, para elegir de cuál jugar. */
export async function clubesConPartidos(minimo = 5): Promise<Array<{ nombre: string; partidos: number }>> {
  const filas = await db.execute(sql`
    SELECT equipo AS nombre, COUNT(*) AS partidos FROM (
      SELECT equipo_a AS equipo FROM trivia_matches
      UNION ALL
      SELECT equipo_b AS equipo FROM trivia_matches
    ) t
    GROUP BY equipo
    HAVING COUNT(*) >= ${minimo}
    ORDER BY equipo`);
  const lista = (filas as unknown as Array<Array<{ nombre: string; partidos: number }>>)[0] ?? [];
  return lista.map((f) => ({ nombre: String(f.nombre), partidos: Number(f.partidos) }));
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

export type { Puntaje };

export const puntajeDe = (userId: number): Promise<Puntaje> => puntajeComun(userId, JUEGO);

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

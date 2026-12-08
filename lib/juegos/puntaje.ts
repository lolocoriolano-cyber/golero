/**
 * Lo que comparten todos los minijuegos: cobrar la ficha y anotar el ELO.
 *
 * Cada juego tiene su propio ELO y sus propios rankings (la columna `juego`
 * los separa), pero las fichas son una sola bolsa para todos.
 */
import { and, eq, sql } from "drizzle-orm";
import { calcularFichas } from "@/lib/cuentas/fichas";
import { db } from "@/lib/db";
import { gamePeriodScores, gameScores, users } from "@/lib/db/schema";
import { periodosDe } from "./periodos";
import { ELO_INICIAL } from "./reglas";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0] | typeof db;

/** Suma el resultado de una jugada al total y a los rankings del período. */
export async function anotar(
  tx: Tx,
  juego: string,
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
      juego,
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
      .values({ userId, juego, tipo: p.tipo, clave: p.clave, elo: delta, jugadas: 1, aciertos: acierto })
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
    .where(and(eq(gameScores.userId, userId), eq(gameScores.juego, juego)))
    .limit(1);
  return fila[0]?.elo ?? ELO_INICIAL;
}

/**
 * Descuenta una ficha dentro de una transacción que ya tiene la fila del
 * usuario bloqueada. Devuelve un mensaje si no alcanza, o null si la cobró.
 */
export async function cobrarFicha(tx: Tx, userId: number, ahora: Date): Promise<string | null> {
  const filas = await tx
    .select({ fichas: users.fichas, fichasAt: users.fichasAt })
    .from(users)
    .where(eq(users.id, userId))
    .for("update")
    .limit(1);

  const u = filas[0];
  if (!u) return "La cuenta no existe.";

  const estado = calcularFichas(u.fichas, u.fichasAt, ahora);
  if (estado.fichas < 1) {
    if (estado.cambio) {
      await tx.update(users).set({ fichas: estado.fichas, fichasAt: estado.fichasAt }).where(eq(users.id, userId));
    }
    return "Te quedaste sin fichas. Esperá a la próxima recarga.";
  }

  await tx
    .update(users)
    .set({ fichas: estado.fichas - 1, fichasAt: estado.fichasAt })
    .where(eq(users.id, userId));
  return null;
}

export type Puntaje = { elo: number; jugadas: number; aciertos: number };

export async function puntajeDe(userId: number, juego: string): Promise<Puntaje> {
  const filas = await db
    .select({ elo: gameScores.elo, jugadas: gameScores.jugadas, aciertos: gameScores.aciertos })
    .from(gameScores)
    .where(and(eq(gameScores.userId, userId), eq(gameScores.juego, juego)))
    .limit(1);
  return filas[0] ?? { elo: ELO_INICIAL, jugadas: 0, aciertos: 0 };
}

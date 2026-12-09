/**
 * Predicciones de partidos. Se puede predecir (y cambiar la predicción) solo
 * mientras el partido no empezó. Cuando termina, acertar el resultado exacto
 * da fichas, una sola vez: la liquidación marca `settled_at` en la misma
 * transacción que acredita las fichas.
 *
 * El resultado que cuenta es el marcador que trae la API (con alargue si lo
 * hubo; los penales no cuentan).
 */
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { db } from "@/lib/db";
import { matches, matchPredictions } from "@/lib/db/schema";
import { acreditarFichasTx } from "@/lib/cuentas/usuarios";
import { golesValidos, PREMIO_PREDICCION } from "./reglas";

export type Prediccion = { home: number; away: number; liquidada: boolean; fichas: number };

export async function prediccionDe(userId: number, matchId: number): Promise<Prediccion | null> {
  const [p] = await db
    .select()
    .from(matchPredictions)
    .where(and(eq(matchPredictions.userId, userId), eq(matchPredictions.matchId, matchId)));
  return p ? { home: p.homeGoals, away: p.awayGoals, liquidada: !!p.settledAt, fichas: p.reward } : null;
}

export async function guardarPrediccion(userId: number, matchId: number, home: number, away: number): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!golesValidos(home) || !golesValidos(away)) return { ok: false, error: "Los goles tienen que ser números de 0 a 20." };
  const [m] = await db.select({ status: matches.status, kickoffAt: matches.kickoffAt }).from(matches).where(eq(matches.id, matchId));
  if (!m) return { ok: false, error: "Ese partido no existe." };
  if (m.status !== "scheduled" || m.kickoffAt.getTime() <= Date.now()) return { ok: false, error: "El partido ya empezó: no se puede predecir." };

  const ahora = new Date();
  await db
    .insert(matchPredictions)
    .values({ userId, matchId, homeGoals: home, awayGoals: away, createdAt: ahora })
    .onDuplicateKeyUpdate({ set: { homeGoals: home, awayGoals: away, createdAt: ahora } });
  return { ok: true };
}

/**
 * Liquida las predicciones pendientes del usuario cuyos partidos ya terminaron.
 * Devuelve cuántas acertó y cuántas fichas ganó en esta pasada.
 */
export async function liquidarPredicciones(userId: number): Promise<{ acertadas: number; fichas: number }> {
  const pendientes = await db
    .select({
      matchId: matchPredictions.matchId,
      home: matchPredictions.homeGoals,
      away: matchPredictions.awayGoals,
      golesLocal: matches.homeGoals,
      golesVisitante: matches.awayGoals,
    })
    .from(matchPredictions)
    .innerJoin(matches, eq(matches.id, matchPredictions.matchId))
    .where(and(eq(matchPredictions.userId, userId), isNull(matchPredictions.settledAt), eq(matches.status, "finished"), isNotNull(matches.homeGoals), isNotNull(matches.awayGoals)))
    .limit(50);

  let acertadas = 0;
  let fichas = 0;
  for (const p of pendientes) {
    const acerto = p.golesLocal === p.home && p.golesVisitante === p.away;
    const premio = acerto ? PREMIO_PREDICCION : 0;
    const ganadas = await db.transaction(async (tx) => {
      // Solo una de las llamadas simultáneas logra marcarla como liquidada.
      const res = await tx
        .update(matchPredictions)
        .set({ settledAt: new Date(), reward: premio })
        .where(and(eq(matchPredictions.userId, userId), eq(matchPredictions.matchId, p.matchId), isNull(matchPredictions.settledAt)));
      const afectadas = (res as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
      if (afectadas === 0) return 0;
      if (premio > 0) await acreditarFichasTx(tx, userId, premio);
      return premio;
    });
    if (ganadas > 0) {
      acertadas++;
      fichas += ganadas;
    }
  }
  return { acertadas, fichas };
}

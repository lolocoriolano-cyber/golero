/**
 * Rankings de los minijuegos.
 *
 * Nunca se muestra el correo de nadie: si el jugador no puso un nombre para
 * mostrar, aparece como "Jugador 12". El correo es un dato privado y los
 * rankings los puede ver cualquiera.
 */
import { and, desc, eq, gt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { gamePeriodScores, gameScores, users } from "@/lib/db/schema";
import { JUEGO } from "./reglas";

export type FilaRanking = {
  puesto: number;
  userId: number;
  nombre: string;
  elo: number;
  jugadas: number;
  aciertos: number;
};

const nombreVisible = (id: number, propio: string | null) => propio?.trim() || `Jugador ${id}`;

export async function rankingPeriodo(
  tipo: "semana" | "mes",
  clave: string,
  limite = 30,
  juego: string = JUEGO,
): Promise<FilaRanking[]> {
  const filas = await db
    .select({
      userId: gamePeriodScores.userId,
      nombre: users.displayName,
      elo: gamePeriodScores.elo,
      jugadas: gamePeriodScores.jugadas,
      aciertos: gamePeriodScores.aciertos,
    })
    .from(gamePeriodScores)
    .innerJoin(users, eq(users.id, gamePeriodScores.userId))
    .where(
      and(
        eq(gamePeriodScores.juego, juego),
        eq(gamePeriodScores.tipo, tipo),
        eq(gamePeriodScores.clave, clave),
      ),
    )
    .orderBy(desc(gamePeriodScores.elo), desc(gamePeriodScores.aciertos))
    .limit(limite);

  return filas.map((f, i) => ({
    puesto: i + 1,
    userId: f.userId,
    nombre: nombreVisible(f.userId, f.nombre),
    elo: f.elo,
    jugadas: f.jugadas,
    aciertos: f.aciertos,
  }));
}

export async function rankingGeneral(limite = 30, juego: string = JUEGO): Promise<FilaRanking[]> {
  const filas = await db
    .select({
      userId: gameScores.userId,
      nombre: users.displayName,
      elo: gameScores.elo,
      jugadas: gameScores.jugadas,
      aciertos: gameScores.aciertos,
    })
    .from(gameScores)
    .innerJoin(users, eq(users.id, gameScores.userId))
    .where(and(eq(gameScores.juego, juego), gt(gameScores.jugadas, 0)))
    .orderBy(desc(gameScores.elo), desc(gameScores.aciertos))
    .limit(limite);

  return filas.map((f, i) => ({
    puesto: i + 1,
    userId: f.userId,
    nombre: nombreVisible(f.userId, f.nombre),
    elo: f.elo,
    jugadas: f.jugadas,
    aciertos: f.aciertos,
  }));
}

/** En qué puesto está el usuario, aunque no entre en la tabla que se muestra. */
export async function miPuestoPeriodo(
  userId: number,
  tipo: "semana" | "mes",
  clave: string,
  juego: string = JUEGO,
): Promise<{ puesto: number; elo: number; jugadas: number } | null> {
  const mios = await db
    .select({ elo: gamePeriodScores.elo, jugadas: gamePeriodScores.jugadas })
    .from(gamePeriodScores)
    .where(
      and(
        eq(gamePeriodScores.userId, userId),
        eq(gamePeriodScores.juego, juego),
        eq(gamePeriodScores.tipo, tipo),
        eq(gamePeriodScores.clave, clave),
      ),
    )
    .limit(1);

  const mio = mios[0];
  if (!mio) return null;

  const arriba = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(gamePeriodScores)
    .where(
      and(
        eq(gamePeriodScores.juego, juego),
        eq(gamePeriodScores.tipo, tipo),
        eq(gamePeriodScores.clave, clave),
        gt(gamePeriodScores.elo, mio.elo),
      ),
    );

  return { puesto: Number(arriba[0]?.n ?? 0) + 1, elo: mio.elo, jugadas: mio.jugadas };
}

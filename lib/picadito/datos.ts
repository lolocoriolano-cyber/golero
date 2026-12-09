/** Base de datos de «Picadito»: clubes para elegir, partidos y ranking. */
import { and, eq, gte, isNull, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { picaditoPartidos } from "@/lib/db/schema";
import { DURACION, GOLES_MAX, type Dificultad } from "./motor";

export type ClubElegible = { id: number; nombre: string; escudo: string; liga: string; slug?: string };

export { LIGAS_COPA } from "./ligas";

/** Ligas cuyos clubes se pueden elegir (las de primera con tabla). */
const LIGAS = [
  "liga-profesional-argentina", "brasileirao", "liga-uruguaya", "liga-chilena", "liga-colombiana", "liga-paraguaya",
  "liga-peruana", "liga-ecuatoriana", "liga-boliviana", "liga-venezolana", "liga-mx", "mls",
  "premier-league", "laliga", "serie-a", "bundesliga", "ligue-1", "primeira-liga", "eredivisie", "primera-nacional",
];

export async function clubesParaElegir(): Promise<ClubElegible[]> {
  const filas = (await db.execute(sql`
    SELECT t.id AS id, t.name AS nombre, t.logo_url AS escudo, MIN(c.name) AS liga, MIN(c.slug) AS slug, MIN(c.priority) AS prioridad
    FROM standings s
      JOIN teams t ON t.id = s.team_id
      JOIN competitions c ON c.id = s.competition_id
    WHERE c.slug IN (${sql.join(LIGAS.map((l) => sql`${l}`), sql`, `)}) AND t.logo_url IS NOT NULL AND t.logo_url <> ''
    GROUP BY t.id, t.name, t.logo_url
    ORDER BY prioridad ASC, t.name ASC
    LIMIT 800
  `)) as unknown as Array<Array<{ id: number; nombre: string; escudo: string; liga: string; slug: string }>>;
  return (filas[0] ?? []).map((f) => ({ id: Number(f.id), nombre: f.nombre, escudo: f.escudo, liga: f.liga, slug: f.slug }));
}

/** Puntos para el ranking según el resultado y la dificultad. */
export function puntosDe(dificultad: Dificultad, favor: number, contra: number): number {
  const victoria = { facil: 1, normal: 3, dificil: 5 }[dificultad];
  const empate = { facil: 0, normal: 1, dificil: 2 }[dificultad];
  return favor > contra ? victoria : favor === contra ? empate : 0;
}

/** Tope de partidos con puntos por día, para que el ranking premie jugar bien y no solo jugar mucho. */
export const MAX_POR_DIA = 30;

export async function empezarPartido(userId: number, porEquipo: 1 | 2, dificultad: Dificultad, clubId: number | null): Promise<number> {
  const r = await db.insert(picaditoPartidos).values({ userId, porEquipo, dificultad, clubId, startedAt: new Date() });
  return Number((r as unknown as Array<{ insertId?: number }>)[0]?.insertId ?? 0);
}

/**
 * Cierra un partido. Se rechaza si no pasó el tiempo de un partido entero
 * (3 minutos), si ya estaba cerrado o si los goles no tienen sentido.
 */
export async function terminarPartido(userId: number, id: number, favor: number, contra: number): Promise<{ ok: true; puntos: number; tope: boolean } | { ok: false; error: string }> {
  if (![favor, contra].every((g) => Number.isInteger(g) && g >= 0 && g <= 40)) return { ok: false, error: "Resultado inválido." };
  const [p] = await db
    .select()
    .from(picaditoPartidos)
    .where(and(eq(picaditoPartidos.id, id), eq(picaditoPartidos.userId, userId), isNull(picaditoPartidos.finishedAt)));
  if (!p) return { ok: false, error: "Ese partido no existe o ya se guardó." };
  const segundos = (Date.now() - new Date(p.startedAt).getTime()) / 1000;
  // Termina a los 3 minutos o cuando alguien llega a 5: en ese caso, cada gol
  // lleva al menos unos segundos (más los 2 del festejo).
  const llegoAlMax = Math.max(favor, contra) === GOLES_MAX && Math.min(favor, contra) < GOLES_MAX;
  const minimo = llegoAlMax ? Math.min(DURACION - 5, 8 + 5 * (favor + contra)) : DURACION - 5;
  if (segundos < minimo) return { ok: false, error: "El partido no duró lo que tiene que durar." };
  if (Math.max(favor, contra) > GOLES_MAX) return { ok: false, error: "Resultado inválido." };
  if (segundos > 3 * 60 * 60) return { ok: false, error: "Ese partido quedó abierto demasiado tiempo." };

  const hoy = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const [{ n }] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(picaditoPartidos)
    .where(and(eq(picaditoPartidos.userId, userId), gte(picaditoPartidos.finishedAt, hoy), sql`${picaditoPartidos.puntos} > 0`));
  const tope = Number(n) >= MAX_POR_DIA;
  const puntos = tope ? 0 : puntosDe(p.dificultad as Dificultad, favor, contra);
  await db.update(picaditoPartidos).set({ finishedAt: new Date(), golesFavor: favor, golesContra: contra, puntos }).where(eq(picaditoPartidos.id, id));
  return { ok: true, puntos, tope };
}

export type FilaRanking = { puesto: number; usuario: string; puntos: number; ganados: number; jugados: number; goles: number };

export async function rankingPicadito(limite = 30): Promise<FilaRanking[]> {
  const filas = (await db.execute(sql`
    SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario,
           SUM(p.puntos) AS puntos,
           SUM(p.goles_favor > p.goles_contra) AS ganados,
           COUNT(*) AS jugados,
           SUM(p.goles_favor) AS goles
    FROM picadito_partidos p
      JOIN users u ON u.id = p.user_id
    WHERE p.finished_at IS NOT NULL
    GROUP BY p.user_id, u.username, u.display_name
    HAVING SUM(p.puntos) > 0
    ORDER BY puntos DESC, ganados DESC
    LIMIT ${limite}
  `)) as unknown as Array<Array<{ usuario: string; puntos: number; ganados: number; jugados: number; goles: number }>>;
  return (filas[0] ?? []).map((f, i) => ({ puesto: i + 1, usuario: f.usuario, puntos: Number(f.puntos), ganados: Number(f.ganados), jugados: Number(f.jugados), goles: Number(f.goles) }));
}

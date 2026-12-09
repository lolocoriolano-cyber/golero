/** Base de datos de «Carrera de futbolista»: el pool de clubes, la carrera en curso y el ranking. */
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { careerResults, careerRuns } from "@/lib/db/schema";
import { nombreSirve } from "@/lib/duelos/reglas";
import { carreraNueva, firmar, FUERZA_LIGA, fuerzaClub, puntosCarrera, type Carrera, type ClubBase } from "./reglas";

export const MIN_CLUBES = 24;

/** Clubes reales de las ligas que tenemos con tabla, con su fuerza según liga y puesto. */
export async function poolDeClubes(): Promise<ClubBase[]> {
  const slugs = Object.keys(FUERZA_LIGA);
  const filas = (await db.execute(sql`
    SELECT c.slug AS slug, c.name AS liga, s.team_id AS id, t.name AS nombre, t.logo_url AS escudo,
           s.position AS puesto, s.group_name AS grupo, s.season AS season
    FROM standings s
      JOIN competitions c ON c.id = s.competition_id
      JOIN teams t ON t.id = s.team_id
    WHERE s.season = (SELECT MAX(s2.season) FROM standings s2 WHERE s2.competition_id = s.competition_id)
  `)) as unknown as Array<Array<{ slug: string; liga: string; id: number; nombre: string; escudo: string | null; puesto: number; grupo: string; season: number }>>;
  const lista = (filas[0] ?? []).filter((f) => slugs.includes(f.slug) && nombreSirve(f.nombre));

  // Tamaño de cada tabla (liga + grupo), para el puesto relativo.
  const tam = new Map<string, number>();
  for (const f of lista) tam.set(`${f.slug}|${f.grupo}`, (tam.get(`${f.slug}|${f.grupo}`) ?? 0) + 1);

  const vistos = new Map<number, ClubBase>();
  for (const f of lista) {
    const n = tam.get(`${f.slug}|${f.grupo}`) ?? 1;
    const rel = n > 1 ? (f.puesto - 1) / (n - 1) : 0.5;
    const club: ClubBase = { id: f.id, nombre: f.nombre, escudo: f.escudo, liga: f.liga, fuerza: fuerzaClub(f.slug, rel) };
    const previo = vistos.get(f.id);
    if (!previo || club.fuerza > previo.fuerza) vistos.set(f.id, club);
  }
  return [...vistos.values()];
}

export async function carreraActual(userId: number): Promise<Carrera | null> {
  const [r] = await db.select().from(careerRuns).where(eq(careerRuns.userId, userId));
  if (!r) return null;
  try {
    return JSON.parse(r.state) as Carrera;
  } catch {
    return null;
  }
}

async function guardar(userId: number, c: Carrera, registrada: boolean) {
  const ahora = new Date();
  const state = JSON.stringify(c);
  await db
    .insert(careerRuns)
    .values({ userId, state, recorded: registrada, updatedAt: ahora })
    .onDuplicateKeyUpdate({ set: { state, recorded: registrada, updatedAt: ahora } });
}

export async function empezarCarrera(userId: number): Promise<{ ok: true; carrera: Carrera } | { ok: false; error: string }> {
  const pool = await poolDeClubes();
  if (pool.length < MIN_CLUBES) return { ok: false, error: "Todavía no hay suficientes clubes cargados para armar la carrera. Probá más tarde." };
  const c = carreraNueva(pool, Math.random);
  if (!c.ofertas || c.ofertas.length < 3) return { ok: false, error: "No se pudieron armar ofertas de clubes." };
  await guardar(userId, c, false);
  return { ok: true, carrera: c };
}

export async function firmarOferta(userId: number, indice: number): Promise<{ ok: true; carrera: Carrera } | { ok: false; error: string }> {
  const c = await carreraActual(userId);
  if (!c || c.terminada || !c.ofertas) return { ok: false, error: "No hay una oferta para elegir." };
  const oferta = c.ofertas[indice];
  if (!oferta) return { ok: false, error: "Esa oferta no existe." };

  const pool = await poolDeClubes();
  const sig = firmar(c, oferta, pool, Math.random);
  if (!sig.terminada && (!sig.ofertas || sig.ofertas.length === 0)) return { ok: false, error: "No se pudieron armar nuevas ofertas." };

  if (sig.terminada) {
    await db.insert(careerResults).values({
      userId,
      goals: sig.goles,
      peak: sig.maxima,
      clubs: sig.clubes,
      score: puntosCarrera(sig),
      endedAt: new Date(),
    });
    await guardar(userId, sig, true);
  } else {
    await guardar(userId, sig, false);
  }
  return { ok: true, carrera: sig };
}

export async function abandonarCarrera(userId: number): Promise<void> {
  await db.delete(careerRuns).where(eq(careerRuns.userId, userId));
}

export type FilaRanking = { puesto: number; usuario: string; puntos: number; goles: number; maxima: number; clubes: number };

/** Las mejores carreras: la mejor de cada usuario. */
export async function rankingCarreras(limite = 20): Promise<FilaRanking[]> {
  const filas = (await db.execute(sql`
    SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario, r.score AS puntos, r.goals AS goles, r.peak AS maxima, r.clubs AS clubes
    FROM career_results r
      JOIN users u ON u.id = r.user_id
    WHERE r.id = (SELECT r2.id FROM career_results r2 WHERE r2.user_id = r.user_id ORDER BY r2.score DESC, r2.id ASC LIMIT 1)
    ORDER BY r.score DESC, r.id ASC
    LIMIT ${limite}
  `)) as unknown as Array<Array<{ usuario: string; puntos: number; goles: number; maxima: number; clubes: number }>>;
  return (filas[0] ?? []).map((f, i) => ({ puesto: i + 1, usuario: f.usuario, puntos: Number(f.puntos), goles: Number(f.goles), maxima: Number(f.maxima), clubes: Number(f.clubes) }));
}

export async function mejorDe(userId: number): Promise<number | null> {
  const [f] = await db.select({ m: sql<number>`MAX(${careerResults.score})` }).from(careerResults).where(eq(careerResults.userId, userId));
  return f?.m === null || f?.m === undefined ? null : Number(f.m);
}

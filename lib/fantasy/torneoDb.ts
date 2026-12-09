/** Base de datos del torneo offline del Fantasy. */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { acreditarFichasTx } from "@/lib/cuentas/usuarios";
import { cobrarFicha } from "@/lib/juegos/puntaje";
import { cargarPlantel } from "./fantasy";
import { plantelVacio } from "./reglas";
import { rondasGanadas, siguiente, torneoNuevo, type Torneo } from "./torneo";

export const COSTO_FICHAS = 1;
export const PREMIO_CAMPEON = 3;

type Res = { ok: true; torneo: Torneo | null } | { ok: false; error: string };
const filas = <T>(r: unknown): T[] => ((r as unknown as Array<T[]>)[0] ?? []) as T[];

export async function torneoActual(userId: number): Promise<Torneo | null> {
  const r = filas<{ state: string }>(await db.execute(sql`SELECT state FROM fantasy_torneos WHERE user_id = ${userId}`))[0];
  if (!r) return null;
  try {
    return JSON.parse(r.state) as Torneo;
  } catch {
    return null;
  }
}

export async function empezarTorneo(userId: number): Promise<Res> {
  const actual = await torneoActual(userId);
  if (actual && !actual.terminado) return { ok: false, error: "Ya tenés un torneo en juego." };
  const { resultado } = await cargarPlantel(userId);
  if (!resultado.completo) return { ok: false, error: "Completá tu equipo (11 titulares y DT) para jugar." };
  const t = torneoNuevo(resultado.valoracion, Math.random);
  return db.transaction(async (tx) => {
    const problema = await cobrarFicha(tx, userId, new Date());
    if (problema) return { ok: false as const, error: problema };
    // Al empezar el torneo el equipo se usa y queda vacío: el próximo se arma de cero.
    await tx.execute(sql`UPDATE fantasy_teams SET squad = ${JSON.stringify(plantelVacio())}, points = 0, updated_at = ${new Date()} WHERE user_id = ${userId}`);
    await tx.execute(sql`
      INSERT INTO fantasy_torneos (user_id, state, recorded, updated_at) VALUES (${userId}, ${JSON.stringify(t)}, 0, ${new Date()})
      ON DUPLICATE KEY UPDATE state = VALUES(state), recorded = 0, updated_at = VALUES(updated_at)`);
    return { ok: true as const, torneo: t };
  });
}

export async function jugarSiguiente(userId: number): Promise<Res> {
  return db.transaction(async (tx) => {
    const r = filas<{ state: string; recorded: number }>(await tx.execute(sql`SELECT state, recorded FROM fantasy_torneos WHERE user_id = ${userId} FOR UPDATE`))[0];
    if (!r) return { ok: false as const, error: "No tenés un torneo en juego." };
    const t = JSON.parse(r.state) as Torneo;
    if (t.terminado) return { ok: false as const, error: "El torneo ya terminó." };
    const sig = siguiente(t, Math.random);
    const registrar = sig.terminado && !Number(r.recorded);
    await tx.execute(sql`UPDATE fantasy_torneos SET state = ${JSON.stringify(sig)}, recorded = ${registrar || Number(r.recorded) ? 1 : 0}, updated_at = ${new Date()} WHERE user_id = ${userId}`);
    if (registrar) {
      await tx.execute(sql`INSERT INTO fantasy_resultados (user_id, valoracion, rondas, campeon, ended_at) VALUES (${userId}, ${sig.valoracion}, ${rondasGanadas(sig)}, ${sig.campeon ? 1 : 0}, ${new Date()})`);
      if (sig.campeon) await acreditarFichasTx(tx, userId, PREMIO_CAMPEON);
    }
    return { ok: true as const, torneo: sig };
  });
}

export async function abandonarTorneo(userId: number): Promise<void> {
  await db.execute(sql`DELETE FROM fantasy_torneos WHERE user_id = ${userId}`);
}

export type FilaCampeones = { puesto: number; usuario: string; campeonatos: number; torneos: number; mejor: number };
export async function rankingTorneos(limite = 20): Promise<FilaCampeones[]> {
  const rows = filas<{ usuario: string; campeonatos: number; torneos: number; mejor: number }>(
    await db.execute(sql`
      SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario, SUM(r.campeon) AS campeonatos, COUNT(*) AS torneos, MAX(r.rondas) AS mejor
      FROM fantasy_resultados r JOIN users u ON u.id = r.user_id
      GROUP BY r.user_id, u.username, u.display_name
      ORDER BY campeonatos DESC, mejor DESC, torneos ASC LIMIT ${limite}`),
  );
  return rows.map((f, i) => ({ puesto: i + 1, usuario: f.usuario, campeonatos: Number(f.campeonatos), torneos: Number(f.torneos), mejor: Number(f.mejor) }));
}

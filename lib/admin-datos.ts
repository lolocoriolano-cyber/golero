/** Lo que muestra el panel de administración. Todo sale de la base; no gasta consultas de la API. */
import { desc, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { syncRuns } from "@/lib/db/schema";

const filas = <T>(r: unknown) => ((r as Array<T[]>)[0] ?? []) as T[];
const uno = async <T>(q: ReturnType<typeof sql>) => filas<T>(await db.execute(q))[0];

export async function resumen() {
  const [usuarios, competiciones, partidos, noticias, api] = await Promise.all([
    uno<{ total: number; hoy: number; semana: number; activos: number; conUsuario: number }>(sql`
      SELECT COUNT(*) AS total,
        SUM(created_at >= CURDATE()) AS hoy,
        SUM(created_at >= NOW() - INTERVAL 7 DAY) AS semana,
        SUM(last_login_at >= NOW() - INTERVAL 7 DAY) AS activos,
        SUM(username IS NOT NULL) AS conUsuario
      FROM users`),
    uno<{ total: number; conTabla: number; conLogo: number }>(sql`
      SELECT COUNT(*) AS total,
        SUM((SELECT COUNT(*) FROM standings s WHERE s.competition_id = c.id) > 0) AS conTabla,
        SUM(c.logo_url IS NOT NULL AND c.logo_url <> '') AS conLogo
      FROM competitions c`),
    uno<{ total: number; terminados: number; enVivo: number; conEstadisticas: number }>(sql`
      SELECT COUNT(*) AS total, SUM(status = 'finished') AS terminados, SUM(status = 'live') AS enVivo,
        (SELECT COUNT(DISTINCT match_id) FROM match_stats) AS conEstadisticas
      FROM matches`),
    uno<{ total: number; ultima: Date | null }>(sql`SELECT COUNT(*) AS total, MAX(fetched_at) AS ultima FROM news`),
    uno<{ usadas: number | null; limite: number | null }>(sql`
      SELECT used AS usadas, daily_limit AS limite FROM api_budget ORDER BY day DESC LIMIT 1`),
  ]);
  return { usuarios, competiciones, partidos, noticias, api };
}

/** Consultas a la API por tarea en las últimas 24 horas, y cuántas fallaron. */
export async function porTarea() {
  return filas<{ task: string; corridas: number; consultas: number; fallidas: number; ultima: Date }>(
    await db.execute(sql`
      SELECT task, COUNT(*) AS corridas, COALESCE(SUM(requests), 0) AS consultas,
        SUM(ok = 0 AND finished_at IS NOT NULL) AS fallidas, MAX(started_at) AS ultima
      FROM sync_runs WHERE started_at >= NOW() - INTERVAL 1 DAY
      GROUP BY task ORDER BY consultas DESC`),
  );
}

export async function erroresRecientes(limite = 15) {
  return db
    .select({ task: syncRuns.task, startedAt: syncRuns.startedAt, message: syncRuns.message })
    .from(syncRuns)
    .where(sql`${syncRuns.ok} = 0 AND ${syncRuns.finishedAt} IS NOT NULL`)
    .orderBy(desc(syncRuns.startedAt))
    .limit(limite);
}

/** Últimas cuentas, o las que coinciden con la búsqueda (correo, usuario o nombre). */
export async function cuentas(buscar: string, limite = 30) {
  const b = buscar.trim().toLowerCase();
  const filtro = b ? sql`WHERE u.email LIKE ${`%${b}%`} OR u.username LIKE ${`%${b}%`} OR u.display_name LIKE ${`%${b}%`}` : sql``;
  return filas<{
    id: number;
    email: string;
    username: string | null;
    displayName: string | null;
    fichas: number;
    createdAt: Date;
    lastLoginAt: Date | null;
    equipo: string | null;
  }>(
    await db.execute(sql`
      SELECT u.id, u.email, u.username, u.display_name AS displayName, u.fichas, u.created_at AS createdAt,
        u.last_login_at AS lastLoginAt, t.name AS equipo
      FROM users u LEFT JOIN teams t ON t.id = u.favorite_team_id
      ${filtro}
      ORDER BY u.created_at DESC LIMIT ${limite}`),
  );
}

/** Competiciones con sus datos cargados, para ver qué falta. */
export async function estadoCompeticiones() {
  return filas<{ name: string; slug: string; season: number | null; filas: number; partidos: number; terminados: number }>(
    await db.execute(sql`
      SELECT c.name, c.slug, c.season,
        (SELECT COUNT(*) FROM standings s WHERE s.competition_id = c.id) AS filas,
        (SELECT COUNT(*) FROM matches m WHERE m.competition_id = c.id) AS partidos,
        (SELECT COUNT(*) FROM matches m WHERE m.competition_id = c.id AND m.status = 'finished') AS terminados
      FROM competitions c ORDER BY c.priority`),
  );
}

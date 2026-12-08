import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/** El plan se mide por día UTC, igual que las tareas programadas de Hostinger. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** El límite configurado en el servidor. Es solo el punto de partida. */
export function dailyLimit(): number {
  const n = Number(process.env.HIGHLIGHTLY_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 100;
}

/**
 * El límite que vale hoy. La API dice en cada respuesta cuál es el límite
 * del plan (ver anotarCabeceras), y eso queda guardado en api_budget. Así,
 * al cambiar de plan en Highlightly el sitio se entera solo, sin tocar la
 * configuración del servidor. Un día nuevo arranca con el último límite visto.
 */
export async function limiteVigente(): Promise<number> {
  const rows = await db.execute(sql`SELECT daily_limit FROM api_budget ORDER BY day DESC LIMIT 1`);
  const ultimo = (rows as unknown as Array<Array<{ daily_limit: number }>>)[0]?.[0]?.daily_limit;
  return Math.max(dailyLimit(), Number(ultimo ?? 0));
}

/**
 * Copia lo que la API informa en sus cabeceras: límite del plan y consultas
 * que quedan. La cuenta de Highlightly es la que manda; la nuestra se
 * corrige con la suya.
 */
export async function anotarCabeceras(limite: string | null, restantes: string | null) {
  const lim = Number(limite);
  const rest = Number(restantes);
  if (!limite || !Number.isFinite(lim) || lim <= 0) return;
  const day = today();
  if (restantes && Number.isFinite(rest) && rest >= 0) {
    const usado = Math.max(0, lim - rest);
    await db.execute(
      sql`INSERT INTO api_budget (day, used, daily_limit, updated_at)
          VALUES (${day}, ${usado}, ${lim}, NOW())
          ON DUPLICATE KEY UPDATE daily_limit = ${lim}, used = ${usado}, updated_at = NOW()`,
    );
  } else {
    await db.execute(
      sql`INSERT INTO api_budget (day, used, daily_limit, updated_at)
          VALUES (${day}, 0, ${lim}, NOW())
          ON DUPLICATE KEY UPDATE daily_limit = ${lim}, updated_at = NOW()`,
    );
  }
}

export class BudgetExhausted extends Error {
  constructor(day: string, limit: number) {
    super(`Presupuesto agotado: se usaron ${limit} de ${limit} consultas del ${day}`);
    this.name = "BudgetExhausted";
  }
}

/**
 * Reserva una consulta antes de pedirla. Es una sola sentencia condicional,
 * así que dos procesos simultáneos nunca pasan del límite.
 * Devuelve false si no queda presupuesto.
 */
export async function reserveRequest(): Promise<boolean> {
  const day = today();
  const limit = await limiteVigente();

  // Solo crea la fila del día; el límite de una fila existente lo corrige
  // anotarCabeceras con lo que dice la API.
  await db.execute(
    sql`INSERT IGNORE INTO api_budget (day, used, daily_limit, updated_at)
        VALUES (${day}, 0, ${limit}, NOW())`,
  );

  const result = await db.execute(
    sql`UPDATE api_budget SET used = used + 1, updated_at = NOW()
        WHERE day = ${day} AND used < daily_limit`,
  );

  // mysql2 devuelve affectedRows en el primer elemento del resultado
  const affected = (result as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
  return affected > 0;
}

/** El límite de hoy tal como quedó anotado (o el último visto, si hoy todavía no hay fila). */
export async function limiteHoy(): Promise<number> {
  const rows = await db.execute(sql`SELECT daily_limit FROM api_budget WHERE day = ${today()}`);
  const row = (rows as unknown as Array<Array<{ daily_limit: number }>>)[0]?.[0];
  return row ? Number(row.daily_limit) : limiteVigente();
}

/** Cuánto queda hoy, para que el planificador decida qué tareas corre. */
export async function remaining(): Promise<number> {
  const day = today();
  const rows = await db.execute(
    sql`SELECT used, daily_limit FROM api_budget WHERE day = ${day}`,
  );
  const row = (rows as unknown as Array<Array<{ used: number; daily_limit: number }>>)[0]?.[0];
  if (!row) return limiteVigente();
  return Math.max(0, row.daily_limit - row.used);
}

import { sql } from "drizzle-orm";
import { db } from "@/lib/db";

/** El plan se mide por día UTC, igual que las tareas programadas de Hostinger. */
export function today(): string {
  return new Date().toISOString().slice(0, 10);
}

export function dailyLimit(): number {
  const n = Number(process.env.HIGHLIGHTLY_DAILY_LIMIT);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 100;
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
  const limit = dailyLimit();

  await db.execute(
    sql`INSERT INTO api_budget (day, used, daily_limit, updated_at)
        VALUES (${day}, 0, ${limit}, NOW())
        ON DUPLICATE KEY UPDATE daily_limit = ${limit}`,
  );

  const result = await db.execute(
    sql`UPDATE api_budget SET used = used + 1, updated_at = NOW()
        WHERE day = ${day} AND used < daily_limit`,
  );

  // mysql2 devuelve affectedRows en el primer elemento del resultado
  const affected = (result as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
  return affected > 0;
}

/** Cuánto queda hoy, para que el planificador decida qué tareas corre. */
export async function remaining(): Promise<number> {
  const day = today();
  const limit = dailyLimit();
  const rows = await db.execute(
    sql`SELECT used, daily_limit FROM api_budget WHERE day = ${day}`,
  );
  const row = (rows as unknown as Array<Array<{ used: number; daily_limit: number }>>)[0]?.[0];
  if (!row) return limit;
  return Math.max(0, row.daily_limit - row.used);
}

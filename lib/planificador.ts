import { and, eq, gte, sql } from "drizzle-orm";
import { remaining, today } from "@/lib/api/budget";
import { db } from "@/lib/db";
import { competitions, syncRuns } from "@/lib/db/schema";
import { competicionesEnJuego } from "@/lib/sync";

export const TAREAS = ["discover", "matches", "live", "standings", "historico", "eventos"] as const;
export type Tarea = (typeof TAREAS)[number];

/** Cuántas consultas puede gastar cada tarea por día. */
export const CUOTAS: Record<Tarea, number> = {
  discover: 20,
  matches: 6,
  standings: 16,
  live: 30,
  historico: 30,
  eventos: 20,
};

/** Cada cuánto conviene repetir cada tarea, en milisegundos. */
export const INTERVALOS: Record<Tarea, number> = {
  discover: 7 * 24 * 60 * 60 * 1000,
  matches: 3 * 60 * 60 * 1000,
  standings: 60 * 60 * 1000,
  live: 2 * 60 * 1000,
  historico: 0, // al final de la lista: usan lo que sobre
  eventos: 0,
};

/** Margen que nunca se gasta, para reintentos. */
export const RESERVA = 4;

async function gastadoHoy(task: string): Promise<number> {
  const desde = new Date(`${today()}T00:00:00.000Z`);
  const filas = await db
    .select({ total: sql<number>`COALESCE(SUM(requests), 0)` })
    .from(syncRuns)
    .where(and(eq(syncRuns.task, task), gte(syncRuns.startedAt, desde)));
  return Number(filas[0]?.total ?? 0);
}

async function desdeUltima(task: string): Promise<number> {
  const filas = await db
    .select({ ultima: sql<Date | null>`MAX(started_at)` })
    .from(syncRuns)
    .where(and(eq(syncRuns.task, task), eq(syncRuns.ok, true)));
  const ultima = filas[0]?.ultima;
  if (!ultima) return Number.POSITIVE_INFINITY;
  return Date.now() - new Date(ultima).getTime();
}

async function hayCompeticiones(): Promise<number> {
  const filas = await db.select({ n: sql<number>`COUNT(*)` }).from(competitions);
  return Number(filas[0]?.n ?? 0);
}

/**
 * Elige la tarea más atrasada que todavía tenga cuota y presupuesto.
 * Esta es la única copia de la lógica: la usan la ruta /api/cron y el
 * script de línea de comandos, para que no se desincronicen.
 */
export async function elegirTarea(): Promise<Tarea | null> {
  if ((await hayCompeticiones()) === 0) return "discover";
  if ((await remaining()) <= RESERVA) return null;

  const enJuego = (await competicionesEnJuego()).length > 0;
  const candidatas: Tarea[] = enJuego
    ? ["live", "matches", "standings", "discover", "historico", "eventos"]
    : ["matches", "standings", "discover", "historico", "eventos"];

  for (const t of candidatas) {
    if ((await gastadoHoy(t)) >= CUOTAS[t]) continue;
    if ((await desdeUltima(t)) >= INTERVALOS[t]) return t;
  }
  return null;
}

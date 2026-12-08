/**
 * Sincronizador. Pensado para una tarea programada de Hostinger:
 *   node --env-file=.../.env .../scripts/sync.js --task=auto
 *
 * `auto` decide qué hacer según la hora, lo que ya se gastó del plan y si hay
 * partidos en juego. Las cuotas por tarea evitan que el vivo se coma el día.
 */
import { and, eq, gte, sql } from "drizzle-orm";
import { remaining, today } from "@/lib/api/budget";
import { db } from "@/lib/db";
import { competitions, syncRuns } from "@/lib/db/schema";
import {
  competicionMasVieja,
  competicionesEnJuego,
  discoverCompetitions,
  runTask,
  syncLive,
  syncMatchesForDate,
  syncStandings,
} from "@/lib/sync";

/** Cuántas consultas puede gastar cada tarea por día. */
const CUOTAS = { discover: 20, matches: 8, standings: 16, live: 60 } as const;

/** Cada cuánto conviene repetir cada tarea, en milisegundos. */
const INTERVALOS = {
  discover: 7 * 24 * 60 * 60 * 1000,
  matches: 3 * 60 * 60 * 1000,
  standings: 60 * 60 * 1000,
  live: 2 * 60 * 1000,
} as const;

const RESERVA = 4; // nunca se gasta hasta el fondo: queda margen para reintentos

type Tarea = keyof typeof CUOTAS | "auto";

async function gastadoHoy(task: string): Promise<number> {
  const desde = new Date(`${today()}T00:00:00.000Z`);
  const filas = await db
    .select({ total: sql<number>`COALESCE(SUM(requests), 0)` })
    .from(syncRuns)
    .where(and(eq(syncRuns.task, task), gte(syncRuns.startedAt, desde)));
  return Number(filas[0]?.total ?? 0);
}

async function hayCompetencias(): Promise<number> {
  const filas = await db.select({ n: sql<number>`COUNT(*)` }).from(competitions);
  return Number(filas[0]?.n ?? 0);
}

/** Milisegundos desde la última corrida que terminó bien. */
async function desdeUltima(task: string): Promise<number> {
  const filas = await db
    .select({ ultima: sql<Date | null>`MAX(started_at)` })
    .from(syncRuns)
    .where(and(eq(syncRuns.task, task), eq(syncRuns.ok, true)));
  const ultima = filas[0]?.ultima;
  if (!ultima) return Number.POSITIVE_INFINITY;
  return Date.now() - new Date(ultima).getTime();
}

/**
 * Elige la tarea más atrasada que todavía tenga cuota. El orden importa:
 * el vivo va primero porque es lo que el visitante nota.
 */
async function elegirTarea(): Promise<Exclude<Tarea, "auto"> | null> {
  if ((await hayCompetencias()) === 0) return "discover";

  if ((await remaining()) <= RESERVA) return null;

  const enJuego = (await competicionesEnJuego()).length > 0;
  const candidatas: Array<Exclude<Tarea, "auto">> = enJuego
    ? ["live", "matches", "standings"]
    : ["matches", "standings"];

  for (const t of candidatas) {
    if ((await gastadoHoy(t)) >= CUOTAS[t]) continue;
    if ((await desdeUltima(t)) >= INTERVALOS[t]) return t;
  }
  return null;
}

async function correr(tarea: Exclude<Tarea, "auto">) {
  switch (tarea) {
    case "discover":
      return runTask("discover", (c) => discoverCompetitions(c));
    case "matches": {
      const hoy = new Date().toISOString().slice(0, 10);
      return runTask("matches", (c) => syncMatchesForDate(hoy, c));
    }
    case "live":
      return runTask("live", (c) => syncLive(c));
    case "standings": {
      const comp = await competicionMasVieja();
      if (!comp) return { ok: true as const, resultado: "sin competiciones", requests: 0 };
      const season = comp.season ?? new Date().getUTCFullYear();
      return runTask("standings", (c) => syncStandings(comp.id, season, c));
    }
  }
}

async function main() {
  const arg = process.argv.find((a) => a.startsWith("--task="));
  const pedida = (arg?.split("=")[1] ?? "auto") as Tarea;

  const tarea = pedida === "auto" ? await elegirTarea() : pedida;
  if (!tarea) {
    console.log(`nada que hacer; quedan ${await remaining()} consultas hoy`);
    return;
  }

  console.log(`tarea: ${tarea}`);
  const r = await correr(tarea);
  console.log(JSON.stringify(r, null, 2));
  console.log(`quedan ${await remaining()} consultas hoy`);
  if (!r.ok && !("agotado" in r && r.agotado)) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { pool } = await import("@/lib/db");
    await pool.end();
  });

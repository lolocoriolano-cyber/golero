import { and, eq, gte, isNull, or, sql } from "drizzle-orm";
import { limiteHoy, remaining, today } from "@/lib/api/budget";
import { db } from "@/lib/db";
import { competitions, syncRuns } from "@/lib/db/schema";
import { competicionesEnJuego } from "@/lib/sync";
import { competitions as semilla } from "@/lib/site";

export const TAREAS = ["discover", "matches", "live", "standings", "temporada", "historico", "eventos", "planteles", "formaciones"] as const;
export type Tarea = (typeof TAREAS)[number];

/**
 * Desde cuántas consultas diarias se considera un plan grande. Con el plan
 * gratis (100) todo se raciona; con uno pago (Pro: 7.500) se trae cada liga
 * por separado y el vivo se refresca a cada minuto.
 */
export const PLAN_GRANDE = 1000;

/** Cuántas consultas puede gastar cada tarea por día con el plan gratis. */
export const CUOTAS: Record<Tarea, number> = {
  discover: 20,
  matches: 6,
  standings: 16,
  live: 30,
  temporada: 0, // solo con un plan grande
  historico: 30,
  eventos: 20,
  planteles: 0, // solo con un plan grande
  formaciones: 0, // solo con un plan grande
};

/** Cada cuánto conviene repetir cada tarea con el plan gratis, en milisegundos. */
export const INTERVALOS: Record<Tarea, number> = {
  discover: 7 * 24 * 60 * 60 * 1000,
  matches: 3 * 60 * 60 * 1000,
  standings: 60 * 60 * 1000,
  live: 2 * 60 * 1000,
  temporada: 0,
  historico: 0, // al final de la lista: usan lo que sobre
  eventos: 0,
  planteles: 0,
  formaciones: 0,
};

/**
 * Reparto con un plan grande, en partes del límite diario. Suman 0,9: el
 * resto queda de margen. Con 7.500: vivo 1.875, eventos (con estadios)
 * 1.200, planteles 900, partidos del día 750, temporadas 750, formaciones
 * y goles en vivo 675, tablas 375, búsqueda de ligas 150 e histórico 75. Las temporadas enteras reemplazan
 * casi todo el histórico día por día: una liga completa son pocas consultas.
 *
 * Con un plan grande cada liga se pide por separado (una consulta por liga
 * y por día): con 15 ligas, «partidos del día» gasta 30 consultas por vuelta
 * (hoy y mañana) y corre una vez por hora.
 */
const PARTES: Record<Tarea, number> = {
  discover: 0.02,
  matches: 0.1,
  standings: 0.08,
  live: 0.3, // el vivo de cada minuto, con muchas ligas jugando a la vez
  temporada: 0.07,
  historico: 0.01,
  eventos: 0.2,
  planteles: 0.05,
  formaciones: 0.08,
};

const INTERVALOS_GRANDE: Record<Tarea, number> = {
  discover: 7 * 24 * 60 * 60 * 1000,
  matches: 60 * 60 * 1000,
  standings: 4 * 60 * 1000, // una liga por vuelta: las 15 cada hora
  live: 50 * 1000, // en cada vuelta del cron de un minuto
  temporada: 2 * 60 * 1000, // una competición por vuelta; cada una se repite cada 12 horas
  historico: 0,
  eventos: 0,
  planteles: 0,
  formaciones: 50 * 1000, // en cada vuelta del cron de un minuto
};

export type Reparto = { grande: boolean; cuotas: Record<Tarea, number>; intervalos: Record<Tarea, number> };

export function repartoPara(limite: number): Reparto {
  if (limite < PLAN_GRANDE) return { grande: false, cuotas: CUOTAS, intervalos: INTERVALOS };
  const cuotas = Object.fromEntries(
    TAREAS.map((t) => [t, Math.floor(limite * PARTES[t])]),
  ) as Record<Tarea, number>;
  return { grande: true, cuotas, intervalos: INTERVALOS_GRANDE };
}

export async function repartoActual(): Promise<Reparto> {
  return repartoPara(await limiteHoy());
}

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
    // También cuenta la que está corriendo (sin finishedAt todavía): si una
    // vuelta del cron tarda más de un minuto, la siguiente no repite la tarea.
    .where(
      and(
        eq(syncRuns.task, task),
        or(
          eq(syncRuns.ok, true),
          and(isNull(syncRuns.finishedAt), gte(syncRuns.startedAt, new Date(Date.now() - 3 * 60 * 1000))),
        ),
      ),
    );
  const ultima = filas[0]?.ultima;
  if (!ultima) return Number.POSITIVE_INFINITY;
  return Date.now() - new Date(ultima).getTime();
}

async function nuncaIntentadas(): Promise<{ tablas: boolean; temporadas: boolean }> {
  const filas = await db
    .select({
      tablas: sql<number>`SUM(standings_synced_at IS NULL)`,
      temporadas: sql<number>`SUM(matches_synced_at IS NULL)`,
    })
    .from(competitions)
    // Las de ESPN (id negativo) no son tareas de Highlightly.
    .where(sql`${competitions.id} > 0`);
  return { tablas: Number(filas[0]?.tablas ?? 0) > 0, temporadas: Number(filas[0]?.temporadas ?? 0) > 0 };
}

async function competicionesDeHighlightly(): Promise<number> {
  const filas = await db.select({ n: sql<number>`COUNT(*)` }).from(competitions).where(sql`${competitions.id} > 0`);
  return Number(filas[0]?.n ?? 0);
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
export async function elegirTarea(excluir: Tarea[] = []): Promise<Tarea | null> {
  const cargadas = await hayCompeticiones();
  if (cargadas === 0) return excluir.includes("discover") ? null : "discover";
  if ((await remaining()) <= RESERVA) return null;
  const { cuotas, intervalos } = await repartoActual();

  // Si se agregaron competiciones a lib/site.ts, se buscan sin esperar la semana
  // entera; las que la API no encuentre se reintentan cada 30 minutos (cuesta
  // una o dos consultas por país, y las que tienen id fijo no gastan nada).
  // No cuentan las que vienen de otra fuente (ESPN): Highlightly no las tiene.
  const deHighlightly = semilla.filter((c) => !c.fuente).length;
  if ((await competicionesDeHighlightly()) < deHighlightly && !excluir.includes("discover") && (await desdeUltima("discover")) >= 30 * 60 * 1000) {
    return "discover";
  }

  const enJuego = (await competicionesEnJuego()).length > 0;
  const candidatas: Tarea[] = enJuego
    ? ["live", "formaciones", "matches", "standings", "temporada", "discover", "historico", "eventos", "planteles"]
    : ["matches", "formaciones", "standings", "temporada", "discover", "historico", "eventos", "planteles"];

  // Mientras haya competiciones que nunca se intentaron (recién agregadas),
  // tablas y temporadas corren a cada vuelta del cron hasta ponerse al día.
  const pendientes = await nuncaIntentadas();
  for (const t of candidatas) {
    if (excluir.includes(t)) continue;
    // Las recién agregadas no esperan a que se renueve la cuota del día: son
    // una o dos consultas cada una y el presupuesto total sigue mandando.
    const atrasada = (t === "standings" && pendientes.tablas) || (t === "temporada" && pendientes.temporadas);
    if (!atrasada && (await gastadoHoy(t)) >= cuotas[t]) continue;
    const intervalo = atrasada ? 50 * 1000 : intervalos[t];
    if ((await desdeUltima(t)) >= intervalo) return t;
  }
  return null;
}

/**
 * Progreso y cobro de misiones. El progreso nunca se guarda: se calcula cada
 * vez desde las jugadas (`quiz_rounds`) y los desafíos, así no puede quedar
 * desfasado. Lo único que se guarda es el cobro, con clave única.
 */
import { and, asc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { duelAnswers, duels, gameRounds, missionClaims, quizRounds } from "@/lib/db/schema";
import { acreditarFichasTx } from "@/lib/cuentas/usuarios";
import { claveSemana } from "@/lib/juegos/periodos";
import { MISIONES, misionPorId, rachaMaxima, type Mision } from "./reglas";

const MS_DIA = 24 * 60 * 60 * 1000;
const DESFASE_AR = "-03:00"; // Argentina no usa horario de verano desde 2009

const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Argentina/Buenos_Aires", year: "numeric", month: "2-digit", day: "2-digit" });
export const claveDia = (d: Date = new Date()) => fmtDia.format(d);

/** Medianoche de Argentina de un día "AAAA-MM-DD", como instante UTC. */
const inicioDeDia = (clave: string) => new Date(`${clave}T00:00:00${DESFASE_AR}`);

export type Periodos = { dia: { clave: string; desde: Date; hasta: Date }; semana: { clave: string; desde: Date; hasta: Date } };

export function periodosDe(ahora: Date = new Date()): Periodos {
  const hoy = claveDia(ahora);
  const desde = inicioDeDia(hoy);
  const diaSemana = new Date(`${hoy}T12:00:00Z`).getUTCDay() || 7; // lunes = 1
  const lunes = new Date(desde.getTime() - (diaSemana - 1) * MS_DIA);
  return {
    dia: { clave: hoy, desde, hasta: new Date(desde.getTime() + MS_DIA) },
    semana: { clave: claveSemana(ahora), desde: lunes, hasta: new Date(lunes.getTime() + 7 * MS_DIA) },
  };
}

type Rango = { desde: Date; hasta: Date };

/** Las preguntas de los minijuegos: los de opciones (`quiz_rounds`) y «Adiviná el resultado» (`game_rounds`). */
async function acertadas(userId: number, r: Rango): Promise<number> {
  const [a] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(quizRounds)
    .where(and(eq(quizRounds.userId, userId), eq(quizRounds.acerto, true), gte(quizRounds.respondidaEl, r.desde), lt(quizRounds.respondidaEl, r.hasta)));
  const [b] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(gameRounds)
    .where(and(eq(gameRounds.userId, userId), eq(gameRounds.acerto, true), gte(gameRounds.respondidaEl, r.desde), lt(gameRounds.respondidaEl, r.hasta)));
  return Number(a?.n ?? 0) + Number(b?.n ?? 0);
}

async function racha(userId: number, r: Rango): Promise<number> {
  const [de_opciones, de_resultado] = await Promise.all([
    db
      .select({ acerto: quizRounds.acerto, cuando: quizRounds.respondidaEl })
      .from(quizRounds)
      .where(and(eq(quizRounds.userId, userId), gte(quizRounds.respondidaEl, r.desde), lt(quizRounds.respondidaEl, r.hasta), inArray(quizRounds.estado, ["respondida", "vencida"])))
      .orderBy(asc(quizRounds.respondidaEl), asc(quizRounds.id)),
    db
      .select({ acerto: gameRounds.acerto, cuando: gameRounds.respondidaEl })
      .from(gameRounds)
      .where(and(eq(gameRounds.userId, userId), gte(gameRounds.respondidaEl, r.desde), lt(gameRounds.respondidaEl, r.hasta), inArray(gameRounds.estado, ["respondida", "vencida"])))
      .orderBy(asc(gameRounds.respondidaEl), asc(gameRounds.id)),
  ]);
  // Las dos listas ya vienen ordenadas; se juntan por hora para contar la racha entre juegos.
  const todas = [...de_opciones, ...de_resultado].sort((a, b) => (a.cuando?.getTime() ?? 0) - (b.cuando?.getTime() ?? 0));
  return rachaMaxima(todas.map((f) => !!f.acerto));
}

async function escudos(userId: number, r: Rango): Promise<number> {
  const [f] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(duelAnswers)
    .where(and(eq(duelAnswers.userId, userId), eq(duelAnswers.correct, true), gte(duelAnswers.answeredAt, r.desde), lt(duelAnswers.answeredAt, r.hasta)));
  return Number(f?.n ?? 0);
}

async function victorias(userId: number, r: Rango): Promise<number> {
  const [f] = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(duels)
    .where(and(eq(duels.winnerId, userId), eq(duels.status, "terminado"), gte(duels.finishedAt, r.desde), lt(duels.finishedAt, r.hasta)));
  return Number(f?.n ?? 0);
}

const MEDIDAS = { acertadas, racha, escudos, victorias } as const;

export type MisionEstado = Mision & { progreso: number; completa: boolean; reclamada: boolean; periodoClave: string };

export async function estadoDeMisiones(userId: number, ahora: Date = new Date()): Promise<MisionEstado[]> {
  const p = periodosDe(ahora);
  // Cada medida se calcula una vez por período, no una vez por misión.
  const cache = new Map<string, Promise<number>>();
  const medir = (m: Mision) => {
    const k = `${m.periodo}:${m.medida}`;
    if (!cache.has(k)) cache.set(k, MEDIDAS[m.medida](userId, p[m.periodo]));
    return cache.get(k)!;
  };
  const [progresos, cobradas] = await Promise.all([
    Promise.all(MISIONES.map(medir)),
    db
      .select({ misionId: missionClaims.misionId, periodo: missionClaims.periodo })
      .from(missionClaims)
      .where(and(eq(missionClaims.userId, userId), inArray(missionClaims.periodo, [p.dia.clave, p.semana.clave]))),
  ]);
  return MISIONES.map((m, i) => {
    const periodoClave = p[m.periodo].clave;
    const progreso = progresos[i];
    return {
      ...m,
      progreso,
      completa: progreso >= m.meta,
      reclamada: cobradas.some((c) => c.misionId === m.id && c.periodo === periodoClave),
      periodoClave,
    };
  });
}

export type Reclamo = { ok: true; fichas: number; total: number } | { ok: false; error: string };

export async function reclamarMision(userId: number, misionId: string): Promise<Reclamo> {
  const m = misionPorId(misionId);
  if (!m) return { ok: false, error: "Esa misión no existe." };
  const ahora = new Date();
  const p = periodosDe(ahora);
  const periodo = p[m.periodo];
  const progreso = await MEDIDAS[m.medida](userId, periodo);
  if (progreso < m.meta) return { ok: false, error: "Todavía no completaste esta misión." };

  try {
    const total = await db.transaction(async (tx) => {
      // Primero la fila de cobro: si ya existe, la clave única corta todo.
      await tx.insert(missionClaims).values({ userId, misionId: m.id, periodo: periodo.clave, fichas: m.fichas, claimedAt: ahora });
      return acreditarFichasTx(tx, userId, m.fichas);
    });
    return { ok: true, fichas: m.fichas, total };
  } catch (e) {
    const codigos = [e, (e as { cause?: unknown })?.cause].map((x) => (x as { errno?: number } | undefined)?.errno);
    if (codigos.includes(1062)) return { ok: false, error: "Ya reclamaste esta misión." };
    console.error("reclamarMision", e);
    return { ok: false, error: "No se pudo reclamar. Probá de nuevo." };
  }
}

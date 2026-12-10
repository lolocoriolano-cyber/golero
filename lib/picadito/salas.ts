/**
 * Salas de «Picadito» online: crear, unirse, intercambiar los datos de
 * conexión (WebRTC) y anotar el resultado. El partido corre en los navegadores.
 *
 * El anfitrión es el lugar 0. Los invitados ocupan los lugares 1 a 3 (en una
 * sala de 2, solo el 1). Los lugares pares juegan para el local (izquierda) y
 * los impares para la visita (derecha). El anfitrión se conecta con cada
 * invitado por separado: cada lugar tiene su oferta y su respuesta.
 */
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import { acreditarFichasTx } from "@/lib/cuentas/usuarios";
import { db } from "@/lib/db";
import { picaditoLugares, picaditoPartidos, picaditoSalas, users } from "@/lib/db/schema";
import { GOLES_MAX } from "./motor";

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nuevoCodigo = () => Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join("");
export const codigoValido = (c: unknown): c is string => typeof c === "string" && /^[A-Z2-9]{6}$/.test(c);
/** Datos de conexión (SDP) razonables: empiezan como deben y no son enormes. */
export const sdpValido = (x: unknown): x is string => typeof x === "string" && x.startsWith("v=0") && x.length < 20000;
export const equipoDeLugar = (lugar: number): "local" | "visita" => (lugar % 2 === 0 ? "local" : "visita");

/** Una sala sin movimiento por este tiempo se da por abandonada. */
const VENCE_MS = 10 * 60 * 1000;

/** Fichas para cada jugador del equipo que gana, y cuántas victorias por día las dan. */
export const FICHAS_POR_VICTORIA = 3;
export const VICTORIAS_CON_FICHAS_POR_DIA = 5;

export type Jugador = { lugar: number; nombre: string };
export type VistaSala = {
  codigo: string;
  estado: string;
  capacidad: number;
  soyHost: boolean;
  miLugar: number;
  jugadores: Jugador[];
  /** Invitado: la oferta del anfitrión para su lugar. */
  oferta: string | null;
  /** Anfitrión: las respuestas de cada lugar. */
  respuestas: Array<{ lugar: number; respuesta: string | null }>;
};

async function nombres(ids: number[]): Promise<Map<number, string>> {
  if (ids.length === 0) return new Map();
  const filas = await db.select({ id: users.id, u: users.username, d: users.displayName }).from(users).where(inArray(users.id, ids));
  return new Map(filas.map((f) => [f.id, f.u ?? f.d ?? "jugador"]));
}

export async function crearSala(userId: number, publica: boolean, capacidad: 2 | 4): Promise<string> {
  // Una sala abierta por persona: las anteriores se cierran.
  await db
    .update(picaditoSalas)
    .set({ estado: "cerrada" })
    .where(and(eq(picaditoSalas.hostId, userId), inArray(picaditoSalas.estado, ["abierta", "llena", "jugando"])));
  for (let intento = 0; intento < 5; intento++) {
    const codigo = nuevoCodigo();
    try {
      const ahora = new Date();
      await db.insert(picaditoSalas).values({ codigo, hostId: userId, estado: "abierta", publica, capacidad, creada: ahora, actualizada: ahora });
      return codigo;
    } catch {
      /* código repetido: otro intento */
    }
  }
  throw new Error("No se pudo crear la sala.");
}

const vencida = (s: { actualizada: Date }) => Date.now() - new Date(s.actualizada).getTime() > VENCE_MS;

export async function verSala(userId: number, codigo: string): Promise<VistaSala | null> {
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s) return null;
  const lugares = await db.select().from(picaditoLugares).where(eq(picaditoLugares.codigo, codigo)).orderBy(asc(picaditoLugares.lugar));
  const mio = lugares.find((l) => l.userId === userId);
  const soyHost = s.hostId === userId;
  if (!soyHost && !mio) return null;
  const n = await nombres([s.hostId, ...lugares.map((l) => l.userId)]);
  return {
    codigo: s.codigo,
    estado: vencida(s) && s.estado !== "cerrada" ? "cerrada" : s.estado,
    capacidad: s.capacidad,
    soyHost,
    miLugar: soyHost ? 0 : (mio?.lugar ?? -1),
    jugadores: [{ lugar: 0, nombre: n.get(s.hostId) ?? "jugador" }, ...lugares.map((l) => ({ lugar: l.lugar, nombre: n.get(l.userId) ?? "jugador" }))],
    oferta: soyHost ? null : (mio?.oferta ?? null),
    respuestas: soyHost ? lugares.map((l) => ({ lugar: l.lugar, respuesta: l.respuesta })) : [],
  };
}

export async function unirse(userId: number, codigo: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s || s.estado === "cerrada" || vencida(s)) return { ok: false, error: "Esa sala ya no existe." };
  if (s.hostId === userId) return { ok: true };
  const lugares = await db.select().from(picaditoLugares).where(eq(picaditoLugares.codigo, codigo));
  if (lugares.some((l) => l.userId === userId)) return { ok: true };
  if (s.estado === "jugando") return { ok: false, error: "Esa sala ya está jugando un partido." };
  // Primer lugar libre; si otro lo toma a la vez, la clave única lo impide y se prueba el siguiente.
  for (let lugar = 1; lugar < s.capacidad; lugar++) {
    if (lugares.some((l) => l.lugar === lugar)) continue;
    try {
      await db.insert(picaditoLugares).values({ codigo, lugar, userId, unido: new Date() });
      const llena = lugares.length + 2 >= s.capacidad;
      await db.update(picaditoSalas).set({ estado: llena ? "llena" : "abierta", actualizada: new Date() }).where(eq(picaditoSalas.codigo, codigo));
      return { ok: true };
    } catch {
      /* lugar tomado: el siguiente */
    }
  }
  return { ok: false, error: "La sala ya está llena." };
}

export async function publicarOferta(userId: number, codigo: string, lugar: number, oferta: string) {
  const [s] = await db.select({ h: picaditoSalas.hostId }).from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s || s.h !== userId) return;
  await db.update(picaditoLugares).set({ oferta, respuesta: null }).where(and(eq(picaditoLugares.codigo, codigo), eq(picaditoLugares.lugar, lugar)));
  await db.update(picaditoSalas).set({ actualizada: new Date() }).where(eq(picaditoSalas.codigo, codigo));
}

export async function publicarRespuesta(userId: number, codigo: string, respuesta: string) {
  await db.update(picaditoLugares).set({ respuesta }).where(and(eq(picaditoLugares.codigo, codigo), eq(picaditoLugares.userId, userId)));
}

/** El partido arrancó: se anota la hora (sirve para validar el resultado). */
export async function marcarJugando(userId: number, codigo: string) {
  const r = await db
    .update(picaditoSalas)
    .set({ estado: "jugando", empezada: new Date(), resultadoHost: null, actualizada: new Date() })
    .where(and(eq(picaditoSalas.codigo, codigo), eq(picaditoSalas.hostId, userId)));
  if (((r as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0) > 0)
    await db.update(picaditoLugares).set({ resultado: null }).where(eq(picaditoLugares.codigo, codigo));
}

/** Mantiene viva la sala mientras alguien la tiene abierta. */
export async function latido(userId: number, codigo: string) {
  const [s] = await db.select({ h: picaditoSalas.hostId }).from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s) return;
  const esta =
    s.h === userId ||
    (await db.select({ u: picaditoLugares.userId }).from(picaditoLugares).where(and(eq(picaditoLugares.codigo, codigo), eq(picaditoLugares.userId, userId)))).length > 0;
  if (esta) await db.update(picaditoSalas).set({ actualizada: new Date() }).where(eq(picaditoSalas.codigo, codigo));
}

export async function salir(userId: number, codigo: string) {
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s) return;
  if (s.hostId === userId) {
    await db.update(picaditoSalas).set({ estado: "cerrada" }).where(eq(picaditoSalas.codigo, codigo));
    return;
  }
  await db.delete(picaditoLugares).where(and(eq(picaditoLugares.codigo, codigo), eq(picaditoLugares.userId, userId)));
  if (s.estado === "llena") await db.update(picaditoSalas).set({ estado: "abierta", actualizada: new Date() }).where(eq(picaditoSalas.codigo, codigo));
}

export type SalaAbierta = { codigo: string; host: string; hace: number; capacidad: number; ocupados: number };

export async function salasAbiertas(): Promise<SalaAbierta[]> {
  const desde = new Date(Date.now() - VENCE_MS);
  const filas = await db
    .select({
      codigo: picaditoSalas.codigo,
      u: users.username,
      d: users.displayName,
      creada: picaditoSalas.creada,
      capacidad: picaditoSalas.capacidad,
      ocupados: sql<number>`(SELECT COUNT(*) FROM picadito_lugares l WHERE l.codigo = ${picaditoSalas.codigo})`,
    })
    .from(picaditoSalas)
    .innerJoin(users, eq(users.id, picaditoSalas.hostId))
    .where(and(eq(picaditoSalas.estado, "abierta"), eq(picaditoSalas.publica, true), gte(picaditoSalas.actualizada, desde)))
    .orderBy(desc(picaditoSalas.creada))
    .limit(20);
  return filas.map((f) => ({
    codigo: f.codigo,
    host: f.u ?? f.d ?? "jugador",
    hace: Math.round((Date.now() - new Date(f.creada).getTime()) / 60000),
    capacidad: f.capacidad,
    ocupados: Number(f.ocupados) + 1,
  }));
}

/** Limpia salas viejas (se llama de vez en cuando al listar). */
export async function limpiarSalas() {
  const viejas = await db.select({ c: picaditoSalas.codigo }).from(picaditoSalas).where(lt(picaditoSalas.actualizada, new Date(Date.now() - 24 * 60 * 60 * 1000)));
  if (viejas.length === 0) return;
  const codigos = viejas.map((v) => v.c);
  await db.delete(picaditoLugares).where(inArray(picaditoLugares.codigo, codigos));
  await db.delete(picaditoSalas).where(inArray(picaditoSalas.codigo, codigos));
}

/**
 * Cada uno informa el resultado desde el lado de su equipo. Cuando el
 * anfitrión y al menos un invitado coinciden, el partido se anota para todos:
 * 3 puntos por ganar y 1 por empatar, y 3 fichas a cada uno del equipo que
 * gana (hasta 5 victorias con fichas por día).
 */
export async function reportarResultado(
  userId: number,
  codigo: string,
  favor: number,
  contra: number,
): Promise<{ ok: true; anotado: boolean; puntos: number; fichas: number; yaAnotado?: boolean } | { ok: false; error: string }> {
  if (![favor, contra].every((g) => Number.isInteger(g) && g >= 0 && g <= GOLES_MAX)) return { ok: false, error: "Resultado inválido." };
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s) return { ok: false, error: "Ese partido no existe." };
  const lugares = await db.select().from(picaditoLugares).where(eq(picaditoLugares.codigo, codigo));
  const soyHost = s.hostId === userId;
  const mio = lugares.find((l) => l.userId === userId);
  if (!soyHost && !mio) return { ok: false, error: "Ese partido no existe." };
  const miEquipo = soyHost ? "local" : equipoDeLugar(mio!.lugar);
  // Todo se guarda desde el lado del local: «goles del local-goles de la visita».
  const comoLocal = miEquipo === "local" ? `${favor}-${contra}` : `${contra}-${favor}`;
  const pts = (a: number, b: number) => (a > b ? 3 : a === b ? 1 : 0);

  // Ya lo cerró otro: se confirma con lo anotado.
  if (!s.empezada) {
    const anotado = s.resultadoHost === comoLocal;
    return anotado ? { ok: true, anotado: true, puntos: pts(favor, contra), fichas: 0, yaAnotado: true } : { ok: false, error: "Ese partido no existe." };
  }
  const segundos = (Date.now() - new Date(s.empezada).getTime()) / 1000;
  if (segundos < 8 + 5 * (favor + contra) || segundos > 3 * 60 * 60) return { ok: false, error: "El partido no duró lo que tiene que durar." };

  if (soyHost) await db.update(picaditoSalas).set({ resultadoHost: comoLocal }).where(eq(picaditoSalas.codigo, codigo));
  else await db.update(picaditoLugares).set({ resultado: comoLocal }).where(and(eq(picaditoLugares.codigo, codigo), eq(picaditoLugares.userId, userId)));

  // Se vuelve a leer: hace falta lo del anfitrión y lo de al menos un invitado.
  const [ahora] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  const lugaresAhora = await db.select().from(picaditoLugares).where(eq(picaditoLugares.codigo, codigo));
  const delHost = ahora?.resultadoHost ?? null;
  const deInvitados = lugaresAhora.map((l) => l.resultado).filter((r): r is string => !!r);
  if (!delHost || deInvitados.length === 0) return { ok: true, anotado: false, puntos: 0, fichas: 0 };
  if (!deInvitados.includes(delHost)) return { ok: false, error: "Los resultados no coinciden: este partido no suma." };

  const [gl, gv] = delHost.split("-").map(Number);
  const empezada = new Date(s.empezada);
  const participantes = [{ userId: s.hostId, equipo: "local" as const }, ...lugaresAhora.map((l) => ({ userId: l.userId, equipo: equipoDeLugar(l.lugar) }))];
  const ganador = gl > gv ? "local" : gv > gl ? "visita" : null;

  let cerrado = false;
  const fichasDe = new Map<number, number>();
  await db.transaction(async (tx) => {
    const r = await tx
      .update(picaditoSalas)
      .set({ estado: "llena", empezada: null })
      .where(and(eq(picaditoSalas.codigo, codigo), sql`${picaditoSalas.empezada} IS NOT NULL`));
    if (((r as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0) === 0) return;
    cerrado = true;
    const fin = new Date();
    const porEquipo = participantes.length > 2 ? 2 : 1;
    await tx.insert(picaditoPartidos).values(
      participantes.map((p) => {
        const f = p.equipo === "local" ? gl : gv;
        const c = p.equipo === "local" ? gv : gl;
        return { userId: p.userId, porEquipo, dificultad: "online", startedAt: empezada, finishedAt: fin, golesFavor: f, golesContra: c, puntos: pts(f, c) };
      }),
    );
    if (!ganador) return;
    const desde = new Date(Date.now() - 24 * 60 * 60 * 1000);
    for (const p of participantes.filter((x) => x.equipo === ganador)) {
      const [{ n }] = await tx
        .select({ n: sql<number>`COUNT(*)` })
        .from(picaditoPartidos)
        .where(and(eq(picaditoPartidos.userId, p.userId), eq(picaditoPartidos.dificultad, "online"), eq(picaditoPartidos.puntos, 3), gte(picaditoPartidos.finishedAt, desde)));
      // El partido que se acaba de anotar ya cuenta.
      if (Number(n) <= VICTORIAS_CON_FICHAS_POR_DIA) {
        await acreditarFichasTx(tx, p.userId, FICHAS_POR_VICTORIA);
        fichasDe.set(p.userId, FICHAS_POR_VICTORIA);
      }
    }
  });
  return { ok: true, anotado: true, puntos: pts(favor, contra), fichas: fichasDe.get(userId) ?? 0, yaAnotado: !cerrado };
}

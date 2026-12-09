/**
 * Salas de «Picadito» online: crear, unirse, intercambiar los datos de
 * conexión (WebRTC) y anotar el resultado. El partido corre en los navegadores.
 */
import { randomInt } from "node:crypto";
import { and, desc, eq, gte, inArray, lt, or, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { picaditoPartidos, picaditoSalas, users } from "@/lib/db/schema";
import { GOLES_MAX } from "./motor";

const LETRAS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const nuevoCodigo = () => Array.from({ length: 6 }, () => LETRAS[randomInt(LETRAS.length)]).join("");
export const codigoValido = (c: unknown): c is string => typeof c === "string" && /^[A-Z2-9]{6}$/.test(c);
/** Datos de conexión (SDP) razonables: empiezan como deben y no son enormes. */
export const sdpValido = (x: unknown): x is string => typeof x === "string" && x.startsWith("v=0") && x.length < 20000;

/** Una sala sin movimiento por este tiempo se da por abandonada. */
const VENCE_MS = 10 * 60 * 1000;

export type VistaSala = {
  codigo: string;
  estado: string;
  soyHost: boolean;
  host: string;
  invitado: string | null;
  oferta: string | null;
  respuesta: string | null;
};

async function nombre(id: number | null): Promise<string | null> {
  if (!id) return null;
  const [u] = await db.select({ u: users.username, d: users.displayName }).from(users).where(eq(users.id, id));
  return u?.u ?? u?.d ?? "jugador";
}

export async function crearSala(userId: number, publica: boolean): Promise<string> {
  // Una sala abierta por persona: las anteriores se cierran.
  await db
    .update(picaditoSalas)
    .set({ estado: "cerrada" })
    .where(and(eq(picaditoSalas.hostId, userId), inArray(picaditoSalas.estado, ["abierta", "llena"])));
  for (let intento = 0; intento < 5; intento++) {
    const codigo = nuevoCodigo();
    try {
      const ahora = new Date();
      await db.insert(picaditoSalas).values({ codigo, hostId: userId, estado: "abierta", publica, creada: ahora, actualizada: ahora });
      return codigo;
    } catch {
      /* código repetido: otro intento */
    }
  }
  throw new Error("No se pudo crear la sala.");
}

export async function verSala(userId: number, codigo: string): Promise<VistaSala | null> {
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s || (s.hostId !== userId && s.invitadoId !== userId)) return null;
  return {
    codigo: s.codigo,
    estado: Date.now() - new Date(s.actualizada).getTime() > VENCE_MS && s.estado !== "cerrada" ? "cerrada" : s.estado,
    soyHost: s.hostId === userId,
    host: (await nombre(s.hostId)) ?? "jugador",
    invitado: await nombre(s.invitadoId),
    // A cada uno le sirve lo del otro.
    oferta: s.hostId === userId ? null : s.oferta,
    respuesta: s.hostId === userId ? s.respuesta : null,
  };
}

export async function unirse(userId: number, codigo: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s || s.estado === "cerrada" || Date.now() - new Date(s.actualizada).getTime() > VENCE_MS) return { ok: false, error: "Esa sala ya no existe." };
  if (s.hostId === userId || s.invitadoId === userId) return { ok: true };
  if (s.invitadoId) return { ok: false, error: "La sala ya está llena." };
  // Solo entra uno: la condición evita que dos se metan a la vez.
  const r = await db
    .update(picaditoSalas)
    .set({ invitadoId: userId, estado: "llena", actualizada: new Date() })
    .where(and(eq(picaditoSalas.codigo, codigo), sql`${picaditoSalas.invitadoId} IS NULL`));
  const cambiadas = (r as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
  return cambiadas > 0 ? { ok: true } : { ok: false, error: "La sala ya está llena." };
}

export async function publicarOferta(userId: number, codigo: string, oferta: string) {
  await db
    .update(picaditoSalas)
    .set({ oferta, respuesta: null, actualizada: new Date() })
    .where(and(eq(picaditoSalas.codigo, codigo), eq(picaditoSalas.hostId, userId)));
}

export async function publicarRespuesta(userId: number, codigo: string, respuesta: string) {
  await db
    .update(picaditoSalas)
    .set({ respuesta, actualizada: new Date() })
    .where(and(eq(picaditoSalas.codigo, codigo), eq(picaditoSalas.invitadoId, userId)));
}

/** El partido arrancó: se anota la hora (sirve para validar el resultado). */
export async function marcarJugando(userId: number, codigo: string) {
  await db
    .update(picaditoSalas)
    .set({ estado: "jugando", empezada: new Date(), resultadoHost: null, resultadoInvitado: null, actualizada: new Date() })
    .where(and(eq(picaditoSalas.codigo, codigo), eq(picaditoSalas.hostId, userId)));
}

/** Mantiene viva la sala mientras alguien la tiene abierta. */
export async function latido(userId: number, codigo: string) {
  await db
    .update(picaditoSalas)
    .set({ actualizada: new Date() })
    .where(and(eq(picaditoSalas.codigo, codigo), or(eq(picaditoSalas.hostId, userId), eq(picaditoSalas.invitadoId, userId))));
}

export async function salir(userId: number, codigo: string) {
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s) return;
  if (s.hostId === userId) await db.update(picaditoSalas).set({ estado: "cerrada" }).where(eq(picaditoSalas.codigo, codigo));
  else if (s.invitadoId === userId)
    await db.update(picaditoSalas).set({ invitadoId: null, respuesta: null, estado: "abierta", actualizada: new Date() }).where(eq(picaditoSalas.codigo, codigo));
}

export type SalaAbierta = { codigo: string; host: string; hace: number };

export async function salasAbiertas(): Promise<SalaAbierta[]> {
  const desde = new Date(Date.now() - VENCE_MS);
  const filas = await db
    .select({ codigo: picaditoSalas.codigo, u: users.username, d: users.displayName, creada: picaditoSalas.creada })
    .from(picaditoSalas)
    .innerJoin(users, eq(users.id, picaditoSalas.hostId))
    .where(and(eq(picaditoSalas.estado, "abierta"), eq(picaditoSalas.publica, true), gte(picaditoSalas.actualizada, desde)))
    .orderBy(desc(picaditoSalas.creada))
    .limit(20);
  return filas.map((f) => ({ codigo: f.codigo, host: f.u ?? f.d ?? "jugador", hace: Math.round((Date.now() - new Date(f.creada).getTime()) / 60000) }));
}

/** Limpia salas viejas (se llama de vez en cuando al listar). */
export async function limpiarSalas() {
  await db.delete(picaditoSalas).where(lt(picaditoSalas.actualizada, new Date(Date.now() - 24 * 60 * 60 * 1000)));
}

/**
 * Cada uno informa el resultado desde su lado. Cuando los dos coinciden, el
 * partido se anota para los dos: 3 puntos por ganar y 1 por empatar.
 */
export async function reportarResultado(userId: number, codigo: string, favor: number, contra: number): Promise<{ ok: true; anotado: boolean; puntos: number } | { ok: false; error: string }> {
  if (![favor, contra].every((g) => Number.isInteger(g) && g >= 0 && g <= GOLES_MAX)) return { ok: false, error: "Resultado inválido." };
  const [s] = await db.select().from(picaditoSalas).where(eq(picaditoSalas.codigo, codigo));
  if (!s || !s.empezada || !s.invitadoId || (s.hostId !== userId && s.invitadoId !== userId)) return { ok: false, error: "Ese partido no existe." };
  const segundos = (Date.now() - new Date(s.empezada).getTime()) / 1000;
  if (segundos < 8 + 5 * (favor + contra) || segundos > 3 * 60 * 60) return { ok: false, error: "El partido no duró lo que tiene que durar." };

  const texto = `${favor}-${contra}`;
  const soyHost = s.hostId === userId;
  await db.update(picaditoSalas).set(soyHost ? { resultadoHost: texto } : { resultadoInvitado: texto }).where(eq(picaditoSalas.codigo, codigo));
  const otro = soyHost ? s.resultadoInvitado : s.resultadoHost;
  if (!otro) return { ok: true, anotado: false, puntos: 0 };

  // Lo del otro está al revés: si yo digo 3-2, él dice 2-3.
  const [of, oc] = otro.split("-").map(Number);
  if (of !== contra || oc !== favor) return { ok: false, error: "Los dos resultados no coinciden: este partido no suma." };

  const pts = (a: number, b: number) => (a > b ? 3 : a === b ? 1 : 0);
  const ahora = new Date();
  const base = { porEquipo: 1, dificultad: "online", startedAt: new Date(s.empezada), finishedAt: ahora };
  const hostFavor = soyHost ? favor : contra;
  const hostContra = soyHost ? contra : favor;
  await db.insert(picaditoPartidos).values([
    { ...base, userId: s.hostId, golesFavor: hostFavor, golesContra: hostContra, puntos: pts(hostFavor, hostContra) },
    { ...base, userId: s.invitadoId, golesFavor: hostContra, golesContra: hostFavor, puntos: pts(hostContra, hostFavor) },
  ]);
  // Queda lista para la revancha.
  await db.update(picaditoSalas).set({ estado: "llena", empezada: null }).where(eq(picaditoSalas.codigo, codigo));
  return { ok: true, anotado: true, puntos: pts(favor, contra) };
}

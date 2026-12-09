"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { cargarPlantel, elegir, elegirFormacion, ofertasDe, reiniciar, type EstadoFantasy } from "./fantasy";
import type { DTElegido, Jugador } from "./reglas";

type Res<T> = ({ ok: true } & T) | { ok: false; error: string };
const SESION = { ok: false as const, error: "Tu sesión venció. Volvé a ingresar." };

/** Abre las 5 opciones de un lugar (el 11 es el DT). */
export async function accionOfertas(lugar: number): Promise<Res<{ opciones: Array<Jugador | DTElegido>; estado: EstadoFantasy }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  return ofertasDe(yo.id, lugar);
}

export async function accionElegir(lugar: number, indice: number): Promise<Res<{ estado: EstadoFantasy }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  const r = await elegir(yo.id, lugar, indice);
  return r.ok ? { ok: true, estado: await cargarPlantel(yo.id) } : r;
}

export async function accionReiniciar(): Promise<Res<{ estado: EstadoFantasy }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  await reiniciar(yo.id);
  return { ok: true, estado: await cargarPlantel(yo.id) };
}

export async function accionFormacion(id: string): Promise<Res<{ estado: EstadoFantasy }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  const r = await elegirFormacion(yo.id, String(id));
  return r.ok ? { ok: true, estado: await cargarPlantel(yo.id) } : r;
}

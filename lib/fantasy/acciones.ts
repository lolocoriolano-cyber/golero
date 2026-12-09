"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { buscarJugadores, cargarPlantel, comprar, liquidar, mover, vender, type EstadoFantasy, type JugadorMercado } from "./fantasy";
import type { Puesto } from "./reglas";

type Res<T> = ({ ok: true } & T) | { ok: false; error: string };
const SESION = { ok: false as const, error: "Tu sesión venció. Volvé a ingresar." };
const PUESTOS = ["POR", "DEF", "MED", "DEL"];

async function estado(userId: number): Promise<Res<{ estado: EstadoFantasy }>> {
  await liquidar(userId);
  return { ok: true, estado: await cargarPlantel(userId) };
}

export async function accionBuscarJugadores(texto: string, puesto: string | null): Promise<Res<{ jugadores: JugadorMercado[] }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  const p = puesto && PUESTOS.includes(puesto) ? (puesto as Puesto) : null;
  return { ok: true, jugadores: await buscarJugadores(yo.id, String(texto ?? ""), p) };
}

export async function accionComprar(teamId: number, playerId: number): Promise<Res<{ estado: EstadoFantasy }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  if (!Number.isInteger(teamId) || !Number.isInteger(playerId)) return { ok: false, error: "Jugador inválido." };
  const r = await comprar(yo.id, teamId, playerId);
  if (!r.ok) return r;
  return estado(yo.id);
}

export async function accionVender(lugar: number): Promise<Res<{ estado: EstadoFantasy }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  const r = await vender(yo.id, lugar);
  if (!r.ok) return r;
  return estado(yo.id);
}

export async function accionMover(a: number, b: number): Promise<Res<{ estado: EstadoFantasy }>> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  const r = await mover(yo.id, a, b);
  if (!r.ok) return r;
  return estado(yo.id);
}

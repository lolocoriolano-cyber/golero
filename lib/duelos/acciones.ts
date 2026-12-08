"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { aceptarDuelo, cerrarInvitacion, responderDuelo, type ResultadoRespuesta } from "./motor";

export async function accionAceptarDuelo(duelId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  if (!Number.isInteger(duelId) || duelId <= 0) return { ok: false, error: "Desafío inválido." };
  return aceptarDuelo(duelId, yo.id);
}

export async function accionCerrarDuelo(duelId: number): Promise<void> {
  const yo = await usuarioActual();
  if (!yo || !Number.isInteger(duelId) || duelId <= 0) return;
  await cerrarInvitacion(duelId, yo.id);
}

export async function accionResponderDuelo(duelId: number, escrito: string): Promise<ResultadoRespuesta> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  if (!Number.isInteger(duelId) || duelId <= 0 || typeof escrito !== "string") return { ok: false, error: "Respuesta inválida." };
  return responderDuelo(duelId, yo.id, escrito);
}

"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { abandonarTorneo, empezarTorneo, jugarSiguiente } from "./torneoDb";
import type { Torneo } from "./torneo";

type Res = { ok: true; torneo: Torneo | null } | { ok: false; error: string };
const SESION = { ok: false as const, error: "Tu sesión venció. Volvé a ingresar." };

export async function accionEmpezarTorneo(): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  return empezarTorneo(yo.id);
}

export async function accionJugarPartido(): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  return jugarSiguiente(yo.id);
}

export async function accionAbandonarTorneo(): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return SESION;
  await abandonarTorneo(yo.id);
  return { ok: true, torneo: null };
}

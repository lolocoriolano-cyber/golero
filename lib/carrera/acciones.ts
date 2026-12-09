"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import type { Carrera } from "./reglas";
import { abandonarCarrera, empezarCarrera, firmarOferta } from "./carrera";

type Res = { ok: true; carrera: Carrera | null } | { ok: false; error: string };

export async function accionEmpezarCarrera(): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  return empezarCarrera(yo.id);
}

export async function accionFirmarOferta(indice: number): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  if (!Number.isInteger(indice) || indice < 0 || indice > 5) return { ok: false, error: "Oferta inválida." };
  return firmarOferta(yo.id, indice);
}

export async function accionAbandonarCarrera(): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  await abandonarCarrera(yo.id);
  return { ok: true, carrera: null };
}

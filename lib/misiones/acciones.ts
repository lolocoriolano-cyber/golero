"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { reclamarMision, type Reclamo } from "./misiones";

export async function accionReclamarMision(misionId: string): Promise<Reclamo> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  if (typeof misionId !== "string" || misionId.length > 40) return { ok: false, error: "Misión inválida." };
  return reclamarMision(yo.id, misionId);
}

"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { guardarPrediccion } from "./predicciones";

export async function accionPredecir(matchId: number, home: number, away: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Ingresá a tu cuenta para predecir." };
  if (!Number.isInteger(matchId) || matchId <= 0) return { ok: false, error: "Partido inválido." };
  const r = await guardarPrediccion(yo.id, matchId, Number(home), Number(away));
  return r;
}

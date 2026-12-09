"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { empezarPartido, terminarPartido } from "./datos";
import type { Dificultad } from "./motor";

export async function accionEmpezarPicadito(porEquipo: number, dificultad: string, clubId: number | null): Promise<{ ok: true; id: number | null }> {
  const yo = await usuarioActual();
  // Sin cuenta se juega igual, pero no suma al ranking.
  if (!yo) return { ok: true, id: null };
  const n = porEquipo === 2 ? 2 : 1;
  const d: Dificultad = dificultad === "facil" || dificultad === "dificil" ? dificultad : "normal";
  const club = Number.isInteger(clubId) && (clubId as number) > 0 ? (clubId as number) : null;
  return { ok: true, id: await empezarPartido(yo.id, n, d, club) };
}

export async function accionTerminarPicadito(id: number, favor: number, contra: number) {
  const yo = await usuarioActual();
  if (!yo) return { ok: false as const, error: "Ingresá con tu cuenta para sumar al ranking." };
  if (!Number.isInteger(id) || id <= 0) return { ok: false as const, error: "Partido inválido." };
  return terminarPartido(yo.id, id, favor, contra);
}

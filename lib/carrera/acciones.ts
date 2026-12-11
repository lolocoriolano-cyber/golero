"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import { perfilValido, type Carrera } from "./reglas";
import { abandonarCarrera, empezarCarrera, firmarOferta, jugarJugada, quedarseEnClub } from "./carrera";

type Res = { ok: true; carrera: Carrera | null } | { ok: false; error: string };

export async function accionEmpezarCarrera(pais: string, posicion: string, dorsal: number): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  const perfil = perfilValido({ pais, posicion, dorsal });
  if (!perfil) return { ok: false, error: "Elegí país, posición y un dorsal del 1 al 99." };
  return empezarCarrera(yo.id, perfil);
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

export async function accionJugada(eleccion: string): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  if (typeof eleccion !== "string" || eleccion.length > 20) return { ok: false, error: "Jugada inválida." };
  return jugarJugada(yo.id, eleccion);
}

export async function accionQuedarse(): Promise<Res> {
  const yo = await usuarioActual();
  if (!yo) return { ok: false, error: "Tu sesión venció. Volvé a ingresar." };
  return quedarseEnClub(yo.id);
}

"use server";

import { usuarioActual } from "@/lib/cuentas/sesion";
import {
  codigoValido,
  crearSala,
  latido,
  limpiarSalas,
  marcarJugando,
  publicarOferta,
  publicarRespuesta,
  reportarResultado,
  salasAbiertas,
  salir,
  sdpValido,
  unirse,
  verSala,
} from "./salas";

const SIN_SESION = { ok: false as const, error: "Ingresá con tu cuenta para jugar online." };

export async function accionCrearSala(publica: boolean) {
  const yo = await usuarioActual();
  if (!yo) return SIN_SESION;
  return { ok: true as const, codigo: await crearSala(yo.id, publica === true) };
}

export async function accionUnirse(codigo: string) {
  const yo = await usuarioActual();
  if (!yo) return SIN_SESION;
  if (!codigoValido(codigo)) return { ok: false as const, error: "Código inválido." };
  return unirse(yo.id, codigo);
}

export async function accionVerSala(codigo: string) {
  const yo = await usuarioActual();
  if (!yo) return SIN_SESION;
  if (!codigoValido(codigo)) return { ok: false as const, error: "Código inválido." };
  const sala = await verSala(yo.id, codigo);
  return sala ? { ok: true as const, sala } : { ok: false as const, error: "No estás en esa sala." };
}

export async function accionOferta(codigo: string, sdp: string) {
  const yo = await usuarioActual();
  if (!yo || !codigoValido(codigo) || !sdpValido(sdp)) return { ok: false as const };
  await publicarOferta(yo.id, codigo, sdp);
  return { ok: true as const };
}

export async function accionRespuesta(codigo: string, sdp: string) {
  const yo = await usuarioActual();
  if (!yo || !codigoValido(codigo) || !sdpValido(sdp)) return { ok: false as const };
  await publicarRespuesta(yo.id, codigo, sdp);
  return { ok: true as const };
}

export async function accionEmpezarOnline(codigo: string) {
  const yo = await usuarioActual();
  if (!yo || !codigoValido(codigo)) return { ok: false as const };
  await marcarJugando(yo.id, codigo);
  return { ok: true as const };
}

export async function accionLatido(codigo: string) {
  const yo = await usuarioActual();
  if (!yo || !codigoValido(codigo)) return { ok: false as const };
  await latido(yo.id, codigo);
  return { ok: true as const };
}

export async function accionSalir(codigo: string) {
  const yo = await usuarioActual();
  if (!yo || !codigoValido(codigo)) return { ok: false as const };
  await salir(yo.id, codigo);
  return { ok: true as const };
}

export async function accionSalasAbiertas() {
  if (Math.random() < 0.05) await limpiarSalas().catch(() => undefined);
  return salasAbiertas();
}

export async function accionResultadoOnline(codigo: string, favor: number, contra: number) {
  const yo = await usuarioActual();
  if (!yo) return SIN_SESION;
  if (!codigoValido(codigo)) return { ok: false as const, error: "Código inválido." };
  return reportarResultado(yo.id, codigo, favor, contra);
}

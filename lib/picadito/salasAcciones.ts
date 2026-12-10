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

export async function accionCrearSala(publica: boolean, capacidad: number = 2) {
  const yo = await usuarioActual();
  if (!yo) return SIN_SESION;
  return { ok: true as const, codigo: await crearSala(yo.id, publica === true, capacidad === 4 ? 4 : 2) };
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

export async function accionOferta(codigo: string, lugar: number, sdp: string) {
  const yo = await usuarioActual();
  if (!yo || !codigoValido(codigo) || !sdpValido(sdp) || !Number.isInteger(lugar) || lugar < 1 || lugar > 3) return { ok: false as const };
  await publicarOferta(yo.id, codigo, lugar, sdp);
  return { ok: true as const };
}

export async function accionRespuesta(codigo: string, sdp: string) {
  const yo = await usuarioActual();
  // Viene con la huella de la oferta adelante: «huella\nv=0...».
  const sinHuella = typeof sdp === "string" ? sdp.replace(/^[a-z0-9]{1,12}\n/, "") : "";
  if (!yo || !codigoValido(codigo) || !sdpValido(sinHuella) || sdp.length > 20020) return { ok: false as const };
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

/**
 * Servidores para la conexión. Si están TURN_KEY_ID y TURN_KEY_API_TOKEN
 * (Cloudflare Realtime TURN), se piden credenciales temporales: sirven de
 * puente cuando la red de alguno no deja la conexión directa (datos móviles,
 * redes de empresas). Si no, solo STUN (conexión directa).
 */
let cacheIce: { hasta: number; servidores: RTCIceServer[] } | null = null;
export async function accionServidoresIce(): Promise<RTCIceServer[]> {
  const stun: RTCIceServer[] = [{ urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] }];
  const id = process.env.TURN_KEY_ID;
  const token = process.env.TURN_KEY_API_TOKEN;
  if (!id || !token) return stun;
  if (cacheIce && cacheIce.hasta > Date.now()) return cacheIce.servidores;
  try {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(id)}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 86400 }),
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!r.ok) {
      console.error("[picadito] TURN: la API respondió", r.status);
      return stun;
    }
    const j = (await r.json()) as { iceServers?: RTCIceServer | RTCIceServer[] };
    const lista = Array.isArray(j.iceServers) ? j.iceServers : j.iceServers ? [j.iceServers] : [];
    // Las credenciales duran un día; se renuevan cada 12 horas.
    cacheIce = { hasta: Date.now() + 12 * 60 * 60 * 1000, servidores: [...stun, ...lista] };
    return cacheIce.servidores;
  } catch (e) {
    console.error("[picadito] TURN:", e instanceof Error ? e.message : e);
    return stun;
  }
}

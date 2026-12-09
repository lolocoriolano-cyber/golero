"use server";

import { redirect } from "next/navigation";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { crearDuelo } from "@/lib/duelos/motor";
import { revisarUsuario } from "@/lib/duelos/reglas";
import { aceptarAmistad, pedirAmistad, quitarAmistad, usuarioPorNombre } from "./amigos";

export type EstadoAmigos = { error?: string; aviso?: string };

const texto = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");
const entero = (v: FormDataEntryValue | null) => {
  const n = Number(texto(v));
  return Number.isInteger(n) && n > 0 ? n : 0;
};

/** Solo rutas internas. */
function destino(valor: string, relleno = "/amigos"): string {
  return valor.startsWith("/") && !valor.startsWith("//") ? valor : relleno;
}

function volverCon(volver: string, aviso?: string): never {
  const base = destino(volver);
  const sep = base.includes("?") ? "&" : "?";
  redirect(aviso ? `${base}${sep}aviso=${encodeURIComponent(aviso)}` : base);
}

/** Agregar a alguien escribiendo su usuario. */
export async function accionAmigoPorNombre(_previo: EstadoAmigos, datos: FormData): Promise<EstadoAmigos> {
  const yo = await usuarioActual();
  if (!yo) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (!yo.username) return { error: "Primero elegí tu usuario en Mi cuenta." };
  const v = revisarUsuario(texto(datos.get("usuario")));
  if (!v.ok) return { error: v.error };
  const otro = await usuarioPorNombre(v.usuario);
  if (!otro) return { error: "No hay nadie con ese usuario." };
  const r = await pedirAmistad(yo.id, otro.id);
  if (!r.ok) return { error: r.error };
  return { aviso: r.aceptada ? `Ahora tenés a ${v.usuario} de amigo.` : `Solicitud enviada a ${v.usuario}.` };
}

export async function accionPedirAmistad(datos: FormData): Promise<void> {
  const yo = await usuarioActual();
  const volver = texto(datos.get("volver"));
  if (!yo) redirect("/ingresar");
  if (!yo.username) volverCon(volver, "Primero elegí tu usuario en Mi cuenta.");
  const r = await pedirAmistad(yo.id, entero(datos.get("usuarioId")));
  volverCon(volver, r.ok ? (r.aceptada ? "Ahora son amigos." : "Solicitud enviada.") : r.error);
}

export async function accionAceptarAmistad(datos: FormData): Promise<void> {
  const yo = await usuarioActual();
  if (!yo) redirect("/ingresar");
  const ok = await aceptarAmistad(yo.id, entero(datos.get("usuarioId")));
  volverCon(texto(datos.get("volver")), ok ? "Ahora son amigos." : "No se pudo aceptar la solicitud.");
}

export async function accionQuitarAmistad(datos: FormData): Promise<void> {
  const yo = await usuarioActual();
  if (!yo) redirect("/ingresar");
  await quitarAmistad(yo.id, entero(datos.get("usuarioId")));
  volverCon(texto(datos.get("volver")));
}

export async function accionDesafiar(datos: FormData): Promise<void> {
  const yo = await usuarioActual();
  if (!yo) redirect("/ingresar");
  const r = await crearDuelo(yo.id, entero(datos.get("usuarioId")), texto(datos.get("tipo")) || "escudos");
  if (!r.ok) volverCon(texto(datos.get("volver")), r.error);
  redirect(`/duelo/${r.id}`);
}

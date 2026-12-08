"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { juegoOpciones, nuevaRonda, responder, type ResolucionOpciones } from "./opciones";

export type EstadoOpciones = { error?: string; resultado?: ResolucionOpciones };

const texto = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

export async function accionComenzarOpciones(_previo: EstadoOpciones, datos: FormData): Promise<EstadoOpciones> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };

  const juego = texto(datos.get("juego"));
  if (!juegoOpciones(juego)) return { error: "Ese juego no existe." };

  try {
    const r = await nuevaRonda(usuario.id, juego);
    if (!r.ok) return { error: r.error };
  } catch (e) {
    console.error("comenzar opciones", e);
    return { error: "No se pudo empezar la jugada. Probá de nuevo." };
  }

  revalidatePath(`/minijuegos/${juego}`);
  return {};
}

export async function accionResponderOpciones(_previo: EstadoOpciones, datos: FormData): Promise<EstadoOpciones> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };

  const rondaId = Number(datos.get("ronda"));
  if (!Number.isInteger(rondaId)) return { error: "Jugada inválida." };

  const seAcaboElTiempo = datos.get("vencida") === "1";
  const opcion = seAcaboElTiempo ? null : texto(datos.get("opcion")).slice(0, 40) || null;
  if (!seAcaboElTiempo && !opcion) return { error: "Elegí una opción." };

  try {
    const r = await responder(usuario.id, rondaId, opcion, seAcaboElTiempo);
    if (!r) return { error: "Esa jugada ya se cerró." };
    // Igual que en el otro juego: no se revalida acá para que el resultado
    // no quede tapado por la pantalla de inicio.
    return { resultado: r };
  } catch (e) {
    console.error("responder opciones", e);
    return { error: "No se pudo guardar la respuesta." };
  }
}

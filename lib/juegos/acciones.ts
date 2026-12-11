"use server";

import { revalidatePath } from "next/cache";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { nuevaRonda, responder, type Resolucion } from "./resultado";

export type EstadoJuego = { error?: string; resultado?: Resolucion };

const entero = (v: FormDataEntryValue | null): number | null => {
  if (typeof v !== "string" || v.trim() === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 20 ? n : null;
};

export async function accionComenzar(_previo: EstadoJuego, datos: FormData): Promise<EstadoJuego> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };

  const dificultad = Number(datos.get("dificultad"));
  const clubCrudo = datos.get("club");
  const club = typeof clubCrudo === "string" && clubCrudo.trim() !== "" ? clubCrudo.trim().slice(0, 80) : null;

  try {
    const r = await nuevaRonda(usuario.id, dificultad, club);
    if (!r.ok) return { error: r.error };
  } catch (e) {
    console.error("comenzar", e);
    return { error: "No se pudo empezar la jugada. Probá de nuevo." };
  }

  revalidatePath("/minijuegos/resultado");
  return {};
}

export async function accionResponder(_previo: EstadoJuego, datos: FormData): Promise<EstadoJuego> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };

  const rondaId = Number(datos.get("ronda"));
  if (!Number.isInteger(rondaId)) return { error: "Jugada inválida." };

  // El navegador avisa cuando se le acabó el reloj. El servidor igual tiene
  // su propio límite, así que mentir acá no sirve para ganar tiempo.
  const seAcaboElTiempo = datos.get("vencida") === "1";
  const a = seAcaboElTiempo ? -1 : entero(datos.get("golesA"));
  const b = seAcaboElTiempo ? -1 : entero(datos.get("golesB"));

  if (!seAcaboElTiempo && (a === null || b === null)) {
    return { error: "Poné los dos resultados, de 0 a 20." };
  }

  try {
    const r = await responder(usuario.id, rondaId, a ?? -1, b ?? -1, seAcaboElTiempo);
    if (!r) return { error: "Esa jugada ya se cerró." };
    // A propósito no se revalida la página: hacerlo la vuelve a dibujar, y
    // como la jugada ya está cerrada el servidor devuelve la pantalla de
    // inicio, que pisa el resultado antes de que el jugador lo vea. La
    // página se refresca cuando toca "Seguir jugando".
    return { resultado: r };
  } catch (e) {
    console.error("responder", e);
    return { error: "No se pudo guardar la respuesta." };
  }
}

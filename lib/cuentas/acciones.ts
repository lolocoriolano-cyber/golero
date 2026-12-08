"use server";

import { eq } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { teams, users } from "@/lib/db/schema";
import { MAX_LARGO_NOMBRE, MIN_LARGO_NOMBRE } from "./reglas";
import { abrirSesion, cerrarSesion, limpiarSesionesVencidas, usuarioActual } from "./sesion";
import { autenticar, crearUsuario } from "./usuarios";

export type EstadoForm = { error?: string; correo?: string; aviso?: string };

const texto = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");

/** Solo rutas internas: evita que ?volverA= mande a un sitio de afuera. */
function destinoSeguro(valor: string): string {
  if (!valor.startsWith("/") || valor.startsWith("//")) return "/cuenta";
  return valor;
}

/**
 * El equipo elegido para el censo. "0" es «de ninguno». Cualquier otro valor
 * tiene que ser un equipo que exista en la base; si no, se rechaza.
 */
async function equipoElegido(valor: string): Promise<number | null | "invalido"> {
  if (valor === "") return null;
  const id = Number(valor);
  if (!Number.isInteger(id) || id < 0) return "invalido";
  if (id === 0) return 0;
  const fila = await db.select({ id: teams.id }).from(teams).where(eq(teams.id, id)).limit(1);
  return fila[0] ? id : "invalido";
}

export async function accionRegistro(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const correo = texto(datos.get("correo"));
  const clave = texto(datos.get("clave"));
  const repetir = texto(datos.get("repetir"));

  if (clave !== repetir) return { error: "Las dos contraseñas no coinciden.", correo };

  const equipo = await equipoElegido(texto(datos.get("equipo")));
  if (equipo === null) return { error: "Elegí tu equipo (o «No soy hincha de ningún club»).", correo };
  if (equipo === "invalido") return { error: "Ese equipo no existe. Elegilo de la lista.", correo };

  let id: number;
  try {
    const res = await crearUsuario(correo, clave, equipo);
    if (!res.ok) return { error: res.error, correo };
    id = res.id;
    await abrirSesion(id);
  } catch (e) {
    console.error("registro", e);
    return { error: "Hubo un problema al crear la cuenta. Probá de nuevo en un rato.", correo };
  }

  redirect("/cuenta");
}

export async function accionIngreso(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const correo = texto(datos.get("correo"));
  const clave = texto(datos.get("clave"));
  const volverA = destinoSeguro(texto(datos.get("volverA")));

  try {
    const res = await autenticar(correo, clave);
    if (!res.ok) return { error: res.error, correo };
    await abrirSesion(res.id);
    await limpiarSesionesVencidas();
  } catch (e) {
    console.error("ingreso", e);
    return { error: "Hubo un problema al ingresar. Probá de nuevo en un rato.", correo };
  }

  redirect(volverA);
}

export async function accionSalir(): Promise<void> {
  await cerrarSesion();
  redirect("/");
}

export async function accionNombre(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };

  const nombre = texto(datos.get("nombre")).trim().slice(0, MAX_LARGO_NOMBRE);
  if (nombre && nombre.length < MIN_LARGO_NOMBRE) {
    return { error: `El nombre necesita al menos ${MIN_LARGO_NOMBRE} caracteres.` };
  }

  try {
    await db
      .update(users)
      .set({ displayName: nombre || null })
      .where(eq(users.id, usuario.id));
  } catch (e) {
    console.error("nombre", e);
    return { error: "No se pudo guardar el nombre." };
  }

  return { aviso: nombre ? "Nombre guardado." : "Nombre borrado." };
}

export async function accionEquipo(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };

  const equipo = await equipoElegido(texto(datos.get("equipo")));
  if (equipo === null || equipo === "invalido") return { error: "Elegí un equipo de la lista." };

  try {
    await db.update(users).set({ favoriteTeamId: equipo }).where(eq(users.id, usuario.id));
  } catch (e) {
    console.error("equipo", e);
    return { error: "No se pudo guardar el equipo." };
  }
  return { aviso: "Equipo guardado." };
}

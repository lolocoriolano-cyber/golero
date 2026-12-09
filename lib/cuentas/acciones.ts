"use server";

import { eq, inArray, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { duelAnswers, duelRounds, fantasyTeams, fantasySettled, fantasyTorneos, fantasyResultados, duels, friendships, careerResults, careerRuns, gamePeriodScores, matchPredictions, missionClaims, gameRounds, gameScores, quizRounds, sessions, teams, users } from "@/lib/db/schema";
import { revisarUsuario } from "@/lib/duelos/reglas";
import { correoConfigurado } from "@/lib/correo";
import { CAMPO_TRAMPA, reservarCuentaPorIp, reservarPorIp, revisarMarca } from "./antibot";
import { sinContrasena } from "./google";
import { cambiarConEnlace, pedirRecuperacion } from "./recuperar";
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

  // Freno de robots (ver lib/cuentas/antibot.ts). El campo trampa da el mismo
  // mensaje que cualquier error, para no avisarle al robot qué lo delató.
  if (texto(datos.get(CAMPO_TRAMPA)) !== "") return { error: "No se pudo crear la cuenta. Probá de nuevo.", correo };
  const problema = revisarMarca(texto(datos.get("marca")));
  if (problema) return { error: problema, correo };

  const equipo = await equipoElegido(texto(datos.get("equipo")));
  // El equipo es opcional: sin elegir queda en null y se puede completar después en Mi cuenta.
  if (equipo === "invalido") return { error: "Ese equipo no existe. Elegilo de la lista.", correo };

  let id: number;
  try {
    if (!(await reservarCuentaPorIp())) {
      return { error: "Se crearon demasiadas cuentas desde esta conexión hoy. Probá mañana.", correo };
    }
    const res = await crearUsuario(correo, clave, equipo === null ? null : equipo);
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

/** Pedidos de recuperación por día desde una misma conexión. */
const MAX_RECUPERAR_POR_IP = 30;

export async function accionRecuperar(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const correo = texto(datos.get("correo"));
  if (!correoConfigurado()) return { error: "Recuperar la contraseña todavía no está disponible. Probá más tarde.", correo };

  if (texto(datos.get(CAMPO_TRAMPA)) !== "") return { error: "No se pudo enviar. Probá de nuevo.", correo };
  const problema = revisarMarca(texto(datos.get("marca")));
  if (problema) return { error: problema, correo };

  try {
    if (!(await reservarPorIp("recuperar", MAX_RECUPERAR_POR_IP))) {
      return { error: "Hiciste demasiados pedidos hoy. Probá mañana.", correo };
    }
    await pedirRecuperacion(correo);
  } catch (e) {
    console.error("recuperar", e);
    return { error: "No pudimos enviar el correo. Probá de nuevo en un rato.", correo };
  }

  // El mismo mensaje exista o no la cuenta.
  return {
    aviso: "Si hay una cuenta con ese correo, te mandamos un enlace para elegir una contraseña nueva. Revisá también la carpeta de spam. El enlace vence en una hora.",
  };
}

export async function accionNuevaClave(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const token = texto(datos.get("token"));
  const clave = texto(datos.get("clave"));
  if (clave !== texto(datos.get("repetir"))) return { error: "Las dos contraseñas no coinciden." };

  try {
    const res = await cambiarConEnlace(token, clave);
    if (!res.ok) return { error: res.error };
    await abrirSesion(res.userId);
  } catch (e) {
    console.error("nueva clave", e);
    return { error: "No se pudo cambiar la contraseña. Probá de nuevo en un rato." };
  }

  redirect("/cuenta?clave=cambiada");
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

/** El usuario público: único, en minúsculas. Lo usan el perfil y los amigos. */
export async function accionUsuario(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };
  const v = revisarUsuario(texto(datos.get("usuario")));
  if (!v.ok) return { error: v.error };
  if (v.usuario === usuario.username) return { aviso: "Ese ya es tu usuario." };
  try {
    await db.update(users).set({ username: v.usuario }).where(eq(users.id, usuario.id));
  } catch (e) {
    const codigos = [e, (e as { cause?: unknown })?.cause].map((x) => (x as { errno?: number } | undefined)?.errno);
    if (codigos.includes(1062)) return { error: "Ese usuario ya está en uso. Probá con otro." };
    console.error("usuario", e);
    return { error: "No se pudo guardar el usuario." };
  }
  return { aviso: `Listo: ahora sos @${v.usuario}.` };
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

/**
 * Borra la cuenta y todo lo que es de la persona: sesiones, jugadas y
 * puntajes. Pide la contraseña para que no lo haga cualquiera que encuentre
 * la sesión abierta. No se puede deshacer.
 */
export async function accionBorrarCuenta(_previo: EstadoForm, datos: FormData): Promise<EstadoForm> {
  const usuario = await usuarioActual();
  if (!usuario) return { error: "Tu sesión venció. Volvé a ingresar." };
  if (datos.get("confirmo") !== "si") return { error: "Marcá la casilla para confirmar." };

  // Las cuentas creadas con Google que no tienen contraseña se confirman solo con la casilla.
  if (!(await sinContrasena(usuario.id))) {
    const res = await autenticar(usuario.email, texto(datos.get("clave")));
    if (!res.ok) return { error: "La contraseña no es correcta." };
  }

  try {
    await db.transaction(async (tx) => {
      // Amigos y desafíos: se borran los de la persona y todo lo que cuelga de ellos.
      const suyos = await tx
        .select({ id: duels.id })
        .from(duels)
        .where(or(eq(duels.challengerId, usuario.id), eq(duels.opponentId, usuario.id)));
      if (suyos.length) {
        const ids = suyos.map((d) => d.id);
        await tx.delete(duelAnswers).where(inArray(duelAnswers.duelId, ids));
        await tx.delete(duelRounds).where(inArray(duelRounds.duelId, ids));
        await tx.delete(duels).where(inArray(duels.id, ids));
      }
      await tx.delete(friendships).where(or(eq(friendships.userLow, usuario.id), eq(friendships.userHigh, usuario.id)));
      await tx.delete(missionClaims).where(eq(missionClaims.userId, usuario.id));
      await tx.delete(matchPredictions).where(eq(matchPredictions.userId, usuario.id));
      await tx.delete(careerRuns).where(eq(careerRuns.userId, usuario.id));
      await tx.delete(fantasyTeams).where(eq(fantasyTeams.userId, usuario.id));
      await tx.delete(fantasySettled).where(eq(fantasySettled.userId, usuario.id));
      await tx.delete(fantasyTorneos).where(eq(fantasyTorneos.userId, usuario.id));
      await tx.delete(fantasyResultados).where(eq(fantasyResultados.userId, usuario.id));
      await tx.delete(careerResults).where(eq(careerResults.userId, usuario.id));
      await tx.delete(quizRounds).where(eq(quizRounds.userId, usuario.id));
      await tx.delete(gameRounds).where(eq(gameRounds.userId, usuario.id));
      await tx.delete(gamePeriodScores).where(eq(gamePeriodScores.userId, usuario.id));
      await tx.delete(gameScores).where(eq(gameScores.userId, usuario.id));
      await tx.delete(sessions).where(eq(sessions.userId, usuario.id));
      await tx.delete(users).where(eq(users.id, usuario.id));
    });
  } catch (e) {
    console.error("borrar cuenta", e);
    return { error: "No se pudo borrar la cuenta. Probá de nuevo en un rato." };
  }

  await cerrarSesion();
  redirect("/?cuenta=borrada");
}

/**
 * Sesiones guardadas en la base.
 *
 * En la cookie viaja un valor aleatorio de 32 bytes. En la base se guarda su
 * sha256, así que la cookie es el único lugar donde existe el valor real.
 * Guardar la sesión en la base (en lugar de firmar los datos y mandarlos en la
 * cookie) permite cerrar sesión de verdad y cortar accesos cuando haga falta.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, lt } from "drizzle-orm";
import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { sessions, users } from "@/lib/db/schema";
import { calcularFichas, type EstadoFichas } from "./fichas";

const COOKIE = "golero_sesion";
const DIAS = 30;
const MS_DURACION = DIAS * 24 * 60 * 60 * 1000;

const idDe = (token: string) => createHash("sha256").update(token).digest("hex");

export type UsuarioSesion = {
  id: number;
  email: string;
  displayName: string | null;
  createdAt: Date;
  estado: EstadoFichas;
  /** Equipo del censo: null si todavía no eligió, 0 si no es hincha de ninguno. */
  favoriteTeamId: number | null;
  /** Nombre público para amigos y perfil; null si todavía no lo eligió. */
  username: string | null;
};

/** Crea la sesión y deja la cookie. Solo se puede llamar desde una acción del servidor. */
export async function abrirSesion(userId: number): Promise<void> {
  const token = randomBytes(32).toString("base64url");
  const ahora = new Date();
  const vence = new Date(ahora.getTime() + MS_DURACION);

  await db.insert(sessions).values({ id: idDe(token), userId, createdAt: ahora, expiresAt: vence });

  const tarro = await cookies();
  tarro.set(COOKIE, token, {
    httpOnly: true,
    // En desarrollo el sitio va por http y una cookie "secure" no se guardaría.
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: vence,
  });
}

export async function cerrarSesion(): Promise<void> {
  const tarro = await cookies();
  const token = tarro.get(COOKIE)?.value;
  if (token) {
    await db.delete(sessions).where(eq(sessions.id, idDe(token)));
  }
  tarro.delete(COOKIE);
}

/**
 * Quién está conectado, con el saldo de fichas ya puesto al día.
 *
 * El saldo se calcula, no se guarda: así una visita a la página no escribe en
 * la base. Se guarda recién cuando se gastan fichas.
 */
export async function usuarioActual(): Promise<UsuarioSesion | null> {
  const tarro = await cookies();
  const token = tarro.get(COOKIE)?.value;
  if (!token) return null;

  // Si la base no responde, se trata como "nadie conectado" en lugar de
  // romper la página: el visitante ve el formulario, no un error del servidor.
  let filas: Array<{
    id: number;
    email: string;
    displayName: string | null;
    createdAt: Date;
    fichas: number;
    fichasAt: Date;
    favoriteTeamId: number | null;
    username: string | null;
  }>;
  try {
    filas = await db
      .select({
        id: users.id,
        email: users.email,
        displayName: users.displayName,
        createdAt: users.createdAt,
        fichas: users.fichas,
        fichasAt: users.fichasAt,
        favoriteTeamId: users.favoriteTeamId,
        username: users.username,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.id, idDe(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);
  } catch (e) {
    console.error("usuarioActual", e);
    return null;
  }

  const u = filas[0];
  if (!u) return null;

  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    createdAt: u.createdAt,
    estado: calcularFichas(u.fichas, u.fichasAt),
    favoriteTeamId: u.favoriteTeamId,
    username: u.username,
  };
}

/** Borra las sesiones vencidas. Se llama al ingresar, que ya escribe en la base. */
export async function limpiarSesionesVencidas(): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, new Date()));
}

/**
 * «Continuar con Google» (OAuth 2.0 con código de autorización y PKCE), sin
 * librerías: dos llamadas a Google con fetch.
 *
 * 1. /api/auth/google arma el pedido con un `state` y un verificador PKCE
 *    al azar, los guarda en una cookie corta y manda a la persona a Google.
 * 2. Google vuelve a /api/auth/google/callback con un código. Se comprueba el
 *    `state`, se cambia el código por un token y se piden los datos de la
 *    cuenta (identificador, correo y si el correo está verificado).
 * 3. La cuenta de Golero se busca por ese identificador; si no está, por el
 *    correo (solo si Google lo da por verificado) y se vinculan; si tampoco,
 *    se crea una nueva. Las cuentas creadas así no tienen contraseña: pueden
 *    ponerse una con «Olvidé mi contraseña».
 *
 * Variables de entorno: GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET. Sin ellas
 * el botón no aparece.
 */
import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { SITE_URL } from "@/lib/site";
import { FICHAS_INICIALES } from "./fichas";
import { correoValido, normalizarCorreo } from "./usuarios";

export const COOKIE_GOOGLE = "golero_google";

/** Marca que se guarda como contraseña en las cuentas creadas con Google: no es un hash válido, así que no deja entrar. */
export const SIN_CLAVE = "google$sin-clave";

export function googleConfigurado(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export const urlRetorno = () => `${SITE_URL}/api/auth/google/callback`;

/** Valores para la cookie y la dirección de Google a la que se manda a la persona. */
export function iniciar(): { state: string; verificador: string; url: string } {
  const state = randomBytes(24).toString("base64url");
  const verificador = randomBytes(48).toString("base64url");
  const desafio = createHash("sha256").update(verificador).digest("base64url");
  const p = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID ?? "",
    redirect_uri: urlRetorno(),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: desafio,
    code_challenge_method: "S256",
    prompt: "select_account",
  });
  return { state, verificador, url: `https://accounts.google.com/o/oauth2/v2/auth?${p}` };
}

type DatosGoogle = { sub: string; email: string; verificado: boolean; nombre: string | null };

/** Cambia el código por un token y pide los datos de la cuenta. */
export async function datosDeGoogle(codigo: string, verificador: string): Promise<DatosGoogle> {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: codigo,
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: urlRetorno(),
      grant_type: "authorization_code",
      code_verifier: verificador,
    }),
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!r.ok) throw new Error(`Google token ${r.status}`);
  const token = (await r.json()) as { access_token?: string };
  if (!token.access_token) throw new Error("Google no devolvió token");

  const u = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { authorization: `Bearer ${token.access_token}` },
    signal: AbortSignal.timeout(15000),
    cache: "no-store",
  });
  if (!u.ok) throw new Error(`Google userinfo ${u.status}`);
  const d = (await u.json()) as { sub?: string; email?: string; email_verified?: boolean; given_name?: string };
  if (!d.sub || !d.email) throw new Error("Google no devolvió la cuenta");
  return { sub: d.sub, email: d.email, verificado: d.email_verified === true, nombre: d.given_name ?? null };
}

export type ResultadoGoogle =
  | { ok: true; id: number; nueva: boolean }
  | { ok: false; error: string; necesitaCupo?: boolean };

/**
 * Encuentra, vincula o crea la cuenta. `hayCupo` dice si esta conexión
 * todavía puede crear cuentas hoy (el mismo freno que el registro común);
 * se consulta solo si hay que crear una.
 */
export async function cuentaDeGoogle(d: DatosGoogle, hayCupo: () => Promise<boolean>): Promise<ResultadoGoogle> {
  const ahora = new Date();
  const porSub = await db.select({ id: users.id }).from(users).where(eq(users.googleSub, d.sub)).limit(1);
  if (porSub[0]) {
    await db.update(users).set({ lastLoginAt: ahora }).where(eq(users.id, porSub[0].id));
    return { ok: true, id: porSub[0].id, nueva: false };
  }

  const correo = normalizarCorreo(d.email);
  if (!d.verificado || !correoValido(correo)) {
    return { ok: false, error: "Tu cuenta de Google no tiene un correo verificado." };
  }

  const porCorreo = await db.select({ id: users.id }).from(users).where(eq(users.email, correo)).limit(1);
  if (porCorreo[0]) {
    await db.update(users).set({ googleSub: d.sub, lastLoginAt: ahora }).where(eq(users.id, porCorreo[0].id));
    return { ok: true, id: porCorreo[0].id, nueva: false };
  }

  if (!(await hayCupo())) {
    return { ok: false, error: "Se crearon demasiadas cuentas desde esta conexión hoy. Probá mañana.", necesitaCupo: true };
  }
  const res = await db.insert(users).values({
    email: correo,
    passwordHash: SIN_CLAVE,
    googleSub: d.sub,
    fichas: FICHAS_INICIALES,
    fichasAt: ahora,
    createdAt: ahora,
    lastLoginAt: ahora,
  });
  const id = Number((res as unknown as Array<{ insertId?: number }>)[0]?.insertId);
  if (!id) return { ok: false, error: "No se pudo crear la cuenta. Probá de nuevo." };
  return { ok: true, id, nueva: true };
}

/** ¿La cuenta se creó con Google y todavía no tiene contraseña propia? */
export async function sinContrasena(userId: number): Promise<boolean> {
  const f = await db.select({ h: users.passwordHash }).from(users).where(eq(users.id, userId)).limit(1);
  return f[0]?.h === SIN_CLAVE;
}

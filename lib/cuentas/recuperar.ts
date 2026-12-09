/**
 * «Olvidé mi contraseña».
 *
 * 1. La persona escribe su correo. Si hay una cuenta, se le manda un enlace
 *    con un valor al azar; en la base queda solo su sha256.
 * 2. La respuesta en pantalla es la misma exista o no la cuenta, para no
 *    confirmarle a nadie qué correos están registrados.
 * 3. El enlace vence a la hora y sirve una sola vez. Al usarlo se cierran
 *    todas las sesiones abiertas de esa cuenta (si alguien la estaba usando,
 *    queda afuera) y se anulan los demás enlaces pendientes.
 */
import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, gte, isNull, lt, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { loginAttempts, passwordResets, sessions, users } from "@/lib/db/schema";
import { enviarCorreo } from "@/lib/correo";
import { SITE_URL } from "@/lib/site";
import { hashearClave } from "./password";
import { correoValido, normalizarCorreo, revisarClave } from "./usuarios";

const VIGENCIA_MS = 60 * 60 * 1000;
/** Correos por cuenta por hora: frena que alguien le llene la casilla a otro. */
const MAX_POR_HORA = 10;

const hash = (v: string) => createHash("sha256").update(v).digest("hex");

/** Manda el enlace si el correo tiene cuenta. No avisa si no la tiene. */
export async function pedirRecuperacion(correoCrudo: string): Promise<void> {
  const correo = normalizarCorreo(correoCrudo);
  if (!correoValido(correo)) return;

  const filas = await db.select({ id: users.id }).from(users).where(eq(users.email, correo)).limit(1);
  const u = filas[0];
  if (!u) return;

  const ahora = new Date();
  const recientes = await db
    .select({ n: sql<number>`COUNT(*)` })
    .from(passwordResets)
    .where(and(eq(passwordResets.userId, u.id), gte(passwordResets.createdAt, new Date(ahora.getTime() - 60 * 60 * 1000))));
  if (Number(recientes[0]?.n ?? 0) >= MAX_POR_HORA) return;

  // Limpieza de enlaces viejos, de paso.
  await db.delete(passwordResets).where(lt(passwordResets.expiresAt, new Date(ahora.getTime() - 24 * 60 * 60 * 1000)));

  const token = randomBytes(32).toString("base64url");
  await db.insert(passwordResets).values({
    tokenHash: hash(token),
    userId: u.id,
    createdAt: ahora,
    expiresAt: new Date(ahora.getTime() + VIGENCIA_MS),
  });

  const enlace = `${SITE_URL}/recuperar/${token}`;
  try {
    await enviarCorreo({
    para: correo,
    asunto: "Cambiá tu contraseña de Golero",
    texto:
      `Hola:\n\nPediste cambiar la contraseña de tu cuenta de Golero. Entrá a este enlace para elegir una nueva:\n\n${enlace}\n\n` +
      `El enlace vence en una hora y sirve una sola vez.\n\nSi no lo pediste vos, ignorá este correo: tu contraseña sigue igual.\n\nGolero`,
    html:
      `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5;color:#111">` +
      `<p>Hola:</p><p>Pediste cambiar la contraseña de tu cuenta de Golero.</p>` +
      `<p><a href="${enlace}" style="display:inline-block;background:#22c55e;color:#0b0f14;padding:10px 18px;border-radius:8px;text-decoration:none;font-weight:bold">Elegir una contraseña nueva</a></p>` +
      `<p style="font-size:13px;color:#555">Si el botón no funciona, copiá este enlace en el navegador:<br>${enlace}</p>` +
      `<p style="font-size:13px;color:#555">El enlace vence en una hora y sirve una sola vez. Si no lo pediste vos, ignorá este correo: tu contraseña sigue igual.</p>` +
      `</div>`,
    });
  } catch (e) {
    // Si el correo no salió, el pedido no cuenta para el tope de 3 por hora.
    await db.delete(passwordResets).where(eq(passwordResets.tokenHash, hash(token)));
    throw e;
  }
}

/** ¿El enlace sigue sirviendo? Solo para decidir qué mostrar en la página. */
export async function enlaceValido(token: string): Promise<boolean> {
  if (!token || token.length > 100) return false;
  const filas = await db
    .select({ userId: passwordResets.userId })
    .from(passwordResets)
    .where(and(eq(passwordResets.tokenHash, hash(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date())))
    .limit(1);
  return Boolean(filas[0]);
}

export type ResultadoCambio = { ok: true; userId: number } | { ok: false; error: string };

/** Cambia la contraseña con el enlace. Todo en una transacción con la fila bloqueada. */
export async function cambiarConEnlace(token: string, clave: string): Promise<ResultadoCambio> {
  const problema = revisarClave(clave);
  if (problema) return { ok: false, error: problema };
  if (!token || token.length > 100) return { ok: false, error: "El enlace no es válido." };

  const nuevoHash = await hashearClave(clave);
  const ahora = new Date();

  return db.transaction(async (tx) => {
    const filas = await tx
      .select({ userId: passwordResets.userId, usedAt: passwordResets.usedAt, expiresAt: passwordResets.expiresAt })
      .from(passwordResets)
      .where(eq(passwordResets.tokenHash, hash(token)))
      .for("update")
      .limit(1);
    const r = filas[0];
    if (!r || r.usedAt || r.expiresAt <= ahora) {
      return { ok: false as const, error: "El enlace venció o ya se usó. Pedí uno nuevo." };
    }

    await tx.update(users).set({ passwordHash: nuevoHash }).where(eq(users.id, r.userId));
    await tx.update(passwordResets).set({ usedAt: ahora }).where(eq(passwordResets.tokenHash, hash(token)));
    // Los otros enlaces pendientes de la cuenta dejan de servir.
    await tx
      .update(passwordResets)
      .set({ usedAt: ahora })
      .where(and(eq(passwordResets.userId, r.userId), isNull(passwordResets.usedAt)));
    // Afuera todas las sesiones abiertas.
    await tx.delete(sessions).where(eq(sessions.userId, r.userId));
    // Y se levanta el freno por intentos fallidos de ese correo.
    const correo = await tx.select({ email: users.email }).from(users).where(eq(users.id, r.userId)).limit(1);
    if (correo[0]) await tx.delete(loginAttempts).where(eq(loginAttempts.clave, hash(correo[0].email)));

    return { ok: true as const, userId: r.userId };
  });
}

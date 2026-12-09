/**
 * Panel de administración: solo para la cuenta del dueño del sitio.
 *
 * El correo no se escribe en el código (el repositorio puede ser público):
 * se guarda su sha256. También se puede sumar otro con la variable
 * ADMIN_EMAIL, si algún día hace falta.
 */
import { createHash } from "node:crypto";
import { usuarioActual, type UsuarioSesion } from "@/lib/cuentas/sesion";

const ADMINS_SHA256 = new Set(["b11ade1ffe4829ce76082adb641a565b31823b2fa7d44a1082fecce802e22c7c"]);

export function esAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  const e = email.trim().toLowerCase();
  const extra = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  if (extra && e === extra) return true;
  return ADMINS_SHA256.has(createHash("sha256").update(e).digest("hex"));
}

/** El usuario de la sesión, solo si es administrador. */
export async function adminActual(): Promise<UsuarioSesion | null> {
  const u = await usuarioActual();
  return u && esAdmin(u.email) ? u : null;
}

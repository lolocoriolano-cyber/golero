/**
 * Freno para los robots que crean cuentas en masa, sin servicios externos
 * (nada de captchas de terceros, que además ponen cookies):
 *
 * 1. Un campo trampa que una persona no ve y un robot suele completar.
 * 2. Una marca de tiempo firmada en el formulario: si se envía en menos de
 *    3 segundos, no lo llenó una persona. Va firmada para que no se pueda
 *    fabricar una vieja.
 * 3. Un máximo de cuentas por día desde la misma IP. La IP no se guarda:
 *    solo un sha256 de la IP junto con el día.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { headers } from "next/headers";
import { db } from "@/lib/db";

export const CAMPO_TRAMPA = "sitio_web";
const MIN_SEGUNDOS = 0; // sin mínimo: lo pidió el dueño del sitio (molestaba a personas reales)
const MAX_HORAS = 6;
export const MAX_CUENTAS_POR_IP = 5;

function secreto(): string {
  // Derivado de la clave del cron, para no sumar otra variable de entorno.
  return createHash("sha256").update(`registro:${process.env.CRON_SECRET ?? "golero"}`).digest("hex");
}

function firmar(valor: string): string {
  return createHmac("sha256", secreto()).update(valor).digest("base64url");
}

/** La marca que va escondida en el formulario de registro. */
export function marcaDeFormulario(ahora = Date.now()): string {
  const t = String(ahora);
  return `${t}.${firmar(t)}`;
}

/** Devuelve un problema, o null si la marca es válida y pasó el tiempo mínimo. */
export function revisarMarca(marca: string, ahora = Date.now()): string | null {
  const [t, firma] = marca.split(".");
  if (!t || !firma) return "El formulario venció. Recargá la página y probá de nuevo.";
  const esperada = Buffer.from(firmar(t));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) {
    return "El formulario venció. Recargá la página y probá de nuevo.";
  }
  const edad = ahora - Number(t);
  if (!Number.isFinite(edad) || edad > MAX_HORAS * 60 * 60 * 1000) {
    return "El formulario venció. Recargá la página y probá de nuevo.";
  }
  if (edad < MIN_SEGUNDOS * 1000) return "Fuiste demasiado rápido. Esperá unos segundos y volvé a enviar.";
  return null;
}

async function ipActual(): Promise<string> {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "desconocida").trim();
}

function claveDe(ip: string, dia: string) {
  return createHash("sha256").update(`${ip}|${dia}|${secreto()}`).digest("hex");
}

/**
 * Suma uno al contador de hoy de esta IP para `tipo`, si todavía no llegó a
 * `maximo`. Es una sola sentencia condicional, así que dos envíos simultáneos
 * no lo pasan.
 */
export async function reservarPorIp(tipo: string, maximo: number): Promise<boolean> {
  const dia = new Date().toISOString().slice(0, 10);
  const ip = await ipActual();
  // Las cuentas conservan la clave de siempre; los demás usos llevan su tipo adelante.
  const clave = claveDe(tipo === "cuenta" ? ip : `${tipo}|${ip}`, dia);
  await db.execute(sql`INSERT IGNORE INTO signup_limits (clave, cuentas, dia) VALUES (${clave}, 0, ${dia})`);
  const res = await db.execute(
    sql`UPDATE signup_limits SET cuentas = cuentas + 1 WHERE clave = ${clave} AND cuentas < ${maximo}`,
  );
  // Limpieza de días viejos, de paso.
  await db.execute(sql`DELETE FROM signup_limits WHERE dia < ${dia}`);
  return ((res as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0) > 0;
}

/** Suma una cuenta a la IP de hoy, si todavía no llegó al máximo. */
export function reservarCuentaPorIp(): Promise<boolean> {
  return reservarPorIp("cuenta", MAX_CUENTAS_POR_IP);
}

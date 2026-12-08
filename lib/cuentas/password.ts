/**
 * Cifrado de contraseñas con scrypt, que viene incluido en Node.
 *
 * Se eligió scrypt a propósito en lugar de bcrypt o argon2: esas librerías se
 * compilan al instalarse y en este hosting las dependencias nativas ya fallaron
 * antes. scrypt no instala nada y es igual de sólido para este uso.
 *
 * El formato guardado es: scrypt$N$r$p$sal$clave (sal y clave en base64).
 * Lleva los parámetros adentro para poder subirlos más adelante sin invalidar
 * las contraseñas ya guardadas.
 */
import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

export { MAX_LARGO_CLAVE, MIN_LARGO_CLAVE } from "./reglas";

const scryptAsync = promisify(scrypt) as (
  clave: string | Buffer,
  sal: Buffer,
  largo: number,
  opciones: { N: number; r: number; p: number; maxmem: number },
) => Promise<Buffer>;

const N = 16384; // 2^14: unos 16 MB de memoria por verificación
const R = 8;
const P = 1;
const LARGO = 64;
const MAXMEM = 64 * 1024 * 1024;

/** Unifica la forma de los acentos para que la misma contraseña siempre coincida. */
const normalizar = (clave: string) => clave.normalize("NFKC");

export async function hashearClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const derivada = await scryptAsync(normalizar(clave), sal, LARGO, { N, r: R, p: P, maxmem: MAXMEM });
  return ["scrypt", N, R, P, sal.toString("base64"), derivada.toString("base64")].join("$");
}

export async function verificarClave(clave: string, guardado: string): Promise<boolean> {
  const partes = guardado.split("$");
  if (partes.length !== 6 || partes[0] !== "scrypt") return false;

  const n = Number(partes[1]);
  const r = Number(partes[2]);
  const p = Number(partes[3]);
  if (!Number.isInteger(n) || !Number.isInteger(r) || !Number.isInteger(p)) return false;

  let sal: Buffer;
  let esperada: Buffer;
  try {
    sal = Buffer.from(partes[4], "base64");
    esperada = Buffer.from(partes[5], "base64");
  } catch {
    return false;
  }
  if (sal.length === 0 || esperada.length === 0) return false;

  try {
    const derivada = await scryptAsync(normalizar(clave), sal, esperada.length, { N: n, r, p, maxmem: MAXMEM });
    return derivada.length === esperada.length && timingSafeEqual(derivada, esperada);
  } catch {
    return false;
  }
}

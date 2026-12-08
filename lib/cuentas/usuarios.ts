/**
 * Alta de cuentas, verificación de contraseña y gasto de fichas.
 * Todo lo que escribe en la tabla de usuarios pasa por acá.
 */
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { loginAttempts, users } from "@/lib/db/schema";
import { calcularFichas, FICHAS_INICIALES, TOPE_FICHAS } from "./fichas";
import { hashearClave, verificarClave } from "./password";
import { MAX_LARGO_CLAVE, MAX_LARGO_CORREO, MIN_LARGO_CLAVE } from "./reglas";

/** Tras 10 fallos seguidos, el correo queda frenado 15 minutos. */
const MAX_FALLOS = 10;
const VENTANA_MS = 15 * 60 * 1000;

const LARGO_MAX_CORREO = MAX_LARGO_CORREO;

export type Resultado = { ok: true; id: number } | { ok: false; error: string };

/** Minúsculas y sin espacios al borde: así "Juan@X.com" y "juan@x.com" son la misma cuenta. */
export function normalizarCorreo(correo: string): string {
  return correo.trim().toLowerCase();
}

/**
 * Comprobación deliberadamente simple: un arroba, algo antes, y un punto
 * después. Validar correos con más detalle rechaza direcciones válidas y no
 * sirve para saber si existen; para eso hace falta mandarles un mensaje.
 */
export function correoValido(correo: string): boolean {
  if (correo.length < 3 || correo.length > LARGO_MAX_CORREO) return false;
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(correo);
}

export function revisarClave(clave: string): string | null {
  if (clave.length < MIN_LARGO_CLAVE) return `La contraseña necesita al menos ${MIN_LARGO_CLAVE} caracteres.`;
  if (clave.length > MAX_LARGO_CLAVE) return `La contraseña no puede pasar de ${MAX_LARGO_CLAVE} caracteres.`;
  if (!clave.trim()) return "La contraseña no puede ser solo espacios.";
  return null;
}

const claveIntentos = (correo: string) => createHash("sha256").update(correo).digest("hex");

/**
 * ¿Chocó con el índice único del correo? MySQL avisa con el error 1062, pero
 * Drizzle envuelve el error del conector, así que el código aparece en
 * `cause` y hay que recorrer la cadena.
 */
function esCorreoDuplicado(e: unknown): boolean {
  for (let actual = e, saltos = 0; actual && saltos < 5; saltos++) {
    const o = actual as { errno?: number; code?: string; cause?: unknown };
    if (o.errno === 1062 || o.code === "ER_DUP_ENTRY") return true;
    actual = o.cause;
  }
  return false;
}

export async function crearUsuario(correoCrudo: string, clave: string, favoriteTeamId: number | null = null): Promise<Resultado> {
  const correo = normalizarCorreo(correoCrudo);
  if (!correoValido(correo)) return { ok: false, error: "Ese correo no parece válido." };
  const problema = revisarClave(clave);
  if (problema) return { ok: false, error: problema };

  const ahora = new Date();
  try {
    const res = await db.insert(users).values({
      email: correo,
      passwordHash: await hashearClave(clave),
      fichas: FICHAS_INICIALES,
      fichasAt: ahora,
      createdAt: ahora,
      lastLoginAt: ahora,
      favoriteTeamId,
    });
    const insertId = (res as unknown as Array<{ insertId?: number }>)[0]?.insertId;
    if (!insertId) return { ok: false, error: "No se pudo crear la cuenta. Probá de nuevo." };
    return { ok: true, id: Number(insertId) };
  } catch (e) {
    if (esCorreoDuplicado(e)) return { ok: false, error: "Ya existe una cuenta con ese correo." };
    throw e;
  }
}

/**
 * Verifica el ingreso. El mensaje de error es el mismo si el correo no existe
 * o si la contraseña está mal, para no confirmarle a nadie qué correos están
 * registrados.
 */
export async function autenticar(correoCrudo: string, clave: string): Promise<Resultado> {
  const correo = normalizarCorreo(correoCrudo);
  const generico = "Correo o contraseña incorrectos.";
  if (!correoValido(correo) || !clave) return { ok: false, error: generico };

  const key = claveIntentos(correo);
  const ahora = new Date();

  const previos = await db.select().from(loginAttempts).where(eq(loginAttempts.clave, key)).limit(1);
  const registro = previos[0];
  const dentroDeVentana = registro ? ahora.getTime() - registro.desde.getTime() < VENTANA_MS : false;

  if (registro && dentroDeVentana && registro.fallos >= MAX_FALLOS) {
    const minutos = Math.ceil((VENTANA_MS - (ahora.getTime() - registro.desde.getTime())) / 60000);
    return { ok: false, error: `Demasiados intentos fallidos. Probá de nuevo en ${minutos} min.` };
  }

  const filas = await db
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, correo))
    .limit(1);

  const u = filas[0];
  const correcta = u ? await verificarClave(clave, u.passwordHash) : false;

  if (!u || !correcta) {
    const fallos = registro && dentroDeVentana ? registro.fallos + 1 : 1;
    const desde = registro && dentroDeVentana ? registro.desde : ahora;
    await db
      .insert(loginAttempts)
      .values({ clave: key, fallos, desde })
      .onDuplicateKeyUpdate({ set: { fallos, desde } });
    return { ok: false, error: generico };
  }

  if (registro) await db.delete(loginAttempts).where(eq(loginAttempts.clave, key));
  await db.update(users).set({ lastLoginAt: ahora }).where(eq(users.id, u.id));
  return { ok: true, id: u.id };
}

export type GastoFichas =
  | { ok: true; restantes: number }
  | { ok: false; error: string; restantes: number };

/**
 * Descuenta fichas, dejando primero el saldo al día.
 *
 * Va dentro de una transacción con la fila bloqueada: si el mismo usuario abre
 * dos partidas a la vez, no puede gastar dos veces las mismas fichas.
 * Todavía no la usa ninguna pantalla; queda lista para los minijuegos.
 */
export async function gastarFichas(userId: number, cantidad: number): Promise<GastoFichas> {
  if (!Number.isInteger(cantidad) || cantidad <= 0) {
    return { ok: false, error: "Cantidad inválida.", restantes: 0 };
  }

  return db.transaction(async (tx) => {
    const filas = await tx
      .select({ fichas: users.fichas, fichasAt: users.fichasAt })
      .from(users)
      .where(eq(users.id, userId))
      .for("update")
      .limit(1);

    const u = filas[0];
    if (!u) return { ok: false as const, error: "La cuenta no existe.", restantes: 0 };

    const estado = calcularFichas(u.fichas, u.fichasAt);
    if (estado.fichas < cantidad) {
      if (estado.cambio) {
        await tx
          .update(users)
          .set({ fichas: estado.fichas, fichasAt: estado.fichasAt })
          .where(eq(users.id, userId));
      }
      return { ok: false as const, error: "No te alcanzan las fichas.", restantes: estado.fichas };
    }

    const restantes = estado.fichas - cantidad;
    await tx
      .update(users)
      .set({ fichas: restantes, fichasAt: estado.fichasAt })
      .where(eq(users.id, userId));
    return { ok: true as const, restantes };
  });
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Suma fichas dentro de una transacción que ya existe (para que quien llama
 * pueda anotar en la misma transacción por qué se las dio). Deja primero el
 * saldo al día. Pasarse del tope está permitido.
 */
export async function acreditarFichasTx(tx: Tx, userId: number, cantidad: number): Promise<number> {
  const [u] = await tx.select({ fichas: users.fichas, fichasAt: users.fichasAt }).from(users).where(eq(users.id, userId)).for("update").limit(1);
  if (!u) throw new Error("La cuenta no existe.");
  const estado = calcularFichas(u.fichas, u.fichasAt);
  const nuevo = estado.fichas + cantidad;
  await tx
    .update(users)
    .set({ fichas: nuevo, fichasAt: nuevo >= TOPE_FICHAS ? new Date() : estado.fichasAt })
    .where(eq(users.id, userId));
  return nuevo;
}

/** Cuántas cuentas hay. Para el diagnóstico de /api/estado. */
export async function contarUsuarios(): Promise<number> {
  const filas = await db.select({ n: sql<number>`COUNT(*)` }).from(users);
  return Number(filas[0]?.n ?? 0);
}

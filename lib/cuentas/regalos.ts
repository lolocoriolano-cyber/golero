/**
 * Regalos únicos de fichas. Cada regalo tiene una clave y se aplica una sola
 * vez en la vida: la marca en `_regalos` se inserta en la misma transacción
 * que las fichas, así que si algo falla no queda a medias y se puede reintentar.
 * Lo llama /api/migrate después de aplicar las migraciones.
 */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { acreditarFichasTx } from "./usuarios";

export const REGALOS = [{ clave: "bienvenida-10-fichas-2026-12", fichas: 10 }] as const;

export async function aplicarRegalos(): Promise<Array<{ clave: string; aplicado: boolean; usuarios: number }>> {
  await db.execute(sql`CREATE TABLE IF NOT EXISTS _regalos (
      clave VARCHAR(80) NOT NULL,
      aplicado_el DATETIME NOT NULL,
      PRIMARY KEY (clave)
    )`);

  const salida: Array<{ clave: string; aplicado: boolean; usuarios: number }> = [];
  for (const r of REGALOS) {
    const hecho = await db.transaction(async (tx) => {
      const ins = await tx.execute(sql`INSERT IGNORE INTO _regalos (clave, aplicado_el) VALUES (${r.clave}, ${new Date()})`);
      const afectadas = (ins[0] as unknown as { affectedRows?: number }).affectedRows ?? 0;
      if (afectadas === 0) return -1; // ya se había aplicado
      const todos = await tx.select({ id: users.id }).from(users);
      for (const u of todos) await acreditarFichasTx(tx, u.id, r.fichas);
      return todos.length;
    });
    salida.push({ clave: r.clave, aplicado: hecho >= 0, usuarios: Math.max(hecho, 0) });
  }
  return salida;
}

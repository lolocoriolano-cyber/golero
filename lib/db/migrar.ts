/**
 * Aplica las migraciones pendientes. Es idempotente: las ya aplicadas se saltan.
 * Lo usan /api/migrate (a mano) y el arranque del servidor (instrumentation.ts).
 *
 * Todo corre en una sola conexión con un candado de MySQL: si dos procesos
 * arrancan a la vez, el segundo espera y ve que ya está hecho.
 */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { migraciones } from "@/lib/db/migraciones";

export async function aplicarMigraciones(): Promise<{ aplicadas: string[]; yaEstaban: number; total: number }> {
  return db.transaction(async (tx) => {
    const lock = await tx.execute(sql`SELECT GET_LOCK('golero_migraciones', 60) AS ok`);
    const obtenido = Number(((lock as unknown as Array<Array<{ ok: number | string | null }>>)[0]?.[0]?.ok) ?? 0);
    if (obtenido !== 1) throw new Error("No se pudo obtener el candado de migraciones.");
    try {
      await tx.execute(
        sql`CREATE TABLE IF NOT EXISTS _migraciones (
              nombre VARCHAR(255) NOT NULL,
              aplicada_el DATETIME NOT NULL,
              PRIMARY KEY (nombre)
            )`,
      );
      const filas = await tx.execute(sql`SELECT nombre FROM _migraciones`);
      const hechas = new Set(((filas as unknown as Array<Array<{ nombre: string }>>)[0] ?? []).map((f) => f.nombre));

      const aplicadas: string[] = [];
      for (const m of migraciones) {
        if (hechas.has(m.nombre)) continue;
        for (const s of m.sentencias) await tx.execute(sql.raw(s));
        await tx.execute(sql`INSERT INTO _migraciones (nombre, aplicada_el) VALUES (${m.nombre}, NOW())`);
        aplicadas.push(m.nombre);
      }
      return { aplicadas, yaEstaban: migraciones.length - aplicadas.length, total: migraciones.length };
    } finally {
      await tx.execute(sql`SELECT RELEASE_LOCK('golero_migraciones')`);
    }
  });
}

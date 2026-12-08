/**
 * Mete los partidos históricos en la base.
 *
 * Se puede correr todas las veces que haga falta: cada partido tiene una
 * clave y si ya está se actualiza en vez de duplicarse. Así, cuando se
 * corrige un resultado o se agregan partidos al archivo, alcanza con volver
 * a llamar a /api/migrate.
 */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { triviaMatches } from "@/lib/db/schema";
import { claveDe, partidosHistoricos } from "./partidos-historicos";

export async function cargarHistoricos(): Promise<{ enElArchivo: number; enLaBase: number }> {
  const filas = partidosHistoricos.map((p) => ({
    clave: claveDe(p),
    anio: p.anio,
    competicion: p.competicion,
    instancia: p.instancia,
    equipoA: p.equipoA,
    golesA: p.golesA,
    golesB: p.golesB,
    equipoB: p.equipoB,
    dificultad: p.dificultad,
    sede: p.sede,
    nota: p.nota,
    fecha: p.fecha,
    fuente: p.fuente,
  }));

  // De a 50 para no armar una consulta gigante.
  for (let i = 0; i < filas.length; i += 50) {
    await db
      .insert(triviaMatches)
      .values(filas.slice(i, i + 50))
      .onDuplicateKeyUpdate({
        set: {
          golesA: sql`VALUES(goles_a)`,
          golesB: sql`VALUES(goles_b)`,
          dificultad: sql`VALUES(dificultad)`,
          sede: sql`VALUES(sede)`,
          nota: sql`VALUES(nota)`,
          fecha: sql`VALUES(fecha)`,
          fuente: sql`VALUES(fuente)`,
        },
      });
  }

  const cuenta = await db.select({ n: sql<number>`COUNT(*)` }).from(triviaMatches);
  return { enElArchivo: filas.length, enLaBase: Number(cuenta[0]?.n ?? 0) };
}

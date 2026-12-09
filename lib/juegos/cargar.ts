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

/**
 * Copia al minijuego los partidos ya jugados que trajo la API.
 *
 * Es lo que hace que el juego no sea solo de finales: a medida que la
 * sincronización completa el histórico, el pozo de preguntas crece solo con
 * partidos de liga cualquiera. No gasta ninguna consulta de la API: copia de
 * una tabla a otra dentro de la misma base.
 *
 * Entran como dificultad 3 porque nadie se acuerda del resultado de un
 * partido suelto, salvo que sea de su equipo, y para eso está el filtro.
 */
export async function importarDesdeApi(horas = 3): Promise<{ copiados: number }> {
  // Solo los partidos que se trajeron de la API en las últimas horas: los
  // anteriores ya se copiaron. Antes se recopiaban todos (más de 11.000) en
  // cada vuelta del cron, y eso hacía lenta cada vuelta y atrasaba el vivo.
  const desde = new Date(Date.now() - horas * 60 * 60 * 1000);
  const res = await db.execute(sql`
    INSERT INTO trivia_matches
      (clave, anio, competicion, instancia, equipo_a, goles_a, goles_b, equipo_b,
       dificultad, sede, nota, fecha, fuente)
    SELECT
      CONCAT('api-', m.id),
      YEAR(m.kickoff_at),
      c.name,
      COALESCE(NULLIF(m.round, ''), 'Partido de liga'),
      ta.name, m.home_goals, m.away_goals, tb.name,
      3, NULL, NULL, DATE(m.kickoff_at), 'api'
    FROM matches m
      JOIN competitions c ON c.id = m.competition_id
      JOIN teams ta ON ta.id = m.home_team_id
      JOIN teams tb ON tb.id = m.away_team_id
    WHERE m.status = 'finished'
      AND m.home_goals IS NOT NULL
      AND m.away_goals IS NOT NULL
      AND ta.name <> tb.name
      AND m.fetched_at >= ${desde}
    ON DUPLICATE KEY UPDATE
      goles_a = VALUES(goles_a),
      goles_b = VALUES(goles_b),
      competicion = VALUES(competicion),
      instancia = VALUES(instancia)
  `);
  const afectadas = (res as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
  return { copiados: afectadas };
}

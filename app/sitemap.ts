import type { MetadataRoute } from "next";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

/**
 * Mapa del sitio para los buscadores: secciones, ligas, estadísticas por
 * liga, equipos de las tablas y los partidos de los últimos 30 días y los
 * próximos 14. Si la base no responde, quedan al menos las secciones.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const fijas = ["", "/en-vivo", "/resultados", "/calendario", "/ligas", "/equipos", "/jugadores", "/estadisticas", "/noticias", "/minijuegos", "/censo", "/privacidad"].map(
    (p) => ({ url: `${SITE_URL}${p}`, changeFrequency: "hourly" as const, priority: p === "" ? 1 : 0.8 }),
  );

  try {
    const filas = <T,>(r: unknown) => ((r as Array<T[]>)[0] ?? []) as T[];
    // El total tiene que quedar por debajo de 50.000 direcciones (límite de un sitemap).
    const [ligas, equipos, partidos, jugadores] = await Promise.all([
      db.execute(sql`SELECT slug FROM competitions`),
      // Equipos de las tablas y también los de copas (que no tienen tabla).
      db.execute(sql`SELECT team_id AS id FROM standings
                     UNION SELECT home_team_id FROM matches WHERE kickoff_at >= NOW() - INTERVAL 365 DAY
                     UNION SELECT away_team_id FROM matches WHERE kickoff_at >= NOW() - INTERVAL 365 DAY
                     LIMIT 10000`),
      db.execute(sql`SELECT id, fetched_at FROM matches
                     WHERE kickoff_at BETWEEN NOW() - INTERVAL 30 DAY AND NOW() + INTERVAL 14 DAY
                     ORDER BY kickoff_at DESC LIMIT 5000`),
      // Solo jugadores con la ficha ya guardada: una ficha nueva gasta dos
      // consultas de la API, y no queremos que el robot de Google se coma el plan.
      db.execute(sql`SELECT player_id AS id, fetched_at AS visto FROM player_profiles
                     WHERE error IS NULL AND name IS NOT NULL
                     ORDER BY fetched_at DESC LIMIT 25000`),
    ]);
    return [
      ...fijas,
      ...filas<{ slug: string }>(ligas).flatMap((l) => [
        { url: `${SITE_URL}/ligas/${l.slug}`, changeFrequency: "hourly" as const, priority: 0.7 },
        { url: `${SITE_URL}/estadisticas/${l.slug}`, changeFrequency: "daily" as const, priority: 0.6 },
        { url: `${SITE_URL}/calendario/${l.slug}`, changeFrequency: "daily" as const, priority: 0.6 },
        { url: `${SITE_URL}/resultados/${l.slug}`, changeFrequency: "daily" as const, priority: 0.6 },
      ]),
      ...filas<{ id: number }>(equipos).map((e) => ({
        url: `${SITE_URL}/equipos/${e.id}`,
        changeFrequency: "daily" as const,
        priority: 0.5,
      })),
      ...filas<{ id: number; fetched_at: Date }>(partidos).map((m) => ({
        url: `${SITE_URL}/partidos/${m.id}`,
        lastModified: m.fetched_at,
        changeFrequency: "hourly" as const,
        priority: 0.4,
      })),
      ...filas<{ id: number; visto: Date }>(jugadores).map((j) => ({
        url: `${SITE_URL}/jugadores/${j.id}`,
        lastModified: j.visto,
        changeFrequency: "weekly" as const,
        priority: 0.5,
      })),
    ];
  } catch (e) {
    console.error("sitemap", e);
    return fijas;
  }
}

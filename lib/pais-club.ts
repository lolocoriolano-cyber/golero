/**
 * El país real de un club. La API le pone «World» a muchos (los conoce por
 * la Libertadores o la Champions), así que manda la liga nacional en la que
 * juega; si no juega ninguna de las que seguimos, el país de la API si sirve.
 */
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { competitions, standings, teams } from "@/lib/db/schema";
import { paisDeCompeticion } from "@/lib/site";
import { paisUtil } from "@/lib/wikidata-clubes";

export async function paisDelClub(teamId: number): Promise<string | null> {
  const ligas = await db
    .selectDistinct({ slug: competitions.slug })
    .from(standings)
    .innerJoin(competitions, eq(competitions.id, standings.competitionId))
    .where(eq(standings.teamId, teamId));
  for (const l of ligas) {
    const p = paisDeCompeticion(l.slug);
    if (p) return p;
  }
  const t = await db.select({ c: teams.countryName }).from(teams).where(eq(teams.id, teamId)).limit(1);
  return paisUtil(t[0]?.c);
}

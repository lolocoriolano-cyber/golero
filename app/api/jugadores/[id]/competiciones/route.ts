import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/lib/db";
import { playerProfiles } from "@/lib/db/schema";

export const dynamic = "force-dynamic";

/**
 * Competiciones y temporadas que la API tiene de un jugador (las mismas
 * estadísticas que se ven en su perfil), para revisar de dónde salen sus títulos.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isFinite(id)) return NextResponse.json({ error: "id inválido" }, { status: 400 });
  const f = (await db.select().from(playerProfiles).where(eq(playerProfiles.playerId, id)).limit(1))[0];
  if (!f) return NextResponse.json({ error: "sin ficha" }, { status: 404 });
  const per = JSON.parse(f.perCompetition ?? "[]") as Array<Record<string, unknown>>;
  return NextResponse.json({
    clubes: JSON.parse(f.perClub ?? "[]").map((c: Record<string, unknown>) => c.club),
    transferencias: JSON.parse(f.transfers ?? "[]").map((t: Record<string, unknown>) => [t.from, t.to, t.transferDate, t.type]),
    competiciones: per.map((c) => [c.league, c.season, c.club, c.type, c.gamesPlayed]),
  });
}

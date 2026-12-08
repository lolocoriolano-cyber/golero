import { NextResponse } from "next/server";
import { searchAll } from "@/lib/queries";
import { pais, puesto } from "@/lib/traducir";

export const dynamic = "force-dynamic";

/** Sugerencias para el buscador del encabezado. Solo lee lo que ya está cargado. */
export async function GET(req: Request) {
  const q = (new URL(req.url).searchParams.get("q") ?? "").trim().slice(0, 60);
  if (q.length < 2) return NextResponse.json({ items: [] });
  const r = await searchAll(q, { competiciones: 3, equipos: 5, jugadores: 4 });
  const items = [
    ...r.competitions.map((c) => ({ tipo: "Liga", titulo: c.name, detalle: pais(c.countryName) ?? "", href: `/ligas/${c.slug}`, logo: null as string | null })),
    ...r.teams.map((t) => ({ tipo: "Equipo", titulo: t.name, detalle: pais(t.countryName) ?? "", href: `/equipos/${t.id}`, logo: t.logoUrl })),
    ...r.players.map((j) => ({
      tipo: "Jugador",
      titulo: j.name,
      detalle: [puesto(j.position), j.teamName].filter(Boolean).join(" · "),
      href: `/equipos/${j.teamId}`,
      logo: j.teamLogo,
    })),
  ];
  return NextResponse.json({ items }, { headers: { "Cache-Control": "public, max-age=30" } });
}

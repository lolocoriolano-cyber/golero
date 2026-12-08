import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Escudo, MatchGroups, NoData, PageTitle } from "@/components/ui";
import { teamById, teamMatches, teamStandings } from "@/lib/queries";

export const revalidate = 300;

type Props = { params: Promise<{ equipo: string }> };

export async function generateMetadata({ params }: Props) {
  const { equipo } = await params;
  const id = Number(equipo);
  const t = Number.isFinite(id) ? await teamById(id) : undefined;
  return { title: t?.name ?? "Equipo" };
}

export default async function Page({ params }: Props) {
  const { equipo } = await params;
  const id = Number(equipo);
  if (!Number.isFinite(id)) notFound();

  const t = await teamById(id);
  if (!t) notFound();

  const [partidos, posiciones] = await Promise.all([teamMatches(id), teamStandings(id)]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3">
        <Escudo src={t.logoUrl} alt={t.name} size={44} />
        <div>
          <PageTitle>{t.name}</PageTitle>
          <p className="text-sm text-mut">
            {[t.countryName, t.kind === "club" ? "Club" : t.kind].filter(Boolean).join(" · ") || "Sin datos de origen"}
          </p>
        </div>
      </div>

      <Card title="Posición en sus competiciones">
        {posiciones.length === 0 ? (
          <NoData>La tabla de su competición todavía no está cargada.</NoData>
        ) : (
          <ul className="flex flex-col gap-3">
            {posiciones.map((p) => (
              <li key={`${p.competitionSlug}-${p.groupName}`} className="text-sm">
                <Link href={`/ligas/${p.competitionSlug}`} className="font-semibold hover:text-acc">
                  {p.competitionName}
                </Link>
                {p.groupName && <span className="text-mut"> · {p.groupName}</span>}
                <div className="mt-1 text-mut">
                  Puesto {p.position} · {p.points} puntos en {p.played} partidos · {p.wins}G {p.draws}E {p.losses}P ·
                  goles {p.goalsFor}:{p.goalsAgainst} (diferencia {p.goalsFor - p.goalsAgainst >= 0 ? "+" : ""}
                  {p.goalsFor - p.goalsAgainst})
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <h2 className="mt-2 font-display text-lg font-bold">Partidos</h2>
      <MatchGroups rows={partidos} conFecha />
    </div>
  );
}

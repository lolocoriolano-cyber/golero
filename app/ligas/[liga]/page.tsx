import Link from "next/link";
import { notFound } from "next/navigation";
import { Card, Escudo, MatchGroups, NoData, PageTitle, StandingsTable, UpdatedAt } from "@/components/ui";
import { competitionBySlug, matchesOfCompetition, standingsOf, teamsOfCompetition } from "@/lib/queries";

export const revalidate = 120;

type Props = { params: Promise<{ liga: string }> };

export async function generateMetadata({ params }: Props) {
  const { liga } = await params;
  const comp = await competitionBySlug(liga);
  return { title: comp?.name ?? "Competición" };
}

export default async function Page({ params }: Props) {
  const { liga } = await params;
  const comp = await competitionBySlug(liga);
  if (!comp) notFound();

  const [tabla, partidos, equipos] = await Promise.all([
    standingsOf(comp.id, comp.season),
    matchesOfCompetition(comp.id),
    teamsOfCompetition(comp.id),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <PageTitle>{comp.name}</PageTitle>
        {comp.countryName && <p className="text-sm text-mut">{comp.countryName}</p>}
      </div>
      <UpdatedAt at={comp.standingsSyncedAt} />
      <Card title="Tabla de posiciones"><StandingsTable rows={tabla} /></Card>

      <Card title={equipos.length > 0 ? `Equipos (${equipos.length})` : "Equipos"}>
        {equipos.length === 0 ? (
          <NoData>Los equipos aparecen cuando se carga la tabla o los primeros partidos.</NoData>
        ) : (
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {equipos.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/equipos/${e.id}`}
                  className="flex items-center gap-2 py-2 text-sm hover:text-acc"
                >
                  <Escudo src={e.logoUrl} alt={e.name} size={22} />
                  <span className="truncate">{e.name}</span>
                </Link>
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

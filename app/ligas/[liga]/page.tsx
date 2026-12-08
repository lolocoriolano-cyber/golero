import { notFound } from "next/navigation";
import { Card, MatchGroups, PageTitle, StandingsTable, UpdatedAt } from "@/components/ui";
import { competitionBySlug, matchesOfCompetition, standingsOf } from "@/lib/queries";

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

  const [tabla, partidos] = await Promise.all([
    standingsOf(comp.id, comp.season),
    matchesOfCompetition(comp.id),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <PageTitle>{comp.name}</PageTitle>
        {comp.countryName && <p className="text-sm text-mut">{comp.countryName}</p>}
      </div>
      <UpdatedAt at={comp.standingsSyncedAt} />
      <Card title="Tabla de posiciones"><StandingsTable rows={tabla} /></Card>
      <h2 className="mt-2 font-display text-lg font-bold">Partidos</h2>
      <MatchGroups rows={partidos} conFecha />
    </div>
  );
}

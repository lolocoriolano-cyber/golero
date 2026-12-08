import Link from "next/link";
import { Card, MatchGroups, NoData, PageTitle, StandingsTable, UpdatedAt } from "@/components/ui";
import { CompetitionList } from "@/components/ui";
import { featuredStandings, lastSync, listCompetitions, matchesOfDay } from "@/lib/queries";

export const revalidate = 60;

export default async function Home() {
  const [partidos, comps, destacada, sync] = await Promise.all([
    matchesOfDay(new Date()),
    listCompetitions(),
    featuredStandings(),
    lastSync(),
  ]);

  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[220px_minmax(0,1fr)_280px]">
      <aside className="hidden lg:block">
        <Card title="Competiciones" href="/ligas">
          <CompetitionList items={comps} />
        </Card>
      </aside>

      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PageTitle>Partidos de hoy</PageTitle>
          <div className="flex gap-2 text-sm">
            <Link href="/en-vivo" className="flex h-11 items-center rounded-full border border-line px-4 hover:text-acc">En vivo</Link>
            <Link href="/resultados" className="flex h-11 items-center rounded-full border border-line px-4 hover:text-acc">Resultados</Link>
          </div>
        </div>
        <UpdatedAt at={sync?.startedAt} />
        <MatchGroups rows={partidos} />
      </div>

      <div className="flex flex-col gap-4">
        {destacada ? (
          <Card title={`Tabla: ${destacada.competition.name}`} href={`/ligas/${destacada.competition.slug}`}>
            <StandingsTable rows={destacada.rows} compacta />
          </Card>
        ) : (
          <Card title="Tabla de posiciones"><NoData /></Card>
        )}
        <Card title="Goleadores"><NoData>Los datos de jugadores se suman en una etapa posterior.</NoData></Card>
        <Card title="Noticias"><NoData>Las noticias se suman en una etapa posterior.</NoData></Card>
      </div>
    </div>
  );
}

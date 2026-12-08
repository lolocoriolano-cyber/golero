import { notFound } from "next/navigation";
import { CalendarioPorDia, FiltroLigas } from "@/components/Calendario";
import { PageTitle } from "@/components/ui";
import { competitionBySlug, listCompetitions, upcomingMatches } from "@/lib/queries";

export const revalidate = 300;

type Props = { params: Promise<{ liga: string }> };

export async function generateMetadata({ params }: Props) {
  const comp = await competitionBySlug((await params).liga);
  return { title: comp ? `Fixture · ${comp.name}` : "Calendario" };
}

/** El fixture de una competición: todo lo que falta jugar de la temporada cargada. */
export default async function Page({ params }: Props) {
  const comp = await competitionBySlug((await params).liga);
  if (!comp) notFound();
  const [rows, ligas] = await Promise.all([upcomingMatches(1000, comp.id, 400), listCompetitions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Fixture · {comp.name}</PageTitle>
      <FiltroLigas ligas={ligas} actual={comp.slug} base="/calendario" />
      <CalendarioPorDia rows={rows} mostrarCompeticion={false} />
    </div>
  );
}

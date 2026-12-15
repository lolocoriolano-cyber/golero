import { notFound } from "next/navigation";
import { metadatos } from "@/lib/seo";
import { CalendarioPorDia, FiltroLigas } from "@/components/Calendario";
import { PageTitle } from "@/components/ui";
import { competitionBySlug, listCompetitions, upcomingMatches } from "@/lib/queries";

export const revalidate = 300;

type Props = { params: Promise<{ liga: string }> };

export async function generateMetadata({ params }: Props) {
  const comp = await competitionBySlug((await params).liga);
  if (comp) return metadatos({ titulo: `Fixture de ${comp.name}: próximos partidos, días y horarios`, descripcion: `Fixture completo de ${comp.name}: todos los partidos que faltan jugarse, con día y hora de Argentina.`, ruta: `/calendario/${comp.slug}` });
  return { title: "Calendario" };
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

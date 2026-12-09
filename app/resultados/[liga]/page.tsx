import { notFound } from "next/navigation";
import { CalendarioPorDia, FiltroLigas } from "@/components/Calendario";
import { PageTitle } from "@/components/ui";
import { competitionBySlug, finishedRecent, listCompetitions } from "@/lib/queries";

export const revalidate = 300;

type Props = { params: Promise<{ liga: string }> };

export async function generateMetadata({ params }: Props) {
  const comp = await competitionBySlug((await params).liga);
  return { title: comp ? `Resultados · ${comp.name}` : "Resultados" };
}

/** Todos los resultados cargados de una competición, del más nuevo al más viejo. */
export default async function Page({ params }: Props) {
  const comp = await competitionBySlug((await params).liga);
  if (!comp) notFound();
  const [rows, ligas] = await Promise.all([finishedRecent(0, comp.id), listCompetitions()]);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Resultados · {comp.name}</PageTitle>
      <FiltroLigas ligas={ligas} actual={comp.slug} base="/resultados" />
      <p className="text-sm text-mut">{rows.length > 0 ? `${rows.length} partidos jugados.` : ""}</p>
      <CalendarioPorDia rows={rows} mostrarCompeticion={false} vacio="Todavía no hay resultados cargados de esta competición. Se completan solos en las próximas horas." />
    </div>
  );
}

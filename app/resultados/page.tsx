import { CalendarioPorDia, FiltroLigas } from "@/components/Calendario";
import { PageTitle, UpdatedAt } from "@/components/ui";
import { finishedRecent, lastSync, listCompetitions } from "@/lib/queries";

export const metadata = { title: "Resultados" };
export const revalidate = 120;

/** Los resultados de los últimos días de todas las ligas, día por día. */
export default async function Page() {
  const [rows, ligas, sync] = await Promise.all([finishedRecent(3), listCompetitions(), lastSync()]);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Resultados</PageTitle>
      <p className="text-sm text-mut">Los últimos tres días de todas las competiciones. Elegí una para ver todos sus resultados de la temporada.</p>
      <FiltroLigas ligas={ligas} base="/resultados" />
      <UpdatedAt at={sync?.startedAt} />
      <CalendarioPorDia rows={rows} vacio="No hubo partidos terminados en los últimos tres días." />
    </div>
  );
}

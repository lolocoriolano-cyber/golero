import { CalendarioPorDia, FiltroLigas } from "@/components/Calendario";
import { metadatos } from "@/lib/seo";
import { PageTitle, UpdatedAt } from "@/components/ui";
import { lastSync, listCompetitions, upcomingMatches } from "@/lib/queries";

export const metadata = metadatos({
  titulo: "Próximos partidos de fútbol: fixture, días y horarios",
  descripcion: "Partidos de fútbol de las próximas dos semanas, con día y hora de Argentina, de más de 70 ligas y copas.",
  ruta: "/calendario",
});
export const revalidate = 300;

/** Todos los partidos de las próximas dos semanas, día por día. */
export default async function Page() {
  const [rows, ligas, sync] = await Promise.all([upcomingMatches(600, undefined, 14), listCompetitions(), lastSync()]);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Próximos partidos</PageTitle>
      <p className="text-sm text-mut">Las próximas dos semanas de todas las competiciones. Elegí una para ver su fixture completo.</p>
      <FiltroLigas ligas={ligas} base="/calendario" />
      <UpdatedAt at={sync?.startedAt} />
      <CalendarioPorDia rows={rows} />
    </div>
  );
}

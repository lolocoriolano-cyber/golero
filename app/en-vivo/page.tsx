import { AutoRefrescar } from "@/components/AutoRefrescar";
import { metadatos } from "@/lib/seo";
import { MatchGroups, PageTitle, UpdatedAt } from "@/components/ui";
import { lastSync, liveMatches } from "@/lib/queries";

export const metadata = metadatos({
  titulo: "Fútbol en vivo: partidos de hoy y resultados al minuto",
  descripcion: "Partidos de fútbol en vivo con el resultado al minuto, goles y formaciones, de todas las ligas que seguimos.",
  ruta: "/en-vivo",
});
// Siempre al momento: el vivo no puede salir de una copia guardada.
export const dynamic = "force-dynamic";

export default async function Page() {
  const [rows, sync] = await Promise.all([liveMatches(), lastSync()]);
  return (
    <div className="flex flex-col gap-4">
      <AutoRefrescar segundos={30} />
      <PageTitle>Partidos en vivo</PageTitle>
      <UpdatedAt at={sync?.startedAt} />
      {rows.length === 0 && <p className="text-sm text-mut">En este momento no hay partidos en juego en las competiciones que seguimos.</p>}
      {rows.length > 0 && <MatchGroups rows={rows} />}
    </div>
  );
}

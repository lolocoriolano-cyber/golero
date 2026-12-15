import { notFound } from "next/navigation";
import { metadatos } from "@/lib/seo";
import { RankingEquipos, RankingJugadores, SelectorLigas } from "@/components/Estadisticas";
import { Card, NoData, PageTitle } from "@/components/ui";
import {
  coberturaEventos,
  competitionBySlug,
  listCompetitions,
  teamRankings,
  topAssists,
  topScorers,
  topTarjetas,
} from "@/lib/queries";

export const revalidate = 600;

type Props = { params: Promise<{ liga: string }> };

export async function generateMetadata({ params }: Props) {
  const comp = await competitionBySlug((await params).liga);
  if (comp) return metadatos({ titulo: `Goleadores y estadísticas de ${comp.name}`, descripcion: `Goleadores, asistidores, tarjetas y los mejores ataques y defensas de ${comp.name}, calculados partido a partido.`, ruta: `/estadisticas/${comp.slug}` });
  return { title: "Estadísticas" };
}

export default async function Page({ params }: Props) {
  const comp = await competitionBySlug((await params).liga);
  if (!comp) notFound();

  const [ligas, goleadores, asistentes, equipos, tarjetas, cobertura] = await Promise.all([
    listCompetitions(),
    topScorers(20, comp.id, comp.season),
    topAssists(20, comp.id, comp.season),
    teamRankings(10, comp.id, comp.season),
    topTarjetas(comp.id, comp.season),
    coberturaEventos(comp.id, comp.season),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <PageTitle>{comp.name}</PageTitle>
        <p className="text-sm text-mut">Estadísticas{comp.season ? ` · temporada ${comp.season}` : ""}</p>
      </div>
      <SelectorLigas ligas={ligas} actual={comp.slug} />

      {cobertura.terminados > 0 && (
        <p className="text-sm text-mut">
          Goles, asistencias y tarjetas de {cobertura.conEventos} de {cobertura.terminados} partidos jugados
          {cobertura.conEventos < cobertura.terminados ? "; el resto se va cargando solo." : "."}
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <RankingJugadores
          titulo="Goleadores"
          filas={goleadores}
          unidad="goles"
          vacio="Todavía no hay goles cargados de esta competición."
        />
        <RankingJugadores
          titulo="Asistencias"
          filas={asistentes}
          unidad="asistencias"
          vacio="Todavía no hay asistencias cargadas de esta competición."
        />
        <RankingEquipos titulo="Mejores ataques" filas={equipos.ataque} valor={(e) => e.goalsFor} />
        <RankingEquipos titulo="Mejores defensas" filas={equipos.defensa} valor={(e) => e.goalsAgainst} />
        <Card title="Tarjetas">
          {tarjetas.length === 0 ? (
            <NoData>Todavía no hay tarjetas cargadas de esta competición.</NoData>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-mut">
                  <th className="py-1 font-medium">Jugador</th>
                  <th className="w-16 py-1 text-right font-medium">Amarillas</th>
                  <th className="w-12 py-1 text-right font-medium">Rojas</th>
                </tr>
              </thead>
              <tbody>
                {tarjetas.map((t) => (
                  <tr key={t.playerName} className="border-t border-line">
                    <td className="truncate py-2">{t.playerName}</td>
                    <td className="py-2 text-right tabular-nums">{t.amarillas}</td>
                    <td className="py-2 text-right tabular-nums">{t.rojas}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>
    </div>
  );
}

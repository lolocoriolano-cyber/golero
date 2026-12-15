import { AutoRefrescar } from "@/components/AutoRefrescar";
import { metadatos } from "@/lib/seo";
import Link from "next/link";
import { Card, MatchGroups, NoData, PageTitle, StandingsTable, UpdatedAt } from "@/components/ui";
import { CompetitionList } from "@/components/ui";
import { claveSemana } from "@/lib/juegos/periodos";
import { rankingPeriodo } from "@/lib/juegos/ranking";
import { RankingJugadores } from "@/components/Estadisticas";
import { SEGUNDOS } from "@/lib/juegos/reglas";
import { featuredStandings, lastSync, listCompetitions, matchesOfDay, topScorers } from "@/lib/queries";
import { esPrincipal } from "@/lib/site";
import { FilaNoticia } from "@/components/Noticias";
import { ultimasNoticias } from "@/lib/noticias";

export const revalidate = 30;

export const metadata = metadatos({
  titulo: "Golero: resultados de fútbol, partidos en vivo, tablas y estadísticas",
  descripcion: "Resultados de fútbol de hoy, partidos en vivo, tablas de posiciones, fixture y estadísticas de la Liga Profesional, la Libertadores, la Champions y más de 70 ligas. Con minijuegos gratis.",
  ruta: "",
  absoluto: true,
});

export default async function Home() {
  const [partidos, comps, destacada, sync, ranking, goleadores, noticias] = await Promise.all([
    matchesOfDay(new Date()),
    listCompetitions(),
    featuredStandings(),
    lastSync(),
    // Se calcula al rearmar la página, no en cada visita: la portada sigue
    // cacheada y el ranking queda, como mucho, un minuto atrasado.
    rankingPeriodo("semana", claveSemana(), 5).catch(() => []),
    topScorers(5),
    ultimasNoticias(6),
  ]);

  return (
    <div className="grid items-start gap-5 md:grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[220px_minmax(0,1fr)_280px]">
      <aside className="hidden lg:block">
        <Card title="Competiciones" href="/ligas">
          <CompetitionList items={comps.filter((c) => esPrincipal(c.slug))} />
        </Card>
      </aside>

      <div className="flex min-w-0 flex-col gap-4">
        <AutoRefrescar segundos={45} activo={partidos.some((p) => p.status === "live")} />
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
        <RankingJugadores
          titulo="Goleadores"
          filas={goleadores}
          unidad="goles"
          vacio="Los goleadores se calculan con los goles de cada partido, que se van cargando de a poco."
        />
        <Card title="Noticias" href="/noticias">
          {noticias.length > 0 ? (
            <ul className="-my-3">
              {noticias.map((n) => (
                <FilaNoticia key={n.id} n={n} />
              ))}
            </ul>
          ) : (
            <NoData>Los titulares se cargan cada 20 minutos.</NoData>
          )}
        </Card>

        <Card title="Minijuegos" href="/minijuegos">
          <p className="text-sm text-mut">
            Adiviná el resultado de un partido en {SEGUNDOS} segundos y subí en el ranking. También hay juegos de opciones y desafíos en vivo con amigos.
          </p>
          {ranking.length > 0 && (
            <ol className="mt-3 flex flex-col">
              {ranking.map((f) => (
                <li key={f.userId} className="flex items-center gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="w-4 shrink-0 tabular-nums text-mut">{f.puesto}</span>
                  <span className="min-w-0 flex-1 truncate">{f.nombre}</span>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {f.elo > 0 ? "+" : ""}
                    {f.elo}
                  </span>
                </li>
              ))}
            </ol>
          )}
          <Link
            href="/minijuegos/resultado"
            className="mt-3 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg"
          >
            Jugar
          </Link>
        </Card>
      </div>
    </div>
  );
}

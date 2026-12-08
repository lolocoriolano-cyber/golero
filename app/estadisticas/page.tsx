import { Card, Escudo, NoData, PageTitle } from "@/components/ui";
import { coberturaFechas, teamRankings, topAssists, topScorers } from "@/lib/queries";

export const metadata = { title: "Estadísticas" };
export const revalidate = 600;

export default async function Page() {
  const [goleadores, asistentes, rankings, cobertura] = await Promise.all([
    topScorers(),
    topAssists(),
    teamRankings(),
    coberturaFechas(),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Estadísticas</PageTitle>
      {cobertura && (
        <p className="text-sm text-mut">
          Calculado sobre los {cobertura.dias} días ya cargados, del {cobertura.desde} al {cobertura.hasta}.
        </p>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        <Card title="Goleadores">
          {goleadores.length === 0 ? (
            <NoData>
              Los goleadores se calculan a partir de los goles de cada partido, que se van cargando de a poco.
            </NoData>
          ) : (
            <ol className="flex flex-col">
              {goleadores.map((g, i) => (
                <li key={g.playerName} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="truncate">
                    <span className="mr-2 text-mut tabular-nums">{i + 1}</span>
                    {g.playerName}
                  </span>
                  <span className="font-semibold tabular-nums">{g.goles}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="Asistencias">
          {asistentes.length === 0 ? (
            <NoData>Se calculan igual que los goleadores, de los eventos de cada partido.</NoData>
          ) : (
            <ol className="flex flex-col">
              {asistentes.map((a, i) => (
                <li key={a.playerName} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="truncate">
                    <span className="mr-2 text-mut tabular-nums">{i + 1}</span>
                    {a.playerName}
                  </span>
                  <span className="font-semibold tabular-nums">{a.asistencias}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="Mejores ataques">
          {rankings.ataque.length === 0 ? (
            <NoData />
          ) : (
            <ol className="flex flex-col">
              {rankings.ataque.map((e, i) => (
                <li key={`${e.teamName}-${e.competitionName}`} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="text-mut tabular-nums">{i + 1}</span>
                    <Escudo src={e.teamLogo} alt={e.teamName} size={16} />
                    <span className="truncate">{e.teamName}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{e.goalsFor}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>

        <Card title="Mejores defensas">
          {rankings.defensa.length === 0 ? (
            <NoData />
          ) : (
            <ol className="flex flex-col">
              {rankings.defensa.map((e, i) => (
                <li key={`${e.teamName}-${e.competitionName}`} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="text-mut tabular-nums">{i + 1}</span>
                    <Escudo src={e.teamLogo} alt={e.teamName} size={16} />
                    <span className="truncate">{e.teamName}</span>
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{e.goalsAgainst}</span>
                </li>
              ))}
            </ol>
          )}
        </Card>
      </div>
    </div>
  );
}

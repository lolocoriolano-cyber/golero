import Link from "next/link";
import { estado as traducirEstado, ronda } from "@/lib/traducir";
import { notFound } from "next/navigation";
import { Card, Escudo, NoData, UpdatedAt } from "@/components/ui";
import { eventsOfMatch, matchById } from "@/lib/queries";

export const revalidate = 60;

type Props = { params: Promise<{ partido: string }> };

export async function generateMetadata({ params }: Props) {
  const { partido } = await params;
  const id = Number(partido);
  const m = Number.isFinite(id) ? await matchById(id) : undefined;
  return { title: m ? `${m.homeName} - ${m.awayName}` : "Partido" };
}

const ETIQUETAS: Record<string, string> = {
  goal: "Gol",
  "own goal": "Gol en contra",
  penalty: "Penal",
  "missed penalty": "Penal errado",
  "yellow card": "Tarjeta amarilla",
  "red card": "Tarjeta roja",
  substitution: "Cambio",
};

export default async function Page({ params }: Props) {
  const { partido } = await params;
  const id = Number(partido);
  if (!Number.isFinite(id)) notFound();

  const m = await matchById(id);
  if (!m) notFound();

  const eventos = await eventsOfMatch(id);
  const estado =
    m.status === "live"
      ? m.clock
        ? `En juego, ${m.clock}'`
        : (traducirEstado(m.statusText) ?? "En juego")
      : m.status === "finished"
        ? "Finalizado"
        : m.status === "scheduled"
          ? "Por jugarse"
          : (traducirEstado(m.statusText) ?? "Sin dato");

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/ligas/${m.competitionSlug}`} className="text-sm text-mut hover:text-acc">
        {m.competitionName}
      </Link>

      <Card>
        <div className="flex items-center justify-between gap-4">
          <Link href={`/equipos/${m.homeTeamId}`} className="flex min-w-0 flex-1 flex-col items-center gap-2 hover:text-acc">
            <Escudo src={m.homeLogo} alt={m.homeName} size={48} />
            <span className="text-center text-sm font-semibold">{m.homeName}</span>
          </Link>
          <div className="flex shrink-0 flex-col items-center gap-1">
            <div className="font-display text-3xl font-bold tabular-nums">
              {m.homeGoals ?? "–"} : {m.awayGoals ?? "–"}
            </div>
            <span className="text-xs text-mut">{estado}</span>
            {m.penalties && <span className="text-xs text-mut">Penales: {m.penalties}</span>}
          </div>
          <Link href={`/equipos/${m.awayTeamId}`} className="flex min-w-0 flex-1 flex-col items-center gap-2 hover:text-acc">
            <Escudo src={m.awayLogo} alt={m.awayName} size={48} />
            <span className="text-center text-sm font-semibold">{m.awayName}</span>
          </Link>
        </div>
        {m.round && <p className="mt-3 text-center text-xs text-mut">{ronda(m.round)}</p>}
      </Card>

      <Card title="Incidencias">
        {eventos.length === 0 ? (
          <NoData>
            Los goles, las tarjetas y los cambios de este partido todavía no se trajeron de la fuente.
          </NoData>
        ) : (
          <ol className="flex flex-col">
            {eventos.map((e, i) => (
              <li key={i} className="flex gap-3 border-b border-line py-2 text-sm last:border-0">
                <span className="w-10 shrink-0 text-mut tabular-nums">{e.minute !== null ? `${e.minute}'` : "–"}</span>
                <span className="min-w-0">
                  <span className="font-medium">{ETIQUETAS[e.kind.toLowerCase()] ?? e.kind}</span>
                  {e.playerName && (
                    <span> · {e.kind === "substitution" ? `entra ${e.playerName}` : e.playerName}</span>
                  )}
                  {e.assistName && (
                    <span className="text-mut">
                      {e.kind === "substitution" ? ` · sale ${e.assistName}` : ` (asistencia: ${e.assistName})`}
                    </span>
                  )}
                  {e.detail && <span className="text-mut"> · {e.detail}</span>}
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <UpdatedAt at={m.fetchedAt} />
    </div>
  );
}

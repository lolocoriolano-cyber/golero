import Link from "next/link";
import { Card, Escudo, NoData } from "@/components/ui";
import type { FilaEquipoRanking, FilaJugador } from "@/lib/queries";

const fila = "flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0";

export function RankingJugadores({ titulo, filas, unidad, vacio }: { titulo: string; filas: FilaJugador[]; unidad: string; vacio: string }) {
  return (
    <Card title={titulo}>
      {filas.length === 0 ? (
        <NoData>{vacio}</NoData>
      ) : (
        <ol className="flex flex-col">
          {filas.map((g, i) => (
            <li key={g.playerName} className={fila}>
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-mut tabular-nums">{i + 1}</span>
                <Escudo src={g.escudo} alt={g.equipo ?? ""} size={16} />
                <span className="min-w-0">
                  <span className="block truncate">{g.playerName}</span>
                  {g.equipo && g.equipoId && (
                    <Link href={`/equipos/${g.equipoId}`} className="block truncate text-xs text-mut hover:text-acc">
                      {g.equipo}
                    </Link>
                  )}
                </span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums" title={unidad}>
                {g.total}
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function RankingEquipos({
  titulo,
  filas,
  valor,
  conCompeticion = false,
}: {
  titulo: string;
  filas: FilaEquipoRanking[];
  valor: (f: FilaEquipoRanking) => number;
  conCompeticion?: boolean;
}) {
  return (
    <Card title={titulo}>
      {filas.length === 0 ? (
        <NoData />
      ) : (
        <ol className="flex flex-col">
          {filas.map((e, i) => (
            <li key={`${e.teamId}-${e.competitionName}`} className={fila}>
              <span className="flex min-w-0 items-center gap-2">
                <span className="w-5 shrink-0 text-mut tabular-nums">{i + 1}</span>
                <Escudo src={e.teamLogo} alt={e.teamName} size={16} />
                <Link href={`/equipos/${e.teamId}`} className="min-w-0 hover:text-acc">
                  <span className="block truncate">{e.teamName}</span>
                  {conCompeticion && <span className="block truncate text-xs text-mut">{e.competitionName}</span>}
                </Link>
              </span>
              <span className="shrink-0 text-right">
                <span className="font-semibold tabular-nums">{valor(e)}</span>
                <span className="ml-1 text-xs text-mut">en {e.played} PJ</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

/** Fila de ligas para cambiar de una a otra sin volver atrás. */
export function SelectorLigas({ ligas, actual }: { ligas: Array<{ slug: string; name: string }>; actual?: string }) {
  return (
    <nav aria-label="Ligas" className="-mx-4 overflow-x-auto px-4 pb-1">
      <ul className="flex min-w-max gap-2">
        {ligas.map((l) => (
          <li key={l.slug}>
            <Link
              href={`/estadisticas/${l.slug}`}
              aria-current={l.slug === actual ? "page" : undefined}
              className={`flex h-9 items-center rounded-full border px-4 text-sm font-medium ${
                l.slug === actual ? "border-acc bg-acc text-bg" : "border-line text-mut hover:text-ink"
              }`}
            >
              {l.name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

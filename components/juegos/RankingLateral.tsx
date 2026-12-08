import Link from "next/link";
import { Card } from "@/components/ui";
import { claveMes, claveSemana, nombrePeriodo } from "@/lib/juegos/periodos";
import { type FilaRanking, rankingPeriodo } from "@/lib/juegos/ranking";
import { JUEGO } from "@/lib/juegos/reglas";

/**
 * El ranking como columna de la derecha, al lado del juego.
 * En celular la columna se apila debajo, porque al lado no entra.
 */
function Lista({ filas, yo }: { filas: FilaRanking[]; yo: number | null }) {
  if (filas.length === 0) {
    return <p className="py-1 text-sm text-mut">Todavía nadie jugó.</p>;
  }
  return (
    <ol className="flex flex-col">
      {filas.map((f) => (
        <li
          key={f.userId}
          className={`flex items-center gap-2 border-b border-line py-2 text-sm last:border-0 ${
            f.userId === yo ? "text-acc" : ""
          }`}
        >
          <span className="w-5 shrink-0 tabular-nums text-mut">{f.puesto}</span>
          <span className="min-w-0 flex-1 truncate">{f.nombre}</span>
          <span className="shrink-0 font-semibold tabular-nums">
            {f.elo > 0 ? "+" : ""}
            {f.elo}
          </span>
        </li>
      ))}
    </ol>
  );
}

export async function RankingLateral({
  yo,
  juego = JUEGO,
  rankingHref = "/minijuegos/resultado/ranking",
}: {
  yo: number | null;
  juego?: string;
  rankingHref?: string;
}) {
  const semana = claveSemana();
  const mes = claveMes();
  const [porSemana, porMes] = await Promise.all([
    rankingPeriodo("semana", semana, 12, juego),
    rankingPeriodo("mes", mes, 8, juego),
  ]);

  return (
    <aside className="flex flex-col gap-4">
      <Card title="Ranking de la semana">
        <p className="mb-2 text-xs text-mut">{nombrePeriodo("semana", semana)}</p>
        <Lista filas={porSemana} yo={yo} />
      </Card>

      <Card title="Ranking del mes">
        <p className="mb-2 text-xs text-mut">{nombrePeriodo("mes", mes)}</p>
        <Lista filas={porMes} yo={yo} />
      </Card>

      <Link
        href={rankingHref}
        className="flex h-11 items-center justify-center rounded-[10px] border border-line text-sm font-medium hover:text-acc"
      >
        Ver el ranking completo
      </Link>
    </aside>
  );
}

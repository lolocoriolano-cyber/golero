import Link from "next/link";
import { Card, NoData, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { claveMes, claveSemana, nombrePeriodo } from "@/lib/juegos/periodos";
import { type FilaRanking, miPuestoPeriodo, rankingGeneral, rankingPeriodo } from "@/lib/juegos/ranking";


function Tabla({ filas, yo }: { filas: FilaRanking[]; yo: number | null }) {
  if (filas.length === 0) return <NoData>Todavía nadie jugó en este período.</NoData>;
  return (
    <table className="w-full table-fixed text-sm">
      <thead>
        <tr className="text-left text-xs text-mut">
          <th scope="col" className="w-8 py-1 font-medium">#</th>
          <th scope="col" className="py-1 font-medium">Jugador</th>
          <th scope="col" className="w-14 py-1 text-right font-medium">PJ</th>
          <th scope="col" className="w-16 py-1 text-right font-medium">ELO</th>
        </tr>
      </thead>
      <tbody>
        {filas.map((f) => (
          <tr key={f.userId} className={`border-t border-line ${f.userId === yo ? "text-acc" : ""}`}>
            <td className="py-2 tabular-nums text-mut">{f.puesto}</td>
            <td className="truncate py-2 pr-2">
              {f.nombre}
              {f.userId === yo && <span className="ml-1 text-xs">(vos)</span>}
            </td>
            <td className="py-2 text-right tabular-nums text-mut">{f.jugadas}</td>
            <td className="py-2 text-right font-semibold tabular-nums">
              {f.elo > 0 ? "+" : ""}
              {f.elo}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export async function PaginaRanking({
  juego,
  nombre,
  volverA,
}: {
  juego: string;
  nombre: string;
  volverA: string;
}) {
  const usuario = await usuarioActual();
  const yo = usuario?.id ?? null;
  const semana = claveSemana();
  const mes = claveMes();

  const [porSemana, porMes, general, miSemana, miMes] = await Promise.all([
    rankingPeriodo("semana", semana, 30, juego),
    rankingPeriodo("mes", mes, 30, juego),
    rankingGeneral(30, juego),
    yo ? miPuestoPeriodo(yo, "semana", semana, juego) : null,
    yo ? miPuestoPeriodo(yo, "mes", mes, juego) : null,
  ]);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Ranking · {nombre}</PageTitle>

      {yo && (miSemana || miMes) && (
        <Card title="Dónde estás">
          <div className="flex gap-6 text-sm">
            {miSemana && (
              <p>
                <span className="text-mut">Esta semana: </span>
                <strong className="font-semibold tabular-nums">#{miSemana.puesto}</strong>
                <span className="text-mut tabular-nums">
                  {" "}
                  ({miSemana.elo > 0 ? "+" : ""}
                  {miSemana.elo} ELO)
                </span>
              </p>
            )}
            {miMes && (
              <p>
                <span className="text-mut">Este mes: </span>
                <strong className="font-semibold tabular-nums">#{miMes.puesto}</strong>
                <span className="text-mut tabular-nums">
                  {" "}
                  ({miMes.elo > 0 ? "+" : ""}
                  {miMes.elo} ELO)
                </span>
              </p>
            )}
          </div>
        </Card>
      )}

      <Card title={`Semanal · ${nombrePeriodo("semana", semana)}`}>
        <p className="mb-3 text-xs text-mut">ELO ganado de lunes a domingo, con hora de Argentina.</p>
        <Tabla filas={porSemana} yo={yo} />
      </Card>

      <Card title={`Mensual · ${nombrePeriodo("mes", mes)}`}>
        <p className="mb-3 text-xs text-mut">ELO ganado en lo que va del mes.</p>
        <Tabla filas={porMes} yo={yo} />
      </Card>

      <Card title="Histórico">
        <p className="mb-3 text-xs text-mut">ELO total acumulado desde que se creó la cuenta.</p>
        <Tabla filas={general} yo={yo} />
      </Card>

      <Link
        href={volverA}
        className="flex h-11 items-center justify-center rounded-[10px] border border-line text-sm font-medium hover:text-acc"
      >
        Volver al juego
      </Link>
    </div>
  );
}

import Link from "next/link";
import { Escudo, TZ } from "@/components/ui";
import type { Cuadro, EquipoLlave, Llave } from "@/lib/cuadro";

const fechaFmt = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TZ,
});

function FilaEquipo({ e, cerrada }: { e: EquipoLlave; cerrada: boolean }) {
  const perdio = cerrada && !e.ganador;
  return (
    <div className="flex items-center gap-2 py-1">
      <Escudo src={e.escudo} alt={e.nombre} size={18} />
      <Link
        href={`/equipos/${e.id}`}
        className={`min-w-0 flex-1 truncate text-sm hover:text-acc ${e.ganador ? "font-semibold text-acc" : perdio ? "text-mut" : ""}`}
      >
        {e.nombre}
      </Link>
      <span className={`w-6 text-right text-sm tabular-nums ${e.ganador ? "font-semibold" : perdio ? "text-mut" : ""}`}>
        {e.goles ?? ""}
      </span>
    </div>
  );
}

function Detalle({ l }: { l: Llave }) {
  if (l.partidos.length === 0) return null;
  const jugados = l.partidos.filter((p) => p.golesLocal !== null && p.estado !== "scheduled");
  const proximo = l.partidos.find((p) => p.estado === "scheduled");
  const partes: string[] = [];
  if (l.partidos.length > 1) {
    jugados.forEach((p, i) => partes.push(`${i === 0 ? "Ida" : "Vuelta"} ${p.golesLocal}-${p.golesVisitante}`));
  }
  if (l.penales) partes.push(`${l.penales} en penales`);
  if (proximo) partes.push(fechaFmt.format(proximo.fecha));
  if (partes.length === 0) return null;
  return <p className="mt-1 text-[11px] text-mut">{partes.join(" · ")}</p>;
}

function TarjetaLlave({ l }: { l: Llave }) {
  if (!l.equipos) {
    return (
      <div className="rounded-[10px] border border-dashed border-line px-3 py-3 text-center text-xs text-mut">
        Por definir
      </div>
    );
  }
  const cerrada = l.equipos.some((e) => e.ganador);
  return (
    <div className="rounded-[10px] border border-line bg-bg px-3 py-2">
      <FilaEquipo e={l.equipos[0]} cerrada={cerrada} />
      <FilaEquipo e={l.equipos[1]} cerrada={cerrada} />
      <Detalle l={l} />
    </div>
  );
}

/**
 * El cuadro, una columna por ronda. Las columnas reparten el alto en partes
 * iguales, así cada llave queda a la altura de las dos que la alimentan.
 * En el celular se desliza de costado.
 */
export function CuadroView({ cuadro }: { cuadro: Cuadro }) {
  return (
    <div className="flex flex-col gap-4">
      {cuadro.fase && <p className="text-sm text-mut">{cuadro.fase}</p>}
      <div className="-mx-4 overflow-x-auto px-4 pb-2">
        <div className="flex min-w-max gap-4">
          {cuadro.rondas.map((r) => (
            <div key={r.clave} className="flex w-[220px] flex-col">
              <h3 className="mb-2 text-center text-xs font-semibold uppercase tracking-wide text-mut">{r.nombre}</h3>
              <div className="flex flex-1 flex-col justify-around gap-3">
                {r.llaves.map((l) => (
                  <TarjetaLlave key={l.clave} l={l} />
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
      {cuadro.tercerPuesto && (
        <div className="w-[220px]">
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mut">Tercer puesto</h3>
          <TarjetaLlave l={cuadro.tercerPuesto} />
        </div>
      )}
    </div>
  );
}

import Link from "next/link";
import { Escudo, TZ } from "@/components/ui";
import type { PartidoPrevio } from "@/lib/queries";

/**
 * Nombre en castellano y orden de las estadísticas que manda la API (en
 * inglés). Lo que no está en la lista se muestra igual, al final y como vino.
 */
const ESTADISTICAS: Array<{ re: RegExp; nombre: string }> = [
  { re: /^possession/i, nombre: "Posesión" },
  { re: /^expected goals|^xg$/i, nombre: "Goles esperados (xG)" },
  { re: /^(total )?shots$|^shots total|^total shots/i, nombre: "Remates" },
  { re: /^shots on (target|goal)/i, nombre: "Remates al arco" },
  { re: /^shots off (target|goal)/i, nombre: "Remates afuera" },
  { re: /^blocked shots|^shots blocked/i, nombre: "Remates bloqueados" },
  { re: /^shots inside/i, nombre: "Remates dentro del área" },
  { re: /^shots outside/i, nombre: "Remates fuera del área" },
  { re: /^shots accuracy/i, nombre: "Precisión de remates" },
  { re: /^(big|great) chances/i, nombre: "Ocasiones claras" },
  { re: /^corner/i, nombre: "Córners" },
  { re: /^offside/i, nombre: "Fuera de juego" },
  { re: /^fouls/i, nombre: "Faltas" },
  { re: /^yellow/i, nombre: "Tarjetas amarillas" },
  { re: /^red/i, nombre: "Tarjetas rojas" },
  { re: /^(goalkeeper )?saves/i, nombre: "Atajadas" },
  { re: /^(total )?passes$|^passes total|^total passes/i, nombre: "Pases" },
  { re: /^(accurate|successful) passes|^passes accurate/i, nombre: "Pases acertados" },
  { re: /^pass(es)? accuracy|^passes %/i, nombre: "Precisión de pases" },
  { re: /^crosses/i, nombre: "Centros" },
  { re: /^tackles/i, nombre: "Quites" },
  { re: /^throw/i, nombre: "Laterales" },
  { re: /^free kicks/i, nombre: "Tiros libres" },
  { re: /^goal kicks/i, nombre: "Saques de arco" },
];

/** Las que vienen como proporción (0,55) y se muestran como porcentaje. */
const esPorcentaje = (n: string) => /possession|accuracy|percentage|%/i.test(n);

function textoValor(nombre: string, v: number): string {
  if (esPorcentaje(nombre)) return `${Math.round(v <= 1 ? v * 100 : v)}%`;
  if (/expected goals|xg/i.test(nombre)) return v.toFixed(2).replace(".", ",");
  return String(Math.round(v * 100) / 100).replace(".", ",");
}

export function EstadisticasPartido({
  local,
  visitante,
}: {
  local: Array<{ n: string; v: number }>;
  visitante: Array<{ n: string; v: number }>;
}) {
  const nombres = [...new Set([...local.map((x) => x.n), ...visitante.map((x) => x.n)])];
  const filas = nombres
    .map((n) => {
      const i = ESTADISTICAS.findIndex((e) => e.re.test(n));
      return {
        n,
        nombre: i >= 0 ? ESTADISTICAS[i].nombre : n,
        orden: i >= 0 ? i : 1000,
        l: local.find((x) => x.n === n)?.v ?? null,
        v: visitante.find((x) => x.n === n)?.v ?? null,
      };
    })
    .sort((a, b) => a.orden - b.orden);

  return (
    <ul className="flex flex-col gap-3">
      {filas.map((f) => {
        const l = f.l ?? 0;
        const v = f.v ?? 0;
        const total = l + v;
        const pl = total > 0 ? (l / total) * 100 : 50;
        return (
          <li key={f.n} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className={`w-14 tabular-nums ${l > v ? "font-semibold" : "text-mut"}`}>
                {f.l === null ? "–" : textoValor(f.n, f.l)}
              </span>
              <span className="text-center text-xs text-mut">{f.nombre}</span>
              <span className={`w-14 text-right tabular-nums ${v > l ? "font-semibold" : "text-mut"}`}>
                {f.v === null ? "–" : textoValor(f.n, f.v)}
              </span>
            </div>
            <div className="flex h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true">
              <span className="bg-acc" style={{ width: `${pl}%` }} />
              <span className="bg-[#38bdf8]" style={{ width: `${100 - pl}%` }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

const fechaCorta = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: TZ });

/** Historial entre los dos equipos, con el resumen de ganados y empates arriba. */
export function Historial({
  partidos,
  localId,
  localNombre,
  visitanteNombre,
}: {
  partidos: PartidoPrevio[];
  localId: number;
  localNombre: string;
  visitanteNombre: string;
}) {
  let ganaLocal = 0;
  let empates = 0;
  let ganaVisitante = 0;
  for (const p of partidos) {
    if (p.gl === p.gv) empates++;
    else if ((p.gl > p.gv ? p.localId : p.visitanteId) === localId) ganaLocal++;
    else ganaVisitante++;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div>
          <p className="font-display text-2xl font-bold tabular-nums">{ganaLocal}</p>
          <p className="truncate text-xs text-mut">Ganó {localNombre}</p>
        </div>
        <div>
          <p className="font-display text-2xl font-bold tabular-nums">{empates}</p>
          <p className="text-xs text-mut">Empates</p>
        </div>
        <div>
          <p className="font-display text-2xl font-bold tabular-nums">{ganaVisitante}</p>
          <p className="truncate text-xs text-mut">Ganó {visitanteNombre}</p>
        </div>
      </div>
      <ul className="flex flex-col">
        {partidos.map((p) => {
          const fila = (
            <div className="flex items-center gap-2 py-2 text-sm">
              <span className="w-20 shrink-0 text-xs text-mut tabular-nums">{fechaCorta.format(p.fecha)}</span>
              <span className="flex min-w-0 flex-1 items-center justify-end gap-1.5 text-right">
                <span className={`truncate ${p.gl > p.gv ? "font-semibold" : ""}`}>{p.local}</span>
                <Escudo src={p.localLogo} alt={p.local} size={16} />
              </span>
              <span className="w-12 shrink-0 text-center font-semibold tabular-nums">
                {p.gl} - {p.gv}
              </span>
              <span className="flex min-w-0 flex-1 items-center gap-1.5">
                <Escudo src={p.visitanteLogo} alt={p.visitante} size={16} />
                <span className={`truncate ${p.gv > p.gl ? "font-semibold" : ""}`}>{p.visitante}</span>
              </span>
            </div>
          );
          return (
            <li key={p.id} className="border-b border-line last:border-0">
              {p.enBase ? (
                <Link href={`/partidos/${p.id}`} className="block hover:text-acc">
                  {fila}
                </Link>
              ) : (
                fila
              )}
              {p.competicion && <p className="-mt-1 pb-2 text-center text-[11px] text-mut">{p.competicion}</p>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

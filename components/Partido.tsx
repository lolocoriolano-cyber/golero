import Link from "next/link";
import { Escudo, TZ } from "@/components/ui";
import type { PartidoPrevio } from "@/lib/queries";

type Stat = { n: string; v: number };

/**
 * Las estadísticas que manda la API (nombres en inglés, revisados con
 * partidos reales), en castellano y en el orden en que se muestran. `pct`:
 * viene como proporción (0,38) y se muestra como porcentaje.
 */
const PRINCIPALES: Array<{ n: string; nombre: string; pct?: boolean; dec?: boolean }> = [
  { n: "Possession", nombre: "Posesión", pct: true },
  { n: "Expected Goals", nombre: "Goles esperados (xG)", dec: true },
  { n: "Total shots", nombre: "Remates" },
  { n: "Shots on target", nombre: "Remates al arco" },
  { n: "Shots off target", nombre: "Remates afuera" },
  { n: "Blocked shots", nombre: "Remates bloqueados" },
  { n: "Big Chances Created", nombre: "Ocasiones claras" },
  { n: "Corners", nombre: "Córners" },
  { n: "Fouls", nombre: "Faltas" },
  { n: "Offsides", nombre: "Fuera de juego" },
  { n: "Yellow cards", nombre: "Tarjetas amarillas" },
  { n: "Red cards", nombre: "Tarjetas rojas" },
  { n: "Goalkeeper saves", nombre: "Atajadas" },
];

const SECUNDARIAS: Array<{ n: string; nombre: string; pct?: boolean; dec?: boolean }> = [
  { n: "Total passes", nombre: "Pases" },
  { n: "Successful passes", nombre: "Pases acertados" },
  { n: "Passes accuracy", nombre: "Precisión de pases", pct: true },
  { n: "Failed passes", nombre: "Pases errados" },
  { n: "Key Passes", nombre: "Pases clave" },
  { n: "Passes Into Final Third", nombre: "Pases al último tercio" },
  { n: "Passes Own Half", nombre: "Pases en campo propio" },
  { n: "Passes Opposition Half", nombre: "Pases en campo rival" },
  { n: "Backward Passes", nombre: "Pases hacia atrás" },
  { n: "Long Passes", nombre: "Pases largos" },
  { n: "Successful Long Passes", nombre: "Pases largos acertados" },
  { n: "Crosses", nombre: "Centros" },
  { n: "Successful Crosses", nombre: "Centros acertados" },
  { n: "Shots accuracy", nombre: "Precisión de remates", pct: true },
  { n: "Shots within penalty area", nombre: "Remates dentro del área" },
  { n: "Shots outside penalty area", nombre: "Remates fuera del área" },
  { n: "Expected Assists", nombre: "Asistencias esperadas (xA)", dec: true },
  { n: "Attacks", nombre: "Ataques" },
  { n: "Dribbles", nombre: "Gambetas intentadas" },
  { n: "Successful Dribbles", nombre: "Gambetas logradas" },
  { n: "Tackles", nombre: "Quites intentados" },
  { n: "Successful Tackles", nombre: "Quites logrados" },
  { n: "Interceptions", nombre: "Intercepciones" },
  { n: "Clearances", nombre: "Despejes" },
  { n: "Aerial Duels", nombre: "Duelos aéreos" },
  { n: "Successful Aerial Duels", nombre: "Duelos aéreos ganados" },
  { n: "Free Kicks", nombre: "Tiros libres" },
  { n: "Throw-Ins", nombre: "Laterales" },
  { n: "Goal Kicks", nombre: "Saques de arco" },
];

/** Agrega las que se calculan con otras: remates totales y precisión de pases. */
function completar(lista: Stat[]): Map<string, number> {
  const m = new Map(lista.map((x) => [x.n.toLowerCase(), x.v]));
  const g = (n: string) => m.get(n.toLowerCase());
  if (g("Total shots") === undefined) {
    const partes = [g("Shots on target"), g("Shots off target"), g("Blocked shots")];
    if (partes.some((x) => x !== undefined)) m.set("total shots", partes.reduce<number>((a, x) => a + (x ?? 0), 0));
  }
  const total = g("Total passes");
  const buenos = g("Successful passes");
  if (g("Passes accuracy") === undefined && total && buenos !== undefined) m.set("passes accuracy", buenos / total);
  return m;
}

function textoValor(v: number, pct?: boolean, dec?: boolean): string {
  if (pct) return `${Math.round(v <= 1 ? v * 100 : v)}%`;
  if (dec) return v.toFixed(2).replace(".", ",");
  return String(Math.round(v));
}

function Filas({
  defs,
  local,
  visitante,
}: {
  defs: typeof PRINCIPALES;
  local: Map<string, number>;
  visitante: Map<string, number>;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {defs.map((d) => {
        const vl = local.get(d.n.toLowerCase());
        const vv = visitante.get(d.n.toLowerCase());
        if (vl === undefined && vv === undefined) return null;
        const l = vl ?? 0;
        const v = vv ?? 0;
        const total = l + v;
        const pl = total > 0 ? (l / total) * 100 : 50;
        return (
          <li key={d.n} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-2 text-sm">
              <span className={`w-14 tabular-nums ${l > v ? "font-semibold" : "text-mut"}`}>
                {vl === undefined ? "–" : textoValor(vl, d.pct, d.dec)}
              </span>
              <span className="text-center text-xs text-mut">{d.nombre}</span>
              <span className={`w-14 text-right tabular-nums ${v > l ? "font-semibold" : "text-mut"}`}>
                {vv === undefined ? "–" : textoValor(vv, d.pct, d.dec)}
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

export function EstadisticasPartido({ local, visitante }: { local: Stat[]; visitante: Stat[] }) {
  const l = completar(local);
  const v = completar(visitante);
  const conocidas = new Set([...PRINCIPALES, ...SECUNDARIAS].map((d) => d.n.toLowerCase()));
  // Si la API suma alguna nueva, se muestra al final tal como viene.
  const nuevas = [...new Set([...l.keys(), ...v.keys()])]
    .filter((n) => !conocidas.has(n))
    .map((n) => ({ n, nombre: [...local, ...visitante].find((x) => x.n.toLowerCase() === n)?.n ?? n }));
  const hayMas = SECUNDARIAS.some((d) => l.has(d.n.toLowerCase()) || v.has(d.n.toLowerCase())) || nuevas.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <Filas defs={PRINCIPALES} local={l} visitante={v} />
      {hayMas && (
        <details className="group">
          <summary className="cursor-pointer list-none text-center text-sm font-medium text-acc hover:underline">
            <span className="group-open:hidden">Más estadísticas</span>
            <span className="hidden group-open:inline">Menos estadísticas</span>
          </summary>
          <div className="mt-4">
            <Filas defs={[...SECUNDARIAS, ...nuevas]} local={l} visitante={v} />
          </div>
        </details>
      )}
    </div>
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

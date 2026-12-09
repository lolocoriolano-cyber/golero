import { textoMinuto } from "@/lib/minuto";
import type { FormacionEquipo, JugadorFormacion } from "@/lib/queries";

export type EventoPartido = {
  minute: number | null;
  kind: string;
  playerName: string | null;
  assistName: string | null;
  teamId: number | null;
};

/** Para cruzar la formación («L. Goretzka») con los eventos («Leon Goretzka»): el apellido. */
export function apellido(nombre: string | null | undefined): string {
  if (!nombre) return "";
  const partes = nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s.-]/g, "")
    .split(/\s+/)
    .filter((p) => p && !p.endsWith("."));
  return partes[partes.length - 1] ?? "";
}

/** Nombre corto para que entre debajo del círculo: «Leon Goretzka» → «Goretzka». */
function corto(nombre: string): string {
  const partes = nombre.split(/\s+/).filter((p) => !p.endsWith("."));
  return partes.length > 1 ? partes.slice(-1)[0] : nombre;
}

/**
 * Quién entra y quién sale en un cambio. La API carga al que sale como
 * `player` y al que entra como `assist` (al revés de lo que parece). Para no
 * depender de eso, si la formación inicial está, manda ella: el que era
 * titular es el que sale.
 */
export function entraYSale(e: { playerName: string | null; assistName: string | null }, titulares: Set<string>) {
  const p = apellido(e.playerName);
  const a = apellido(e.assistName);
  if (titulares.has(a) && !titulares.has(p)) return { entra: e.playerName, sale: e.assistName };
  return { entra: e.assistName, sale: e.playerName };
}

/** Apellidos de los titulares de una o más formaciones. */
export function apellidosTitulares(...fs: Array<FormacionEquipo | undefined>): Set<string> {
  return new Set(fs.flatMap((f) => (f ? f.titulares.flat().map((j) => apellido(j.nombre)) : [])));
}

type Marcas = { goles: number; amarilla: boolean; roja: boolean; sale: number | null; entra: number | null };

function marcasDe(eventos: EventoPartido[], f: FormacionEquipo): Map<string, Marcas> {
  const teamId = f.teamId;
  const titulares = apellidosTitulares(f);
  const m = new Map<string, Marcas>();
  const de = (n: string | null) => {
    const k = apellido(n);
    if (!k) return null;
    if (!m.has(k)) m.set(k, { goles: 0, amarilla: false, roja: false, sale: null, entra: null });
    return m.get(k)!;
  };
  for (const e of eventos) {
    if (e.teamId !== teamId) continue;
    if (e.kind === "goal" || e.kind === "penalty") {
      const x = de(e.playerName);
      if (x) x.goles++;
    } else if (e.kind === "yellow card") {
      const x = de(e.playerName);
      if (x) x.amarilla = true;
    } else if (e.kind === "red card") {
      const x = de(e.playerName);
      if (x) x.roja = true;
    } else if (e.kind === "substitution") {
      const c = entraYSale(e, titulares);
      const entra = de(c.entra);
      if (entra) entra.entra = e.minute;
      const sale = de(c.sale);
      if (sale) sale.sale = e.minute;
    }
  }
  return m;
}

function Jugador({ j, local, marcas }: { j: JugadorFormacion; local: boolean; marcas?: Marcas }) {
  return (
    <div className="flex w-[64px] flex-col items-center gap-0.5 sm:w-[76px]" title={j.nombre}>
      <div className="relative">
        <span
          className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold tabular-nums shadow sm:h-9 sm:w-9 ${
            local ? "border-acc bg-acc text-bg" : "border-white bg-[#1f2630] text-white"
          }`}
        >
          {j.numero ?? ""}
        </span>
        {marcas && marcas.goles > 0 && (
          <span className="absolute -right-2 -top-1 rounded-full bg-white px-1 text-[10px] font-bold leading-4 text-black">
            ⚽{marcas.goles > 1 ? marcas.goles : ""}
          </span>
        )}
        {marcas && (marcas.amarilla || marcas.roja) && (
          <span
            aria-label={marcas.roja ? "Tarjeta roja" : "Tarjeta amarilla"}
            className={`absolute -left-1.5 -top-1 h-3 w-2 rounded-[2px] ${marcas.roja ? "bg-red-500" : "bg-yellow-300"}`}
          />
        )}
        {marcas?.sale !== null && marcas?.sale !== undefined && (
          <span className="absolute -bottom-1 -right-3 rounded bg-[#ef4444] px-0.5 text-[9px] font-semibold leading-3 text-white">
            ▼{textoMinuto(marcas.sale)}
          </span>
        )}
      </div>
      <span className="w-full truncate text-center text-[10px] font-medium leading-tight text-white drop-shadow sm:text-[11px]">
        {corto(j.nombre)}
      </span>
    </div>
  );
}

function Mitad({ f, local, eventos }: { f: FormacionEquipo; local: boolean; eventos: EventoPartido[] }) {
  const marcas = marcasDe(eventos, f);
  // El local ataca hacia arriba: arquero abajo. El visitante, al revés, y en
  // espejo para que izquierda y derecha coincidan con lo que se ve.
  const lineas = local ? [...f.titulares].reverse() : f.titulares.map((l) => [...l].reverse());
  return (
    <div className="flex flex-1 flex-col justify-around gap-3 px-2 py-4">
      {lineas.map((linea, i) => (
        <div key={i} className="flex justify-around">
          {linea.map((j, k) => (
            <Jugador key={`${j.id ?? j.nombre}-${k}`} j={j} local={local} marcas={marcas.get(apellido(j.nombre))} />
          ))}
        </div>
      ))}
    </div>
  );
}

/**
 * Las dos formaciones en una cancha: el visitante arriba y el local abajo.
 * Sin fotos de los jugadores: la API no las tiene, y no usamos fotos de
 * otras fuentes sin permiso. Cada jugador se ve con su número.
 */
export function Cancha({
  local,
  visitante,
  eventos,
}: {
  local: FormacionEquipo;
  visitante: FormacionEquipo;
  eventos: EventoPartido[];
}) {
  return (
    <div
      className="relative mx-auto flex min-h-[560px] w-full max-w-[520px] flex-col overflow-hidden rounded-[12px] border border-white/20 sm:min-h-[700px]"
      style={{
        background:
          "repeating-linear-gradient(0deg, #1f6b3a 0, #1f6b3a 8%, #23753f 8%, #23753f 16%)",
      }}
    >
      {/* Líneas de la cancha */}
      <div className="pointer-events-none absolute inset-2 rounded-[6px] border border-white/40" />
      <div className="pointer-events-none absolute left-2 right-2 top-1/2 border-t border-white/40" />
      <div className="pointer-events-none absolute left-1/2 top-1/2 h-[18%] w-[28%] -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/40" />
      <div className="pointer-events-none absolute left-1/2 top-2 h-[14%] w-[50%] -translate-x-1/2 border border-t-0 border-white/40" />
      <div className="pointer-events-none absolute bottom-2 left-1/2 h-[14%] w-[50%] -translate-x-1/2 border border-b-0 border-white/40" />

      <Mitad f={visitante} local={false} eventos={eventos} />
      <Mitad f={local} local eventos={eventos} />
    </div>
  );
}

export function Suplentes({ f, eventos, titulo }: { f: FormacionEquipo; eventos: EventoPartido[]; titulo: string }) {
  const marcas = marcasDe(eventos, f);
  return (
    <div>
      <h3 className="mb-1 text-sm font-semibold">
        {titulo}
      </h3>
      {f.suplentes.length === 0 ? (
        <p className="text-xs text-mut">Sin suplentes informados.</p>
      ) : (
        <ul className="text-sm">
          {f.suplentes.map((j, i) => {
            const m = marcas.get(apellido(j.nombre));
            return (
              <li key={`${j.id ?? j.nombre}-${i}`} className="flex items-center gap-2 border-b border-line py-1.5 last:border-0">
                <span className="w-6 text-right text-mut tabular-nums">{j.numero ?? ""}</span>
                <span className="min-w-0 flex-1 truncate">{j.nombre}</span>
                {m?.entra !== null && m?.entra !== undefined && <span className="text-xs font-semibold text-[#22c55e]">▲ {textoMinuto(m.entra)}</span>}
                {m && m.goles > 0 && <span className="text-xs">⚽{m.goles > 1 ? ` ${m.goles}` : ""}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

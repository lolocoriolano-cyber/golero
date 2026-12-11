import Link from "next/link";
import { Escudo } from "@/components/ui";
import type { EdicionVinculada, TitulosDeCompeticion } from "@/lib/campeones";
import type { ListaCampeones } from "@/lib/campeones/tipos";

const VISIBLES = 10;

function Fuente({ lista }: { lista: Pick<ListaCampeones, "fuente" | "url"> }) {
  return (
    <a href={lista.url} target="_blank" rel="noopener noreferrer" className="hover:text-acc">
      {lista.fuente === "wikipedia" ? "Wikipedia" : "Wikidata"}
    </a>
  );
}

function Fila({ e }: { e: EdicionVinculada }) {
  return (
    <li className="flex items-baseline justify-between gap-3 border-b border-line py-2 text-sm last:border-0">
      <span className="shrink-0 tabular-nums text-mut">{e.t}</span>
      <span className="flex min-w-0 items-center justify-end gap-2 text-right">
        {e.logo && <Escudo src={e.logo} alt={e.c} size={20} />}
        {e.teamId ? (
          <Link href={`/equipos/${e.teamId}`} className="hover:text-acc">
            {e.c}
          </Link>
        ) : (
          e.c
        )}
        {e.n && <span className="ml-2 text-xs text-mut">({e.n})</span>}
      </span>
    </li>
  );
}

/** Campeones de una competición: los últimos diez a la vista y el resto desplegable. */
export function ListaDeCampeones({ lista, ediciones }: { lista: ListaCampeones; ediciones: EdicionVinculada[] }) {
  const primeras = ediciones.slice(0, VISIBLES);
  const resto = ediciones.slice(VISIBLES);
  // Ranking de más títulos, contado desde la misma lista.
  const cuenta = new Map<string, { nombre: string; teamId?: number; logo?: string | null; n: number }>();
  for (const e of ediciones) {
    const k = e.q ?? e.p ?? e.c;
    const x = cuenta.get(k) ?? { nombre: e.c, teamId: e.teamId, logo: e.logo, n: 0 };
    x.n++;
    cuenta.set(k, x);
  }
  const top = [...cuenta.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  return (
    <div className="flex flex-col gap-4">
      {top.length > 1 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-mut">Más ganadores</h3>
          <ol className="flex flex-col gap-1 text-sm">
            {top.map((x, i) => (
              <li key={x.nombre} className="flex justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-mut">{i + 1}</span>
                  {x.logo && <Escudo src={x.logo} alt={x.nombre} size={20} />}
                  {x.teamId ? (
                    <Link href={`/equipos/${x.teamId}`} className="hover:text-acc">
                      {x.nombre}
                    </Link>
                  ) : (
                    x.nombre
                  )}
                </span>
                <span className="font-semibold tabular-nums">{x.n}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
      <ul>
        {primeras.map((e, i) => (
          <Fila key={`${e.t}-${e.c}-${i}`} e={e} />
        ))}
      </ul>
      {resto.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm text-acc hover:underline">Ver los {ediciones.length} campeones</summary>
          <ul className="mt-2">
            {resto.map((e, i) => (
              <Fila key={`${e.t}-${e.c}-r${i}`} e={e} />
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-mut">
        {lista.incompleta && "La lista puede estar incompleta: faltan campeones de algunas temporadas en la fuente. "}
        Fuente: <Fuente lista={lista} />.
      </p>
    </div>
  );
}

/** Logo o foto de la copa, chiquito, junto al nombre de la competición. */
export function LogoCopa({ src, alt, size = 28 }: { src?: string | null; alt: string; size?: number }) {
  if (!src) return <span className="inline-block shrink-0" style={{ width: size, height: size }} aria-hidden />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} width={size} height={size} loading="lazy" className="shrink-0 object-contain" style={{ width: size, height: size }} />;
}

/** Títulos de un club o selección, por competición. */
export function ListaDeTitulos({ titulos, logos }: { titulos: TitulosDeCompeticion[]; logos?: Record<string, string | null> }) {
  const total = titulos.reduce((s, t) => s + t.ediciones.length, 0);
  const fuentes = [...new Map(titulos.map((t) => [t.fuente, t])).values()];
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-mut">
        {total} {total === 1 ? "título" : "títulos"}: ligas, copas nacionales e internacionales y supercopas.
      </p>
      <ul className="flex flex-col">
        {titulos.map((t) => (
          <li key={t.slug} className="border-b border-line py-2 last:border-0">
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="flex min-w-0 items-center gap-2">
              <LogoCopa src={logos?.[t.slug]} alt={t.nombre} />
              {t.conPagina ? (
                <Link href={`/ligas/${t.slug}`} className="font-medium hover:text-acc">
                  {t.nombre}
                </Link>
              ) : (
                <span className="font-medium">{t.nombre}</span>
              )}
              </span>
              <span className="font-display text-lg font-bold tabular-nums text-acc">{t.ediciones.length}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-mut">
              {t.ediciones
                .slice()
                .sort((a, b) => a.a - b.a)
                .map((e) => (e.n ? `${e.t} (${e.n})` : e.t))
                .join(" · ")}
            </p>
          </li>
        ))}
      </ul>
      <p className="text-xs text-mut">
        Contados desde las listas de campeones de cada competición. Fuente:{" "}
        {fuentes.map((f, i) => (
          <span key={f.fuente}>
            {i > 0 && " y "}
            <Fuente lista={f} />
          </span>
        ))}
        . Si falta un título, puede que la fuente no tenga cargada esa temporada.
      </p>
    </div>
  );
}

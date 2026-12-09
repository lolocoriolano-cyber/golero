import Link from "next/link";
import { familiaDe } from "@/lib/site";

/**
 * Selector dentro de una liga: Apertura / Clausura / copa nacional. Solo
 * muestra las que ya están cargadas (`cargadas`), y nada si la liga está sola.
 */
export function OpcionesLiga({ actual, cargadas }: { actual: string; cargadas: Set<string> }) {
  const opciones = familiaDe(actual).filter((o) => cargadas.has(o.slug));
  if (opciones.length < 2) return null;
  const clase = (activa: boolean) =>
    `flex h-9 items-center rounded-full border px-4 text-sm font-medium ${
      activa ? "border-acc bg-acc text-bg" : "border-line text-mut hover:text-ink"
    }`;
  return (
    <nav aria-label="Torneos de esta liga" className="-mx-4 overflow-x-auto px-4 pb-1">
      <ul className="flex min-w-max gap-2">
        {opciones.map((o) => (
          <li key={o.slug}>
            <Link href={`/ligas/${o.slug}`} aria-current={o.slug === actual ? "page" : undefined} className={clase(o.slug === actual)}>
              {o.etiqueta}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

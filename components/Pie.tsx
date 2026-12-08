import Link from "next/link";
import { InstalarApp } from "./InstalarApp";

/** Pie de página: enlaces legales y de dónde salen los datos. */
export function Pie() {
  return (
    <footer className="mx-auto max-w-[1200px] px-4 pb-24 pt-2 text-xs text-mut md:px-6 md:pb-8">
      <div className="flex flex-col gap-2 border-t border-line pt-4 sm:flex-row sm:items-center sm:justify-between">
        <p>Datos: Highlightly, Wikidata y Wikipedia. Golero no está afiliado a ninguna liga ni club.</p>
        <nav aria-label="Pie" className="flex flex-wrap gap-4">
          <Link href="/privacidad" className="hover:text-acc">
            Privacidad
          </Link>
          <Link href="/censo" className="hover:text-acc">
            Censo de hinchas
          </Link>
          <Link href="/estadisticas" className="hover:text-acc">
            Estadísticas
          </Link>
          <InstalarApp />
        </nav>
      </div>
    </footer>
  );
}

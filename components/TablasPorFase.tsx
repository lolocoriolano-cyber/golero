"use client";

import { useState } from "react";
import { StandingsTable } from "@/components/ui";
import type { StandingView } from "@/lib/queries";

/**
 * Algunas ligas tienen varias tablas en la misma temporada: la Liga
 * Profesional trae Apertura (dos zonas), Clausura (dos zonas) y la tabla
 * anual. La API las nombra «Apertura - Group A», «Tabla Anual», etc.
 * Mostrarlas todas juntas parece una lista con equipos repetidos, así que se
 * separan por fase con pestañas. Si hay una sola fase, se ve como siempre.
 */

/** «Group A» → «Grupo A». El resto queda como lo manda la API. */
function traducir(nombre: string): string {
  return nombre.replace(/\bGroup\b/g, "Grupo");
}

function separar(nombre: string): { fase: string; grupo: string } {
  const i = nombre.indexOf(" - ");
  if (i > 0) return { fase: nombre.slice(0, i).trim(), grupo: nombre.slice(i + 3).trim() };
  return { fase: nombre, grupo: "" };
}

const esAcumulada = (fase: string) => /anual|annual|aggregate|promedio|average/i.test(fase);

export function TablasPorFase({ rows }: { rows: StandingView[] }) {
  const fases: string[] = [];
  const porFase = new Map<string, StandingView[]>();
  for (const r of rows) {
    const { fase, grupo } = separar(r.groupName);
    if (!porFase.has(fase)) {
      porFase.set(fase, []);
      fases.push(fase);
    }
    porFase.get(fase)!.push({ ...r, groupName: traducir(grupo) });
  }

  // Por defecto, la última fase que no sea una tabla acumulada (el Clausura
  // antes que el Apertura, y los dos antes que la anual).
  const porDefecto = [...fases].reverse().find((f) => !esAcumulada(f)) ?? fases[0];
  const [elegida, setElegida] = useState(porDefecto);

  if (fases.length <= 1) {
    return <StandingsTable rows={rows.map((r) => ({ ...r, groupName: traducir(r.groupName) }))} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div role="tablist" className="flex flex-wrap gap-2">
        {fases.map((f) => (
          <button
            key={f}
            type="button"
            role="tab"
            aria-selected={f === elegida}
            onClick={() => setElegida(f)}
            className={`h-9 rounded-full border px-4 text-sm font-medium ${
              f === elegida ? "border-acc bg-acc text-bg" : "border-line text-mut hover:text-ink"
            }`}
          >
            {traducir(f) || "General"}
          </button>
        ))}
      </div>
      <StandingsTable rows={porFase.get(elegida) ?? []} />
    </div>
  );
}

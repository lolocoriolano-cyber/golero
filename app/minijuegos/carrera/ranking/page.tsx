import Link from "next/link";
import { Card, NoData, PageTitle } from "@/components/ui";
import { rankingCarreras } from "@/lib/carrera/carrera";

export const metadata = { title: "Ranking de carreras" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const filas = await rankingCarreras(30);
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Ranking de carreras</PageTitle>
      <Card>
        {filas.length === 0 ? (
          <NoData>Todavía nadie terminó una carrera. ¡Sé el primero!</NoData>
        ) : (
          <ol className="flex flex-col">
            {filas.map((f) => (
              <li key={f.puesto} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
                <span className="w-7 shrink-0 text-mut tabular-nums">{f.puesto}.</span>
                <span className="min-w-0 flex-1">
                  <Link href={`/perfil/${f.usuario}`} className="block truncate font-medium hover:text-acc">@{f.usuario}</Link>
                  <span className="block truncate text-xs text-mut">{f.pais ? `${f.pais} · ` : ""}{f.posicion ? `${f.posicion} · ` : ""}máxima {f.maxima} · {f.trofeos} {f.trofeos === 1 ? "título" : "títulos"}{f.balones > 0 ? ` · ${f.balones}× Balón de Oro` : ""}</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-acc">{f.puntos}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <p className="text-xs text-mut">Puntos: goles y asistencias (o vallas y salvadas), 5 por cada punto de valoración máxima sobre 60, 10 por título, 20 por título con la selección, 40 por Balón de Oro y 10 por Bota o Guante de Oro. Cuenta la mejor carrera de cada jugador.</p>
      <Link href="/minijuegos/carrera" className="text-sm text-acc">Jugar mi carrera</Link>
    </div>
  );
}

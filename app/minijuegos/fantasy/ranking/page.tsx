import Link from "next/link";
import { Card, NoData, PageTitle } from "@/components/ui";
import { rankingTorneos } from "@/lib/fantasy/torneoDb";
import { rankingFantasy } from "@/lib/fantasy/fantasy";

export const metadata = { title: "Mejores equipos" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const [filas, campeones] = await Promise.all([rankingFantasy(30), rankingTorneos(20)]);
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Mejores equipos</PageTitle>
      <Card>
        {filas.length === 0 ? (
          <NoData>Todavía nadie completó su equipo. ¡Sé el primero!</NoData>
        ) : (
          <ol className="flex flex-col">
            {filas.map((f) => (
              <li key={f.puesto} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
                <span className="w-7 shrink-0 text-mut tabular-nums">{f.puesto}.</span>
                <Link href={`/perfil/${f.usuario}`} className="min-w-0 flex-1 truncate font-medium hover:text-acc">@{f.usuario}</Link>
                <span className="shrink-0 text-xs text-mut">Química {f.quimica}%</span>
                <span className="w-9 shrink-0 text-right font-semibold tabular-nums text-acc">{f.valoracion}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <PageTitle>Campeones del torneo</PageTitle>
      <Card>
        {campeones.length === 0 ? (
          <NoData>Todavía nadie terminó un torneo.</NoData>
        ) : (
          <ol className="flex flex-col">
            {campeones.map((f) => (
              <li key={f.puesto} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
                <span className="w-7 shrink-0 text-mut tabular-nums">{f.puesto}.</span>
                <Link href={`/perfil/${f.usuario}`} className="min-w-0 flex-1 truncate font-medium hover:text-acc">@{f.usuario}</Link>
                <span className="shrink-0 text-xs text-mut">{f.torneos} {f.torneos === 1 ? "torneo" : "torneos"}</span>
                <span className="shrink-0 font-semibold tabular-nums text-acc">{f.campeonatos} 🏆</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <p className="text-xs text-mut">Solo aparecen equipos completos (11 titulares y DT), ordenados por valoración final.</p>
      <Link href="/minijuegos/fantasy" className="text-sm text-acc">Ir a mi equipo</Link>
    </div>
  );
}

import Link from "next/link";
import { Card, NoData, PageTitle } from "@/components/ui";
import { MAX_POR_DIA, rankingPicadito } from "@/lib/picadito/datos";

export const metadata = { title: "Ranking de Picadito" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const filas = await rankingPicadito(30).catch(() => []);
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Ranking de Picadito</PageTitle>
      <Card>
        {filas.length === 0 ? (
          <NoData>Todavía nadie sumó puntos. ¡Sé el primero!</NoData>
        ) : (
          <ol className="flex flex-col">
            {filas.map((f) => (
              <li key={f.puesto} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
                <span className="w-7 shrink-0 text-mut tabular-nums">{f.puesto === 1 ? "👑" : `${f.puesto}.`}</span>
                <span className="min-w-0 flex-1">
                  <Link href={`/perfil/${f.usuario}`} className="block truncate font-medium hover:text-acc">@{f.usuario}</Link>
                  <span className="block truncate text-xs text-mut">{f.ganados} ganados de {f.jugados} · {f.goles} goles</span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums text-acc">{f.puntos}</span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <p className="text-xs text-mut">Puntos por partido: en Fácil, 1 por ganar; en Normal, 3 por ganar y 1 por empatar; en Difícil, 5 por ganar y 2 por empatar. Suman hasta {MAX_POR_DIA} partidos por día.</p>
      <Link href="/minijuegos/picadito" className="text-sm text-acc">Jugar</Link>
    </div>
  );
}

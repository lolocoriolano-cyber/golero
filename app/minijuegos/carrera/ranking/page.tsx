import Link from "next/link";
import { Card, NoData, PageTitle } from "@/components/ui";
import { CATEGORIAS, rankingCarreras, rankingPorCategoria, type Categoria } from "@/lib/carrera/carrera";

export const metadata = { title: "Ranking de carreras" };
export const dynamic = "force-dynamic";

const PESTANIAS: Array<{ id: "puntos" | Categoria; nombre: string }> = [
  { id: "puntos", nombre: "Puntos" },
  { id: "goles", nombre: "Goleador" },
  { id: "asistencias", nombre: "Asistidor" },
  { id: "balones", nombre: "Balones de Oro" },
  { id: "titulos", nombre: "Campeón" },
];

type Props = { searchParams: Promise<{ tipo?: string }> };

export default async function Page({ searchParams }: Props) {
  const { tipo: pedido } = await searchParams;
  const tipo = PESTANIAS.some((p) => p.id === pedido) ? (pedido as "puntos" | Categoria) : "puntos";

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Ranking de carreras</PageTitle>
      <nav aria-label="Categorías del ranking" className="flex flex-wrap gap-2 text-sm">
        {PESTANIAS.map((p) => (
          <Link
            key={p.id}
            href={p.id === "puntos" ? "/minijuegos/carrera/ranking" : `/minijuegos/carrera/ranking?tipo=${p.id}`}
            aria-current={tipo === p.id ? "page" : undefined}
            className={`flex h-10 items-center rounded-full border px-4 ${tipo === p.id ? "border-acc bg-acc font-semibold text-bg" : "border-line hover:text-acc"}`}
          >
            {p.nombre}
          </Link>
        ))}
      </nav>
      {tipo === "puntos" ? <Puntos /> : <Records cat={tipo} />}
      <Link href="/minijuegos/carrera" className="text-sm text-acc">Jugar mi carrera</Link>
    </div>
  );
}

async function Puntos() {
  const filas = await rankingCarreras(30);
  return (
    <>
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
    </>
  );
}

async function Records({ cat }: { cat: Categoria }) {
  const def = CATEGORIAS[cat];
  const filas = await rankingPorCategoria(cat, 30);
  return (
    <>
      <Card title={def.titulo}>
        {filas.length === 0 ? (
          <NoData>Todavía no hay récords en esta categoría. ¡Sé el primero!</NoData>
        ) : (
          <ol className="flex flex-col">
            {filas.map((f) => (
              <li key={f.puesto} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
                <span className="w-7 shrink-0 text-mut tabular-nums">{f.puesto === 1 ? "👑" : `${f.puesto}.`}</span>
                <span className="min-w-0 flex-1">
                  <Link href={`/perfil/${f.usuario}`} className="block truncate font-medium hover:text-acc">@{f.usuario}</Link>
                  <span className="block truncate text-xs text-mut">{[f.pais, f.posicion].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="shrink-0 text-right">
                  <span className="block font-semibold tabular-nums text-acc">{f.valor}</span>
                  <span className="block text-[11px] text-mut">{f.valor === 1 ? def.unidad[0] : def.unidad[1]}</span>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Card>
      <p className="text-xs text-mut">
        Cuenta el récord de cada jugador en una sola carrera.
        {cat === "asistencias" ? " Las asistencias se guardan desde hoy: las carreras terminadas antes no tienen el dato." : ""}
      </p>
    </>
  );
}

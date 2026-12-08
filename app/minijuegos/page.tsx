import Link from "next/link";
import { RankingLateral } from "@/components/juegos/RankingLateral";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { SEGUNDOS } from "@/lib/juegos/reglas";

export const metadata = { title: "Minijuegos" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const usuario = await usuarioActual();

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <PageTitle>Minijuegos</PageTitle>

        <Card title="Adiviná el resultado" href="/minijuegos/resultado">
          <p className="text-sm text-mut">
            Te mostramos un partido de verdad: los dos equipos, la competencia y el año. Tenés{" "}
            {SEGUNDOS} segundos para escribir el resultado exacto. Si acertás sumás ELO, si errás restás,
            y hay rankings semanal y mensual.
          </p>
          <p className="mt-3 text-sm text-mut">Cada jugada cuesta una ficha.</p>
          <Link
            href="/minijuegos/resultado"
            className="mt-4 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg"
          >
            Jugar
          </Link>
        </Card>

        <Card title="Más juegos">
          <p className="text-sm text-mut">
            Por ahora hay uno solo. Los que vengan van a usar las mismas fichas y tener su propio
            ranking.
          </p>
        </Card>
      </div>

      <div className="lg:sticky lg:top-4">
        <RankingLateral yo={usuario?.id ?? null} />
      </div>
    </div>
  );
}

import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { FICHAS_POR_CICLO, HORAS_CICLO } from "@/lib/cuentas/fichas";
import { SEGUNDOS } from "@/lib/juegos/resultado";

export const metadata = { title: "Minijuegos" };

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Minijuegos</PageTitle>

      <Card title="Adiviná el resultado" href="/minijuegos/resultado">
        <p className="text-sm text-mut">
          Te mostramos un partido histórico de verdad: los dos equipos, la competencia y el año. Tenés{" "}
          {SEGUNDOS} segundos para escribir el resultado exacto. Si acertás sumás ELO, si errás restás, y
          hay rankings semanal y mensual.
        </p>
        <p className="mt-3 text-sm">
          <Link href="/minijuegos/resultado" className="font-medium text-acc hover:underline">
            Jugar
          </Link>
          <span className="text-mut"> · </span>
          <Link href="/minijuegos/resultado/ranking" className="font-medium text-acc hover:underline">
            Ver el ranking
          </Link>
        </p>
      </Card>

      <Card title="Las fichas">
        <p className="text-sm text-mut">
          Cada jugada cuesta una ficha. Se recargan {FICHAS_POR_CICLO} cada {HORAS_CICLO} horas sin que
          tengas que hacer nada.{" "}
          <Link href="/cuenta" className="font-medium text-acc hover:underline">
            Mirá cuántas te quedan
          </Link>
          .
        </p>
      </Card>
    </div>
  );
}

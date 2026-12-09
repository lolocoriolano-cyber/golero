import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { PRESUPUESTO, millones } from "@/lib/fantasy/reglas";

export const metadata = { title: "Reglas del Fantasy" };

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Cómo funciona el Fantasy</PageTitle>
      <Card>
        <div className="flex flex-col gap-3 text-sm">
          <p>Tenés {millones(PRESUPUESTO)} para armar un equipo: 11 titulares (1 portero, 4 defensores, 4 mediocampistas y 2 delanteros), 11 suplentes y un DT.</p>
          <p><strong>La media (60 a 99)</strong> de cada jugador la calcula Golero con cuántos partidos fue titular y el nivel de su club y su liga. No es un dato oficial. Cuanto más alta, mucho más caro. La de los DT también es una estimación de Golero.</p>
          <p><strong>La química</strong> de cada titular va de 0 a 3 y suma a su media:</p>
          <ul className="list-disc pl-5">
            <li>+1 si juega otro titular de su mismo club, +2 si juegan dos o más.</li>
            <li>+1 si hay al menos otros dos titulares de su misma liga.</li>
            <li>+1 si tu DT es de su misma liga o del país de su club.</li>
          </ul>
          <p><strong>La valoración final</strong> es el promedio de la media más la química de tus 11 titulares, con un pequeño aporte de tu DT. La química del equipo es el porcentaje de la máxima posible.</p>
          <p>Podés vender a cualquier jugador y se te devuelve lo que pagaste. Los suplentes no suman a la valoración, pero los vas a necesitar para los torneos.</p>
        </div>
      </Card>
      <Link href="/minijuegos/fantasy" className="text-sm text-acc">Ir a mi equipo</Link>
    </div>
  );
}

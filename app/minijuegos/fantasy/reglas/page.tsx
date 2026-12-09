import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";
import { PRESUPUESTO, millones } from "@/lib/fantasy/reglas";

export const metadata = { title: "Cómo se puntúa el Fantasy" };

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Cómo funciona el Fantasy</PageTitle>
      <Card>
        <div className="flex flex-col gap-3 text-sm">
          <p>Tenés {millones(PRESUPUESTO)} para armar un equipo de 17: 1 portero, 4 defensores, 4 mediocampistas y 2 delanteros titulares, más 6 en el banco.</p>
          <p><strong>La media (60 a 99)</strong> no es un dato oficial: la calcula Golero con cuántos partidos fue titular el jugador y el nivel de su club y su liga. Cuanto más alta, más caro.</p>
          <p><strong>Los puntos</strong> salen de los partidos reales y solo suman tus 11 titulares, desde el momento en que los compraste o los pusiste de titulares:</p>
          <ul className="list-disc pl-5">
            <li>Jugar de titular: 2. Entrar desde el banco: 1.</li>
            <li>Gol: 6 (portero y defensor), 5 (mediocampista), 4 (delantero). Asistencia: 3.</li>
            <li>Valla invicta de un titular: 4 (portero y defensor), 1 (mediocampista).</li>
            <li>Amarilla: −1. Roja: −3. Gol en contra: −2. Penal errado: −2.</li>
          </ul>
          <p>No se puede vender ni mover a un jugador mientras su equipo está jugando. Los puntos de un partido aparecen cuando la fuente informa las formaciones y los eventos.</p>
        </div>
      </Card>
      <Link href="/minijuegos/fantasy" className="text-sm text-acc">Ir a mi equipo</Link>
    </div>
  );
}

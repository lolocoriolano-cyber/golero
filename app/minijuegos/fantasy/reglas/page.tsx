import Link from "next/link";
import { Card, PageTitle } from "@/components/ui";

export const metadata = { title: "Reglas del Fantasy" };

export default function Page() {
  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Cómo funciona el Fantasy</PageTitle>
      <Card>
        <div className="flex flex-col gap-3 text-sm">
          <p>Primero elegís una de 5 formaciones (4-4-2, 4-3-3, 3-5-2, 4-5-1 o 5-3-2). Armás un equipo de 11 titulares y un DT. No hay dinero ni mercado: tocás un lugar vacío, se abren 5 jugadores al azar de ese puesto y elegís uno. Lo que elegís queda fijo hasta que juegues el torneo.</p>
          <p><strong>La media (60 a 99)</strong> de cada jugador la calcula Golero con el nivel de su club y su liga, cuántos partidos fue titular y, en los de campo, sus goles por partido. No es un dato oficial. Los jugadores que juegan en Europa llegan hasta 94 y los de Sudamérica y el resto hasta 82. Las 5 opciones mezclan jugadores de las dos zonas, de ligas distintas (si una opción te da química con alguien de tu equipo, se marca con 🔗) y los muy buenos salen con poca probabilidad. La de los DT también es una estimación de Golero.</p>
          <p><strong>La química</strong> de cada titular va de 0 a 3 y suma a su media; la del equipo es la suma de los 11 (hasta 33):</p>
          <ul className="list-disc pl-5">
            <li>Liga: 1 si es el único de su liga, 2 si hay dos titulares de su liga (él incluido) y 3 si hay tres o más.</li>
            <li>+1 por cada compañero de su mismo club (hasta +2).</li>
            <li>+1 si tu DT es de su misma liga o del país de su club.</li>
          </ul>
          <p><strong>La valoración final</strong> es el promedio de la media más la química de tus 11 titulares, con un pequeño aporte de tu DT. La química del equipo es el porcentaje de la máxima posible.</p>
          <p>Con el equipo completo podés jugar el torneo contra equipos históricos: cuesta 1 ficha y, si salís campeón, ganás 3. Al empezar el torneo tu equipo queda vacío: el próximo se arma de cero.</p>
        </div>
      </Card>
      <Link href="/minijuegos/fantasy" className="text-sm text-acc">Ir a mi equipo</Link>
    </div>
  );
}

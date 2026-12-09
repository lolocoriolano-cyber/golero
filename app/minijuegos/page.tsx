import Link from "next/link";
import { RankingLateral } from "@/components/juegos/RankingLateral";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { JUEGOS_OPCIONES } from "@/lib/juegos/opciones-reglas";
import { SEGUNDOS } from "@/lib/juegos/reglas";

export const metadata = { title: "Minijuegos" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const usuario = await usuarioActual();

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <PageTitle>Minijuegos</PageTitle>

        <Card title="Picadito ⚽ Nuevo" href="/minijuegos/picadito">
          <p className="text-sm text-mut">
            Fútbol en 2D: elegí tu club y jugale a la computadora 1 contra 1 o 2 contra 2, con patada cargada, turbo y poderes que aparecen en la cancha (velocidad, cañonazo, congelar al rival, muralla). Se juega con teclado o con el celular.
          </p>
          <p className="mt-3 text-sm text-mut">Gratis y sin gastar fichas. Se juega contra la compu u online contra otra persona, y tiene su ranking.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link href="/minijuegos/picadito" className="flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Contra la compu</Link>
            <Link href="/minijuegos/picadito/online" className="flex h-11 items-center justify-center rounded-[10px] border border-acc px-4 text-sm font-semibold text-acc">Online</Link>
          </div>
        </Card>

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

        <Card title="Fantasy Golero" href="/minijuegos/fantasy">
          <p className="text-sm text-mut">
            Elegí tu formación y tu equipo entre 5 jugadores al azar por puesto (los buenos salen poco), sumá química y jugá un torneo contra equipos históricos: cuesta 1 ficha y el campeón gana 3.
          </p>
          <p className="mt-3 text-sm text-mut">Gratis y sin gastar fichas. Tiene su ranking.</p>
          <Link href="/minijuegos/fantasy" className="mt-4 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
            Jugar
          </Link>
        </Card>
        <Card title="Carrera de futbolista" href="/minijuegos/carrera">
          <p className="text-sm text-mut">
            Elegí país, posición y dorsal. Empezás a los 16 en un club de la B, ganás ligas, copas, Balón de Oro y Bota o Guante de Oro, y desde 83 de valoración te convoca tu selección al Mundial. Te retirás a los 36.
          </p>
          <p className="mt-3 text-sm text-mut">Gratis y sin gastar fichas. Tiene su ranking.</p>
          <Link href="/minijuegos/carrera" className="mt-4 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
            Jugar
          </Link>
        </Card>

        {JUEGOS_OPCIONES.map((j) => (
          <Card key={j.id} title={j.nombre} href={`/minijuegos/${j.id}`}>
            <p className="text-sm text-mut">{j.resumen}</p>
            <p className="mt-3 text-sm text-mut">
              {j.segundos} segundos por pregunta · +{j.premio} / −{j.castigo} ELO · 1 ficha
            </p>
            <Link
              href={`/minijuegos/${j.id}`}
              className="mt-4 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg"
            >
              Jugar
            </Link>
          </Card>
        ))}

        <p className="text-sm text-mut">
          Las fichas son las mismas para todos los juegos. Cada juego tiene su propio ELO y su propio
          ranking; el de la derecha es el de «Adiviná el resultado».
        </p>
      </div>

      <div className="lg:sticky lg:top-4">
        <RankingLateral yo={usuario?.id ?? null} />
      </div>
    </div>
  );
}

import Link from "next/link";
import { RankingLateral } from "@/components/juegos/RankingLateral";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { JUEGOS_OPCIONES } from "@/lib/juegos/opciones-reglas";

export const metadata = { title: "Minijuegos" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const usuario = await usuarioActual();

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <PageTitle>Minijuegos</PageTitle>

        <Card title="Misiones" href="/misiones">
          <p className="text-sm text-mut">
            Acertá preguntas y ganá desafíos para juntar fichas extra. Se renuevan todos los días y todas las semanas.
          </p>
          <Link href="/misiones" className="mt-4 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
            Ver mis misiones
          </Link>
        </Card>

        <Card title="Desafío de escudos" href="/amigos">
          <p className="text-sm text-mut">
            Jugá en vivo contra un amigo: 10 escudos, 15 segundos cada uno, y gana quien más acierta escribiendo el nombre del equipo. No gasta fichas.
          </p>
          <Link href="/amigos" className="mt-4 flex h-11 items-center justify-center rounded-[10px] border border-line px-4 text-sm font-semibold hover:text-acc">
            Elegir un amigo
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
          ranking; el de la derecha es el de «¿Quién ganó?».
        </p>
      </div>

      <div className="lg:sticky lg:top-4">
        <RankingLateral yo={usuario?.id ?? null} />
      </div>
    </div>
  );
}

import Link from "next/link";
import { metadatos } from "@/lib/seo";
import { pais } from "@/lib/traducir";
import { RankingJugadores } from "@/components/Estadisticas";
import { Card, PageTitle } from "@/components/ui";
import { listCompetitions, topScorers } from "@/lib/queries";

export const metadata = metadatos({
  titulo: "Estadísticas de fútbol: goleadores, asistidores y tarjetas",
  descripcion: "Goleadores, asistidores, tarjetas y los mejores ataques y defensas de cada liga.",
  ruta: "/estadisticas",
});
export const revalidate = 600;

export default async function Page() {
  const [ligas, goleadores] = await Promise.all([listCompetitions(), topScorers(10)]);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Estadísticas</PageTitle>
      <p className="text-sm text-mut">Elegí una liga para ver sus goleadores, asistidores, tarjetas, y los mejores ataques y defensas.</p>

      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {ligas.map((l) => (
          <li key={l.slug}>
            <Link
              href={`/estadisticas/${l.slug}`}
              className="flex h-full flex-col rounded-[14px] border border-line bg-card px-4 py-3 hover:border-acc"
            >
              <span className="font-semibold">{l.name}</span>
              {l.countryName && <span className="text-xs text-mut">{pais(l.countryName)}</span>}
            </Link>
          </li>
        ))}
      </ul>

      <div className="grid gap-4 md:grid-cols-2">
        <RankingJugadores
          titulo="Goleadores de todas las ligas"
          filas={goleadores}
          unidad="goles"
          vacio="Los goleadores se calculan con los goles de cada partido, que se van cargando de a poco."
        />
        <Card title="Censo de hinchas" href="/censo">
          <p className="text-sm text-mut">
            ¿De qué equipo son los que usan Golero? Cada persona elige su club al crear la cuenta.
          </p>
          <Link href="/censo" className="mt-3 inline-block text-sm font-semibold text-acc hover:underline">
            Ver el censo
          </Link>
        </Card>
      </div>
    </div>
  );
}

import Link from "next/link";
import { metadatos } from "@/lib/seo";
import { Card, Escudo, NoData, PageTitle } from "@/components/ui";
import { listCompetitions, teamsOfCompetition } from "@/lib/queries";

export const metadata = metadatos({
  titulo: "Equipos de fútbol: planteles, resultados y títulos",
  descripcion: "Clubes y selecciones con su plantel, próximos partidos, resultados, estadio y palmarés.",
  ruta: "/equipos",
});
export const revalidate = 600;

export default async function Page() {
  const comps = await listCompetitions();
  const grupos = await Promise.all(
    comps.map(async (c) => ({ comp: c, equipos: await teamsOfCompetition(c.id) })),
  );
  const conEquipos = grupos.filter((g) => g.equipos.length > 0);
  const sinEquipos = grupos.filter((g) => g.equipos.length === 0);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Equipos por competición</PageTitle>

      {conEquipos.length === 0 && <Card><NoData /></Card>}

      {conEquipos.map(({ comp, equipos }) => (
        <Card key={comp.slug} title={`${comp.name} (${equipos.length})`} href={`/ligas/${comp.slug}`}>
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {equipos.map((e) => (
              <li key={e.id}>
                <Link href={`/equipos/${e.id}`} className="flex items-center gap-2 py-2 text-sm hover:text-acc">
                  <Escudo src={e.logoUrl} alt={e.name} size={22} />
                  <span className="truncate">{e.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      ))}

      {sinEquipos.length > 0 && (
        <Card title="Todavía sin equipos cargados">
          <p className="text-sm text-mut">
            {sinEquipos.map((g) => g.comp.name).join(", ")}. Aparecen cuando se carga su tabla de
            posiciones o sus primeros partidos.
          </p>
        </Card>
      )}
    </div>
  );
}

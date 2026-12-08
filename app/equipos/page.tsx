import Link from "next/link";
import { Card, Escudo, NoData, PageTitle } from "@/components/ui";
import { listTeams } from "@/lib/queries";

export const metadata = { title: "Equipos" };
export const revalidate = 600;

export default async function Page() {
  const equipos = await listTeams();

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Equipos</PageTitle>
      <p className="text-sm text-mut">
        Los equipos aparecen acá a medida que se cargan sus partidos y tablas.
      </p>
      {equipos.length === 0 ? (
        <Card><NoData /></Card>
      ) : (
        <Card>
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {equipos.map((e) => (
              <li key={e.id}>
                <Link href={`/equipos/${e.id}`} className="flex items-center gap-2 py-2 text-sm hover:text-acc">
                  <Escudo src={e.logoUrl} alt={e.name} size={20} />
                  <span className="truncate">{e.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

import Link from "next/link";
import { pais } from "@/lib/traducir";
import { Card, NoData, PageTitle } from "@/components/ui";
import { searchAll } from "@/lib/queries";

export const metadata = { title: "Buscar" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q ?? "").trim().slice(0, 60);
  const res = query ? await searchAll(query) : { competitions: [], teams: [] };
  const vacio = query && res.competitions.length === 0 && res.teams.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{query ? `Resultados para "${query}"` : "Buscar"}</PageTitle>
      {!query && <p className="text-sm text-mut">Escribí el nombre de un equipo, una liga o un país en el buscador de arriba.</p>}
      {vacio && <NoData>No se encontró nada con ese nombre entre los datos ya cargados.</NoData>}

      {res.competitions.length > 0 && (
        <Card title="Competiciones">
          <ul>
            {res.competitions.map((c) => (
              <li key={c.slug}>
                <Link href={`/ligas/${c.slug}`} className="block py-2 text-sm hover:text-acc">
                  {c.name} {c.countryName && <span className="text-mut">· {c.countryName}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {res.teams.length > 0 && (
        <Card title="Equipos">
          <ul>
            {res.teams.map((t) => (
              <li key={t.id} className="py-2 text-sm">
                {t.name} {t.countryName && <span className="text-mut">· {pais(t.countryName)}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-mut">Las páginas de equipo se suman en la etapa siguiente.</p>
        </Card>
      )}
    </div>
  );
}

import Link from "next/link";
import { pais, puesto } from "@/lib/traducir";
import { Card, Escudo, NoData, PageTitle } from "@/components/ui";
import { searchAll } from "@/lib/queries";

export const metadata = { title: "Buscar" };
export const dynamic = "force-dynamic";

const ATAJOS = [
  { href: "/ligas", texto: "Ligas y competiciones" },
  { href: "/equipos", texto: "Equipos" },
  { href: "/en-vivo", texto: "Partidos en vivo" },
  { href: "/estadisticas", texto: "Estadísticas" },
  { href: "/calendario", texto: "Calendario" },
];

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q ?? "").trim().slice(0, 60);
  const res = query ? await searchAll(query) : { competitions: [], teams: [], players: [] };
  const vacio = query && res.competitions.length === 0 && res.teams.length === 0 && res.players.length === 0;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>{query ? `Resultados para "${query}"` : "Buscar"}</PageTitle>
      {!query && <p className="text-sm text-mut">Escribí el nombre de un equipo, un jugador, una liga o un país en el buscador de arriba.</p>}
      {vacio && (
        <>
          <NoData>No se encontró nada con ese nombre entre los datos ya cargados. Probá con menos letras o revisá cómo está escrito.</NoData>
          <ul className="flex flex-wrap gap-2">
            {ATAJOS.map((a) => (
              <li key={a.href}>
                <Link href={a.href} className="flex h-10 items-center rounded-[10px] border border-line px-4 text-sm hover:text-acc">
                  {a.texto}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      {res.competitions.length > 0 && (
        <Card title="Competiciones">
          <ul>
            {res.competitions.map((c) => (
              <li key={c.slug}>
                <Link href={`/ligas/${c.slug}`} className="block py-2 text-sm hover:text-acc">
                  {c.name} {c.countryName && <span className="text-mut">· {pais(c.countryName)}</span>}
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
              <li key={t.id}>
                <Link href={`/equipos/${t.id}`} className="flex items-center gap-2 py-2 text-sm hover:text-acc">
                  <Escudo src={t.logoUrl} alt={t.name} size={22} />
                  <span className="truncate">{t.name}</span>
                  {t.countryName && <span className="text-mut">· {pais(t.countryName)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {res.players.length > 0 && (
        <Card title="Jugadores">
          <ul>
            {res.players.map((j) => (
              <li key={j.playerId}>
                <Link href={`/jugadores/${j.playerId}`} className="flex items-center gap-2 py-2 text-sm hover:text-acc">
                  <Escudo src={j.teamLogo} alt={j.teamName} size={22} />
                  <span className="truncate">{j.name}</span>
                  <span className="truncate text-mut">
                    · {[puesto(j.position), j.teamName].filter(Boolean).join(" · ")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

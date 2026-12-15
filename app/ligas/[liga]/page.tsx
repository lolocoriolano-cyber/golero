import { esDeEspn } from "@/lib/espn";
import { metadatos } from "@/lib/seo";
import { actualizarCampeonesRecientes } from "@/lib/campeones/recientes";
import { pais } from "@/lib/traducir";
import Link from "next/link";
import { ListaDeCampeones } from "@/components/Campeones";
import { campeonesDe, logoDeCompeticion, vincularEquipos } from "@/lib/campeones";
import { notFound } from "next/navigation";
import { competitions as semilla } from "@/lib/site";
import { CalendarioPorDia } from "@/components/Calendario";
import { CuadroView } from "@/components/Cuadro";
import { OpcionesLiga } from "@/components/OpcionesLiga";
import { TablasPorFase } from "@/components/TablasPorFase";
import { Card, Escudo, LogoCompeticion, MatchGroups, NoData, PageTitle, UpdatedAt } from "@/components/ui";
import { armarCuadro } from "@/lib/cuadro";
import { tieneZonas, zonaDe } from "@/lib/zonas";
import {
  competitionBySlug,
  finishedOfCompetition,
  listCompetitions,
  upcomingMatches,
  matchesWithRound,
  standingsOf,
  teamsOfCompetition,
} from "@/lib/queries";

export const revalidate = 120;

type Props = { params: Promise<{ liga: string }> };

/** Las cargadas desde la API más las que ya tienen lista de campeones. */
function conCampeones(todas: Array<{ slug: string }>) {
  const s = new Set(todas.map((c) => c.slug));
  for (const c of semilla) if (campeonesDe(c.slug)) s.add(c.slug);
  return s;
}

export async function generateMetadata({ params }: Props) {
  const { liga } = await params;
  const comp = await competitionBySlug(liga);
  const nombre = comp?.name ?? semilla.find((c) => c.slug === liga)?.name;
  if (!nombre) return { title: "Competición" };
  return metadatos({
    titulo: `${nombre}: tabla de posiciones, resultados, fixture y campeones`,
    descripcion: `${nombre} al día: tabla de posiciones, resultados, próximos partidos, cuadro de eliminación, equipos y la lista completa de campeones por año.`,
    ruta: `/ligas/${liga}`,
    imagen: comp?.logoUrl,
  });
}

export default async function Page({ params }: Props) {
  await actualizarCampeonesRecientes();
  const { liga } = await params;
  const comp = await competitionBySlug(liga);
  if (!comp) {
    // Todavía sin datos de la API, pero con su lista de campeones.
    const semillaComp = semilla.find((c) => c.slug === liga);
    const lista = campeonesDe(liga);
    if (!semillaComp) notFound();
    const vinculados = lista ? await vincularEquipos(lista.ediciones) : [];
    const todasSolo = await listCompetitions();
    return (
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3">
          {logoDeCompeticion(liga) && <LogoCompeticion src={logoDeCompeticion(liga)} size={36} />}
          <PageTitle>{semillaComp.name}</PageTitle>
        </div>
        <OpcionesLiga actual={liga} cargadas={conCampeones(todasSolo)} />
        {lista && (
          <Card title="Campeones">
            <ListaDeCampeones lista={lista} ediciones={vinculados} />
          </Card>
        )}
        <Card title="Partidos">
          <NoData>Los partidos aparecen cuando se carguen desde nuestro proveedor de datos.</NoData>
        </Card>
      </div>
    );
  }

  const [tabla, proximos, resultados, equipos, conRonda, todas] = await Promise.all([
    standingsOf(comp.id, comp.season),
    upcomingMatches(30, comp.id, 60),
    finishedOfCompetition(comp.id, 20),
    teamsOfCompetition(comp.id),
    matchesWithRound(comp.id, comp.season),
    listCompetitions(),
  ]);
  const cargadas = conCampeones(todas);
  const campeones = campeonesDe(comp.slug);
  const campeonesVinculados = campeones ? await vincularEquipos(campeones.ediciones) : [];

  // Colores de clasificación y descenso, calculados acá (en el servidor)
  // con el nombre completo de cada tabla.
  const porGrupo = new Map<string, number>();
  for (const r of tabla) porGrupo.set(r.groupName, (porGrupo.get(r.groupName) ?? 0) + 1);
  const tablaConZonas = tabla.map((r) => {
    const z = zonaDe(comp.slug, r.groupName, r.position, porGrupo.get(r.groupName) ?? 0);
    return z ? { ...r, zonaColor: z.color, zonaTexto: z.texto } : r;
  });
  const cuadro = armarCuadro(conRonda);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex items-center gap-3">
          {(comp.logoUrl || logoDeCompeticion(comp.slug)) && <LogoCompeticion src={comp.logoUrl || logoDeCompeticion(comp.slug)} size={36} />}
          <PageTitle>{comp.name}</PageTitle>
        </div>
        {comp.countryName && <p className="text-sm text-mut">{pais(comp.countryName)}</p>}
      </div>
      <OpcionesLiga actual={comp.slug} cargadas={cargadas} />
      <UpdatedAt at={comp.standingsSyncedAt} />
      {esDeEspn(comp.slug) && (
        <p className="-mt-2 text-xs text-mut">
          Los datos de esta liga vienen de ESPN, porque nuestro proveedor principal no la cubre. Pueden tardar
          un poco más en actualizarse que los del resto.
        </p>
      )}
      {cuadro && (
        <Card title="Cuadro">
          <CuadroView cuadro={cuadro} />
        </Card>
      )}
      {(tabla.length > 0 || !cuadro) && (
        <Card title="Tabla de posiciones">
          {tabla.length > 0 ? <TablasPorFase rows={tablaConZonas} /> : <NoData />}
          {tabla.length > 0 && tieneZonas(comp.slug) && (
            <p className="mt-3 text-xs text-mut">
              Según el reglamento de la temporada. Si un equipo ya clasificó por otra vía (copa nacional o campeón de otro
              torneo), su cupo pasa al siguiente de la tabla.
            </p>
          )}
        </Card>
      )}

      <Card title={equipos.length > 0 ? `Equipos (${equipos.length})` : "Equipos"}>
        {equipos.length === 0 ? (
          <NoData>Los equipos aparecen cuando se carga la tabla o los primeros partidos.</NoData>
        ) : (
          <ul className="grid gap-1 sm:grid-cols-2 lg:grid-cols-3">
            {equipos.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/equipos/${e.id}`}
                  className="flex items-center gap-2 py-2 text-sm hover:text-acc"
                >
                  <Escudo src={e.logoUrl} alt={e.name} size={22} />
                  <span className="truncate">{e.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Campeones">
        {campeones ? (
          <ListaDeCampeones lista={campeones} ediciones={campeonesVinculados} />
        ) : (
          <NoData>Todavía no tenemos la lista de campeones de esta competición.</NoData>
        )}
      </Card>
      <div className="mt-2 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Próximos partidos</h2>
        <Link href={`/calendario/${comp.slug}`} className="text-sm text-acc hover:underline">
          Fixture completo
        </Link>
      </div>
      <CalendarioPorDia rows={proximos} mostrarCompeticion={false} />

      <div className="mt-2 flex items-baseline justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Últimos resultados</h2>
        <Link href={`/resultados/${comp.slug}`} className="text-sm text-acc hover:underline">
          Todos los resultados
        </Link>
      </div>
      <MatchGroups rows={resultados} conFecha />
    </div>
  );
}

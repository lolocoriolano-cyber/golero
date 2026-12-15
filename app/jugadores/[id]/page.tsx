import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, desc } from "drizzle-orm";
import { Card, Escudo, NoData, PageTitle } from "@/components/ui";
import { LogoCopa } from "@/components/Campeones";
import { db } from "@/lib/db";
import { playerProfiles, teamPlayers } from "@/lib/db/schema";
import { logoDeCompeticion, nombreDeCompeticion } from "@/lib/campeones";
import { carrera, edad, fechaCorta, perfilDeJugador, titulosDelJugador, type TituloJugador } from "@/lib/jugadores/perfil";
import { listCompetitions } from "@/lib/queries";
import { resolverClubes, type ClubResuelto } from "@/lib/jugadores/clubes";
import { competitions as semilla, SITE_URL } from "@/lib/site";
import { DatosEstructurados } from "@/components/DatosEstructurados";
import { metadatos } from "@/lib/seo";
import { pais, puesto } from "@/lib/traducir";

export const revalidate = 3600;

type Props = { params: Promise<{ id: string }> };

async function nombreGuardado(id: number) {
  try {
    const f = await db
      .select({ name: teamPlayers.name, teamId: teamPlayers.teamId })
      .from(teamPlayers)
      .where(eq(teamPlayers.playerId, id))
      .orderBy(desc(teamPlayers.lastSeenAt))
      .limit(1);
    return f[0];
  } catch {
    return undefined;
  }
}

export async function generateMetadata({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isFinite(id)) return { title: "Jugador" };
  // Solo lo guardado en la base: los metadatos no deben gastar consultas de la API.
  const [g, ficha] = await Promise.all([
    nombreGuardado(id),
    db
      .select({ name: playerProfiles.name, club: playerProfiles.currentClub, birthDate: playerProfiles.birthDate, position: playerProfiles.position })
      .from(playerProfiles)
      .where(eq(playerProfiles.playerId, id))
      .limit(1)
      .then((f) => f[0])
      .catch(() => undefined),
  ]);
  const nombre = ficha?.name ?? g?.name;
  if (!nombre) return { title: "Jugador" };
  const anios = edad(ficha?.birthDate);
  const datos = [puesto(ficha?.position) ?? ficha?.position, ficha?.club ? `juega en ${ficha.club}` : null, anios !== null ? `${anios} años` : null].filter(Boolean).join(", ");
  return metadatos({
    titulo: `${nombre}: edad, club, carrera y títulos`,
    descripcion: `Perfil de ${nombre}${datos ? ` (${datos})` : ""}: lugar de nacimiento, edad, club actual, carrera año por año y todos sus títulos.`,
    ruta: `/jugadores/${id}`,
  });
}

const fecha = fechaCorta;

function Dato({ titulo, valor }: { titulo: string; valor?: string | null }) {
  return (
    <div>
      <dt className="text-xs text-mut">{titulo}</dt>
      <dd className="mt-0.5">{valor || "Sin datos"}</dd>
    </div>
  );
}

function Club({ nombre, equipos, categoria }: { nombre: string; equipos: Map<string, ClubResuelto>; categoria?: string | null }) {
  const e = equipos.get(nombre);
  return (
    <span className="flex min-w-0 items-center gap-2">
      <Escudo src={e?.logo ?? null} alt={nombre} size={22} />
      {e ? (
        <Link href={`/equipos/${e.id}`} className="truncate hover:text-acc">
          {e.nombre}
        </Link>
      ) : (
        <span className="truncate">{nombre}</span>
      )}
      {categoria && <span className="shrink-0 text-xs text-mut">({categoria.toLowerCase()})</span>}
    </span>
  );
}

export default async function Page({ params }: Props) {
  const id = Number((await params).id);
  if (!Number.isFinite(id)) notFound();
  const [perfil, guardado] = await Promise.all([perfilDeJugador(id), nombreGuardado(id)]);
  if (!perfil && !guardado) notFound();
  const nombre = perfil?.name ?? guardado?.name ?? "Jugador";

  if (!perfil) {
    return (
      <div className="flex flex-col gap-4">
        <PageTitle>{nombre}</PageTitle>
        <Card>
          <NoData>Todavía no pudimos cargar la ficha de este jugador. Probá de nuevo en un rato.</NoData>
        </Card>
      </div>
    );
  }

  const etapas = carrera(perfil);
  const titulos = await titulosDelJugador(perfil);
  // Escudos: los clubes de la carrera se buscan por su nombre sin «U19»/«II»
  // (el juvenil y la reserva llevan el escudo del club).
  const resueltos = await resolverClubes([...etapas.map((e) => e.base), ...titulos.map((t) => t.club), perfil.currentClub ?? ""]);
  const equipos = new Map(resueltos);
  for (const e of etapas) {
    const r = resueltos.get(e.base);
    if (r) equipos.set(e.club, r);
  }
  const logosBase = new Map((await listCompetitions()).map((c) => [c.slug, c.logoUrl]));
  const porCompeticion = new Map<string, TituloJugador[]>();
  for (const t of titulos) porCompeticion.set(t.slug, [...(porCompeticion.get(t.slug) ?? []), t]);
  const conPagina = new Set(semilla.map((c) => c.slug));
  const anios = edad(perfil.birthDate);

  const datosJugador = {
    "@type": "Person",
    name: perfil.fullName ?? nombre,
    alternateName: perfil.fullName && perfil.fullName !== nombre ? nombre : undefined,
    url: `${SITE_URL}/jugadores/${id}`,
    jobTitle: "Futbolista",
    ...(perfil.birthDate && /^\d{4}-\d{2}-\d{2}$/.test(perfil.birthDate) ? { birthDate: perfil.birthDate } : {}),
    ...(perfil.birthPlace ? { birthPlace: perfil.birthPlace } : {}),
    ...(perfil.currentClub ? { memberOf: { "@type": "SportsTeam", name: perfil.currentClub } } : {}),
    ...(perfil.qid ? { sameAs: [`https://www.wikidata.org/wiki/${perfil.qid}`] } : {}),
  };

  return (
    <div className="flex flex-col gap-4">
      <DatosEstructurados datos={datosJugador} />
      <div className="flex items-center gap-4">
        {perfil.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={perfil.photo} alt={nombre} width={72} height={72} className="h-[72px] w-[72px] rounded-full border border-line object-cover" />
        ) : null}
        <div className="min-w-0">
          <PageTitle>{nombre}</PageTitle>
          <p className="text-sm text-mut">
            {[puesto(perfil.position) ?? perfil.position, perfil.currentClub, anios !== null ? `${anios} años` : null].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      {perfil.description && (
        <Card title="Sobre el jugador">
          <p className="text-sm leading-relaxed">{perfil.description}</p>
          <p className="mt-3 text-xs text-mut">
            Fuente:{" "}
            <a href={perfil.wikiUrl ?? "#"} target="_blank" rel="noopener noreferrer" className="hover:text-acc">
              Wikipedia
            </a>{" "}
            · Texto bajo licencia{" "}
            <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es" target="_blank" rel="noopener noreferrer" className="hover:text-acc">
              CC BY-SA 4.0
            </a>
          </p>
        </Card>
      )}

      <Card title="Datos personales">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          <Dato titulo="Nombre completo" valor={perfil.fullName} />
          <Dato titulo="Nacimiento" valor={fecha(perfil.birthDate)} />
          <Dato titulo="Edad" valor={anios !== null ? `${anios} años` : null} />
          <Dato titulo="Lugar de nacimiento" valor={perfil.birthPlace} />
          <Dato titulo="Nacionalidad" valor={perfil.citizenship?.split(/,\s*/).map((x) => pais(x) ?? x).join(", ")} />
          <Dato titulo="Puesto" valor={puesto(perfil.position) ?? perfil.position} />
          <Dato titulo="Altura" valor={perfil.height} />
          <Dato titulo="Pie hábil" valor={perfil.foot === "right" ? "Derecho" : perfil.foot === "left" ? "Izquierdo" : perfil.foot === "both" ? "Ambos" : perfil.foot} />
        </dl>
      </Card>

      <Card title="Dónde juega">
        {perfil.currentClub ? (
          <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
            <Club nombre={perfil.currentClub} equipos={equipos} />
            <span className="text-mut">
              {[perfil.joinedAt ? `Desde ${fecha(perfil.joinedAt)}` : null, perfil.contractExpiry ? `contrato hasta ${fecha(perfil.contractExpiry)}` : null]
                .filter(Boolean)
                .join(" · ")}
            </span>
          </div>
        ) : (
          <NoData>Sin club actual informado.</NoData>
        )}
      </Card>

      <Card title="Carrera">
        {etapas.length === 0 ? (
          <NoData>La API todavía no tiene su historial de clubes.</NoData>
        ) : (
          <ul>
            {etapas.map((e, i) => (
              <li key={`${e.club}-${i}`} className="flex items-center justify-between gap-3 border-b border-line py-2 text-sm last:border-0">
                <Club nombre={e.club} equipos={equipos} categoria={e.categoria} />
                <span className="shrink-0 text-right text-mut tabular-nums">
                  {e.desde ?? "…"}–{e.hasta ?? "hoy"}
                  {e.tipo ? ` · ${e.tipo}` : ""}
                  {e.partidos ? ` · ${e.partidos} PJ` : ""}
                  {e.goles ? ` · ${e.goles} goles` : ""}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={titulos.length ? `Títulos (${titulos.length})` : "Títulos"}>
        {titulos.length === 0 ? (
          <NoData>No encontramos títulos en las competiciones que tenemos registradas.</NoData>
        ) : (
          <ul>
            {[...porCompeticion.entries()]
              .sort((a, b) => b[1].length - a[1].length)
              .map(([slug, ts]) => {
                const nombreComp = nombreDeCompeticion(slug);
                return (
                  <li key={slug} className="border-b border-line py-2 last:border-0">
                    <div className="flex items-center justify-between gap-3 text-sm">
                      <span className="flex min-w-0 items-center gap-2">
                        <LogoCopa src={logoDeCompeticion(slug, logosBase)} alt={nombreComp} />
                        {conPagina.has(slug) ? (
                          <Link href={`/ligas/${slug}`} className="font-medium hover:text-acc">
                            {nombreComp}
                          </Link>
                        ) : (
                          <span className="font-medium">{nombreComp}</span>
                        )}
                      </span>
                      <span className="font-display text-lg font-bold tabular-nums text-acc">{ts.length}</span>
                    </div>
                    <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-mut">
                      {ts
                        .slice()
                        .sort((a, b) => a.edicion.a - b.edicion.a)
                        .map((t) => (
                          <li key={`${t.edicion.t}-${t.club}`} className="flex items-center gap-1">
                            <Escudo src={equipos.get(t.club)?.logo ?? null} alt={t.club} size={14} />
                            {t.edicion.t}
                          </li>
                        ))}
                    </ul>
                  </li>
                );
              })}
          </ul>
        )}
        <p className="mt-3 text-xs text-mut">
          Cuentan las temporadas en que jugó al menos un partido de esa competición con el equipo que salió campeón, según
          las estadísticas de Highlightly y las listas de campeones de Golero. Puede faltar algún título si la API no tiene
          sus partidos de esa temporada.
        </p>
      </Card>

      <p className="text-xs text-mut">Datos del jugador: Highlightly. Se actualizan una vez por semana.</p>
    </div>
  );
}

import { paisDelClub } from "@/lib/pais-club";
import { SITE_URL } from "@/lib/site";
import { metadatos } from "@/lib/seo";
import { DatosEstructurados } from "@/components/DatosEstructurados";
import { actualizarCampeonesRecientes } from "@/lib/campeones/recientes";
import Link from "next/link";
import { ListaDeTitulos } from "@/components/Campeones";
import { logoDeCompeticion, titulosDe } from "@/lib/campeones";
import { pais, ronda } from "@/lib/traducir";
import { notFound } from "next/navigation";
import { Card, Escudo, MatchGroups, NoData, PageTitle } from "@/components/ui";
import { confederacionDe, esSeleccion, hinchasDe, listCompetitions, teamById, teamWiki, teamFinished, teamUpcoming, teamScorers, teamSquad, teamStandings, teamVenue, type JugadorPlantel } from "@/lib/queries";

export const revalidate = 300;

type Props = { params: Promise<{ equipo: string }> };

export async function generateMetadata({ params }: Props) {
  const { equipo } = await params;
  const id = Number(equipo);
  const t = Number.isFinite(id) ? await teamById(id) : undefined;
  if (!t) return { title: "Equipo" };
  return metadatos({
    titulo: `${t.name}: plantel, resultados, próximos partidos y títulos`,
    descripcion: `Todo sobre ${t.name}: próximos partidos, últimos resultados, posición en sus torneos, plantel, goleadores, estadio y palmarés con todos sus títulos.`,
    ruta: `/equipos/${t.id}`,
    imagen: t.logoUrl,
  });
}

export default async function Page({ params }: Props) {
  await actualizarCampeonesRecientes();
  const { equipo } = await params;
  const id = Number(equipo);
  if (!Number.isFinite(id)) notFound();

  const t = await teamById(id);
  if (!t) notFound();

  const [proximos, resultados, posiciones, estadio, plantel, goleadores, hinchas] = await Promise.all([
    teamUpcoming(id),
    teamFinished(id),
    teamStandings(id),
    teamVenue(id),
    teamSquad(id),
    teamScorers(id),
    hinchasDe(id),
  ]);
  const wiki = await teamWiki(id);
  // Para los clubes, el país de su liga nacional: la API pone «World» a muchos.
  const seleccion = await esSeleccion(id, t.kind);
  const esClub = !seleccion;
  // Selección: su país es su nombre (la API a veces pone el de la sede de un partido).
  const paisMostrado = seleccion ? t.name : ((await paisDelClub(id)) ?? estadio?.country ?? t.countryName);
  const confederacion = seleccion ? await confederacionDe(id) : null;
  const titulos = titulosDe({ qid: wiki?.qid, pais: esClub ? null : t.name });
  const logosBase = new Map((await listCompetitions()).map((c) => [c.slug, c.logoUrl]));
  const logosTitulos = Object.fromEntries(titulos.map((x) => [x.slug, logoDeCompeticion(x.slug, logosBase)]));

  const datosEquipo = {
    "@type": "SportsTeam",
    name: t.name,
    sport: "Soccer",
    url: `${SITE_URL}/equipos/${t.id}`,
    ...(t.logoUrl ? { logo: t.logoUrl } : {}),
    ...(estadio?.name ? { location: { "@type": "StadiumOrArena", name: estadio.name } } : {}),
    ...(wiki?.qid ? { sameAs: [`https://www.wikidata.org/wiki/${wiki.qid}`] } : {}),
  };

  return (
    <div className="flex flex-col gap-4">
      <DatosEstructurados datos={datosEquipo} />
      <div className="flex items-center gap-3">
        <Escudo src={t.logoUrl} alt={t.name} size={44} />
        <div>
          <PageTitle>{t.name}</PageTitle>
          <p className="text-sm text-mut">
            {[pais(paisMostrado), seleccion ? "Selección" : t.kind === "club" ? "Club" : null].filter(Boolean).join(" · ") || "Sin datos de origen"}
          </p>
        </div>
      </div>

      {wiki?.description && (
        <Card title={esClub ? "Sobre el club" : "Sobre el equipo"}>
          <p className="text-sm leading-relaxed">{wiki.description}</p>
          <p className="mt-3 text-xs text-mut">
            Fuente:{" "}
            <a href={wiki.wikiUrl ?? "#"} target="_blank" rel="noopener noreferrer" className="hover:text-acc">
              Wikipedia
            </a>{" "}
            · Texto bajo licencia{" "}
            <a
              href="https://creativecommons.org/licenses/by-sa/4.0/deed.es"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-acc"
            >
              CC BY-SA 4.0
            </a>
          </p>
        </Card>
      )}

      {seleccion ? (
        <Card title="Información">
          <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
            <Dato titulo="País" valor={pais(paisMostrado)} />
            <Dato titulo="Confederación" valor={confederacion} />
            <Dato titulo="Títulos" valor={String(titulos.reduce((n, x) => n + x.ediciones.length, 0))} />
            <Dato titulo="Hinchas en Golero" valor={String(hinchas)} href="/censo" />
          </dl>
        </Card>
      ) : (
      <Card title="Información del club">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-4">
          <Dato titulo="País" valor={pais(paisMostrado)} />
          <Dato titulo="Ciudad" valor={estadio?.city} />
          {/* Sin el dato de Highlightly, el estadio que da Wikidata. */}
          <Dato titulo="Estadio" valor={estadio?.name ?? wiki?.venueName} />
          <Dato titulo="Capacidad" valor={estadio?.capacity ? `${miles.format(estadio.capacity)} personas` : null} />
          <Dato titulo="Fundación" valor={fechaWiki(wiki?.founded)} />
          {wiki?.venueOpened && (
            <Dato
              titulo={`Inauguración${estadio && wiki.venueName && wiki.venueName !== estadio.name ? ` (${wiki.venueName})` : " del estadio"}`}
              valor={fechaWiki(wiki.venueOpened)}
            />
          )}
          <Dato titulo="Hinchas en Golero" valor={String(hinchas)} href="/censo" />
        </dl>
        {wiki?.qid && (
          <p className="mt-3 text-xs text-mut">
            {estadio ? "Fundación e inauguración" : "Fundación, estadio e inauguración"}:{" "}
            <a href={`https://www.wikidata.org/wiki/${wiki.qid}`} target="_blank" rel="noopener noreferrer" className="hover:text-acc">
              Wikidata
            </a>
            {estadio ? ". Estadio, ciudad y capacidad: Highlightly." : "."}
          </p>
        )}
        {!estadio && !wiki?.venueName && (
          <p className="mt-3 text-xs text-mut">El estadio aparece cuando se carga el detalle de su último partido de local.</p>
        )}
      </Card>
      )}

      {titulos.length > 0 && (
        <Card title="Títulos">
          <ListaDeTitulos titulos={titulos} logos={logosTitulos} />
        </Card>
      )}

      <Card title="Posición en sus competiciones">
        {posiciones.length === 0 ? (
          <NoData>La tabla de su competición todavía no está cargada.</NoData>
        ) : (
          <ul className="flex flex-col gap-3">
            {posiciones.map((p) => (
              <li key={`${p.competitionSlug}-${p.groupName}`} className="text-sm">
                <Link href={`/ligas/${p.competitionSlug}`} className="font-semibold hover:text-acc">
                  {p.competitionName}
                </Link>
                {p.groupName && <span className="text-mut"> · {ronda(p.groupName)}</span>}
                <div className="mt-1 text-mut">
                  Puesto {p.position} · {p.points} puntos en {p.played} partidos · {p.wins}G {p.draws}E {p.losses}P ·
                  goles {p.goalsFor}:{p.goalsAgainst} (diferencia {p.goalsFor - p.goalsAgainst >= 0 ? "+" : ""}
                  {p.goalsFor - p.goalsAgainst})
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title={plantel.length > 0 ? `Plantel (${plantel.length})` : "Plantel"}>
        {plantel.length === 0 ? (
          <NoData>El plantel se arma con las formaciones de sus partidos y se va cargando solo.</NoData>
        ) : (
          <Plantel jugadores={plantel} />
        )}
      </Card>

      {goleadores.length > 0 && (
        <Card title={esClub ? "Goleadores del club" : "Goleadores"}>
          <ol className="flex flex-col">
            {goleadores.map((g, i) => (
              <li key={g.playerName} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                <span className="truncate">
                  <span className="mr-2 text-mut tabular-nums">{i + 1}</span>
                  {g.playerName}
                </span>
                <span className="font-semibold tabular-nums">{g.goles}</span>
              </li>
            ))}
          </ol>
        </Card>
      )}

      <h2 className="mt-2 font-display text-lg font-bold">Próximos partidos</h2>
      {proximos.length > 0 ? <MatchGroups rows={proximos} conFecha /> : <Card><NoData>No tiene partidos programados por ahora.</NoData></Card>}

      <h2 className="mt-2 font-display text-lg font-bold">Últimos resultados</h2>
      <MatchGroups rows={resultados} conFecha />
    </div>
  );
}

const miles = new Intl.NumberFormat("es-AR");

function Dato({ titulo, valor, href }: { titulo: string; valor: string | null | undefined; href?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-mut">{titulo}</dt>
      <dd className="truncate font-medium">
        {valor ? (
          href ? (
            <Link href={href} className="hover:text-acc">
              {valor}
            </Link>
          ) : (
            valor
          )
        ) : (
          <span className="text-mut">Sin datos</span>
        )}
      </dd>
    </div>
  );
}

const POSICIONES: Array<{ clave: string; nombre: string }> = [
  { clave: "goalkeeper", nombre: "Arqueros" },
  { clave: "defender", nombre: "Defensores" },
  { clave: "midfielder", nombre: "Mediocampistas" },
  { clave: "forward", nombre: "Delanteros" },
];

/** El plantel por puesto, como lo informa la API en las formaciones. */
function Plantel({ jugadores }: { jugadores: JugadorPlantel[] }) {
  const grupos = POSICIONES.map((p) => ({
    ...p,
    lista: jugadores
      .filter((j) => (j.position ?? "").toLowerCase().startsWith(p.clave))
      .sort((a, b) => (a.number ?? 99) - (b.number ?? 99)),
  }));
  const otros = jugadores.filter((j) => !POSICIONES.some((p) => (j.position ?? "").toLowerCase().startsWith(p.clave)));
  if (otros.length) grupos.push({ clave: "otros", nombre: "Sin puesto informado", lista: otros });

  return (
    <div className="grid gap-5 sm:grid-cols-2">
      {grupos
        .filter((g) => g.lista.length > 0)
        .map((g) => (
          <div key={g.clave}>
            <h3 className="mb-1 text-sm font-semibold">{g.nombre}</h3>
            <ul>
              {g.lista.map((j) => (
                <li key={j.playerId} className="flex items-center justify-between gap-2 border-b border-line py-1.5 text-sm last:border-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="w-6 shrink-0 text-right text-mut tabular-nums">{j.number ?? ""}</span>
                    <Link href={`/jugadores/${j.playerId}`} className="truncate hover:text-acc">{j.name}</Link>
                  </span>
                  <span className="shrink-0 text-xs text-mut" title="Partidos como titular / convocado">
                    {j.titularidades} tit. · {j.convocatorias} conv.
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      <p className="text-xs text-mut sm:col-span-2">
        Jugadores que estuvieron en las formaciones del club (titulares o suplentes) en los últimos 120 días.
      </p>
    </div>
  );
}

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

/** "1901-05-25" → "25 de mayo de 1901"; "1901-05" → "mayo de 1901"; "1901" → "1901". */
function fechaWiki(valor: string | null | undefined): string | null {
  if (!valor) return null;
  const [a, m, d] = valor.split("-");
  if (d) return `${Number(d)} de ${MESES[Number(m) - 1]} de ${a}`;
  if (m) return `${MESES[Number(m) - 1]} de ${a}`;
  return a;
}

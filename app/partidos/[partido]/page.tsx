import { AutoRefrescar } from "@/components/AutoRefrescar";
import { SITE_URL } from "@/lib/site";
import { fechaLarga, metadatos } from "@/lib/seo";
import { DatosEstructurados } from "@/components/DatosEstructurados";
import { textoMinuto } from "@/lib/minuto";
import Link from "next/link";
import { estado as traducirEstado, ronda } from "@/lib/traducir";
import { notFound } from "next/navigation";
import { Card, Escudo, NoData, UpdatedAt } from "@/components/ui";
import { apellidosTitulares, Cancha, entraYSale, Suplentes, type EventoPartido } from "@/components/Cancha";
import { PrediccionPartido } from "@/components/PrediccionPartido";
import { EstadisticasPartido, Historial } from "@/components/Partido";
import { eventsOfMatch, historialEntre, lineupsOfMatch, matchById, statsOfMatch } from "@/lib/queries";

export const revalidate = 15;

type Props = { params: Promise<{ partido: string }> };

export async function generateMetadata({ params }: Props) {
  const { partido } = await params;
  const id = Number(partido);
  const m = Number.isFinite(id) ? await matchById(id) : undefined;
  if (!m) return { title: "Partido" };
  const vs = `${m.homeName} vs ${m.awayName}`;
  const cuando = fechaLarga(m.kickoffAt);
  const fase = m.round ? ` (${ronda(m.round)})` : "";
  if (m.status === "finished" && m.homeGoals !== null && m.awayGoals !== null) {
    const pen = m.penalties ? `, ${m.penalties} por penales` : "";
    return metadatos({
      titulo: `${vs} ${m.homeGoals}-${m.awayGoals}: resultado, goles y estadísticas`,
      descripcion: `${m.homeName} ${m.homeGoals} - ${m.awayGoals} ${m.awayName}${pen}, por ${m.competitionName}${fase}. Goles, formaciones, estadísticas e historial del partido del ${cuando}.`,
      ruta: `/partidos/${m.id}`,
    });
  }
  if (m.status === "live") {
    return metadatos({
      titulo: `${vs} en vivo: resultado minuto a minuto`,
      descripcion: `Seguí ${vs} en vivo por ${m.competitionName}${fase}: resultado, goles, formaciones y estadísticas al instante.`,
      ruta: `/partidos/${m.id}`,
    });
  }
  return metadatos({
    titulo: `${vs}: día, hora y formaciones`,
    descripcion: `${vs} juegan el ${cuando} (hora de Argentina) por ${m.competitionName}${fase}. Formaciones, historial entre ambos y predicción.`,
    ruta: `/partidos/${m.id}`,
  });
}

const ETIQUETAS: Record<string, string> = {
  goal: "Gol",
  "own goal": "Gol en contra",
  penalty: "Penal",
  "missed penalty": "Penal errado",
  "yellow card": "Tarjeta amarilla",
  "red card": "Tarjeta roja",
  substitution: "Cambio",
};

export default async function Page({ params }: Props) {
  const { partido } = await params;
  const id = Number(partido);
  if (!Number.isFinite(id)) notFound();

  const m = await matchById(id);
  if (!m) notFound();

  const [eventos, formaciones, stats, historial] = await Promise.all([
    eventsOfMatch(id),
    lineupsOfMatch(id),
    statsOfMatch(id),
    historialEntre(m.homeTeamId, m.awayTeamId, id),
  ]);
  const statsLocal = stats.get(m.homeTeamId) ?? [];
  const statsVisitante = stats.get(m.awayTeamId) ?? [];
  const fLocal = formaciones.find((f) => f.teamId === m.homeTeamId);
  const fVisitante = formaciones.find((f) => f.teamId === m.awayTeamId);
  const titulares = apellidosTitulares(fLocal, fVisitante);
  const ogAlRival = enContraParaElRival(eventos, m.homeTeamId, m.awayTeamId, m.homeGoals, m.awayGoals);
  const golesLocal = goleadores(eventos, m.homeTeamId, m.awayTeamId, ogAlRival);
  const golesVisitante = goleadores(eventos, m.awayTeamId, m.homeTeamId, ogAlRival);
  const estado =
    m.status === "live"
      ? m.clock
        ? `En juego, ${m.clock}'`
        : (traducirEstado(m.statusText) ?? "En juego")
      : m.status === "finished"
        ? "Finalizado"
        : m.status === "scheduled"
          ? "Por jugarse"
          : (traducirEstado(m.statusText) ?? "Sin dato");

  const datosPartido = {
    "@type": "SportsEvent",
    name: `${m.homeName} vs ${m.awayName}`,
    sport: "Soccer",
    startDate: new Date(m.kickoffAt).toISOString(),
    url: `${SITE_URL}/partidos/${m.id}`,
    eventStatus:
      m.status === "scheduled" ? "https://schema.org/EventScheduled" : m.status === "postponed" ? "https://schema.org/EventPostponed" : "https://schema.org/EventScheduled",
    superEvent: { "@type": "SportsEvent", name: m.competitionName, url: `${SITE_URL}/ligas/${m.competitionSlug}` },
    homeTeam: { "@type": "SportsTeam", name: m.homeName, url: `${SITE_URL}/equipos/${m.homeTeamId}`, ...(m.homeLogo ? { logo: m.homeLogo } : {}) },
    awayTeam: { "@type": "SportsTeam", name: m.awayName, url: `${SITE_URL}/equipos/${m.awayTeamId}`, ...(m.awayLogo ? { logo: m.awayLogo } : {}) },
    competitor: [
      { "@type": "SportsTeam", name: m.homeName },
      { "@type": "SportsTeam", name: m.awayName },
    ],
  };

  return (
    <div className="flex flex-col gap-4">
      <DatosEstructurados datos={datosPartido} />
      <AutoRefrescar segundos={30} activo={m.status === "live"} />
      <Link href={`/ligas/${m.competitionSlug}`} className="text-sm text-mut hover:text-acc">
        {m.competitionName}
      </Link>

      <Card>
        <div className="flex items-center justify-between gap-4">
          <Link href={`/equipos/${m.homeTeamId}`} className="flex min-w-0 flex-1 flex-col items-center gap-2 hover:text-acc">
            <Escudo src={m.homeLogo} alt={m.homeName} size={48} />
            <span className="text-center text-sm font-semibold">{m.homeName}</span>
          </Link>
          <div className="flex shrink-0 flex-col items-center gap-1">
            <div className="font-display text-3xl font-bold tabular-nums">
              {m.homeGoals ?? "–"} : {m.awayGoals ?? "–"}
            </div>
            <span className="text-xs text-mut">{estado}</span>
            {m.penalties && <span className="text-xs text-mut">Penales: {m.penalties}</span>}
          </div>
          <Link href={`/equipos/${m.awayTeamId}`} className="flex min-w-0 flex-1 flex-col items-center gap-2 hover:text-acc">
            <Escudo src={m.awayLogo} alt={m.awayName} size={48} />
            <span className="text-center text-sm font-semibold">{m.awayName}</span>
          </Link>
        </div>
        {(golesLocal.length > 0 || golesVisitante.length > 0) && (
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-line pt-3 text-xs">
            <ListaGoles goles={golesLocal} alinear="right" />
            <ListaGoles goles={golesVisitante} alinear="left" />
          </div>
        )}
        {m.round && <p className="mt-3 text-center text-xs text-mut">{ronda(m.round)}</p>}
      </Card>

      <PrediccionPartido
        partidoId={m.id}
        local={m.homeName}
        visitante={m.awayName}
        finalizado={m.status === "finished"}
        resultado={m.homeGoals !== null && m.awayGoals !== null ? `${m.homeGoals}-${m.awayGoals}` : null}
      />

      {m.status !== "scheduled" && (
        <Card title="Estadísticas">
          {statsLocal.length > 0 || statsVisitante.length > 0 ? (
            <div className="flex flex-col gap-3">
              <div className="flex justify-between text-xs font-semibold">
                <span className="flex items-center gap-1.5">
                  <span className="h-2 w-2 rounded-full bg-acc" aria-hidden="true" />
                  {m.homeName}
                </span>
                <span className="flex items-center gap-1.5">
                  {m.awayName}
                  <span className="h-2 w-2 rounded-full bg-[#38bdf8]" aria-hidden="true" />
                </span>
              </div>
              <EstadisticasPartido local={statsLocal} visitante={statsVisitante} />
            </div>
          ) : (
            <NoData>Las estadísticas de este partido todavía no se trajeron de la fuente.</NoData>
          )}
        </Card>
      )}

      <Card title="Formaciones">
        {fLocal && fVisitante ? (
          <div className="flex flex-col gap-5">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">
                {m.awayName}
                {fVisitante.formation && <span className="ml-2 font-normal text-mut">{fVisitante.formation}</span>}
              </span>
              <span className="text-xs text-mut">arriba</span>
            </div>
            <Cancha local={fLocal} visitante={fVisitante} eventos={eventos as EventoPartido[]} />
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold">
                {m.homeName}
                {fLocal.formation && <span className="ml-2 font-normal text-mut">{fLocal.formation}</span>}
              </span>
              <span className="text-xs text-mut">abajo</span>
            </div>
            <div className="grid gap-5 border-t border-line pt-4 sm:grid-cols-2">
              <Suplentes f={fLocal} eventos={eventos as EventoPartido[]} titulo={`Suplentes de ${m.homeName}`} />
              <Suplentes f={fVisitante} eventos={eventos as EventoPartido[]} titulo={`Suplentes de ${m.awayName}`} />
            </div>
            <p className="text-xs text-mut">
              Cada jugador se ve con su número: la fuente de datos no tiene fotos de los jugadores.
            </p>
          </div>
        ) : (
          <NoData>
            {m.status === "scheduled"
              ? "Las formaciones se publican alrededor de una hora antes del partido."
              : "Las formaciones de este partido todavía no se trajeron de la fuente."}
          </NoData>
        )}
      </Card>

      <Card title="Incidencias">
        {eventos.length === 0 ? (
          <NoData>
            Los goles, las tarjetas y los cambios de este partido todavía no se trajeron de la fuente.
          </NoData>
        ) : (
          <ol className="flex flex-col">
            {eventos.map((e, i) => {
              if (e.kind === "substitution") {
                const c = entraYSale(e, titulares);
                return (
                  <li key={i} className="flex gap-3 border-b border-line py-2 text-sm last:border-0">
                    <span className="w-10 shrink-0 text-mut tabular-nums">{textoMinuto(e.minute)}</span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="font-medium">Cambio</span>
                      {c.entra && (
                        <span className="text-[color:var(--entra,#22c55e)]">
                          <span aria-hidden="true">▲ </span>Entra {c.entra}
                        </span>
                      )}
                      {c.sale && (
                        <span className="text-[color:var(--sale,#ef4444)]">
                          <span aria-hidden="true">▼ </span>Sale {c.sale}
                        </span>
                      )}
                    </span>
                  </li>
                );
              }
              return (
                <li key={i} className="flex gap-3 border-b border-line py-2 text-sm last:border-0">
                  <span className="w-10 shrink-0 text-mut tabular-nums">{textoMinuto(e.minute)}</span>
                  <span className="min-w-0">
                    <span className="font-medium">{ETIQUETAS[e.kind.toLowerCase()] ?? e.kind}</span>
                    {e.playerName && <span> · {e.playerName}</span>}
                    {e.assistName && <span className="text-mut"> (asistencia: {e.assistName})</span>}
                    {e.detail && <span className="text-mut"> · {e.detail}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <Card title="Historial entre ambos">
        {historial.length > 0 ? (
          <Historial partidos={historial} localId={m.homeTeamId} localNombre={m.homeName} visitanteNombre={m.awayName} />
        ) : (
          <NoData>Todavía no hay partidos anteriores entre estos equipos cargados.</NoData>
        )}
      </Card>

      <UpdatedAt at={m.fetchedAt} />
    </div>
  );
}

type Gol = { jugador: string; minutos: string[] };

type Ev = { kind: string; playerName: string | null; minute: number | null; teamId: number | null };

/**
 * ¿Con qué equipo anota la API un gol en contra: el del jugador que lo hizo
 * (y entonces suma para el rival) o el que se beneficia? No está
 * documentado, así que se decide con el marcador: se queda con la lectura
 * que cierra con el resultado. Si las dos cierran o ninguna, se asume la
 * primera, que es la más común.
 */
function enContraParaElRival(eventos: Ev[], local: number, visitante: number, gl: number | null, gv: number | null): boolean {
  if (gl === null || gv === null || !eventos.some((e) => e.kind === "own goal")) return true;
  const contar = (alRival: boolean) => {
    let l = 0;
    let v = 0;
    for (const e of eventos) {
      if (e.kind === "goal" || e.kind === "penalty") {
        if (e.teamId === local) l++;
        else if (e.teamId === visitante) v++;
      } else if (e.kind === "own goal") {
        const paraLocal = alRival ? e.teamId === visitante : e.teamId === local;
        if (paraLocal) l++;
        else v++;
      }
    }
    return l === gl && v === gv;
  };
  const a = contar(true);
  const b = contar(false);
  return a || !b;
}

/** Goleadores de un equipo, agrupados: «Correa 23', 67' (p)». */
function goleadores(eventos: Ev[], equipo: number, rival: number, ogAlRival: boolean): Gol[] {
  const porJugador = new Map<string, string[]>();
  for (const e of eventos) {
    if (!e.playerName) continue;
    const aFavor =
      ((e.kind === "goal" || e.kind === "penalty") && e.teamId === equipo) ||
      (e.kind === "own goal" && e.teamId === (ogAlRival ? rival : equipo));
    if (!aFavor) continue;
    const marca = e.kind === "penalty" ? " (p)" : e.kind === "own goal" ? " (e/c)" : "";
    const minuto = e.minute !== null ? `${textoMinuto(e.minute)}${marca}` : marca.trim() || "–";
    porJugador.set(e.playerName, [...(porJugador.get(e.playerName) ?? []), minuto]);
  }
  return [...porJugador.entries()].map(([jugador, minutos]) => ({ jugador, minutos }));
}

function ListaGoles({ goles, alinear }: { goles: Gol[]; alinear: "left" | "right" }) {
  return (
    <ul className={`flex flex-col gap-1 ${alinear === "right" ? "text-right" : "text-left"}`}>
      {goles.map((g) => (
        <li key={g.jugador}>
          <span className="font-medium">⚽ {g.jugador}</span> <span className="text-mut">{g.minutos.join(", ")}</span>
        </li>
      ))}
    </ul>
  );
}

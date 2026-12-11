/**
 * Ligas que Highlightly no tiene, tomadas de los datos públicos de ESPN (los
 * que usa su propio sitio). Hoy solo la Primera B Metropolitana.
 *
 * Es un servicio sin clave ni costo, pero no oficial: ESPN no lo ofrece a
 * terceros, no lo documenta y lo puede cambiar sin aviso. Por eso todo acá es
 * a prueba de fallas: si ESPN no responde o cambia el formato, no se borra ni
 * se inventa nada, la página sigue mostrando lo último que se guardó con su
 * fecha de actualización, y el error queda anotado en sync_runs (tarea «espn»).
 *
 * No gasta consultas de Highlightly. Lo que viene de ESPN (liga, partidos y
 * equipos nuevos) se guarda con el id de ESPN en negativo, para no chocar con
 * los de Highlightly, que son todos positivos; las tareas de Highlightly
 * saltean los ids negativos (ver lib/sync.ts).
 */
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { competitions, matches, standings, syncRuns, teams } from "@/lib/db/schema";
import { competitions as semilla } from "@/lib/site";

/** Id en nuestra base de algo que viene de ESPN: el suyo, en negativo. */
const deEspn = (id: number) => -Math.abs(id);

const BASE = "https://site.api.espn.com/apis";
const UA = "GoleroBot/1.0 (https://golero.net)";
/** Cada cuánto se consulta ESPN: los partidos de la B se juegan pocos días por semana. */
const CADA_MS = 60 * 60 * 1000;
/** Días viejos del calendario que se completan por vuelta (la temporada tiene unos 120). */
const DIAS_VIEJOS_POR_VUELTA = 20;

async function pedir(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: { "user-agent": UA, accept: "application/json" },
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`ESPN respondió ${res.status} en ${url}`);
  return res.json();
}

type EspnEquipo = { id?: string; displayName?: string; logo?: string; logos?: Array<{ href?: string }> };
type EspnStat = { name?: string; value?: number };
type EspnEntrada = { team?: EspnEquipo; stats?: EspnStat[] };
type EspnTablas = {
  children?: Array<{ name?: string; standings?: { season?: number; entries?: EspnEntrada[] } }>;
};
type EspnCompetidor = { homeAway?: string; score?: string; team?: EspnEquipo };
type EspnPartido = {
  id?: string;
  date?: string;
  status?: { type?: { state?: string; name?: string; description?: string; completed?: boolean }; displayClock?: string };
  competitions?: Array<{ competitors?: EspnCompetidor[]; notes?: Array<{ headline?: string }> }>;
};
type EspnTablero = {
  leagues?: Array<{ id?: string; season?: { year?: number }; calendar?: unknown[]; logos?: Array<{ href?: string }> }>;
  events?: EspnPartido[];
};

const entero = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : Number.NaN;
  return Number.isFinite(n) ? Math.trunc(n) : null;
};

/** Sin tildes, minúsculas y sin palabras que cambian de una fuente a otra. */
function clave(nombre: string): string {
  const relleno = new Set(["de", "del", "la", "el", "los", "las", "y", "club", "ca", "cd", "ac", "fc", "atletico", "deportivo", "sportivo", "social"]);
  return nombre
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((p) => p && !relleno.has(p))
    .sort()
    .join(" ");
}

/**
 * Para no tener dos páginas del mismo club (el Arsenal de Sarandí de la Copa
 * Argentina, que viene de Highlightly, y el de la B Metro, de ESPN), cada
 * equipo de ESPN se busca entre los clubes argentinos que ya tenemos. Se usa
 * ese id solo si el nombre coincide palabra por palabra y con uno solo; si
 * no, el equipo queda con su id de ESPN.
 */
async function equiposArgentinos(): Promise<Map<string, number[]>> {
  const filas = await db.execute(sql`
    SELECT DISTINCT t.id, t.name FROM teams t
    WHERE t.id > 0 AND (
      t.id IN (SELECT s.team_id FROM standings s JOIN competitions c ON c.id = s.competition_id WHERE c.country_name = 'Argentina')
      OR t.id IN (SELECT m.home_team_id FROM matches m JOIN competitions c ON c.id = m.competition_id WHERE c.country_name = 'Argentina')
      OR t.id IN (SELECT m.away_team_id FROM matches m JOIN competitions c ON c.id = m.competition_id WHERE c.country_name = 'Argentina')
    )`);
  const mapa = new Map<string, number[]>();
  for (const f of (filas as unknown as Array<Array<{ id: number; name: string }>>)[0] ?? []) {
    const k = clave(f.name);
    if (!k) continue;
    mapa.set(k, [...(mapa.get(k) ?? []), Number(f.id)]);
  }
  return mapa;
}

function idEquipo(t: EspnEquipo, conocidos: Map<string, number[]>): number | null {
  const espn = entero(t.id);
  if (espn === null) return null;
  const iguales = conocidos.get(clave(t.displayName ?? ""));
  return iguales && iguales.length === 1 ? iguales[0] : deEspn(espn);
}

function estadoDe(p: EspnPartido): "scheduled" | "live" | "finished" | "postponed" | "unknown" {
  const tipo = p.status?.type;
  if (/postpon|cancel|suspend|abandon|delay/i.test(tipo?.name ?? "")) return "postponed";
  if (tipo?.completed || tipo?.state === "post") return "finished";
  if (tipo?.state === "in") return "live";
  if (tipo?.state === "pre") return "scheduled";
  return "unknown";
}

/** «2026-11-29T08:00Z» -> «20261129». */
const diaEspn = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10).replaceAll("-", "") : null);

async function sincronizarLiga(slug: string, liga: string, prioridad: number, nombre: string) {
  const ahora = new Date();
  const conocidos = await equiposArgentinos();

  // 1) Tabla de posiciones y datos de la liga. Si ESPN no responde alguno de los
  // dos, se sigue con lo que haya: la competición tiene que quedar creada igual.
  let tablas: EspnTablas = {} as EspnTablas;
  try {
    tablas = (await pedir(`${BASE}/v2/sports/soccer/${liga}/standings`)) as EspnTablas;
  } catch (e) {
    console.error("[espn:tabla]", e instanceof Error ? e.message : e);
  }
  const hoy = ahora.toISOString().slice(0, 10).replaceAll("-", "");
  let tablero: EspnTablero = {} as EspnTablero;
  try {
    tablero = (await pedir(`${BASE}/site/v2/sports/soccer/${liga}/scoreboard?dates=${hoy}`)) as EspnTablero;
  } catch (e) {
    console.error("[espn:tablero]", e instanceof Error ? e.message : e);
  }
  const datosLiga = tablero.leagues?.[0];
  // El id: el que ya tiene la competición en la base, el de ESPN o, si no vino, uno fijo por liga.
  const yaEsta = (await db.select({ id: competitions.id }).from(competitions).where(eq(competitions.slug, slug)).limit(1))[0];
  const idLiga = entero(datosLiga?.id) ?? entero((tablas as { id?: unknown }).id);
  const competitionId = yaEsta?.id ?? (idLiga !== null ? deEspn(idLiga) : deEspn(990000 + (entero(liga.split(".")[1]) ?? 0)));
  const temporada = entero(datosLiga?.season?.year) ?? entero(tablas.children?.[0]?.standings?.season) ?? ahora.getUTCFullYear();

  await db
    .insert(competitions)
    .values({
      id: competitionId,
      slug,
      name: nombre,
      countryName: "Argentina",
      countryCode: "AR",
      logoUrl: datosLiga?.logos?.[0]?.href?.slice(0, 400) ?? null,
      season: temporada,
      priority: prioridad,
    })
    .onDuplicateKeyUpdate({
      set: { name: sql`VALUES(name)`, logoUrl: sql`COALESCE(VALUES(logo_url), logo_url)`, season: sql`VALUES(season)`, priority: sql`VALUES(priority)` },
    });

  const equipos = new Map<number, { id: number; name: string; logoUrl: string | null; kind: string; countryName: string }>();
  const anotar = (t: EspnEquipo | undefined) => {
    if (!t) return null;
    const id = idEquipo(t, conocidos);
    if (id === null) return null;
    // A los que ya teníamos de Highlightly no se les cambia nombre ni escudo.
    if (id < 0) {
      equipos.set(id, {
        id,
        name: (t.displayName ?? `Equipo ${id}`).slice(0, 120),
        logoUrl: (t.logo ?? t.logos?.[0]?.href ?? null)?.slice(0, 400) ?? null,
        kind: "club",
        countryName: "Argentina",
      });
    }
    return id;
  };

  const filasTabla: Array<typeof standings.$inferInsert> = [];
  for (const grupo of tablas.children ?? []) {
    const nombreGrupo = (tablas.children?.length ?? 0) > 1 ? (grupo.name ?? "").slice(0, 80) : "";
    for (const [i, e] of (grupo.standings?.entries ?? []).entries()) {
      const teamId = anotar(e.team);
      if (teamId === null) continue;
      const s = (n: string) => entero(e.stats?.find((x) => x.name === n)?.value) ?? 0;
      filasTabla.push({
        competitionId,
        season: temporada,
        groupName: nombreGrupo,
        teamId,
        position: s("rank") || i + 1,
        points: s("points"),
        played: s("gamesPlayed"),
        wins: s("wins"),
        draws: s("ties"),
        losses: s("losses"),
        goalsFor: s("pointsFor"),
        goalsAgainst: s("pointsAgainst"),
        fetchedAt: ahora,
      });
    }
  }

  // 2) Partidos: los días del calendario cercanos a hoy siempre, y de los
  // viejos, los que todavía no tenemos (de a DIAS_VIEJOS_POR_VUELTA).
  const calendario = (datosLiga?.calendar ?? []).map(diaEspn).filter((d): d is string => d !== null);
  const yaGuardados = await db
    .selectDistinct({ dia: sql<string>`DATE_FORMAT(${matches.kickoffAt}, '%Y%m%d')` })
    .from(matches)
    .where(and(eq(matches.competitionId, competitionId), eq(matches.status, "finished")));
  const tenemos = new Set(yaGuardados.map((f) => f.dia));
  const cerca = (d: string) => {
    const t = Date.UTC(Number(d.slice(0, 4)), Number(d.slice(4, 6)) - 1, Number(d.slice(6, 8)));
    return Math.abs(t - ahora.getTime()) <= 4 * 24 * 60 * 60 * 1000;
  };
  const dias = [
    ...calendario.filter(cerca),
    ...calendario.filter((d) => !cerca(d) && d < hoy && !tenemos.has(d)).slice(-DIAS_VIEJOS_POR_VUELTA),
    // Fixture próximo que todavía no esté.
    ...calendario.filter((d) => !cerca(d) && d > hoy && !tenemos.has(d)).slice(0, 3),
  ];

  const filasPartidos: Array<typeof matches.$inferInsert> = [];
  for (const d of [...new Set(dias)]) {
    const t = d === hoy ? tablero : ((await pedir(`${BASE}/site/v2/sports/soccer/${liga}/scoreboard?dates=${d}`)) as EspnTablero);
    for (const p of t.events ?? []) {
      const id = entero(p.id);
      const inicio = p.date ? new Date(p.date) : null;
      const lados = p.competitions?.[0]?.competitors ?? [];
      const local = lados.find((c) => c.homeAway === "home");
      const visita = lados.find((c) => c.homeAway === "away");
      if (id === null || !inicio || Number.isNaN(inicio.getTime()) || !local || !visita) continue;
      const home = anotar(local.team);
      const away = anotar(visita.team);
      if (home === null || away === null) continue;
      const estado = estadoDe(p);
      const conGoles = estado === "finished" || estado === "live";
      filasPartidos.push({
        id: deEspn(id),
        competitionId,
        season: temporada,
        round: p.competitions?.[0]?.notes?.[0]?.headline?.slice(0, 120) ?? null,
        kickoffAt: inicio,
        homeTeamId: home,
        awayTeamId: away,
        status: estado,
        statusText: p.status?.type?.description?.slice(0, 80) ?? null,
        clock: estado === "live" ? entero(p.status?.displayClock?.replace(/'.*/, "")) : null,
        homeGoals: conGoles ? entero(local.score) : null,
        awayGoals: conGoles ? entero(visita.score) : null,
        penalties: null,
        fetchedAt: ahora,
      });
    }
  }

  // 3) Guardar. La tabla se reemplaza solo si ESPN trajo filas: una respuesta
  // vacía no borra la que ya estaba.
  if (equipos.size > 0) {
    await db
      .insert(teams)
      .values([...equipos.values()])
      .onDuplicateKeyUpdate({ set: { name: sql`VALUES(name)`, logoUrl: sql`COALESCE(VALUES(logo_url), logo_url)` } });
  }
  if (filasTabla.length > 0) {
    await db.delete(standings).where(and(eq(standings.competitionId, competitionId), eq(standings.season, temporada)));
    await db.insert(standings).values(filasTabla);
  }
  if (filasPartidos.length > 0) {
    await db
      .insert(matches)
      .values(filasPartidos)
      .onDuplicateKeyUpdate({
        set: {
          kickoffAt: sql`VALUES(kickoff_at)`,
          homeTeamId: sql`VALUES(home_team_id)`,
          awayTeamId: sql`VALUES(away_team_id)`,
          status: sql`VALUES(status)`,
          statusText: sql`VALUES(status_text)`,
          clock: sql`VALUES(clock)`,
          homeGoals: sql`VALUES(home_goals)`,
          awayGoals: sql`VALUES(away_goals)`,
          round: sql`VALUES(round)`,
          fetchedAt: sql`VALUES(fetched_at)`,
        },
      });
  }
  await db
    .update(competitions)
    .set({
      ...(filasTabla.length > 0 ? { standingsSyncedAt: ahora } : {}),
      ...(filasPartidos.length > 0 ? { matchesSyncedAt: ahora } : {}),
    })
    .where(eq(competitions.id, competitionId));

  return { liga: slug, tabla: filasTabla.length, partidos: filasPartidos.length, dias: dias.length };
}

/**
 * Actualiza las ligas de ESPN, a lo sumo una vez por hora. La llama el cron
 * en cada vuelta; si no pasó la hora, no hace nada.
 */
export async function sincronizarEspn(forzar = false) {
  const ligas = semilla
    .map((c, i) => ({ c, i }))
    .filter(({ c }) => c.fuente === "espn" && c.espnLiga);
  if (ligas.length === 0) return null;

  const ultima = await db
    .select({ startedAt: syncRuns.startedAt })
    .from(syncRuns)
    .where(eq(syncRuns.task, "espn"))
    .orderBy(desc(syncRuns.startedAt))
    .limit(1);
  if (!forzar && ultima[0] && Date.now() - new Date(ultima[0].startedAt).getTime() < CADA_MS) return null;

  const inicio = new Date();
  const resultados: unknown[] = [];
  let ok = true;
  for (const { c, i } of ligas) {
    try {
      resultados.push(await sincronizarLiga(c.slug, c.espnLiga as string, i, c.name));
    } catch (e) {
      ok = false;
      resultados.push({ liga: c.slug, error: e instanceof Error ? e.message : String(e) });
    }
  }
  await db.insert(syncRuns).values({
    task: "espn",
    startedAt: inicio,
    finishedAt: new Date(),
    ok,
    requests: 0,
    message: JSON.stringify(resultados).slice(0, 2000),
  });
  return resultados;
}

/** Slugs de las ligas que vienen de ESPN, para mostrar la fuente en su página. */
export function esDeEspn(slug: string): boolean {
  return semilla.some((c) => c.slug === slug && c.fuente === "espn");
}

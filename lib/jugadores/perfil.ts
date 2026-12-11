/**
 * Perfil de cada jugador: lo que da la API (/players/{id} y
 * /players/{id}/statistics) guardado en player_profiles, más los títulos que
 * ganó, calculados con las listas de campeones de Golero.
 *
 * Un título cuenta cuando el jugador jugó al menos un partido de esa
 * competición en esa temporada con el equipo que salió campeón. Por eso solo
 * aparecen las competiciones y temporadas que la API tiene en sus estadísticas.
 */
import { eq, inArray } from "drizzle-orm";
import { apiGet } from "@/lib/api/client";
import { db } from "@/lib/db";
import { playerProfiles, teams, teamWikidata } from "@/lib/db/schema";
import { listasDeCampeones } from "@/lib/campeones";
import type { Edicion } from "@/lib/campeones/tipos";
import { competitions as semilla } from "@/lib/site";

const VIGENCIA_MS = 7 * 24 * 60 * 60 * 1000;

type Transfer = { from?: string; to?: string; season?: string; transferDate?: string; type?: string; fee?: string };
type PorCompeticion = { club?: string; type?: string; league?: string; season?: string; goals?: number; assists?: number; gamesPlayed?: number };
type PorClub = { club?: string; goals?: number; assists?: number; gamesPlayed?: number };

export type Perfil = typeof playerProfiles.$inferSelect;

const txt = (v: unknown, n: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, n) : null);
const primero = <T>(x: unknown): T | undefined => (Array.isArray(x) ? (x[0] as T) : (x as T | undefined));

/** La ficha guardada; si no está o tiene más de siete días, la pide a la API. */
export async function perfilDeJugador(playerId: number): Promise<Perfil | undefined> {
  let guardado: Perfil | undefined;
  try {
    guardado = (await db.select().from(playerProfiles).where(eq(playerProfiles.playerId, playerId)).limit(1))[0];
  } catch (e) {
    console.error("[jugador:leer]", e instanceof Error ? e.message : e);
    return undefined;
  }
  if (guardado && Date.now() - guardado.fetchedAt.getTime() < VIGENCIA_MS) return guardado;
  try {
    const [resumen, estadisticas] = await Promise.all([
      apiGet(`players/${playerId}`),
      apiGet(`players/${playerId}/statistics`).catch(() => undefined),
    ]);
    const r = primero<Record<string, unknown>>(resumen) ?? {};
    const prof = (r.profile ?? {}) as Record<string, unknown>;
    const pos = (prof.position ?? {}) as Record<string, unknown>;
    const club = (prof.club ?? {}) as Record<string, unknown>;
    const est = primero<Record<string, unknown>>(estadisticas) ?? {};
    const fila = {
      playerId,
      name: txt(r.name, 120),
      fullName: txt(prof.fullName ?? r.fullName, 160),
      photo: txt(r.logo, 400),
      birthDate: txt(prof.birthDate, 20),
      birthPlace: txt(prof.birthPlace, 160),
      citizenship: txt(prof.citizenship, 160),
      position: txt(pos.main, 60),
      height: txt(prof.height, 20),
      foot: txt(prof.foot, 20),
      currentClub: txt(club.current, 120),
      joinedAt: txt(club.joinedAt, 20),
      contractExpiry: txt(club.contractExpiry, 20),
      transfers: JSON.stringify(Array.isArray(r.transfers) ? r.transfers : []),
      perCompetition: JSON.stringify(Array.isArray(est.perCompetition) ? est.perCompetition : []),
      perClub: JSON.stringify(Array.isArray(est.perClub) ? est.perClub : []),
      fetchedAt: new Date(),
      error: null,
    };
    await db.insert(playerProfiles).values(fila).onDuplicateKeyUpdate({ set: fila });
    return fila;
  } catch (e) {
    console.error("[jugador:api]", e instanceof Error ? e.message : e);
    return guardado; // mejor la ficha vieja que nada
  }
}

const leer = <T>(s: string | null): T[] => {
  try {
    const v = JSON.parse(s ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
};

const normal = (s?: string | null) =>
  (s ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/\b(fc|cf|ca|club|atletico|de|sc|ac)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/** Edad cumplida hoy, con fecha «YYYY-MM-DD». */
export function edad(fecha?: string | null): number | null {
  const m = fecha?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return null;
  const hoy = new Date();
  let a = hoy.getUTCFullYear() - Number(m[1]);
  if (hoy.getUTCMonth() + 1 < Number(m[2]) || (hoy.getUTCMonth() + 1 === Number(m[2]) && hoy.getUTCDate() < Number(m[3]))) a--;
  return a;
}

export type EtapaCarrera = { club: string; desde: string | null; hasta: string | null; tipo: string | null; partidos?: number; goles?: number };

/** La carrera, armada con las transferencias en orden: cada club desde que llegó hasta que se fue. */
export function carrera(p: Perfil): EtapaCarrera[] {
  const tr = leer<Transfer>(p.transfers)
    .filter((t) => t.to && t.transferDate)
    .sort((a, b) => (a.transferDate ?? "").localeCompare(b.transferDate ?? ""));
  const porClub = new Map(leer<PorClub>(p.perClub).map((c) => [normal(c.club), c]));
  const etapas: EtapaCarrera[] = [];
  if (tr[0]?.from && !/without club|retired|career break/i.test(tr[0].from)) {
    etapas.push({ club: tr[0].from, desde: null, hasta: tr[0].transferDate!.slice(0, 4), tipo: null });
  }
  tr.forEach((t, i) => {
    if (/without club|retired|career break/i.test(t.to ?? "")) return;
    const sig = tr[i + 1];
    etapas.push({
      club: t.to!,
      desde: t.transferDate!.slice(0, 4),
      hasta: sig ? sig.transferDate!.slice(0, 4) : null,
      tipo: /loan/i.test(t.type ?? "") && !/end of loan/i.test(t.type ?? "") ? "Préstamo" : null,
    });
  });
  for (const e of etapas) {
    const s = porClub.get(normal(e.club));
    if (s) {
      e.partidos = s.gamesPlayed;
      e.goles = s.goals;
    }
  }
  return etapas.reverse();
}

/** Nombres con que la API puede llamar a cada competición que tiene lista de campeones. */
const NOMBRES_API: Record<string, string[]> = {
  "recopa-sudamericana": ["CONMEBOL Recopa", "Recopa Sudamericana"],
  "supercopa-uefa": ["UEFA Super Cup"],
  "mundial-de-clubes": ["FIFA Club World Cup", "Club World Cup"],
  "conference-league": ["UEFA Europa Conference League", "UEFA Conference League"],
  "nations-league": ["UEFA Nations League"],
  "copa-de-la-liga-profesional": ["Copa de la Liga Profesional"],
  "supercopa-argentina": ["Supercopa Argentina"],
  "trofeo-de-campeones": ["Trofeo de Campeones"],
  "supercopa-internacional": ["Supercopa Internacional"],
  "supercopa-espana": ["Supercopa de Espana", "Super Cup Spain"],
  "supercopa-italia": ["Supercoppa Italiana", "Super Cup Italy"],
  "supercopa-alemania": ["DFL Supercup", "Super Cup Germany"],
  "community-shield": ["Community Shield", "FA Community Shield"],
  "supercopa-francia": ["Trophee des Champions"],
  "supercopa-portugal": ["Supertaca Candido de Oliveira", "Super Cup Portugal"],
  "supercopa-paises-bajos": ["Johan Cruijff Schaal", "Johan Cruyff Shield"],
};

function nombresDe(slug: string): string[] {
  const c = semilla.find((x) => x.slug === slug);
  return [c?.apiQuery, c?.name, ...(c?.alias ?? []), ...(NOMBRES_API[slug] ?? [])].filter((x): x is string => Boolean(x)).map(normal);
}

export type TituloJugador = { slug: string; edicion: Edicion; club: string };

/** Años de una temporada de la API: «2023/2024» → 2024; «2024» → 2024 (y 2025 para las que cruzan el año). */
function aniosDe(season?: string): number[] {
  if (!season) return [];
  const m = season.match(/(\d{2,4})\s*[/-]\s*(\d{2,4})/);
  if (m) {
    let y = Number(m[2]);
    if (y < 100) y += 2000;
    return [y];
  }
  const y = Number(season.match(/\d{4}/)?.[0]);
  return y ? [y, y + 1] : [];
}

/** Títulos: temporadas en que jugó para el equipo que salió campeón de esa competición. */
export async function titulosDelJugador(p: Perfil): Promise<TituloJugador[]> {
  const stats = leer<PorCompeticion>(p.perCompetition).filter((s) => (s.gamesPlayed ?? 0) > 0 && s.league && s.club);
  if (stats.length === 0) return [];
  const listas = listasDeCampeones();
  // Club de la API → id de Wikidata, por los equipos que Golero ya tiene.
  const nombresClub = [...new Set(stats.map((s) => s.club!))];
  const qidDe = new Map<string, string>();
  try {
    const filas = await db
      .select({ name: teams.name, qid: teamWikidata.qid })
      .from(teams)
      .innerJoin(teamWikidata, eq(teamWikidata.teamId, teams.id))
      .where(inArray(teams.name, nombresClub));
    for (const f of filas) if (f.qid) qidDe.set(f.name, f.qid);
  } catch {
    /* sin vínculo se compara por nombre */
  }
  const nombresPorSlug = new Map(Object.keys(listas).map((slug) => [slug, nombresDe(slug)]));
  const vistos = new Set<string>();
  const out: TituloJugador[] = [];
  for (const s of stats) {
    const liga = normal(s.league);
    const anios = aniosDe(s.season);
    const qid = qidDe.get(s.club!);
    const club = normal(s.club);
    for (const [slug, lista] of Object.entries(listas)) {
      const nombres = nombresPorSlug.get(slug)!;
      if (!nombres.some((n) => n === liga || (n.length >= 12 && liga.includes(n)))) continue;
      for (const e of lista.ediciones) {
        if (!anios.includes(e.a)) continue;
        // Si la temporada de la API cruza el año, solo sirve el segundo año para listas por temporada («2023-24»).
        if (!/\//.test(s.season ?? "") && e.a !== anios[0] && !e.t.includes("-")) continue;
        const mismo = (qid && e.q === qid) || normal(e.c) === club || (e.p && normal(e.p) === club);
        if (!mismo) continue;
        const k = `${slug}|${e.t}|${e.c}`;
        if (vistos.has(k)) continue;
        vistos.add(k);
        out.push({ slug, edicion: e, club: s.club! });
      }
    }
  }
  return out.sort((a, b) => b.edicion.a - a.edicion.a);
}

/** Base de datos de «Carrera de futbolista»: el pool de clubes, la carrera en curso y el ranking. */
import { eq, sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { careerResults, careerRuns } from "@/lib/db/schema";
import { nombreSirve } from "@/lib/duelos/reglas";
import { carreraNueva, firmar, quedarse, jugarMomento, opcionesPendientes, FUERZA_LIGA, fuerzaClub, PAIS_DE_LIGA, paisDe, puntosCarrera, totalTrofeos, type Carrera, type ClubBase, type Perfil, type Zona } from "./reglas";

const ZONA_EU = new Set(["premier-league", "laliga", "serie-a", "bundesliga", "ligue-1", "champions-league", "europa-league"]);
const zonaDe = (slug: string): Zona => {
  if (ZONA_EU.has(slug)) return "EU";
  if (slug === "mls") return "OT";
  const pais = PAIS_DE_LIGA[slug];
  if (pais && paisDe(pais).conf === "UEFA") return "EU";
  return "SA";
};

export const MIN_CLUBES = 24;

/** Clubes reales de las ligas que tenemos con tabla, con su fuerza según liga y puesto. */
export async function poolDeClubes(): Promise<ClubBase[]> {
  const slugs = Object.keys(FUERZA_LIGA);
  const filas = (await db.execute(sql`
    SELECT c.slug AS slug, c.name AS liga, s.team_id AS id, t.name AS nombre, t.logo_url AS escudo,
           s.position AS puesto, s.group_name AS grupo, s.season AS season
    FROM standings s
      JOIN competitions c ON c.id = s.competition_id
      JOIN teams t ON t.id = s.team_id
    WHERE s.season = (SELECT MAX(s2.season) FROM standings s2 WHERE s2.competition_id = s.competition_id)
  `)) as unknown as Array<Array<{ slug: string; liga: string; id: number; nombre: string; escudo: string | null; puesto: number; grupo: string; season: number }>>;
  const lista = (filas[0] ?? []).filter((f) => slugs.includes(f.slug) && nombreSirve(f.nombre));

  // Tamaño de cada tabla (liga + grupo), para el puesto relativo.
  const tam = new Map<string, number>();
  for (const f of lista) tam.set(`${f.slug}|${f.grupo}`, (tam.get(`${f.slug}|${f.grupo}`) ?? 0) + 1);

  // País de cada club: el de su liga local (los torneos de varios países no cuentan).
  const paisDeClub = new Map<number, string>();
  for (const f of lista) if (PAIS_DE_LIGA[f.slug]) paisDeClub.set(f.id, PAIS_DE_LIGA[f.slug]);

  const vistos = new Map<number, ClubBase>();
  for (const f of lista) {
    const n = tam.get(`${f.slug}|${f.grupo}`) ?? 1;
    const rel = n > 1 ? (f.puesto - 1) / (n - 1) : 0.5;
    const club: ClubBase = { id: f.id, pais: paisDeClub.get(f.id) ?? "", nombre: f.nombre, escudo: f.escudo, liga: f.liga, slug: f.slug, zona: zonaDe(f.slug), q: Math.round((1 - rel) * 100) / 100, fuerza: fuerzaClub(f.slug, rel) };
    const previo = vistos.get(f.id);
    if (!previo || club.fuerza > previo.fuerza) vistos.set(f.id, club);
  }
  return [...vistos.values()];
}

export async function carreraActual(userId: number): Promise<Carrera | null> {
  const [r] = await db.select().from(careerRuns).where(eq(careerRuns.userId, userId));
  if (!r) return null;
  try {
    const c = JSON.parse(r.state) as Carrera;
    // Las carreras de antes de que existieran el país y la posición no se pueden seguir.
    return c.perfil ? c : null;
  } catch {
    return null;
  }
}

async function guardar(userId: number, c: Carrera, registrada: boolean) {
  const ahora = new Date();
  const state = JSON.stringify(c);
  await db
    .insert(careerRuns)
    .values({ userId, state, recorded: registrada, updatedAt: ahora })
    .onDuplicateKeyUpdate({ set: { state, recorded: registrada, updatedAt: ahora } });
}

export async function empezarCarrera(userId: number, perfil: Perfil): Promise<{ ok: true; carrera: Carrera } | { ok: false; error: string }> {
  const pool = await poolDeClubes();
  if (pool.length < MIN_CLUBES) return { ok: false, error: "Todavía no hay suficientes clubes cargados para armar la carrera. Probá más tarde." };
  const c = carreraNueva(perfil, pool, Math.random);
  if (!c.ofertas || c.ofertas.length < 2) return { ok: false, error: "No se pudieron armar ofertas de clubes." };
  await guardar(userId, c, false);
  return { ok: true, carrera: c };
}

export async function firmarOferta(userId: number, indice: number): Promise<{ ok: true; carrera: Carrera } | { ok: false; error: string }> {
  const c = await carreraActual(userId);
  if (!c || c.terminada || !c.ofertas) return { ok: false, error: "No hay una oferta para elegir." };
  const oferta = c.ofertas[indice];
  if (!oferta) return { ok: false, error: "Esa oferta no existe." };

  const pool = await poolDeClubes();
  const sig = firmar(c, oferta, pool, Math.random);
  if (!sig.terminada && !sig.pendiente && (!sig.ofertas || sig.ofertas.length === 0)) return { ok: false, error: "No se pudieron armar nuevas ofertas." };
  await registrar(userId, sig);
  return { ok: true, carrera: sig };
}

/** Te quedás en tu club al terminar el contrato (si tu rendimiento lo permite). */
export async function quedarseEnClub(userId: number): Promise<{ ok: true; carrera: Carrera } | { ok: false; error: string }> {
  const c = await carreraActual(userId);
  if (!c || c.terminada || !c.ofertas || !c.clubActual) return { ok: false, error: "No hay un club en el que quedarte." };
  if (!c.renovacion?.puede) return { ok: false, error: c.renovacion?.motivo ?? "Tu club no te renueva: tenés que elegir otro." };
  const pool = await poolDeClubes();
  const sig = quedarse(c, pool, Math.random);
  if (!sig.terminada && !sig.pendiente && (!sig.ofertas || sig.ofertas.length === 0)) return { ok: false, error: "No se pudieron armar nuevas ofertas." };
  await registrar(userId, sig);
  return { ok: true, carrera: sig };
}

/** Tu jugada en la final en curso (penal, mano a mano o atajada). */
export async function jugarJugada(userId: number, eleccion: string): Promise<{ ok: true; carrera: Carrera } | { ok: false; error: string }> {
  const c = await carreraActual(userId);
  if (!c || c.terminada || !c.pendiente) return { ok: false, error: "No hay ninguna jugada para hacer." };
  if (!opcionesPendientes(c).includes(eleccion)) return { ok: false, error: "Esa jugada no vale." };
  const pool = await poolDeClubes();
  const sig = jugarMomento(c, eleccion, pool, Math.random);
  if (!sig.terminada && !sig.pendiente && (!sig.ofertas || sig.ofertas.length === 0)) return { ok: false, error: "No se pudieron armar nuevas ofertas." };
  await registrar(userId, sig);
  return { ok: true, carrera: sig };
}

/** Guarda la carrera y, si terminó, la anota en el ranking. */
async function registrar(userId: number, sig: Carrera) {
  if (sig.terminada) {
    await db.insert(careerResults).values({
      userId,
      goals: sig.goles,
      peak: sig.maxima,
      clubs: sig.clubes,
      score: puntosCarrera(sig),
      endedAt: new Date(),
      country: sig.perfil.pais,
      position: sig.perfil.posicion,
      trophies: totalTrofeos(sig),
      ballons: sig.premios.balon,
      assists: sig.asist,
    });
    await guardar(userId, sig, true);
  } else {
    await guardar(userId, sig, false);
  }
}

export async function abandonarCarrera(userId: number): Promise<void> {
  await db.delete(careerRuns).where(eq(careerRuns.userId, userId));
}

export type FilaRanking = { puesto: number; usuario: string; puntos: number; goles: number; maxima: number; clubes: number; pais: string; posicion: string; trofeos: number; balones: number };

/** Las mejores carreras: la mejor de cada usuario. */
export async function rankingCarreras(limite = 20): Promise<FilaRanking[]> {
  const filas = (await db.execute(sql`
    SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario, r.score AS puntos, r.goals AS goles, r.peak AS maxima, r.clubs AS clubes, r.country AS pais, r.position AS posicion, r.trophies AS trofeos, r.ballons AS balones
    FROM career_results r
      JOIN users u ON u.id = r.user_id
    WHERE r.id = (SELECT r2.id FROM career_results r2 WHERE r2.user_id = r.user_id ORDER BY r2.score DESC, r2.id ASC LIMIT 1)
    ORDER BY r.score DESC, r.id ASC
    LIMIT ${limite}
  `)) as unknown as Array<Array<{ usuario: string; puntos: number; goles: number; maxima: number; clubes: number; pais: string; posicion: string; trofeos: number; balones: number }>>;
  return (filas[0] ?? []).map((f, i) => ({ puesto: i + 1, usuario: f.usuario, puntos: Number(f.puntos), goles: Number(f.goles), maxima: Number(f.maxima), clubes: Number(f.clubes), pais: f.pais, posicion: f.posicion, trofeos: Number(f.trofeos), balones: Number(f.balones) }));
}

export async function mejorDe(userId: number): Promise<number | null> {
  const [f] = await db.select({ m: sql<number>`MAX(${careerResults.score})` }).from(careerResults).where(eq(careerResults.userId, userId));
  return f?.m === null || f?.m === undefined ? null : Number(f.m);
}

/** Los rankings por categoría: el récord de cada usuario en una sola carrera. */
export const CATEGORIAS = {
  goles: { titulo: "Máximo goleador", columna: "goals", unidad: ["gol", "goles"] },
  asistencias: { titulo: "Máximo asistidor", columna: "assists", unidad: ["asistencia", "asistencias"] },
  balones: { titulo: "Más Balones de Oro", columna: "ballons", unidad: ["Balón de Oro", "Balones de Oro"] },
  titulos: { titulo: "Máximo campeón", columna: "trophies", unidad: ["título", "títulos"] },
} as const;
export type Categoria = keyof typeof CATEGORIAS;

export type FilaRecord = { puesto: number; usuario: string; valor: number; pais: string; posicion: string };

export async function rankingPorCategoria(cat: Categoria, limite = 30): Promise<FilaRecord[]> {
  // La columna sale de una lista fija (CATEGORIAS), nunca de lo que manda el usuario.
  const col = sql.raw(CATEGORIAS[cat].columna);
  const filas = (await db.execute(sql`
    SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario, r.${col} AS valor, r.country AS pais, r.position AS posicion
    FROM career_results r
      JOIN users u ON u.id = r.user_id
    WHERE r.id = (SELECT r2.id FROM career_results r2 WHERE r2.user_id = r.user_id ORDER BY r2.${col} DESC, r2.id ASC LIMIT 1)
      AND r.${col} > 0
    ORDER BY r.${col} DESC, r.id ASC
    LIMIT ${limite}
  `)) as unknown as Array<Array<{ usuario: string; valor: number; pais: string; posicion: string }>>;
  return (filas[0] ?? []).map((f, i) => ({ puesto: i + 1, usuario: f.usuario, valor: Number(f.valor), pais: f.pais, posicion: f.posicion }));
}

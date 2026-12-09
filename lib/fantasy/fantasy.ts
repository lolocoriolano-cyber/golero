/** Base de datos de «Fantasy Golero»: buscar jugadores y DT, comprar, vender, mover y ranking. */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PAIS_DE_LIGA } from "@/lib/carrera/reglas";
import { poolDeClubes } from "@/lib/carrera/carrera";
import { DTS } from "./dts";
import {
  evaluar, FORMACIONES, mismoJugador, LUGAR_DT, LUGARES, mediaDe, OPCIONES, pesoMedia, plantelVacio, puestoDe, puestoDeLugar, sortear,
  type DTElegido, type FormacionId, type Jugador, type Plantel, type Puesto, type Resultado,
} from "./reglas";

type Res = { ok: true } | { ok: false; error: string };
const filas = <T>(r: unknown): T[] => ((r as unknown as Array<T[]>)[0] ?? []) as T[];

// ---- fuerza y liga de los clubes (cacheadas) ----
type InfoClub = { fuerza: number; liga: string; zona: "SA" | "EU" | "OT" };
let cache: { en: number; mapa: Map<number, InfoClub> } | null = null;
async function infoClubes(): Promise<Map<number, InfoClub>> {
  if (cache && Date.now() - cache.en < 10 * 60 * 1000) return cache.mapa;
  const mapa = new Map<number, InfoClub>();
  try {
    for (const c of await poolDeClubes()) mapa.set(c.id, { fuerza: c.fuerza, liga: "", zona: c.zona });
    const slugs = Object.keys(PAIS_DE_LIGA);
    const ligas = filas<{ team_id: number; slug: string }>(
      await db.execute(sql`
        SELECT DISTINCT s.team_id, c.slug FROM standings s JOIN competitions c ON c.id = s.competition_id
        WHERE c.slug IN (${sql.join(slugs.map((x) => sql`${x}`), sql`, `)})`),
    );
    for (const l of ligas) {
      const i = mapa.get(Number(l.team_id));
      if (i) i.liga = l.slug;
      else mapa.set(Number(l.team_id), { fuerza: 2, liga: l.slug, zona: "SA" });
    }
  } catch {
    /* sin datos de clubes: se usa la fuerza por defecto */
  }
  cache = { en: Date.now(), mapa };
  return mapa;
}

type FilaJugador = { player_id: number; team_id: number; name: string; position: string | null; convocatorias: number; titularidades: number; last_seen_at: Date; equipo: string; escudo: string | null };

function aJugador(f: FilaJugador, info: Map<number, InfoClub>, goles: Map<number, Array<{ nombre: string; goles: number }>>): Jugador | null {
  const puesto = puestoDe(f.position);
  if (!puesto) return null;
  const club = info.get(Number(f.team_id));
  const zona = club?.zona ?? "SA";
  const g = (goles.get(Number(f.team_id)) ?? []).filter((x) => mismoJugador(x.nombre, f.name)).reduce((a, x) => a + x.goles, 0);
  const media = mediaDe(club?.fuerza ?? 2, Number(f.convocatorias), Number(f.titularidades), zona, puesto, g);
  const liga = club?.liga ?? "";
  return { playerId: Number(f.player_id), teamId: Number(f.team_id), nombre: f.name, equipo: f.equipo, escudo: f.escudo, puesto, media, zona, liga, pais: PAIS_DE_LIGA[liga] ?? "" };
}

/** Goles de los últimos 120 días por equipo y jugador (de los eventos ya traídos). Se guarda 10 minutos. */
let cacheGoles: { en: number; mapa: Map<number, Array<{ nombre: string; goles: number }>> } | null = null;
async function golesPorEquipo() {
  if (cacheGoles && Date.now() - cacheGoles.en < 10 * 60 * 1000) return cacheGoles.mapa;
  const mapa = new Map<number, Array<{ nombre: string; goles: number }>>();
  try {
    const desde = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
    const rows = filas<{ team_id: number; player_name: string; goles: number }>(
      await db.execute(sql`
        SELECT team_id, player_name, COUNT(*) AS goles FROM match_events
        WHERE kind IN ('goal', 'penalty') AND player_name IS NOT NULL AND team_id IS NOT NULL AND fetched_at > ${desde}
        GROUP BY team_id, player_name`),
    );
    for (const r of rows) {
      const l = mapa.get(Number(r.team_id)) ?? [];
      l.push({ nombre: r.player_name, goles: Number(r.goles) });
      mapa.set(Number(r.team_id), l);
    }
  } catch {
    /* sin eventos: no hay aporte ofensivo */
  }
  cacheGoles = { en: Date.now(), mapa };
  return mapa;
}

const PREFIJO: Record<Puesto, string> = { POR: "goalkeeper%", DEF: "defender%", MED: "midfielder%", DEL: "forward%" };

/** Todos los jugadores de un puesto (de los últimos 120 días), con su media. Se guarda 10 minutos. */
const cachePool = new Map<Puesto, { en: number; xs: Jugador[] }>();
async function poolDe(puesto: Puesto): Promise<Jugador[]> {
  const c = cachePool.get(puesto);
  if (c && Date.now() - c.en < 10 * 60 * 1000) return c.xs;
  const desde = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
  const [info, goles] = await Promise.all([infoClubes(), golesPorEquipo()]);
  const filtro = puesto === "DEL" ? sql`(tp.position LIKE 'forward%' OR tp.position LIKE 'attacker%')` : sql`tp.position LIKE ${PREFIJO[puesto]}`;
  const rows = filas<FilaJugador>(
    await db.execute(sql`
      SELECT tp.player_id, tp.team_id, tp.name, tp.position, tp.convocatorias, tp.titularidades, tp.last_seen_at, t.name AS equipo, t.logo_url AS escudo
      FROM team_players tp JOIN teams t ON t.id = tp.team_id
      WHERE tp.last_seen_at > ${desde} AND ${filtro}
      LIMIT 6000`),
  );
  // Un jugador que figura en dos clubes cuenta con el último.
  const ultimo = new Map<number, FilaJugador>();
  for (const f of rows) {
    const p = ultimo.get(Number(f.player_id));
    if (!p || new Date(f.last_seen_at) > new Date(p.last_seen_at)) ultimo.set(Number(f.player_id), f);
  }
  const xs = [...ultimo.values()].map((f) => aJugador(f, info, goles)).filter((j): j is Jugador => j !== null);
  cachePool.set(puesto, { en: Date.now(), xs });
  return xs;
}

// ---- el equipo ----
export type EstadoFantasy = { plantel: Plantel; resultado: Resultado };

function leer(squad: string | null | undefined): Plantel {
  try {
    const a = JSON.parse(squad ?? "null") as Plantel | null;
    // Los equipos del primer diseño (lista de 17) no se pueden seguir usando.
    return a && Array.isArray(a.lugares) && a.lugares.length === LUGARES ? { ...a, ofertas: a.ofertas ?? {}, formacion: a.formacion ?? (a.lugares.some(Boolean) ? "4-4-2" : null) } : plantelVacio();
  } catch {
    return plantelVacio();
  }
}

const estadoDe = (plantel: Plantel): EstadoFantasy => ({ plantel, resultado: evaluar(plantel) });

export async function cargarPlantel(userId: number): Promise<EstadoFantasy> {
  const r = filas<{ squad: string }>(await db.execute(sql`SELECT squad FROM fantasy_teams WHERE user_id = ${userId}`))[0];
  return estadoDe(leer(r?.squad));
}

async function conPlantel(userId: number, f: (p: Plantel) => { plantel?: Plantel; resultado: Res }): Promise<Res> {
  await db.execute(sql`INSERT IGNORE INTO fantasy_teams (user_id, squad, points, updated_at) VALUES (${userId}, ${JSON.stringify(plantelVacio())}, 0, ${new Date()})`);
  return db.transaction(async (tx) => {
    const r = filas<{ squad: string }>(await tx.execute(sql`SELECT squad FROM fantasy_teams WHERE user_id = ${userId} FOR UPDATE`))[0];
    const { plantel, resultado } = f(leer(r?.squad));
    if (plantel && resultado.ok) {
      const ev = evaluar(plantel);
      await tx.execute(sql`UPDATE fantasy_teams SET squad = ${JSON.stringify(plantel)}, points = ${ev.completo ? ev.valoracion : 0}, updated_at = ${new Date()} WHERE user_id = ${userId}`);
    }
    return resultado;
  });
}

/** Las 5 opciones del lugar: se sortean una vez y quedan fijas hasta que elegís. */
export async function ofertasDe(userId: number, lugar: number): Promise<{ ok: true; opciones: Array<Jugador | DTElegido>; estado: EstadoFantasy } | { ok: false; error: string }> {
  if (!Number.isInteger(lugar) || lugar < 0 || lugar > LUGAR_DT) return { ok: false, error: "Lugar inválido." };
  const actual = (await cargarPlantel(userId)).plantel;
  if (lugar === LUGAR_DT ? actual.dt : actual.lugares[lugar]) return { ok: false, error: "Ese lugar ya está elegido." };
  const previas = actual.ofertas[String(lugar)];
  if (previas?.length) return { ok: true, opciones: previas, estado: estadoDe(actual) };

  let opciones: Array<Jugador | DTElegido>;
  if (lugar === LUGAR_DT) {
    // Un DT de la liga o del país de tus jugadores, para que la química sea posible, y el resto al azar.
    const jug = actual.lugares.filter((j): j is Jugador => !!j);
    const ligas = new Set(jug.map((j) => j.liga).filter(Boolean));
    const paises = new Set(jug.map((j) => j.pais).filter(Boolean));
    const afines = DTS.filter((d) => (d.liga && ligas.has(d.liga)) || paises.has(d.pais));
    const peso = (d: (typeof DTS)[number]) => pesoMedia(d.media, 72);
    const tomados = afines.length ? sortear(afines, peso, 2, Math.random) : [];
    const resto = sortear(DTS.filter((d) => !tomados.includes(d)), peso, OPCIONES - tomados.length, Math.random);
    opciones = sortear([...tomados, ...resto], () => 1, OPCIONES, Math.random).map((d) => ({ id: d.id, nombre: d.nombre, pais: d.pais, liga: d.liga, media: d.media }));
  } else {
    const usados = new Set(actual.lugares.filter(Boolean).map((j) => j!.playerId));
    if (!actual.formacion) return { ok: false, error: "Primero elegí una formación." };
    const pool = (await poolDe(puestoDeLugar(lugar, actual.formacion))).filter((j) => !usados.has(j.playerId));
    // Mezcladas y con química posible: 1 compañero de club de alguien que ya elegiste, 1 de su misma
    // liga, 1 de Europa, 1 de Sudamérica y el resto de cualquiera.
    const sacar = (xs: Jugador[], n: number) => sortear(xs, (j) => pesoMedia(j.media), n, Math.random);
    const elegidosYa = actual.lugares.filter((j): j is Jugador => !!j);
    const clubes = new Set(elegidosYa.map((j) => j.teamId));
    const ligas = new Set(elegidosYa.map((j) => j.liga).filter(Boolean));
    const tomados: Jugador[] = [];
    const tomar = (xs: Jugador[]) => {
      const libres = xs.filter((j) => !tomados.some((t) => t.playerId === j.playerId));
      tomados.push(...sacar(libres, 1));
    };
    if (clubes.size) tomar(pool.filter((j) => clubes.has(j.teamId)));
    if (ligas.size) tomar(pool.filter((j) => ligas.has(j.liga) && !clubes.has(j.teamId)));
    tomar(pool.filter((j) => j.zona === "EU"));
    tomar(pool.filter((j) => j.zona !== "EU"));
    while (tomados.length < OPCIONES) {
      const antes = tomados.length;
      tomar(pool);
      if (tomados.length === antes) break;
    }
    opciones = sortear(tomados, () => 1, OPCIONES, Math.random);
    if (opciones.length === 0) return { ok: false, error: "Todavía no hay jugadores de ese puesto cargados. Probá más tarde." };
  }
  const r = await conPlantel(userId, (p) => {
    // Si en el medio se sorteó (otra pestaña), se respeta lo ya sorteado.
    if (p.ofertas[String(lugar)]?.length) return { resultado: { ok: true } };
    return { plantel: { ...p, ofertas: { ...p.ofertas, [String(lugar)]: opciones } }, resultado: { ok: true } };
  });
  if (!r.ok) return r;
  const estado = await cargarPlantel(userId);
  return { ok: true, opciones: estado.plantel.ofertas[String(lugar)] ?? opciones, estado };
}

/** Elegís una de las 5 opciones del lugar. Queda fija. */
export async function elegir(userId: number, lugar: number, indice: number): Promise<Res> {
  if (!Number.isInteger(lugar) || lugar < 0 || lugar > LUGAR_DT || !Number.isInteger(indice) || indice < 0 || indice >= OPCIONES) return { ok: false, error: "Elección inválida." };
  return conPlantel(userId, (p) => {
    const op = p.ofertas[String(lugar)]?.[indice];
    if (!op) return { resultado: { ok: false, error: "Esa opción no existe." } };
    const resto = { ...p.ofertas };
    delete resto[String(lugar)];
    if (lugar === LUGAR_DT) return { plantel: { ...p, dt: op as DTElegido, ofertas: resto }, resultado: { ok: true } };
    const lugares = [...p.lugares];
    lugares[lugar] = op as Jugador;
    return { plantel: { ...p, lugares, ofertas: resto }, resultado: { ok: true } };
  });
}

/** Elige la formación. Solo se puede mientras el equipo está vacío. */
export async function elegirFormacion(userId: number, id: string): Promise<Res> {
  if (!FORMACIONES.some((f) => f.id === id)) return { ok: false, error: "Esa formación no existe." };
  return conPlantel(userId, (p) => {
    if (p.lugares.some(Boolean) || p.dt) return { resultado: { ok: false, error: "Ya empezaste a armar el equipo: borralo para cambiar de formación." } };
    return { plantel: { ...p, formacion: id as FormacionId, ofertas: {} }, resultado: { ok: true } };
  });
}

/** Borra el equipo para armarlo de nuevo. */
export async function reiniciar(userId: number): Promise<void> {
  await db.execute(sql`UPDATE fantasy_teams SET squad = ${JSON.stringify(plantelVacio())}, points = 0, updated_at = ${new Date()} WHERE user_id = ${userId}`);
}

export type FilaFantasy = { puesto: number; usuario: string; valoracion: number; campeon: boolean };
/** Las mejores valoraciones con las que se jugó un torneo (la mejor de cada usuario). */
export async function rankingFantasy(limite = 20): Promise<FilaFantasy[]> {
  const rows = filas<{ usuario: string; valoracion: number; campeon: number }>(
    await db.execute(sql`
      SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario, MAX(r.valoracion) AS valoracion, MAX(r.campeon) AS campeon
      FROM fantasy_resultados r JOIN users u ON u.id = r.user_id
      GROUP BY r.user_id, u.username, u.display_name
      ORDER BY valoracion DESC LIMIT ${limite}`),
  );
  return rows.map((f, i) => ({ puesto: i + 1, usuario: f.usuario, valoracion: Number(f.valoracion), campeon: !!Number(f.campeon) }));
}

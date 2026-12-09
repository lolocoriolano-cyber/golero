/** Base de datos de «Fantasy Golero»: buscar jugadores y DT, comprar, vender, mover y ranking. */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PAIS_DE_LIGA } from "@/lib/carrera/reglas";
import { poolDeClubes } from "@/lib/carrera/carrera";
import { DTS } from "./dts";
import {
  evaluar, LUGAR_DT, LUGARES, mediaDe, OPCIONES, pesoMedia, plantelVacio, puestoDe, puestoDeLugar, sortear,
  type DTElegido, type Jugador, type Plantel, type Puesto, type Resultado,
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

function aJugador(f: FilaJugador, info: Map<number, InfoClub>): Jugador | null {
  const puesto = puestoDe(f.position);
  if (!puesto) return null;
  const club = info.get(Number(f.team_id));
  const zona = club?.zona ?? "SA";
  const media = mediaDe(club?.fuerza ?? 2, Number(f.convocatorias), Number(f.titularidades), zona);
  const liga = club?.liga ?? "";
  return { playerId: Number(f.player_id), teamId: Number(f.team_id), nombre: f.name, equipo: f.equipo, escudo: f.escudo, puesto, media, zona, liga, pais: PAIS_DE_LIGA[liga] ?? "" };
}

const PREFIJO: Record<Puesto, string> = { POR: "goalkeeper%", DEF: "defender%", MED: "midfielder%", DEL: "forward%" };

/** Todos los jugadores de un puesto (de los últimos 120 días), con su media. Se guarda 10 minutos. */
const cachePool = new Map<Puesto, { en: number; xs: Jugador[] }>();
async function poolDe(puesto: Puesto): Promise<Jugador[]> {
  const c = cachePool.get(puesto);
  if (c && Date.now() - c.en < 10 * 60 * 1000) return c.xs;
  const desde = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
  const info = await infoClubes();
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
  const xs = [...ultimo.values()].map((f) => aJugador(f, info)).filter((j): j is Jugador => j !== null);
  cachePool.set(puesto, { en: Date.now(), xs });
  return xs;
}

// ---- el equipo ----
export type EstadoFantasy = { plantel: Plantel; resultado: Resultado };

function leer(squad: string | null | undefined): Plantel {
  try {
    const a = JSON.parse(squad ?? "null") as Plantel | null;
    // Los equipos del primer diseño (lista de 17) no se pueden seguir usando.
    return a && Array.isArray(a.lugares) && a.lugares.length === LUGARES ? { ...a, ofertas: a.ofertas ?? {} } : plantelVacio();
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
    opciones = sortear(DTS, (d) => pesoMedia(d.media, 72), OPCIONES, Math.random).map((d) => ({ id: d.id, nombre: d.nombre, pais: d.pais, liga: d.liga, media: d.media }));
  } else {
    const usados = new Set(actual.lugares.filter(Boolean).map((j) => j!.playerId));
    const pool = (await poolDe(puestoDeLugar(lugar))).filter((j) => !usados.has(j.playerId));
    // Mezcladas: hasta 2 de Europa y 2 de Sudamérica, y el resto de cualquiera.
    const sacar = (xs: Jugador[], n: number) => sortear(xs, (j) => pesoMedia(j.media), n, Math.random);
    const eu = sacar(pool.filter((j) => j.zona === "EU"), 2);
    const sa = sacar(pool.filter((j) => j.zona !== "EU"), 2);
    const ya = new Set([...eu, ...sa].map((j) => j.playerId));
    const resto = sacar(pool.filter((j) => !ya.has(j.playerId)), OPCIONES - eu.length - sa.length);
    opciones = sortear([...eu, ...sa, ...resto], () => 1, OPCIONES, Math.random);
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

/** Borra el equipo para armarlo de nuevo. */
export async function reiniciar(userId: number): Promise<void> {
  await db.execute(sql`UPDATE fantasy_teams SET squad = ${JSON.stringify(plantelVacio())}, points = 0, updated_at = ${new Date()} WHERE user_id = ${userId}`);
}

export type FilaFantasy = { puesto: number; usuario: string; valoracion: number; quimica: number };
/** Los mejores equipos completos, por valoración final. */
export async function rankingFantasy(limite = 20): Promise<FilaFantasy[]> {
  const rows = filas<{ usuario: string; squad: string; points: number }>(
    await db.execute(sql`
      SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario, f.squad, f.points
      FROM fantasy_teams f JOIN users u ON u.id = f.user_id
      WHERE f.points > 0 ORDER BY f.points DESC, f.updated_at ASC LIMIT ${limite}`),
  );
  return rows.map((f, i) => {
    const ev = evaluar(leer(f.squad));
    return { puesto: i + 1, usuario: f.usuario, valoracion: Number(f.points), quimica: ev.quimica };
  });
}

/** Base de datos de «Fantasy Golero»: buscar jugadores y DT, comprar, vender, mover y ranking. */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { PAIS_DE_LIGA } from "@/lib/carrera/reglas";
import { poolDeClubes } from "@/lib/carrera/carrera";
import { DTS, dtPorId } from "./dts";
import {
  disponible, entraEn, evaluar, lugarLibre, LUGARES, mediaDe, plantelVacio, precioDe, puestoDe,
  type DTElegido, type Jugador, type Plantel, type Puesto, type Resultado,
} from "./reglas";

type Res = { ok: true } | { ok: false; error: string };
const filas = <T>(r: unknown): T[] => ((r as unknown as Array<T[]>)[0] ?? []) as T[];

// ---- fuerza y liga de los clubes (cacheadas) ----
type InfoClub = { fuerza: number; liga: string };
let cache: { en: number; mapa: Map<number, InfoClub> } | null = null;
async function infoClubes(): Promise<Map<number, InfoClub>> {
  if (cache && Date.now() - cache.en < 10 * 60 * 1000) return cache.mapa;
  const mapa = new Map<number, InfoClub>();
  try {
    for (const c of await poolDeClubes()) mapa.set(c.id, { fuerza: c.fuerza, liga: "" });
    const slugs = Object.keys(PAIS_DE_LIGA);
    const ligas = filas<{ team_id: number; slug: string }>(
      await db.execute(sql`
        SELECT DISTINCT s.team_id, c.slug FROM standings s JOIN competitions c ON c.id = s.competition_id
        WHERE c.slug IN (${sql.join(slugs.map((x) => sql`${x}`), sql`, `)})`),
    );
    for (const l of ligas) {
      const i = mapa.get(Number(l.team_id));
      if (i) i.liga = l.slug;
      else mapa.set(Number(l.team_id), { fuerza: 2, liga: l.slug });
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
  const media = mediaDe(club?.fuerza ?? 2, Number(f.convocatorias), Number(f.titularidades));
  const liga = club?.liga ?? "";
  return { playerId: Number(f.player_id), teamId: Number(f.team_id), nombre: f.name, equipo: f.equipo, escudo: f.escudo, puesto, media, precio: precioDe(media), liga, pais: PAIS_DE_LIGA[liga] ?? "" };
}

const PREFIJO: Record<Puesto, string> = { POR: "goalkeeper%", DEF: "defender%", MED: "midfielder%", DEL: "forward%" };

export type JugadorMercado = Jugador & { yaLoTenes: boolean };

export async function buscarJugadores(userId: number, texto: string, puesto: Puesto | null): Promise<JugadorMercado[]> {
  const desde = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
  const q = texto.trim().slice(0, 60);
  const like = `%${q.replace(/[%_\\]/g, "")}%`;
  const [info, mio] = await Promise.all([infoClubes(), cargarPlantel(userId)]);
  const tengo = new Set(mio.plantel.lugares.filter(Boolean).map((j) => j!.playerId));
  const rows = filas<FilaJugador>(
    await db.execute(sql`
      SELECT tp.player_id, tp.team_id, tp.name, tp.position, tp.convocatorias, tp.titularidades, tp.last_seen_at, t.name AS equipo, t.logo_url AS escudo
      FROM team_players tp JOIN teams t ON t.id = tp.team_id
      WHERE tp.last_seen_at > ${desde}
        AND (${puesto ? sql`tp.position LIKE ${PREFIJO[puesto]}` : sql`(tp.position LIKE 'goalkeeper%' OR tp.position LIKE 'defender%' OR tp.position LIKE 'midfielder%' OR tp.position LIKE 'forward%' OR tp.position LIKE 'attacker%')`})
        AND (${q ? sql`tp.name LIKE ${like}` : sql`1 = 1`})
      ORDER BY tp.titularidades DESC, tp.convocatorias DESC
      LIMIT 400`),
  );
  // Un jugador que figura en dos clubes cuenta con el último.
  const ultimo = new Map<number, FilaJugador>();
  for (const f of rows) {
    const p = ultimo.get(Number(f.player_id));
    if (!p || new Date(f.last_seen_at) > new Date(p.last_seen_at)) ultimo.set(Number(f.player_id), f);
  }
  return [...ultimo.values()]
    .map((f) => aJugador(f, info))
    .filter((j): j is Jugador => j !== null)
    .sort((a, b) => b.media - a.media || a.nombre.localeCompare(b.nombre))
    .slice(0, 30)
    .map((j) => ({ ...j, yaLoTenes: tengo.has(j.playerId) }));
}

export type DTMercado = DTElegido & { yaLoTenes: boolean };
export async function buscarDTs(userId: number, texto: string): Promise<DTMercado[]> {
  const mio = (await cargarPlantel(userId)).plantel.dt;
  const t = texto.trim().toLowerCase();
  return DTS.filter((d) => !t || d.nombre.toLowerCase().includes(t))
    .map((d) => ({ id: d.id, nombre: d.nombre, pais: d.pais, liga: d.liga, media: d.media, precio: precioDe(d.media), yaLoTenes: mio?.id === d.id }))
    .sort((a, b) => b.media - a.media);
}

// ---- el equipo ----
export type EstadoFantasy = { plantel: Plantel; resultado: Resultado; disponible: number };

function leer(squad: string | null | undefined): Plantel {
  try {
    const a = JSON.parse(squad ?? "null") as Plantel | null;
    // Los equipos del primer diseño (lista de 17) no se pueden seguir usando.
    return a && Array.isArray(a.lugares) && a.lugares.length === LUGARES ? a : plantelVacio();
  } catch {
    return plantelVacio();
  }
}

const estadoDe = (plantel: Plantel): EstadoFantasy => ({ plantel, resultado: evaluar(plantel), disponible: disponible(plantel) });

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

export async function comprar(userId: number, teamId: number, playerId: number): Promise<Res> {
  const [fila] = filas<FilaJugador>(
    await db.execute(sql`
      SELECT tp.player_id, tp.team_id, tp.name, tp.position, tp.convocatorias, tp.titularidades, tp.last_seen_at, t.name AS equipo, t.logo_url AS escudo
      FROM team_players tp JOIN teams t ON t.id = tp.team_id
      WHERE tp.team_id = ${teamId} AND tp.player_id = ${playerId}`),
  );
  if (!fila) return { ok: false, error: "Ese jugador no existe." };
  const base = aJugador(fila, await infoClubes());
  if (!base) return { ok: false, error: "No se conoce el puesto de ese jugador." };
  return conPlantel(userId, (p) => {
    if (p.lugares.some((j) => j?.playerId === base.playerId)) return { resultado: { ok: false, error: "Ya tenés a ese jugador." } };
    if (base.precio > disponible(p)) return { resultado: { ok: false, error: "No te alcanza el dinero para ese jugador." } };
    const lugar = lugarLibre(p, base.puesto);
    if (lugar === null) return { resultado: { ok: false, error: "No tenés lugar: vendé a alguien primero." } };
    const lugares = [...p.lugares];
    lugares[lugar] = base;
    return { plantel: { ...p, lugares }, resultado: { ok: true } };
  });
}

export async function comprarDT(userId: number, id: string): Promise<Res> {
  const d = dtPorId(String(id));
  if (!d) return { ok: false, error: "Ese DT no existe." };
  const dt: DTElegido = { id: d.id, nombre: d.nombre, pais: d.pais, liga: d.liga, media: d.media, precio: precioDe(d.media) };
  return conPlantel(userId, (p) => {
    // Si ya tenés un DT, el nuevo lo reemplaza y se te devuelve lo que costó el anterior.
    const resto = { ...p, dt: null };
    if (dt.precio > disponible(resto)) return { resultado: { ok: false, error: "No te alcanza el dinero para ese DT." } };
    return { plantel: { ...p, dt }, resultado: { ok: true } };
  });
}

export async function venderDT(userId: number): Promise<Res> {
  return conPlantel(userId, (p) => (p.dt ? { plantel: { ...p, dt: null }, resultado: { ok: true } } : { resultado: { ok: false, error: "No tenés DT." } }));
}

export async function vender(userId: number, lugar: number): Promise<Res> {
  if (!Number.isInteger(lugar) || lugar < 0 || lugar >= LUGARES) return { ok: false, error: "Lugar inválido." };
  return conPlantel(userId, (p) => {
    if (!p.lugares[lugar]) return { resultado: { ok: false, error: "No hay nadie en ese lugar." } };
    const lugares = [...p.lugares];
    lugares[lugar] = null;
    return { plantel: { ...p, lugares }, resultado: { ok: true } };
  });
}

/** Intercambia dos lugares (o mueve un jugador a un lugar vacío). */
export async function mover(userId: number, a: number, b: number): Promise<Res> {
  const ok = (n: number) => Number.isInteger(n) && n >= 0 && n < LUGARES;
  if (!ok(a) || !ok(b) || a === b) return { ok: false, error: "Lugares inválidos." };
  return conPlantel(userId, (p) => {
    const x = p.lugares[a];
    const y = p.lugares[b];
    if (!x && !y) return { resultado: { ok: false, error: "No hay a quién mover." } };
    if (x && !entraEn(x, b)) return { resultado: { ok: false, error: "Ese jugador no puede ocupar ese lugar por su puesto." } };
    if (y && !entraEn(y, a)) return { resultado: { ok: false, error: "Ese jugador no puede ocupar ese lugar por su puesto." } };
    const lugares = [...p.lugares];
    lugares[a] = y;
    lugares[b] = x;
    return { plantel: { ...p, lugares }, resultado: { ok: true } };
  });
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

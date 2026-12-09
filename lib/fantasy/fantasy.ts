/** Base de datos de «Fantasy Golero»: buscar jugadores, comprar, vender, mover y sumar puntos. */
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { poolDeClubes } from "@/lib/carrera/carrera";
import {
  disponible, entraEn, lugarLibre, LUGARES, mediaDe, MINUTOS_FINAL_EVENTOS, mismoJugador, plantelVacio, precioDe, puestoDe, puntosPartido, TITULARES,
  type DatosPartido, type Jugador, type Plantel, type Puesto,
} from "./reglas";

type Res<T = object> = ({ ok: true } & T) | { ok: false; error: string };
const filas = <T>(r: unknown): T[] => ((r as unknown as Array<T[]>)[0] ?? []) as T[];

// ---- fuerza de los clubes (cacheada) ----
let cacheFuerza: { en: number; mapa: Map<number, number> } | null = null;
async function fuerzas(): Promise<Map<number, number>> {
  if (cacheFuerza && Date.now() - cacheFuerza.en < 10 * 60 * 1000) return cacheFuerza.mapa;
  const mapa = new Map<number, number>();
  try {
    for (const c of await poolDeClubes()) mapa.set(c.id, c.fuerza);
  } catch {
    /* sin datos de clubes: se usa la fuerza por defecto */
  }
  cacheFuerza = { en: Date.now(), mapa };
  return mapa;
}

type FilaJugador = { player_id: number; team_id: number; name: string; position: string | null; convocatorias: number; titularidades: number; last_seen_at: Date; equipo: string; escudo: string | null };

function aJugador(f: FilaJugador, fuerza: Map<number, number>): Omit<Jugador, "desde"> | null {
  const puesto = puestoDe(f.position);
  if (!puesto) return null;
  const media = mediaDe(fuerza.get(Number(f.team_id)) ?? 2, Number(f.convocatorias), Number(f.titularidades));
  return { playerId: Number(f.player_id), teamId: Number(f.team_id), nombre: f.name, equipo: f.equipo, escudo: f.escudo, puesto, media, precio: precioDe(media) };
}

const PREFIJO: Record<Puesto, string> = { POR: "goalkeeper%", DEF: "defender%", MED: "midfielder%", DEL: "forward%" };

export type JugadorMercado = Omit<Jugador, "desde"> & { yaLoTenes: boolean };

export async function buscarJugadores(userId: number, texto: string, puesto: Puesto | null): Promise<JugadorMercado[]> {
  const desde = new Date(Date.now() - 120 * 24 * 60 * 60 * 1000);
  const q = texto.trim().slice(0, 60);
  const like = `%${q.replace(/[%_\\]/g, "")}%`;
  const [fz, mio] = await Promise.all([fuerzas(), cargarPlantel(userId)]);
  const tengo = new Set(mio.plantel.filter(Boolean).map((j) => j!.playerId));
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
    .map((f) => aJugador(f, fz))
    .filter((j): j is Omit<Jugador, "desde"> => j !== null)
    .sort((a, b) => b.media - a.media || a.nombre.localeCompare(b.nombre))
    .slice(0, 30)
    .map((j) => ({ ...j, yaLoTenes: tengo.has(j.playerId) }));
}

// ---- el equipo ----
export type EstadoFantasy = { plantel: Plantel; puntos: number; disponible: number };

function leer(squad: string | null | undefined): Plantel {
  try {
    const a = JSON.parse(squad ?? "[]") as Plantel;
    return Array.isArray(a) && a.length === LUGARES ? a : plantelVacio();
  } catch {
    return plantelVacio();
  }
}

export async function cargarPlantel(userId: number): Promise<EstadoFantasy> {
  const r = filas<{ squad: string; points: number }>(await db.execute(sql`SELECT squad, points FROM fantasy_teams WHERE user_id = ${userId}`))[0];
  const plantel = leer(r?.squad);
  return { plantel, puntos: Number(r?.points ?? 0), disponible: disponible(plantel) };
}

async function conPlantel(userId: number, f: (p: Plantel) => { plantel?: Plantel; resultado: Res } | Promise<{ plantel?: Plantel; resultado: Res }>): Promise<Res> {
  const ahora = new Date();
  await db.execute(sql`INSERT IGNORE INTO fantasy_teams (user_id, squad, points, updated_at) VALUES (${userId}, ${JSON.stringify(plantelVacio())}, 0, ${ahora})`);
  return db.transaction(async (tx) => {
    const r = filas<{ squad: string }>(await tx.execute(sql`SELECT squad FROM fantasy_teams WHERE user_id = ${userId} FOR UPDATE`))[0];
    const { plantel, resultado } = await f(leer(r?.squad));
    if (plantel && resultado.ok) await tx.execute(sql`UPDATE fantasy_teams SET squad = ${JSON.stringify(plantel)}, updated_at = ${new Date()} WHERE user_id = ${userId}`);
    return resultado;
  });
}

/** ¿Alguno de estos clubes está jugando ahora? Mientras juegan no se los puede tocar. */
async function jugandoAhora(teamIds: number[]): Promise<boolean> {
  if (teamIds.length === 0) return false;
  const r = filas<{ n: number }>(await db.execute(sql`SELECT COUNT(*) AS n FROM matches WHERE status = 'live' AND (home_team_id IN (${sql.join(teamIds.map((i) => sql`${i}`), sql`, `)}) OR away_team_id IN (${sql.join(teamIds.map((i) => sql`${i}`), sql`, `)}))`));
  return Number(r[0]?.n ?? 0) > 0;
}

export async function comprar(userId: number, teamId: number, playerId: number): Promise<Res> {
  const [fila] = filas<FilaJugador>(
    await db.execute(sql`
      SELECT tp.player_id, tp.team_id, tp.name, tp.position, tp.convocatorias, tp.titularidades, tp.last_seen_at, t.name AS equipo, t.logo_url AS escudo
      FROM team_players tp JOIN teams t ON t.id = tp.team_id
      WHERE tp.team_id = ${teamId} AND tp.player_id = ${playerId}`),
  );
  if (!fila) return { ok: false, error: "Ese jugador no existe." };
  const base = aJugador(fila, await fuerzas());
  if (!base) return { ok: false, error: "No se conoce el puesto de ese jugador." };
  await liquidar(userId);
  return conPlantel(userId, (p): { plantel?: Plantel; resultado: Res } => {
    if (p.some((j) => j?.playerId === base.playerId)) return { resultado: { ok: false, error: "Ya tenés a ese jugador." } };
    if (base.precio > disponible(p)) return { resultado: { ok: false, error: "No te alcanza el dinero para ese jugador." } };
    const lugar = lugarLibre(p, base.puesto);
    if (lugar === null) return { resultado: { ok: false, error: "No tenés lugar: vendé a alguien primero." } };
    const sig = [...p];
    sig[lugar] = { ...base, desde: new Date().toISOString() };
    return { plantel: sig, resultado: { ok: true } };
  });
}

export async function vender(userId: number, lugar: number): Promise<Res> {
  if (!Number.isInteger(lugar) || lugar < 0 || lugar >= LUGARES) return { ok: false, error: "Lugar inválido." };
  await liquidar(userId);
  const actual = await cargarPlantel(userId);
  const j = actual.plantel[lugar];
  if (j && (await jugandoAhora([j.teamId]))) return { ok: false, error: "Su equipo está jugando ahora: esperá a que termine." };
  return conPlantel(userId, (p): { plantel?: Plantel; resultado: Res } => {
    if (!p[lugar]) return { resultado: { ok: false, error: "No hay nadie en ese lugar." } };
    const sig = [...p];
    sig[lugar] = null;
    return { plantel: sig, resultado: { ok: true } };
  });
}

/** Intercambia dos lugares (o mueve un jugador a un lugar vacío). */
export async function mover(userId: number, a: number, b: number): Promise<Res> {
  const ok = (n: number) => Number.isInteger(n) && n >= 0 && n < LUGARES;
  if (!ok(a) || !ok(b) || a === b) return { ok: false, error: "Lugares inválidos." };
  await liquidar(userId);
  const actual = await cargarPlantel(userId);
  const ja = actual.plantel[a];
  const jb = actual.plantel[b];
  const equipos = [ja?.teamId, jb?.teamId].filter((x): x is number => typeof x === "number");
  if (await jugandoAhora(equipos)) return { ok: false, error: "Uno de los equipos está jugando ahora: esperá a que termine." };
  return conPlantel(userId, (p): { plantel?: Plantel; resultado: Res } => {
    const x = p[a];
    const y = p[b];
    if (!x && !y) return { resultado: { ok: false, error: "No hay a quién mover." } };
    if (x && !entraEn(x, b)) return { resultado: { ok: false, error: "Ese jugador no puede ocupar ese lugar por su puesto." } };
    if (y && !entraEn(y, a)) return { resultado: { ok: false, error: "Ese jugador no puede ocupar ese lugar por su puesto." } };
    const ahora = new Date().toISOString();
    const sig = [...p];
    // El que pasa a un lugar de titular empieza a sumar desde ahora.
    sig[a] = y ? { ...y, desde: a < TITULARES ? ahora : y.desde } : null;
    sig[b] = x ? { ...x, desde: b < TITULARES ? ahora : x.desde } : null;
    return { plantel: sig, resultado: { ok: true } };
  });
}

// ---- puntos ----
type Evento = { kind: string; player_name: string | null; assist_name: string | null; team_id: number | null };
type Lado = Array<Array<{ id: number | null; nombre: string }>>;

/** Suma los puntos de los partidos terminados de tus titulares. Cada jugador en cada partido, una sola vez. */
export async function liquidar(userId: number): Promise<number> {
  const r = filas<{ squad: string }>(await db.execute(sql`SELECT squad FROM fantasy_teams WHERE user_id = ${userId}`))[0];
  if (!r) return 0;
  const plantel = leer(r.squad);
  const titulares = plantel.slice(0, TITULARES).filter((j): j is Jugador => !!j);
  if (titulares.length === 0) return 0;

  const eventos = new Map<number, Evento[]>();
  const partidoCache = new Map<string, { titulares: number[]; suplentes: number[] } | null>();
  let total = 0;

  for (const j of titulares) {
    const pendientes = filas<{ id: number; home: number; away: number; hg: number | null; ag: number | null }>(
      await db.execute(sql`
        SELECT m.id, m.home_team_id AS home, m.away_team_id AS away, m.home_goals AS hg, m.away_goals AS ag
        FROM matches m JOIN match_details d ON d.match_id = m.id
        WHERE m.status = 'finished' AND (m.home_team_id = ${j.teamId} OR m.away_team_id = ${j.teamId})
          AND m.kickoff_at >= ${new Date(j.desde)}
          AND d.lineups_synced_at IS NOT NULL AND d.events_synced_at IS NOT NULL
          AND d.events_synced_at >= DATE_ADD(m.kickoff_at, INTERVAL ${MINUTOS_FINAL_EVENTOS} MINUTE)
          AND NOT EXISTS (SELECT 1 FROM fantasy_settled s WHERE s.user_id = ${userId} AND s.match_id = m.id AND s.player_id = ${j.playerId})
        ORDER BY m.kickoff_at ASC LIMIT 20`),
    );
    for (const m of pendientes) {
      const clave = `${m.id}|${j.teamId}`;
      if (!partidoCache.has(clave)) {
        const l = filas<{ titulares: string; suplentes: string }>(await db.execute(sql`SELECT titulares, suplentes FROM match_lineups WHERE match_id = ${m.id} AND team_id = ${j.teamId}`))[0];
        try {
          partidoCache.set(clave, l ? { titulares: (JSON.parse(l.titulares) as Lado).flat().map((x) => Number(x.id)), suplentes: (JSON.parse(l.suplentes) as Lado[number]).map((x) => Number(x.id)) } : null);
        } catch {
          partidoCache.set(clave, null);
        }
      }
      const alin = partidoCache.get(clave);
      if (!alin) continue; // sin formación de su equipo todavía: se reintenta después
      if (!eventos.has(m.id)) eventos.set(m.id, filas<Evento>(await db.execute(sql`SELECT kind, player_name, assist_name, team_id FROM match_events WHERE match_id = ${m.id}`)));
      const evs = eventos.get(m.id) ?? [];
      const es = (n: string | null) => !!n && mismoJugador(n, j.nombre);
      const titular = alin.titulares.includes(j.playerId);
      const d: DatosPartido = {
        titular,
        entro: !titular && alin.suplentes.includes(j.playerId) && evs.some((e) => e.kind === "substitution" && es(e.player_name)),
        goles: evs.filter((e) => (e.kind === "goal" || e.kind === "penalty") && es(e.player_name) && e.team_id === j.teamId).length,
        asistencias: evs.filter((e) => (e.kind === "goal" || e.kind === "penalty") && es(e.assist_name) && e.team_id === j.teamId).length,
        amarillas: evs.filter((e) => e.kind === "yellow card" && es(e.player_name)).length,
        rojas: evs.filter((e) => e.kind === "red card" && es(e.player_name)).length,
        golesEnContra: evs.filter((e) => e.kind === "own goal" && es(e.player_name)).length,
        penalesErrados: evs.filter((e) => e.kind === "missed penalty" && es(e.player_name)).length,
        recibidos: Number((m.home === j.teamId ? m.ag : m.hg) ?? 0),
      };
      const pts = puntosPartido(j.puesto, d);
      await db.transaction(async (tx) => {
        const ins = await tx.execute(sql`INSERT IGNORE INTO fantasy_settled (user_id, match_id, player_id, points) VALUES (${userId}, ${m.id}, ${j.playerId}, ${pts})`);
        const n = (ins as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0;
        if (n > 0 && pts !== 0) {
          await tx.execute(sql`UPDATE fantasy_teams SET points = points + ${pts} WHERE user_id = ${userId}`);
          total += pts;
        }
      });
    }
  }
  return total;
}

export type FilaFantasy = { puesto: number; usuario: string; puntos: number };
export async function rankingFantasy(limite = 20): Promise<FilaFantasy[]> {
  const rows = filas<{ usuario: string; puntos: number }>(
    await db.execute(sql`
      SELECT COALESCE(u.username, u.display_name, 'jugador') AS usuario, f.points AS puntos
      FROM fantasy_teams f JOIN users u ON u.id = f.user_id
      WHERE f.squad LIKE '%"playerId"%'
      ORDER BY f.points DESC, f.updated_at ASC LIMIT ${limite}`),
  );
  return rows.map((f, i) => ({ puesto: i + 1, usuario: f.usuario, puntos: Number(f.puntos) }));
}

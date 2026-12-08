/**
 * Amigos: consultas y cambios. Una pareja es una sola fila en `friendships`
 * (el id menor siempre primero), con quién mandó la solicitud.
 */
import { and, asc, desc, eq, inArray, like, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { duels, friendships, gameScores, teams, users } from "@/lib/db/schema";
import { par } from "@/lib/duelos/motor";
import { revisarUsuario } from "@/lib/duelos/reglas";

export const MAX_AMIGOS = 100;
export const MAX_PENDIENTES_ENVIADAS = 30;

export type Relacion = "ninguna" | "enviada" | "recibida" | "amigos" | "yo";

export async function relacionCon(yoId: number, otroId: number): Promise<Relacion> {
  if (yoId === otroId) return "yo";
  const [lo, hi] = par(yoId, otroId);
  const [f] = await db.select().from(friendships).where(and(eq(friendships.userLow, lo), eq(friendships.userHigh, hi)));
  if (!f) return "ninguna";
  if (f.status === "aceptada") return "amigos";
  return f.requestedBy === yoId ? "enviada" : "recibida";
}

export type Persona = { id: number; usuario: string; equipoId: number | null; escudo: string | null };

async function personas(ids: number[]): Promise<Map<number, Persona>> {
  if (ids.length === 0) return new Map();
  const filas = await db
    .select({ id: users.id, username: users.username, equipoId: users.favoriteTeamId, escudo: teams.logoUrl })
    .from(users)
    .leftJoin(teams, eq(teams.id, users.favoriteTeamId))
    .where(inArray(users.id, ids));
  return new Map(filas.filter((f) => f.username).map((f) => [f.id, { id: f.id, usuario: f.username!, equipoId: f.equipoId, escudo: f.escudo }]));
}

/** Amigos, solicitudes que me mandaron y solicitudes que mandé. */
export async function misAmigos(yoId: number) {
  const filas = await db
    .select()
    .from(friendships)
    .where(or(eq(friendships.userLow, yoId), eq(friendships.userHigh, yoId)))
    .orderBy(desc(friendships.createdAt));
  const otroDe = (f: (typeof filas)[number]) => (f.userLow === yoId ? f.userHigh : f.userLow);
  const mapa = await personas(filas.map(otroDe));
  const conDatos = filas.flatMap((f) => {
    const p = mapa.get(otroDe(f));
    return p ? [{ f, p }] : [];
  });
  return {
    amigos: conDatos.filter((x) => x.f.status === "aceptada").map((x) => x.p).sort((a, b) => a.usuario.localeCompare(b.usuario)),
    recibidas: conDatos.filter((x) => x.f.status === "pendiente" && x.f.requestedBy !== yoId).map((x) => x.p),
    enviadas: conDatos.filter((x) => x.f.status === "pendiente" && x.f.requestedBy === yoId).map((x) => x.p),
  };
}

export async function usuarioPorNombre(nombre: string) {
  const v = revisarUsuario(nombre);
  if (!v.ok) return null;
  const [u] = await db
    .select({ id: users.id, username: users.username, createdAt: users.createdAt, equipoId: users.favoriteTeamId })
    .from(users)
    .where(eq(users.username, v.usuario));
  return u ?? null;
}

/** Usuarios cuyo nombre empieza con lo escrito. */
export async function buscarUsuarios(texto: string, yoId: number) {
  const t = texto.trim().toLowerCase().replace(/^@/, "").replace(/[\\%_]/g, "\\$&");
  if (t.length < 2) return [];
  const filas = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(like(users.username, `${t}%`))
    .orderBy(asc(users.username))
    .limit(8);
  return filas.filter((f) => f.username && f.id !== yoId).map((f) => ({ id: f.id, usuario: f.username! }));
}

export async function pedirAmistad(yoId: number, otroId: number): Promise<{ ok: true; aceptada: boolean } | { ok: false; error: string }> {
  if (yoId === otroId) return { ok: false, error: "No podés agregarte a vos mismo." };
  const [existe] = await db.select({ id: users.id, u: users.username }).from(users).where(eq(users.id, otroId));
  if (!existe?.u) return { ok: false, error: "Ese usuario no existe." };
  const rel = await relacionCon(yoId, otroId);
  const [lo, hi] = par(yoId, otroId);
  const ahora = new Date();
  if (rel === "amigos") return { ok: false, error: "Ya son amigos." };
  if (rel === "enviada") return { ok: false, error: "Ya le mandaste la solicitud." };
  if (rel === "recibida") {
    await db.update(friendships).set({ status: "aceptada", acceptedAt: ahora }).where(and(eq(friendships.userLow, lo), eq(friendships.userHigh, hi)));
    return { ok: true, aceptada: true };
  }
  const { enviadas, amigos } = await misAmigos(yoId);
  if (amigos.length >= MAX_AMIGOS) return { ok: false, error: `Llegaste al máximo de ${MAX_AMIGOS} amigos.` };
  if (enviadas.length >= MAX_PENDIENTES_ENVIADAS) return { ok: false, error: "Tenés muchas solicitudes sin responder. Esperá a que te contesten." };
  try {
    await db.insert(friendships).values({ userLow: lo, userHigh: hi, requestedBy: yoId, status: "pendiente", createdAt: ahora });
  } catch {
    return { ok: false, error: "No se pudo mandar la solicitud." };
  }
  return { ok: true, aceptada: false };
}

export async function aceptarAmistad(yoId: number, otroId: number): Promise<boolean> {
  const [lo, hi] = par(yoId, otroId);
  const r = await db
    .update(friendships)
    .set({ status: "aceptada", acceptedAt: new Date() })
    .where(and(eq(friendships.userLow, lo), eq(friendships.userHigh, hi), eq(friendships.status, "pendiente"), eq(friendships.requestedBy, otroId)));
  return (r[0] as { affectedRows?: number }).affectedRows === 1;
}

/** Rechazar, cancelar lo enviado o dejar de ser amigos: en los tres casos se borra la fila. */
export async function quitarAmistad(yoId: number, otroId: number): Promise<void> {
  const [lo, hi] = par(yoId, otroId);
  await db.delete(friendships).where(and(eq(friendships.userLow, lo), eq(friendships.userHigh, hi)));
}

/** Lo que se muestra en el perfil público: puntajes de los minijuegos y el historial de desafíos. */
export async function datosDePerfil(userId: number) {
  const [puntajes, desafios] = await Promise.all([
    db.select({ juego: gameScores.juego, elo: gameScores.elo, jugadas: gameScores.jugadas, aciertos: gameScores.aciertos }).from(gameScores).where(eq(gameScores.userId, userId)),
    db
      .select()
      .from(duels)
      .where(and(eq(duels.status, "terminado"), or(eq(duels.challengerId, userId), eq(duels.opponentId, userId))))
      .orderBy(desc(duels.finishedAt))
      .limit(200),
  ]);
  const ganados = desafios.filter((d) => d.winnerId === userId).length;
  const empatados = desafios.filter((d) => d.winnerId === null).length;
  const perdidos = desafios.length - ganados - empatados;
  const recientes = desafios.slice(0, 5);
  const rivalIds = recientes.map((d) => (d.challengerId === userId ? d.opponentId : d.challengerId));
  const mapa = await personas(rivalIds);
  return {
    puntajes,
    duelos: { ganados, empatados, perdidos, total: desafios.length },
    recientes: recientes.map((d) => {
      const rivalId = d.challengerId === userId ? d.opponentId : d.challengerId;
      const yo = d.challengerId === userId ? d.scoreChallenger : d.scoreOpponent;
      const el = d.challengerId === userId ? d.scoreOpponent : d.scoreChallenger;
      return { id: d.id, rival: mapa.get(rivalId)?.usuario ?? "jugador", yo, el, resultado: d.winnerId === null ? "empate" : d.winnerId === userId ? "ganó" : "perdió" };
    }),
  };
}

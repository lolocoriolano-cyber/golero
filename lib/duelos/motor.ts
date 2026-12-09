/**
 * Motor del desafío «Escudos». Todo pasa en el servidor y dentro de una
 * transacción que bloquea la fila del desafío, así dos jugadores respondiendo
 * al mismo tiempo no se pisan.
 *
 * No hay un proceso que mueva el reloj: cada vez que alguien pregunta el
 * estado (o responde) se pone al día lo que haya vencido, con los horarios
 * guardados en la base. Por eso da igual quién consulte primero.
 *
 * La respuesta correcta no sale del servidor hasta que la ronda se cierra.
 */
import { and, asc, eq, inArray, or } from "drizzle-orm";
import { db } from "@/lib/db";
import { competitions, duelAnswers, duelRounds, duels, friendships, standings, teams, users } from "@/lib/db/schema";
import { preguntaParaDesafio, type Opcion, type Revelado } from "@/lib/juegos/opciones";
import {
  coincide,
  claveEquipo,
  CUENTA_MS,
  INVITACION_MS,
  MARGEN_MS,
  nombreSirve,
  PRESENCIA_MS,
  puntosPorAcierto,
  REVELA_MS,
  rondaMs,
  RONDAS,
  tipoDesafio,
  TIPOS_DESAFIO,
} from "./reglas";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
type Duelo = typeof duels.$inferSelect;

export type Jugador = { id: number; usuario: string; puntos: number };
export type RespuestaVista = { texto: string; acerto: boolean; puntos: number };
/** Lo visible de una pregunta de opciones (sin la respuesta). */
export type PreguntaVista = {
  enunciado: string;
  contexto: string[];
  datos?: Array<{ etiqueta: string; valor: string }>;
  opciones: Opcion[];
};

export type EstadoDuelo = {
  id: number;
  /** escudos | ganador | tabla | campana | mixto */
  kind: string;
  /** invitado | jugando | terminado | rechazado | cancelado | vencido */
  estado: string;
  /** espera | cuenta | pregunta | revelacion | fin */
  fase: "espera" | "cuenta" | "pregunta" | "revelacion" | "fin";
  soyDesafiante: boolean;
  yo: Jugador;
  rival: Jugador;
  ronda: number;
  total: number;
  msRestantes: number;
  escudo: string | null;
  /** Solo en los desafíos de opciones. */
  pregunta: PreguntaVista | null;
  yaRespondi: boolean;
  rivalRespondio: boolean;
  revelado: { respuesta: string; correctaId: string | null; lineas: string[]; mia: RespuestaVista | null; rival: RespuestaVista | null } | null;
  /** Solo al terminar: yo | rival | empate */
  ganador: "yo" | "rival" | "empate" | null;
  rondas: Array<{
    n: number;
    respuesta: string;
    escudo: string | null;
    enunciado: string | null;
    mia: RespuestaVista | null;
    rival: RespuestaVista | null;
  }> | null;
};

function leerJson<T>(crudo: string | null): T | null {
  if (!crudo) return null;
  try {
    return JSON.parse(crudo) as T;
  } catch {
    return null;
  }
}

/** Lo que se muestra de una ronda guardada. */
function vistaRonda(r: typeof duelRounds.$inferSelect) {
  const q = leerJson<PreguntaVista>(r.question);
  const rev = leerJson<Revelado>(r.reveal);
  if (q) {
    const lineas = [...(rev?.lineas ?? []), ...(rev?.fuente ? [`Fuente: ${rev.fuente}`] : [])];
    return { pregunta: q, escudo: null as string | null, respuesta: rev?.titulo ?? "", lineas };
  }
  return { pregunta: null, escudo: r.logoUrl, respuesta: r.teamName ?? "", lineas: [] as string[] };
}

const barajar = <T>(xs: T[]): T[] => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Pone al día lo que haya vencido y guarda. Hay que llamarla con la fila ya bloqueada. */
async function avanzar(tx: Tx, duelo: Duelo, ahora: Date): Promise<Duelo> {
  const d = { ...duelo };

  if (d.status === "invitado") {
    const sinPresencia = !d.challengerSeenAt || ahora.getTime() - d.challengerSeenAt.getTime() > PRESENCIA_MS;
    if (ahora.getTime() - d.createdAt.getTime() > INVITACION_MS) d.status = "vencido";
    else if (sinPresencia) d.status = "cancelado";
  }

  let vueltas = 0;
  while (d.status === "jugando" && d.roundStartedAt && vueltas++ < 30) {
    const inicio = d.roundStartedAt.getTime();
    if (!d.roundEndedAt) {
      if (ahora.getTime() < inicio) break;
      const resp = await tx
        .select()
        .from(duelAnswers)
        .where(and(eq(duelAnswers.duelId, d.id), eq(duelAnswers.n, d.currentRound)));
      const ambos = resp.length >= 2;
      const limite = inicio + rondaMs(d.kind);
      if (!ambos && ahora.getTime() < limite + MARGEN_MS) break;
      d.roundEndedAt = new Date(ambos ? Math.max(...resp.map((r) => r.answeredAt.getTime())) : limite);
      d.scoreChallenger += resp.filter((r) => r.userId === d.challengerId).reduce((s, r) => s + r.points, 0);
      d.scoreOpponent += resp.filter((r) => r.userId === d.opponentId).reduce((s, r) => s + r.points, 0);
    } else {
      const siguiente = d.roundEndedAt.getTime() + REVELA_MS;
      if (ahora.getTime() < siguiente) break;
      if (d.currentRound >= d.totalRounds) {
        d.status = "terminado";
        d.finishedAt = new Date(siguiente);
        d.winnerId = d.scoreChallenger === d.scoreOpponent ? null : d.scoreChallenger > d.scoreOpponent ? d.challengerId : d.opponentId;
      } else {
        d.currentRound += 1;
        d.roundStartedAt = new Date(siguiente);
        d.roundEndedAt = null;
      }
    }
  }

  await tx
    .update(duels)
    .set({
      status: d.status,
      currentRound: d.currentRound,
      roundStartedAt: d.roundStartedAt,
      roundEndedAt: d.roundEndedAt,
      scoreChallenger: d.scoreChallenger,
      scoreOpponent: d.scoreOpponent,
      winnerId: d.winnerId,
      finishedAt: d.finishedAt,
      challengerSeenAt: d.challengerSeenAt,
      opponentSeenAt: d.opponentSeenAt,
    })
    .where(eq(duels.id, d.id));
  return d;
}

async function nombres(tx: Tx, ids: number[]) {
  const filas = await tx.select({ id: users.id, username: users.username, displayName: users.displayName }).from(users).where(inArray(users.id, ids));
  const mapa = new Map(filas.map((f) => [f.id, f.username ?? f.displayName ?? "jugador"]));
  return (id: number) => mapa.get(id) ?? "jugador";
}

async function armar(tx: Tx, d: Duelo, yoId: number, ahora: Date): Promise<EstadoDuelo> {
  const soyDesafiante = d.challengerId === yoId;
  const rivalId = soyDesafiante ? d.opponentId : d.challengerId;
  const nombre = await nombres(tx, [yoId, rivalId]);
  const puntosYo = soyDesafiante ? d.scoreChallenger : d.scoreOpponent;
  const puntosRival = soyDesafiante ? d.scoreOpponent : d.scoreChallenger;

  const base: EstadoDuelo = {
    id: d.id,
    kind: d.kind,
    estado: d.status,
    fase: "espera",
    soyDesafiante,
    yo: { id: yoId, usuario: nombre(yoId), puntos: puntosYo },
    rival: { id: rivalId, usuario: nombre(rivalId), puntos: puntosRival },
    ronda: d.currentRound,
    total: d.totalRounds,
    msRestantes: 0,
    escudo: null,
    pregunta: null,
    yaRespondi: false,
    rivalRespondio: false,
    revelado: null,
    ganador: null,
    rondas: null,
  };

  if (d.status === "invitado") return base;

  const rondas = await tx.select().from(duelRounds).where(eq(duelRounds.duelId, d.id)).orderBy(asc(duelRounds.n));
  const respuestas = await tx.select().from(duelAnswers).where(eq(duelAnswers.duelId, d.id));
  const vista = (n: number, uid: number): RespuestaVista | null => {
    const r = respuestas.find((x) => x.n === n && x.userId === uid);
    if (!r) return null;
    // En las de opciones se guarda el id de la opción; se muestra su texto.
    const q = leerJson<PreguntaVista>(rondas.find((x) => x.n === n)?.question ?? null);
    const texto = q ? (q.opciones.find((o) => o.id === r.answer)?.texto ?? r.answer) : r.answer;
    return { texto, acerto: r.correct, puntos: r.points };
  };

  if (d.status !== "jugando") {
    if (d.status === "terminado") {
      base.fase = "fin";
      base.ganador = d.winnerId === null ? "empate" : d.winnerId === yoId ? "yo" : "rival";
      base.rondas = rondas.map((r) => {
        const v = vistaRonda(r);
        return { n: r.n, respuesta: v.respuesta, escudo: v.escudo, enunciado: v.pregunta?.enunciado ?? null, mia: vista(r.n, yoId), rival: vista(r.n, rivalId) };
      });
    } else base.fase = "fin";
    return base;
  }

  const actual = rondas.find((r) => r.n === d.currentRound);
  const inicio = d.roundStartedAt!.getTime();
  if (!d.roundEndedAt && ahora.getTime() < inicio) {
    base.fase = "cuenta";
    base.msRestantes = inicio - ahora.getTime();
    return base;
  }
  if (!actual) return base;
  const v = vistaRonda(actual);
  base.escudo = v.escudo;
  base.pregunta = v.pregunta;
  base.yaRespondi = !!vista(actual.n, yoId);
  base.rivalRespondio = !!vista(actual.n, rivalId);
  if (!d.roundEndedAt) {
    base.fase = "pregunta";
    base.msRestantes = Math.max(0, inicio + rondaMs(d.kind) - ahora.getTime());
  } else {
    base.fase = "revelacion";
    base.msRestantes = Math.max(0, d.roundEndedAt.getTime() + REVELA_MS - ahora.getTime());
    base.revelado = { respuesta: v.respuesta, correctaId: actual.correctId, lineas: v.lineas, mia: vista(actual.n, yoId), rival: vista(actual.n, rivalId) };
  }
  return base;
}

/** El estado del desafío para uno de los dos jugadores. null si no existe o no es suyo. */
export async function estadoDuelo(duelId: number, yoId: number): Promise<EstadoDuelo | null> {
  return db.transaction(async (tx) => {
    const [d] = await tx.select().from(duels).where(eq(duels.id, duelId)).for("update");
    if (!d || (d.challengerId !== yoId && d.opponentId !== yoId)) return null;
    const ahora = new Date();
    if (d.challengerId === yoId) d.challengerSeenAt = ahora;
    else d.opponentSeenAt = ahora;
    const al = await avanzar(tx, d, ahora);
    return armar(tx, al, yoId, ahora);
  });
}

export type ResultadoRespuesta = { ok: true; estado: EstadoDuelo } | { ok: false; error: string };

export async function responderDuelo(duelId: number, yoId: number, escrito: string): Promise<ResultadoRespuesta> {
  const texto = escrito.trim().slice(0, 80);
  if (!texto) return { ok: false, error: "Falta tu respuesta." };
  return db.transaction(async (tx) => {
    const [d] = await tx.select().from(duels).where(eq(duels.id, duelId)).for("update");
    if (!d || (d.challengerId !== yoId && d.opponentId !== yoId)) return { ok: false as const, error: "Ese desafío no existe." };
    const ahora = new Date();
    if (d.challengerId === yoId) d.challengerSeenAt = ahora;
    else d.opponentSeenAt = ahora;
    let al = await avanzar(tx, d, ahora);

    if (al.status !== "jugando" || al.roundEndedAt || !al.roundStartedAt) return { ok: false as const, error: "Esa ronda ya terminó." };
    const inicio = al.roundStartedAt.getTime();
    if (ahora.getTime() < inicio) return { ok: false as const, error: "Todavía no empezó la ronda." };
    const total = rondaMs(al.kind);
    if (ahora.getTime() >= inicio + total + MARGEN_MS) return { ok: false as const, error: "Se acabó el tiempo." };

    const [ya] = await tx
      .select({ n: duelAnswers.n })
      .from(duelAnswers)
      .where(and(eq(duelAnswers.duelId, al.id), eq(duelAnswers.n, al.currentRound), eq(duelAnswers.userId, yoId)));
    if (ya) return { ok: false as const, error: "Ya respondiste este escudo." };

    const [ronda] = await tx.select().from(duelRounds).where(and(eq(duelRounds.duelId, al.id), eq(duelRounds.n, al.currentRound)));
    if (!ronda) return { ok: false as const, error: "No se encontró la ronda." };
    const q = leerJson<PreguntaVista>(ronda.question);
    if (q && !q.opciones.some((o) => o.id === texto)) return { ok: false as const, error: "Esa opción no existe." };
    const acerto = q ? texto === ronda.correctId : coincide(texto, ronda.teamName ?? "");
    await tx.insert(duelAnswers).values({
      duelId: al.id,
      n: al.currentRound,
      userId: yoId,
      answer: texto,
      correct: acerto,
      points: acerto ? puntosPorAcierto(inicio + total - ahora.getTime(), total) : 0,
      answeredAt: ahora,
    });

    al = await avanzar(tx, al, ahora);
    return { ok: true as const, estado: await armar(tx, al, yoId, ahora) };
  });
}

/** Equipos conocidos y con escudo, de las competiciones principales, sin repetir nombre. */
async function sortearEscudos(cantidad: number) {
  const comps = await db.select({ id: competitions.id }).from(competitions).orderBy(asc(competitions.priority)).limit(25);
  if (comps.length === 0) return [];
  const filas = await db
    .selectDistinct({ id: teams.id, name: teams.name, logo: teams.logoUrl })
    .from(standings)
    .innerJoin(teams, eq(teams.id, standings.teamId))
    .where(inArray(standings.competitionId, comps.map((c) => c.id)));
  const vistos = new Set<string>();
  const posibles = barajar(filas).filter((f) => {
    if (!f.logo || !nombreSirve(f.name)) return false;
    const k = claveEquipo(f.name);
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
  return posibles.slice(0, cantidad) as Array<{ id: number; name: string; logo: string }>;
}

export const par = (a: number, b: number): [number, number] => (a < b ? [a, b] : [b, a]);

export async function sonAmigos(a: number, b: number): Promise<boolean> {
  const [lo, hi] = par(a, b);
  const [f] = await db
    .select({ s: friendships.status })
    .from(friendships)
    .where(and(eq(friendships.userLow, lo), eq(friendships.userHigh, hi)));
  return f?.s === "aceptada";
}

export type ResultadoCrear = { ok: true; id: number } | { ok: false; error: string };

export async function crearDuelo(yoId: number, amigoId: number, kind: string = "escudos"): Promise<ResultadoCrear> {
  if (!TIPOS_DESAFIO.some((t) => t.id === kind)) return { ok: false, error: "Ese tipo de desafío no existe." };
  if (yoId === amigoId) return { ok: false, error: "No podés desafiarte a vos mismo." };
  if (!(await sonAmigos(yoId, amigoId))) return { ok: false, error: "Solo podés desafiar a tus amigos." };
  const ahora = new Date();
  return db.transaction(async (tx) => {
    // Si ya hay uno abierto entre los dos, se vuelve a ese.
    const abiertos = await tx
      .select()
      .from(duels)
      .where(
        and(
          inArray(duels.status, ["invitado", "jugando"]),
          or(and(eq(duels.challengerId, yoId), eq(duels.opponentId, amigoId)), and(eq(duels.challengerId, amigoId), eq(duels.opponentId, yoId))),
        ),
      );
    for (const d of abiertos) {
      const al = await avanzar(tx, d, ahora);
      if (al.status === "invitado" || al.status === "jugando") return { ok: true as const, id: al.id };
    }
    const [r] = await tx.insert(duels).values({ challengerId: yoId, opponentId: amigoId, status: "invitado", kind, totalRounds: RONDAS, createdAt: ahora, challengerSeenAt: ahora }).$returningId();
    return { ok: true as const, id: r.id };
  });
}

type RondaNueva = typeof duelRounds.$inferInsert;

/** Arma las preguntas de un desafío de opciones, sin repetir ninguna. */
async function sortearPreguntas(kind: string, cantidad: number): Promise<Array<Omit<RondaNueva, "duelId" | "n">>> {
  const juegos = (kind === "mixto" ? ["ganador", "tabla", "campana"] : [kind]) as Array<"ganador" | "tabla" | "campana">;
  const vistas = new Set<string>();
  const filas: Array<Omit<RondaNueva, "duelId" | "n">> = [];
  for (let intento = 0; intento < cantidad * 6 && filas.length < cantidad; intento++) {
    const juego = juegos[Math.floor(Math.random() * juegos.length)];
    const g = await preguntaParaDesafio(juego);
    if (!g || vistas.has(g.ref)) continue;
    vistas.add(g.ref);
    const visible: PreguntaVista = { enunciado: g.enunciado, contexto: g.contexto, datos: g.datos, opciones: g.opciones };
    filas.push({ question: JSON.stringify(visible), correctId: g.correcta, reveal: JSON.stringify(g.revelado) });
  }
  return filas;
}

export async function aceptarDuelo(duelId: number, yoId: number): Promise<{ ok: true } | { ok: false; error: string }> {
  const [previo] = await db.select({ kind: duels.kind, opponentId: duels.opponentId, status: duels.status }).from(duels).where(eq(duels.id, duelId));
  if (!previo || previo.opponentId !== yoId) return { ok: false, error: "Ese desafío no existe." };
  const tipo = tipoDesafio(previo.kind);
  // Se sortea afuera de la transacción: no hace falta tener la fila bloqueada para eso.
  let sorteadas: Array<Omit<RondaNueva, "duelId" | "n">> = [];
  if (previo.status === "invitado") {
    if (tipo.id === "escudos") {
      const escudos = await sortearEscudos(RONDAS);
      sorteadas = escudos.map((e) => ({ teamId: e.id, teamName: e.name, logoUrl: e.logo }));
    } else sorteadas = await sortearPreguntas(tipo.id, RONDAS);
  }
  return db.transaction(async (tx) => {
    const [d] = await tx.select().from(duels).where(eq(duels.id, duelId)).for("update");
    if (!d || d.opponentId !== yoId) return { ok: false as const, error: "Ese desafío no existe." };
    const ahora = new Date();
    d.opponentSeenAt = ahora;
    const al = await avanzar(tx, d, ahora);
    if (al.status === "cancelado" || al.status === "vencido") return { ok: false as const, error: "Quien te desafió ya no está en la pantalla del desafío. Pedile que lo mande de nuevo." };
    if (al.status !== "invitado") return { ok: false as const, error: "Este desafío ya no está disponible." };
    if (sorteadas.length < RONDAS) {
      return {
        ok: false as const,
        error: tipo.id === "escudos" ? "Todavía no hay suficientes equipos con escudo cargados para jugar." : "Todavía no hay suficientes datos cargados para este desafío.",
      };
    }

    await tx.insert(duelRounds).values(sorteadas.map((r, i) => ({ ...r, duelId: d.id, n: i + 1 })));
    await tx
      .update(duels)
      .set({
        status: "jugando",
        startedAt: ahora,
        currentRound: 1,
        roundStartedAt: new Date(ahora.getTime() + CUENTA_MS),
        roundEndedAt: null,
        opponentSeenAt: ahora,
      })
      .where(eq(duels.id, d.id));
    return { ok: true as const };
  });
}

/** El rival rechaza, o quien desafió cancela. */
export async function cerrarInvitacion(duelId: number, yoId: number): Promise<void> {
  const [d] = await db.select().from(duels).where(eq(duels.id, duelId));
  if (!d || d.status !== "invitado") return;
  if (d.opponentId === yoId) await db.update(duels).set({ status: "rechazado" }).where(and(eq(duels.id, duelId), eq(duels.status, "invitado")));
  else if (d.challengerId === yoId) await db.update(duels).set({ status: "cancelado" }).where(and(eq(duels.id, duelId), eq(duels.status, "invitado")));
}

/** Invitaciones que me mandaron y siguen vigentes (quien desafía sigue en la pantalla). */
export async function invitacionesPara(yoId: number) {
  const filas = await db.select().from(duels).where(and(eq(duels.opponentId, yoId), eq(duels.status, "invitado")));
  const ahora = Date.now();
  const vigentes = filas.filter((d) => d.challengerSeenAt && ahora - d.challengerSeenAt.getTime() <= PRESENCIA_MS && ahora - d.createdAt.getTime() <= INVITACION_MS);
  if (vigentes.length === 0) return [];
  const quien = await db.select({ id: users.id, username: users.username }).from(users).where(inArray(users.id, vigentes.map((d) => d.challengerId)));
  return vigentes.map((d) => ({ id: d.id, de: quien.find((q) => q.id === d.challengerId)?.username ?? "jugador", tipo: tipoDesafio(d.kind).nombre }));
}

/** Un desafío en curso (para volver a él). */
export async function desafioEnCurso(yoId: number): Promise<number | null> {
  const [mio] = await db
    .select({ id: duels.id })
    .from(duels)
    .where(and(eq(duels.status, "jugando"), or(eq(duels.challengerId, yoId), eq(duels.opponentId, yoId))))
    .limit(1);
  return mio?.id ?? null;
}

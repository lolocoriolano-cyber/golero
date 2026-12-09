/**
 * Motor de los minijuegos de opciones.
 *
 * Las reglas de fondo, y los motivos:
 *
 * - La ficha se cobra al servir la pregunta, no al responder.
 * - Que se acabe el tiempo cuenta como error.
 * - La respuesta correcta nunca sale del servidor antes de contestar: se
 *   guarda en `quiz_rounds.correcta` y el navegador solo recibe las opciones.
 * - El reloj de la pantalla es solo para mostrar; el límite real es `venceEl`.
 *
 * Cada juego es un generador que arma la pregunta con datos reales de la
 * base: partidos históricos y de la API (`trivia_matches`) o tablas de
 * posiciones (`standings`). Nada se inventa: si no hay datos, el generador
 * devuelve null y la página lo dice.
 */
import { and, desc, eq, gt, lt, sql } from "drizzle-orm";
import { TZ } from "@/components/ui";
import { db } from "@/lib/db";
import { quizRounds } from "@/lib/db/schema";
import {
  juegoOpciones,
  type Opcion,
  type PreguntaOpciones,
  type ResolucionOpciones,
  type Revelado,
} from "./opciones-reglas";
import { FUENTES } from "./partidos-historicos";
import { ronda } from "@/lib/traducir";
import { anotar, cobrarFicha, puntajeDe } from "./puntaje";

export * from "./opciones-reglas";

/** Margen para que no pierda quien tiene internet lenta. */
const MARGEN_MS = 3000;

type Generada = {
  ref: string;
  contexto: string[];
  enunciado: string;
  datos?: PreguntaOpciones["datos"];
  opciones: Opcion[];
  correcta: string;
  revelado: Revelado;
};

/** Lo que se guarda en `pregunta`: todo lo visible, sin la respuesta. */
type Guardada = Pick<Generada, "contexto" | "enunciado" | "datos" | "opciones">;

const filasDe = <T>(res: unknown): T[] => ((res as unknown as Array<T[]>)[0] ?? []) as T[];

const fechaCorta = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", year: "numeric", timeZone: TZ });

function mezclar<T>(lista: T[]): T[] {
  const a = [...lista];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function nombreFuente(clave: string): string {
  if (clave === "api") return "API de Highlightly";
  return FUENTES[clave]?.nombre ?? clave;
}

// ---------------------------------------------------------------------------
// «¿Quién ganó?»
// ---------------------------------------------------------------------------

type FilaTrivia = {
  id: number;
  equipo_a: string;
  equipo_b: string;
  goles_a: number;
  goles_b: number;
  competicion: string;
  instancia: string;
  anio: number;
  sede: string | null;
  nota: string | null;
  fuente: string;
};

async function generarGanador(userId: number): Promise<Generada | null> {
  // Primero uno que no haya jugado; si ya los jugó todos, cualquiera.
  for (const evitarRepetidos of [true, false]) {
    const filtro = evitarRepetidos
      ? sql`WHERE NOT EXISTS (
          SELECT 1 FROM quiz_rounds q
          WHERE q.user_id = ${userId} AND q.juego = 'ganador' AND q.ref = CONCAT('t:', t.id))`
      : sql``;
    const filas = filasDe<FilaTrivia>(
      await db.execute(
        sql`SELECT id, equipo_a, equipo_b, goles_a, goles_b, competicion, instancia, anio, sede, nota, fuente
            FROM trivia_matches t ${filtro} ORDER BY RAND() LIMIT 1`,
      ),
    );
    const m = filas[0];
    if (!m) continue;

    // En orden al azar: en los históricos el ganador suele estar primero.
    const invertir = Math.random() < 0.5;
    const [eq1, g1, eq2, g2] = invertir
      ? [m.equipo_b, m.goles_b, m.equipo_a, m.goles_a]
      : [m.equipo_a, m.goles_a, m.equipo_b, m.goles_b];
    const correcta = g1 > g2 ? "1" : g1 < g2 ? "2" : "x";

    const contexto = [`${m.competicion} · ${ronda(m.instancia)} · ${m.anio}`];
    if (m.sede) contexto.push(m.sede);

    return {
      ref: `t:${m.id}`,
      contexto,
      enunciado: "¿Quién ganó?",
      opciones: [
        { id: "1", texto: eq1 },
        { id: "x", texto: "Empate" },
        { id: "2", texto: eq2 },
      ],
      correcta,
      revelado: {
        titulo: `${eq1} ${g1} — ${g2} ${eq2}`,
        lineas: m.nota ? [m.nota] : [],
        fuente: nombreFuente(m.fuente),
      },
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// Tablas de posiciones: «¿Quién tiene más puntos?» y «¿De quién es esta campaña?»
// ---------------------------------------------------------------------------

type FilaTabla = {
  competition_id: number;
  competicion: string;
  season: number;
  group_name: string;
  team_id: number;
  equipo: string;
  escudo: string | null;
  position: number;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goals_for: number;
  goals_against: number;
  fetched_at: Date;
};

type ClaveTabla = { competition_id: number; season: number; group_name: string };

/**
 * Tablas con al menos `minimo` equipos, de la temporada más nueva de cada
 * competición. Vienen mezcladas para que cada pregunta salga de una tabla
 * distinta.
 */
async function tablasDisponibles(minimo: number, minJugados: number): Promise<ClaveTabla[]> {
  const filas = filasDe<ClaveTabla>(
    await db.execute(sql`
      SELECT s.competition_id, s.season, s.group_name
      FROM standings s
      WHERE s.season = (SELECT MAX(s2.season) FROM standings s2 WHERE s2.competition_id = s.competition_id)
        AND s.played >= ${minJugados}
      GROUP BY s.competition_id, s.season, s.group_name
      HAVING COUNT(*) >= ${minimo}
    `),
  );
  return mezclar(filas);
}

async function leerTabla(t: ClaveTabla): Promise<FilaTabla[]> {
  return filasDe<FilaTabla>(
    await db.execute(sql`
      SELECT s.competition_id, c.name AS competicion, s.season, s.group_name, s.team_id,
             tm.name AS equipo, tm.logo_url AS escudo, s.position, s.points, s.played,
             s.wins, s.draws, s.losses, s.goals_for, s.goals_against, s.fetched_at
      FROM standings s
        JOIN competitions c ON c.id = s.competition_id
        JOIN teams tm ON tm.id = s.team_id
      WHERE s.competition_id = ${t.competition_id} AND s.season = ${t.season} AND s.group_name = ${t.group_name}
      ORDER BY s.position
    `),
  );
}

/** Refs que el usuario vio en los últimos días, para no repetirle lo mismo enseguida. */
async function vistosRecientes(userId: number, juego: string, dias: number): Promise<Set<string>> {
  const desde = new Date(Date.now() - dias * 24 * 60 * 60 * 1000);
  const filas = await db
    .select({ ref: quizRounds.ref })
    .from(quizRounds)
    .where(and(eq(quizRounds.userId, userId), eq(quizRounds.juego, juego), gt(quizRounds.servidaEl, desde)));
  return new Set(filas.map((f) => f.ref));
}

function contextoTabla(f: FilaTabla): string[] {
  const titulo = f.group_name ? `${f.competicion} · ${f.group_name}` : f.competicion;
  const actualizada = new Date(f.fetched_at);
  return [`${titulo} · Temporada ${f.season}`, `Tabla actualizada el ${fechaCorta.format(actualizada)}`];
}

const lineaTabla = (f: FilaTabla) =>
  `${f.position}.º ${f.equipo} · ${f.points} pts en ${f.played} PJ (${f.wins}G ${f.draws}E ${f.losses}P, ${f.goals_for}-${f.goals_against})`;

async function generarTabla(userId: number): Promise<Generada | null> {
  const vistos = await vistosRecientes(userId, "tabla", 3);
  const tablas = await tablasDisponibles(4, 1);

  for (const pasada of [true, false]) {
    for (const t of tablas.slice(0, 8)) {
      const filas = (await leerTabla(t)).filter((f) => f.played >= 1);
      const parejas: Array<[FilaTabla, FilaTabla]> = [];
      for (let i = 0; i < filas.length; i++) {
        for (let j = i + 1; j < filas.length; j++) {
          if (filas[i].points === filas[j].points) continue;
          const [x, y] = filas[i].team_id < filas[j].team_id ? [filas[i], filas[j]] : [filas[j], filas[i]];
          const ref = `tb:${t.competition_id}:${t.season}:${x.team_id}-${y.team_id}`;
          if (pasada && vistos.has(ref)) continue;
          parejas.push([filas[i], filas[j]]);
        }
      }
      if (parejas.length === 0) continue;

      const [p, q] = mezclar(parejas[Math.floor(Math.random() * parejas.length)]);
      const [x, y] = p.team_id < q.team_id ? [p, q] : [q, p];
      const arriba = p.points > q.points ? p : q;

      return {
        ref: `tb:${t.competition_id}:${t.season}:${x.team_id}-${y.team_id}`,
        contexto: contextoTabla(p),
        enunciado: "¿Cuál de los dos tiene más puntos?",
        opciones: [
          { id: String(p.team_id), texto: p.equipo, escudo: p.escudo },
          { id: String(q.team_id), texto: q.equipo, escudo: q.escudo },
        ],
        correcta: String(arriba.team_id),
        revelado: {
          titulo: `${arriba.equipo}, con ${arriba.points} puntos`,
          lineas: [lineaTabla(p.position < q.position ? p : q), lineaTabla(p.position < q.position ? q : p)],
          fuente: "API de Highlightly",
        },
      };
    }
  }
  return null;
}

const firmaCampana = (f: FilaTabla) =>
  [f.played, f.wins, f.draws, f.losses, f.goals_for, f.goals_against, f.points].join("-");

async function generarCampana(userId: number): Promise<Generada | null> {
  const vistos = await vistosRecientes(userId, "campana", 7);
  const tablas = await tablasDisponibles(4, 3);

  for (const pasada of [true, false]) {
    for (const t of tablas.slice(0, 8)) {
      const filas = (await leerTabla(t)).filter((f) => f.played >= 3);
      if (filas.length < 4) continue;

      const candidatos = mezclar(filas).filter(
        (f) => !pasada || !vistos.has(`cp:${t.competition_id}:${t.season}:${f.team_id}:${f.played}`),
      );

      for (const objetivo of candidatos) {
        // Las otras opciones no pueden tener exactamente la misma campaña:
        // si no, habría dos respuestas correctas.
        const otros = mezclar(filas.filter((f) => f.team_id !== objetivo.team_id && firmaCampana(f) !== firmaCampana(objetivo)));
        if (otros.length < 3) continue;

        const opciones = mezclar([objetivo, ...otros.slice(0, 3)]).map((f) => ({
          id: String(f.team_id),
          texto: f.equipo,
          escudo: f.escudo,
        }));

        return {
          ref: `cp:${t.competition_id}:${t.season}:${objetivo.team_id}:${objetivo.played}`,
          contexto: contextoTabla(objetivo),
          enunciado: "¿De quién es esta campaña?",
          datos: [
            { etiqueta: "PJ", valor: String(objetivo.played) },
            { etiqueta: "G", valor: String(objetivo.wins) },
            { etiqueta: "E", valor: String(objetivo.draws) },
            { etiqueta: "P", valor: String(objetivo.losses) },
            { etiqueta: "GF", valor: String(objetivo.goals_for) },
            { etiqueta: "GC", valor: String(objetivo.goals_against) },
            { etiqueta: "Pts", valor: String(objetivo.points) },
          ],
          opciones,
          correcta: String(objetivo.team_id),
          revelado: {
            titulo: `Es ${objetivo.equipo}, ${objetivo.position}.º en la tabla`,
            lineas: [lineaTabla(objetivo)],
            fuente: "API de Highlightly",
          },
        };
      }
    }
  }
  return null;
}

const GENERADORES: Record<string, (userId: number) => Promise<Generada | null>> = {
  ganador: generarGanador,
  tabla: generarTabla,
  campana: generarCampana,
};

/**
 * Una pregunta suelta para los desafíos entre amigos. No mira el historial de
 * nadie (userId 0 no jugó nada) y no guarda nada: quien la use guarda lo suyo.
 */
export async function preguntaParaDesafio(juego: "ganador" | "tabla" | "campana") {
  return GENERADORES[juego](0);
}

export type PreguntaDesafio = NonNullable<Awaited<ReturnType<typeof preguntaParaDesafio>>>;

// ---------------------------------------------------------------------------
// Jugadas
// ---------------------------------------------------------------------------

/** Cierra como error las jugadas a las que se les acabó el tiempo. */
export async function cerrarVencidas(userId: number, juego: string): Promise<number> {
  const def = juegoOpciones(juego);
  if (!def) return 0;
  const ahora = new Date();
  const vencidas = await db
    .select({ id: quizRounds.id })
    .from(quizRounds)
    .where(
      and(
        eq(quizRounds.userId, userId),
        eq(quizRounds.juego, juego),
        eq(quizRounds.estado, "abierta"),
        lt(quizRounds.venceEl, ahora),
      ),
    );

  let cerradas = 0;
  for (const v of vencidas) {
    const delta = -def.castigo;
    const upd = await db
      .update(quizRounds)
      .set({ estado: "vencida", respondidaEl: ahora, acerto: false, eloDelta: delta })
      .where(and(eq(quizRounds.id, v.id), eq(quizRounds.estado, "abierta")));
    if (((upd as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0) > 0) {
      await anotar(db, juego, userId, delta, false, ahora);
      cerradas++;
    }
  }
  return cerradas;
}

/** La pregunta abierta de ese juego, si todavía está a tiempo. */
export async function rondaAbierta(userId: number, juego: string): Promise<PreguntaOpciones | null> {
  const filas = await db
    .select({ id: quizRounds.id, pregunta: quizRounds.pregunta, venceEl: quizRounds.venceEl })
    .from(quizRounds)
    .where(and(eq(quizRounds.userId, userId), eq(quizRounds.juego, juego), eq(quizRounds.estado, "abierta")))
    .orderBy(desc(quizRounds.id))
    .limit(1);

  const r = filas[0];
  if (!r) return null;
  const restaMs = r.venceEl.getTime() - Date.now();
  if (restaMs <= 0) return null;

  const p = JSON.parse(r.pregunta) as Guardada;
  return {
    rondaId: r.id,
    juego,
    contexto: p.contexto,
    enunciado: p.enunciado,
    datos: p.datos,
    opciones: p.opciones,
    restaMs: Math.max(0, restaMs - MARGEN_MS),
  };
}

export type InicioRonda = { ok: true; rondaId: number } | { ok: false; error: string };

/** Arma la pregunta, cobra la ficha y abre la jugada. */
export async function nuevaRonda(userId: number, juego: string): Promise<InicioRonda> {
  const def = juegoOpciones(juego);
  const generar = GENERADORES[juego];
  if (!def || !generar) return { ok: false, error: "Ese juego no existe." };

  const yaAbierta = await rondaAbierta(userId, juego);
  if (yaAbierta) return { ok: true, rondaId: yaAbierta.rondaId };

  const g = await generar(userId);
  if (!g) return { ok: false, error: "Todavía no tenemos datos para armar preguntas de este juego." };

  const ahora = new Date();
  const vence = new Date(ahora.getTime() + def.segundos * 1000 + MARGEN_MS);
  const guardada: Guardada = { contexto: g.contexto, enunciado: g.enunciado, datos: g.datos, opciones: g.opciones };

  return db.transaction(async (tx) => {
    const problema = await cobrarFicha(tx, userId, ahora);
    if (problema) return { ok: false as const, error: problema };

    const res = await tx.insert(quizRounds).values({
      userId,
      juego,
      ref: g.ref,
      pregunta: JSON.stringify(guardada),
      correcta: g.correcta,
      revelado: JSON.stringify(g.revelado),
      servidaEl: ahora,
      venceEl: vence,
    });
    const id = (res as unknown as Array<{ insertId?: number }>)[0]?.insertId;
    if (!id) return { ok: false as const, error: "No se pudo abrir la jugada." };
    return { ok: true as const, rondaId: Number(id) };
  });
}

function resolucionDe(
  fila: typeof quizRounds.$inferSelect,
  eloNuevo: number,
): ResolucionOpciones {
  const p = JSON.parse(fila.pregunta) as Guardada;
  return {
    acerto: Boolean(fila.acerto),
    porTiempo: fila.estado === "vencida",
    respuesta: fila.respuesta,
    correcta: fila.correcta,
    opciones: p.opciones,
    contexto: p.contexto,
    enunciado: p.enunciado,
    revelado: JSON.parse(fila.revelado) as Revelado,
    eloDelta: fila.eloDelta ?? 0,
    eloNuevo,
  };
}

/** Corrige la respuesta y mueve el ELO. */
export async function responder(
  userId: number,
  rondaId: number,
  opcion: string | null,
  avisoDeTiempo = false,
): Promise<ResolucionOpciones | null> {
  const ahora = new Date();
  const filas = await db
    .select()
    .from(quizRounds)
    .where(and(eq(quizRounds.id, rondaId), eq(quizRounds.userId, userId), eq(quizRounds.estado, "abierta")))
    .limit(1);
  const ronda = filas[0];
  if (!ronda) return null;

  const def = juegoOpciones(ronda.juego);
  if (!def) return null;

  // El reloj del servidor manda; el aviso del navegador solo puede cerrar antes.
  const aTiempo = ahora.getTime() <= ronda.venceEl.getTime() && !avisoDeTiempo;
  const acerto = aTiempo && opcion !== null && opcion === ronda.correcta;
  const delta = acerto ? def.premio : -def.castigo;
  const respuesta = aTiempo ? opcion : null;

  // El WHERE repite el estado: si llegan dos respuestas juntas, solo una anota.
  const upd = await db
    .update(quizRounds)
    .set({
      estado: aTiempo ? "respondida" : "vencida",
      respondidaEl: ahora,
      respuesta,
      acerto,
      eloDelta: delta,
    })
    .where(and(eq(quizRounds.id, rondaId), eq(quizRounds.estado, "abierta")));
  if (((upd as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0) === 0) return null;

  const eloNuevo = await anotar(db, ronda.juego, userId, delta, acerto, ahora);
  return resolucionDe(
    { ...ronda, estado: aTiempo ? "respondida" : "vencida", respuesta, acerto, eloDelta: delta },
    eloNuevo,
  );
}

/** La última jugada cerrada de ese juego, para mostrar cómo le fue al volver. */
export async function ultimaJugada(userId: number, juego: string): Promise<ResolucionOpciones | null> {
  const filas = await db
    .select()
    .from(quizRounds)
    .where(and(eq(quizRounds.userId, userId), eq(quizRounds.juego, juego)))
    .orderBy(desc(quizRounds.id))
    .limit(1);
  const f = filas[0];
  if (!f || f.estado === "abierta") return null;
  const { elo } = await puntajeDe(userId, juego);
  return resolucionDe(f, elo);
}

/** ¿Hay datos para armar preguntas? Para avisar en la página en vez de fallar al jugar. */
export async function hayDatos(juego: string): Promise<boolean> {
  if (juego === "ganador") {
    const f = filasDe<{ n: number }>(await db.execute(sql`SELECT COUNT(*) AS n FROM trivia_matches`));
    return Number(f[0]?.n ?? 0) > 0;
  }
  if (juego === "tabla") return (await tablasDisponibles(4, 1)).length > 0;
  if (juego === "campana") return (await tablasDisponibles(4, 3)).length > 0;
  return false;
}

export { puntajeDe };

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { remaining } from "@/lib/api/budget";
import { importarDesdeApi } from "@/lib/juegos/cargar";
import { actualizarNoticias } from "@/lib/noticias";
import { completarDescripciones, completarWikidata } from "@/lib/wikidata";
import { elegirTarea, repartoActual, TAREAS, type Tarea } from "@/lib/planificador";
import {
  competicionMasVieja,
  completarLogos,
  diaUtc,
  discoverCompetitions,
  runTask,
  syncLive,
  syncEventos,
  syncHistorico,
  syncMatchesForDate,
  syncMatchesPorLiga,
  syncStandings,
  syncTemporada,
  syncPlanteles,
  syncFormaciones,
} from "@/lib/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 110; // el servidor corta la petición a los 120 s

function claveValida(req: Request): boolean {
  const esperada = process.env.CRON_SECRET;
  if (!esperada) return false;

  const url = new URL(req.url);
  const recibida = req.headers.get("x-cron-key") ?? url.searchParams.get("key") ?? "";

  const a = Buffer.from(recibida);
  const b = Buffer.from(esperada);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

async function correr(tarea: Tarea, grande: boolean) {
  const hoy = diaUtc(0);

  switch (tarea) {
    case "discover":
      return runTask("discover", (c) => discoverCompetitions(c));
    case "matches":
      if (!grande) return runTask("matches", (c) => syncMatchesForDate(hoy, c));
      // Hoy y mañana (en UTC, los partidos de la noche argentina caen al día
      // siguiente). En las primeras horas del día, también ayer, para cerrar
      // los resultados de los partidos que terminaron pasada la medianoche.
      return runTask("matches", async (c) => {
        const dias = [diaUtc(0), diaUtc(1)];
        if (new Date().getUTCHours() < 6) dias.push(diaUtc(-1));
        const res = [];
        for (const d of dias) res.push(await syncMatchesPorLiga(d, c));
        return res;
      });
    case "live":
      return runTask("live", (c) => syncLive(c, grande ? 15 : 6));
    case "historico":
      return runTask("historico", (c) =>
        syncHistorico(c, grande ? { atras: 120, adelante: 45, porCorrida: 2, porLiga: true } : {}),
      );
    case "eventos":
      return runTask("eventos", (c) => syncEventos(c, grande ? 15 : 4));
    case "formaciones":
      return runTask("formaciones", (c) => syncFormaciones(c));
    case "planteles":
      return runTask("planteles", (c) => syncPlanteles(c));
    case "temporada":
      return runTask("temporada", (c) => syncTemporada(c));
    case "standings": {
      const comp = await competicionMasVieja();
      if (!comp) return { ok: true as const, resultado: "no hay competiciones cargadas", requests: 0 };
      const season = comp.season ?? new Date().getUTCFullYear();
      return runTask("standings", async (c) => {
        // De paso, los logos que falten (no gasta nada si ya están todos).
        const logos = await completarLogos(c);
        return { tabla: await syncStandings(comp.id, season, c), logos };
      });
    }
  }
}

/**
 * Con un plan grande, una vuelta del cron corre varias tareas seguidas, hasta
 * este tiempo: así el vivo de cada minuto no deja sin turno a las tablas o a
 * los partidos del día. El servidor corta la petición a los 120 segundos.
 */
const TIEMPO_POR_VUELTA_MS = 45_000;

export async function GET(req: Request) {
  if (!claveValida(req)) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }

  const pedida = new URL(req.url).searchParams.get("task") ?? "auto";
  if (pedida !== "auto" && !TAREAS.includes(pedida as Tarea)) {
    return NextResponse.json({ error: `tarea desconocida: ${pedida}` }, { status: 400 });
  }

  const { grande } = await repartoActual();
  const inicio = Date.now();
  const corridas: Array<{ tarea: Tarea } & Awaited<ReturnType<typeof correr>>> = [];

  if (pedida !== "auto") {
    const tarea = pedida as Tarea;
    corridas.push({ tarea, ...(await correr(tarea, grande)) });
  } else {
    // Plan gratis: una tarea por vuelta, como siempre. Plan grande: todas las
    // que estén atrasadas, mientras quede tiempo.
    const hechas: Tarea[] = [];
    do {
      const tarea = await elegirTarea(hechas);
      if (!tarea) break;
      hechas.push(tarea);
      corridas.push({ tarea, ...(await correr(tarea, grande)) });
    } while (grande && Date.now() - inicio < TIEMPO_POR_VUELTA_MS);
  }

  if (corridas.length === 0) {
    return NextResponse.json({
      tarea: null,
      motivo: "sin presupuesto o nada atrasado",
      quedan: await remaining(),
    });
  }

  // Pasa al minijuego los partidos nuevos que ya terminaron. No gasta
  // consultas de la API: es una copia dentro de la misma base.
  let alJuego = 0;
  try {
    alJuego = (await importarDesdeApi()).copiados;
  } catch (e) {
    console.error("importarDesdeApi", e);
  }

  // Fundación y estadios desde Wikidata, de a pocos clubes por vuelta. No
  // gasta consultas de Highlightly. Solo si quedó tiempo en esta vuelta.
  let wikidata: Awaited<ReturnType<typeof completarWikidata>> | string = [];
  let descripciones: Awaited<ReturnType<typeof completarDescripciones>> | string | null = null;
  if (pedida === "auto" && Date.now() - inicio < 70_000) {
    try {
      wikidata = await completarWikidata(3);
    } catch (e) {
      wikidata = e instanceof Error ? e.message : String(e);
    }
    try {
      descripciones = await completarDescripciones(3);
    } catch (e) {
      descripciones = e instanceof Error ? e.message : String(e);
    }
  }

  // Titulares de los diarios (RSS), cada 20 minutos. No gasta consultas de Highlightly.
  let noticias: Awaited<ReturnType<typeof actualizarNoticias>> | string | null = null;
  if (pedida === "auto" && Date.now() - inicio < 80_000) {
    try {
      noticias = await actualizarNoticias();
    } catch (e) {
      noticias = e instanceof Error ? e.message : String(e);
    }
  }

  // `tarea` y los campos de la primera corrida quedan arriba, como antes, para
  // no romper a quien lea la respuesta; el detalle de todas va en `corridas`.
  return NextResponse.json({
    ...corridas[0],
    corridas,
    planGrande: grande,
    alJuego,
    wikidata,
    descripciones,
    noticias,
    quedan: await remaining(),
  });
}

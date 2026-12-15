import { timingSafeEqual } from "node:crypto";
import { publicarEnInstagram } from "@/lib/instagram/publicar";
import { NextResponse } from "next/server";
import { remaining } from "@/lib/api/budget";
import { importarDesdeApi } from "@/lib/juegos/cargar";
import { actualizarNoticias } from "@/lib/noticias";
import { completarDescripciones, completarWikidata } from "@/lib/wikidata";
import { completarEscudosCampeones } from "@/lib/campeones/escudos";
import { elegirTarea, repartoActual, TAREAS, type Tarea } from "@/lib/planificador";

import { correr } from "@/lib/tareas";
import { aplicarLogosPropios } from "@/lib/sync";
import { sincronizarEspn } from "@/lib/espn";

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

  // Logos propios (lib/site.ts) sobre los de la API: no gasta consultas.
  try {
    await aplicarLogosPropios();
  } catch (e) {
    console.error("aplicarLogosPropios", e);
  }

  // Ligas que Highlightly no tiene (B Metro), desde ESPN, a lo sumo una vez
  // por hora. Va antes de las tareas de Highlightly: al final de la vuelta casi
  // nunca quedaba tiempo y no corría. Tarda pocos segundos y no gasta
  // consultas de Highlightly.
  let espn: Awaited<ReturnType<typeof sincronizarEspn>> | string = null;
  if (pedida === "auto") {
    try {
      espn = await sincronizarEspn();
    } catch (e) {
      espn = e instanceof Error ? e.message : String(e);
    }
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

  // Sin tareas de la API, la vuelta sigue igual: Wikidata y los diarios no
  // gastan consultas de Highlightly y antes se quedaban sin turno.
  const sinTareas = corridas.length === 0;

  // Pasa al minijuego los partidos nuevos que ya terminaron. No gasta
  // consultas de la API: es una copia dentro de la misma base.
  let alJuego = 0;
  if (!sinTareas) {
    try {
      alJuego = (await importarDesdeApi()).copiados;
    } catch (e) {
      console.error("importarDesdeApi", e);
    }
  }

  // Fundación y estadios desde Wikidata. No gasta consultas de Highlightly:
  // se completan todos los clubes que entren en el tiempo que queda de la
  // vuelta (hasta 15), en lugar de 3 fijos, que tardaban meses en llegar a
  // los casi 2.000 equipos de la base.
  let wikidata: Awaited<ReturnType<typeof completarWikidata>> | string = [];
  let descripciones: Awaited<ReturnType<typeof completarDescripciones>> | string | null = null;
  if (pedida === "auto" && Date.now() - inicio < 60_000) {
    try {
      wikidata = await completarWikidata(15, 60_000 - (Date.now() - inicio));
    } catch (e) {
      wikidata = e instanceof Error ? e.message : String(e);
    }
    try {
      descripciones = await completarDescripciones(5);
    } catch (e) {
      descripciones = e instanceof Error ? e.message : String(e);
    }
  }

  // Escudos de campeones que no son equipos de Golero (gasta unas pocas consultas por vuelta).
  let escudos: Awaited<ReturnType<typeof completarEscudosCampeones>> | string | null = null;
  if (pedida === "auto" && Date.now() - inicio < 70_000) {
    try {
      escudos = await completarEscudosCampeones(8);
    } catch (e) {
      escudos = e instanceof Error ? e.message : String(e);
    }
  }

  // Titulares de los diarios (RSS), cada 20 minutos. No gasta consultas de Highlightly.
  let noticias: Awaited<ReturnType<typeof actualizarNoticias>> | string | null = null;
  if (pedida === "auto" && Date.now() - inicio < 75_000) {
    try {
      noticias = await actualizarNoticias();
    } catch (e) {
      noticias = e instanceof Error ? e.message : String(e);
    }
  }

  // Instagram: publica resultados, goles, previas y campeones apenas pasan
  // (lib/instagram/publicar.ts). No gasta consultas de Highlightly.
  let instagram: Awaited<ReturnType<typeof publicarEnInstagram>> | string | null = null;
  if (pedida === "auto" && Date.now() - inicio < 85_000) {
    try {
      instagram = await publicarEnInstagram(Math.min(25_000, 100_000 - (Date.now() - inicio)));
    } catch (e) {
      instagram = e instanceof Error ? e.message : String(e);
    }
  }

  // `tarea` y los campos de la primera corrida quedan arriba, como antes, para
  // no romper a quien lea la respuesta; el detalle de todas va en `corridas`.
  if (sinTareas) {
    return NextResponse.json({
      tarea: null,
      motivo: "sin presupuesto o nada atrasado",
      espn,
      wikidata,
      descripciones,
      escudos,
      noticias,
      instagram,
      quedan: await remaining(),
    });
  }

  return NextResponse.json({
    ...corridas[0],
    corridas,
    planGrande: grande,
    alJuego,
    espn,
    wikidata,
    descripciones,
    noticias,
    instagram,
    quedan: await remaining(),
  });
}

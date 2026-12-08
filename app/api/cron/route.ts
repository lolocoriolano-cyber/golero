import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { remaining } from "@/lib/api/budget";
import { importarDesdeApi } from "@/lib/juegos/cargar";
import { elegirTarea, TAREAS, type Tarea } from "@/lib/planificador";
import {
  competicionMasVieja,
  discoverCompetitions,
  runTask,
  syncLive,
  syncEventos,
  syncHistorico,
  syncMatchesForDate,
  syncStandings,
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

async function correr(tarea: Tarea) {
  const hoy = new Date().toISOString().slice(0, 10);

  switch (tarea) {
    case "discover":
      return runTask("discover", (c) => discoverCompetitions(c));
    case "matches":
      return runTask("matches", (c) => syncMatchesForDate(hoy, c));
    case "live":
      return runTask("live", (c) => syncLive(c));
    case "historico":
      return runTask("historico", (c) => syncHistorico(c));
    case "eventos":
      return runTask("eventos", (c) => syncEventos(c));
    case "standings": {
      const comp = await competicionMasVieja();
      if (!comp) return { ok: true as const, resultado: "no hay competiciones cargadas", requests: 0 };
      const season = comp.season ?? new Date().getUTCFullYear();
      return runTask("standings", (c) => syncStandings(comp.id, season, c));
    }
  }
}

export async function GET(req: Request) {
  if (!claveValida(req)) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }

  const pedida = new URL(req.url).searchParams.get("task") ?? "auto";
  if (pedida !== "auto" && !TAREAS.includes(pedida as Tarea)) {
    return NextResponse.json({ error: `tarea desconocida: ${pedida}` }, { status: 400 });
  }

  const tarea = pedida === "auto" ? await elegirTarea() : (pedida as Tarea);
  if (!tarea) {
    return NextResponse.json({
      tarea: null,
      motivo: "sin presupuesto o nada atrasado",
      quedan: await remaining(),
    });
  }

  const resultado = await correr(tarea);

  // Pasa al minijuego los partidos nuevos que ya terminaron. No gasta
  // consultas de la API: es una copia dentro de la misma base.
  let alJuego = 0;
  try {
    alJuego = (await importarDesdeApi()).copiados;
  } catch (e) {
    console.error("importarDesdeApi", e);
  }

  return NextResponse.json({ tarea, ...resultado, alJuego, quedan: await remaining() });
}

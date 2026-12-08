import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { remaining } from "@/lib/api/budget";
import {
  competicionMasVieja,
  competicionesEnJuego,
  discoverCompetitions,
  runTask,
  syncLive,
  syncMatchesForDate,
  syncStandings,
} from "@/lib/sync";

export const dynamic = "force-dynamic";
export const maxDuration = 110; // el servidor corta la petición a los 120 s

const TAREAS = ["discover", "matches", "live", "standings", "auto"] as const;
type Tarea = (typeof TAREAS)[number];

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

async function elegir(): Promise<Exclude<Tarea, "auto"> | null> {
  if ((await remaining()) <= 4) return null;
  if ((await competicionesEnJuego()).length > 0) return "live";
  return "matches";
}

export async function GET(req: Request) {
  if (!claveValida(req)) {
    return NextResponse.json({ error: "no autorizado" }, { status: 401 });
  }

  const pedida = (new URL(req.url).searchParams.get("task") ?? "auto") as Tarea;
  if (!TAREAS.includes(pedida)) {
    return NextResponse.json({ error: `tarea desconocida: ${pedida}` }, { status: 400 });
  }

  const tarea = pedida === "auto" ? await elegir() : pedida;
  if (!tarea) {
    return NextResponse.json({ tarea: null, motivo: "sin presupuesto o nada que hacer", quedan: await remaining() });
  }

  const hoy = new Date().toISOString().slice(0, 10);
  let resultado;

  switch (tarea) {
    case "discover":
      resultado = await runTask("discover", (c) => discoverCompetitions(c));
      break;
    case "matches":
      resultado = await runTask("matches", (c) => syncMatchesForDate(hoy, c));
      break;
    case "live":
      resultado = await runTask("live", (c) => syncLive(c));
      break;
    case "standings": {
      const comp = await competicionMasVieja();
      if (!comp) return NextResponse.json({ tarea, motivo: "no hay competiciones cargadas" });
      resultado = await runTask("standings", (c) => syncStandings(comp.id, comp.season ?? new Date().getUTCFullYear(), c));
      break;
    }
  }

  return NextResponse.json({ tarea, ...resultado, quedan: await remaining() });
}

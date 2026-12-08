import { timingSafeEqual } from "node:crypto";
import { asc, desc, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiGet, RequestCounter } from "@/lib/api/client";
import { remaining } from "@/lib/api/budget";
import { unwrapList } from "@/lib/api/map";
import { db } from "@/lib/db";
import { competitions, matches, standings, syncRuns, teams } from "@/lib/db/schema";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Diagnóstico: qué hay cargado y cómo va el plan de consultas.
 * Con ?buscarLiga=nombre consulta la API y devuelve los candidatos, para
 * poder fijar a mano los ids de las competiciones que no se encuentran solas.
 */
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

export async function GET(req: Request) {
  if (!claveValida(req)) return NextResponse.json({ error: "no autorizado" }, { status: 401 });

  const url = new URL(req.url);
  const buscarLiga = url.searchParams.get("buscarLiga");
  const buscarPais = url.searchParams.get("buscarPais");

  try {
    if (buscarLiga || buscarPais) {
      const counter = new RequestCounter();
      const payload = await apiGet(
        "leagues",
        buscarPais
          ? { countryCode: buscarPais, limit: 40 }
          : { leagueName: buscarLiga ?? "", limit: 20 },
        counter,
      );
      const lista = unwrapList<{
        id?: number;
        name?: string;
        country?: { name?: string; code?: string };
        seasons?: Array<{ season?: number }>;
      }>(payload);
      return NextResponse.json({
        buscado: buscarPais ? `país ${buscarPais}` : buscarLiga,
        candidatos: lista.map((l) => ({
          id: l.id,
          nombre: l.name,
          pais: l.country?.name,
          temporadas: (l.seasons ?? []).map((s) => s.season).slice(-3),
        })),
        consultasUsadas: counter.used,
        quedan: await remaining(),
      });
    }

    const [comps, totales, ultimas] = await Promise.all([
      db
        .select({ id: competitions.id, slug: competitions.slug, name: competitions.name, season: competitions.season })
        .from(competitions)
        .orderBy(asc(competitions.priority)),
      db
        .select({
          partidos: sql<number>`(SELECT COUNT(*) FROM ${matches})`,
          equipos: sql<number>`(SELECT COUNT(*) FROM ${teams})`,
          filasTabla: sql<number>`(SELECT COUNT(*) FROM ${standings})`,
        })
        .from(sql`(SELECT 1) AS x`),
      db
        .select({ task: syncRuns.task, startedAt: syncRuns.startedAt, ok: syncRuns.ok, requests: syncRuns.requests, message: syncRuns.message })
        .from(syncRuns)
        .orderBy(desc(syncRuns.id))
        .limit(8),
    ]);

    return NextResponse.json({
      competiciones: comps,
      totales: totales[0],
      quedanHoy: await remaining(),
      ultimasCorridas: ultimas.map((u) => ({ ...u, message: u.message?.slice(0, 300) })),
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

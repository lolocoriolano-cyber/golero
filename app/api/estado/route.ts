import { timingSafeEqual } from "node:crypto";
import { asc, desc, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { apiGet, RequestCounter } from "@/lib/api/client";
import { anotarCabeceras, remaining } from "@/lib/api/budget";
import { unwrapList } from "@/lib/api/map";
import { db } from "@/lib/db";
import { competitions, matches, sessions, standings, syncRuns, teams, users } from "@/lib/db/schema";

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
  const crudo = url.searchParams.get("crudo");

  // Deja listas para reintentar las competiciones cuya tabla quedó vacía.
  // No consulta la API: solo borra la marca de sincronizado.
  if (url.searchParams.get("reintentarTablas")) {
    const r = await db
      .update(competitions)
      .set({ standingsSyncedAt: null })
      .where(sql`(SELECT COUNT(*) FROM standings s WHERE s.competition_id = competitions.id) = 0`);
    return NextResponse.json({ reintentarTablas: true, afectadas: (r as unknown as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0 });
  }

  // ¿Funciona el puente TURN de Picadito? Solo dice qué tipos de servidor
  // devolvió Cloudflare, nunca las credenciales.
  if (url.searchParams.get("probarTurn")) {
    const { accionServidoresIce } = await import("@/lib/picadito/salasAcciones");
    const servidores = await accionServidoresIce();
    const urls = servidores.flatMap((x) => (Array.isArray(x.urls) ? x.urls : [x.urls]));
    return NextResponse.json({
      configurado: !!process.env.TURN_KEY_ID && !!process.env.TURN_KEY_API_TOKEN,
      stun: urls.filter((u) => u.startsWith("stun:")).length,
      turn: urls.filter((u) => u.startsWith("turn:") || u.startsWith("turns:")).length,
      conCredenciales: servidores.some((x) => !!x.username && !!x.credential),
    });
  }

  // Pregunta directa a la API, salteando el contador propio: sirve para saber
  // si el límite lo pone Highlightly o nuestra cuenta por día UTC.
  if (url.searchParams.get("probarApi")) {
    const clave = process.env.HIGHLIGHTLY_API_KEY;
    const base = process.env.HIGHLIGHTLY_BASE_URL || "https://soccer.highlightly.net";
    if (!clave) return NextResponse.json({ error: "falta la clave" }, { status: 500 });
    try {
      const res = await fetch(`${base}/leagues?limit=1`, {
        headers: { "x-rapidapi-key": clave, accept: "application/json" },
        signal: AbortSignal.timeout(15000),
        cache: "no-store",
      });
      const cuerpo = await res.text();
      // Aprovecha para anotar el límite del plan: si cambió, el sitio se entera acá.
      await anotarCabeceras(
        res.headers.get("x-ratelimit-requests-limit"),
        res.headers.get("x-ratelimit-requests-remaining"),
      );
      return NextResponse.json({
        estadoHttp: res.status,
        limiteCabeceras: {
          limite: res.headers.get("x-ratelimit-requests-limit"),
          restantes: res.headers.get("x-ratelimit-requests-remaining"),
          reinicio: res.headers.get("x-ratelimit-requests-reset"),
        },
        cuerpo: cuerpo.slice(0, 300),
        nuestroContador: await remaining(),
      });
    } catch (e) {
      return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 502 });
    }
  }

  try {
    // Devuelve la respuesta tal cual la manda la API, recortada.
    // Sirve para ver la forma real de los datos cuando algo no coincide.
    if (crudo) {
      const counter = new RequestCounter();
      const params: Record<string, string> = {};
      for (const [k, v] of url.searchParams) {
        if (k !== "crudo" && k !== "key") params[k] = v;
      }
      const payload = await apiGet(crudo, params, counter);
      const texto = JSON.stringify(payload);
      return NextResponse.json({
        endpoint: crudo,
        params,
        largo: texto.length,
        muestra: texto.slice(0, 2500),
        consultasUsadas: counter.used,
        quedan: await remaining(),
      });
    }

    if (buscarLiga || buscarPais) {
      const counter = new RequestCounter();
      type Liga = {
        id?: number;
        name?: string;
        country?: { name?: string; code?: string };
        seasons?: Array<{ season?: number }>;
      };

      // Varios países separados por coma, para verificar todo en una pasada.
      const paises = (buscarPais ?? "").split(",").map((p) => p.trim()).filter(Boolean);
      const consultas = paises.length > 0 ? paises : [null];
      const resultados: Record<string, unknown> = {};

      for (const pais of consultas) {
        const payload = await apiGet(
          "leagues",
          pais ? { countryCode: pais, limit: 40 } : { leagueName: buscarLiga ?? "", limit: 20 },
          counter,
        );
        // Solo las ligas grandes: las regionales y juveniles ensucian la lista.
        const lista = unwrapList<Liga>(payload)
          .filter((l) => !/( U\d|women|youth|- [23]|femin)/i.test(l.name ?? ""))
          .slice(0, 12);
        resultados[pais ?? (buscarLiga as string)] = lista.map((l) => ({
          id: l.id,
          nombre: l.name,
          pais: l.country?.name,
          temporadaMax: Math.max(...(l.seasons ?? []).map((s) => s.season ?? 0), 0) || null,
        }));
      }

      return NextResponse.json({
        resultados,
        consultasUsadas: counter.used,
        quedan: await remaining(),
      });
    }

    const [comps, totales, cuentas, ultimas, recientes] = await Promise.all([
      db
        .select({
          slug: competitions.slug,
          name: competitions.name,
          season: competitions.season,
          equipos: sql<number>`(SELECT COUNT(*) FROM standings s WHERE s.competition_id = ${competitions.id})`,
          partidos: sql<number>`(SELECT COUNT(*) FROM matches m WHERE m.competition_id = ${competitions.id})`,
        })
        .from(competitions)
        .orderBy(asc(competitions.priority)),
      db
        .select({
          partidos: sql<number>`(SELECT COUNT(*) FROM ${matches})`,
          equipos: sql<number>`(SELECT COUNT(*) FROM ${teams})`,
          filasTabla: sql<number>`(SELECT COUNT(*) FROM ${standings})`,
        })
        .from(sql`(SELECT 1) AS x`),
      // Consulta de verdad las tablas de cuentas: confirma que la migración
      // corrió en el servidor y que la aplicación puede leerlas.
      db
        .select({
          usuarios: sql<number>`(SELECT COUNT(*) FROM ${users})`,
          sesionesAbiertas: sql<number>`(SELECT COUNT(*) FROM ${sessions} WHERE expires_at > UTC_TIMESTAMP())`,
          fichasRepartidas: sql<number>`(SELECT COALESCE(SUM(fichas), 0) FROM ${users})`,
        })
        .from(sql`(SELECT 1) AS x`),
      db
        .select({ task: syncRuns.task, startedAt: syncRuns.startedAt, ok: syncRuns.ok, requests: syncRuns.requests, message: syncRuns.message })
        .from(syncRuns)
        .orderBy(desc(syncRuns.id))
        .limit(8),
      db
        .select({ id: matches.id, status: matches.status, kickoffAt: matches.kickoffAt })
        .from(matches)
        .orderBy(desc(matches.kickoffAt))
        .limit(6),
    ]);

    return NextResponse.json({
      competiciones: comps,
      totales: totales[0],
      cuentas: cuentas[0],
      quedanHoy: await remaining(),
      ultimasCorridas: ultimas.map((u) => ({ ...u, message: u.message?.slice(0, 300) })),
      partidosRecientes: recientes,
    });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 500 });
  }
}

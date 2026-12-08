import { timingSafeEqual } from "node:crypto";
import { sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { migraciones } from "@/lib/db/migraciones";
import { aplicarRegalos } from "@/lib/cuentas/regalos";
import { cargarHistoricos, importarDesdeApi } from "@/lib/juegos/cargar";

export const dynamic = "force-dynamic";
export const maxDuration = 110;

/**
 * Aplica las migraciones pendientes. Se llama una vez después de cada
 * despliegue que cambie el esquema. Es idempotente: las ya aplicadas se saltan.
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

  try {
    await db.execute(
      sql`CREATE TABLE IF NOT EXISTS _migraciones (
            nombre VARCHAR(255) NOT NULL,
            aplicada_el DATETIME NOT NULL,
            PRIMARY KEY (nombre)
          )`,
    );

    const filas = await db.execute(sql`SELECT nombre FROM _migraciones`);
    const hechas = new Set(
      ((filas as unknown as Array<Array<{ nombre: string }>>)[0] ?? []).map((f) => f.nombre),
    );

    const aplicadas: string[] = [];
    for (const m of migraciones) {
      if (hechas.has(m.nombre)) continue;
      for (const s of m.sentencias) await db.execute(sql.raw(s));
      await db.execute(sql`INSERT INTO _migraciones (nombre, aplicada_el) VALUES (${m.nombre}, NOW())`);
      aplicadas.push(m.nombre);
    }

    // Los partidos del minijuego no vienen de la API: se cargan del archivo.
    // Es idempotente, así que se puede correr en cada despliegue.
    const historicos = await cargarHistoricos();
    const desdeApi = await importarDesdeApi();
    // Regalos únicos de fichas: se aplican una sola vez (ver lib/cuentas/regalos.ts).
    const regalos = await aplicarRegalos();

    return NextResponse.json({
      ok: true,
      aplicadas,
      yaEstaban: migraciones.length - aplicadas.length,
      total: migraciones.length,
      historicos,
      desdeApi,
      regalos,
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : String(e) },
      { status: 500 },
    );
  }
}

import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { aplicarMigraciones } from "@/lib/db/migrar";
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
    const resumen = await aplicarMigraciones();

    // Los partidos del minijuego no vienen de la API: se cargan del archivo.
    // Es idempotente, así que se puede correr en cada despliegue.
    const historicos = await cargarHistoricos();
    const desdeApi = await importarDesdeApi(24 * 365 * 100);
    // Regalos únicos de fichas: se aplican una sola vez (ver lib/cuentas/regalos.ts).
    const regalos = await aplicarRegalos();

    return NextResponse.json({
      ok: true,
      ...resumen,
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

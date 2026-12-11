import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/lib/db";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { diaArgentina } from "@/lib/visitas";

export const dynamic = "force-dynamic";

const ID = /^[a-zA-Z0-9-]{8,36}$/;
const DISPOSITIVOS = new Set(["celular", "tablet", "compu"]);

/**
 * Señal del navegador para contar visitantes y conectados (ver
 * components/Visitas.tsx). No guarda IP: solo un id al azar del navegador.
 */
export async function POST(req: Request) {
  let cuerpo: { id?: unknown; path?: unknown; nueva?: unknown; device?: unknown };
  try {
    cuerpo = await req.json();
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const id = typeof cuerpo.id === "string" && ID.test(cuerpo.id) ? cuerpo.id : null;
  if (!id) return new NextResponse(null, { status: 400 });
  const path = typeof cuerpo.path === "string" && cuerpo.path.startsWith("/") ? cuerpo.path.slice(0, 190) : null;
  const nueva = cuerpo.nueva === true ? 1 : 0;
  const device = typeof cuerpo.device === "string" && DISPOSITIVOS.has(cuerpo.device) ? cuerpo.device : null;
  const usuario = await usuarioActual().catch(() => null);
  const ahora = new Date();

  try {
    await db.execute(sql`
      INSERT INTO site_visitors (visitor_id, day, user_id, first_at, last_at, path, pages, device)
      VALUES (${id}, ${diaArgentina(ahora)}, ${usuario?.id ?? null}, ${ahora}, ${ahora}, ${path}, 1, ${device})
      ON DUPLICATE KEY UPDATE
        last_at = VALUES(last_at),
        path = COALESCE(VALUES(path), path),
        pages = pages + ${nueva},
        user_id = COALESCE(VALUES(user_id), user_id),
        device = COALESCE(VALUES(device), device)`);
  } catch (e) {
    console.error("visita", e);
  }
  return new NextResponse(null, { status: 204, headers: { "cache-control": "no-store" } });
}

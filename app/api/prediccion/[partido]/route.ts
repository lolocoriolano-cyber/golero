import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { db } from "@/lib/db";
import { matches } from "@/lib/db/schema";
import { liquidarPredicciones, prediccionDe } from "@/lib/predicciones/predicciones";
import { PREMIO_PREDICCION } from "@/lib/predicciones/reglas";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";
const sinCache = { "cache-control": "no-store" };

/** Estado de la predicción del visitante para un partido. Se pide desde el navegador para no romper el cacheo de la página. */
export async function GET(_req: Request, { params }: { params: Promise<{ partido: string }> }) {
  const id = Number((await params).partido);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "partido inválido" }, { status: 400, headers: sinCache });

  const [m] = await db.select({ status: matches.status, kickoffAt: matches.kickoffAt }).from(matches).where(eq(matches.id, id));
  if (!m) return NextResponse.json({ error: "no existe" }, { status: 404, headers: sinCache });
  const abierto = m.status === "scheduled" && m.kickoffAt.getTime() > Date.now();

  const yo = await usuarioActual();
  if (!yo) return NextResponse.json({ autenticado: false, abierto, premio: PREMIO_PREDICCION }, { headers: sinCache });

  await liquidarPredicciones(yo.id);
  return NextResponse.json({ autenticado: true, abierto, premio: PREMIO_PREDICCION, mia: await prediccionDe(yo.id, id) }, { headers: sinCache });
}

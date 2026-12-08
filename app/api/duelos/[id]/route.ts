import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { estadoDuelo } from "@/lib/duelos/motor";

export const dynamic = "force-dynamic";

/** Estado del desafío para quien pregunta. Los dos jugadores lo consultan cada segundo y medio. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const yo = await usuarioActual();
  if (!yo) return NextResponse.json({ error: "sesion" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) return NextResponse.json({ error: "no existe" }, { status: 404 });
  const estado = await estadoDuelo(n, yo.id);
  if (!estado) return NextResponse.json({ error: "no existe" }, { status: 404, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json(estado, { headers: { "Cache-Control": "no-store" } });
}

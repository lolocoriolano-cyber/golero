import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { desafioEnCurso, invitacionesPara } from "@/lib/duelos/motor";

export const dynamic = "force-dynamic";

/** Desafíos que me esperan: invitaciones vigentes y, si hay, uno en curso. */
export async function GET() {
  const yo = await usuarioActual();
  if (!yo) return NextResponse.json({ autenticado: false, invitaciones: [], enCurso: null }, { headers: { "Cache-Control": "no-store" } });
  const [invitaciones, enCurso] = await Promise.all([invitacionesPara(yo.id), desafioEnCurso(yo.id)]);
  return NextResponse.json({ autenticado: true, invitaciones, enCurso }, { headers: { "Cache-Control": "no-store" } });
}

import { NextResponse } from "next/server";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { proximaRecarga, TOPE_FICHAS } from "@/lib/cuentas/fichas";

export const dynamic = "force-dynamic";

/**
 * Las fichas del visitante, para mostrarlas en el encabezado.
 *
 * Existe para no romper el cacheo: si el encabezado leyera la cookie en el
 * servidor, todas las páginas pasarían a generarse en cada visita y se
 * perdería el cacheo de las tablas, los partidos y los resultados. Así el
 * HTML sigue siendo igual para todos y el número lo pide el navegador.
 */
export async function GET() {
  const usuario = await usuarioActual();
  if (!usuario) return NextResponse.json({ autenticado: false }, { headers: { "cache-control": "no-store" } });

  const proxima = proximaRecarga(usuario.estado);
  return NextResponse.json(
    {
      autenticado: true,
      fichas: usuario.estado.fichas,
      tope: TOPE_FICHAS,
      proximaRecarga: proxima ? proxima.toISOString() : null,
    },
    { headers: { "cache-control": "no-store" } },
  );
}

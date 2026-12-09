import { timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site";
import { reservarCuentaPorIp } from "@/lib/cuentas/antibot";
import { COOKIE_GOOGLE, cuentaDeGoogle, datosDeGoogle, googleConfigurado } from "@/lib/cuentas/google";
import { abrirSesion, limpiarSesionesVencidas } from "@/lib/cuentas/sesion";

export const dynamic = "force-dynamic";

const iguales = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** Vuelta de Google: comprueba el state, trae la cuenta y abre la sesión. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const error = (motivo: string) =>
    NextResponse.redirect(new URL(`/ingresar?google=${encodeURIComponent(motivo)}`, SITE_URL));

  if (!googleConfigurado()) return error("no");
  const tarro = await cookies();
  const crudo = tarro.get(COOKIE_GOOGLE)?.value;
  tarro.delete({ name: COOKIE_GOOGLE, path: "/api/auth/google" });

  // La persona canceló en Google.
  if (url.searchParams.get("error")) return error("cancelado");

  let guardado: { state?: string; verificador?: string; volverA?: string } = {};
  try {
    guardado = crudo ? JSON.parse(crudo) : {};
  } catch {
    /* cookie dañada */
  }
  const state = url.searchParams.get("state") ?? "";
  const codigo = url.searchParams.get("code") ?? "";
  if (!guardado.state || !guardado.verificador || !codigo || !iguales(state, guardado.state)) return error("vencido");

  try {
    const datos = await datosDeGoogle(codigo, guardado.verificador);
    const res = await cuentaDeGoogle(datos, reservarCuentaPorIp);
    if (!res.ok) return error(res.necesitaCupo ? "cupo" : "correo");
    await abrirSesion(res.id);
    await limpiarSesionesVencidas();
    const destino = res.nueva ? "/cuenta?nueva=google" : (guardado.volverA ?? "/cuenta");
    return NextResponse.redirect(new URL(destino, SITE_URL));
  } catch (e) {
    console.error("google", e instanceof Error ? e.message : e);
    return error("fallo");
  }
}

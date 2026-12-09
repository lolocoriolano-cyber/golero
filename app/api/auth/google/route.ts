import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SITE_URL } from "@/lib/site";
import { COOKIE_GOOGLE, googleConfigurado, iniciar } from "@/lib/cuentas/google";

export const dynamic = "force-dynamic";

/** Solo rutas internas: evita que ?volverA= mande a un sitio de afuera. */
function destinoSeguro(v: string | null): string {
  if (!v || !v.startsWith("/") || v.startsWith("//")) return "/cuenta";
  return v.slice(0, 200);
}

/** Arranca el ingreso con Google: guarda state y verificador en una cookie corta y redirige. */
export async function GET(req: Request) {
  if (!googleConfigurado()) return NextResponse.redirect(new URL("/ingresar?google=no", SITE_URL));
  const { state, verificador, url } = iniciar();
  const volverA = destinoSeguro(new URL(req.url).searchParams.get("volverA"));
  const tarro = await cookies();
  tarro.set(COOKIE_GOOGLE, JSON.stringify({ state, verificador, volverA }), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth/google",
    maxAge: 10 * 60,
  });
  return NextResponse.redirect(url);
}

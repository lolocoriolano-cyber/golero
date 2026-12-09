import Link from "next/link";
import { redirect } from "next/navigation";
import { BotonGoogle, Separador } from "@/components/cuenta/BotonGoogle";
import { FormIngreso } from "@/components/cuenta/Formularios";
import { googleConfigurado } from "@/lib/cuentas/google";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";

export const metadata = { title: "Ingresar" };
export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ volverA?: string; google?: string }>;
}) {
  if (await usuarioActual()) redirect("/cuenta");
  const { volverA, google } = await searchParams;
  const conGoogle = googleConfigurado();
  const errorGoogle: Record<string, string> = {
    cancelado: "Cancelaste el ingreso con Google.",
    vencido: "El ingreso con Google venció. Probá de nuevo.",
    correo: "Tu cuenta de Google no tiene un correo verificado.",
    cupo: "Se crearon demasiadas cuentas desde esta conexión hoy. Probá mañana.",
    fallo: "No se pudo ingresar con Google. Probá de nuevo en un rato.",
    no: "El ingreso con Google todavía no está disponible.",
  };

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-4">
      <PageTitle>Ingresar</PageTitle>
      <Card>
        <div className="flex flex-col gap-4">
          {google && errorGoogle[google] && (
            <p role="alert" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-[color:var(--live,#FF8A7A)]">
              {errorGoogle[google]}
            </p>
          )}
          {conGoogle && (
            <>
              <BotonGoogle volverA={volverA} />
              <Separador />
            </>
          )}
          <FormIngreso volverA={volverA} />
        </div>
      </Card>
      <p className="text-center text-sm text-mut">
        ¿Todavía no tenés cuenta?{" "}
        <Link href="/registro" className="font-medium text-acc hover:underline">
          Crear una
        </Link>
      </p>
    </div>
  );
}

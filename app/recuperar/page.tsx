import Link from "next/link";
import { redirect } from "next/navigation";
import { FormRecuperar } from "@/components/cuenta/Formularios";
import { Card, PageTitle } from "@/components/ui";
import { marcaDeFormulario } from "@/lib/cuentas/antibot";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { correoConfigurado } from "@/lib/correo";

export const metadata = { title: "Olvidé mi contraseña" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (await usuarioActual()) redirect("/cuenta");

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-4">
      <PageTitle>Olvidé mi contraseña</PageTitle>
      <Card>
        {correoConfigurado() ? (
          <div className="flex flex-col gap-4">
            <p className="text-sm text-mut">
              Escribí el correo con el que creaste la cuenta y te mandamos un enlace para elegir una contraseña nueva.
            </p>
            <FormRecuperar marca={marcaDeFormulario()} />
          </div>
        ) : (
          <p className="text-sm text-mut">Recuperar la contraseña todavía no está disponible. Probá más tarde.</p>
        )}
      </Card>
      <p className="text-center text-sm text-mut">
        ¿Te acordaste?{" "}
        <Link href="/ingresar" className="font-medium text-acc hover:underline">
          Entrar
        </Link>
      </p>
    </div>
  );
}

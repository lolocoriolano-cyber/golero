import Link from "next/link";
import { redirect } from "next/navigation";
import { FormRegistro } from "@/components/cuenta/Formularios";
import { Card, PageTitle } from "@/components/ui";
import { FICHAS_INICIALES, FICHAS_POR_CICLO, HORAS_CICLO, TOPE_FICHAS } from "@/lib/cuentas/fichas";
import { marcaDeFormulario } from "@/lib/cuentas/antibot";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { equiposParaElegir } from "@/lib/queries";

export const metadata = { title: "Crear cuenta" };
export const dynamic = "force-dynamic";

export default async function Page() {
  if (await usuarioActual()) redirect("/cuenta");
  const grupos = await equiposParaElegir();

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-4">
      <PageTitle>Crear cuenta</PageTitle>
      <Card>
        <FormRegistro grupos={grupos} marca={marcaDeFormulario()} />
      </Card>

      <Card title="Qué viene con la cuenta">
        <ul className="flex flex-col gap-2 text-sm text-mut">
          <li>
            Arrancás con <strong className="font-semibold text-ink">{FICHAS_INICIALES} fichas</strong>.
          </li>
          <li>
            Se recargan <strong className="font-semibold text-ink">{FICHAS_POR_CICLO} cada {HORAS_CICLO} horas</strong>,
            hasta un máximo de {TOPE_FICHAS} guardadas.
          </li>
          <li>Sirven para jugar los minijuegos y entrar en sus rankings.</li>
        </ul>
      </Card>

      <p className="text-center text-sm text-mut">
        ¿Ya tenés cuenta?{" "}
        <Link href="/ingresar" className="font-medium text-acc hover:underline">
          Entrar
        </Link>
        {" · "}
        <Link href="/recuperar" className="font-medium text-acc hover:underline">
          Olvidé mi contraseña
        </Link>
      </p>
    </div>
  );
}

import Link from "next/link";
import { FormNuevaClave } from "@/components/cuenta/Formularios";
import { Card, PageTitle } from "@/components/ui";
import { enlaceValido } from "@/lib/cuentas/recuperar";

export const metadata = { title: "Elegir una contraseña nueva", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const valido = await enlaceValido(token);

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-4">
      <PageTitle>Contraseña nueva</PageTitle>
      <Card>
        {valido ? (
          <FormNuevaClave token={token} />
        ) : (
          <div className="flex flex-col gap-3 text-sm text-mut">
            <p>Este enlace venció o ya se usó. Los enlaces sirven una sola vez y duran una hora.</p>
            <Link href="/recuperar" className="font-medium text-acc hover:underline">
              Pedir un enlace nuevo
            </Link>
          </div>
        )}
      </Card>
    </div>
  );
}

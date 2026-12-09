import Link from "next/link";
import { redirect } from "next/navigation";
import { FormIngreso } from "@/components/cuenta/Formularios";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";

export const metadata = { title: "Ingresar" };
export const dynamic = "force-dynamic";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ volverA?: string }>;
}) {
  if (await usuarioActual()) redirect("/cuenta");
  const { volverA } = await searchParams;

  return (
    <div className="mx-auto flex w-full max-w-[420px] flex-col gap-4">
      <PageTitle>Ingresar</PageTitle>
      <Card>
        <FormIngreso volverA={volverA} />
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

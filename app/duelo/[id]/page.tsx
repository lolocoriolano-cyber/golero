import Link from "next/link";
import { notFound } from "next/navigation";
import { Duelo } from "@/components/amigos/Duelo";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { estadoDuelo } from "@/lib/duelos/motor";

export const metadata = { title: "Desafío con un amigo", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const n = Number(id);
  if (!Number.isInteger(n) || n <= 0) notFound();

  const yo = await usuarioActual();
  if (!yo) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
        <PageTitle>Desafío con un amigo</PageTitle>
        <Card>
          <p className="mb-4 text-sm text-mut">Ingresá a tu cuenta para entrar al desafío.</p>
          <Link href={`/ingresar?volverA=/duelo/${n}`} className="flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Ingresar</Link>
        </Card>
      </div>
    );
  }

  const estado = await estadoDuelo(n, yo.id);
  if (!estado) notFound();

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <PageTitle>Desafío con un amigo</PageTitle>
      <Duelo id={n} inicial={estado} />
    </div>
  );
}

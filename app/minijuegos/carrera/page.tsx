import Link from "next/link";
import { redirect } from "next/navigation";
import { Carrera } from "@/components/juegos/Carrera";
import { Card, PageTitle } from "@/components/ui";
import { carreraActual, mejorDe } from "@/lib/carrera/carrera";
import { usuarioActual } from "@/lib/cuentas/sesion";

export const metadata = { title: "Carrera de futbolista" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?volverA=/minijuegos/carrera");
  const [carrera, mejor] = await Promise.all([carreraActual(usuario.id), mejorDe(usuario.id)]);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Carrera de futbolista</PageTitle>
      <Card>
        <Carrera inicial={carrera} />
      </Card>
      <p className="text-sm text-mut">
        {mejor !== null ? <>Tu mejor carrera: <strong className="font-semibold text-ink">{mejor} puntos</strong>. </> : null}
        <Link href="/minijuegos/carrera/ranking" className="text-acc">Ver el ranking</Link>
      </p>
    </div>
  );
}

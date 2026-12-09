import Link from "next/link";
import { redirect } from "next/navigation";
import { Fantasy } from "@/components/juegos/Fantasy";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { cargarPlantel } from "@/lib/fantasy/fantasy";

export const metadata = { title: "Fantasy Golero" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?volverA=/minijuegos/fantasy");
  const estado = await cargarPlantel(usuario.id);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Fantasy Golero</PageTitle>
      <Card>
        <Fantasy inicial={estado} />
      </Card>
      <p className="text-sm text-mut">
        <Link href="/minijuegos/fantasy/torneo" className="text-acc">Jugar el torneo</Link> · <Link href="/minijuegos/fantasy/ranking" className="text-acc">Ver el ranking</Link>
      </p>
    </div>
  );
}

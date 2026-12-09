import Link from "next/link";
import { redirect } from "next/navigation";
import { Torneo } from "@/components/juegos/Torneo";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { cargarPlantel } from "@/lib/fantasy/fantasy";
import { torneoActual } from "@/lib/fantasy/torneoDb";

export const metadata = { title: "Torneo del Fantasy" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?volverA=/minijuegos/fantasy/torneo");
  const [torneoViejo, { resultado }] = await Promise.all([torneoActual(usuario.id), cargarPlantel(usuario.id)]);

  // Si el torneo anterior ya terminó y ya armaste un equipo nuevo, se ofrece empezar otro.
  const torneo = torneoViejo?.terminado && resultado.completo ? null : torneoViejo;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Torneo contra equipos históricos</PageTitle>
      <Card>
        <Torneo inicial={torneo} valoracion={resultado.valoracion} completo={resultado.completo} />
      </Card>
      <p className="text-sm text-mut">
        <Link href="/minijuegos/fantasy" className="text-acc">Mi equipo</Link> · <Link href="/minijuegos/fantasy/ranking" className="text-acc">Ranking</Link>
      </p>
    </div>
  );
}

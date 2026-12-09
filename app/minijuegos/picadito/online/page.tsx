import Link from "next/link";
import { redirect } from "next/navigation";
import { PicaditoOnline } from "@/components/juegos/PicaditoOnline";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { clubesParaElegir } from "@/lib/picadito/datos";

export const metadata = { title: "Picadito online", description: "Jugá Picadito 1 contra 1 contra otra persona: creá una sala o entrá a una abierta." };
export const dynamic = "force-dynamic";

type Props = { searchParams: Promise<{ sala?: string }> };

export default async function Page({ searchParams }: Props) {
  const { sala } = await searchParams;
  const usuario = await usuarioActual();
  const volver = `/minijuegos/picadito/online${sala ? `?sala=${encodeURIComponent(sala)}` : ""}`;
  if (!usuario) redirect(`/ingresar?volverA=${encodeURIComponent(volver)}`);
  const clubes = await clubesParaElegir().catch(() => []);
  const codigo = sala && /^[A-Za-z2-9]{6}$/.test(sala) ? sala.toUpperCase() : null;
  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-4">
      <PageTitle>Picadito online</PageTitle>
      <Card>
        <PicaditoOnline clubes={clubes} salaInicial={codigo} />
      </Card>
      <p className="text-sm text-mut">
        <Link href="/minijuegos/picadito" className="text-acc">Jugar contra la computadora</Link> · <Link href="/minijuegos/picadito/ranking" className="text-acc">Ver el ranking</Link>
      </p>
    </div>
  );
}

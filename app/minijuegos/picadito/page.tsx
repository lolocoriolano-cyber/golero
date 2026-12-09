import Link from "next/link";
import { Picadito } from "@/components/juegos/Picadito";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { clubesParaElegir } from "@/lib/picadito/datos";

export const metadata = { title: "Picadito", description: "Fútbol 2D en el navegador: elegí tu club y jugale a la computadora, 1 contra 1 o 2 contra 2." };
export const dynamic = "force-dynamic";

export default async function Page() {
  const [usuario, clubes] = await Promise.all([usuarioActual(), clubesParaElegir().catch(() => [])]);
  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <PageTitle>Picadito</PageTitle>
        <Link href="/minijuegos/picadito/online" className="flex h-11 items-center rounded-[10px] border border-acc px-4 text-sm font-semibold text-acc">🌐 Jugar online</Link>
      </div>
      <Card>
        <Picadito clubes={clubes} conCuenta={!!usuario} />
      </Card>
      <p className="text-sm text-mut">
        <Link href="/minijuegos/picadito/online" className="font-semibold text-acc">Jugar online contra otra persona</Link> · <Link href="/minijuegos/picadito/ranking" className="text-acc">Ver el ranking</Link>
      </p>
    </div>
  );
}

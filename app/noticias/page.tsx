import Link from "next/link";
import { metadatos } from "@/lib/seo";
import { NoticiasPorDia } from "@/components/Noticias";
import { Card, NoData, PageTitle } from "@/components/ui";
import { ultimasNoticias } from "@/lib/noticias";

export const metadata = metadatos({
  titulo: "Noticias de fútbol de hoy: fichajes, clubes y competiciones",
  descripcion: "Los últimos titulares de fútbol: fichajes, clubes y competiciones, actualizados durante el día.",
  ruta: "/noticias",
});
export const revalidate = 300;

export default async function Page({ searchParams }: { searchParams: Promise<{ ver?: string }> }) {
  const { ver } = await searchParams;
  const fichajes = ver === "fichajes";
  const notas = await ultimasNoticias(150, fichajes);
  const clase = (activa: boolean) =>
    `flex h-9 items-center rounded-full border px-4 text-sm font-medium ${activa ? "border-acc bg-acc text-bg" : "border-line text-mut hover:text-ink"}`;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Noticias</PageTitle>
      <p className="text-sm text-mut">
        Los últimos titulares de fútbol de La Nación e Infobae. Cada nota se abre en el diario que la publicó.
      </p>
      <nav aria-label="Filtro de noticias" className="flex gap-2">
        <Link href="/noticias" aria-current={!fichajes ? "page" : undefined} className={clase(!fichajes)}>
          Todas
        </Link>
        <Link href="/noticias?ver=fichajes" aria-current={fichajes ? "page" : undefined} className={clase(fichajes)}>
          Fichajes
        </Link>
      </nav>
      {notas.length > 0 ? (
        <NoticiasPorDia notas={notas} />
      ) : (
        <Card>
          <NoData>{fichajes ? "No hay titulares de pases en los últimos días." : "Los titulares se cargan cada 20 minutos."}</NoData>
        </Card>
      )}
    </div>
  );
}

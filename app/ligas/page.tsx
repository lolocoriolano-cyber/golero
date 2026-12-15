import { Card, CompetitionList, PageTitle } from "@/components/ui";
import { metadatos } from "@/lib/seo";
import { actualizarCampeonesRecientes } from "@/lib/campeones/recientes";
import { listCompetitions } from "@/lib/queries";
import { competitions as semilla, esPrincipal } from "@/lib/site";
import { campeonesDe, logoDeCompeticion } from "@/lib/campeones";

export const metadata = metadatos({
  titulo: "Ligas y copas de fútbol: tablas, fixture y campeones",
  descripcion: "Todas las ligas y copas de Golero: tablas de posiciones, fixture, resultados y la lista de campeones de cada una.",
  ruta: "/ligas",
});
export const revalidate = 3600;

/** A qué sección va cada zona de lib/site.ts. */
const ZONAS: Array<{ titulo: string; areas: string[] }> = [
  { titulo: "Argentina", areas: ["Argentina"] },
  { titulo: "Internacional", areas: ["Mundo"] },
  { titulo: "Sudamérica", areas: ["Sudamérica", "Brasil", "Uruguay", "Chile", "Colombia", "Paraguay", "Perú", "Ecuador", "Bolivia", "Venezuela"] },
  { titulo: "Europa", areas: ["Europa", "Inglaterra", "España", "Italia", "Alemania", "Francia", "Portugal", "Países Bajos"] },
  { titulo: "Selecciones", areas: ["Selecciones"] },
  { titulo: "Norteamérica", areas: ["México", "Estados Unidos y Canadá", "Norteamérica"] },
];

export default async function Page() {
  await actualizarCampeonesRecientes();
  // Las copas nacionales y los Clausura se ven dentro de su liga, no acá.
  const enBase = await listCompetitions();
  const cargadas = new Set(enBase.map((c) => c.slug));
  // Las que la API todavía no trajo pero ya tienen su lista de campeones (Recopa, Supercopa de Europa).
  const soloCampeones = semilla
    .filter((c) => !cargadas.has(c.slug) && campeonesDe(c.slug))
    .map((c) => ({ slug: c.slug, name: c.name, logoUrl: logoDeCompeticion(c.slug) }));
  const comps = [...enBase, ...soloCampeones].filter((c) => esPrincipal(c.slug));
  const areaDe = new Map(semilla.map((c) => [c.slug, c.area]));
  const usadas = new Set<string>();

  const grupos = ZONAS.map((z) => {
    const items = comps.filter((c) => z.areas.includes(areaDe.get(c.slug) ?? ""));
    items.forEach((c) => usadas.add(c.slug));
    return { titulo: z.titulo, items };
  }).filter((g) => g.items.length > 0);

  const otras = comps.filter((c) => !usadas.has(c.slug));
  if (otras.length > 0) grupos.push({ titulo: "Otras", items: otras });

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Ligas y competiciones</PageTitle>
      {grupos.length === 0 ? (
        <Card><CompetitionList items={comps} /></Card>
      ) : (
        grupos.map((g) => (
          <Card key={g.titulo} title={g.titulo}>
            <CompetitionList items={g.items} />
          </Card>
        ))
      )}
    </div>
  );
}

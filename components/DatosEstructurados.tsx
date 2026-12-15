import { jsonLd } from "@/lib/seo";

/** Datos estructurados de schema.org para los buscadores (no se ven en la página). */
export function DatosEstructurados({ datos }: { datos: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(datos) }} />;
}

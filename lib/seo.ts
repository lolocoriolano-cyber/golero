/**
 * Ayudas de SEO: título, descripción, dirección canónica y vista previa para
 * redes (Open Graph) de cada página, y los datos estructurados (schema.org)
 * que Google usa para entender partidos, equipos y jugadores.
 */
import type { Metadata } from "next";
import { SITE_URL } from "@/lib/site";

const recortar = (t: string, max: number) => (t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`);

export function metadatos({
  titulo,
  descripcion,
  ruta,
  imagen,
  absoluto = false,
}: {
  titulo: string;
  descripcion: string;
  /** Ruta de la página, por ejemplo «/equipos/123». */
  ruta: string;
  imagen?: string | null;
  /** Sin el « | Golero» del final (para la portada). */
  absoluto?: boolean;
}): Metadata {
  const desc = recortar(descripcion, 160);
  const url = `${SITE_URL}${ruta}`;
  const imagenes = imagen ? [{ url: imagen }] : [{ url: "/og.png" }];
  return {
    title: absoluto ? { absolute: titulo } : titulo,
    description: desc,
    alternates: { canonical: url },
    openGraph: { title: titulo, description: desc, url, siteName: "Golero", locale: "es_AR", type: "website", images: imagenes },
    twitter: { card: imagen ? "summary" : "summary_large_image", title: titulo, description: desc, images: imagenes.map((i) => i.url) },
  };
}

/** Fecha y hora en Argentina: «sábado 12 de diciembre de 2026, 17:00». */
export function fechaLarga(d: Date | string): string {
  return new Intl.DateTimeFormat("es-AR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Argentina/Buenos_Aires",
  }).format(new Date(d));
}

/** El JSON de datos estructurados, listo para un <script type="application/ld+json">. */
export function jsonLd(datos: Record<string, unknown>): string {
  // «<» escapado para que un nombre con «</script>» no pueda cortar la etiqueta.
  return JSON.stringify({ "@context": "https://schema.org", ...datos }).replace(/</g, "\\u003c");
}

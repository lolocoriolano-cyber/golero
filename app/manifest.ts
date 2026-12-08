import type { MetadataRoute } from "next";

/** Manifiesto de la app instalable (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Golero",
    short_name: "Golero",
    description: "Partidos en vivo, resultados, tablas y estadísticas del fútbol mundial.",
    lang: "es-AR",
    start_url: "/?origen=app",
    scope: "/",
    display: "standalone",
    background_color: "#0E1116",
    theme_color: "#0E1116",
    categories: ["sports", "news"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "En vivo", url: "/en-vivo" },
      { name: "Resultados", url: "/resultados" },
      { name: "Mis favoritos", url: "/favoritos" },
    ],
  };
}

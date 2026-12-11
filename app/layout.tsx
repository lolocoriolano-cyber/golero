import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";
import { Header } from "@/components/Header";
import { AvisoDesafio } from "@/components/amigos/AvisoDesafio";
import { AvisoRegistro } from "@/components/AvisoRegistro";
import { Visitas } from "@/components/Visitas";
import { Pie } from "@/components/Pie";
import { BottomNav } from "@/components/NavLinks";
import { SITE_URL } from "@/lib/site";

/**
 * Cuenta de Google AdSense. Va el script en el <head> de todas las páginas y,
 * además, la etiqueta meta: las dos sirven para que Google verifique que el
 * sitio es nuestro. El archivo public/ads.txt declara la misma cuenta.
 * Es un <script> común a propósito: AdSense no acepta el atributo extra que
 * agrega el componente <Script> de Next.
 */
const ADSENSE_CLIENTE = "ca-pub-7866315159051028";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "Golero", template: "%s | Golero" },
  description: "Partidos, resultados, tablas y estadísticas del fútbol mundial.",
  openGraph: {
    siteName: "Golero",
    locale: "es_AR",
    type: "website",
    description: "Partidos en vivo, resultados, tablas, cuadros y estadísticas del fútbol mundial.",
    images: [{ url: "/og.png", width: 1200, height: 630, alt: "Golero: partidos en vivo, resultados, tablas y minijuegos" }],
  },
  twitter: { card: "summary_large_image", images: ["/og.png"] },
  applicationName: "Golero",
  appleWebApp: { capable: true, title: "Golero", statusBarStyle: "black-translucent" },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-48.png", sizes: "48x48", type: "image/png" },
      { url: "/icons/favicon-96.png", sizes: "96x96", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: "/icons/apple-touch-icon.png",
  },
  other: { "google-adsense-account": ADSENSE_CLIENTE },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0E1116" };

const DATOS_ESTRUCTURADOS = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "Organization", "@id": `${SITE_URL}/#organizacion`, name: "Golero", url: SITE_URL, logo: `${SITE_URL}/icons/icon-512.png` },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#sitio`,
      name: "Golero",
      url: SITE_URL,
      inLanguage: "es-AR",
      publisher: { "@id": `${SITE_URL}/#organizacion` },
      potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/buscar?q={search_term_string}`, "query-input": "required name=search_term_string" },
    },
  ],
});

const themeScript = `try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <script
          async
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENTE}`}
          crossOrigin="anonymous"
        />
      </head>
      <body className="font-sans antialiased">
        {/* Para Google: el nombre del sitio, su logo y la búsqueda interna. */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: DATOS_ESTRUCTURADOS }} />
        <Header />
        <main className="mx-auto max-w-[1200px] px-4 pb-8 pt-6 md:px-6 md:pb-10">{children}</main>
        <Pie />
        <BottomNav />
        <AvisoDesafio />
        <AvisoRegistro />
        <Visitas />
      </body>
    </html>
  );
}

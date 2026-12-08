import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";
import { Header } from "@/components/Header";
import { AvisoDesafio } from "@/components/amigos/AvisoDesafio";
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
  },
  twitter: { card: "summary" },
  applicationName: "Golero",
  appleWebApp: { capable: true, title: "Golero", statusBarStyle: "black-translucent" },
  icons: { icon: [{ url: "/icons/favicon-48.png", sizes: "48x48" }, { url: "/icons/icon-192.png", sizes: "192x192" }], apple: "/icons/apple-touch-icon.png" },
  other: { "google-adsense-account": ADSENSE_CLIENTE },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#0E1116" };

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
        <Header />
        <main className="mx-auto max-w-[1200px] px-4 pb-8 pt-6 md:px-6 md:pb-10">{children}</main>
        <Pie />
        <BottomNav />
        <AvisoDesafio />
      </body>
    </html>
  );
}

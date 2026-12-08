import type { Metadata, Viewport } from "next";
import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/space-grotesk/700.css";
import "./globals.css";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/NavLinks";

export const metadata: Metadata = {
  title: { default: "Golero", template: "%s | Golero" },
  description: "Partidos, resultados, tablas y estadísticas del fútbol mundial.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

const themeScript = `try{if(localStorage.getItem("theme")==="light")document.documentElement.dataset.theme="light"}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-AR" data-theme="dark" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body className="font-sans antialiased">
        <Header />
        <main className="mx-auto max-w-[1200px] px-4 pb-24 pt-6 md:px-6 md:pb-10">{children}</main>
        <BottomNav />
      </body>
    </html>
  );
}

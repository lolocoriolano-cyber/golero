"use client";

import { useEffect, useState } from "react";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/**
 * Registra el service worker y ofrece instalar la app.
 * - Android/Chrome: usa el aviso nativo del navegador.
 * - iPhone (Safari): no existe ese aviso, así que se muestran los pasos.
 * No aparece si la app ya está instalada.
 */
export function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [ios, setIos] = useState(false);
  const [instalada, setInstalada] = useState(true);
  const [ayuda, setAyuda] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    setInstalada(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const alAviso = (e: Event) => {
      e.preventDefault();
      setEvento(e as EventoInstalar);
    };
    const alInstalar = () => setInstalada(true);
    window.addEventListener("beforeinstallprompt", alAviso);
    window.addEventListener("appinstalled", alInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", alAviso);
      window.removeEventListener("appinstalled", alInstalar);
    };
  }, []);

  if (instalada || (!evento && !ios)) return null;

  async function tocar() {
    if (evento) {
      await evento.prompt();
      setEvento(null);
    } else setAyuda((v) => !v);
  }

  return (
    <div className="relative">
      <button type="button" onClick={tocar} className="flex h-11 items-center whitespace-nowrap rounded-[10px] border border-line px-3 text-sm hover:text-acc sm:px-4">
        Instalar app
      </button>
      {ayuda && (
        <p className="absolute right-0 top-12 z-20 w-64 rounded-[10px] border border-line bg-card p-3 text-xs text-mut shadow-lg">
          En Safari tocá el botón Compartir y elegí «Agregar a pantalla de inicio».
        </p>
      )}
    </div>
  );
}

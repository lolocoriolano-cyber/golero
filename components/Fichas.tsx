"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Estado = { autenticado: boolean; fichas?: number; tope?: number; prediccionesAcertadas?: number; fichasGanadas?: number };

/** Lo dispara el minijuego cuando gasta una ficha, para refrescar el número. */
export const AVISO_FICHAS = "golero:fichas";
export const avisarFichas = () => window.dispatchEvent(new Event(AVISO_FICHAS));

/**
 * Las fichas, al lado del botón de cuenta.
 *
 * El número se pide desde el navegador, no se dibuja en el servidor: si el
 * encabezado leyera la cookie, todas las páginas del sitio pasarían a
 * generarse en cada visita y se perdería el cacheo de las tablas y los
 * partidos. Hasta que llega la respuesta no se muestra nada, así que quien
 * no tiene cuenta no ve ningún hueco.
 */
export function Fichas() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const ruta = usePathname();
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    let vigente = true;
    const pedir = () => {
      fetch("/api/mi-estado", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { autenticado: false }))
        .then((d) => {
          if (!vigente) return;
          setEstado(d);
          if (d.prediccionesAcertadas > 0) {
            setAviso(`¡Acertaste ${d.prediccionesAcertadas === 1 ? "un resultado" : `${d.prediccionesAcertadas} resultados`}! Ganaste ${d.fichasGanadas} fichas.`);
            setTimeout(() => setAviso(""), 8000);
          }
        })
        .catch(() => vigente && setEstado({ autenticado: false }));
    };
    pedir();

    // El minijuego avisa cuando gastó una ficha: la página no cambia de
    // dirección, así que sin este aviso el número quedaría viejo.
    const alVolver = () => document.visibilityState === "visible" && pedir();
    window.addEventListener(AVISO_FICHAS, pedir);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vigente = false;
      window.removeEventListener(AVISO_FICHAS, pedir);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [ruta]);

  if (!estado?.autenticado || typeof estado.fichas !== "number") return null;

  return (
    <>
      {aviso && (
        <div role="status" className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-[460px] rounded-[14px] border border-acc bg-card p-4 text-sm shadow-lg md:bottom-6 md:left-auto md:right-6 md:mx-0">
          {aviso}
        </div>
      )}
    <Link
      href="/cuenta"
      title={`${estado.fichas} fichas`}
      className="flex h-11 items-center gap-1.5 rounded-[10px] border border-line px-3 text-sm hover:text-acc"
    >
      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-acc" />
      <span className="font-semibold tabular-nums">{estado.fichas}</span>
      <span className="sr-only">fichas</span>
    </Link>
    </>
  );
}

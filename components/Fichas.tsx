"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Estado = { autenticado: boolean; fichas?: number; tope?: number };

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

  useEffect(() => {
    let vigente = true;
    const pedir = () => {
      fetch("/api/mi-estado", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { autenticado: false }))
        .then((d) => vigente && setEstado(d))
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
    <Link
      href="/cuenta"
      title={`${estado.fichas} de ${estado.tope} fichas`}
      className="flex h-11 items-center gap-1.5 rounded-[10px] border border-line px-3 text-sm hover:text-acc"
    >
      <span aria-hidden="true" className="inline-block h-2.5 w-2.5 rounded-full bg-acc" />
      <span className="font-semibold tabular-nums">{estado.fichas}</span>
      <span className="sr-only">fichas</span>
    </Link>
  );
}

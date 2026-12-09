"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * Vuelve a pedir los datos de la página cada `segundos` sin recargarla, para
 * que los partidos en vivo se vean al minuto. No hace nada si `activo` es
 * falso (por ejemplo, cuando no hay ningún partido en juego) ni con la
 * pestaña oculta.
 */
export function AutoRefrescar({ segundos = 30, activo = true }: { segundos?: number; activo?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!activo) return;
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, segundos * 1000);
    const alVolver = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [activo, segundos, router]);
  return null;
}

"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/** Cada cuánto avisa que la pestaña sigue abierta (los conectados se cuentan con esto). */
const LATIDO_MS = 60_000;

function idVisitante(): string | null {
  try {
    let id = localStorage.getItem("golero:visitante");
    if (!id) {
      id = crypto.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem("golero:visitante", id);
    }
    return id;
  } catch {
    return null;
  }
}

const dispositivo = () => {
  const w = window.innerWidth;
  return w < 640 ? "celular" : w < 1024 ? "tablet" : "compu";
};

function avisar(path: string, nueva: boolean) {
  const id = idVisitante();
  if (!id) return;
  fetch("/api/visita", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id, path, nueva, device: dispositivo() }),
    keepalive: true,
  }).catch(() => {});
}

/** Cuenta la visita y, mientras la pestaña está a la vista, manda una señal por minuto. */
export function Visitas() {
  const path = usePathname();

  useEffect(() => {
    avisar(path, true);
    const latido = setInterval(() => {
      if (document.visibilityState === "visible") avisar(path, false);
    }, LATIDO_MS);
    const alVolver = () => document.visibilityState === "visible" && avisar(path, false);
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      clearInterval(latido);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [path]);

  return null;
}

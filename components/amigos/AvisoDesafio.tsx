"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { accionAceptarDuelo, accionCerrarDuelo } from "@/lib/duelos/acciones";

type Pendientes = { autenticado: boolean; invitaciones: Array<{ id: number; de: string; tipo: string }>; enCurso: number | null };

/**
 * Avisa en cualquier página que un amigo te desafió. Pregunta cada 6 segundos,
 * solo con la pestaña a la vista y solo si hay una sesión abierta. El HTML del
 * sitio sigue siendo el mismo para todos: esto se pide desde el navegador.
 */
export function AvisoDesafio() {
  const ruta = usePathname();
  const router = useRouter();
  const [datos, setDatos] = useState<Pendientes | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const enDuelo = ruta.startsWith("/duelo/");

  useEffect(() => {
    if (enDuelo) return;
    let vigente = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const pedir = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch("/api/duelos/pendientes", { cache: "no-store" });
          const d = (await r.json()) as Pendientes;
          if (!vigente) return;
          setDatos(d);
          if (!d.autenticado) return; // sin sesión no se vuelve a preguntar
        } catch {
          /* sin red: se reintenta */
        }
      }
      if (vigente) timer = setTimeout(pedir, 6000);
    };
    pedir();
    return () => {
      vigente = false;
      if (timer) clearTimeout(timer);
    };
  }, [enDuelo, ruta]);

  if (enDuelo || !datos?.autenticado) return null;
  const invitacion = datos.invitaciones[0];
  if (!invitacion && datos.enCurso === null) return null;

  async function aceptar(id: number) {
    setOcupado(true);
    setError("");
    const r = await accionAceptarDuelo(id);
    setOcupado(false);
    if (r.ok) router.push(`/duelo/${id}`);
    else {
      setError(r.error);
      setDatos((d) => (d ? { ...d, invitaciones: d.invitaciones.filter((i) => i.id !== id) } : d));
    }
  }

  async function rechazar(id: number) {
    setDatos((d) => (d ? { ...d, invitaciones: d.invitaciones.filter((i) => i.id !== id) } : d));
    await accionCerrarDuelo(id);
  }

  return (
    <div role="alert" className="fixed inset-x-3 bottom-20 z-40 mx-auto max-w-[460px] rounded-[14px] border border-acc bg-card p-4 shadow-lg md:bottom-6 md:left-auto md:right-6 md:mx-0">
      {invitacion ? (
        <>
          <p className="text-sm">
            <strong className="font-semibold text-acc">@{invitacion.de}</strong> te desafía en vivo: «{invitacion.tipo}».
          </p>
          {error && <p className="mt-1 text-xs text-mut">{error}</p>}
          <div className="mt-3 flex gap-2">
            <button type="button" disabled={ocupado} onClick={() => aceptar(invitacion.id)} className="h-11 flex-1 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60">
              {ocupado ? "Entrando…" : "Aceptar"}
            </button>
            <button type="button" onClick={() => rechazar(invitacion.id)} className="h-11 rounded-[10px] border border-line px-4 text-sm hover:text-acc">
              Ahora no
            </button>
          </div>
        </>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm">Tenés un desafío en curso.</p>
          <Link href={`/duelo/${datos.enCurso}`} className="flex h-11 items-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
            Volver
          </Link>
        </div>
      )}
    </div>
  );
}

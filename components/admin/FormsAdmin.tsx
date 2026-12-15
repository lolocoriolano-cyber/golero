"use client";

import { useActionState } from "react";
import { accionFichas, accionInstagramPrueba, accionTarea, type EstadoAdmin } from "@/lib/admin-acciones";

const inicial: EstadoAdmin = {};

function Aviso({ e }: { e: EstadoAdmin }) {
  if (e.error) return <p className="mt-2 text-xs text-[color:var(--live,#FF8A7A)]">{e.error}</p>;
  if (e.aviso) return <p className="mt-2 break-words text-xs text-acc">{e.aviso}</p>;
  return null;
}

export function FormFichas({ id }: { id: number }) {
  const [estado, accion, pendiente] = useActionState(accionFichas, inicial);
  return (
    <form action={accion} className="flex flex-col">
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <input name="cantidad" type="number" min={1} max={1000} defaultValue={10} className="h-9 w-20 rounded-[8px] border border-line bg-bg px-2 text-sm" />
        <button disabled={pendiente} className="h-9 rounded-[8px] border border-line px-3 text-xs font-medium hover:text-acc disabled:opacity-60">
          {pendiente ? "…" : "Dar fichas"}
        </button>
      </div>
      <Aviso e={estado} />
    </form>
  );
}

const TAREAS: Array<{ id: string; nombre: string }> = [
  { id: "discover", nombre: "Buscar ligas nuevas" },
  { id: "matches", nombre: "Partidos de hoy" },
  { id: "live", nombre: "En vivo" },
  { id: "standings", nombre: "Una tabla" },
  { id: "temporada", nombre: "Una temporada" },
  { id: "eventos", nombre: "Goles y estadísticas" },
  { id: "formaciones", nombre: "Formaciones e historial" },
  { id: "planteles", nombre: "Planteles" },
  { id: "noticias", nombre: "Noticias" },
];

export function BotonesTareas() {
  const [estado, accion, pendiente] = useActionState(accionTarea, inicial);
  return (
    <form action={accion}>
      <div className="flex flex-wrap gap-2">
        {TAREAS.map((t) => (
          <button
            key={t.id}
            name="tarea"
            value={t.id}
            disabled={pendiente}
            className="h-9 rounded-full border border-line px-4 text-xs font-medium hover:text-acc disabled:opacity-60"
          >
            {t.nombre}
          </button>
        ))}
      </div>
      {pendiente && <p className="mt-2 text-xs text-mut">Corriendo… puede tardar hasta un minuto.</p>}
      <Aviso e={estado} />
    </form>
  );
}

export function BotonPruebaInstagram() {
  const [estado, accion, pendiente] = useActionState(accionInstagramPrueba, inicial);
  return (
    <form action={accion}>
      <button
        disabled={pendiente}
        className="h-9 rounded-full border border-acc px-4 text-xs font-medium text-acc hover:bg-acc hover:text-bg disabled:opacity-60"
      >
        {pendiente ? "Publicando…" : "Publicar una prueba ahora"}
      </button>
      <Aviso e={estado} />
    </form>
  );
}

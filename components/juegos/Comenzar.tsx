"use client";

import { useActionState, useState } from "react";
import { accionComenzar, type EstadoJuego } from "@/lib/juegos/acciones";
import { DIFICULTADES } from "@/lib/juegos/reglas";

const vacio: EstadoJuego = {};

export type ListasEquipos = Record<number, Array<{ equipo: string; n: number }>>;

export function Comenzar({ listas, fichas }: { listas: ListasEquipos; fichas: number }) {
  const [estado, accion, pendiente] = useActionState(accionComenzar, vacio);
  const [dificultad, setDificultad] = useState(1);
  const sinFichas = fichas < 1;
  const equipos = listas[dificultad] ?? [];

  return (
    <form action={accion} className="flex flex-col gap-5">
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Dificultad</legend>
        <div className="grid gap-2">
          {DIFICULTADES.map((d) => (
            <label
              key={d.nivel}
              className={`flex cursor-pointer items-center gap-3 rounded-[10px] border px-3 py-3 ${
                dificultad === d.nivel ? "border-acc" : "border-line"
              }`}
            >
              <input
                type="radio"
                name="dificultad"
                value={d.nivel}
                checked={dificultad === d.nivel}
                onChange={() => setDificultad(d.nivel)}
                className="accent-[color:var(--acc)]"
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{d.nombre}</span>
                <span className="block text-xs text-mut">{d.detalle}</span>
              </span>
              <span className="shrink-0 text-right text-xs tabular-nums">
                <span className="block font-semibold text-acc">+{d.premio}</span>
                <span className="block text-mut">−{d.castigo}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label htmlFor="equipo" className="mb-1.5 block text-sm font-medium">
          Equipo
        </label>
        <select
          id="equipo"
          name="equipo"
          defaultValue=""
          className="h-11 w-full rounded-[10px] border border-line bg-bg px-3 text-base md:text-sm"
        >
          <option value="">Cualquier equipo</option>
          {equipos.map((e) => (
            <option key={e.equipo} value={e.equipo}>
              {e.equipo} ({e.n})
            </option>
          ))}
        </select>
        <p className="mt-1.5 text-xs text-mut">
          Entre paréntesis, cuántos partidos tenemos de ese equipo en esta dificultad.
        </p>
      </div>

      {estado.error && (
        <p role="alert" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-[color:var(--live,#FF8A7A)]">
          {estado.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pendiente || sinFichas}
        className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60"
      >
        {sinFichas ? "Sin fichas" : pendiente ? "Preparando…" : "Jugar (1 ficha)"}
      </button>
    </form>
  );
}

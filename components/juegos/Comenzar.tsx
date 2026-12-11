"use client";

import { useActionState, useEffect, useState } from "react";
import { accionComenzar, type EstadoJuego } from "@/lib/juegos/acciones";
import { DIFICULTADES } from "@/lib/juegos/reglas";

const vacio: EstadoJuego = {};

export function Comenzar({ fichas, clubes = [] }: { fichas: number; clubes?: Array<{ nombre: string; partidos: number }> }) {
  const [estado, accion, pendiente] = useActionState(accionComenzar, vacio);
  const [dificultad, setDificultad] = useState(1);
  const [club, setClub] = useState("");
  // El último club elegido se recuerda en este navegador (después de cargar, para no romper la hidratación).
  useEffect(() => {
    try {
      const guardado = localStorage.getItem("golero:resultado-club");
      if (guardado) setClub(guardado);
    } catch {}
  }, []);
  const clubValido = clubes.some((c) => c.nombre === club) ? club : "";
  const sinFichas = fichas < 1;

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

      {clubes.length > 0 && (
        <label className="flex flex-col gap-2">
          <span className="text-sm font-medium">¿De qué club querés que salgan los partidos?</span>
          <select
            name="club"
            value={clubValido}
            onChange={(e) => {
              setClub(e.target.value);
              try {
                localStorage.setItem("golero:resultado-club", e.target.value);
              } catch {}
            }}
            className="h-11 rounded-[10px] border border-line bg-bg px-3 text-sm"
          >
            <option value="">Todos los clubes</option>
            {clubes.map((c) => (
              <option key={c.nombre} value={c.nombre}>
                {c.nombre} ({c.partidos})
              </option>
            ))}
          </select>
          {clubValido && (
            <span className="text-xs text-mut">
              Primero salen partidos de {clubValido} en la dificultad elegida; si no quedan, de cualquier dificultad (el premio y el castigo son los del partido).
            </span>
          )}
        </label>
      )}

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

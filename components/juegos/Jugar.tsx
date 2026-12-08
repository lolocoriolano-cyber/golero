"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { ronda } from "@/lib/traducir";
import { useRouter } from "next/navigation";
import { avisarFichas } from "@/components/Fichas";
import { accionResponder, type EstadoJuego } from "@/lib/juegos/acciones";
import type { PreguntaVisible, Resolucion } from "@/lib/juegos/reglas";

const vacio: EstadoJuego = {};

const campo =
  "sin-flechas h-14 w-20 shrink-0 rounded-[10px] border border-line bg-bg text-center font-display text-3xl font-bold tabular-nums";

export function Jugar({ pregunta }: { pregunta: PreguntaVisible }) {
  const [estado, accion, pendiente] = useActionState(accionResponder, vacio);
  const [resta, setResta] = useState(pregunta.restaMs);
  const form = useRef<HTMLFormElement>(null);
  const vencida = useRef<HTMLInputElement>(null);
  const yaMandado = useRef(false);
  const router = useRouter();

  // Este componente aparece justo después de que la jugada cobró la ficha,
  // así que es el momento de avisarle al encabezado que el número cambió.
  useEffect(() => {
    avisarFichas();
  }, []);

  // El reloj es solo para que el jugador lo vea. El límite de verdad lo
  // controla el servidor: aunque alguien lo frene, la respuesta tardía se
  // rechaza igual.
  useEffect(() => {
    if (estado.resultado) return;
    const fin = Date.now() + pregunta.restaMs;
    const t = setInterval(() => {
      const queda = fin - Date.now();
      setResta(queda);
      if (queda <= 0 && !yaMandado.current) {
        yaMandado.current = true;
        if (vencida.current) vencida.current.value = "1";
        // Los casilleros están vacíos y son obligatorios, así que el
        // navegador bloquearía el envío. Acá ya no importa lo que tengan:
        // la jugada se cierra como error igual.
        if (form.current) form.current.noValidate = true;
        form.current?.requestSubmit();
      }
    }, 100);
    return () => clearInterval(t);
  }, [pregunta.restaMs, pregunta.rondaId, estado.resultado]);

  if (estado.resultado) return <Resultado r={estado.resultado} alVolver={() => router.refresh()} />;

  const segundos = Math.max(0, Math.ceil(resta / 1000));
  const porcentaje = Math.max(0, Math.min(100, (resta / (pregunta.restaMs || 1)) * 100));
  const apurado = segundos <= 5;

  return (
    <form ref={form} action={accion} className="flex flex-col gap-5">
      <input type="hidden" name="ronda" value={pregunta.rondaId} />
      <input ref={vencida} type="hidden" name="vencida" defaultValue="0" />

      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-xs text-mut">Tiempo</span>
          <span
            className={`font-display text-lg font-bold tabular-nums ${apurado ? "text-[color:var(--live,#FF8A7A)]" : ""}`}
          >
            {segundos}s
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
          <div
            className={`h-full rounded-full ${apurado ? "bg-[color:var(--live,#FF8A7A)]" : "bg-acc"}`}
            style={{ width: `${porcentaje}%`, transition: "width 100ms linear" }}
          />
        </div>
      </div>

      <div className="text-center">
        <p className="text-xs uppercase tracking-wide text-mut">
          {pregunta.competicion} · {ronda(pregunta.instancia)} · {pregunta.anio}
        </p>
        {pregunta.sede && <p className="mt-0.5 text-xs text-mut">{pregunta.sede}</p>}
      </div>

      {/* Como un marcador, uno arriba del otro: en celular los nombres largos
          no entran al lado de los casilleros. */}
      <div className="flex flex-col gap-3">
        {[
          { equipo: pregunta.equipoA, campoNombre: "golesA", primero: true },
          { equipo: pregunta.equipoB, campoNombre: "golesB", primero: false },
        ].map((lado) => (
          <label key={lado.campoNombre} className="flex items-center gap-3">
            <span className="min-w-0 flex-1 font-display text-lg font-bold leading-tight">{lado.equipo}</span>
            <input
              name={lado.campoNombre}
              type="number"
              min={0}
              max={20}
              required
              inputMode="numeric"
              autoFocus={lado.primero}
              aria-label={`Goles de ${lado.equipo}`}
              className={campo}
            />
          </label>
        ))}
      </div>

      {estado.error && (
        <p role="alert" className="text-center text-sm text-[color:var(--live,#FF8A7A)]">
          {estado.error}
        </p>
      )}

      <button
        type="submit"
        disabled={pendiente}
        className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60"
      >
        {pendiente ? "Corrigiendo…" : "Responder"}
      </button>
      <p className="text-center text-xs text-mut">
        Si se te acaba el tiempo cuenta como error. El resultado es el del partido: si se definió por
        penales, poné el marcador antes de los penales.
      </p>
    </form>
  );
}

function Resultado({ r, alVolver }: { r: Resolucion; alVolver: () => void }) {
  const bien = r.acerto;
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p
        className={`font-display text-2xl font-bold ${bien ? "text-acc" : "text-[color:var(--live,#FF8A7A)]"}`}
      >
        {bien ? "¡Acertaste!" : r.porTiempo ? "Se te acabó el tiempo" : "No era"}
      </p>

      <div>
        <p className="text-xs uppercase tracking-wide text-mut">
          {r.competicion} · {ronda(r.instancia)} · {r.anio}
        </p>
        <p className="mt-1 font-display text-xl font-bold">
          {r.equipoA} <span className="text-acc">{r.golesA} — {r.golesB}</span> {r.equipoB}
        </p>
        {r.nota && <p className="mt-1 text-sm text-mut">{r.nota}</p>}
      </div>

      <p className="font-display text-3xl font-bold tabular-nums">
        <span className={bien ? "text-acc" : "text-[color:var(--live,#FF8A7A)]"}>
          {r.eloDelta > 0 ? "+" : ""}
          {r.eloDelta}
        </span>
        <span className="ml-2 align-middle text-base font-medium text-mut">ELO · ahora {r.eloNuevo}</span>
      </p>

      <button
        type="button"
        onClick={alVolver}
        className="h-12 w-full rounded-[10px] bg-acc px-4 font-semibold text-bg"
      >
        Seguir jugando
      </button>
    </div>
  );
}

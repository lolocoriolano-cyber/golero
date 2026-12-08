"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { avisarFichas } from "@/components/Fichas";
import {
  accionComenzarOpciones,
  accionResponderOpciones,
  type EstadoOpciones,
} from "@/lib/juegos/acciones-opciones";
import type { Opcion, PreguntaOpciones, ResolucionOpciones } from "@/lib/juegos/opciones-reglas";

const vacio: EstadoOpciones = {};
const rojo = "text-[color:var(--live,#FF8A7A)]";

function Escudo({ src }: { src?: string | null }) {
  if (!src) return null;
  // Si el escudo no carga, se esconde en vez de mostrar el ícono de imagen rota.
  return (
    <img
      src={src}
      alt=""
      width={28}
      height={28}
      onError={(e) => {
        e.currentTarget.style.display = "none";
      }}
      className="h-7 w-7 shrink-0 rounded-full object-contain"
    />
  );
}

export function ComenzarOpciones({ juego, fichas }: { juego: string; fichas: number }) {
  const [estado, accion, pendiente] = useActionState(accionComenzarOpciones, vacio);
  const sinFichas = fichas < 1;
  return (
    <form action={accion} className="flex flex-col gap-3">
      <input type="hidden" name="juego" value={juego} />
      {estado.error && (
        <p role="alert" className={`rounded-[10px] border border-line bg-bg px-3 py-2 text-sm ${rojo}`}>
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

function Encabezado({ contexto, enunciado }: { contexto: string[]; enunciado: string }) {
  return (
    <div className="text-center">
      {contexto.map((c, i) => (
        <p key={i} className={i === 0 ? "text-xs uppercase tracking-wide text-mut" : "mt-0.5 text-xs text-mut"}>
          {c}
        </p>
      ))}
      <p className="mt-3 font-display text-xl font-bold">{enunciado}</p>
    </div>
  );
}

function Datos({ datos }: { datos: NonNullable<PreguntaOpciones["datos"]> }) {
  return (
    <dl className="grid grid-cols-7 gap-1 rounded-[10px] border border-line bg-bg p-2 text-center">
      {datos.map((d) => (
        <div key={d.etiqueta}>
          <dt className="text-[11px] text-mut">{d.etiqueta}</dt>
          <dd className="font-display text-lg font-bold tabular-nums">{d.valor}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Dos o cuatro opciones en grilla; tres (con el empate al medio) una debajo de la otra. */
const claseGrilla = (n: number) => (n === 3 ? "grid gap-2" : "grid gap-2 sm:grid-cols-2");

export function JugarOpciones({ pregunta }: { pregunta: PreguntaOpciones }) {
  const [estado, accion, pendiente] = useActionState(accionResponderOpciones, vacio);
  const [resta, setResta] = useState(pregunta.restaMs);
  const form = useRef<HTMLFormElement>(null);
  const vencida = useRef<HTMLInputElement>(null);
  const yaMandado = useRef(false);
  const router = useRouter();

  useEffect(() => {
    avisarFichas();
  }, []);

  // El reloj es solo para mostrar: el servidor tiene su propio límite.
  useEffect(() => {
    if (estado.resultado) return;
    const fin = Date.now() + pregunta.restaMs;
    const t = setInterval(() => {
      const queda = fin - Date.now();
      setResta(queda);
      if (queda <= 0 && !yaMandado.current) {
        yaMandado.current = true;
        if (vencida.current) vencida.current.value = "1";
        form.current?.requestSubmit();
      }
    }, 100);
    return () => clearInterval(t);
  }, [pregunta.restaMs, pregunta.rondaId, estado.resultado]);

  if (estado.resultado) {
    return <Resultado r={estado.resultado} alVolver={() => router.refresh()} />;
  }

  const segundos = Math.max(0, Math.ceil(resta / 1000));
  const porcentaje = Math.max(0, Math.min(100, (resta / (pregunta.restaMs || 1)) * 100));
  const apurado = segundos <= 3;

  return (
    <form ref={form} action={accion} className="flex flex-col gap-5">
      <input type="hidden" name="ronda" value={pregunta.rondaId} />
      <input ref={vencida} type="hidden" name="vencida" defaultValue="0" />

      <div>
        <div className="mb-1 flex items-baseline justify-between">
          <span className="text-xs text-mut">Tiempo</span>
          <span className={`font-display text-lg font-bold tabular-nums ${apurado ? rojo : ""}`}>{segundos}s</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
          <div
            className={`h-full rounded-full ${apurado ? "bg-[color:var(--live,#FF8A7A)]" : "bg-acc"}`}
            style={{ width: `${porcentaje}%`, transition: "width 100ms linear" }}
          />
        </div>
      </div>

      <Encabezado contexto={pregunta.contexto} enunciado={pregunta.enunciado} />
      {pregunta.datos && <Datos datos={pregunta.datos} />}

      <div className={claseGrilla(pregunta.opciones.length)}>
        {pregunta.opciones.map((o) => (
          <button
            key={o.id}
            type="submit"
            name="opcion"
            value={o.id}
            disabled={pendiente}
            className="flex min-h-14 items-center justify-center gap-3 rounded-[10px] border border-line bg-bg px-4 py-3 text-center font-semibold hover:border-acc hover:text-acc disabled:opacity-60"
          >
            <Escudo src={o.escudo} />
            <span className="min-w-0">{o.texto}</span>
          </button>
        ))}
      </div>

      {estado.error && (
        <p role="alert" className={`text-center text-sm ${rojo}`}>
          {estado.error}
        </p>
      )}
      <p className="text-center text-xs text-mut">Si se te acaba el tiempo cuenta como error.</p>
    </form>
  );
}

function marcaOpcion(o: Opcion, r: ResolucionOpciones): string {
  if (o.id === r.correcta) return "border-acc text-acc";
  if (o.id === r.respuesta) return `border-[color:var(--live,#FF8A7A)] ${rojo}`;
  return "border-line text-mut";
}

export function Resultado({ r, alVolver }: { r: ResolucionOpciones; alVolver?: () => void }) {
  const bien = r.acerto;
  return (
    <div className="flex flex-col items-center gap-4 text-center">
      <p className={`font-display text-2xl font-bold ${bien ? "text-acc" : rojo}`}>
        {bien ? "¡Bien!" : r.porTiempo ? "Se te acabó el tiempo" : "No era"}
      </p>

      <Encabezado contexto={r.contexto} enunciado={r.revelado.titulo} />

      <div className={`w-full ${claseGrilla(r.opciones.length)}`}>
        {r.opciones.map((o) => (
          <div
            key={o.id}
            className={`flex min-h-12 items-center justify-center gap-3 rounded-[10px] border bg-bg px-4 py-2 text-sm font-semibold ${marcaOpcion(o, r)}`}
          >
            <Escudo src={o.escudo} />
            <span>{o.texto}</span>
          </div>
        ))}
      </div>

      {r.revelado.lineas.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm text-mut">
          {r.revelado.lineas.map((l, i) => (
            <li key={i}>{l}</li>
          ))}
        </ul>
      )}
      {r.revelado.fuente && <p className="text-xs text-mut">Fuente: {r.revelado.fuente}</p>}

      <p className="font-display text-3xl font-bold tabular-nums">
        <span className={bien ? "text-acc" : rojo}>
          {r.eloDelta > 0 ? "+" : ""}
          {r.eloDelta}
        </span>
        <span className="ml-2 align-middle text-base font-medium text-mut">ELO · ahora {r.eloNuevo}</span>
      </p>

      {alVolver && (
        <button type="button" onClick={alVolver} className="h-12 w-full rounded-[10px] bg-acc px-4 font-semibold text-bg">
          Seguir jugando
        </button>
      )}
    </div>
  );
}

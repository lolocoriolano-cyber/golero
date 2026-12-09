"use client";

import Link from "next/link";
import { useState } from "react";
import { accionElegir, accionOfertas, accionReiniciar } from "@/lib/fantasy/acciones";
import type { EstadoFantasy } from "@/lib/fantasy/fantasy";
import { LUGAR_DT, puestoDeLugar, quimicaDe, type DTElegido, type Jugador, type Plantel } from "@/lib/fantasy/reglas";

const color = (m: number) => (m >= 90 ? "text-acc" : m >= 80 ? "text-ink" : "text-mut");
const esJugador = (x: Jugador | DTElegido): x is Jugador => "playerId" in x;
const NOMBRE_PUESTO = { POR: "portero", DEF: "defensor", MED: "mediocampista", DEL: "delantero" } as const;

export function Fantasy({ inicial }: { inicial: EstadoFantasy }) {
  const [e, setE] = useState(inicial);
  const [abierto, setAbierto] = useState<{ lugar: number; opciones: Array<Jugador | DTElegido> } | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function abrir(lugar: number) {
    if (ocupado) return;
    setOcupado(true);
    setError("");
    const r = await accionOfertas(lugar);
    setOcupado(false);
    if (r.ok) {
      setE(r.estado);
      setAbierto({ lugar, opciones: r.opciones });
    } else setError(r.error);
  }

  async function elegir(indice: number) {
    if (!abierto || ocupado) return;
    setOcupado(true);
    setError("");
    const r = await accionElegir(abierto.lugar, indice);
    setOcupado(false);
    if (r.ok) {
      setE(r.estado);
      setAbierto(null);
    } else setError(r.error);
  }

  async function reiniciar() {
    if (!confirm("¿Borrar tu equipo y armarlo de nuevo?")) return;
    setOcupado(true);
    const r = await accionReiniciar();
    setOcupado(false);
    if (r.ok) {
      setE(r.estado);
      setAbierto(null);
    }
  }

  const slot = (i: number) => <Lugar key={i} plantel={e.plantel} i={i} activo={abierto?.lugar === i} onClick={() => abrir(i)} />;
  const fila = (ids: number[]) => <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${ids.length}, minmax(0, 1fr))` }}>{ids.map(slot)}</div>;
  const r = e.resultado;
  const dt = e.plantel.dt;
  const elegidos = e.plantel.lugares.filter(Boolean).length + (dt ? 1 : 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <Dato etiqueta="Valoración" valor={r.titulares ? String(r.valoracion) : "–"} acc />
        <Dato etiqueta="Química" valor={`${r.quimica}%`} />
        <Dato etiqueta="Elegidos" valor={`${elegidos}/12`} />
      </div>

      {!r.completo && (
        <p className="text-sm text-mut">
          Tocá un lugar vacío: se abren 5 jugadores al azar y elegís uno. Los muy buenos salen poco y lo que elegís queda fijo. La química sube si juntás jugadores del mismo club, de la misma liga y un DT de esa liga o país.
        </p>
      )}

      <section className="rounded-[14px] border border-line bg-card p-3">
        <div className="flex flex-col gap-2">
          {fila([9, 10])}
          {fila([5, 6, 7, 8])}
          {fila([1, 2, 3, 4])}
          {fila([0])}
        </div>
        <h3 className="mb-2 mt-4 text-sm font-semibold">DT</h3>
        <button type="button" onClick={() => abrir(LUGAR_DT)} disabled={!!dt} className={`flex min-h-[56px] w-full items-center gap-3 rounded-[10px] border px-3 text-left ${dt ? "border-line bg-bg" : abierto?.lugar === LUGAR_DT ? "border-acc" : "border-dashed border-line text-mut hover:border-acc"}`}>
          {dt ? (
            <>
              <span className={`font-display text-lg font-bold tabular-nums ${color(dt.media)}`}>{dt.media}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium">{dt.nombre}</span>
                <span className="block truncate text-xs text-mut">{dt.pais}</span>
              </span>
            </>
          ) : (
            <span className="text-xs">+ DT</span>
          )}
        </button>
      </section>

      {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}

      {abierto && (
        <section className="flex flex-col gap-3 rounded-[14px] border border-acc bg-card p-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">Elegí {abierto.lugar === LUGAR_DT ? "tu DT" : `un ${NOMBRE_PUESTO[puestoDeLugar(abierto.lugar)]}`}</h3>
            <button type="button" onClick={() => setAbierto(null)} className="text-sm text-mut hover:text-acc">Cerrar</button>
          </div>
          <p className="text-xs text-mut">Estas 5 opciones quedan guardadas hasta que elijas.</p>
          <ul className="flex flex-col gap-2">
            {abierto.opciones.map((o, k) => (
              <li key={k}>
                <button type="button" disabled={ocupado} onClick={() => elegir(k)} className="flex w-full items-center gap-3 rounded-[10px] border border-line bg-bg px-3 py-2 text-left hover:border-acc disabled:opacity-60">
                  <span className={`w-9 shrink-0 text-center font-display text-xl font-bold tabular-nums ${color(o.media)}`}>{o.media}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{o.nombre}</span>
                    <span className="block truncate text-xs text-mut">{esJugador(o) ? o.equipo : o.pais}</span>
                  </span>
                  {o.media >= 90 && <span className="shrink-0 rounded-full border border-acc px-2 py-0.5 text-[10px] font-semibold text-acc">Élite</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {r.completo && (
        <div className="flex flex-wrap gap-2">
          <Link href="/minijuegos/fantasy/torneo" className="flex h-11 items-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Jugar el torneo</Link>
        </div>
      )}

      {elegidos > 0 && (
        <button type="button" disabled={ocupado} onClick={reiniciar} className="self-start text-xs text-mut hover:text-acc">Borrar y armar de nuevo</button>
      )}

      <p className="text-xs text-mut">
        La media (60 a 99) la calcula Golero con cuánto juega cada jugador y el nivel de su club y su liga; la de los DT es una estimación de Golero. No son datos oficiales.{" "}
        <Link href="/minijuegos/fantasy/reglas" className="text-acc">Ver las reglas</Link>
      </p>
    </div>
  );
}

function Dato({ etiqueta, valor, acc = false }: { etiqueta: string; valor: string; acc?: boolean }) {
  return (
    <div className="rounded-[10px] border border-line bg-bg px-1 py-2 text-center">
      <p className="text-[11px] text-mut">{etiqueta}</p>
      <p className={`font-display text-lg font-bold tabular-nums ${acc ? "text-acc" : ""}`}>{valor}</p>
    </div>
  );
}

function Lugar({ plantel, i, activo, onClick }: { plantel: Plantel; i: number; activo: boolean; onClick: () => void }) {
  const j = plantel.lugares[i];
  const q = quimicaDe(plantel, i);
  return (
    <button type="button" disabled={!!j} onClick={onClick} className={`flex min-h-[68px] w-full min-w-0 flex-col items-center justify-center rounded-[10px] border px-1 py-1 text-center ${j ? "border-line bg-bg" : activo ? "border-acc" : "border-dashed border-line text-mut hover:border-acc"}`}>
      {j ? (
        <>
          <span className={`font-display text-lg font-bold tabular-nums leading-none ${color(j.media)}`}>{j.media}</span>
          <span className="mt-1 w-full truncate text-[11px] font-medium">{j.nombre}</span>
          <span className="w-full truncate text-[10px] text-mut">{j.puesto} · {j.equipo}</span>
          <span aria-label={`Química ${q} de 3`} className="mt-0.5 flex gap-0.5">
            {[0, 1, 2].map((k) => <span key={k} className={`h-1.5 w-3 rounded-full ${k < q ? "bg-acc" : "bg-line"}`} />)}
          </span>
        </>
      ) : (
        <span className="text-xs">+ {puestoDeLugar(i)}</span>
      )}
    </button>
  );
}

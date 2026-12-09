"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accionBuscarDTs, accionBuscarJugadores, accionComprar, accionComprarDT, accionMover, accionVender, accionVenderDT } from "@/lib/fantasy/acciones";
import type { DTMercado, EstadoFantasy, JugadorMercado } from "@/lib/fantasy/fantasy";
import { LUGARES, millones, PRESUPUESTO, puestoDeLugar, PUESTOS, quimicaDe, TITULARES, type DTElegido, type Jugador, type Plantel, type Puesto } from "@/lib/fantasy/reglas";

const color = (m: number) => (m >= 90 ? "text-acc" : m >= 80 ? "text-ink" : "text-mut");
type Mercado = { tipo: "jugador"; puesto: Puesto | null } | { tipo: "dt" };

export function Fantasy({ inicial }: { inicial: EstadoFantasy }) {
  const [e, setE] = useState(inicial);
  const [sel, setSel] = useState<number | null>(null);
  const [mercado, setMercado] = useState<Mercado | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function correr(f: () => Promise<{ ok: true; estado: EstadoFantasy } | { ok: false; error: string }>) {
    setOcupado(true);
    setError("");
    const r = await f();
    setOcupado(false);
    if (r.ok) setE(r.estado);
    else setError(r.error);
    return r.ok;
  }

  async function tocar(i: number) {
    if (ocupado) return;
    setError("");
    if (sel === null) {
      if (e.plantel.lugares[i]) setSel(i);
      else {
        const pl = puestoDeLugar(i);
        setMercado({ tipo: "jugador", puesto: pl === "BAN" ? null : pl });
      }
      return;
    }
    if (sel === i) return setSel(null);
    const a = sel;
    setSel(null);
    await correr(() => accionMover(a, i));
  }

  const slot = (i: number) => <Lugar key={i} plantel={e.plantel} i={i} marcado={sel === i} onClick={() => tocar(i)} />;
  const fila = (ids: number[]) => <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${ids.length}, minmax(0, 1fr))` }}>{ids.map(slot)}</div>;
  const seleccionado = sel !== null ? e.plantel.lugares[sel] : null;
  const r = e.resultado;
  const dt = e.plantel.dt;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-4 gap-2">
        <Dato etiqueta="Valoración" valor={r.titulares ? String(r.valoracion) : "–"} acc />
        <Dato etiqueta="Química" valor={`${r.quimica}%`} />
        <Dato etiqueta="Media" valor={r.titulares ? String(r.media) : "–"} />
        <Dato etiqueta="Dinero" valor={millones(e.disponible)} />
      </div>

      {!r.completo && (
        <p className="text-sm text-mut">
          Armá tu equipo con {millones(PRESUPUESTO)}: 11 titulares, 11 suplentes y un DT. Tocá un lugar vacío para buscar y comprar. Más media cuesta mucho más, y la química sube si juntás jugadores del mismo club, de la misma liga y un DT de esa liga o país.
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
        <BotonDT dt={dt} onClick={() => setMercado({ tipo: "dt" })} onVender={() => correr(accionVenderDT)} ocupado={ocupado} />
        <h3 className="mb-2 mt-4 text-sm font-semibold">Suplentes</h3>
        <div className="grid grid-cols-3 gap-2">{Array.from({ length: LUGARES - TITULARES }, (_, k) => slot(TITULARES + k))}</div>
      </section>

      {sel !== null && seleccionado && (
        <div className="flex flex-wrap items-center gap-2 rounded-[12px] border border-acc bg-card p-3 text-sm">
          <span className="min-w-0 flex-1">
            <strong className="font-semibold">{seleccionado.nombre}</strong> — tocá otro lugar para mover o cambiar
          </span>
          <button type="button" disabled={ocupado} onClick={() => { const l = sel; setSel(null); correr(() => accionVender(l)); }} className="h-9 rounded-[8px] border border-line px-3 hover:border-acc disabled:opacity-60">
            Vender (+{millones(seleccionado.precio)})
          </button>
          <button type="button" onClick={() => setSel(null)} className="h-9 rounded-[8px] px-3 text-mut hover:text-acc">Cancelar</button>
        </div>
      )}

      {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}

      {!mercado && (
        <button type="button" onClick={() => setMercado({ tipo: "jugador", puesto: null })} className="h-11 rounded-[10px] bg-acc px-4 font-semibold text-bg">Buscar jugadores</button>
      )}
      {mercado?.tipo === "jugador" && (
        <MercadoJugadores key={mercado.puesto ?? "todos"} puestoInicial={mercado.puesto} dinero={e.disponible} onCerrar={() => setMercado(null)} onComprar={(j) => correr(() => accionComprar(j.teamId, j.playerId))} ocupado={ocupado} />
      )}
      {mercado?.tipo === "dt" && <MercadoDT dinero={e.disponible + (dt?.precio ?? 0)} onCerrar={() => setMercado(null)} onComprar={(d) => correr(() => accionComprarDT(d.id))} ocupado={ocupado} />}

      <p className="text-xs text-mut">
        La media (60 a 99) y la valoración de los DT las calcula Golero: no son datos oficiales. La media de un jugador sale de cuánto juega y del nivel de su club y su liga.{" "}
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

function Lugar({ plantel, i, marcado, onClick }: { plantel: Plantel; i: number; marcado: boolean; onClick: () => void }) {
  const j: Jugador | null = plantel.lugares[i];
  const puesto = puestoDeLugar(i);
  const q = quimicaDe(plantel, i);
  return (
    <button type="button" onClick={onClick} className={`flex min-h-[68px] w-full min-w-0 flex-col items-center justify-center rounded-[10px] border px-1 py-1 text-center ${marcado ? "border-acc bg-bg" : j ? "border-line bg-bg hover:border-acc" : "border-dashed border-line text-mut hover:border-acc"}`}>
      {j ? (
        <>
          <span className={`font-display text-lg font-bold tabular-nums leading-none ${color(j.media)}`}>{j.media}</span>
          <span className="mt-1 w-full truncate text-[11px] font-medium">{j.nombre}</span>
          <span className="w-full truncate text-[10px] text-mut">{j.puesto} · {j.equipo}</span>
          {i < TITULARES && (
            <span aria-label={`Química ${q} de 3`} className="mt-0.5 flex gap-0.5">
              {[0, 1, 2].map((k) => <span key={k} className={`h-1.5 w-3 rounded-full ${k < q ? "bg-acc" : "bg-line"}`} />)}
            </span>
          )}
        </>
      ) : (
        <span className="text-xs">+ {puesto === "BAN" ? "Suplente" : puesto}</span>
      )}
    </button>
  );
}

function BotonDT({ dt, onClick, onVender, ocupado }: { dt: DTElegido | null; onClick: () => void; onVender: () => void; ocupado: boolean }) {
  return (
    <div className="flex items-center gap-2">
      <button type="button" onClick={onClick} className={`flex min-h-[56px] min-w-0 flex-1 items-center gap-3 rounded-[10px] border px-3 text-left ${dt ? "border-line bg-bg hover:border-acc" : "border-dashed border-line text-mut hover:border-acc"}`}>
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
      {dt && (
        <button type="button" disabled={ocupado} onClick={onVender} className="h-9 shrink-0 rounded-[8px] border border-line px-3 text-xs hover:border-acc disabled:opacity-60">
          Vender (+{millones(dt.precio)})
        </button>
      )}
    </div>
  );
}

function MercadoJugadores({ puestoInicial, dinero, onCerrar, onComprar, ocupado }: { puestoInicial: Puesto | null; dinero: number; onCerrar: () => void; onComprar: (j: JugadorMercado) => Promise<boolean>; ocupado: boolean }) {
  const [q, setQ] = useState("");
  const [puesto, setPuesto] = useState<Puesto | null>(puestoInicial);
  const [lista, setLista] = useState<JugadorMercado[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [msg, setMsg] = useState("");

  async function buscar(texto = q, p = puesto) {
    setCargando(true);
    setMsg("");
    const r = await accionBuscarJugadores(texto, p);
    setCargando(false);
    if (r.ok) setLista(r.jugadores);
    else setMsg(r.error);
  }

  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-line bg-card p-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold">Mercado</h3>
        <button type="button" onClick={onCerrar} className="text-sm text-mut hover:text-acc">Cerrar</button>
      </div>
      <form onSubmit={(ev) => { ev.preventDefault(); buscar(); }} className="flex gap-2">
        <input value={q} onChange={(ev) => setQ(ev.target.value)} placeholder="Nombre del jugador" className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3" />
        <button type="submit" disabled={cargando} className="h-11 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">Buscar</button>
      </form>
      <div className="flex flex-wrap gap-2">
        {[{ id: null, nombre: "Todos" }, ...PUESTOS].map((p) => (
          <button key={p.id ?? "todos"} type="button" aria-pressed={puesto === p.id} onClick={() => { setPuesto(p.id); buscar(q, p.id); }} className={`h-8 rounded-full border px-3 text-xs ${puesto === p.id ? "border-acc bg-acc font-semibold text-bg" : "border-line hover:border-acc"}`}>
            {p.id ? p.id : "Todos"}
          </button>
        ))}
      </div>
      {msg && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{msg}</p>}
      {lista === null ? (
        <button type="button" onClick={() => buscar()} className="text-left text-sm text-acc">Ver los mejores jugadores</button>
      ) : lista.length === 0 ? (
        <p className="text-sm text-mut">No encontramos jugadores. Probá con otro nombre.</p>
      ) : (
        <ul className="flex flex-col">
          {lista.map((j) => (
            <li key={j.playerId} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
              <span className={`w-8 shrink-0 text-center font-display text-lg font-bold tabular-nums ${color(j.media)}`}>{j.media}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{j.nombre}</span>
                <span className="block truncate text-xs text-mut">{j.puesto} · {j.equipo}</span>
              </span>
              <button
                type="button"
                disabled={ocupado || j.yaLoTenes || j.precio > dinero}
                onClick={async () => { if (await onComprar(j)) setLista((l) => l && l.map((x) => (x.playerId === j.playerId ? { ...x, yaLoTenes: true } : x))); }}
                className="h-9 shrink-0 rounded-[8px] border border-acc px-3 text-xs font-semibold text-acc disabled:border-line disabled:text-mut"
              >
                {j.yaLoTenes ? "Tuyo" : j.precio > dinero ? millones(j.precio) : `Comprar ${millones(j.precio)}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MercadoDT({ dinero, onCerrar, onComprar, ocupado }: { dinero: number; onCerrar: () => void; onComprar: (d: DTMercado) => Promise<boolean>; ocupado: boolean }) {
  const [lista, setLista] = useState<DTMercado[] | null>(null);
  useEffect(() => {
    accionBuscarDTs("").then((r) => r.ok && setLista(r.dts));
  }, []);
  return (
    <section className="flex flex-col gap-3 rounded-[14px] border border-line bg-card p-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-lg font-bold">Directores técnicos</h3>
        <button type="button" onClick={onCerrar} className="text-sm text-mut hover:text-acc">Cerrar</button>
      </div>
      {lista === null ? (
        <p className="text-sm text-mut">Cargando…</p>
      ) : (
        <ul className="flex flex-col">
          {lista.map((d) => (
            <li key={d.id} className="flex items-center gap-3 border-b border-line py-2 last:border-0">
              <span className={`w-8 shrink-0 text-center font-display text-lg font-bold tabular-nums ${color(d.media)}`}>{d.media}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{d.nombre}</span>
                <span className="block truncate text-xs text-mut">{d.pais}</span>
              </span>
              <button
                type="button"
                disabled={ocupado || d.yaLoTenes || d.precio > dinero}
                onClick={async () => { if (await onComprar(d)) setLista((l) => l && l.map((x) => ({ ...x, yaLoTenes: x.id === d.id }))); }}
                className="h-9 shrink-0 rounded-[8px] border border-acc px-3 text-xs font-semibold text-acc disabled:border-line disabled:text-mut"
              >
                {d.yaLoTenes ? "Tuyo" : d.precio > dinero ? millones(d.precio) : `Fichar ${millones(d.precio)}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

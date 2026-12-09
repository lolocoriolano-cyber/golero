"use client";

import Link from "next/link";
import { useState } from "react";
import { accionBuscarJugadores, accionComprar, accionMover, accionVender } from "@/lib/fantasy/acciones";
import type { EstadoFantasy, JugadorMercado } from "@/lib/fantasy/fantasy";
import { disponible, millones, PRESUPUESTO, puestoDeLugar, PUESTOS, type Jugador, type Puesto } from "@/lib/fantasy/reglas";

const color = (m: number) => (m >= 90 ? "text-acc" : m >= 80 ? "text-ink" : "text-mut");

export function Fantasy({ inicial }: { inicial: EstadoFantasy }) {
  const [e, setE] = useState(inicial);
  const [sel, setSel] = useState<number | null>(null);
  const [mercado, setMercado] = useState<{ puesto: Puesto | null } | null>(null);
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
      if (e.plantel[i]) setSel(i);
      else {
        const pl = puestoDeLugar(i);
        setMercado({ puesto: pl === "BAN" ? null : pl });
      }
      return;
    }
    if (sel === i) return setSel(null);
    const a = sel;
    setSel(null);
    await correr(() => accionMover(a, i));
  }

  const slot = (i: number) => <Lugar key={i} j={e.plantel[i]} puesto={puestoDeLugar(i)} marcado={sel === i} onClick={() => tocar(i)} />;
  const fila = (ids: number[]) => <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${ids.length}, minmax(0, 1fr))` }}>{ids.map(slot)}</div>;
  const completo = e.plantel.every(Boolean);
  const seleccionado = sel !== null ? e.plantel[sel] : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <Dato etiqueta="Dinero" valor={millones(e.disponible)} acc />
        <Dato etiqueta="Puntos" valor={String(e.puntos)} />
        <Dato etiqueta="Jugadores" valor={`${e.plantel.filter(Boolean).length}/17`} />
      </div>

      {!completo && <p className="text-sm text-mut">Armá tu equipo con {millones(PRESUPUESTO)}: tocá un lugar vacío para buscar y comprar un jugador. Los de más media cuestan mucho más.</p>}

      <section className="rounded-[14px] border border-line bg-card p-3">
        <div className="flex flex-col gap-2">
          {fila([9, 10])}
          {fila([5, 6, 7, 8])}
          {fila([1, 2, 3, 4])}
          {fila([0])}
        </div>
        <h3 className="mb-2 mt-4 text-sm font-semibold">Banco</h3>
        <div className="grid grid-cols-3 gap-2">{[11, 12, 13, 14, 15, 16].map(slot)}</div>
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
        <button type="button" onClick={() => setMercado({ puesto: null })} className="h-11 rounded-[10px] bg-acc px-4 font-semibold text-bg">Buscar jugadores</button>
      )}
      {mercado && <Mercado key={mercado.puesto ?? "todos"} puestoInicial={mercado.puesto} disponible={disponible(e.plantel)} onCerrar={() => setMercado(null)} onComprar={(j) => correr(() => accionComprar(j.teamId, j.playerId))} ocupado={ocupado} />}

      <p className="text-xs text-mut">
        La media (60 a 99) la calcula Golero con cuánto juega cada jugador y el nivel de su club: no es un dato oficial. Los puntos salen de los partidos reales (solo suman los 11 titulares) y se actualizan cuando entrás.{" "}
        <Link href="/minijuegos/fantasy/reglas" className="text-acc">Ver cómo se puntúa</Link>
      </p>
    </div>
  );
}

function Dato({ etiqueta, valor, acc = false }: { etiqueta: string; valor: string; acc?: boolean }) {
  return (
    <div className="rounded-[10px] border border-line bg-bg px-2 py-2 text-center">
      <p className="text-[11px] text-mut">{etiqueta}</p>
      <p className={`font-display text-xl font-bold tabular-nums ${acc ? "text-acc" : ""}`}>{valor}</p>
    </div>
  );
}

function Lugar({ j, puesto, marcado, onClick }: { j: Jugador | null; puesto: Puesto | "BAN"; marcado: boolean; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className={`flex min-h-[64px] w-full min-w-0 flex-col items-center justify-center rounded-[10px] border px-1 py-1 text-center ${marcado ? "border-acc bg-bg" : j ? "border-line bg-bg hover:border-acc" : "border-dashed border-line text-mut hover:border-acc"}`}>
      {j ? (
        <>
          <span className={`font-display text-lg font-bold tabular-nums leading-none ${color(j.media)}`}>{j.media}</span>
          <span className="mt-1 w-full truncate text-[11px] font-medium">{j.nombre}</span>
          <span className="w-full truncate text-[10px] text-mut">{j.puesto} · {j.equipo}</span>
        </>
      ) : (
        <span className="text-xs">+ {puesto === "BAN" ? "Banco" : puesto}</span>
      )}
    </button>
  );
}

function Mercado({ puestoInicial, disponible: plata, onCerrar, onComprar, ocupado }: { puestoInicial: Puesto | null; disponible: number; onCerrar: () => void; onComprar: (j: JugadorMercado) => Promise<boolean>; ocupado: boolean }) {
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
                disabled={ocupado || j.yaLoTenes || j.precio > plata}
                onClick={async () => { if (await onComprar(j)) setLista((l) => l && l.map((x) => (x.playerId === j.playerId ? { ...x, yaLoTenes: true } : x))); }}
                className="h-9 shrink-0 rounded-[8px] border border-acc px-3 text-xs font-semibold text-acc disabled:border-line disabled:text-mut"
              >
                {j.yaLoTenes ? "Tuyo" : j.precio > plata ? `${millones(j.precio)}` : `Comprar ${millones(j.precio)}`}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

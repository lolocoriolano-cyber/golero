"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accionPredecir } from "@/lib/predicciones/acciones";
import { avisarFichas } from "./Fichas";

type Estado = {
  autenticado: boolean;
  abierto: boolean;
  premio: number;
  mia?: { home: number; away: number; liquidada: boolean; fichas: number } | null;
};

/**
 * «¿Cómo termina?»: la predicción del visitante para este partido. El estado
 * se pide desde el navegador para que la página del partido siga siendo igual
 * para todos y se pueda cachear.
 */
export function PrediccionPartido({ partidoId, local, visitante, finalizado, resultado }: { partidoId: number; local: string; visitante: string; finalizado: boolean; resultado: string | null }) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [home, setHome] = useState("");
  const [away, setAway] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [editando, setEditando] = useState(false);

  useEffect(() => {
    let vigente = true;
    fetch(`/api/prediccion/${partidoId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Estado | null) => {
        if (!vigente || !d) return;
        setEstado(d);
        if (d.mia) {
          setHome(String(d.mia.home));
          setAway(String(d.mia.away));
        }
        if (d.mia?.liquidada) avisarFichas();
      })
      .catch(() => {});
    return () => {
      vigente = false;
    };
  }, [partidoId]);

  if (!estado) return null;

  // Ya empezó o terminó, y no hay nada que mostrar.
  if (!estado.abierto && !estado.mia) {
    if (!estado.autenticado) return null;
    return (
      <Caja>
        <p className="text-sm text-mut">No hiciste una predicción para este partido.</p>
      </Caja>
    );
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const h = Number(home);
    const a = Number(away);
    if (home === "" || away === "" || !Number.isInteger(h) || !Number.isInteger(a) || h < 0 || a < 0 || h > 20 || a > 20) {
      setError("Poné los goles de cada equipo, de 0 a 20.");
      return;
    }
    setGuardando(true);
    setError("");
    const r = await accionPredecir(partidoId, h, a);
    setGuardando(false);
    if (!r.ok) {
      setError(r.error);
      return;
    }
    setEstado((s) => (s ? { ...s, mia: { home: h, away: a, liquidada: false, fichas: 0 } } : s));
    setEditando(false);
  }

  if (!estado.autenticado) {
    return (
      <Caja>
        <p className="text-sm text-mut">Predecí el resultado y, si acertás el marcador exacto, ganás {estado.premio} fichas.</p>
        <Link href={`/ingresar?volverA=/partidos/${partidoId}`} className="mt-3 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
          Ingresar para predecir
        </Link>
      </Caja>
    );
  }

  const mia = estado.mia;
  if (mia && !editando) {
    return (
      <Caja>
        <p className="text-sm">
          Tu predicción: <strong className="font-semibold tabular-nums">{local} {mia.home} – {mia.away} {visitante}</strong>
        </p>
        {mia.liquidada ? (
          mia.fichas > 0 ? (
            <p className="mt-1 text-sm text-acc">¡Acertaste! Ganaste {mia.fichas} fichas.</p>
          ) : (
            <p className="mt-1 text-sm text-mut">No acertaste{resultado ? ` (terminó ${resultado})` : ""}.</p>
          )
        ) : finalizado ? (
          <p className="mt-1 text-sm text-mut">El partido terminó; en un momento se liquida.</p>
        ) : estado.abierto ? (
          <>
            <p className="mt-1 text-xs text-mut">Podés cambiarla hasta que empiece el partido.</p>
            <button type="button" onClick={() => setEditando(true)} className="mt-3 h-10 rounded-[10px] border border-line px-4 text-sm hover:text-acc">
              Cambiar predicción
            </button>
          </>
        ) : (
          <p className="mt-1 text-xs text-mut">Si acertás el marcador exacto, ganás {estado.premio} fichas cuando termine.</p>
        )}
      </Caja>
    );
  }

  return (
    <Caja>
      <form onSubmit={guardar} className="flex flex-col gap-3">
        <p className="text-sm text-mut">Si acertás el marcador exacto, ganás {estado.premio} fichas.</p>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-center">
          <label className="flex flex-col gap-1 text-xs text-mut">
            <span className="truncate">{local}</span>
            <input inputMode="numeric" value={home} onChange={(e) => setHome(e.target.value.replace(/\D/g, "").slice(0, 2))} aria-label={`Goles de ${local}`} className="h-12 rounded-[10px] border border-line bg-bg text-center text-xl font-semibold text-ink" />
          </label>
          <span className="pt-5 text-mut">–</span>
          <label className="flex flex-col gap-1 text-xs text-mut">
            <span className="truncate">{visitante}</span>
            <input inputMode="numeric" value={away} onChange={(e) => setAway(e.target.value.replace(/\D/g, "").slice(0, 2))} aria-label={`Goles de ${visitante}`} className="h-12 rounded-[10px] border border-line bg-bg text-center text-xl font-semibold text-ink" />
          </label>
        </div>
        {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}
        <div className="flex gap-2">
          <button type="submit" disabled={guardando} className="h-11 flex-1 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60">
            {guardando ? "Guardando…" : "Guardar predicción"}
          </button>
          {mia && (
            <button type="button" onClick={() => setEditando(false)} className="h-11 rounded-[10px] border border-line px-4 text-sm hover:text-acc">
              Cancelar
            </button>
          )}
        </div>
      </form>
    </Caja>
  );
}

function Caja({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-[14px] border border-line bg-card p-4">
      <h2 className="mb-2 font-display text-lg font-bold">¿Cómo termina?</h2>
      {children}
    </section>
  );
}

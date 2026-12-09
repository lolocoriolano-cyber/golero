"use client";

import Link from "next/link";
import { useState } from "react";
import { avisarFichas } from "@/components/Fichas";
import { accionAbandonarTorneo, accionEmpezarTorneo, accionJugarPartido } from "@/lib/fantasy/torneoAcciones";
import { FASES, NOMBRE_FASE, type Partido, type Torneo as TTorneo } from "@/lib/fantasy/torneo";

export function Torneo({ inicial, valoracion, completo }: { inicial: TTorneo | null; valoracion: number; completo: boolean }) {
  const [t, setT] = useState<TTorneo | null>(inicial);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function correr(f: () => Promise<{ ok: true; torneo: TTorneo | null } | { ok: false; error: string }>) {
    setOcupado(true);
    setError("");
    const r = await f();
    setOcupado(false);
    if (r.ok) {
      setT(r.torneo);
      avisarFichas();
    } else setError(r.error);
  }

  if (!t) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-mut">
          Tu equipo (valoración <strong className="font-semibold text-ink">{completo ? valoracion : "–"}</strong>) juega contra equipos históricos: dos partidos de fase inicial (clasificás con 3 puntos o más) y después octavos, cuartos, semifinal y final. Si empatás en eliminación, se define por penales. Jugar cuesta 1 ficha y si salís campeón ganás 3.
        </p>
        {!completo && <p className="text-sm text-mut">Primero completá tu equipo: 11 titulares y un DT.</p>}
        {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}
        {completo ? (
          <button type="button" disabled={ocupado} onClick={() => correr(accionEmpezarTorneo)} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">
            {ocupado ? "Armando el torneo…" : "Empezar torneo (1 ficha)"}
          </button>
        ) : (
          <Link href="/minijuegos/fantasy" className="flex h-12 items-center justify-center rounded-[10px] bg-acc px-4 font-semibold text-bg">Armar mi equipo</Link>
        )}
        <p className="text-xs text-mut">La valoración de cada equipo histórico es una estimación de Golero. El resultado de cada partido es una simulación: gana el que tiene más valoración, pero siempre hay sorpresas.</p>
      </div>
    );
  }

  const i = t.partidos.length;
  const proximo = !t.terminado ? t.rivales[i] : null;
  const fase = !t.terminado ? FASES[i] : null;

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-mut">Tu valoración en este torneo: <strong className="font-semibold text-ink">{t.valoracion}</strong></p>

      {t.terminado ? (
        <section className="rounded-[14px] border border-acc bg-card p-4 text-center">
          <p className="text-xs text-mut">Fin del torneo</p>
          <h2 className="font-display text-2xl font-bold text-acc">{t.campeon ? "¡Campeón!" : t.resultado}</h2>
          {t.campeon && <p className="mt-1 text-sm">Ganaste 3 fichas.</p>}
          <p className="mt-2 text-sm text-mut">Tu equipo se borró: el próximo se arma de cero.</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <Link href="/minijuegos/fantasy" className="flex h-11 items-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Armar un equipo nuevo</Link>
            <Link href="/minijuegos/fantasy/ranking" className="flex h-11 items-center rounded-[10px] border border-line px-4 text-sm hover:text-acc">Ver el ranking</Link>
          </div>
        </section>
      ) : (
        proximo && fase && (
          <section className="rounded-[14px] border border-line bg-card p-4">
            <p className="text-xs text-mut">{fase === "inicial" ? `${NOMBRE_FASE[fase]} · partido ${i + 1} de 2` : NOMBRE_FASE[fase]}</p>
            <p className="mt-1 font-display text-xl font-bold">{proximo.nombre} {proximo.anio}</p>
            <p className="text-sm text-mut">Valoración {proximo.valoracion}</p>
            <button type="button" disabled={ocupado} onClick={() => correr(accionJugarPartido)} className="mt-3 h-11 w-full rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">
              {ocupado ? "Jugando…" : "Jugar partido"}
            </button>
          </section>
        )
      )}

      {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}

      {t.partidos.length > 0 && (
        <section className="rounded-[14px] border border-line bg-card p-3">
          <h2 className="mb-2 font-display text-lg font-bold">Partidos</h2>
          <ol className="flex flex-col">
            {t.partidos.map((p, k) => <Fila key={k} p={p} />)}
          </ol>
          {t.partidos.some((p) => p.fase === "inicial") && <p className="mt-2 text-xs text-mut">Puntos de la fase inicial: {t.puntos}</p>}
        </section>
      )}

      {!t.terminado && (
        <button type="button" disabled={ocupado} onClick={() => confirm("¿Abandonar este torneo?") && correr(accionAbandonarTorneo)} className="self-start text-xs text-mut hover:text-acc">
          Abandonar torneo
        </button>
      )}
    </div>
  );
}

function Fila({ p }: { p: Partido }) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
      <span className="w-20 shrink-0 text-xs text-mut">{NOMBRE_FASE[p.fase]}</span>
      <span className="min-w-0 flex-1 truncate">{p.rival.nombre} {p.rival.anio}</span>
      <span className={`shrink-0 text-right font-semibold tabular-nums ${p.gane ? "text-acc" : p.yo === p.ellos && !p.penales ? "" : "text-mut"}`}>
        {p.yo}–{p.ellos}
        {p.penales && <span className="block text-xs font-normal text-mut">pen. {p.penales[0]}–{p.penales[1]}</span>}
      </span>
    </li>
  );
}

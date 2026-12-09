"use client";

import Link from "next/link";
import { useState } from "react";
import { accionAbandonarCarrera, accionEmpezarCarrera, accionFirmarOferta } from "@/lib/carrera/acciones";
import { EDAD_INICIAL, EDAD_RETIRO, puntosCarrera, titulo, type Carrera as TCarrera, type Oferta } from "@/lib/carrera/reglas";

const nivel = (f: number) => (f < 1.8 ? "Divisiones de ascenso" : f < 2.8 ? "Ligas chicas de Sudamérica" : f < 3.8 ? "Primeras de primer nivel" : f < 4.8 ? "Grandes ligas de Europa" : "Élite mundial");

export function Carrera({ inicial }: { inicial: TCarrera | null }) {
  const [c, setC] = useState<TCarrera | null>(inicial);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function correr(f: () => Promise<{ ok: true; carrera: TCarrera | null } | { ok: false; error: string }>) {
    setOcupado(true);
    setError("");
    const r = await f();
    setOcupado(false);
    if (r.ok) setC(r.carrera);
    else setError(r.error);
  }

  if (!c) {
    return (
      <div className="flex flex-col gap-4">
        <p className="text-sm text-mut">
          Empezás a los {EDAD_INICIAL} con valoración 60 y tres ofertas de clubes de la B. Elegís club y cuántos años firmás (1, 2 o 3). Cada año metés goles y tu valoración sube o baja según dónde juegues: un club muy grande te deja en el banco; uno muy chico no te hace crecer. Te retirás a los {EDAD_RETIRO}.
        </p>
        <p className="text-xs text-mut">Los clubes son reales, pero los goles y la valoración se simulan: es un juego, no son datos de jugadores.</p>
        {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}
        <button type="button" disabled={ocupado} onClick={() => correr(accionEmpezarCarrera)} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">
          {ocupado ? "Armando tu carrera…" : "Empezar mi carrera"}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Resumen c={c} />

      {c.terminada ? (
        <Final c={c} onNueva={() => correr(accionEmpezarCarrera)} ocupado={ocupado} />
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold">
            {c.historia.length === 0 ? `A los ${c.edad}, ¿dónde empezás?` : `Tenés ${c.edad} años: elegí tu próximo club`}
          </h2>
          {c.ofertas?.map((o, i) => (
            <OfertaCard key={o.id} o={o} disabled={ocupado} onElegir={() => correr(() => accionFirmarOferta(i))} />
          ))}
          {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}
          <p className="text-xs text-mut">Un contrato más largo ayuda a crecer un poco, pero te ata al club aunque ya le quedes chico.</p>
        </section>
      )}

      {c.historia.length > 0 && <Historia c={c} />}

      {!c.terminada && (
        <button type="button" disabled={ocupado} onClick={() => confirm("¿Abandonar esta carrera?") && correr(accionAbandonarCarrera)} className="self-start text-xs text-mut hover:text-acc">
          Abandonar carrera
        </button>
      )}
    </div>
  );
}

function Resumen({ c }: { c: TCarrera }) {
  const dato = (etiqueta: string, valor: string | number, acc = false) => (
    <div className="rounded-[10px] border border-line bg-bg px-2 py-2 text-center">
      <p className="text-[11px] text-mut">{etiqueta}</p>
      <p className={`font-display text-2xl font-bold tabular-nums ${acc ? "text-acc" : ""}`}>{valor}</p>
    </div>
  );
  return (
    <div className="grid grid-cols-4 gap-2">
      {dato("Edad", c.edad)}
      {dato("Valoración", c.valoracion, true)}
      {dato("Goles", c.goles)}
      {dato("Máxima", c.maxima)}
    </div>
  );
}

function OfertaCard({ o, onElegir, disabled }: { o: Oferta; onElegir: () => void; disabled: boolean }) {
  return (
    <button type="button" disabled={disabled} onClick={onElegir} className="flex items-center gap-3 rounded-[12px] border border-line bg-card px-3 py-3 text-left hover:border-acc disabled:opacity-60">
      {o.escudo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={o.escudo} alt="" width={40} height={40} className="h-10 w-10 shrink-0 object-contain" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
      ) : (
        <span className="h-10 w-10 shrink-0" />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{o.nombre}</span>
        <span className="block truncate text-xs text-mut">{o.liga} · {nivel(o.fuerza)}</span>
      </span>
      <span className="shrink-0 rounded-[8px] border border-acc px-2 py-1 text-xs font-semibold text-acc">
        {o.anios} {o.anios === 1 ? "año" : "años"}
      </span>
    </button>
  );
}

function Historia({ c }: { c: TCarrera }) {
  return (
    <section className="rounded-[14px] border border-line bg-card p-3">
      <h2 className="mb-2 font-display text-lg font-bold">Tu carrera</h2>
      <ol className="flex flex-col">
        {[...c.historia].reverse().map((t) => (
          <li key={t.edad} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
            <span className="w-8 shrink-0 text-mut tabular-nums">{t.edad}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t.club}</span>
              {t.nota && <span className="block truncate text-xs text-mut">{t.nota}</span>}
            </span>
            <span className="shrink-0 text-right tabular-nums">
              <span className="block font-semibold">{t.goles} {t.goles === 1 ? "gol" : "goles"}</span>
              <span className={`block text-xs ${t.despues > t.antes ? "text-acc" : "text-mut"}`}>
                {t.antes} → {t.despues}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Final({ c, onNueva, ocupado }: { c: TCarrera; onNueva: () => void; ocupado: boolean }) {
  return (
    <section className="rounded-[14px] border border-acc bg-card p-4 text-center">
      <p className="text-xs text-mut">Te retiraste a los {EDAD_RETIRO}</p>
      <h2 className="font-display text-2xl font-bold text-acc">{titulo(c)}</h2>
      <p className="mt-2 text-sm">
        {c.goles} goles · valoración máxima {c.maxima} · {c.clubes} {c.clubes === 1 ? "club" : "clubes"}
      </p>
      <p className="mt-1 text-sm text-mut">
        Puntos para el ranking: <strong className="font-semibold text-ink">{puntosCarrera(c)}</strong>
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <button type="button" disabled={ocupado} onClick={onNueva} className="h-11 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60">
          Nueva carrera
        </button>
        <Link href="/minijuegos/carrera/ranking" className="flex h-11 items-center rounded-[10px] border border-line px-4 text-sm hover:text-acc">
          Ver el ranking
        </Link>
      </div>
    </section>
  );
}

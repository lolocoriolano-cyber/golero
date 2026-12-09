"use client";

import Link from "next/link";
import { useState } from "react";
import { accionAbandonarCarrera, accionEmpezarCarrera, accionFirmarOferta } from "@/lib/carrera/acciones";
import { EDAD_INICIAL, EDAD_RETIRO, PAISES, POSICIONES, TROFEOS, VALORACION_SELECCION, puntosCarrera, titulo, totalTrofeos, type Carrera as TCarrera, type Oferta, type Posicion } from "@/lib/carrera/reglas";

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
    return <Inicio ocupado={ocupado} error={error} onEmpezar={(pais, pos, dorsal) => correr(() => accionEmpezarCarrera(pais, pos, dorsal))} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <Resumen c={c} />

      {c.terminada ? (
        <Final c={c} onNueva={() => correr(accionAbandonarCarrera)} ocupado={ocupado} />
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold">
            {c.historia.length === 0 ? `A los ${c.edad}, ¿dónde empezás?` : `Tenés ${c.edad} años: elegí tu próximo club`}
          </h2>
          {c.historia.length === 0 && c.aviso && <p className="text-xs text-mut">{c.aviso}</p>}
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

function Inicio({ ocupado, error, onEmpezar }: { ocupado: boolean; error: string; onEmpezar: (pais: string, pos: Posicion, dorsal: number) => void }) {
  const [pais, setPais] = useState("Argentina");
  const [pos, setPos] = useState<Posicion>("delantero");
  const [dorsal, setDorsal] = useState(9);
  const grupos: Array<[string, string]> = [["CONMEBOL", "Sudamérica"], ["UEFA", "Europa"], ["OTRA", "Resto del mundo"]];
  const dorsalOk = Number.isInteger(dorsal) && dorsal >= 1 && dorsal <= 99;
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-mut">
        Empezás a los {EDAD_INICIAL} con valoración 60 y tres ofertas de clubes de la B. Cada año jugás una temporada: goles, asistencias (o salvadas si sos portero), títulos y premios. Si llegás a {VALORACION_SELECCION} de valoración te convoca tu selección: Mundial, y Copa América o Eurocopa según tu país. Te retirás a los {EDAD_RETIRO}.
      </p>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Tu país</span>
        <select value={pais} onChange={(e) => setPais(e.target.value)} className="h-11 rounded-[10px] border border-line bg-bg px-3">
          {grupos.map(([conf, nombre]) => (
            <optgroup key={conf} label={nombre}>
              {PAISES.filter((p) => p.conf === conf).map((p) => (
                <option key={p.nombre} value={p.nombre}>{p.nombre}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Tu posición</span>
        <div className="grid grid-cols-2 gap-2">
          {POSICIONES.map((p) => (
            <button
              key={p.id}
              type="button"
              aria-pressed={pos === p.id}
              onClick={() => { setPos(p.id); setDorsal(p.dorsal); }}
              className={`h-11 rounded-[10px] border px-3 ${pos === p.id ? "border-acc bg-acc font-semibold text-bg" : "border-line bg-card hover:border-acc"}`}
            >
              {p.nombre}
            </button>
          ))}
        </div>
      </div>
      <label className="flex flex-col gap-1 text-sm">
        <span className="font-semibold">Tu dorsal (1 a 99)</span>
        <input type="number" inputMode="numeric" min={1} max={99} value={Number.isFinite(dorsal) ? dorsal : ""} onChange={(e) => setDorsal(Number(e.target.value))} className="h-11 w-24 rounded-[10px] border border-line bg-bg px-3 tabular-nums" />
      </label>
      <p className="text-xs text-mut">Los clubes son reales, pero los resultados, goles, títulos y premios se simulan: es un juego, no son datos de jugadores.</p>
      {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}
      <button type="button" disabled={ocupado || !dorsalOk} onClick={() => onEmpezar(pais, pos, dorsal)} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">
        {ocupado ? "Armando tu carrera…" : "Empezar mi carrera"}
      </button>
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
  const pos = POSICIONES.find((p) => p.id === c.perfil.posicion)?.nombre ?? "";
  const portero = c.perfil.posicion === "portero";
  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm text-mut">
        <strong className="font-semibold text-ink">#{c.perfil.dorsal}</strong> · {pos} · {c.perfil.pais}
        {c.valoracion >= VALORACION_SELECCION ? " · Convocable a la selección" : ` · La selección te convoca desde ${VALORACION_SELECCION}`}
      </p>
      <div className="grid grid-cols-4 gap-2">
        {dato("Edad", c.edad)}
        {dato("Valoración", c.valoracion, true)}
        {portero ? dato("Vallas", c.vallas) : dato("Goles", c.goles)}
        {dato("Máxima", c.maxima)}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {portero ? dato("Salvadas", c.salvadas) : dato("Asist.", c.asist)}
        {dato("Títulos", totalTrofeos(c))}
        {dato("Balones", c.premios.balon)}
        {dato(portero ? "Guantes" : "Botas", portero ? c.premios.guante : c.premios.bota)}
      </div>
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
  const portero = c.perfil.posicion === "portero";
  return (
    <section className="rounded-[14px] border border-line bg-card p-3">
      <h2 className="mb-2 font-display text-lg font-bold">Tu carrera</h2>
      <ol className="flex flex-col">
        {[...c.historia].reverse().map((t) => (
          <li key={t.edad} className="flex items-start gap-3 border-b border-line py-2 text-sm last:border-0">
            <span className="w-8 shrink-0 text-mut tabular-nums">{t.edad}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{t.club}</span>
              {t.nota && <span className="block text-xs text-mut">{t.nota}</span>}
              {t.trofeos.length > 0 && <span className="block text-xs text-acc">🏆 {t.trofeos.join(" · ")}</span>}
              {t.premios.length > 0 && <span className="block text-xs font-semibold text-acc">⭐ {t.premios.join(" · ")}</span>}
              {t.seleccion && (
                <span className="block text-xs text-mut">
                  🌍 {t.seleccion}
                  {t.golesSel > 0 ? ` · ${t.golesSel} ${t.golesSel === 1 ? "gol" : "goles"}` : ""}
                </span>
              )}
            </span>
            <span className="shrink-0 text-right tabular-nums">
              <span className="block font-semibold">
                {portero ? `${t.salvadas} salv. · ${t.vallas} v.` : `${t.goles} ${t.goles === 1 ? "gol" : "goles"} · ${t.asist} as.`}
              </span>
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
  const portero = c.perfil.posicion === "portero";
  const vitrina = [
    ...TROFEOS.map((t) => ({ nombre: t.nombre, n: c.trofeos[t.id] })),
    { nombre: "Balón de Oro", n: c.premios.balon },
    { nombre: portero ? "Guante de Oro" : "Bota de Oro", n: portero ? c.premios.guante : c.premios.bota },
  ].filter((v) => v.n > 0);
  return (
    <section className="rounded-[14px] border border-acc bg-card p-4 text-center">
      <p className="text-xs text-mut">Te retiraste a los {EDAD_RETIRO}</p>
      <h2 className="font-display text-2xl font-bold text-acc">{titulo(c)}</h2>
      <p className="mt-2 text-sm">
        {portero ? `${c.salvadas} salvadas · ${c.vallas} vallas invictas` : `${c.goles} goles · ${c.asist} asistencias`} · valoración máxima {c.maxima} · {c.clubes} {c.clubes === 1 ? "club" : "clubes"}
      </p>
      {c.golesSel > 0 && <p className="text-sm text-mut">{c.golesSel} goles con {c.perfil.pais}</p>}
      {vitrina.length > 0 ? (
        <ul className="mt-3 flex flex-wrap justify-center gap-2 text-sm">
          {vitrina.map((v) => (
            <li key={v.nombre} className="rounded-[8px] border border-line px-2 py-1">
              <span className="font-semibold text-acc">{v.n}×</span> {v.nombre}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-mut">Sin títulos esta vez. ¡La próxima!</p>
      )}
      <p className="mt-3 text-sm text-mut">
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

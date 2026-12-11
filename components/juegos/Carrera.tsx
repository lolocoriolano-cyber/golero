"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { accionAbandonarCarrera, accionEmpezarCarrera, accionFirmarOferta, accionJugada, accionQuedarse } from "@/lib/carrera/acciones";
import { OPCIONES_ATAJAR_MANO_A_MANO, OPCIONES_MANO_A_MANO, type Final as TFinal, type Zona } from "@/lib/carrera/finales";
import { EDAD_INICIAL, EDAD_RETIRO, PAISES, POSICIONES, TROFEOS, VALORACION_SELECCION, puntosCarrera, titulo, totalTrofeos, type Carrera as TCarrera, type Oferta, type Posicion, type Temporada } from "@/lib/carrera/reglas";

const nivel = (f: number) => (f < 1.8 ? "Divisiones de ascenso" : f < 2.8 ? "Ligas chicas de Sudamérica" : f < 3.8 ? "Primeras de primer nivel" : f < 4.8 ? "Grandes ligas de Europa" : "Élite mundial");

export function Carrera({ inicial }: { inicial: TCarrera | null }) {
  const [c, setC] = useState<TCarrera | null>(inicial);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);
  // Las temporadas recién jugadas, para mostrarlas en el centro de la pantalla.
  const [recien, setRecien] = useState<Temporada[] | null>(null);
  // La final que se acaba de terminar: se muestra antes del balance del año.
  const [finalVista, setFinalVista] = useState<TFinal | null>(null);
  const [recienEnEspera, setRecienEnEspera] = useState<Temporada[] | null>(null);

  async function correr(f: () => Promise<{ ok: true; carrera: TCarrera | null } | { ok: false; error: string }>) {
    setOcupado(true);
    setError("");
    const antes = c?.historia.length ?? 0;
    const r = await f();
    setOcupado(false);
    if (r.ok) {
      setC(r.carrera);
      const nuevas = r.carrera && r.carrera.historia.length > antes ? r.carrera.historia.slice(antes) : [];
      if (r.carrera?.ultimaFinal) {
        setFinalVista(r.carrera.ultimaFinal);
        setRecienEnEspera(nuevas.length > 0 ? nuevas : null);
      } else if (nuevas.length > 0) setRecien(nuevas);
    } else setError(r.error);
  }

  if (!c) {
    return <Inicio ocupado={ocupado} error={error} onEmpezar={(pais, pos, dorsal) => correr(() => accionEmpezarCarrera(pais, pos, dorsal))} />;
  }

  return (
    <div className="flex flex-col gap-4">
      {recien && <Balance temporadas={recien} portero={c.perfil.posicion === "portero"} onCerrar={() => setRecien(null)} />}
      {finalVista && (
        <ResultadoFinal
          f={finalVista}
          onCerrar={() => {
            setFinalVista(null);
            if (recienEnEspera) setRecien(recienEnEspera);
            setRecienEnEspera(null);
          }}
        />
      )}
      <Resumen c={c} />

      {c.pendiente ? (
        <Momento
          f={c.pendiente.finales[c.pendiente.actual]}
          nosotros={c.pendiente.parcial.finales?.[c.pendiente.actual]?.seleccion ? c.perfil.pais : c.pendiente.oferta.nombre}
          ocupado={ocupado} error={error} onElegir={(x) => correr(() => accionJugada(x))} />
      ) : c.terminada ? (
        <Final c={c} onNueva={() => correr(accionAbandonarCarrera)} ocupado={ocupado} />
      ) : (
        <section className="flex flex-col gap-3">
          <h2 className="font-display text-lg font-bold">
            {c.historia.length === 0 ? `A los ${c.edad}, ¿dónde empezás?` : `Tenés ${c.edad} años: elegí tu próximo club`}
          </h2>
          {c.historia.length === 0 && c.aviso && <p className="text-xs text-mut">{c.aviso}</p>}
          {c.clubActual && c.renovacion && (
            c.renovacion.puede ? (
              <button type="button" disabled={ocupado} onClick={() => correr(accionQuedarse)} className="flex items-center gap-3 rounded-[12px] border border-acc bg-card px-3 py-3 text-left hover:bg-[color:var(--card-2,transparent)] disabled:opacity-60">
                {c.clubActual.escudo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={c.clubActual.escudo} alt="" width={40} height={40} className="h-10 w-10 shrink-0 object-contain" />
                ) : (
                  <span className="h-10 w-10 shrink-0" />
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">Quedarme en {c.clubActual.nombre}</span>
                  <span className="block truncate text-xs text-mut">Rendiste bien: el club te renueva el contrato</span>
                </span>
                <span className="shrink-0 rounded-[8px] bg-acc px-2 py-1 text-xs font-semibold text-bg">
                  {c.renovacion.anios} {c.renovacion.anios === 1 ? "año" : "años"}
                </span>
              </button>
            ) : (
              <p className="rounded-[12px] border border-line bg-card px-3 py-3 text-sm">
                <span className="font-semibold">No podés quedarte. </span>
                <span className="text-mut">{c.renovacion.motivo}</span>
              </p>
            )
          )}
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
        Empezás a los {EDAD_INICIAL} con valoración 60 y dos ofertas de clubes de la B. Al terminar cada contrato podés quedarte en tu club si rendiste bien; si no, tenés que irte. Con 50 goles y asistencias en un año y más de 90 de valoración, ganás el Balón de Oro. Cada año jugás una temporada: goles, asistencias (o salvadas si sos portero), títulos y premios. Si llegás a {VALORACION_SELECCION} de valoración te convoca tu selección: Mundial, y Copa América o Eurocopa según tu país. Te retirás a los {EDAD_RETIRO}.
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

/**
 * Contador: pasa por cada número, de a uno (70, 71, 72… 76), con una pausa
 * entre cada uno para que se vea subir. Cuenta siempre, aunque el teléfono
 * tenga «reducir animaciones»: es un número que cambia, no un movimiento.
 */
function useContador(desde: number, hasta: number, activo: boolean, total = 2400, minimo = 120, maximo = 350) {
  const [valor, setValor] = useState(desde);
  useEffect(() => {
    if (!activo) {
      setValor(desde);
      return;
    }
    if (desde === hasta) {
      setValor(hasta);
      return;
    }
    const dir = hasta > desde ? 1 : -1;
    const pasos = Math.abs(hasta - desde);
    const pausa = Math.max(minimo, Math.min(maximo, Math.round(total / pasos)));
    // Con muchos números (200 goles), saltea de a varios para no tardar de más.
    const salto = Math.max(1, Math.ceil((pasos * pausa) / (total * 1.5)));
    let actual = desde;
    setValor(desde);
    const id = setInterval(() => {
      actual = dir > 0 ? Math.min(hasta, actual + salto) : Math.max(hasta, actual - salto);
      setValor(actual);
      if (actual === hasta) clearInterval(id);
    }, pausa);
    return () => clearInterval(id);
  }, [desde, hasta, activo, total, minimo, maximo]);
  return valor;
}

/**
 * El balance de lo que se acaba de jugar, en el centro de la pantalla y por
 * pasos: primero la media contando desde donde estaba (60 al empezar), después
 * los títulos (o telarañas si no hubo) y al final goles y asistencias.
 * Si el contrato fue de varios años, suma todas esas temporadas.
 */
export function Balance({ temporadas, portero, onCerrar }: { temporadas: Temporada[]; portero: boolean; onCerrar: () => void }) {
  const primera = temporadas[0];
  const ultima = temporadas[temporadas.length - 1];
  const [paso, setPaso] = useState(0);
  const media = useContador(primera.antes, ultima.despues, true, 1500, 80, 220);
  const contado = media === ultima.despues;
  const titulos = temporadas.flatMap((t) => [...t.trofeos, ...t.premios]);
  const suma = (f: (t: Temporada) => number) => temporadas.reduce((a, t) => a + f(t), 0);
  const subio = ultima.despues - primera.antes;
  const numA = portero ? suma((t) => t.salvadas) : suma((t) => t.goles);
  const numB = portero ? suma((t) => t.vallas) : suma((t) => t.asist);
  const contA = useContador(0, numA, paso >= 2, 1500, 40, 250);
  const contB = useContador(0, numB, paso >= 2, 1500, 40, 250);

  // Los títulos aparecen cuando el contador terminó; goles y asistencias, después.
  useEffect(() => {
    if (!contado) return;
    const t1 = setTimeout(() => setPaso(1), 500);
    const t2 = setTimeout(() => setPaso(2), 1900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [contado]);

  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onCerrar]);

  const aparecer = (visible: boolean) =>
    `transition-all duration-500 motion-reduce:transition-none ${visible ? "translate-y-0 opacity-100" : "pointer-events-none translate-y-3 opacity-0"}`;

  return (
    <div role="dialog" aria-modal="true" aria-label="Balance de la temporada" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onCerrar}>
      <div className="w-full max-w-sm rounded-[18px] border border-acc bg-card p-5 text-center shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <p className="text-xs text-mut">
          {temporadas.length === 1 ? `Temporada ${primera.anio}` : `Temporadas ${primera.anio} a ${ultima.anio}`} · {ultima.club}
        </p>

        <p className="mt-3 text-sm font-semibold text-mut">Tu media</p>
        <p key={media} className="font-display text-7xl font-bold leading-none text-acc tabular-nums animate-[latido_180ms_ease-out] motion-reduce:animate-none" aria-live="off">{media}</p>
        <p className={`mt-1 text-sm font-semibold ${subio > 0 ? "text-acc" : "text-mut"} ${aparecer(contado)}`}>
          {subio > 0 ? `▲ subiste ${subio}` : subio < 0 ? `▼ bajaste ${-subio}` : "Te mantuviste"}
        </p>

        <div className={`mt-4 ${aparecer(paso >= 1)}`}>
          <p className="text-sm font-semibold text-mut">Títulos</p>
          {titulos.length > 0 ? (
            <ul className="mt-1 flex flex-col gap-1">
              {titulos.map((t, i) => (
                <li key={i} className="font-semibold text-acc">🏆 {t}</li>
              ))}
            </ul>
          ) : (
            <div className="mt-1">
              <p className="text-4xl" aria-hidden="true">🕸️🕸️</p>
              <p className="text-sm text-mut">Vitrina vacía: ni un título esta vez</p>
            </div>
          )}
        </div>

        <div className={`mt-4 grid grid-cols-2 gap-2 ${aparecer(paso >= 2)}`}>
          <div className="rounded-[10px] border border-line bg-bg px-2 py-2">
            <p className="text-[11px] text-mut">{portero ? "Salvadas" : "Goles"}</p>
            <p className="font-display text-3xl font-bold tabular-nums">{contA}</p>
          </div>
          <div className="rounded-[10px] border border-line bg-bg px-2 py-2">
            <p className="text-[11px] text-mut">{portero ? "Vallas invictas" : "Asistencias"}</p>
            <p className="font-display text-3xl font-bold tabular-nums">{contB}</p>
          </div>
        </div>

        <button type="button" onClick={onCerrar} className={`mt-5 h-11 w-full rounded-[10px] bg-acc px-4 font-semibold text-bg ${aparecer(paso >= 2 && contA === numA && contB === numB)}`}>
          Seguir
        </button>
      </div>
    </div>
  );
}

/** La final en juego: el partido y la jugada que depende de vos. */
function Momento({ f, nosotros, ocupado, error, onElegir }: { f: TFinal; nosotros: string; ocupado: boolean; error: string; onElegir: (x: string) => void }) {
  const penal = f.paso === "penal";
  return (
    <section className="flex flex-col gap-3 rounded-[16px] border-2 border-acc bg-card p-4" aria-live="polite">
      <p className="text-center text-xs font-semibold uppercase tracking-wide text-acc">🏆 Final · {f.torneo}</p>
      <div className="flex items-center justify-center gap-3 text-center">
        <span className="flex-1 text-right font-semibold">{nosotros}</span>
        <span className="font-display text-3xl font-bold tabular-nums">{f.nos} - {f.ellos}</span>
        <span className="flex-1 text-left font-semibold">{f.rival}</span>
      </div>
      {penal && f.tanda && <p className="text-center text-sm text-mut">Penales: {f.tanda[0]} - {f.tanda[1]}</p>}
      {f.relato.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-[10px] bg-bg p-2 text-sm">
          {f.relato.map((l, k) => <li key={k}>{l}</li>)}
        </ul>
      )}

      {!penal && !f.portero && (
        <>
          <h2 className="font-display text-lg font-bold">Minuto {f.minuto}: ¡quedaste mano a mano con el arquero! ¿Qué hacés?</h2>
          <div className="grid grid-cols-2 gap-2">
            {OPCIONES_MANO_A_MANO.map((o) => (
              <button key={o.id} type="button" disabled={ocupado} onClick={() => onElegir(o.id)} className="min-h-12 rounded-[10px] border border-line bg-bg px-3 py-2 text-sm font-semibold hover:border-acc disabled:opacity-60">
                {o.nombre}
              </button>
            ))}
          </div>
        </>
      )}
      {!penal && f.portero && (
        <>
          <h2 className="font-display text-lg font-bold">Minuto {f.minuto}: ¡el delantero rival se te viene solo! ¿Qué hacés?</h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {OPCIONES_ATAJAR_MANO_A_MANO.map((o) => (
              <button key={o.id} type="button" disabled={ocupado} onClick={() => onElegir(o.id)} className="min-h-12 rounded-[10px] border border-line bg-bg px-3 py-2 text-sm font-semibold hover:border-acc disabled:opacity-60">
                {o.nombre}
              </button>
            ))}
          </div>
        </>
      )}
      {penal && (
        <>
          <h2 className="font-display text-lg font-bold">{f.portero ? "Patea el rival. ¿A dónde te tirás?" : "Penal decisivo. ¿A qué parte del arco pateás?"}</h2>
          <Arco disabled={ocupado} onElegir={onElegir} portero={f.portero} />
        </>
      )}
      {ocupado && <p className="text-center text-sm text-mut">…</p>}
      {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}
    </section>
  );
}

const NOMBRE_ZONA: Record<Zona, string> = {
  "arriba-izq": "Arriba a la izquierda",
  "arriba-centro": "Arriba al medio",
  "arriba-der": "Arriba a la derecha",
  "abajo-izq": "Abajo a la izquierda",
  "abajo-centro": "Abajo al medio",
  "abajo-der": "Abajo a la derecha",
};

/** El arco dividido en 6 partes: tocás dónde patear o a dónde tirarte. */
function Arco({ disabled, onElegir, portero }: { disabled: boolean; onElegir: (z: string) => void; portero: boolean }) {
  const zonas: Zona[] = ["arriba-izq", "arriba-centro", "arriba-der", "abajo-izq", "abajo-centro", "abajo-der"];
  return (
    <div className="mx-auto w-full max-w-[420px]">
      <div className="rounded-t-[6px] border-x-[6px] border-t-[6px] border-white bg-[repeating-linear-gradient(45deg,rgba(255,255,255,.08)_0_6px,transparent_6px_12px)] p-1">
        <div className="grid grid-cols-3 grid-rows-2 gap-1" style={{ aspectRatio: "3 / 1.25" }}>
          {zonas.map((z) => (
            <button
              key={z}
              type="button"
              disabled={disabled}
              onClick={() => onElegir(z)}
              aria-label={NOMBRE_ZONA[z]}
              className="flex items-center justify-center rounded-[6px] border border-white/25 bg-white/5 text-2xl transition hover:border-acc hover:bg-acc/25 disabled:opacity-60"
            >
              <span aria-hidden>{portero ? "🧤" : "⚽"}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="h-2 rounded-b bg-green-800" />
      <p className="mt-1 text-center text-xs text-mut">{portero ? "Tocá la parte del arco a la que te tirás." : "Tocá la parte del arco a la que pateás. Arriba es más difícil de atajar, pero se puede ir afuera."}</p>
    </div>
  );
}

/** Cómo terminó la final, en el centro de la pantalla. */
function ResultadoFinal({ f, onCerrar }: { f: TFinal; onCerrar: () => void }) {
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onCerrar]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Resultado de la final" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4" onClick={onCerrar}>
      <div className={`w-full max-w-sm rounded-[18px] border-2 bg-card p-5 text-center shadow-2xl ${f.gano ? "border-acc" : "border-line"}`} onClick={(e) => e.stopPropagation()}>
        <p className="text-xs text-mut">Final · {f.torneo}</p>
        <p className="mt-2 text-5xl" aria-hidden>{f.gano ? "🏆" : "😞"}</p>
        <h2 className={`mt-1 font-display text-2xl font-bold ${f.gano ? "text-acc" : ""}`}>{f.gano ? "¡CAMPEÓN!" : "Subcampeón"}</h2>
        <p className="text-sm text-mut">vs {f.rival} · {f.nos}-{f.ellos}{f.tanda ? ` (penales)` : ""}</p>
        <ul className="mt-3 flex flex-col gap-1 text-left text-sm">
          {f.relato.slice(-3).map((l, k) => <li key={k}>{l}</li>)}
        </ul>
        <button type="button" onClick={onCerrar} className="mt-5 h-11 w-full rounded-[10px] bg-acc px-4 font-semibold text-bg">Seguir</button>
      </div>
    </div>
  );
}

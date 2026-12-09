"use client";

import Link from "next/link";
import { useState } from "react";
import { accionElegir, accionFormacion, accionOfertas, accionReiniciar } from "@/lib/fantasy/acciones";
import type { EstadoFantasy } from "@/lib/fantasy/fantasy";
import { FORMACIONES, LUGAR_DT, LUGARES, posiciones, puestoDeLugar, quimicaDe, type DTElegido, type Jugador, type Plantel } from "@/lib/fantasy/reglas";

const color = (m: number) => (m >= 90 ? "text-acc" : m >= 80 ? "text-ink" : "text-mut");
/** Con quién del equipo tendría química esta opción. */
function vinculo(p: Plantel, o: Jugador | DTElegido): string | null {
  const jug = p.lugares.filter((j): j is Jugador => !!j);
  if (esJugador(o)) {
    const club = jug.find((j) => j.teamId === o.teamId);
    if (club) return `Mismo club que ${club.nombre}`;
    const liga = jug.filter((j) => o.liga && j.liga === o.liga).length;
    if (liga) return `Misma liga que ${liga} ${liga === 1 ? "jugador tuyo" : "jugadores tuyos"}`;
    if (p.dt && ((o.liga && p.dt.liga === o.liga) || (o.pais && p.dt.pais === o.pais))) return "Misma liga o país que tu DT";
    return null;
  }
  const n = jug.filter((j) => (o.liga && j.liga === o.liga) || (o.pais && j.pais === o.pais)).length;
  return n ? `Da química a ${n} ${n === 1 ? "jugador tuyo" : "jugadores tuyos"}` : null;
}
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

  async function formacion(id: string) {
    if (ocupado) return;
    setOcupado(true);
    setError("");
    const r = await accionFormacion(id);
    setOcupado(false);
    if (r.ok) setE(r.estado);
    else setError(r.error);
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

      {!e.plantel.formacion ? (
        <section className="flex flex-col gap-3 rounded-[14px] border border-acc bg-card p-3">
          <h3 className="font-display text-lg font-bold">Elegí tu formación</h3>
          <p className="text-xs text-mut">Después se arma el equipo: tocás un lugar y elegís entre 5 jugadores al azar. No se puede cambiar de formación sin borrar el equipo.</p>
          <div className="grid grid-cols-2 gap-2">
            {FORMACIONES.map((f) => (
              <button key={f.id} type="button" disabled={ocupado} onClick={() => formacion(f.id)} className="rounded-[10px] border border-line bg-bg px-3 py-3 text-center hover:border-acc disabled:opacity-60">
                <span className="block font-display text-xl font-bold">{f.id}</span>
                <span className="block text-[11px] text-mut">{f.def} def · {f.med} med · {f.del} del</span>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <>
          {!r.completo && (
            <p className="text-sm text-mut">
              Formación {e.plantel.formacion}. Tocá un lugar vacío: se abren 5 jugadores al azar y elegís uno. Los muy buenos salen poco y lo que elegís queda fijo. La química sube si juntás jugadores del mismo club, de la misma liga y un DT de esa liga o país.
            </p>
          )}

          <section className="rounded-[14px] border border-line bg-card p-3">
            <Cancha plantel={e.plantel} activo={abierto?.lugar ?? null} onTocar={abrir} />
            <p className="mt-2 text-[11px] text-mut">Línea llena: mismo club. Punteada: misma liga. El número verde es la química (0 a 3) de cada jugador.</p>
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
        </>
      )}

      {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}

      {abierto && (
        <section className="flex flex-col gap-3 rounded-[14px] border border-acc bg-card p-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-lg font-bold">Elegí {abierto.lugar === LUGAR_DT ? "tu DT" : `un ${NOMBRE_PUESTO[puestoDeLugar(abierto.lugar, e.plantel.formacion)]}`}</h3>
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
                    {vinculo(e.plantel, o) && <span className="block truncate text-[11px] font-medium text-acc">🔗 {vinculo(e.plantel, o)}</span>}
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

      {(elegidos > 0 || e.plantel.formacion) && (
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

function Cancha({ plantel, activo, onTocar }: { plantel: Plantel; activo: number | null; onTocar: (i: number) => void }) {
  const POS = posiciones(plantel.formacion);
  // Líneas entre titulares que comparten club (llena) o liga (punteada).
  const lineas: Array<{ a: number; b: number; club: boolean }> = [];
  for (let a = 0; a < LUGARES; a++) {
    for (let b = a + 1; b < LUGARES; b++) {
      const x = plantel.lugares[a];
      const y = plantel.lugares[b];
      if (!x || !y) continue;
      // Solo entre vecinos, para que la cancha no se llene de líneas.
      if (Math.hypot(POS[a][0] - POS[b][0], POS[a][1] - POS[b][1]) > 30) continue;
      if (x.teamId === y.teamId) lineas.push({ a, b, club: true });
      else if (x.liga && x.liga === y.liga) lineas.push({ a, b, club: false });
    }
  }
  return (
    <div className="relative w-full overflow-hidden rounded-[12px] border border-line" style={{ aspectRatio: "3 / 4", background: "linear-gradient(180deg, #14532d 0%, #166534 50%, #14532d 100%)" }}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <rect x="3" y="3" width="94" height="94" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth=".5" />
        <line x1="3" y1="50" x2="97" y2="50" stroke="rgba(255,255,255,.35)" strokeWidth=".5" />
        <circle cx="50" cy="50" r="10" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth=".5" />
        <rect x="26" y="3" width="48" height="14" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth=".5" />
        <rect x="26" y="83" width="48" height="14" fill="none" stroke="rgba(255,255,255,.35)" strokeWidth=".5" />
        {lineas.map((l, k) => (
          <line key={k} x1={POS[l.a][0]} y1={POS[l.a][1]} x2={POS[l.b][0]} y2={POS[l.b][1]} stroke={l.club ? "#B8F35B" : "rgba(184,243,91,.55)"} strokeWidth={l.club ? 1.1 : 0.7} strokeDasharray={l.club ? undefined : "2 1.5"} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {POS.map(([x, y], i) => (
        <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%`, width: "22%" }}>
          <Ficha plantel={plantel} i={i} activo={activo === i} onClick={() => onTocar(i)} />
        </div>
      ))}
    </div>
  );
}

function Ficha({ plantel, i, activo, onClick }: { plantel: Plantel; i: number; activo: boolean; onClick: () => void }) {
  const j = plantel.lugares[i];
  const q = quimicaDe(plantel, i);
  if (!j) {
    return (
      <button type="button" onClick={onClick} className={`mx-auto flex h-11 w-11 flex-col items-center justify-center rounded-full border-2 border-dashed bg-black/30 text-[10px] font-semibold text-white ${activo ? "border-acc" : "border-white/60"}`}>
        +{puestoDeLugar(i, plantel.formacion)}
      </button>
    );
  }
  return (
    <div className="flex flex-col items-center text-center">
      <span className={`relative flex h-11 w-11 items-center justify-center rounded-full border-2 bg-bg font-display text-base font-bold tabular-nums ${q >= 2 ? "border-acc" : q === 1 ? "border-yellow-300" : "border-white/70"} ${color(j.media)}`}>
        {j.media}
        {q > 0 && <span className="absolute -right-1 -top-1 flex h-4 w-4 items-center justify-center rounded-full bg-acc text-[9px] font-bold text-bg">{q}</span>}
      </span>
      <span className="mt-0.5 w-full truncate rounded bg-black/55 px-1 text-[10px] font-medium text-white">{j.nombre}</span>
      <span className="w-full truncate text-[9px] text-white/80">{j.equipo}</span>
    </div>
  );
}

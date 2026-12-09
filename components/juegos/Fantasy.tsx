"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { accionElegir, accionFormacion, accionOfertas } from "@/lib/fantasy/acciones";
import type { EstadoFantasy } from "@/lib/fantasy/fantasy";
import { anchoDeLinea, FORMACIONES, LUGAR_DT, LUGARES, posiciones, puestoDeLugar, quimicaDe, type DTElegido, type Jugador, type Plantel } from "@/lib/fantasy/reglas";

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

  const r = e.resultado;
  const dt = e.plantel.dt;
  const elegidos = e.plantel.lugares.filter(Boolean).length + (dt ? 1 : 0);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2">
        <Dato etiqueta="Valoración" valor={r.titulares ? String(r.valoracion) : "–"} acc />
        <Dato etiqueta="Química" valor={`${r.quimica}/33`} />
        <Dato etiqueta="Elegidos" valor={`${elegidos}/12`} />
      </div>

      {!e.plantel.formacion ? (
        <section className="flex flex-col gap-3 rounded-[14px] border border-acc bg-card p-3">
          <h3 className="font-display text-lg font-bold">Elegí tu formación</h3>
          <p className="text-xs text-mut">Después se arma el equipo: tocás un lugar y elegís entre 5 jugadores al azar. La formación no se cambia hasta que juegues el torneo.</p>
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
            <p className="mt-2 text-[11px] text-mut">Las rayitas de cada ficha son su química (hasta 3). Línea llena entre fichas: mismo club. Punteada: misma liga. Uno de su liga da 1, dos dan 2 y tres o más dan 3.</p>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onClick={() => setAbierto(null)}>
        <section role="dialog" aria-modal="true" onClick={(ev) => ev.stopPropagation()} className="flex max-h-[90vh] w-full max-w-[460px] flex-col gap-3 overflow-y-auto rounded-[14px] border border-acc bg-card p-3 shadow-xl">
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
                  {esJugador(o) && (
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/30">
                      <Escudo src={o.escudo} club={o.equipo} tam={28} />
                    </span>
                  )}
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
        </div>
      )}

      {r.completo && (
        <div className="flex flex-wrap gap-2">
          <Link href="/minijuegos/fantasy/torneo" className="flex h-11 items-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Jugar el torneo</Link>
        </div>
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

/** Escudo del club; si la imagen no carga, se ve la inicial del club. */
function Escudo({ src, club, tam }: { src: string | null; club: string; tam: number }) {
  const [roto, setRoto] = useState(!src);
  const ref = useRef<HTMLImageElement>(null);
  // Si la imagen falló antes de que la página terminara de cargar, onError ya
  // no se dispara: se revisa al montar.
  useEffect(() => {
    const img = ref.current;
    if (img && img.complete && img.naturalWidth === 0) setRoto(true);
  }, []);
  if (roto || !src) {
    return (
      <span className="flex items-center justify-center rounded-full bg-white/15 font-bold text-white" style={{ width: tam, height: tam, fontSize: tam * 0.45 }} aria-hidden>
        {club.trim().charAt(0).toUpperCase()}
      </span>
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={ref} src={src} alt="" width={tam} height={tam} loading="lazy" className="object-contain drop-shadow" style={{ width: tam, height: tam }} onError={() => setRoto(true)} />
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
  // Franjas de césped como en una cancha real.
  const franjas = "repeating-linear-gradient(180deg, #15803d 0 10%, #166534 10% 20%)";
  return (
    <div className="relative mx-auto w-full max-w-[520px] overflow-hidden rounded-[14px] border border-line shadow-inner" style={{ aspectRatio: "4 / 5", background: franjas }}>
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <rect x="3" y="3" width="94" height="94" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth=".5" />
        <line x1="3" y1="50" x2="97" y2="50" stroke="rgba(255,255,255,.4)" strokeWidth=".5" />
        <circle cx="50" cy="50" r="9" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth=".5" />
        <rect x="24" y="3" width="52" height="15" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth=".5" />
        <rect x="38" y="3" width="24" height="6" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth=".5" />
        <rect x="24" y="82" width="52" height="15" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth=".5" />
        <rect x="38" y="91" width="24" height="6" fill="none" stroke="rgba(255,255,255,.4)" strokeWidth=".5" />
        {lineas.map((l, k) => (
          <line key={k} x1={POS[l.a][0]} y1={POS[l.a][1]} x2={POS[l.b][0]} y2={POS[l.b][1]} stroke={l.club ? "#B8F35B" : "rgba(184,243,91,.6)"} strokeWidth={l.club ? 1.2 : 0.8} strokeDasharray={l.club ? undefined : "2 1.5"} vectorEffect="non-scaling-stroke" />
        ))}
      </svg>
      {POS.map(([x, y], i) => {
        const n = anchoDeLinea(i, plantel.formacion);
        const ancho = n >= 5 ? 18 : n === 4 ? 21 : 23;
        return (
          <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${x}%`, top: `${y}%`, width: `${ancho}%` }}>
            <Ficha plantel={plantel} i={i} activo={activo === i} onClick={() => onTocar(i)} />
          </div>
        );
      })}
    </div>
  );
}

const NOMBRE_CORTO = (n: string) => {
  // «Lionel Messi» → «Messi»; deja el nombre entero si es corto.
  const partes = n.trim().split(/\s+/);
  return n.length <= 11 || partes.length === 1 ? n : partes.slice(1).join(" ");
};

function Ficha({ plantel, i, activo, onClick }: { plantel: Plantel; i: number; activo: boolean; onClick: () => void }) {
  const j = plantel.lugares[i];
  const q = quimicaDe(plantel, i);
  const puesto = puestoDeLugar(i, plantel.formacion);
  if (!j) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={`Elegir ${NOMBRE_PUESTO[puesto]}`}
        className={`mx-auto flex aspect-[4/5] w-full max-w-[76px] flex-col items-center justify-center rounded-[10px] border-2 border-dashed bg-black/35 text-white transition hover:bg-black/50 ${activo ? "border-acc" : "border-white/60"}`}
      >
        <span className="text-xl leading-none">+</span>
        <span className="mt-0.5 text-[10px] font-semibold">{puesto}</span>
      </button>
    );
  }
  const borde = q >= 3 ? "border-acc" : q >= 2 ? "border-acc/70" : q === 1 ? "border-yellow-300" : "border-white/40";
  return (
    <div className={`mx-auto flex w-full max-w-[84px] flex-col items-center rounded-[10px] border-2 ${borde} bg-gradient-to-b from-[#1f2937] to-[#0b1220] px-1 pb-1 pt-0.5 text-center shadow-lg`} title={`${j.nombre} · ${j.equipo} · química ${q}/3`}>
      <div className="flex w-full items-center justify-between">
        <span className={`font-display text-[15px] font-bold leading-none tabular-nums ${color(j.media)}`}>{j.media}</span>
        <span className="text-[8px] font-semibold text-white/70">{puesto}</span>
      </div>
      <Escudo src={j.escudo} club={j.equipo} tam={26} />
      <span className="mt-0.5 w-full truncate text-[10px] font-semibold leading-tight text-white">{NOMBRE_CORTO(j.nombre)}</span>
      <span className="mt-0.5 flex gap-0.5" aria-label={`Química ${q} de 3`}>
        {[0, 1, 2].map((k) => (
          <span key={k} className={`h-1 w-2.5 rounded-full ${k < q ? "bg-acc" : "bg-white/20"}`} />
        ))}
      </span>
    </div>
  );
}

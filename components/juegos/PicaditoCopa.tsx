"use client";

import { useEffect, useMemo, useState } from "react";
import { COLORES, OpcionesPartido, Partido, type Config } from "@/components/juegos/Picadito";
import { accionEmpezarPicadito, accionTerminarPicadito } from "@/lib/picadito/acciones";
import { armarCopa, cerrarRonda, dificultadDeRonda, miRival, NOMBRE_RONDA, rondaActual, terminada, type CopaEstado, type Cruce } from "@/lib/picadito/copa";
import type { ClubElegible } from "@/lib/picadito/datos";
import { LIGAS_COPA } from "@/lib/picadito/ligas";
import { tamanoPorDefecto, type Dificultad, type Tamano } from "@/lib/picadito/motor";

const CLAVE = "golero-picadito-copa";

function leerGuardada(): CopaEstado | null {
  try {
    const t = localStorage.getItem(CLAVE);
    return t ? (JSON.parse(t) as CopaEstado) : null;
  } catch {
    return null;
  }
}
function guardar(c: CopaEstado | null) {
  try {
    if (c) localStorage.setItem(CLAVE, JSON.stringify(c));
    else localStorage.removeItem(CLAVE);
  } catch {
    /* sin almacenamiento: la copa dura mientras la página esté abierta */
  }
}

export function Copa({ clubes, conCuenta }: { clubes: ClubElegible[]; conCuenta: boolean }) {
  const [copa, setCopa] = useState<CopaEstado | null>(null);
  const [jugando, setJugando] = useState<Config | null>(null);
  const [partidoId, setPartidoId] = useState<number | null>(null);
  const [resultado, setResultado] = useState<{ favor: number; contra: number; texto: string | null } | null>(null);
  const [rondaJugada, setRondaJugada] = useState("");

  useEffect(() => setCopa(leerGuardada()), []);
  const cambiar = (c: CopaEstado | null) => {
    setCopa(c);
    guardar(c);
  };

  async function jugar() {
    if (!copa) return;
    const rival = miRival(copa);
    const posibles = COLORES.filter((c) => c.id !== copa.color && c.id !== "#0f172a" && !(copa.color === "#f8fafc" && c.id === "#facc15"));
    const dificultad = dificultadDeRonda(copa);
    setRondaJugada(NOMBRE_RONDA(rondaActual(copa).length));
    const r = await accionEmpezarPicadito(copa.porEquipo, dificultad, copa.yo.id).catch(() => ({ ok: true as const, id: null }));
    setPartidoId(r.id);
    setResultado(null);
    setJugando({
      club: copa.yo,
      color: copa.color,
      rival,
      colorRival: posibles[Math.floor(Math.random() * posibles.length)]?.id ?? "#e11d48",
      porEquipo: copa.porEquipo,
      dificultad,
      opciones: { ...copa.opciones, eliminacion: true },
    });
  }

  async function terminar(favor: number, contra: number) {
    if (!copa) return;
    const sig = cerrarRonda(copa, favor, contra);
    cambiar(sig);
    setResultado({ favor, contra, texto: null });
    let texto: string | null = null;
    if (partidoId) {
      const r = await accionTerminarPicadito(partidoId, favor, contra).catch(() => null);
      if (r && r.ok) texto = r.puntos > 0 ? `Sumaste ${r.puntos} ${r.puntos === 1 ? "punto" : "puntos"} al ranking.` : null;
    } else if (!conCuenta) texto = "Ingresá con tu cuenta para sumar al ranking.";
    setPartidoId(null);
    setResultado({ favor, contra, texto });
  }

  if (jugando && copa) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-center text-sm font-semibold text-acc">🏆 {copa.ligaNombre} · {rondaJugada}</p>
        <Partido config={jugando} onTerminar={terminar} onSalir={() => setJugando(null)} />
        {resultado && (
          <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
            <div className={`w-full max-w-sm rounded-[18px] border-2 bg-card p-5 text-center shadow-2xl ${resultado.favor > resultado.contra ? "border-acc" : "border-line"}`}>
              <p className="text-5xl" aria-hidden>{copa.campeon ? "🏆" : copa.eliminado ? "😞" : "✅"}</p>
              <h2 className="mt-1 font-display text-2xl font-bold">
                {copa.campeon ? `¡CAMPEÓN de la Copa ${copa.ligaNombre}!` : copa.eliminado ? `Eliminado en ${rondaJugada.toLowerCase()}` : `¡Pasaste a ${NOMBRE_RONDA(rondaActual(copa).length).toLowerCase()}!`}
              </h2>
              <p className="mt-1 font-display text-3xl font-bold tabular-nums">{resultado.favor} - {resultado.contra}</p>
              {resultado.texto && <p className="mt-2 text-sm text-mut">{resultado.texto}</p>}
              <button type="button" onClick={() => setJugando(null)} className="mt-4 h-11 w-full rounded-[10px] bg-acc px-4 font-semibold text-bg">Ver el cuadro</button>
            </div>
          </div>
        )}
      </div>
    );
  }

  if (!copa) return <MenuCopa clubes={clubes} onEmpezar={cambiar} />;

  const rival = miRival(copa);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold">Copa {copa.ligaNombre}</h2>
        <button type="button" onClick={() => confirm("¿Abandonar esta copa y armar otra?") && cambiar(null)} className="text-sm text-mut hover:text-acc">
          {terminada(copa) ? "Nueva copa" : "Abandonar copa"}
        </button>
      </div>
      {copa.campeon && <p className="rounded-[12px] border-2 border-acc bg-acc/10 p-3 text-center font-display text-xl font-bold text-acc">🏆 ¡Saliste campeón con {copa.yo.nombre}!</p>}
      {copa.eliminado && <p className="rounded-[12px] border border-line bg-card p-3 text-center">Quedaste eliminado. ¡La próxima!</p>}
      {!terminada(copa) && rival && (
        <div className="flex flex-col gap-2 rounded-[12px] border border-acc bg-card p-3">
          <p className="text-xs text-mut">{NOMBRE_RONDA(rondaActual(copa).length)} · dificultad {nombreDif(dificultadDeRonda(copa))}</p>
          <p className="flex items-center gap-2 font-semibold">
            <Escudito club={copa.yo} /> {copa.yo.nombre} <span className="text-mut">vs</span> <Escudito club={rival} /> {rival.nombre}
          </p>
          <button type="button" onClick={jugar} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg">Jugar partido</button>
        </div>
      )}
      <Cuadro copa={copa} />
      {terminada(copa) && (
        <button type="button" onClick={() => cambiar(null)} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg">Jugar otra copa</button>
      )}
      <p className="text-xs text-mut">Eliminación directa: si hay empate al final, gol de oro sin límite. La final se juega un nivel más difícil. Los partidos de los demás se simulan. Cada partido suma al ranking como un amistoso de esa dificultad.</p>
    </div>
  );
}

const nombreDif = (d: Dificultad) => ({ facil: "fácil", normal: "normal", dificil: "difícil" })[d];

function Escudito({ club }: { club: ClubElegible }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={club.escudo} alt="" width={20} height={20} className="h-5 w-5 shrink-0 object-contain" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
  );
}

/** El cuadro, ronda por ronda. */
function Cuadro({ copa }: { copa: CopaEstado }) {
  const total = copa.rondas[0].length;
  const columnas: Array<Cruce[] | null> = [];
  for (let n = total, k = 0; n >= 1; n /= 2, k++) columnas.push(copa.rondas[k] ?? null);
  return (
    <div className="overflow-x-auto">
      <div className="flex min-w-max gap-3">
        {columnas.map((cruces, k) => {
          const n = total / Math.pow(2, k);
          return (
            <div key={k} className="flex w-[190px] flex-col gap-2">
              <p className="text-xs font-semibold text-mut">{NOMBRE_RONDA(n)}</p>
              <div className="flex flex-1 flex-col justify-around gap-2">
                {(cruces ?? Array.from({ length: n }, () => null)).map((x, i) => (
                  <div key={i} className={`rounded-[8px] border bg-card text-xs ${x && (x.a.id === copa.yo.id || x.b.id === copa.yo.id) ? "border-acc" : "border-line"}`}>
                    {x ? (
                      <>
                        <Fila club={x.a} goles={x.ga} gano={x.ganador === "a"} yo={x.a.id === copa.yo.id} />
                        <Fila club={x.b} goles={x.gb} gano={x.ganador === "b"} yo={x.b.id === copa.yo.id} />
                      </>
                    ) : (
                      <p className="px-2 py-3 text-center text-mut">Por definirse</p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Fila({ club, goles, gano, yo }: { club: ClubElegible; goles: number | null; gano: boolean; yo: boolean }) {
  return (
    <div className={`flex items-center gap-1.5 px-2 py-1 ${gano ? "font-semibold" : goles !== null ? "text-mut" : ""}`}>
      <Escudito club={club} />
      <span className={`min-w-0 flex-1 truncate ${yo ? "text-acc" : ""}`}>{club.nombre}</span>
      {goles !== null && <span className="tabular-nums">{goles}</span>}
    </div>
  );
}

function MenuCopa({ clubes, onEmpezar }: { clubes: ClubElegible[]; onEmpezar: (c: CopaEstado) => void }) {
  const [liga, setLiga] = useState<string | null>(null);
  const [club, setClub] = useState<ClubElegible | null>(null);
  const [color, setColor] = useState(COLORES[1].id);
  const [porEquipo, setPorEquipo] = useState<1 | 2>(1);
  const [dificultad, setDificultad] = useState<Dificultad>("normal");
  const [tamano, setTamano] = useState<Tamano | null>(null);
  const [poderes, setPoderes] = useState(true);

  const disponibles = useMemo(() => new Set(clubes.map((c) => c.slug)), [clubes]);
  const delaLiga = useMemo(() => clubes.filter((c) => c.slug === liga), [clubes, liga]);
  const ligaNombre = LIGAS_COPA.find((l) => l.slug === liga)?.nombre ?? "";

  function empezar() {
    if (!club || !liga) return;
    onEmpezar(armarCopa({ liga, ligaNombre, yo: club, color, porEquipo, dificultad, opciones: { tamano: tamano ?? tamanoPorDefecto(porEquipo), poderes } }, delaLiga));
  }

  const boton = (activo: boolean) => `rounded-[10px] border px-2 py-2 ${activo ? "border-acc bg-acc text-bg" : "border-line bg-card hover:border-acc"}`;

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">1. Elegí la liga</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {LIGAS_COPA.map((l) => (
            <button key={l.slug} type="button" disabled={!disponibles.has(l.slug)} onClick={() => { setLiga(l.slug); setClub(null); }} aria-pressed={liga === l.slug} className={`${boton(liga === l.slug)} text-sm font-semibold disabled:opacity-40`}>
              {l.nombre}
            </button>
          ))}
        </div>
      </section>

      {liga && (
        <section className="flex flex-col gap-2">
          <h2 className="font-display text-lg font-bold">2. Tu club</h2>
          <div className="grid max-h-[260px] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-5">
            {delaLiga.map((c) => (
              <button key={c.id} type="button" onClick={() => setClub(c)} aria-pressed={club?.id === c.id} className={`flex flex-col items-center gap-1 rounded-[10px] border px-1 py-2 text-center ${club?.id === c.id ? "border-acc bg-acc/10" : "border-line bg-card hover:border-acc"}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.escudo} alt="" width={32} height={32} loading="lazy" className="h-8 w-8 object-contain" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
                <span className="line-clamp-2 text-[11px] leading-tight">{c.nombre}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-mut">{delaLiga.length >= 16 ? "Jugás desde octavos contra 15 equipos de la liga sorteados al azar." : "Esta liga tiene pocos equipos cargados: el cuadro arranca en cuartos."}</p>
        </section>
      )}

      {club && (
        <>
          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold">3. Camiseta, modo y dificultad</h2>
            <div className="flex flex-wrap gap-2">
              {COLORES.map((c) => (
                <button key={c.id} type="button" onClick={() => setColor(c.id)} aria-pressed={color === c.id} aria-label={c.nombre} title={c.nombre} className={`h-11 w-11 rounded-full border-4 ${color === c.id ? "border-acc" : "border-line"}`} style={{ background: c.id }} />
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {([1, 2] as const).map((n) => (
                <button key={n} type="button" onClick={() => setPorEquipo(n)} aria-pressed={porEquipo === n} className={`${boton(porEquipo === n)} h-11 font-semibold`}>
                  {n} contra {n}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(["facil", "normal", "dificil"] as Dificultad[]).map((d) => (
                <button key={d} type="button" onClick={() => setDificultad(d)} aria-pressed={dificultad === d} className={`${boton(dificultad === d)} h-11 font-semibold`}>
                  {nombreDif(d).replace(/^./, (x) => x.toUpperCase())}
                </button>
              ))}
            </div>
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="font-display text-lg font-bold">4. Cancha y poderes</h2>
            <OpcionesPartido tamano={tamano ?? tamanoPorDefecto(porEquipo)} poderes={poderes} onTamano={setTamano} onPoderes={setPoderes} />
          </section>
          <button type="button" onClick={empezar} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg">Armar el cuadro</button>
        </>
      )}
    </div>
  );
}

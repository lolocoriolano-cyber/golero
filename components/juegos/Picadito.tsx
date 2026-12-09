"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { accionEmpezarPicadito, accionTerminarPicadito } from "@/lib/picadito/acciones";
import { Copa } from "@/components/juegos/PicaditoCopa";
import type { ClubElegible } from "@/lib/picadito/datos";
import {
  BORDE,
  CARGA_MAX,
  ENERGIA_MAX,
  FONDO_ARCO,
  PODERES,
  R_POSTE,
  TAMANOS,
  nuevoPartido,
  paso,
  postes,
  tamanoPorDefecto,
  type Opciones,
  type Tamano,
  quedan,
  type Dificultad,
  type Entrada,
  type Estado,
} from "@/lib/picadito/motor";

/** Colores de camiseta para elegir. */
export const COLORES = [
  { id: "#e11d48", nombre: "Rojo" },
  { id: "#2563eb", nombre: "Azul" },
  { id: "#f8fafc", nombre: "Blanco" },
  { id: "#facc15", nombre: "Amarillo" },
  { id: "#16a34a", nombre: "Verde" },
  { id: "#7c3aed", nombre: "Violeta" },
  { id: "#0f172a", nombre: "Negro" },
  { id: "#38bdf8", nombre: "Celeste" },
];
const DIFICULTADES: Array<{ id: Dificultad; nombre: string; detalle: string }> = [
  { id: "facil", nombre: "Fácil", detalle: "Victoria: 1 punto" },
  { id: "normal", nombre: "Normal", detalle: "Victoria: 3 · empate: 1" },
  { id: "dificil", nombre: "Difícil", detalle: "Victoria: 5 · empate: 2" },
];

export type Config = { club: ClubElegible | null; color: string; rival: ClubElegible | null; colorRival: string; porEquipo: 1 | 2; dificultad: Dificultad; opciones: Opciones };

export function Picadito({ clubes, conCuenta }: { clubes: ClubElegible[]; conCuenta: boolean }) {
  const [config, setConfig] = useState<Config | null>(null);
  const [partidoId, setPartidoId] = useState<number | null>(null);
  const [fin, setFin] = useState<{ favor: number; contra: number; guardado: string | null } | null>(null);
  const [clave, setClave] = useState(0);
  const [modo, setModo] = useState<"amistoso" | "copa">("amistoso");

  async function empezar(c: Config) {
    setFin(null);
    const r = await accionEmpezarPicadito(c.porEquipo, c.dificultad, c.club?.id ?? null).catch(() => ({ ok: true as const, id: null }));
    setPartidoId(r.id);
    setConfig(c);
    setClave((k) => k + 1);
  }

  async function terminar(favor: number, contra: number) {
    let guardado: string | null = null;
    if (partidoId) {
      const r = await accionTerminarPicadito(partidoId, favor, contra).catch(() => null);
      if (r && r.ok) guardado = r.tope ? "Llegaste al tope de 30 partidos con puntos por día: este no suma." : r.puntos > 0 ? `Sumaste ${r.puntos} ${r.puntos === 1 ? "punto" : "puntos"} al ranking.` : "Este resultado no suma puntos.";
      else if (r && !r.ok) guardado = r.error;
    } else if (!conCuenta) guardado = "Ingresá con tu cuenta para sumar al ranking.";
    setPartidoId(null);
    setFin({ favor, contra, guardado });
  }

  if (!config) {
    return (
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="Modo de juego">
          {(["amistoso", "copa"] as const).map((m) => (
            <button key={m} type="button" role="tab" aria-selected={modo === m} onClick={() => setModo(m)} className={`h-12 rounded-[10px] border font-semibold ${modo === m ? "border-acc bg-acc text-bg" : "border-line bg-card hover:border-acc"}`}>
              {m === "amistoso" ? "⚽ Amistoso" : "🏆 Copa"}
            </button>
          ))}
        </div>
        {modo === "amistoso" ? <Menu clubes={clubes} onEmpezar={empezar} conCuenta={conCuenta} /> : <Copa clubes={clubes} conCuenta={conCuenta} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Partido key={clave} config={config} onTerminar={terminar} onSalir={() => { setConfig(null); setPartidoId(null); }} />
      {fin && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-sm rounded-[18px] border-2 bg-card p-5 text-center shadow-2xl ${fin.favor > fin.contra ? "border-acc" : "border-line"}`}>
            <p className="text-5xl" aria-hidden>{fin.favor > fin.contra ? "🏆" : fin.favor === fin.contra ? "🤝" : "😞"}</p>
            <h2 className="mt-1 font-display text-2xl font-bold">{fin.favor > fin.contra ? "¡Ganaste!" : fin.favor === fin.contra ? "Empate" : "Perdiste"}</h2>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">{fin.favor} - {fin.contra}</p>
            {fin.guardado && <p className="mt-2 text-sm text-mut">{fin.guardado}</p>}
            <div className="mt-4 flex flex-col gap-2">
              <button type="button" onClick={() => empezar(config)} className="h-11 rounded-[10px] bg-acc px-4 font-semibold text-bg">Revancha</button>
              <button type="button" onClick={() => { setConfig(null); setFin(null); }} className="h-11 rounded-[10px] border border-line px-4 text-sm hover:text-acc">Cambiar equipo o dificultad</button>
              <Link href="/minijuegos/picadito/ranking" className="text-sm text-acc">Ver el ranking</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Menú
// ---------------------------------------------------------------------------

function Menu({ clubes, onEmpezar, conCuenta }: { clubes: ClubElegible[]; onEmpezar: (c: Config) => void; conCuenta: boolean }) {
  const [busqueda, setBusqueda] = useState("");
  const [club, setClub] = useState<ClubElegible | null>(null);
  const [color, setColor] = useState(COLORES[1].id);
  const [porEquipo, setPorEquipo] = useState<1 | 2>(1);
  const [dificultad, setDificultad] = useState<Dificultad>("normal");
  const [tamano, setTamano] = useState<Tamano | null>(null);
  const [poderes, setPoderes] = useState(true);
  const [ocupado, setOcupado] = useState(false);

  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const lista = q ? clubes.filter((c) => c.nombre.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").includes(q)) : clubes;
    return lista.slice(0, 24);
  }, [busqueda, clubes]);

  function empezar() {
    setOcupado(true);
    // Rival al azar (otro club) con una camiseta que no se confunda con la tuya.
    const otros = clubes.filter((c) => c.id !== club?.id);
    const rival = otros.length ? otros[Math.floor(Math.random() * Math.min(otros.length, 120))] : null;
    const posibles = COLORES.filter((c) => c.id !== color && c.id !== "#0f172a" && !(color === "#f8fafc" && c.id === "#facc15"));
    const colorRival = posibles[Math.floor(Math.random() * posibles.length)]?.id ?? "#e11d48";
    onEmpezar({ club, color, rival, colorRival, porEquipo, dificultad, opciones: { tamano: tamano ?? tamanoPorDefecto(porEquipo), poderes } });
  }

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">1. Tu club</h2>
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscá tu club"
          aria-label="Buscar club"
          className="h-11 rounded-[10px] border border-line bg-bg px-3"
        />
        <div className="grid max-h-[260px] grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4">
          {filtrados.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setClub(c)}
              aria-pressed={club?.id === c.id}
              className={`flex flex-col items-center gap-1 rounded-[10px] border px-1 py-2 text-center ${club?.id === c.id ? "border-acc bg-acc/10" : "border-line bg-card hover:border-acc"}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.escudo} alt="" width={32} height={32} loading="lazy" className="h-8 w-8 object-contain" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
              <span className="line-clamp-2 text-[11px] leading-tight">{c.nombre}</span>
            </button>
          ))}
          {filtrados.length === 0 && <p className="col-span-full text-sm text-mut">No encontramos ese club.</p>}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">2. Color de camiseta</h2>
        <div className="flex flex-wrap gap-2">
          {COLORES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setColor(c.id)}
              aria-pressed={color === c.id}
              aria-label={c.nombre}
              title={c.nombre}
              className={`h-11 w-11 rounded-full border-4 ${color === c.id ? "border-acc" : "border-line"}`}
              style={{ background: c.id }}
            />
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">3. Modo</h2>
        <div className="grid grid-cols-2 gap-2">
          {([1, 2] as const).map((n) => (
            <button key={n} type="button" onClick={() => setPorEquipo(n)} aria-pressed={porEquipo === n} className={`h-12 rounded-[10px] border font-semibold ${porEquipo === n ? "border-acc bg-acc text-bg" : "border-line bg-card hover:border-acc"}`}>
              {n} contra {n}
            </button>
          ))}
        </div>
        {porEquipo === 2 && <p className="text-xs text-mut">Tu compañero lo maneja la computadora.</p>}
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">4. Dificultad</h2>
        <div className="grid grid-cols-3 gap-2">
          {DIFICULTADES.map((d) => (
            <button key={d.id} type="button" onClick={() => setDificultad(d.id)} aria-pressed={dificultad === d.id} className={`rounded-[10px] border px-2 py-2 ${dificultad === d.id ? "border-acc bg-acc text-bg" : "border-line bg-card hover:border-acc"}`}>
              <span className="block font-semibold">{d.nombre}</span>
              <span className={`block text-[10px] ${dificultad === d.id ? "text-bg/80" : "text-mut"}`}>{d.detalle}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">5. Cancha y poderes</h2>
        <OpcionesPartido tamano={tamano ?? tamanoPorDefecto(porEquipo)} poderes={poderes} onTamano={setTamano} onPoderes={setPoderes} />
      </section>

      <button type="button" disabled={ocupado} onClick={empezar} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">
        {ocupado ? "Entrando a la cancha…" : "¡A jugar!"}
      </button>
      <p className="text-xs text-mut">
        Teclado: flechas o WASD para moverte, Espacio para patear (mantenelo apretado para cargar un cañonazo) y Shift para el turbo (gasta la barra azul). En el celular, joystick, TURBO y PATEAR. Si están activados, en la cancha aparecen poderes: ⚡ velocidad, 💥 cañonazo, 🧊 congelar al rival y 🧱 muralla. Gana el primero que llega a 5 goles o el que va ganando a los 3 minutos; si hay empate, gol de oro.
        {!conCuenta && " Sin cuenta podés jugar, pero no sumás al ranking."}
      </p>
    </div>
  );
}

/** Tamaño de cancha y poderes: se usa en el amistoso, la copa y la sala online. */
export function OpcionesPartido({ tamano, poderes, onTamano, onPoderes, deshabilitado = false }: { tamano: Tamano; poderes: boolean; onTamano: (t: Tamano) => void; onPoderes: (p: boolean) => void; deshabilitado?: boolean }) {
  const NOMBRES: Record<Tamano, string> = { chica: "Chica", mediana: "Mediana", grande: "Grande" };
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Tamaño de la cancha">
        {(Object.keys(TAMANOS) as Tamano[]).map((t) => (
          <button key={t} type="button" disabled={deshabilitado} onClick={() => onTamano(t)} aria-pressed={tamano === t} className={`rounded-[10px] border px-2 py-2 disabled:opacity-60 ${tamano === t ? "border-acc bg-acc text-bg" : "border-line bg-card hover:border-acc"}`}>
            <span className="block font-semibold">Cancha {NOMBRES[t].toLowerCase()}</span>
            <span className={`block text-[10px] ${tamano === t ? "text-bg/80" : "text-mut"}`}>{TAMANOS[t].ancho} × {TAMANOS[t].alto}</span>
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Poderes">
        {[true, false].map((v) => (
          <button key={String(v)} type="button" disabled={deshabilitado} onClick={() => onPoderes(v)} aria-pressed={poderes === v} className={`h-11 rounded-[10px] border font-semibold disabled:opacity-60 ${poderes === v ? "border-acc bg-acc text-bg" : "border-line bg-card hover:border-acc"}`}>
            {v ? "Con poderes ⚡💥🧊🧱" : "Sin poderes"}
          </button>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Partido
// ---------------------------------------------------------------------------

export function usarImagen(src: string | null | undefined) {
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  useEffect(() => {
    if (!src) return;
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);
  return img;
}

const claro = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 160;
};

export function Partido({ config, onTerminar, onSalir }: { config: Config; onTerminar: (favor: number, contra: number) => void; onSalir: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const estado = useRef<Estado>(nuevoPartido(config.porEquipo, config.dificultad, false, config.opciones));
  const tactil = useRef<Entrada>({ x: 0, y: 0, patear: false });
  const [marcador, setMarcador] = useState({ local: 0, visita: 0, quedan: 180, oro: false });
  const [cartel, setCartel] = useState<string | null>("¡Arranca el partido!");
  const [pausa, setPausa] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const pausaRef = useRef(false);
  // Efectos que solo se dibujan: estela de la pelota, temblor y papel picado.
  const efectos = useRef<Efectos>(efectosVacios());
  const escudo = usarImagen(config.club?.escudo);
  const escudoRival = usarImagen(config.rival?.escudo);
  const imgs = useRef<{ a: HTMLImageElement | null; b: HTMLImageElement | null }>({ a: null, b: null });
  imgs.current = { a: escudo, b: escudoRival };
  const terminado = useRef(false);
  const [esTactil, setEsTactil] = useState(false);

  useEffect(() => {
    setEsTactil(window.matchMedia?.("(pointer: coarse)").matches ?? false);
    const t = setTimeout(() => setCartel(null), 1200);
    return () => clearTimeout(t);
  }, []);

  const alternarPausa = useCallback(() => {
    pausaRef.current = !pausaRef.current;
    setPausa(pausaRef.current);
  }, []);
  const teclas = useTeclado(alternarPausa);

  // Bucle del juego: paso fijo de 60 por segundo, dibujo a cada cuadro de pantalla.
  useEffect(() => {
    let raf = 0;
    let previo = performance.now();
    let acumulado = 0;
    const DT = 1000 / 60;
    const entrada = (): Entrada => leerEntrada(teclas.current, tactil.current);
    const bucle = (ahora: number) => {
      raf = requestAnimationFrame(bucle);
      const dt = Math.min(250, ahora - previo);
      previo = ahora;
      if (pausaRef.current || terminado.current) {
        dibujar();
        return;
      }
      acumulado += dt;
      const s = estado.current;
      while (acumulado >= DT) {
        acumulado -= DT;
        for (const ev of paso(s, entrada())) {
          if (ev.tipo === "gol") {
            setCartel(ev.equipo === "local" ? "¡GOOOL!" : "Gol del rival");
            efectos.current.temblor = 22;
            if (ev.equipo === "local") lanzarPapelitos(efectos.current, config.color, s.campo.ancho, s.campo.alto / 2);
          }
          if (ev.tipo === "patada" && ev.fuerza > 0.7) efectos.current.temblor = Math.max(efectos.current.temblor, 6);
          if (ev.tipo === "poder") {
            const pd = PODERES[ev.poder];
            setAviso(`${pd.icono} ${ev.equipo === "local" ? (ev.humano ? "¡Agarraste" : "Tu compañero agarró") : "El rival agarró"} ${pd.nombre}!`);
            setTimeout(() => setAviso(null), 1800);
          }
          if (ev.tipo === "oro") setCartel("¡Gol de oro! El próximo gol gana");
          if (ev.tipo === "fin") {
            terminado.current = true;
            onTerminar(s.goles.local, s.goles.visita);
          }
        }
        if (s.festejo === 1) setCartel(null);
        avanzarEfectos(efectos.current, s);
      }
      setMarcador((m) => {
        const q = quedan(s);
        return m.local === s.goles.local && m.visita === s.goles.visita && m.quedan === q && m.oro === s.oro ? m : { local: s.goles.local, visita: s.goles.visita, quedan: q, oro: s.oro };
      });
      dibujar();
    };
    raf = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const dibujar = () => dibujarCancha(canvas.current, estado.current, { local: config.color, visita: config.colorRival }, imgs.current, efectos.current);

  const mm = Math.floor(marcador.quedan / 60);
  const ss = String(marcador.quedan % 60).padStart(2, "0");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
        <Equipo nombre={config.club?.nombre ?? "Tu equipo"} escudo={config.club?.escudo} color={config.color} />
        <div className="text-center">
          <p className="font-display text-2xl font-bold tabular-nums">{marcador.local} - {marcador.visita}</p>
          <p className={`text-xs tabular-nums ${marcador.oro ? "font-semibold text-acc" : "text-mut"}`}>{marcador.oro ? "Gol de oro" : `${mm}:${ss}`}</p>
        </div>
        <Equipo nombre={config.rival?.nombre ?? "Rival"} escudo={config.rival?.escudo} color={config.colorRival} derecha />
      </div>

      <div className="relative w-full overflow-hidden rounded-[12px] border border-line bg-[#14532d]" style={{ aspectRatio: `${TAMANOS[config.opciones.tamano].ancho + 2 * BORDE} / ${TAMANOS[config.opciones.tamano].alto + 2 * BORDE}` }}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" aria-label="Cancha del partido" role="img" />
        {cartel && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="rounded-[12px] bg-black/60 px-4 py-2 font-display text-2xl font-bold text-white sm:text-4xl">{cartel}</p>
          </div>
        )}
        {aviso && (
          <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center">
            <p className="rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white">{aviso}</p>
          </div>
        )}
        {pausa && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/60">
            <p className="font-display text-3xl font-bold text-white">Pausa</p>
            <button type="button" onClick={alternarPausa} className="h-11 rounded-[10px] bg-acc px-5 font-semibold text-bg">Seguir jugando</button>
            <button type="button" onClick={onSalir} className="text-sm text-white/80 hover:text-white">Abandonar partido</button>
          </div>
        )}
      </div>

      {esTactil && <p className="text-center text-xs text-mut portrait:block landscape:hidden">📱 Girá el celular para ver la cancha más grande.</p>}
      {esTactil && <Controles tactil={tactil} />}

      <div className="flex items-center justify-between text-xs text-mut">
        <span>{esTactil ? "Mantené PATEAR para cargar. TURBO gasta la barra azul." : "Flechas o WASD: moverte · Espacio: patear (mantené para cargar) · Shift: turbo · P: pausa"}</span>
        <button type="button" onClick={alternarPausa} className="h-9 rounded-[8px] border border-line px-3 hover:text-acc">{pausa ? "Seguir" : "Pausa"}</button>
      </div>
    </div>
  );
}


export type Efectos = { estela: Array<{ x: number; y: number }>; temblor: number; papelitos: Array<{ x: number; y: number; vx: number; vy: number; c: string; vida: number }> };
export const efectosVacios = (): Efectos => ({ estela: [], temblor: 0, papelitos: [] });

export function lanzarPapelitos(fx: Efectos, color: string, x: number, y: number) {
  const colores = [color, "#ffffff", "#B8F35B", "#facc15"];
  for (let i = 0; i < 70; i++) {
    const a = Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.4;
    const v = 2 + Math.random() * 5;
    fx.papelitos.push({ x, y, vx: -Math.sin(a) * v * (Math.random() < 0.5 ? 1 : -1), vy: -Math.cos(a) * v - 2, c: colores[i % colores.length], vida: 90 + Math.random() * 40 });
  }
}

/** Avanza un cuadro los efectos (estela, temblor, papel picado). */
export function avanzarEfectos(fx: Efectos, s: Estado) {
  const rapidez = Math.hypot(s.pelota.vx, s.pelota.vy);
  fx.estela.push({ x: s.pelota.x, y: s.pelota.y });
  if (fx.estela.length > (rapidez > 4 ? 10 : 3)) fx.estela.splice(0, fx.estela.length - (rapidez > 4 ? 10 : 3));
  if (fx.temblor > 0) fx.temblor--;
  for (const p of fx.papelitos) {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.12;
    p.vx *= 0.98;
    p.vida--;
  }
  fx.papelitos = fx.papelitos.filter((p) => p.vida > 0);
}

/** Teclado del juego: devuelve las teclas apretadas. P o Escape llaman a `onPausa`. */
export function useTeclado(onPausa?: () => void) {
  const teclas = useRef(new Set<string>());
  useEffect(() => {
    const juego = ["arrowup", "arrowdown", "arrowleft", "arrowright", "w", "a", "s", "d", " ", "x", "k", "shift", "z", "l"];
    const abajo = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if ((k === "escape" || k === "p") && onPausa) {
        onPausa();
        return;
      }
      if (juego.includes(k)) {
        const enCampo = (e.target as HTMLElement | null)?.closest?.("input, textarea, select");
        if (enCampo) return;
        e.preventDefault();
        teclas.current.add(k);
      }
    };
    const arriba = (e: KeyboardEvent) => teclas.current.delete(e.key.toLowerCase());
    const perder = () => teclas.current.clear();
    window.addEventListener("keydown", abajo);
    window.addEventListener("keyup", arriba);
    window.addEventListener("blur", perder);
    return () => {
      window.removeEventListener("keydown", abajo);
      window.removeEventListener("keyup", arriba);
      window.removeEventListener("blur", perder);
    };
  }, [onPausa]);
  return teclas;
}

/** Lo que aprieta la persona, juntando teclado y controles táctiles. */
export function leerEntrada(t: Set<string>, tactil: Entrada): Entrada {
  let x = (t.has("arrowright") || t.has("d") ? 1 : 0) - (t.has("arrowleft") || t.has("a") ? 1 : 0);
  let y = (t.has("arrowdown") || t.has("s") ? 1 : 0) - (t.has("arrowup") || t.has("w") ? 1 : 0);
  const patear = t.has(" ") || t.has("x") || t.has("k") || tactil.patear;
  const turbo = t.has("shift") || t.has("z") || t.has("l") || !!tactil.turbo;
  if (x === 0 && y === 0) {
    x = tactil.x;
    y = tactil.y;
  }
  return { x, y, patear, turbo };
}

export function dibujarCancha(
cv: HTMLCanvasElement | null,
s: Estado,
colores: { local: string; visita: string },
imgsActuales: { a: HTMLImageElement | null; b: HTMLImageElement | null },
fx: Efectos,
) {
  if (!cv) return;
  const ctx = cv.getContext("2d");
  if (!ctx) return;
  const dpr = window.devicePixelRatio || 1;
  const ancho = cv.clientWidth;
  const alto = cv.clientHeight;
  if (cv.width !== Math.round(ancho * dpr) || cv.height !== Math.round(alto * dpr)) {
    cv.width = Math.round(ancho * dpr);
    cv.height = Math.round(alto * dpr);
  }
  const c = s.campo;
  const totalW = c.ancho + 2 * BORDE;
  const totalH = c.alto + 2 * BORDE;
  const esc = Math.min(cv.width / totalW, cv.height / totalH);
  const tx = fx.temblor > 0 ? (Math.random() - 0.5) * fx.temblor * 0.6 : 0;
  const ty = fx.temblor > 0 ? (Math.random() - 0.5) * fx.temblor * 0.6 : 0;
  ctx.setTransform(esc, 0, 0, esc, (cv.width - totalW * esc) / 2 + (BORDE + tx) * esc, (cv.height - totalH * esc) / 2 + (BORDE + ty) * esc);

  // Fondo y pasto a franjas.
  ctx.fillStyle = "#14532d";
  ctx.fillRect(-BORDE - 10, -BORDE - 10, totalW + 20, totalH + 20);
  const franjas = c.ancho < 700 ? 10 : 12;
  for (let k = 0; k < franjas; k++) {
    ctx.fillStyle = k % 2 ? "#15803d" : "#166534";
    ctx.fillRect((c.ancho / franjas) * k, 0, c.ancho / franjas + 1, c.alto);
  }
  // Líneas.
  ctx.strokeStyle = "rgba(255,255,255,.75)";
  ctx.lineWidth = 3;
  ctx.strokeRect(0, 0, c.ancho, c.alto);
  ctx.beginPath();
  ctx.moveTo(c.ancho / 2, 0);
  ctx.lineTo(c.ancho / 2, c.alto);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.ancho / 2, c.alto / 2, c.alto * 0.17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c.ancho / 2, c.alto / 2, 4, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(255,255,255,.75)";
  ctx.fill();
  const areaW = c.ancho * 0.13;
  const areaH = c.alto * 0.6;
  for (const lado of [0, 1]) {
    ctx.strokeRect(lado ? c.ancho - areaW : 0, c.alto / 2 - areaH / 2, areaW, areaH);
    ctx.beginPath();
    ctx.arc(lado ? c.ancho - areaW : areaW, c.alto / 2, c.alto * 0.1, lado ? Math.PI / 2 : -Math.PI / 2, lado ? (3 * Math.PI) / 2 : Math.PI / 2);
    ctx.stroke();
  }
  // Arcos con red.
  for (const lado of [0, 1]) {
    const x0 = lado ? c.ancho : -FONDO_ARCO;
    ctx.fillStyle = "rgba(255,255,255,.12)";
    ctx.fillRect(x0, c.alto / 2 - c.arco / 2, FONDO_ARCO, c.arco);
    ctx.strokeStyle = "rgba(255,255,255,.25)";
    ctx.lineWidth = 1;
    for (let k = 0; k <= c.arco; k += 9) {
      ctx.beginPath();
      ctx.moveTo(x0, c.alto / 2 - c.arco / 2 + k);
      ctx.lineTo(x0 + FONDO_ARCO, c.alto / 2 - c.arco / 2 + k);
      ctx.stroke();
    }
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 3;
    ctx.strokeRect(x0, c.alto / 2 - c.arco / 2, FONDO_ARCO, c.arco);
  }
  for (const p of postes(c)) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, R_POSTE, 0, Math.PI * 2);
    ctx.fillStyle = "#fff";
    ctx.fill();
  }

  // Poder en la cancha, latiendo.
  if (s.poder) {
    const lat = 1 + Math.sin(s.cuadros / 8) * 0.12;
    ctx.beginPath();
    ctx.arc(s.poder.x, s.poder.y, 14 * lat, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(184,243,91,.25)";
    ctx.fill();
    ctx.strokeStyle = "#B8F35B";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.font = `${16 * lat}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(PODERES[s.poder.tipo].icono, s.poder.x, s.poder.y + 1);
  }

  // Jugadores.
  for (const j of s.jugadores) {
    const local = j.equipo === "local";
    const color = local ? colores.local : colores.visita;
    const congelado = j.congelado > s.cuadros;
    if (j.turbo) {
      // Rastro del turbo.
      ctx.beginPath();
      ctx.arc(j.x - j.vx * 3, j.y - j.vy * 3, j.r * 0.8, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255,255,255,.18)";
      ctx.fill();
    }
    ctx.beginPath();
    ctx.arc(j.x, j.y, j.r, 0, Math.PI * 2);
    ctx.fillStyle = congelado ? "#bae6fd" : color;
    ctx.fill();
    ctx.lineWidth = j.pateando ? 4 : 2;
    ctx.strokeStyle = j.pateando ? "#ffffff" : claro(color) ? "#111827" : "rgba(0,0,0,.6)";
    ctx.stroke();
    const img = local ? imgsActuales.a : imgsActuales.b;
    if (img) {
      const t = j.r * 1.15;
      try {
        ctx.drawImage(img, j.x - t / 2, j.y - t / 2, t, t);
      } catch {
        /* sin escudo */
      }
    }
    if (j.poder) {
      ctx.font = "13px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(PODERES[j.poder.tipo].icono, j.x + j.r * 0.8, j.y - j.r * 0.8);
    }
    if (congelado) {
      ctx.font = "13px system-ui, sans-serif";
      ctx.fillText("🧊", j.x - j.r * 0.8, j.y - j.r * 0.8);
    }
    if (j.humano || j.remoto) {
      // Anillo de la patada cargada.
      if (j.carga > 0) {
        ctx.beginPath();
        ctx.arc(j.x, j.y, j.r + 6, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * j.carga) / CARGA_MAX);
        ctx.strokeStyle = j.carga >= CARGA_MAX * 0.8 ? "#f97316" : "#B8F35B";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
    }
    if (j.humano) {
      // Flechita y barra de energía: solo en el jugador que manejás.
      ctx.beginPath();
      ctx.moveTo(j.x, j.y - j.r - 8);
      ctx.lineTo(j.x - 6, j.y - j.r - 17);
      ctx.lineTo(j.x + 6, j.y - j.r - 17);
      ctx.closePath();
      ctx.fillStyle = "#B8F35B";
      ctx.fill();
      const bw = 30;
      ctx.fillStyle = "rgba(0,0,0,.45)";
      ctx.fillRect(j.x - bw / 2, j.y + j.r + 7, bw, 4);
      ctx.fillStyle = j.energia > 30 ? "#38bdf8" : "#f87171";
      ctx.fillRect(j.x - bw / 2, j.y + j.r + 7, (bw * j.energia) / ENERGIA_MAX, 4);
    }
  }
  // Estela y pelota.
  fx.estela.forEach((p, k) => {
    ctx.beginPath();
    ctx.arc(p.x, p.y, s.pelota.r * ((k + 1) / fx.estela.length) * 0.9, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(255,255,255,${0.05 + (0.3 * (k + 1)) / fx.estela.length})`;
    ctx.fill();
  });
  const b = s.pelota;
  ctx.beginPath();
  ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#111827";
  ctx.stroke();
  // Papel picado.
  for (const p of fx.papelitos) {
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x, p.y, 4, 6);
  }
}

export function Equipo({ nombre, escudo, color, derecha = false }: { nombre: string; escudo?: string; color: string; derecha?: boolean }) {
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-2 ${derecha ? "flex-row-reverse text-right" : ""}`}>
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-white/40" style={{ background: color }}>
        {escudo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={escudo} alt="" width={22} height={22} className="h-[22px] w-[22px] object-contain" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
        )}
      </span>
      <span className="truncate text-sm font-semibold">{nombre}</span>
    </div>
  );
}

/** Joystick y botón de patear para pantallas táctiles. */
export function Controles({ tactil }: { tactil: React.MutableRefObject<Entrada> }) {
  const zona = useRef<HTMLDivElement>(null);
  const [perilla, setPerilla] = useState({ x: 0, y: 0 });
  const dedo = useRef<number | null>(null);
  const RADIO = 48;

  function mover(e: React.PointerEvent) {
    const r = zona.current?.getBoundingClientRect();
    if (!r) return;
    let dx = e.clientX - (r.left + r.width / 2);
    let dy = e.clientY - (r.top + r.height / 2);
    const l = Math.hypot(dx, dy);
    if (l > RADIO) {
      dx = (dx / l) * RADIO;
      dy = (dy / l) * RADIO;
    }
    setPerilla({ x: dx, y: dy });
    // Analógico: más lejos del centro, más rápido (a partir de la mitad, a fondo).
    const fuerza = l < 6 ? 0 : Math.min(1, l / (RADIO * 0.5));
    const n = Math.hypot(dx, dy) || 1;
    tactil.current = { ...tactil.current, x: (dx / n) * fuerza, y: (dy / n) * fuerza };
  }
  function soltar() {
    dedo.current = null;
    setPerilla({ x: 0, y: 0 });
    tactil.current = { ...tactil.current, x: 0, y: 0 };
  }

  return (
    <div className="flex select-none items-center justify-between gap-4 px-2 py-1">
      <div
        ref={zona}
        className="relative h-32 w-32 touch-none rounded-full border-2 border-line bg-card"
        onPointerDown={(e) => {
          dedo.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          mover(e);
        }}
        onPointerMove={(e) => dedo.current === e.pointerId && mover(e)}
        onPointerUp={soltar}
        onPointerCancel={soltar}
        aria-label="Joystick"
      >
        <span className="absolute left-1/2 top-1/2 h-14 w-14 rounded-full bg-acc/80" style={{ transform: `translate(calc(-50% + ${perilla.x}px), calc(-50% + ${perilla.y}px))` }} />
      </div>
      <div className="flex items-end gap-3">
        <button
          type="button"
          className="h-16 w-16 touch-none rounded-full border-2 border-sky-400 bg-sky-400/20 text-xs font-bold text-sky-200 active:scale-95"
          onPointerDown={(e) => {
            e.preventDefault();
            tactil.current = { ...tactil.current, turbo: true };
          }}
          onPointerUp={() => (tactil.current = { ...tactil.current, turbo: false })}
          onPointerCancel={() => (tactil.current = { ...tactil.current, turbo: false })}
          onPointerLeave={() => (tactil.current = { ...tactil.current, turbo: false })}
        >
          TURBO
        </button>
        <button
          type="button"
          className="h-24 w-24 touch-none rounded-full bg-acc font-display text-lg font-bold text-bg active:scale-95"
          onPointerDown={(e) => {
            e.preventDefault();
            tactil.current = { ...tactil.current, patear: true };
          }}
          onPointerUp={() => (tactil.current = { ...tactil.current, patear: false })}
          onPointerCancel={() => (tactil.current = { ...tactil.current, patear: false })}
          onPointerLeave={() => (tactil.current = { ...tactil.current, patear: false })}
        >
          PATEAR
        </button>
      </div>
    </div>
  );
}

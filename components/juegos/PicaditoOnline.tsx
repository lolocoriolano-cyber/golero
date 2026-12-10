"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  COLORES,
  Controles,
  Equipo,
  OpcionesPartido,
  avanzarEfectos,
  dibujarCancha,
  efectosVacios,
  lanzarPapelitos,
  leerEntrada,
  usarImagen,
  useTeclado,
  type Efectos,
} from "@/components/juegos/Picadito";
import type { ClubElegible } from "@/lib/picadito/datos";
import { BORDE, PODERES, TAMANOS, nuevoPartido, opcionesValidas, paso, quedan, type Entrada, type Estado, type Evento, type Opciones, type PoderTipo } from "@/lib/picadito/motor";
import {
  accionCrearSala,
  accionEmpezarOnline,
  accionLatido,
  accionOferta,
  accionRespuesta,
  accionResultadoOnline,
  accionSalasAbiertas,
  accionSalir,
  accionServidoresIce,
  accionUnirse,
  accionVerSala,
} from "@/lib/picadito/salasAcciones";
import type { SalaAbierta, VistaSala } from "@/lib/picadito/salas";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Huella corta de una oferta: la respuesta la lleva para saber a qué oferta contesta. */
function huella(texto: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
/** Lugares pares: local (izquierda). Impares: visita (derecha). */
const equipoDeLugar = (lugar: number): "local" | "visita" => (lugar % 2 === 0 ? "local" : "visita");

/** Espera a que el navegador junte sus direcciones (o 4 segundos). */
function juntarDirecciones(pc: RTCPeerConnection): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((res) => {
    const listo = () => {
      if (pc.iceGatheringState === "complete") {
        pc.removeEventListener("icegatheringstatechange", listo);
        res();
      }
    };
    pc.addEventListener("icegatheringstatechange", listo);
    setTimeout(res, 4000);
  });
}

type Perfil = { club: ClubElegible | null; color: string };
type Arranque = { op: Opciones; personas: number[]; porEquipo: 1 | 2 };
type Mensaje =
  | { t: "perfil"; club: ClubElegible | null; color: string }
  | { t: "perfiles"; p: Record<number, Perfil> }
  | { t: "opciones"; op: Opciones }
  | ({ t: "empezar" } & Arranque)
  | { t: "ev"; ev: Evento }
  | { t: "i"; x: number; y: number; p: 0 | 1; u: 0 | 1 }
  | { t: "s"; d: Foto };

/** Lo que manda el anfitrión 30 veces por segundo. */
type Foto = {
  c: number;
  f: number;
  o: 0 | 1;
  g: [number, number];
  b: [number, number, number, number];
  pw: [number, number, PoderTipo] | 0;
  j: Array<[number, number, number, number, number, 0 | 1, PoderTipo | "", 0 | 1, 0 | 1]>;
};

const r1 = (x: number) => Math.round(x * 10) / 10;

function foto(s: Estado): Foto {
  return {
    c: s.cuadros,
    f: s.festejo,
    o: s.oro ? 1 : 0,
    g: [s.goles.local, s.goles.visita],
    b: [r1(s.pelota.x), r1(s.pelota.y), r1(s.pelota.vx), r1(s.pelota.vy)],
    pw: s.poder ? [r1(s.poder.x), r1(s.poder.y), s.poder.tipo] : 0,
    j: s.jugadores.map((j) => [r1(j.x), r1(j.y), r1(j.r), j.carga, Math.round(j.energia), j.turbo ? 1 : 0, j.poder?.tipo ?? "", j.congelado > s.cuadros ? 1 : 0, j.pateando ? 1 : 0]),
  };
}

/** Arma un estado para dibujar desde una foto (los invitados no simulan). */
function aplicarFoto(s: Estado, a: Foto, b: Foto | null, t: number) {
  const mezcla = (x: number, y: number) => (b ? x + (y - x) * t : x);
  const u = b ?? a;
  s.cuadros = u.c;
  s.festejo = u.f;
  s.oro = u.o === 1;
  s.goles = { local: u.g[0], visita: u.g[1] };
  s.pelota.x = mezcla(a.b[0], b?.b[0] ?? 0);
  s.pelota.y = mezcla(a.b[1], b?.b[1] ?? 0);
  s.pelota.vx = u.b[2];
  s.pelota.vy = u.b[3];
  s.poder = u.pw ? { x: u.pw[0], y: u.pw[1], tipo: u.pw[2] } : null;
  s.jugadores.forEach((j, k) => {
    const x = a.j[k];
    const y = b?.j[k];
    if (!x) return;
    const ult = y ?? x;
    j.x = mezcla(x[0], y?.[0] ?? 0);
    j.y = mezcla(x[1], y?.[1] ?? 0);
    j.r = ult[2];
    j.carga = ult[3];
    j.energia = ult[4];
    j.turbo = ult[5] === 1;
    j.poder = ult[6] ? { tipo: ult[6], hasta: Infinity } : null;
    j.congelado = ult[7] === 1 ? s.cuadros + 1 : 0;
    j.pateando = ult[8] === 1;
  });
}

// ---------------------------------------------------------------------------
// Red: el anfitrión se conecta con cada invitado por separado.
// ---------------------------------------------------------------------------

type EstadoEnlace = "conectando" | "conectado" | "fallo";
/** Cuánto se espera a que conecte un enlace antes de rehacerlo. */
const LIMITE_MS = 25000;

type Enlace = {
  pc: RTCPeerConnection;
  control: RTCDataChannel | null;
  rapido: RTCDataChannel | null;
  estado: EstadoEnlace;
  huella: string | null;
  respondido: boolean;
  desde: number;
};

function abrirCanales(enlace: Enlace, alMensaje: (m: Mensaje) => void, alCambio: () => void) {
  const escuchar = (canal: RTCDataChannel) => {
    canal.onmessage = (e) => {
      try {
        alMensaje(JSON.parse(e.data as string) as Mensaje);
      } catch {
        /* mensaje roto */
      }
    };
    canal.onopen = () => {
      if (enlace.control?.readyState === "open") {
        enlace.estado = "conectado";
        alCambio();
      }
    };
    canal.onclose = () => {
      enlace.estado = "fallo";
      alCambio();
    };
  };
  if (enlace.control) escuchar(enlace.control);
  if (enlace.rapido) escuchar(enlace.rapido);
  return escuchar;
}

/**
 * La red de la sala. El anfitrión mantiene un enlace por invitado (hasta 3) y
 * los rehace si se cortan; el invitado mantiene uno solo, con el anfitrión.
 * Golero solo guarda las ofertas y respuestas: el partido viaja directo entre
 * los navegadores (o por el puente TURN si la red de alguno no deja).
 */
function useRed(codigo: string, soyHost: boolean, alMensaje: (lugar: number, m: Mensaje) => void) {
  const [sala, setSala] = useState<VistaSala | null>(null);
  const [estados, setEstados] = useState<Record<number, EstadoEnlace>>({});
  const [cerrada, setCerrada] = useState(false);
  const enlaces = useRef(new Map<number, Enlace>());
  const alMensajeRef = useRef(alMensaje);
  alMensajeRef.current = alMensaje;

  const refrescar = useCallback(() => {
    const e: Record<number, EstadoEnlace> = {};
    for (const [lugar, en] of enlaces.current) e[lugar] = en.estado;
    setEstados(e);
  }, []);

  useEffect(() => {
    let vivo = true;
    let servidores: RTCIceServer[] = [{ urls: "stun:stun.l.google.com:19302" }];
    const cerrarEnlace = (lugar: number) => {
      enlaces.current.get(lugar)?.pc.close();
      enlaces.current.delete(lugar);
    };

    // Anfitrión: arma un enlace nuevo para un lugar y publica su oferta.
    async function enlazar(lugar: number) {
      cerrarEnlace(lugar);
      const pc = new RTCPeerConnection({ iceServers: servidores });
      const en: Enlace = {
        pc,
        control: pc.createDataChannel("control"),
        rapido: pc.createDataChannel("rapido", { ordered: false, maxRetransmits: 0 }),
        estado: "conectando",
        huella: null,
        respondido: false,
        desde: Date.now(),
      };
      enlaces.current.set(lugar, en);
      abrirCanales(en, (m) => alMensajeRef.current(lugar, m), refrescar);
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") {
          en.estado = "fallo";
          refrescar();
        }
      };
      refrescar();
      await pc.setLocalDescription(await pc.createOffer());
      await juntarDirecciones(pc);
      if (!vivo || enlaces.current.get(lugar) !== en || !pc.localDescription) return;
      en.huella = huella(pc.localDescription.sdp);
      await accionOferta(codigo, lugar, pc.localDescription.sdp);
    }

    // Invitado: contesta la oferta de su lugar.
    let ultimaOferta: string | null = null;
    async function contestar(oferta: string) {
      cerrarEnlace(0);
      ultimaOferta = oferta;
      const pc = new RTCPeerConnection({ iceServers: servidores });
      const en: Enlace = { pc, control: null, rapido: null, estado: "conectando", huella: huella(oferta), respondido: true, desde: Date.now() };
      enlaces.current.set(0, en);
      const escuchar = abrirCanales(en, (m) => alMensajeRef.current(0, m), refrescar);
      pc.ondatachannel = (e) => {
        if (e.channel.label === "control") en.control = e.channel;
        else en.rapido = e.channel;
        escuchar(e.channel);
      };
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") {
          en.estado = "fallo";
          refrescar();
        }
      };
      refrescar();
      await pc.setRemoteDescription({ type: "offer", sdp: oferta });
      await pc.setLocalDescription(await pc.createAnswer());
      await juntarDirecciones(pc);
      if (vivo && enlaces.current.get(0) === en && pc.localDescription) await accionRespuesta(codigo, `${huella(oferta)}\n${pc.localDescription.sdp}`);
    }

    async function vuelta() {
      servidores = await accionServidoresIce().catch(() => servidores);
      while (vivo) {
        const r = await accionVerSala(codigo).catch(() => null);
        if (!vivo) return;
        if (r && r.ok) {
          setSala(r.sala);
          if (r.sala.estado === "cerrada") {
            setCerrada(true);
            return;
          }
          if (soyHost) {
            const presentes = new Set(r.sala.jugadores.filter((j) => j.lugar !== 0).map((j) => j.lugar));
            // Se fueron: se cierra su enlace.
            for (const lugar of [...enlaces.current.keys()]) if (!presentes.has(lugar)) cerrarEnlace(lugar);
            for (const lugar of presentes) {
              const en = enlaces.current.get(lugar);
              const vencido = en && en.estado !== "conectado" && Date.now() - en.desde > LIMITE_MS;
              if (!en || en.estado === "fallo" || vencido) {
                enlazar(lugar).catch(() => undefined);
                continue;
              }
              // ¿Llegó la respuesta a esta oferta?
              const resp = r.sala.respuestas.find((x) => x.lugar === lugar)?.respuesta;
              if (en.huella && !en.respondido && resp?.startsWith(`${en.huella}\n`)) {
                en.respondido = true;
                en.pc.setRemoteDescription({ type: "answer", sdp: resp.slice(en.huella.length + 1) }).catch(() => {
                  en.estado = "fallo";
                  refrescar();
                });
              }
            }
            refrescar();
          } else {
            const of = r.sala.oferta;
            const en = enlaces.current.get(0);
            // Oferta nueva (primera vez o el anfitrión rehizo el enlace): se contesta.
            if (of && of !== ultimaOferta) contestar(of).catch(() => undefined);
            else if (en && en.estado === "fallo") ultimaOferta = null;
          }
        } else if (r && !r.ok) {
          setCerrada(true);
          return;
        }
        await esperar(1200);
      }
    }
    vuelta();
    const latir = setInterval(() => accionLatido(codigo), 60000);
    return () => {
      vivo = false;
      clearInterval(latir);
      for (const lugar of [...enlaces.current.keys()]) cerrarEnlace(lugar);
    };
  }, [codigo, soyHost, refrescar]);

  /** Manda a todos (anfitrión) o al anfitrión (invitado). */
  const enviar = useCallback((m: Mensaje, rapido = false) => {
    const texto = JSON.stringify(m);
    for (const en of enlaces.current.values()) {
      const canal = rapido && en.rapido?.readyState === "open" ? en.rapido : en.control;
      if (canal?.readyState === "open") canal.send(texto);
    }
  }, []);

  return { sala, estados, cerrada, enviar };
}

// ---------------------------------------------------------------------------
// Pantallas
// ---------------------------------------------------------------------------

export function PicaditoOnline({ clubes, salaInicial }: { clubes: ClubElegible[]; salaInicial: string | null }) {
  const [sala, setSala] = useState<{ codigo: string; soyHost: boolean; miLugar: number } | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  const entrar = useCallback(async (codigo: string) => {
    setOcupado(true);
    setError("");
    const c = codigo.trim().toUpperCase();
    const r = await accionUnirse(c);
    if (!r.ok) {
      setError(r.error);
      setOcupado(false);
      return;
    }
    const v = await accionVerSala(c);
    setOcupado(false);
    if (v.ok) {
      setSala({ codigo: c, soyHost: v.sala.soyHost, miLugar: v.sala.miLugar });
      window.history.replaceState(null, "", `/minijuegos/picadito/online?sala=${c}`);
    } else setError(v.error);
  }, []);

  useEffect(() => {
    if (salaInicial) entrar(salaInicial);
  }, [salaInicial, entrar]);

  async function crear(publica: boolean, capacidad: 2 | 4) {
    setOcupado(true);
    setError("");
    const r = await accionCrearSala(publica, capacidad);
    setOcupado(false);
    if (!r.ok) return setError(r.error);
    setSala({ codigo: r.codigo, soyHost: true, miLugar: 0 });
    window.history.replaceState(null, "", `/minijuegos/picadito/online?sala=${r.codigo}`);
  }

  if (sala) {
    return (
      <Sala
        key={sala.codigo}
        codigo={sala.codigo}
        soyHost={sala.soyHost}
        miLugar={sala.miLugar}
        clubes={clubes}
        onSalir={() => {
          accionSalir(sala.codigo);
          setSala(null);
          window.history.replaceState(null, "", "/minijuegos/picadito/online");
        }}
      />
    );
  }
  return <Lobby onCrear={crear} onEntrar={entrar} ocupado={ocupado} error={error} />;
}

function Lobby({ onCrear, onEntrar, ocupado, error }: { onCrear: (publica: boolean, capacidad: 2 | 4) => void; onEntrar: (c: string) => void; ocupado: boolean; error: string }) {
  const [codigo, setCodigo] = useState("");
  const [capacidad, setCapacidad] = useState<2 | 4>(2);
  const [salas, setSalas] = useState<SalaAbierta[] | null>(null);
  useEffect(() => {
    let vivo = true;
    const cargar = () => accionSalasAbiertas().then((s) => vivo && setSalas(s)).catch(() => undefined);
    cargar();
    const id = setInterval(cargar, 5000);
    return () => {
      vivo = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Modo de la sala">
        {([2, 4] as const).map((n) => (
          <button key={n} type="button" onClick={() => setCapacidad(n)} aria-pressed={capacidad === n} className={`h-12 rounded-[10px] border font-semibold ${capacidad === n ? "border-acc bg-acc text-bg" : "border-line bg-card hover:border-acc"}`}>
            {n === 2 ? "1 contra 1" : "2 contra 2"}
          </button>
        ))}
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={ocupado} onClick={() => onCrear(true, capacidad)} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">Crear sala pública</button>
        <button type="button" disabled={ocupado} onClick={() => onCrear(false, capacidad)} className="h-12 rounded-[10px] border border-acc px-4 font-semibold text-acc disabled:opacity-60">Crear sala privada (con link)</button>
      </div>
      {capacidad === 4 && <p className="text-xs text-mut">En 2 contra 2 entran hasta 4 personas. Si falta alguien, ese lugar lo juega la computadora.</p>}
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          onEntrar(codigo);
        }}
      >
        <input value={codigo} onChange={(e) => setCodigo(e.target.value.toUpperCase().slice(0, 6))} placeholder="Código de sala" aria-label="Código de sala" className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3 font-mono uppercase tracking-widest" />
        <button type="submit" disabled={ocupado || codigo.length !== 6} className="h-11 rounded-[10px] border border-line px-4 font-semibold hover:text-acc disabled:opacity-60">Entrar</button>
      </form>
      {error && <p role="alert" className="text-sm text-[color:var(--live,#FF8A7A)]">{error}</p>}

      <section className="flex flex-col gap-2">
        <h2 className="font-display text-lg font-bold">Salas abiertas</h2>
        {salas === null ? (
          <p className="text-sm text-mut">Buscando salas…</p>
        ) : salas.length === 0 ? (
          <p className="text-sm text-mut">No hay salas abiertas ahora. Creá una y esperá a que alguien entre, o pasale el link a tus amigos.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {salas.map((s) => (
              <li key={s.codigo} className="flex items-center gap-3 rounded-[10px] border border-line bg-card px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">@{s.host} · {s.capacidad === 4 ? "2 contra 2" : "1 contra 1"}</span>
                  <span className="block text-xs text-mut">Sala {s.codigo} · {s.ocupados}/{s.capacidad} jugadores · {s.hace < 1 ? "recién creada" : `hace ${s.hace} min`}</span>
                </span>
                <button type="button" disabled={ocupado} onClick={() => onEntrar(s.codigo)} className="h-10 rounded-[8px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60">Jugar</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-mut">
        Gana el primero que llega a 5 o el que va ganando a los 3 minutos. Cada jugador del equipo que gana se lleva 3 fichas (hasta 5 victorias por día) y 3 puntos para el ranking; empatar da 1 punto. Cuenta si los navegadores informan el mismo resultado.
      </p>
    </div>
  );
}

const COLOR_HOST = COLORES[1].id;
const COLOR_VISITA = COLORES[0].id;

function Sala({ codigo, soyHost, miLugar: lugarInicial, clubes, onSalir }: { codigo: string; soyHost: boolean; miLugar: number; clubes: ClubElegible[]; onSalir: () => void }) {
  const [perfiles, setPerfiles] = useState<Record<number, Perfil>>({});
  const [mio, setMio] = useState<Perfil>({ club: null, color: soyHost ? COLOR_HOST : COLOR_VISITA });
  const [opciones, setOpciones] = useState<Opciones>({ tamano: "chica", poderes: true });
  const [jugando, setJugando] = useState<(Arranque & { n: number }) | null>(null);
  const [copiado, setCopiado] = useState(false);
  const mensajes = useRef<(lugar: number, m: Mensaje) => void>(() => undefined);
  const perfilesRef = useRef(perfiles);
  perfilesRef.current = perfiles;
  const enviarRef = useRef<(m: Mensaje, rapido?: boolean) => void>(() => undefined);

  const { sala, estados, cerrada, enviar } = useRed(codigo, soyHost, (lugar, m) => {
    if (soyHost && m.t === "perfil") {
      const p = { ...perfilesRef.current, [lugar]: { club: m.club, color: m.color } };
      perfilesRef.current = p;
      setPerfiles(p);
      enviarRef.current({ t: "perfiles", p });
    } else if (!soyHost && m.t === "perfiles") setPerfiles(m.p);
    else if (!soyHost && m.t === "opciones") setOpciones(opcionesValidas(m.op, 1));
    else if (!soyHost && m.t === "empezar") {
      setOpciones(opcionesValidas(m.op, m.porEquipo));
      setJugando((j) => ({ op: m.op, personas: m.personas, porEquipo: m.porEquipo, n: (j?.n ?? 0) + 1 }));
    }
    mensajes.current(lugar, m);
  });
  enviarRef.current = enviar;

  const miLugar = sala?.miLugar ?? lugarInicial;
  const capacidad = sala?.capacidad ?? 2;
  const porEquipo: 1 | 2 = capacidad === 4 ? 2 : 1;
  const conectados = Object.entries(estados)
    .filter(([, e]) => e === "conectado")
    .map(([l]) => Number(l));
  const yoConectado = soyHost || estados[0] === "conectado";

  // Mi perfil: el anfitrión lo guarda y lo reparte; el invitado se lo manda al anfitrión.
  useEffect(() => {
    if (soyHost) {
      const p = { ...perfilesRef.current, 0: mio };
      perfilesRef.current = p;
      setPerfiles(p);
      enviar({ t: "perfiles", p });
    } else if (yoConectado) enviar({ t: "perfil", club: mio.club, color: mio.color });
  }, [mio, soyHost, yoConectado, enviar]);
  // Cuando se conecta alguien nuevo (o cambian las opciones), el anfitrión manda lo que hay.
  const claveConectados = conectados.join(",");
  useEffect(() => {
    if (!soyHost) return;
    enviar({ t: "perfiles", p: perfilesRef.current });
    enviar({ t: "opciones", op: opciones });
  }, [claveConectados, opciones, soyHost, enviar]);

  // Capitanes: el anfitrión (izquierda) y el lugar 1 (derecha) eligen club y color.
  const perfilLocal = perfiles[0] ?? null;
  const perfilVisita = perfiles[1] ?? perfiles[3] ?? null;
  const colorLocal = perfilLocal?.color ?? COLOR_HOST;
  const colorVisita0 = perfilVisita?.color ?? COLOR_VISITA;
  const colores = { local: colorLocal, visita: colorVisita0 === colorLocal ? (colorLocal === "#facc15" ? "#e11d48" : "#facc15") : colorVisita0 };
  const hayLugar1 = !!sala?.jugadores.some((j) => j.lugar === 1);
  const soyCapitan = miLugar === 0 || miLugar === 1 || (miLugar === 3 && !hayLugar1);

  const link = typeof window !== "undefined" ? `${window.location.origin}/minijuegos/picadito/online?sala=${codigo}` : "";
  const empezar = () => {
    const a: Arranque = { op: opciones, personas: [0, ...conectados], porEquipo };
    accionEmpezarOnline(codigo);
    enviar({ t: "empezar", ...a });
    setJugando((j) => ({ ...a, n: (j?.n ?? 0) + 1 }));
  };

  if (jugando && (soyHost ? conectados.length > 0 : yoConectado)) {
    return (
      <PartidoOnline
        key={jugando.n}
        codigo={codigo}
        soyHost={soyHost}
        miLugar={miLugar}
        arranque={jugando}
        colores={colores}
        local={perfilLocal}
        visita={perfilVisita}
        enviar={enviar}
        suscribir={(f) => (mensajes.current = f)}
        onRevancha={soyHost ? empezar : undefined}
        onVolver={() => setJugando(null)}
      />
    );
  }

  const nombreDe = (lugar: number) => sala?.jugadores.find((j) => j.lugar === lugar)?.nombre ?? null;
  const lugaresEquipo = (eq: "local" | "visita") => (capacidad === 4 ? (eq === "local" ? [0, 2] : [1, 3]) : eq === "local" ? [0] : [1]);
  const estadoDe = (lugar: number) => (lugar === 0 ? "conectado" : soyHost ? estados[lugar] : lugar === miLugar ? estados[0] : undefined);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
        <p className="text-sm">
          Sala <strong className="font-mono tracking-widest">{codigo}</strong> · {porEquipo === 2 ? "2 contra 2" : "1 contra 1"}
        </p>
        <button type="button" onClick={() => navigator.clipboard?.writeText(link).then(() => setCopiado(true))} className="h-9 rounded-[8px] border border-line px-3 text-sm hover:text-acc">
          {copiado ? "¡Link copiado!" : "Copiar link para invitar"}
        </button>
      </div>

      {cerrada && <p className="text-sm text-[color:var(--live,#FF8A7A)]">La sala se cerró.</p>}
      <p className="text-sm" aria-live="polite">
        {soyHost
          ? conectados.length === 0
            ? "Esperando que entren jugadores… Pasales el link o el código."
            : `Conectados: ${conectados.length} de ${capacidad - 1}. ${capacidad === 4 && conectados.length < 3 ? "Podés empezar: los lugares vacíos los juega la computadora." : "Cuando estén listos, empezá el partido."}`
          : estados[0] === "conectado"
            ? "Conectado. Esperando que el anfitrión empiece el partido."
            : estados[0] === "fallo"
              ? "No se pudo conectar todavía; se reintenta solo. Si sigue, prueben con wifi."
              : "Conectando con el anfitrión…"}
      </p>

      <div className="grid grid-cols-2 gap-2">
        {(["local", "visita"] as const).map((eq) => {
          const perfil = eq === "local" ? perfilLocal : perfilVisita;
          return (
            <div key={eq} className="rounded-[12px] border border-line bg-card p-3">
              <p className="mb-2 text-xs text-mut">{eq === "local" ? "Equipo izquierda" : "Equipo derecha"}</p>
              <Equipo nombre={perfil?.club?.nombre ?? "Sin club"} escudo={perfil?.club?.escudo} color={eq === "local" ? colores.local : colores.visita} />
              <ul className="mt-2 flex flex-col gap-1 text-sm">
                {lugaresEquipo(eq).map((l) => {
                  const n = nombreDe(l);
                  const est = estadoDe(l);
                  return (
                    <li key={l} className="flex items-center gap-2">
                      <span className={`h-2 w-2 shrink-0 rounded-full ${!n ? "bg-line" : est === "conectado" ? "bg-acc" : est === "fallo" ? "bg-red-400" : "bg-yellow-300"}`} aria-hidden />
                      <span className={`truncate ${l === miLugar ? "font-semibold text-acc" : n ? "" : "text-mut"}`}>{n ? `@${n}${l === miLugar ? " (vos)" : ""}` : "🤖 Computadora"}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>

      {soyCapitan ? <ElegirPerfil clubes={clubes} perfil={mio} onCambiar={setMio} /> : <p className="text-sm text-mut">El club y la camiseta de tu equipo los elige tu compañero.</p>}

      <section className="flex flex-col gap-2 rounded-[12px] border border-line p-3">
        <h2 className="font-semibold">Cancha y poderes {soyHost ? "" : "(los elige el anfitrión)"}</h2>
        <OpcionesPartido tamano={opciones.tamano} poderes={opciones.poderes} onTamano={(t) => setOpciones((o) => ({ ...o, tamano: t }))} onPoderes={(p) => setOpciones((o) => ({ ...o, poderes: p }))} deshabilitado={!soyHost} />
      </section>

      {soyHost && (
        <button type="button" disabled={conectados.length === 0} onClick={empezar} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-50">
          ¡Empezar partido!
        </button>
      )}
      <button type="button" onClick={onSalir} className="self-start text-sm text-mut hover:text-acc">Salir de la sala</button>
    </div>
  );
}

function ElegirPerfil({ clubes, perfil, onCambiar }: { clubes: ClubElegible[]; perfil: Perfil; onCambiar: (p: Perfil) => void }) {
  const [busqueda, setBusqueda] = useState("");
  const filtrados = useMemo(() => {
    const n = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
    const q = n(busqueda.trim());
    return (q ? clubes.filter((c) => n(c.nombre).includes(q)) : clubes).slice(0, 12);
  }, [busqueda, clubes]);
  return (
    <section className="flex flex-col gap-2 rounded-[12px] border border-line p-3">
      <h2 className="font-semibold">Club y camiseta de tu equipo</h2>
      <input type="search" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscá tu club" aria-label="Buscar club" className="h-10 rounded-[10px] border border-line bg-bg px-3" />
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
        {filtrados.map((c) => (
          <button key={c.id} type="button" onClick={() => onCambiar({ ...perfil, club: c })} aria-pressed={perfil.club?.id === c.id} className={`flex flex-col items-center gap-1 rounded-[10px] border px-1 py-2 ${perfil.club?.id === c.id ? "border-acc bg-acc/10" : "border-line bg-card hover:border-acc"}`}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={c.escudo} alt="" width={28} height={28} loading="lazy" className="h-7 w-7 object-contain" onError={(e) => (e.currentTarget.style.visibility = "hidden")} />
            <span className="line-clamp-2 text-[10px] leading-tight">{c.nombre}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {COLORES.map((c) => (
          <button key={c.id} type="button" onClick={() => onCambiar({ ...perfil, color: c.id })} aria-pressed={perfil.color === c.id} aria-label={c.nombre} title={c.nombre} className={`h-10 w-10 rounded-full border-4 ${perfil.color === c.id ? "border-acc" : "border-line"}`} style={{ background: c.id }} />
        ))}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Partido online
// ---------------------------------------------------------------------------

function PartidoOnline({
  codigo,
  soyHost,
  miLugar,
  arranque,
  colores,
  local,
  visita,
  enviar,
  suscribir,
  onRevancha,
  onVolver,
}: {
  codigo: string;
  soyHost: boolean;
  miLugar: number;
  arranque: Arranque;
  colores: { local: string; visita: string };
  local: Perfil | null;
  visita: Perfil | null;
  enviar: (m: Mensaje, rapido?: boolean) => void;
  suscribir: (f: (lugar: number, m: Mensaje) => void) => void;
  onRevancha?: () => void;
  onVolver: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const estado = useRef<Estado>(nuevoPartido(arranque.porEquipo, "normal", true, arranque.op, arranque.personas));
  const tactil = useRef<Entrada>({ x: 0, y: 0, patear: false });
  const teclas = useTeclado();
  const remotas = useRef<Record<number, Entrada>>({});
  const fotos = useRef<Array<{ t: number; d: Foto }>>([]);
  const efectos = useRef<Efectos>(efectosVacios());
  const miEquipo = equipoDeLugar(miLugar);
  const [marcador, setMarcador] = useState({ local: 0, visita: 0, quedan: 180, oro: false });
  const [cartel, setCartel] = useState<string | null>(`¡Arranca! Jugás para el equipo de la ${miEquipo === "local" ? "izquierda" : "derecha"}`);
  const [aviso, setAviso] = useState<string | null>(null);
  const [fin, setFin] = useState<{ favor: number; contra: number; texto: string | null } | null>(null);
  const [esTactil, setEsTactil] = useState(false);
  const escudoA = usarImagen(local?.club?.escudo);
  const escudoB = usarImagen(visita?.club?.escudo);
  const imgs = useRef({ a: escudoA, b: escudoB });
  imgs.current = { a: escudoA, b: escudoB };
  const terminado = useRef(false);

  // Cada uno ve marcado su propio jugador.
  const marcarMio = useCallback(() => {
    for (const j of estado.current.jugadores) j.humano = j.lugar === miLugar;
  }, [miLugar]);

  const alEvento = useCallback(
    (ev: Evento) => {
      const s = estado.current;
      if (ev.tipo === "gol") {
        const mio = ev.equipo === miEquipo;
        setCartel(mio ? "¡GOOOL!" : "Gol del rival");
        efectos.current.temblor = 22;
        if (mio) lanzarPapelitos(efectos.current, ev.equipo === "local" ? colores.local : colores.visita, ev.equipo === "local" ? s.campo.ancho : 0, s.campo.alto / 2);
        setTimeout(() => setCartel(null), 1900);
      }
      if (ev.tipo === "oro") setCartel("¡Gol de oro! El próximo gol gana");
      if (ev.tipo === "poder") {
        const pd = PODERES[ev.poder];
        const quien = ev.lugar === miLugar ? "¡Agarraste" : ev.equipo === miEquipo ? "Tu equipo agarró" : "El rival agarró";
        setAviso(`${pd.icono} ${quien} ${pd.nombre}!`);
        setTimeout(() => setAviso(null), 1800);
      }
      if (ev.tipo === "fin" && !terminado.current) {
        terminado.current = true;
        const g = estado.current.goles;
        const favor = miEquipo === "local" ? g.local : g.visita;
        const contra = miEquipo === "local" ? g.visita : g.local;
        setFin({ favor, contra, texto: null });
        // Se informa el resultado; si los demás todavía no lo mandaron, se reintenta unas veces.
        const informar = async (intento: number) => {
          const r = await accionResultadoOnline(codigo, favor, contra).catch(() => null);
          if (!r) return;
          if (r.ok && !r.anotado && intento < 6) {
            setFin((f) => (f ? { ...f, texto: "Esperando el resultado de los demás…" } : f));
            setTimeout(() => informar(intento + 1), 2500);
            return;
          }
          const gane = favor > contra;
          const texto = !r.ok
            ? r.error
            : !r.anotado
              ? "Los demás no confirmaron el resultado: este partido no suma."
              : gane
                ? r.fichas > 0
                  ? `¡Ganaste ${r.fichas} fichas y 3 puntos para el ranking!`
                  : r.yaAnotado
                    ? "¡Ganaste 3 fichas (hasta 5 victorias por día) y 3 puntos para el ranking!"
                    : "Sumaste 3 puntos. Ya ganaste 5 partidos online hoy: este no da fichas."
                : r.puntos > 0
                  ? `Sumaste ${r.puntos} punto al ranking.`
                  : "Partido anotado en el ranking.";
          setFin((f) => (f ? { ...f, texto } : f));
        };
        informar(0);
      }
    },
    [codigo, colores, miEquipo, miLugar],
  );

  // Mensajes de la red.
  useEffect(() => {
    suscribir((lugar, m) => {
      if (m.t === "i" && soyHost) remotas.current[lugar] = { x: m.x, y: m.y, patear: m.p === 1, turbo: m.u === 1 };
      if (m.t === "s" && !soyHost) {
        fotos.current.push({ t: performance.now(), d: m.d });
        if (fotos.current.length > 6) fotos.current.shift();
      }
      if (m.t === "ev" && !soyHost) alEvento(m.ev);
    });
  }, [suscribir, soyHost, alEvento]);

  useEffect(() => {
    setEsTactil(window.matchMedia?.("(pointer: coarse)").matches ?? false);
    marcarMio();
    const t = setTimeout(() => setCartel(null), 1800);
    return () => clearTimeout(t);
  }, [marcarMio]);

  // Bucle: el anfitrión simula y manda fotos; los invitados mandan lo que aprietan y dibujan.
  useEffect(() => {
    let raf = 0;
    let previo = performance.now();
    let acumulado = 0;
    let cuadro = 0;
    const DT = 1000 / 60;
    const bucle = (ahora: number) => {
      raf = requestAnimationFrame(bucle);
      const dt = Math.min(250, ahora - previo);
      previo = ahora;
      const s = estado.current;
      if (soyHost) {
        if (!terminado.current) {
          acumulado += dt;
          while (acumulado >= DT) {
            acumulado -= DT;
            cuadro++;
            for (const ev of paso(s, leerEntrada(teclas.current, tactil.current), Math.random, remotas.current)) {
              enviar({ t: "ev", ev });
              alEvento(ev);
            }
            if (cuadro % 2 === 0) enviar({ t: "s", d: foto(s) }, true);
            avanzarEfectos(efectos.current, s);
          }
        }
      } else {
        const e = leerEntrada(teclas.current, tactil.current);
        enviar({ t: "i", x: Math.round(e.x * 100) / 100, y: Math.round(e.y * 100) / 100, p: e.patear ? 1 : 0, u: e.turbo ? 1 : 0 }, true);
        // Dibuja un poquito en el pasado, mezclando las dos últimas fotos: se ve suave.
        const f = fotos.current;
        if (f.length > 0) {
          const objetivo = ahora - 60;
          let a = f[0];
          let b: (typeof f)[number] | null = null;
          for (let k = 0; k < f.length - 1; k++) {
            if (f[k].t <= objetivo && f[k + 1].t >= objetivo) {
              a = f[k];
              b = f[k + 1];
              break;
            }
            a = f[k + 1];
          }
          const t = b ? (objetivo - a.t) / Math.max(1, b.t - a.t) : 0;
          aplicarFoto(s, a.d, b?.d ?? null, Math.max(0, Math.min(1, t)));
          marcarMio();
        }
        avanzarEfectos(efectos.current, s);
      }
      setMarcador((m) => {
        const q = quedan(s);
        return m.local === s.goles.local && m.visita === s.goles.visita && m.quedan === q && m.oro === s.oro ? m : { local: s.goles.local, visita: s.goles.visita, quedan: q, oro: s.oro };
      });
      dibujarCancha(canvas.current, s, colores, imgs.current, efectos.current);
    };
    raf = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const mm = Math.floor(marcador.quedan / 60);
  const ss = String(marcador.quedan % 60).padStart(2, "0");
  const campo = TAMANOS[arranque.op.tamano] ?? TAMANOS.chica;
  const gane = fin && fin.favor > fin.contra;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
        <Equipo nombre={local?.club?.nombre ?? "Izquierda"} escudo={local?.club?.escudo} color={colores.local} />
        <div className="text-center">
          <p className="font-display text-2xl font-bold tabular-nums">{marcador.local} - {marcador.visita}</p>
          <p className={`text-xs tabular-nums ${marcador.oro ? "font-semibold text-acc" : "text-mut"}`}>{marcador.oro ? "Gol de oro" : `${mm}:${ss}`}</p>
        </div>
        <Equipo nombre={visita?.club?.nombre ?? "Derecha"} escudo={visita?.club?.escudo} color={colores.visita} derecha />
      </div>
      <div className="relative w-full overflow-hidden rounded-[12px] border border-line bg-[#14532d]" style={{ aspectRatio: `${campo.ancho + 2 * BORDE} / ${campo.alto + 2 * BORDE}` }}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" aria-label="Cancha del partido online" role="img" />
        {cartel && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <p className="rounded-[12px] bg-black/60 px-4 py-2 text-center font-display text-2xl font-bold text-white sm:text-4xl">{cartel}</p>
          </div>
        )}
        {aviso && (
          <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center">
            <p className="rounded-full bg-black/70 px-3 py-1 text-sm font-semibold text-white">{aviso}</p>
          </div>
        )}
      </div>
      {esTactil && <Controles tactil={tactil} />}
      <p className="text-xs text-mut">
        Jugás para el equipo de la {miEquipo === "local" ? "izquierda (atacás hacia la derecha)" : "derecha (atacás hacia la izquierda)"}; tu jugador tiene la flechita verde. Espacio: patear · Shift: turbo.
      </p>

      {fin && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-sm rounded-[18px] border-2 bg-card p-5 text-center shadow-2xl ${gane ? "border-acc" : "border-line"}`}>
            <p className="text-5xl" aria-hidden>{gane ? "🏆" : fin.favor === fin.contra ? "🤝" : "😞"}</p>
            <h2 className="mt-1 font-display text-2xl font-bold">{gane ? "¡Ganaron!" : fin.favor === fin.contra ? "Empate" : "Perdieron"}</h2>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">{fin.favor} - {fin.contra}</p>
            {fin.texto && <p className="mt-2 text-sm text-mut">{fin.texto}</p>}
            <div className="mt-4 flex flex-col gap-2">
              {onRevancha ? (
                <button type="button" onClick={onRevancha} className="h-11 rounded-[10px] bg-acc px-4 font-semibold text-bg">Revancha</button>
              ) : (
                <p className="text-sm text-mut">Si el anfitrión pide revancha, empieza sola.</p>
              )}
              <button type="button" onClick={onVolver} className="h-11 rounded-[10px] border border-line px-4 text-sm hover:text-acc">Volver a la sala</button>
              <Link href="/minijuegos/picadito/ranking" className="text-sm text-acc">Ver el ranking</Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

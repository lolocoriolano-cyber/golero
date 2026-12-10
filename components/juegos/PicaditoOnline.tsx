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
import type { SalaAbierta } from "@/lib/picadito/salas";

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Huella corta de una oferta: la respuesta la lleva para saber a qué oferta contesta. */
function huella(texto: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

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
type Mensaje =
  | { t: "perfil"; club: ClubElegible | null; color: string }
  | { t: "empezar"; op: Opciones }
  | { t: "opciones"; op: Opciones }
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

/** Arma un estado para dibujar desde una foto (el invitado no simula). */
function aplicarFoto(s: Estado, a: Foto, b: Foto | null, t: number) {
  const mezcla = (x: number, y: number) => (b ? x + (y - x) * t : x);
  s.cuadros = b ? b.c : a.c;
  s.festejo = (b ?? a).f;
  s.oro = (b ?? a).o === 1;
  s.goles = { local: (b ?? a).g[0], visita: (b ?? a).g[1] };
  s.pelota.x = mezcla(a.b[0], b?.b[0] ?? 0);
  s.pelota.y = mezcla(a.b[1], b?.b[1] ?? 0);
  s.pelota.vx = (b ?? a).b[2];
  s.pelota.vy = (b ?? a).b[3];
  const pw = (b ?? a).pw;
  s.poder = pw ? { x: pw[0], y: pw[1], tipo: pw[2] } : null;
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
// Conexión
// ---------------------------------------------------------------------------

type EstadoConexion = "esperando-rival" | "conectando" | "conectado" | "fallo";

/** Cuánto se espera a que conecte, desde que están los dos. */
const LIMITE_MS = 25000;

/**
 * Conecta los dos navegadores. El anfitrión publica su oferta y espera la
 * respuesta; el invitado lee la oferta y publica su respuesta. Golero solo
 * guarda esos dos textos: el partido viaja directo entre los dos (o por el
 * puente TURN, si la red de alguno no deja la conexión directa).
 * Si falla, se reintenta solo un par de veces.
 */
function useConexion(codigo: string, soyHost: boolean, alMensaje: (m: Mensaje) => void) {
  const [estado, setEstado] = useState<EstadoConexion>(soyHost ? "esperando-rival" : "conectando");
  const [detalle, setDetalle] = useState<string | null>(null);
  const [rival, setRival] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const control = useRef<RTCDataChannel | null>(null);
  const rapido = useRef<RTCDataChannel | null>(null);
  const ultimaOferta = useRef<string | null>(null);
  const alMensajeRef = useRef(alMensaje);
  alMensajeRef.current = alMensaje;

  useEffect(() => {
    let vivo = true;
    let conexion: RTCPeerConnection | null = null;
    let limite: ReturnType<typeof setTimeout> | null = null;
    let reintento: ReturnType<typeof setTimeout> | null = null;
    let conecto = false;

    const fallar = (motivo: string) => {
      if (!vivo || conecto) return;
      setEstado("fallo");
      setDetalle(intento < 2 ? `${motivo} Reintentando…` : motivo);
      // Hasta 2 reintentos solos.
      if (intento < 2) reintento = setTimeout(() => vivo && setIntento((n) => n + 1), 2500);
    };
    const arrancarLimite = () => {
      if (limite) return;
      limite = setTimeout(() => {
        if (!conexion || conexion.connectionState === "connected") return;
        const tipos = conexion.localDescription?.sdp.match(/typ (host|srflx|relay)/g) ?? [];
        const hayPuente = tipos.some((t) => t.endsWith("relay"));
        fallar(hayPuente ? "La conexión no se completó." : "La red de alguno de los dos no permite la conexión directa.");
      }, LIMITE_MS);
    };

    const escuchar = (canal: RTCDataChannel) => {
      canal.onmessage = (e) => {
        try {
          alMensajeRef.current(JSON.parse(e.data as string) as Mensaje);
        } catch {
          /* mensaje roto */
        }
      };
      canal.onopen = () => {
        if (control.current?.readyState === "open") {
          conecto = true;
          setEstado("conectado");
          setDetalle(null);
        }
      };
      canal.onclose = () => {
        if (!vivo) return;
        conecto = false;
        fallar("Se cortó la conexión con tu rival.");
      };
    };

    async function arrancar() {
      const servidores = await accionServidoresIce().catch(() => [{ urls: "stun:stun.l.google.com:19302" }] as RTCIceServer[]);
      if (!vivo) return;
      conexion = new RTCPeerConnection({ iceServers: servidores });
      const pc = conexion;
      pc.onconnectionstatechange = () => {
        if (pc.connectionState === "failed") fallar("La red de alguno de los dos no permite la conexión.");
      };

      if (soyHost) {
        control.current = pc.createDataChannel("control");
        rapido.current = pc.createDataChannel("rapido", { ordered: false, maxRetransmits: 0 });
        escuchar(control.current);
        escuchar(rapido.current);
        await pc.setLocalDescription(await pc.createOffer());
        await juntarDirecciones(pc);
        if (!vivo || !pc.localDescription) return;
        await accionOferta(codigo, pc.localDescription.sdp);
        // Espera la respuesta del invitado.
        while (vivo) {
          const r = await accionVerSala(codigo);
          if (r.ok) {
            setRival(r.sala.invitado);
            if (r.sala.estado === "cerrada") return fallar("La sala se cerró.");
            if (r.sala.invitado) {
              setEstado((e) => (e === "esperando-rival" ? "conectando" : e));
              arrancarLimite();
            }
            // Solo sirve una respuesta a esta oferta (no a una de un intento anterior).
            const prefijo = `${huella(pc.localDescription.sdp)}\n`;
            if (r.sala.respuesta?.startsWith(prefijo)) {
              await pc.setRemoteDescription({ type: "answer", sdp: r.sala.respuesta.slice(prefijo.length) });
              return;
            }
          }
          await esperar(1200);
        }
        return;
      }

      // Invitado: espera una oferta nueva (no la de un intento anterior).
      pc.ondatachannel = (e) => {
        if (e.channel.label === "control") control.current = e.channel;
        else rapido.current = e.channel;
        escuchar(e.channel);
      };
      while (vivo) {
        const r = await accionVerSala(codigo);
        if (r.ok) {
          setRival(r.sala.host);
          if (r.sala.estado === "cerrada") return fallar("La sala se cerró.");
          if (r.sala.oferta && r.sala.oferta !== ultimaOferta.current) {
            ultimaOferta.current = r.sala.oferta;
            arrancarLimite();
            await pc.setRemoteDescription({ type: "offer", sdp: r.sala.oferta });
            await pc.setLocalDescription(await pc.createAnswer());
            await juntarDirecciones(pc);
            if (vivo && pc.localDescription) await accionRespuesta(codigo, `${huella(r.sala.oferta)}\n${pc.localDescription.sdp}`);
            break;
          }
        } else if (!r.ok) return fallar(r.error);
        await esperar(1200);
      }
      // Si el anfitrión reintenta (publica otra oferta), el invitado también.
      while (vivo && !conecto) {
        await esperar(2000);
        const r = await accionVerSala(codigo);
        if (r.ok && r.sala.oferta && r.sala.oferta !== ultimaOferta.current) {
          // Se vuelve a arrancar y se contesta esta oferta nueva.
          ultimaOferta.current = null;
          if (vivo) setIntento((n) => n + 1);
          return;
        }
      }
    }

    setEstado(soyHost && intento === 0 ? "esperando-rival" : "conectando");
    arrancar().catch((e) => fallar(e instanceof Error ? e.message : "No se pudo conectar."));
    const latir = setInterval(() => accionLatido(codigo), 60000);
    return () => {
      vivo = false;
      if (limite) clearTimeout(limite);
      if (reintento) clearTimeout(reintento);
      clearInterval(latir);
      conexion?.close();
    };
  }, [codigo, soyHost, intento]);

  const enviar = useCallback((m: Mensaje, rapidoSiPuede = false) => {
    const canal = rapidoSiPuede && rapido.current?.readyState === "open" ? rapido.current : control.current;
    if (canal?.readyState === "open") canal.send(JSON.stringify(m));
  }, []);

  const reintentar = useCallback(() => setIntento((i) => i + 1), []);

  return { estado, detalle, rival, enviar, reintentar };
}

// ---------------------------------------------------------------------------
// Pantallas
// ---------------------------------------------------------------------------

export function PicaditoOnline({ clubes, salaInicial }: { clubes: ClubElegible[]; salaInicial: string | null }) {
  const [sala, setSala] = useState<{ codigo: string; soyHost: boolean } | null>(null);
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
      setSala({ codigo: c, soyHost: v.sala.soyHost });
      window.history.replaceState(null, "", `/minijuegos/picadito/online?sala=${c}`);
    } else setError(v.error);
  }, []);

  useEffect(() => {
    if (salaInicial) entrar(salaInicial);
  }, [salaInicial, entrar]);

  async function crear(publica: boolean) {
    setOcupado(true);
    setError("");
    const r = await accionCrearSala(publica);
    setOcupado(false);
    if (!r.ok) return setError(r.error);
    setSala({ codigo: r.codigo, soyHost: true });
    window.history.replaceState(null, "", `/minijuegos/picadito/online?sala=${r.codigo}`);
  }

  if (sala) {
    return (
      <Sala
        key={sala.codigo}
        codigo={sala.codigo}
        soyHost={sala.soyHost}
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

function Lobby({ onCrear, onEntrar, ocupado, error }: { onCrear: (publica: boolean) => void; onEntrar: (c: string) => void; ocupado: boolean; error: string }) {
  const [codigo, setCodigo] = useState("");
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
      <div className="grid gap-2 sm:grid-cols-2">
        <button type="button" disabled={ocupado} onClick={() => onCrear(true)} className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60">Crear sala pública</button>
        <button type="button" disabled={ocupado} onClick={() => onCrear(false)} className="h-12 rounded-[10px] border border-acc px-4 font-semibold text-acc disabled:opacity-60">Crear sala privada (con link)</button>
      </div>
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
          <p className="text-sm text-mut">No hay salas abiertas ahora. Creá una y esperá a que alguien entre, o pasale el link a un amigo.</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {salas.map((s) => (
              <li key={s.codigo} className="flex items-center gap-3 rounded-[10px] border border-line bg-card px-3 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">@{s.host}</span>
                  <span className="block text-xs text-mut">Sala {s.codigo} · {s.hace < 1 ? "recién creada" : `hace ${s.hace} min`}</span>
                </span>
                <button type="button" disabled={ocupado} onClick={() => onEntrar(s.codigo)} className="h-10 rounded-[8px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60">Jugar</button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <p className="text-xs text-mut">
        Los partidos online son 1 contra 1, con las mismas reglas: gana el primero que llega a 5 o el que va ganando a los 3 minutos. El que gana se lleva 3 fichas (hasta 5 victorias por día) y 3 puntos para el ranking; empatar da 1 punto. Cuenta si los dos navegadores informan el mismo resultado. La conexión es directa entre los dos jugadores: en algunas redes muy cerradas puede no funcionar.
      </p>
    </div>
  );
}

function Sala({ codigo, soyHost, clubes, onSalir }: { codigo: string; soyHost: boolean; clubes: ClubElegible[]; onSalir: () => void }) {
  const [mio, setMio] = useState<Perfil>({ club: null, color: soyHost ? COLORES[1].id : COLORES[0].id });
  const [suyo, setSuyo] = useState<Perfil | null>(null);
  const [jugando, setJugando] = useState(0);
  const [opciones, setOpciones] = useState<Opciones>({ tamano: "chica", poderes: true });
  const [copiado, setCopiado] = useState(false);
  const mensajes = useRef<(m: Mensaje) => void>(() => undefined);

  const { estado, detalle, rival, enviar, reintentar } = useConexion(codigo, soyHost, (m) => {
    if (m.t === "perfil") setSuyo({ club: m.club, color: m.color });
    else if (m.t === "opciones" && !soyHost) setOpciones(opcionesValidas(m.op, 1));
    else if (m.t === "empezar") {
      if (!soyHost) setOpciones(opcionesValidas(m.op, 1));
      setJugando((n) => n + 1);
    }
    mensajes.current(m);
  });

  // Cada vez que cambia mi perfil (o se conecta), se lo mando al rival.
  useEffect(() => {
    if (estado === "conectado") enviar({ t: "perfil", club: mio.club, color: mio.color });
  }, [estado, mio, enviar]);
  // Las opciones de la cancha las define el anfitrión.
  useEffect(() => {
    if (estado === "conectado" && soyHost) enviar({ t: "opciones", op: opciones });
  }, [estado, opciones, soyHost, enviar]);

  // Si los dos eligieron el mismo color, el invitado cambia el suyo.
  const colorInvitado = !soyHost ? mio.color : suyo?.color ?? COLORES[0].id;
  const colorHost = soyHost ? mio.color : suyo?.color ?? COLORES[1].id;
  const colores = { local: colorHost, visita: colorInvitado === colorHost ? (colorHost === "#facc15" ? "#e11d48" : "#facc15") : colorInvitado };
  const perfilHost = soyHost ? mio : suyo;
  const perfilInvitado = soyHost ? suyo : mio;

  const link = typeof window !== "undefined" ? `${window.location.origin}/minijuegos/picadito/online?sala=${codigo}` : "";

  if (jugando > 0 && estado === "conectado") {
    return (
      <PartidoOnline
        key={jugando}
        codigo={codigo}
        soyHost={soyHost}
        colores={colores}
        opciones={opciones}
        host={perfilHost}
        invitado={perfilInvitado}
        enviar={enviar}
        suscribir={(f) => (mensajes.current = f)}
        onRevancha={() => {
          if (soyHost) {
            accionEmpezarOnline(codigo);
            enviar({ t: "empezar", op: opciones });
            setJugando((n) => n + 1);
          }
        }}
        onVolver={() => setJugando(0)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
        <p className="text-sm">
          Sala <strong className="font-mono tracking-widest">{codigo}</strong>
        </p>
        {soyHost && (
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(link).then(() => setCopiado(true));
            }}
            className="h-9 rounded-[8px] border border-line px-3 text-sm hover:text-acc"
          >
            {copiado ? "¡Link copiado!" : "Copiar link para invitar"}
          </button>
        )}
      </div>

      <p className="text-sm" aria-live="polite">
        {estado === "esperando-rival" && "Esperando a que entre un rival… Pasale el link o el código a un amigo."}
        {estado === "conectando" && `Conectando con ${rival ? `@${rival}` : "tu rival"}…`}
        {estado === "conectado" && `Conectado con ${rival ? `@${rival}` : "tu rival"}. ${soyHost ? "Cuando estén listos, empezá el partido." : "Esperando que el anfitrión empiece el partido."}`}
        {estado === "fallo" && `${detalle ?? "No se pudo conectar."} Si sigue sin conectar, prueben los dos con wifi (los datos móviles a veces no lo permiten).`}
      </p>
      {estado === "fallo" && (
        <button type="button" onClick={reintentar} className="h-11 self-start rounded-[10px] border border-line px-4 text-sm font-semibold hover:text-acc">Reintentar</button>
      )}

      <div className="grid grid-cols-2 gap-2">
        <Tarjeta titulo="Anfitrión (izquierda)" perfil={perfilHost} color={colores.local} />
        <Tarjeta titulo="Invitado (derecha)" perfil={perfilInvitado} color={colores.visita} />
      </div>

      <ElegirPerfil clubes={clubes} perfil={mio} onCambiar={setMio} />

      <section className="flex flex-col gap-2 rounded-[12px] border border-line p-3">
        <h2 className="font-semibold">Cancha y poderes {soyHost ? "" : "(los elige el anfitrión)"}</h2>
        <OpcionesPartido
          tamano={opciones.tamano}
          poderes={opciones.poderes}
          onTamano={(t) => setOpciones((o) => ({ ...o, tamano: t }))}
          onPoderes={(p) => setOpciones((o) => ({ ...o, poderes: p }))}
          deshabilitado={!soyHost}
        />
      </section>

      {soyHost && (
        <button
          type="button"
          disabled={estado !== "conectado"}
          onClick={() => {
            accionEmpezarOnline(codigo);
            enviar({ t: "empezar", op: opciones });
            setJugando((n) => n + 1);
          }}
          className="h-12 rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-50"
        >
          ¡Empezar partido!
        </button>
      )}
      <button type="button" onClick={onSalir} className="self-start text-sm text-mut hover:text-acc">Salir de la sala</button>
    </div>
  );
}

function Tarjeta({ titulo, perfil, color }: { titulo: string; perfil: Perfil | null; color: string }) {
  return (
    <div className="rounded-[12px] border border-line bg-card p-3">
      <p className="text-xs text-mut">{titulo}</p>
      {perfil ? <Equipo nombre={perfil.club?.nombre ?? "Sin club"} escudo={perfil.club?.escudo} color={color} /> : <p className="text-sm text-mut">Esperando…</p>}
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
      <h2 className="font-semibold">Tu club y tu camiseta</h2>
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
  colores,
  opciones,
  host,
  invitado,
  enviar,
  suscribir,
  onRevancha,
  onVolver,
}: {
  codigo: string;
  soyHost: boolean;
  colores: { local: string; visita: string };
  opciones: Opciones;
  host: Perfil | null;
  invitado: Perfil | null;
  enviar: (m: Mensaje, rapido?: boolean) => void;
  suscribir: (f: (m: Mensaje) => void) => void;
  onRevancha: () => void;
  onVolver: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const estado = useRef<Estado>(nuevoPartido(1, "normal", true, opciones));
  const tactil = useRef<Entrada>({ x: 0, y: 0, patear: false });
  const teclas = useTeclado();
  const remota = useRef<Entrada>({ x: 0, y: 0, patear: false });
  const fotos = useRef<Array<{ t: number; d: Foto }>>([]);
  const efectos = useRef<Efectos>(efectosVacios());
  const [marcador, setMarcador] = useState({ local: 0, visita: 0, quedan: 180, oro: false });
  const [cartel, setCartel] = useState<string | null>(soyHost ? "¡Arranca el partido!" : "¡Arranca! Sos el de la derecha");
  const [aviso, setAviso] = useState<string | null>(null);
  const [fin, setFin] = useState<{ favor: number; contra: number; texto: string | null } | null>(null);
  const [esTactil, setEsTactil] = useState(false);
  const escudoA = usarImagen(host?.club?.escudo);
  const escudoB = usarImagen(invitado?.club?.escudo);
  const imgs = useRef({ a: escudoA, b: escudoB });
  imgs.current = { a: escudoA, b: escudoB };
  const terminado = useRef(false);

  // Desde el lado de quien mira: el anfitrión es «local», el invitado «visita».
  const miEquipo = soyHost ? "local" : "visita";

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
        setAviso(`${pd.icono} ${ev.equipo === miEquipo ? "¡Agarraste" : "El rival agarró"} ${pd.nombre}!`);
        setTimeout(() => setAviso(null), 1800);
      }
      if (ev.tipo === "fin" && !terminado.current) {
        terminado.current = true;
        const g = estado.current.goles;
        const favor = soyHost ? g.local : g.visita;
        const contra = soyHost ? g.visita : g.local;
        setFin({ favor, contra, texto: null });
        // Se informa el resultado; si el del rival todavía no llegó, se reintenta unas veces.
        const informar = async (intento: number) => {
          const r = await accionResultadoOnline(codigo, favor, contra).catch(() => null);
          if (!r) return;
          if (r.ok && !r.anotado && intento < 6) {
            setFin((f) => (f ? { ...f, texto: "Esperando el resultado de tu rival…" } : f));
            setTimeout(() => informar(intento + 1), 2500);
            return;
          }
          const gane = favor > contra;
          const texto = !r.ok
            ? r.error
            : !r.anotado
              ? "Tu rival no confirmó el resultado: este partido no suma."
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
    [codigo, colores, miEquipo, soyHost],
  );

  // Mensajes de la red.
  useEffect(() => {
    suscribir((m) => {
      if (m.t === "i" && soyHost) remota.current = { x: m.x, y: m.y, patear: m.p === 1, turbo: m.u === 1 };
      if (m.t === "s" && !soyHost) {
        fotos.current.push({ t: performance.now(), d: m.d });
        if (fotos.current.length > 6) fotos.current.shift();
      }
      if (m.t === "ev" && !soyHost) alEvento(m.ev);
    });
  }, [suscribir, soyHost, alEvento]);

  useEffect(() => {
    setEsTactil(window.matchMedia?.("(pointer: coarse)").matches ?? false);
    const t = setTimeout(() => setCartel(null), 1500);
    return () => clearTimeout(t);
  }, []);

  // Bucle: el anfitrión simula y manda fotos; el invitado manda lo que aprieta y dibuja.
  useEffect(() => {
    let raf = 0;
    let previo = performance.now();
    let acumulado = 0;
    let cuadro = 0;
    const DT = 1000 / 60;
    // Para que el invitado vea al otro jugador del lado que corresponde.
    if (!soyHost) {
      const s = estado.current;
      for (const j of s.jugadores) {
        j.humano = j.equipo === "visita";
        j.remoto = j.equipo === "local";
      }
    }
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
            for (const ev of paso(s, leerEntrada(teclas.current, tactil.current), Math.random, remota.current)) {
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
          // Los cambios de poder en el invitado quedan en el jugador correcto.
          for (const j of s.jugadores) {
            j.humano = j.equipo === "visita";
            j.remoto = j.equipo === "local";
          }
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
  const campo = TAMANOS[opciones.tamano];
  const gane = fin && fin.favor > fin.contra;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2 rounded-[12px] border border-line bg-card px-3 py-2">
        <Equipo nombre={host?.club?.nombre ?? "Anfitrión"} escudo={host?.club?.escudo} color={colores.local} />
        <div className="text-center">
          <p className="font-display text-2xl font-bold tabular-nums">{marcador.local} - {marcador.visita}</p>
          <p className={`text-xs tabular-nums ${marcador.oro ? "font-semibold text-acc" : "text-mut"}`}>{marcador.oro ? "Gol de oro" : `${mm}:${ss}`}</p>
        </div>
        <Equipo nombre={invitado?.club?.nombre ?? "Invitado"} escudo={invitado?.club?.escudo} color={colores.visita} derecha />
      </div>
      <div className="relative w-full overflow-hidden rounded-[12px] border border-line bg-[#14532d]" style={{ aspectRatio: `${campo.ancho + 2 * BORDE} / ${campo.alto + 2 * BORDE}` }}>
        <canvas ref={canvas} className="absolute inset-0 h-full w-full touch-none" aria-label="Cancha del partido online" role="img" />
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
      </div>
      {esTactil && <Controles tactil={tactil} />}
      <p className="text-xs text-mut">{soyHost ? "Sos el de la izquierda: atacás hacia la derecha." : "Sos el de la derecha: atacás hacia la izquierda."} Espacio: patear (mantené para cargar) · Shift: turbo.</p>

      {fin && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className={`w-full max-w-sm rounded-[18px] border-2 bg-card p-5 text-center shadow-2xl ${gane ? "border-acc" : "border-line"}`}>
            <p className="text-5xl" aria-hidden>{gane ? "🏆" : fin.favor === fin.contra ? "🤝" : "😞"}</p>
            <h2 className="mt-1 font-display text-2xl font-bold">{gane ? "¡Ganaste!" : fin.favor === fin.contra ? "Empate" : "Perdiste"}</h2>
            <p className="mt-1 font-display text-3xl font-bold tabular-nums">{fin.favor} - {fin.contra}</p>
            {fin.texto && <p className="mt-2 text-sm text-mut">{fin.texto}</p>}
            <div className="mt-4 flex flex-col gap-2">
              {soyHost ? (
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

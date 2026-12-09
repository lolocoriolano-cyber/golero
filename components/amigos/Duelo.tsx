"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { accionAceptarDuelo, accionCerrarDuelo, accionResponderDuelo } from "@/lib/duelos/acciones";
import type { EstadoDuelo, RespuestaVista } from "@/lib/duelos/motor";
import { rondaMs, tipoDesafio } from "@/lib/duelos/reglas";

/**
 * Pantalla del desafío en vivo. Pregunta el estado al servidor cada 1,2
 * segundos; el reloj que se ve se arma con los milisegundos que manda el
 * servidor, así no depende de la hora del dispositivo.
 */
export function Duelo({ id, inicial }: { id: number; inicial: EstadoDuelo }) {
  const [estado, setEstado] = useState<EstadoDuelo>(inicial);
  const [recibidoEn, setRecibidoEn] = useState(() => Date.now());
  const [ahora, setAhora] = useState(() => Date.now());
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const rondaVista = useRef(`${inicial.ronda}-${inicial.fase}`);
  const entrada = useRef<HTMLInputElement>(null);
  const [elegida, setElegida] = useState<string | null>(null);
  const tipo = tipoDesafio(estado.kind);
  const unidad = tipo.unidad;
  const segundosRonda = rondaMs(estado.kind) / 1000;

  const poner = useCallback((e: EstadoDuelo) => {
    setEstado(e);
    setRecibidoEn(Date.now());
  }, []);

  // Consulta periódica mientras el desafío siga vivo.
  useEffect(() => {
    if (estado.fase === "fin" && estado.estado !== "invitado") return;
    let vigente = true;
    const t = setInterval(async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const r = await fetch(`/api/duelos/${id}`, { cache: "no-store" });
        if (!r.ok) return;
        const e = (await r.json()) as EstadoDuelo;
        if (vigente) poner(e);
      } catch {
        /* sin red: se reintenta */
      }
    }, 1200);
    return () => {
      vigente = false;
      clearInterval(t);
    };
  }, [id, estado.fase, estado.estado, poner]);

  // Reloj de pantalla.
  useEffect(() => {
    const t = setInterval(() => setAhora(Date.now()), 200);
    return () => clearInterval(t);
  }, []);

  // Al empezar un escudo nuevo se limpia lo escrito y se enfoca el campo.
  useEffect(() => {
    const clave = `${estado.ronda}-${estado.fase}`;
    if (clave !== rondaVista.current) {
      rondaVista.current = clave;
      if (estado.fase === "pregunta") {
        setTexto("");
        setElegida(null);
        setError("");
        entrada.current?.focus();
      }
    }
  }, [estado.ronda, estado.fase]);

  const restante = Math.max(0, estado.msRestantes - (ahora - recibidoEn));
  const segundos = Math.ceil(restante / 1000);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    await mandar(texto);
  }

  async function mandar(respuesta: string) {
    if (enviando || estado.yaRespondi || !respuesta.trim()) return;
    setEnviando(true);
    setError("");
    const r = await accionResponderDuelo(id, respuesta);
    setEnviando(false);
    if (r.ok) poner(r.estado);
    else setError(r.error);
  }

  const marcador = (
    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 rounded-[14px] border border-line bg-card p-4">
      <div className="min-w-0">
        <p className="truncate text-xs text-mut">Vos · @{estado.yo.usuario}</p>
        <p className="font-display text-3xl font-bold tabular-nums">{estado.yo.puntos}</p>
      </div>
      <p className="text-center text-xs text-mut">
        {estado.ronda > 0 && estado.estado === "jugando" ? (
          <>
            {unidad === "escudo" ? "Escudo" : "Pregunta"}
            <br />
            <strong className="text-base font-semibold text-ink">{estado.ronda}/{estado.total}</strong>
          </>
        ) : (
          "VS"
        )}
      </p>
      <div className="min-w-0 text-right">
        <p className="truncate text-xs text-mut">@{estado.rival.usuario}</p>
        <p className="font-display text-3xl font-bold tabular-nums">{estado.rival.puntos}</p>
      </div>
    </div>
  );

  // --- Invitación ---
  if (estado.estado === "invitado") {
    return (
      <div className="flex flex-col gap-4">
        {estado.soyDesafiante ? (
          <Caja titulo={`Esperando a @${estado.rival.usuario}`}>
            <p className="text-sm text-mut">Le llegó el aviso. Quedate en esta pantalla hasta que acepte. Desafío: {tipo.nombre}. Son {estado.total} {unidad === "escudo" ? "escudos" : "preguntas"} y {segundosRonda} segundos para cada una.</p>
            <button type="button" onClick={() => accionCerrarDuelo(id).then(() => location.reload())} className="mt-4 h-11 rounded-[10px] border border-line px-4 text-sm hover:text-acc">
              Cancelar desafío
            </button>
          </Caja>
        ) : (
          <Caja titulo={`@${estado.rival.usuario} te desafía`}>
            <p className="text-sm text-mut">
              Desafío: <strong className="font-semibold text-ink">{tipo.nombre}</strong>. {tipo.resumen} Son {estado.total} {unidad === "escudo" ? "escudos" : "preguntas"} y {segundosRonda} segundos para cada una. Gana quien suma más puntos: acertar da 100 y la rapidez suma hasta 50 más.
            </p>
            <Aceptar id={id} />
          </Caja>
        )}
      </div>
    );
  }

  // --- Terminó sin jugarse ---
  if (estado.estado !== "jugando" && estado.estado !== "terminado") {
    const textos: Record<string, string> = {
      rechazado: "El desafío fue rechazado.",
      cancelado: "El desafío se canceló.",
      vencido: "El desafío venció sin que nadie lo aceptara.",
    };
    return (
      <Caja titulo="Desafío cerrado">
        <p className="text-sm text-mut">{textos[estado.estado] ?? "Este desafío ya no está disponible."}</p>
        <Link href="/amigos" className="mt-4 flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Volver a mis amigos</Link>
      </Caja>
    );
  }

  // --- Resultado final ---
  if (estado.estado === "terminado") {
    const titulo = estado.ganador === "yo" ? "¡Ganaste!" : estado.ganador === "rival" ? `Ganó @${estado.rival.usuario}` : "Empate";
    return (
      <div className="flex flex-col gap-4">
        <Caja titulo={titulo}>{marcador}</Caja>
        <Caja titulo={unidad === "escudo" ? "Los escudos" : "Las preguntas"}>
          <ol className="flex flex-col text-left">
            {estado.rondas?.map((r) => (
              <li key={r.n} className="flex items-center gap-3 border-b border-line py-2 text-sm last:border-0">
                {r.escudo && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={r.escudo} alt="" width={32} height={32} className="h-8 w-8 shrink-0 object-contain" />
                )}
                <span className="min-w-0 flex-1">
                  {r.enunciado && <span className="block truncate text-xs text-mut">{r.enunciado}</span>}
                  <span className="block truncate font-medium">{r.respuesta}</span>
                  <span className="block truncate text-xs text-mut">
                    Vos: {describir(r.mia)} · @{estado.rival.usuario}: {describir(r.rival)}
                  </span>
                </span>
              </li>
            ))}
          </ol>
        </Caja>
        <div className="flex flex-wrap gap-2">
          <Link href="/amigos" className="flex h-11 items-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Volver a mis amigos</Link>
          <Link href={`/perfil/${estado.rival.usuario}`} className="flex h-11 items-center rounded-[10px] border border-line px-4 text-sm hover:text-acc">Perfil de @{estado.rival.usuario}</Link>
        </div>
      </div>
    );
  }

  // --- Jugando ---
  return (
    <div className="flex flex-col gap-4">
      {marcador}
      {estado.fase === "cuenta" && (
        <Caja titulo="¡Preparate!">
          <p className="font-display text-6xl font-bold tabular-nums text-acc" aria-live="polite">{segundos}</p>
          <p className="mt-2 text-sm text-mut">{unidad === "escudo" ? "Sale el primer escudo. Escribí el nombre del equipo y mandalo con Enter." : "Sale la primera pregunta. Tocá la opción que creas correcta."}</p>
        </Caja>
      )}

      {(estado.fase === "pregunta" || estado.fase === "revelacion") && (estado.escudo || estado.pregunta) && (
        <section className="rounded-[14px] border border-line bg-card p-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-mut">{estado.pregunta ? estado.pregunta.enunciado : "¿De qué equipo es?"}</span>
            <span className={`font-display text-2xl font-bold tabular-nums ${estado.fase === "pregunta" && segundos <= 5 ? "text-[color:var(--live,#FF8A7A)]" : ""}`} aria-label="Segundos restantes">
              {estado.fase === "pregunta" ? segundos : ""}
            </span>
          </div>

          {estado.escudo && (
            <div className="my-4 flex h-44 items-center justify-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={estado.escudo} alt="Escudo de un equipo" className="max-h-full max-w-[60%] object-contain" />
            </div>
          )}

          {estado.pregunta && (
            <div className="my-3 flex flex-col gap-3">
              <div className="text-xs text-mut">
                {estado.pregunta.contexto.map((c) => (
                  <p key={c}>{c}</p>
                ))}
              </div>
              {estado.pregunta.datos && (
                <dl className="grid grid-cols-7 gap-1 text-center">
                  {estado.pregunta.datos.map((d) => (
                    <div key={d.etiqueta} className="rounded-[8px] border border-line bg-bg py-1.5">
                      <dt className="text-[10px] text-mut">{d.etiqueta}</dt>
                      <dd className="text-sm font-semibold tabular-nums">{d.valor}</dd>
                    </div>
                  ))}
                </dl>
              )}
              <div className="grid gap-2">
                {estado.pregunta.opciones.map((o) => {
                  const mia = elegida === o.id;
                  const esCorrecta = estado.fase === "revelacion" && estado.revelado?.correctaId === o.id;
                  return (
                    <button
                      key={o.id}
                      type="button"
                      disabled={estado.fase !== "pregunta" || estado.yaRespondi || enviando}
                      onClick={() => {
                        setElegida(o.id);
                        mandar(o.id);
                      }}
                      className={`flex min-h-12 items-center gap-3 rounded-[10px] border px-3 py-2 text-left text-sm font-medium disabled:cursor-default ${
                        esCorrecta ? "border-acc bg-bg text-acc" : mia ? "border-acc" : "border-line"
                      }`}
                    >
                      {o.escudo && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={o.escudo}
                          alt=""
                          width={28}
                          height={28}
                          className="h-7 w-7 shrink-0 object-contain"
                          onError={(e) => (e.currentTarget.style.display = "none")}
                        />
                      )}
                      <span className="min-w-0 flex-1">{o.texto}</span>
                    </button>
                  );
                })}
              </div>
              {estado.fase === "pregunta" && (
                <p className="min-h-5 text-xs text-mut" role={error ? "alert" : "status"}>
                  {error || (estado.yaRespondi ? (estado.rivalRespondio ? "Los dos respondieron." : `Esperando a @${estado.rival.usuario}…`) : estado.rivalRespondio ? `@${estado.rival.usuario} ya respondió.` : "Una sola respuesta por pregunta: pensá bien.")}
                </p>
              )}
            </div>
          )}

          {estado.escudo && estado.fase === "pregunta" && (
            <form onSubmit={enviar} className="flex flex-col gap-2">
              <div className="flex gap-2">
                <input
                  ref={entrada}
                  value={texto}
                  onChange={(e) => setTexto(e.target.value)}
                  disabled={estado.yaRespondi}
                  autoFocus
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  maxLength={80}
                  aria-label="Nombre del equipo"
                  placeholder={estado.yaRespondi ? "Respuesta enviada" : "Nombre del equipo"}
                  className="h-12 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3 text-base disabled:opacity-60"
                />
                <button type="submit" disabled={enviando || estado.yaRespondi || !texto.trim()} className="h-12 shrink-0 rounded-[10px] bg-acc px-5 text-sm font-semibold text-bg disabled:opacity-60">
                  Enviar
                </button>
              </div>
              <p className="min-h-5 text-xs text-mut" role={error ? "alert" : "status"}>
                {error || (estado.yaRespondi ? (estado.rivalRespondio ? "Los dos respondieron." : `Esperando a @${estado.rival.usuario}…`) : estado.rivalRespondio ? `@${estado.rival.usuario} ya respondió.` : "Una sola respuesta por escudo: pensá bien.")}
              </p>
            </form>
          )}

          {estado.fase === "revelacion" && estado.revelado && (
            <div className="text-center">
              <p className="text-xs text-mut">{estado.pregunta ? "Respuesta" : "Era"}</p>
              <p className="font-display text-2xl font-bold">{estado.revelado.respuesta}</p>
              {estado.revelado.lineas.map((l) => (
                <p key={l} className="text-xs text-mut">{l}</p>
              ))}
              <div className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <Tarjeta quien="Vos" r={estado.revelado.mia} />
                <Tarjeta quien={`@${estado.rival.usuario}`} r={estado.revelado.rival} />
              </div>
              <p className="mt-3 text-xs text-mut">
                {estado.ronda >= estado.total ? "Fin del desafío…" : `Sigue ${unidad === "escudo" ? "el escudo" : "la pregunta"} ${estado.ronda + 1} en ${segundos} s`}
              </p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function describir(r: RespuestaVista | null): string {
  if (!r) return "sin respuesta";
  return r.acerto ? `acertó (+${r.puntos})` : `falló («${r.texto}»)`;
}

function Tarjeta({ quien, r }: { quien: string; r: RespuestaVista | null }) {
  return (
    <div className="rounded-[10px] border border-line bg-bg p-3">
      <p className="truncate text-xs text-mut">{quien}</p>
      {r ? (
        <>
          <p className={`font-semibold ${r.acerto ? "text-acc" : ""}`}>{r.acerto ? `+${r.puntos}` : "0"}</p>
          <p className="truncate text-xs text-mut">«{r.texto}»</p>
        </>
      ) : (
        <>
          <p className="font-semibold">0</p>
          <p className="text-xs text-mut">sin respuesta</p>
        </>
      )}
    </div>
  );
}

function Caja({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[14px] border border-line bg-card p-4 text-center">
      <h2 className="mb-3 font-display text-xl font-bold">{titulo}</h2>
      {children}
    </section>
  );
}

function Aceptar({ id }: { id: number }) {
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="mt-4 flex flex-col gap-2">
      {error && <p role="alert" className="text-sm text-mut">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={ocupado}
          onClick={async () => {
            setOcupado(true);
            const r = await accionAceptarDuelo(id);
            if (r.ok) location.reload();
            else {
              setError(r.error);
              setOcupado(false);
            }
          }}
          className="h-11 flex-1 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60"
        >
          {ocupado ? "Entrando…" : "Aceptar"}
        </button>
        <button type="button" onClick={() => accionCerrarDuelo(id).then(() => location.reload())} className="h-11 rounded-[10px] border border-line px-4 text-sm hover:text-acc">
          Rechazar
        </button>
      </div>
    </div>
  );
}

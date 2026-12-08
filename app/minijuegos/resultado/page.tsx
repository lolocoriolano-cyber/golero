import Link from "next/link";
import { redirect } from "next/navigation";
import { Comenzar, type ListasEquipos } from "@/components/juegos/Comenzar";
import { Jugar } from "@/components/juegos/Jugar";
import { Card, NoData, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { FUENTES } from "@/lib/juegos/partidos-historicos";
import {
  cerrarVencidas,
  cuantosPartidos,
  equiposDisponibles,
  puntajeDe,
  rondaAbierta,
  SEGUNDOS,
  ultimaJugada,
} from "@/lib/juegos/resultado";

export const metadata = { title: "Adiviná el resultado" };
export const dynamic = "force-dynamic";

export default async function Page() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?volverA=/minijuegos/resultado");

  // Cierra como error las jugadas a las que se les acabó el tiempo mientras
  // el jugador no estaba. Así no hace falta una tarea programada.
  await cerrarVencidas(usuario.id);

  const pregunta = await rondaAbierta(usuario.id);

  if (pregunta) {
    return (
      <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
        <PageTitle>Adiviná el resultado</PageTitle>
        <Card>
          <Jugar pregunta={pregunta} />
        </Card>
      </div>
    );
  }

  const [total, puntaje, ultima, e1, e2, e3] = await Promise.all([
    cuantosPartidos(),
    puntajeDe(usuario.id),
    ultimaJugada(usuario.id),
    equiposDisponibles(1),
    equiposDisponibles(2),
    equiposDisponibles(3),
  ]);
  const listas: ListasEquipos = { 1: e1, 2: e2, 3: e3 };
  const acierto = puntaje.jugadas > 0 ? Math.round((puntaje.aciertos / puntaje.jugadas) * 100) : null;

  return (
    <div className="mx-auto flex w-full max-w-[560px] flex-col gap-4">
      <PageTitle>Adiviná el resultado</PageTitle>

      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-mut">Tu ELO</p>
            <p className="font-display text-[40px] font-bold leading-none tabular-nums">{puntaje.elo}</p>
          </div>
          <div className="text-right text-sm text-mut">
            <p>
              <span className="font-semibold text-ink tabular-nums">{usuario.estado.fichas}</span> fichas
            </p>
            <p>
              {puntaje.jugadas} jugada{puntaje.jugadas === 1 ? "" : "s"}
              {acierto !== null && ` · ${acierto}% de aciertos`}
            </p>
          </div>
        </div>
      </Card>

      {ultima && (
        <Card title="Tu última jugada">
          <p className="text-sm text-mut">
            {ultima.competicion} · {ultima.instancia} · {ultima.anio}
          </p>
          <p className="mt-1 font-semibold">
            {ultima.equipoA} <span className="text-acc">{ultima.golesA} — {ultima.golesB}</span>{" "}
            {ultima.equipoB}
          </p>
          <p className="mt-2 text-sm">
            <span className={ultima.acerto ? "font-semibold text-acc" : "text-mut"}>
              {ultima.acerto ? "Acertaste" : ultima.porTiempo ? "Se te acabó el tiempo" : "Erraste"}
            </span>
            <span className="tabular-nums text-mut">
              {" "}
              · {ultima.eloDelta > 0 ? "+" : ""}
              {ultima.eloDelta} ELO
            </span>
          </p>
        </Card>
      )}

      <Card title="Nueva jugada">
        {total === 0 ? (
          <NoData>Todavía no hay partidos cargados para preguntar.</NoData>
        ) : (
          <Comenzar listas={listas} fichas={usuario.estado.fichas} />
        )}
      </Card>

      <Card title="Cómo se juega">
        <ul className="flex flex-col gap-2 text-sm text-mut">
          <li>Cada pregunta cuesta 1 ficha y tenés {SEGUNDOS} segundos para contestar.</li>
          <li>Hay que acertar el resultado exacto, en el orden en que aparecen los equipos.</li>
          <li>Si el partido se definió por penales, va el marcador antes de los penales.</li>
          <li>Si se te acaba el tiempo cuenta como error, así que no conviene abrir y abandonar.</li>
          <li>No te repetimos un partido que ya hayas jugado, hasta que los juegues todos.</li>
        </ul>
      </Card>

      <div className="flex gap-2">
        <Link
          href="/minijuegos/resultado/ranking"
          className="flex h-11 flex-1 items-center justify-center rounded-[10px] border border-line text-sm font-medium hover:text-acc"
        >
          Ver el ranking
        </Link>
        <Link
          href="/cuenta"
          className="flex h-11 flex-1 items-center justify-center rounded-[10px] border border-line text-sm font-medium hover:text-acc"
        >
          Mis fichas
        </Link>
      </div>

      <Card title="De dónde salen los partidos">
        <p className="mb-2 text-sm text-mut">
          Son {total} partidos históricos reales, transcritos de estas fuentes públicas. No hay ninguno
          inventado.
        </p>
        <ul className="flex flex-col gap-1 text-sm">
          {Object.entries(FUENTES).map(([clave, f]) => (
            <li key={clave}>
              <a href={f.url} target="_blank" rel="noopener noreferrer" className="text-acc hover:underline">
                {f.nombre}
              </a>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

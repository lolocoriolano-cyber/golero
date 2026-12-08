import { notFound, redirect } from "next/navigation";
import { ComenzarOpciones, JugarOpciones, Resultado } from "@/components/juegos/Opciones";
import { RankingLateral } from "@/components/juegos/RankingLateral";
import { Card, NoData, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import {
  cerrarVencidas,
  hayDatos,
  juegoOpciones,
  puntajeDe,
  rondaAbierta,
  ultimaJugada,
} from "@/lib/juegos/opciones";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ juego: string }> };

export async function generateMetadata({ params }: Props) {
  const def = juegoOpciones((await params).juego);
  return { title: def?.nombre ?? "Minijuegos" };
}

export default async function Page({ params }: Props) {
  const { juego } = await params;
  const def = juegoOpciones(juego);
  if (!def) notFound();

  const usuario = await usuarioActual();
  if (!usuario) redirect(`/ingresar?volverA=/minijuegos/${juego}`);

  await cerrarVencidas(usuario.id, juego);
  const pregunta = await rondaAbierta(usuario.id, juego);

  const columnas = (contenido: React.ReactNode) => (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="flex min-w-0 flex-col gap-4">
        <PageTitle>{def.nombre}</PageTitle>
        {contenido}
      </div>
      <div className="lg:sticky lg:top-4">
        <RankingLateral yo={usuario.id} juego={juego} rankingHref={`/minijuegos/${juego}/ranking`} />
      </div>
    </div>
  );

  if (pregunta) {
    return columnas(
      <Card>
        <JugarOpciones pregunta={pregunta} />
      </Card>,
    );
  }

  const [datos, puntaje, ultima] = await Promise.all([
    hayDatos(juego),
    puntajeDe(usuario.id, juego),
    ultimaJugada(usuario.id, juego),
  ]);
  const acierto = puntaje.jugadas > 0 ? Math.round((puntaje.aciertos / puntaje.jugadas) * 100) : null;

  return columnas(
    <>
      <Card>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-mut">Tu ELO en este juego</p>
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
          <Resultado r={ultima} />
        </Card>
      )}

      <Card title="Nueva jugada">
        {datos ? (
          <ComenzarOpciones juego={juego} fichas={usuario.estado.fichas} />
        ) : (
          <NoData>
            Todavía no hay datos para armar preguntas de este juego. Se van a habilitar solos cuando la
            sincronización traiga las tablas de posiciones.
          </NoData>
        )}
      </Card>

      <Card title="Cómo se juega">
        <ul className="flex flex-col gap-2 text-sm text-mut">
          <li>
            Cada pregunta cuesta 1 ficha y tenés {def.segundos} segundos para contestar. Acertar suma{" "}
            {def.premio} de ELO; errar o quedarte sin tiempo resta {def.castigo}.
          </li>
          {def.reglas.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      </Card>
    </>,
  );
}

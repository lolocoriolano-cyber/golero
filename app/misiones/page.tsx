import Link from "next/link";
import { Reclamar } from "@/components/misiones/Reclamar";
import { Card, PageTitle } from "@/components/ui";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { estadoDeMisiones, type MisionEstado } from "@/lib/misiones/misiones";

export const metadata = { title: "Misiones" };
export const dynamic = "force-dynamic";

function Fila({ m }: { m: MisionEstado }) {
  const pct = Math.min(100, Math.round((m.progreso / m.meta) * 100));
  return (
    <li className="flex flex-col gap-2 border-b border-line py-3 last:border-0">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold">{m.titulo}</p>
          <p className="text-xs text-mut">{m.detalle}</p>
        </div>
        <span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-xs tabular-nums">
          +{m.fichas} {m.fichas === 1 ? "ficha" : "fichas"}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg" role="img" aria-label={`${Math.min(m.progreso, m.meta)} de ${m.meta}`}>
          <div className="h-full rounded-full bg-acc" style={{ width: `${pct}%` }} />
        </div>
        <span className="w-12 shrink-0 text-right text-xs tabular-nums text-mut">
          {Math.min(m.progreso, m.meta)}/{m.meta}
        </span>
      </div>
      {m.completa && (
        <div className="flex justify-end">
          {m.reclamada ? <span className="text-xs text-acc">Reclamada ✓</span> : <Reclamar misionId={m.id} fichas={m.fichas} />}
        </div>
      )}
    </li>
  );
}

export default async function Page() {
  const yo = await usuarioActual();
  if (!yo) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
        <PageTitle>Misiones</PageTitle>
        <Card>
          <p className="mb-4 text-sm text-mut">Con una cuenta ganás fichas extra acertando preguntas y ganando desafíos.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/registro" className="flex h-11 flex-1 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Crear una cuenta</Link>
            <Link href="/ingresar?volverA=/misiones" className="flex h-11 flex-1 items-center justify-center rounded-[10px] border border-line px-4 text-sm hover:text-acc">Ya tengo cuenta</Link>
          </div>
        </Card>
      </div>
    );
  }

  const misiones = await estadoDeMisiones(yo.id);
  const dia = misiones.filter((m) => m.periodo === "dia");
  const semana = misiones.filter((m) => m.periodo === "semana");

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Misiones</PageTitle>
      <p className="text-sm text-mut">
        Acertá y ganá fichas extra. Cuando completás una misión tocás «Reclamar»; las fichas se suman a tu saldo aunque pases el máximo de 30.{" "}
        <Link href="/minijuegos" className="text-acc underline">Ir a jugar</Link>
      </p>
      <Card title="Misiones de hoy">
        <p className="mb-1 text-xs text-mut">Se renuevan a las 00:00, hora de Argentina.</p>
        <ul>{dia.map((m) => <Fila key={m.id} m={m} />)}</ul>
      </Card>
      <Card title="Misiones de la semana">
        <p className="mb-1 text-xs text-mut">Se renuevan el lunes a las 00:00, hora de Argentina.</p>
        <ul>{semana.map((m) => <Fila key={m.id} m={m} />)}</ul>
      </Card>
    </div>
  );
}

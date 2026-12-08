import Link from "next/link";
import { Card, Escudo, NoData, PageTitle } from "@/components/ui";
import { censoDeHinchas } from "@/lib/queries";

export const metadata = { title: "Censo de hinchas" };
export const revalidate = 300;

const pct = new Intl.NumberFormat("es-AR", { style: "percent", maximumFractionDigits: 1 });

export default async function Page() {
  const { filas, total, sinEquipo } = await censoDeHinchas(100);
  const conEquipo = total - sinEquipo;

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Censo de hinchas</PageTitle>
      <p className="text-sm text-mut">
        Cada persona elige su equipo al crear la cuenta en Golero. Acá se ven solo los totales: nunca quién eligió qué.
      </p>

      <Card>
        <div className="flex flex-wrap gap-6 text-sm">
          <p>
            <span className="block font-display text-3xl font-bold tabular-nums">{total}</span>
            <span className="text-mut">personas censadas</span>
          </p>
          <p>
            <span className="block font-display text-3xl font-bold tabular-nums">{filas.length}</span>
            <span className="text-mut">equipos con hinchas</span>
          </p>
          {sinEquipo > 0 && (
            <p>
              <span className="block font-display text-3xl font-bold tabular-nums">{sinEquipo}</span>
              <span className="text-mut">sin equipo</span>
            </p>
          )}
        </div>
      </Card>

      <Card title="Equipos con más hinchas">
        {filas.length === 0 ? (
          <NoData>Todavía nadie eligió equipo. Sé el primero desde tu cuenta.</NoData>
        ) : (
          <ol className="flex flex-col">
            {filas.map((f, i) => {
              const parte = conEquipo > 0 ? f.hinchas / conEquipo : 0;
              return (
                <li key={f.teamId} className="border-b border-line py-2 last:border-0">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="w-6 shrink-0 text-mut tabular-nums">{i + 1}</span>
                      <Escudo src={f.logoUrl} alt={f.name} size={18} />
                      <Link href={`/equipos/${f.teamId}`} className="truncate hover:text-acc">
                        {f.name}
                      </Link>
                    </span>
                    <span className="shrink-0 tabular-nums">
                      <span className="font-semibold">{f.hinchas}</span>
                      <span className="ml-2 text-xs text-mut">{pct.format(parte)}</span>
                    </span>
                  </div>
                  <div className="ml-8 mt-1.5 h-1.5 overflow-hidden rounded-full bg-bg">
                    <div className="h-full rounded-full bg-acc" style={{ width: `${Math.max(2, parte * 100)}%` }} />
                  </div>
                </li>
              );
            })}
          </ol>
        )}
      </Card>

      <p className="text-center text-sm text-mut">
        ¿Todavía no elegiste?{" "}
        <Link href="/cuenta" className="font-medium text-acc hover:underline">
          Elegí tu equipo
        </Link>
      </p>
    </div>
  );
}

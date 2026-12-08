import { redirect } from "next/navigation";
import { FormNombre } from "@/components/cuenta/Formularios";
import { Card, PageTitle, TZ } from "@/components/ui";
import { accionSalir } from "@/lib/cuentas/acciones";
import {
  faltaPara,
  FICHAS_POR_CICLO,
  HORAS_CICLO,
  proximaRecarga,
  TOPE_FICHAS,
} from "@/lib/cuentas/fichas";
import { usuarioActual } from "@/lib/cuentas/sesion";

export const metadata = { title: "Mi cuenta" };
export const dynamic = "force-dynamic";

const horaFmt = new Intl.DateTimeFormat("es-AR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: TZ,
});
const fechaFmt = new Intl.DateTimeFormat("es-AR", {
  day: "2-digit",
  month: "long",
  year: "numeric",
  timeZone: TZ,
});

export default async function Page() {
  const usuario = await usuarioActual();
  if (!usuario) redirect("/ingresar?volverA=/cuenta");

  const { fichas } = usuario.estado;
  const proxima = proximaRecarga(usuario.estado);
  const porcentaje = Math.round((fichas / TOPE_FICHAS) * 100);

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Mi cuenta</PageTitle>

      <Card title="Mis fichas">
        {/* En celular va apilado: lado a lado el número se partía en dos líneas. */}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
          <p className="whitespace-nowrap font-display text-[44px] font-bold leading-none tabular-nums">
            {fichas}
            <span className="ml-1 align-baseline text-base font-medium text-mut">/ {TOPE_FICHAS}</span>
          </p>
          <p className="text-sm text-mut sm:text-right">
            {proxima ? (
              <>
                +{FICHAS_POR_CICLO} en <strong className="font-semibold text-ink">{faltaPara(proxima)}</strong>
                <br />
                <span className="text-xs">
                  cerca de las {horaFmt.format(proxima)} (hora de Argentina)
                </span>
              </>
            ) : (
              <>
                Tenés el máximo.
                <br />
                <span className="text-xs">La recarga arranca cuando gastes alguna.</span>
              </>
            )}
          </p>
        </div>

        <div
          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-bg"
          role="img"
          aria-label={`${fichas} de ${TOPE_FICHAS} fichas`}
        >
          <div className="h-full rounded-full bg-acc" style={{ width: `${porcentaje}%` }} />
        </div>

        <p className="mt-3 text-xs text-mut">
          Se recargan {FICHAS_POR_CICLO} cada {HORAS_CICLO} horas. Los minijuegos todavía no están hechos:
          por ahora las fichas se juntan y no se gastan en nada.
        </p>
      </Card>

      <Card title="Mis datos">
        <dl className="mb-4 flex flex-col gap-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-mut">Correo</dt>
            <dd className="truncate">{usuario.email}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-mut">Cuenta creada</dt>
            <dd>{fechaFmt.format(usuario.createdAt)}</dd>
          </div>
        </dl>
        <FormNombre actual={usuario.displayName} />
      </Card>

      <form action={accionSalir}>
        <button
          type="submit"
          className="h-11 w-full rounded-[10px] border border-line px-4 text-sm font-medium text-mut hover:text-acc"
        >
          Cerrar sesión
        </button>
      </form>
    </div>
  );
}

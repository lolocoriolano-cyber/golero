import Link from "next/link";
import { sinContrasena } from "@/lib/cuentas/google";
import { FormBorrarCuenta, FormEquipo, FormNombre, FormUsuario } from "@/components/cuenta/Formularios";
import { ThemeToggle } from "@/components/ThemeToggle";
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
import { equiposParaElegir } from "@/lib/queries";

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

function Apariencia() {
  return (
    <Card title="Apariencia">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-mut">El sitio arranca en oscuro. Podés pasarlo a claro cuando quieras.</p>
        <ThemeToggle />
      </div>
    </Card>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ clave?: string; nueva?: string }> }) {
  const usuario = await usuarioActual();
  const { clave, nueva } = await searchParams;

  // Sin sesión no se redirige: el botón «Cuenta» está en todas las páginas y
  // acá vive el cambio de tema, que tiene que seguir al alcance de quien
  // todavía no se registró.
  if (!usuario) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
        <PageTitle>Mi cuenta</PageTitle>
        <Card>
          <p className="mb-4 text-sm text-mut">
            Con una cuenta tenés fichas para los minijuegos y entrás en los rankings.
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link
              href="/registro"
              className="flex h-11 flex-1 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg"
            >
              Crear una cuenta
            </Link>
            <Link
              href="/ingresar?volverA=/cuenta"
              className="flex h-11 flex-1 items-center justify-center rounded-[10px] border border-line px-4 text-sm font-medium hover:text-acc"
            >
              Ya tengo cuenta
            </Link>
          </div>
        </Card>
        <Apariencia />
      </div>
    );
  }

  const { fichas } = usuario.estado;
  const proxima = proximaRecarga(usuario.estado);
  const porcentaje = Math.min(100, Math.round((fichas / TOPE_FICHAS) * 100));

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Mi cuenta</PageTitle>
      {nueva === "google" && (
        <p role="status" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-acc">
          ¡Bienvenido a Golero! Tu cuenta quedó creada con Google. Si querés, elegí abajo tu usuario y tu equipo.
        </p>
      )}
      {clave === "cambiada" && (
        <p role="status" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-acc">
          Listo: tu contraseña nueva quedó guardada y se cerraron las sesiones abiertas en otros dispositivos.
        </p>
      )}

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
                {fichas > TOPE_FICHAS ? `Tenés ${fichas - TOPE_FICHAS} de más.` : "Tenés el máximo."}
                <br />
                <span className="text-xs">
                  {fichas > TOPE_FICHAS ? `Las extra no se pierden. La recarga arranca cuando bajes de ${TOPE_FICHAS}.` : "La recarga arranca cuando gastes alguna."}
                </span>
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
          Se recargan {FICHAS_POR_CICLO} cada {HORAS_CICLO} horas. Se gastan al jugar los minijuegos. ¿Querés más? Hacé las <Link href="/misiones" className="text-acc underline">misiones</Link>.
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

      <Card title="Amigos y desafíos">
        <p className="mb-4 text-sm text-mut">
          Elegí un usuario para tener perfil público, agregar amigos y desafiarlos en vivo con escudos, partidos y tablas de posiciones.
        </p>
        <FormUsuario actual={usuario.username} />
        {usuario.username && (
          <div className="mt-4 flex flex-wrap gap-2 text-sm">
            <Link href={`/perfil/${usuario.username}`} className="flex h-11 items-center rounded-[10px] border border-line px-4 hover:text-acc">
              Mi perfil
            </Link>
            <Link href="/amigos" className="flex h-11 items-center rounded-[10px] border border-line px-4 hover:text-acc">
              Mis amigos
            </Link>
          </div>
        )}
      </Card>

      <Card title="Tu equipo">
        {usuario.favoriteTeamId === null && (
          <p className="mb-3 text-sm text-acc">Todavía no elegiste equipo: sumate al censo de hinchas.</p>
        )}
        <FormEquipo grupos={await equiposParaElegir()} actual={usuario.favoriteTeamId} />
        <Link href="/censo" className="mt-3 inline-block text-sm text-mut hover:text-acc">
          Ver el censo
        </Link>
      </Card>

      <Apariencia />

      <form action={accionSalir}>
        <button
          type="submit"
          className="h-11 w-full rounded-[10px] border border-line px-4 text-sm font-medium text-mut hover:text-acc"
        >
          Cerrar sesión
        </button>
      </form>

      <details className="rounded-[14px] border border-line bg-card px-4 py-3">
        <summary className="cursor-pointer text-sm text-mut">Borrar mi cuenta</summary>
        <div className="mt-3">
          <FormBorrarCuenta sinClave={await sinContrasena(usuario.id)} />
        </div>
      </details>
    </div>
  );
}

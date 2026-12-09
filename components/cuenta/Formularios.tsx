"use client";

import { useActionState } from "react";
import Link from "next/link";
import { accionBorrarCuenta, accionEquipo, accionIngreso, accionNombre, accionNuevaClave, accionRecuperar, accionRegistro, accionUsuario, type EstadoForm } from "@/lib/cuentas/acciones";
import { USUARIO_MAX } from "@/lib/duelos/reglas";
import {
  MAX_LARGO_CLAVE,
  MAX_LARGO_CORREO,
  MAX_LARGO_NOMBRE,
  MIN_LARGO_CLAVE,
} from "@/lib/cuentas/reglas";

const inicial: EstadoForm = {};

const claseCampo =
  "h-11 w-full rounded-[10px] border border-line bg-bg px-3 text-base md:text-sm";
const claseBoton =
  "h-11 w-full rounded-[10px] bg-acc px-4 font-semibold text-bg disabled:opacity-60";

function Aviso({ estado }: { estado: EstadoForm }) {
  if (estado.error) {
    return (
      <p role="alert" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-[color:var(--live,#FF8A7A)]">
        {estado.error}
      </p>
    );
  }
  if (estado.aviso) {
    return (
      <p role="status" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-acc">
        {estado.aviso}
      </p>
    );
  }
  return null;
}

function Etiqueta({ htmlFor, children }: { htmlFor: string; children: React.ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium">
      {children}
    </label>
  );
}

export type GrupoEquipos = { competicion: string; equipos: Array<{ id: number; name: string }> };

/** Lista de equipos agrupada por competición, para el censo de hinchas. */
function SelectorEquipo({ grupos, actual, opcional = false }: { grupos: GrupoEquipos[]; actual?: number | null; opcional?: boolean }) {
  return (
    <select
      id="equipo"
      name="equipo"
      required={!opcional}
      defaultValue={actual === null || actual === undefined ? "" : String(actual)}
      className={claseCampo}
    >
      <option value="" disabled={!opcional}>
        {opcional ? "Prefiero no elegir ahora" : "Elegí tu equipo"}
      </option>
      {grupos.map((g) => (
        <optgroup key={g.competicion} label={g.competicion}>
          {g.equipos.map((e) => (
            <option key={e.id} value={e.id}>
              {e.name}
            </option>
          ))}
        </optgroup>
      ))}
      <option value="0">No soy hincha de ningún club</option>
    </select>
  );
}

export function FormEquipo({ grupos, actual }: { grupos: GrupoEquipos[]; actual: number | null }) {
  const [estado, accion, pendiente] = useActionState(accionEquipo, inicial);
  return (
    <form action={accion} className="flex flex-col gap-3">
      <Aviso estado={estado} />
      <div>
        <Etiqueta htmlFor="equipo">Tu equipo</Etiqueta>
        <SelectorEquipo grupos={grupos} actual={actual} />
        <p className="mt-1.5 text-xs text-mut">Cuenta para el censo de hinchas. Solo se muestran totales, nunca quién eligió qué.</p>
      </div>
      <button type="submit" disabled={pendiente} className="h-11 rounded-[10px] border border-line px-4 text-sm font-medium hover:text-acc disabled:opacity-60">
        {pendiente ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}

export function FormRegistro({ grupos, marca }: { grupos: GrupoEquipos[]; marca: string }) {
  const [estado, accion, pendiente] = useActionState(accionRegistro, inicial);

  return (
    <form action={accion} className="flex flex-col gap-4">
      <Aviso estado={estado} />
      <input type="hidden" name="marca" value={marca} />
      {/* Campo trampa: una persona no lo ve; un robot suele completarlo. */}
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="sitio_web">No completar</label>
        <input id="sitio_web" name="sitio_web" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <div>
        <Etiqueta htmlFor="correo">Correo</Etiqueta>
        <input
          id="correo"
          name="correo"
          type="email"
          required
          maxLength={MAX_LARGO_CORREO}
          autoComplete="email"
          defaultValue={estado.correo ?? ""}
          className={claseCampo}
        />
      </div>
      <div>
        <Etiqueta htmlFor="clave">Contraseña</Etiqueta>
        <input
          id="clave"
          name="clave"
          type="password"
          required
          minLength={MIN_LARGO_CLAVE}
          maxLength={MAX_LARGO_CLAVE}
          autoComplete="new-password"
          aria-describedby="ayuda-clave"
          className={claseCampo}
        />
        <p id="ayuda-clave" className="mt-1.5 text-xs text-mut">
          Al menos {MIN_LARGO_CLAVE} caracteres.
        </p>
      </div>
      <div>
        <Etiqueta htmlFor="repetir">Repetir la contraseña</Etiqueta>
        <input
          id="repetir"
          name="repetir"
          type="password"
          required
          minLength={MIN_LARGO_CLAVE}
          maxLength={MAX_LARGO_CLAVE}
          autoComplete="new-password"
          className={claseCampo}
        />
      </div>
      <div>
        <Etiqueta htmlFor="equipo">¿De qué equipo sos? (opcional)</Etiqueta>
        <SelectorEquipo grupos={grupos} opcional />
        <p className="mt-1.5 text-xs text-mut">
          Es para el censo de hinchas de Golero. Solo se publican los totales. Si no querés elegir ahora, podés hacerlo después en Mi cuenta.
        </p>
      </div>
      <button type="submit" disabled={pendiente} className={claseBoton}>
        {pendiente ? "Creando la cuenta…" : "Crear mi cuenta"}
      </button>
    </form>
  );
}

export function FormIngreso({ volverA }: { volverA?: string }) {
  const [estado, accion, pendiente] = useActionState(accionIngreso, inicial);

  return (
    <form action={accion} className="flex flex-col gap-4">
      <Aviso estado={estado} />
      {volverA && <input type="hidden" name="volverA" value={volverA} />}
      <div>
        <Etiqueta htmlFor="correo">Correo</Etiqueta>
        <input
          id="correo"
          name="correo"
          type="email"
          required
          maxLength={MAX_LARGO_CORREO}
          autoComplete="email"
          defaultValue={estado.correo ?? ""}
          className={claseCampo}
        />
      </div>
      <div>
        <Etiqueta htmlFor="clave">Contraseña</Etiqueta>
        <input
          id="clave"
          name="clave"
          type="password"
          required
          maxLength={MAX_LARGO_CLAVE}
          autoComplete="current-password"
          className={claseCampo}
        />
        <p className="mt-1.5 text-right text-xs">
          <Link href="/recuperar" className="text-acc hover:underline">
            ¿Olvidaste tu contraseña?
          </Link>
        </p>
      </div>
      <button type="submit" disabled={pendiente} className={claseBoton}>
        {pendiente ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}

export function FormRecuperar({ marca }: { marca: string }) {
  const [estado, accion, pendiente] = useActionState(accionRecuperar, inicial);

  // Una vez enviado, no se muestra otra vez el formulario: evita reenvíos sin querer.
  if (estado.aviso) return <Aviso estado={estado} />;

  return (
    <form action={accion} className="flex flex-col gap-4">
      <Aviso estado={estado} />
      <input type="hidden" name="marca" value={marca} />
      <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
        <label htmlFor="sitio_web">No completar</label>
        <input id="sitio_web" name="sitio_web" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
      </div>
      <div>
        <Etiqueta htmlFor="correo">Correo de tu cuenta</Etiqueta>
        <input
          id="correo"
          name="correo"
          type="email"
          required
          maxLength={MAX_LARGO_CORREO}
          autoComplete="email"
          defaultValue={estado.correo ?? ""}
          className={claseCampo}
        />
      </div>
      <button type="submit" disabled={pendiente} className={claseBoton}>
        {pendiente ? "Enviando…" : "Mandarme el enlace"}
      </button>
    </form>
  );
}

export function FormNuevaClave({ token }: { token: string }) {
  const [estado, accion, pendiente] = useActionState(accionNuevaClave, inicial);

  return (
    <form action={accion} className="flex flex-col gap-4">
      <Aviso estado={estado} />
      <input type="hidden" name="token" value={token} />
      <div>
        <Etiqueta htmlFor="clave">Contraseña nueva</Etiqueta>
        <input
          id="clave"
          name="clave"
          type="password"
          required
          minLength={MIN_LARGO_CLAVE}
          maxLength={MAX_LARGO_CLAVE}
          autoComplete="new-password"
          aria-describedby="ayuda-clave"
          className={claseCampo}
        />
        <p id="ayuda-clave" className="mt-1.5 text-xs text-mut">
          Al menos {MIN_LARGO_CLAVE} caracteres.
        </p>
      </div>
      <div>
        <Etiqueta htmlFor="repetir">Repetir la contraseña</Etiqueta>
        <input
          id="repetir"
          name="repetir"
          type="password"
          required
          minLength={MIN_LARGO_CLAVE}
          maxLength={MAX_LARGO_CLAVE}
          autoComplete="new-password"
          className={claseCampo}
        />
      </div>
      <button type="submit" disabled={pendiente} className={claseBoton}>
        {pendiente ? "Guardando…" : "Guardar y entrar"}
      </button>
    </form>
  );
}

export function FormNombre({ actual }: { actual: string | null }) {
  const [estado, accion, pendiente] = useActionState(accionNombre, inicial);

  return (
    <form action={accion} className="flex flex-col gap-3">
      <Aviso estado={estado} />
      <div>
        <Etiqueta htmlFor="nombre">Nombre para mostrar</Etiqueta>
        <input
          id="nombre"
          name="nombre"
          type="text"
          maxLength={MAX_LARGO_NOMBRE}
          defaultValue={actual ?? ""}
          placeholder="Como querés que te vean los demás"
          aria-describedby="ayuda-nombre"
          className={claseCampo}
        />
        <p id="ayuda-nombre" className="mt-1.5 text-xs text-mut">
          Opcional. Se va a usar en los rankings de los minijuegos.
        </p>
      </div>
      <button type="submit" disabled={pendiente} className="h-11 rounded-[10px] border border-line px-4 text-sm font-medium hover:text-acc disabled:opacity-60">
        {pendiente ? "Guardando…" : "Guardar"}
      </button>
    </form>
  );
}

export function FormBorrarCuenta({ sinClave = false }: { sinClave?: boolean }) {
  const [estado, accion, pendiente] = useActionState(accionBorrarCuenta, inicial);
  return (
    <form action={accion} className="flex flex-col gap-3">
      <Aviso estado={estado} />
      <p className="text-sm text-mut">
        Se borran tu correo, tu contraseña, tus fichas, tus jugadas y tus puntajes en los rankings. No se puede deshacer.
      </p>
      {!sinClave && (
        <div>
          <Etiqueta htmlFor="clave-borrar">Tu contraseña</Etiqueta>
          <input id="clave-borrar" name="clave" type="password" required autoComplete="current-password" className={claseCampo} />
        </div>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="confirmo" value="si" required className="h-4 w-4" />
        Entiendo que mi cuenta se borra para siempre.
      </label>
      <button
        type="submit"
        disabled={pendiente}
        className="h-11 rounded-[10px] border border-[color:var(--live,#FF8A7A)] px-4 text-sm font-medium text-[color:var(--live,#FF8A7A)] disabled:opacity-60"
      >
        {pendiente ? "Borrando…" : "Borrar mi cuenta"}
      </button>
    </form>
  );
}

export function FormUsuario({ actual }: { actual: string | null }) {
  const [estado, accion, pendiente] = useActionState(accionUsuario, inicial);

  return (
    <form action={accion} className="flex flex-col gap-3">
      <Aviso estado={estado} />
      <div>
        <Etiqueta htmlFor="usuario">Tu usuario</Etiqueta>
        <input
          id="usuario"
          name="usuario"
          type="text"
          maxLength={USUARIO_MAX + 1}
          defaultValue={actual ?? ""}
          placeholder="ej: juan_10"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-describedby="ayuda-usuario"
          className={claseCampo}
        />
        <p id="ayuda-usuario" className="mt-1.5 text-xs text-mut">
          Es el nombre con el que te buscan tus amigos y el de tu perfil público. Letras sin tildes, números y guion bajo.
        </p>
      </div>
      <button type="submit" disabled={pendiente} className="h-11 rounded-[10px] border border-line px-4 text-sm font-medium hover:text-acc disabled:opacity-60">
        {pendiente ? "Guardando…" : actual ? "Cambiar usuario" : "Elegir usuario"}
      </button>
    </form>
  );
}

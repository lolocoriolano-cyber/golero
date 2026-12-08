"use client";

import { useActionState } from "react";
import { accionAmigoPorNombre, type EstadoAmigos } from "@/lib/amigos/acciones";
import { USUARIO_MAX } from "@/lib/duelos/reglas";

const inicial: EstadoAmigos = {};

export function FormAmigo() {
  const [estado, accion, pendiente] = useActionState(accionAmigoPorNombre, inicial);
  return (
    <form action={accion} className="flex flex-col gap-3">
      {estado.error && (
        <p role="alert" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-[color:var(--live,#FF8A7A)]">
          {estado.error}
        </p>
      )}
      {estado.aviso && (
        <p role="status" className="rounded-[10px] border border-line bg-bg px-3 py-2 text-sm text-acc">
          {estado.aviso}
        </p>
      )}
      <div className="flex gap-2">
        <input
          name="usuario"
          type="text"
          maxLength={USUARIO_MAX + 1}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-label="Usuario de tu amigo"
          placeholder="Usuario de tu amigo"
          className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3 text-base md:text-sm"
        />
        <button type="submit" disabled={pendiente} className="h-11 shrink-0 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg disabled:opacity-60">
          {pendiente ? "Enviando…" : "Agregar"}
        </button>
      </div>
    </form>
  );
}

import { accionDesafiar } from "@/lib/amigos/acciones";
import { TIPOS_DESAFIO } from "@/lib/duelos/reglas";

/** Elegir el tipo de desafío y mandárselo a un amigo. */
export function FormDesafiar({ usuarioId, volver, id }: { usuarioId: number; volver: string; id: string }) {
  return (
    <form action={accionDesafiar} className="flex flex-wrap gap-2">
      <input type="hidden" name="usuarioId" value={usuarioId} />
      <input type="hidden" name="volver" value={volver} />
      <select
        name="tipo"
        defaultValue="escudos"
        aria-label="Tipo de desafío"
        id={id}
        className="h-10 min-w-0 rounded-[10px] border border-line bg-bg px-2 text-base md:text-sm"
      >
        {TIPOS_DESAFIO.map((t) => (
          <option key={t.id} value={t.id}>
            {t.nombre}
          </option>
        ))}
      </select>
      <button type="submit" className="h-10 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
        Desafiar
      </button>
    </form>
  );
}

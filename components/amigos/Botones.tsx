import {
  accionAceptarAmistad,
  accionDesafiar,
  accionPedirAmistad,
  accionQuitarAmistad,
} from "@/lib/amigos/acciones";
import type { Relacion } from "@/lib/amigos/amigos";

const primario = "flex h-11 items-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg";
const secundario = "flex h-11 items-center rounded-[10px] border border-line px-4 text-sm hover:text-acc";

function Campos({ usuarioId, volver }: { usuarioId: number; volver: string }) {
  return (
    <>
      <input type="hidden" name="usuarioId" value={usuarioId} />
      <input type="hidden" name="volver" value={volver} />
    </>
  );
}

/** Los botones que corresponden según la relación entre dos personas. */
export function BotonesAmistad({ relacion, usuarioId, volver }: { relacion: Relacion; usuarioId: number; volver: string }) {
  if (relacion === "yo") return null;
  return (
    <div className="flex flex-wrap gap-2">
      {relacion === "ninguna" && (
        <form action={accionPedirAmistad}>
          <Campos usuarioId={usuarioId} volver={volver} />
          <button type="submit" className={primario}>Agregar amigo</button>
        </form>
      )}
      {relacion === "enviada" && (
        <>
          <span className="flex h-11 items-center text-sm text-mut">Solicitud enviada</span>
          <form action={accionQuitarAmistad}>
            <Campos usuarioId={usuarioId} volver={volver} />
            <button type="submit" className={secundario}>Cancelar solicitud</button>
          </form>
        </>
      )}
      {relacion === "recibida" && (
        <>
          <form action={accionAceptarAmistad}>
            <Campos usuarioId={usuarioId} volver={volver} />
            <button type="submit" className={primario}>Aceptar solicitud</button>
          </form>
          <form action={accionQuitarAmistad}>
            <Campos usuarioId={usuarioId} volver={volver} />
            <button type="submit" className={secundario}>Rechazar</button>
          </form>
        </>
      )}
      {relacion === "amigos" && (
        <>
          <form action={accionDesafiar}>
            <Campos usuarioId={usuarioId} volver={volver} />
            <button type="submit" className={primario}>Desafiar</button>
          </form>
          <form action={accionQuitarAmistad}>
            <Campos usuarioId={usuarioId} volver={volver} />
            <button type="submit" className={secundario}>Quitar amigo</button>
          </form>
        </>
      )}
    </div>
  );
}

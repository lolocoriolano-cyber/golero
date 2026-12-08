import Link from "next/link";
import { BotonesAmistad } from "@/components/amigos/Botones";
import { FormAmigo } from "@/components/amigos/FormAmigo";
import { Card, Escudo, PageTitle } from "@/components/ui";
import { accionDesafiar, accionQuitarAmistad } from "@/lib/amigos/acciones";
import { buscarUsuarios, misAmigos, relacionCon } from "@/lib/amigos/amigos";
import { usuarioActual } from "@/lib/cuentas/sesion";

export const metadata = { title: "Mis amigos", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string | string[]; aviso?: string | string[] }> }) {
  const { q, aviso } = await searchParams;
  const yo = await usuarioActual();

  if (!yo) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
        <PageTitle>Mis amigos</PageTitle>
        <Card>
          <p className="mb-4 text-sm text-mut">Con una cuenta podés agregar amigos y desafiarlos a adivinar escudos en vivo.</p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/registro" className="flex h-11 flex-1 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Crear una cuenta</Link>
            <Link href="/ingresar?volverA=/amigos" className="flex h-11 flex-1 items-center justify-center rounded-[10px] border border-line px-4 text-sm hover:text-acc">Ya tengo cuenta</Link>
          </div>
        </Card>
      </div>
    );
  }

  if (!yo.username) {
    return (
      <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
        <PageTitle>Mis amigos</PageTitle>
        <Card>
          <p className="mb-4 text-sm text-mut">Antes de agregar amigos elegí tu usuario: es con el que te van a encontrar.</p>
          <Link href="/cuenta" className="flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Elegir mi usuario</Link>
        </Card>
      </div>
    );
  }

  const busqueda = (Array.isArray(q) ? q[0] : q ?? "").trim().slice(0, 20);
  const mensaje = Array.isArray(aviso) ? aviso[0] : aviso;
  const [{ amigos, recibidas, enviadas }, encontrados] = await Promise.all([misAmigos(yo.id), busqueda ? buscarUsuarios(busqueda, yo.id) : Promise.resolve([])]);
  const relaciones = await Promise.all(encontrados.map((e) => relacionCon(yo.id, e.id)));

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>Mis amigos</PageTitle>
      {mensaje && (
        <p role="status" className="rounded-[10px] border border-line bg-card px-3 py-2 text-sm text-acc">
          {mensaje}
        </p>
      )}

      <Card title="Agregar un amigo">
        <FormAmigo />
        <form action="/amigos" role="search" className="mt-4 flex gap-2">
          <input
            name="q"
            type="search"
            defaultValue={busqueda}
            autoCapitalize="none"
            aria-label="Buscar usuarios"
            placeholder="O buscá usuarios por las primeras letras"
            className="h-11 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3 text-base md:text-sm"
          />
          <button type="submit" className="h-11 shrink-0 rounded-[10px] border border-line px-4 text-sm hover:text-acc">Buscar</button>
        </form>
        {busqueda && (
          <ul className="mt-3 flex flex-col">
            {encontrados.length === 0 && <li className="py-2 text-sm text-mut">No hay usuarios que empiecen con «{busqueda}».</li>}
            {encontrados.map((e, i) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                <Link href={`/perfil/${e.usuario}`} className="hover:text-acc">@{e.usuario}</Link>
                <BotonesAmistad relacion={relaciones[i]} usuarioId={e.id} volver={`/amigos?q=${encodeURIComponent(busqueda)}`} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      {recibidas.length > 0 && (
        <Card title={`Solicitudes recibidas (${recibidas.length})`}>
          <ul className="flex flex-col">
            {recibidas.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                <Link href={`/perfil/${p.usuario}`} className="hover:text-acc">@{p.usuario}</Link>
                <BotonesAmistad relacion="recibida" usuarioId={p.id} volver="/amigos" />
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title={`Amigos (${amigos.length})`}>
        {amigos.length === 0 ? (
          <p className="text-sm text-mut">Todavía no tenés amigos agregados. Pasales tu usuario: <strong className="font-semibold text-ink">@{yo.username}</strong>.</p>
        ) : (
          <ul className="flex flex-col">
            {amigos.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                <Link href={`/perfil/${p.usuario}`} className="flex min-w-0 items-center gap-2 hover:text-acc">
                  <Escudo src={p.escudo} alt="" size={18} />
                  <span className="truncate">@{p.usuario}</span>
                </Link>
                <div className="flex gap-2">
                  <form action={accionDesafiar}>
                    <input type="hidden" name="usuarioId" value={p.id} />
                    <input type="hidden" name="volver" value="/amigos" />
                    <button type="submit" className="h-10 rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">Desafiar</button>
                  </form>
                  <form action={accionQuitarAmistad}>
                    <input type="hidden" name="usuarioId" value={p.id} />
                    <input type="hidden" name="volver" value="/amigos" />
                    <button type="submit" className="h-10 rounded-[10px] border border-line px-3 text-sm text-mut hover:text-acc">Quitar</button>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {enviadas.length > 0 && (
        <Card title="Solicitudes enviadas">
          <ul className="flex flex-col">
            {enviadas.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                <Link href={`/perfil/${p.usuario}`} className="hover:text-acc">@{p.usuario}</Link>
                <BotonesAmistad relacion="enviada" usuarioId={p.id} volver="/amigos" />
              </li>
            ))}
          </ul>
        </Card>
      )}
      <p className="text-xs text-mut">
        Tu perfil público: <Link href={`/perfil/${yo.username}`} className="text-acc">@{yo.username}</Link>. Muestra tu usuario, tu equipo, tus puntajes y tus desafíos.
      </p>
    </div>
  );
}

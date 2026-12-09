import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonesAmistad } from "@/components/amigos/Botones";
import { Card, Escudo, PageTitle, TZ } from "@/components/ui";
import { datosDePerfil, relacionCon, usuarioPorNombre } from "@/lib/amigos/amigos";
import { usuarioActual } from "@/lib/cuentas/sesion";
import { db } from "@/lib/db";
import { teams } from "@/lib/db/schema";
import { JUEGOS_OPCIONES } from "@/lib/juegos/opciones-reglas";
import { eq } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ usuario: string }> }) {
  const { usuario } = await params;
  return { title: `@${usuario}`, robots: { index: false } };
}

const fechaFmt = new Intl.DateTimeFormat("es-AR", { month: "long", year: "numeric", timeZone: TZ });
const NOMBRES: Record<string, string> = { resultado: "Adiviná el resultado", ...Object.fromEntries(JUEGOS_OPCIONES.map((j) => [j.id, j.nombre])) };

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ usuario: string }>;
  searchParams: Promise<{ aviso?: string | string[] }>;
}) {
  const { usuario } = await params;
  const { aviso } = await searchParams;
  const perfil = await usuarioPorNombre(decodeURIComponent(usuario));
  if (!perfil || !perfil.username) notFound();

  const yo = await usuarioActual();
  const [datos, relacion, equipo] = await Promise.all([
    datosDePerfil(perfil.id),
    yo ? relacionCon(yo.id, perfil.id) : Promise.resolve(null),
    perfil.equipoId
      ? db.select({ id: teams.id, name: teams.name, logoUrl: teams.logoUrl }).from(teams).where(eq(teams.id, perfil.equipoId)).then((f) => f[0] ?? null)
      : Promise.resolve(null),
  ]);
  const mensaje = Array.isArray(aviso) ? aviso[0] : aviso;
  const volver = `/perfil/${perfil.username}`;
  const { duelos } = datos;

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4">
      <PageTitle>@{perfil.username}</PageTitle>
      {mensaje && (
        <p role="status" className="rounded-[10px] border border-line bg-card px-3 py-2 text-sm text-acc">
          {mensaje}
        </p>
      )}

      <Card>
        <dl className="flex flex-col gap-2 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-mut">Hincha de</dt>
            <dd className="min-w-0">
              {equipo ? (
                <Link href={`/equipos/${equipo.id}`} className="flex items-center gap-2 hover:text-acc">
                  <Escudo src={equipo.logoUrl} alt={equipo.name} size={18} />
                  <span className="truncate">{equipo.name}</span>
                </Link>
              ) : (
                <span className="text-mut">—</span>
              )}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-mut">En Golero desde</dt>
            <dd>{fechaFmt.format(perfil.createdAt)}</dd>
          </div>
        </dl>
        <div className="mt-4">
          {!yo ? (
            <Link href={`/ingresar?volverA=${encodeURIComponent(volver)}`} className="flex h-11 items-center justify-center rounded-[10px] bg-acc px-4 text-sm font-semibold text-bg">
              Ingresá para agregarlo de amigo
            </Link>
          ) : !yo.username ? (
            <p className="text-sm text-mut">
              Para agregar amigos primero elegí tu usuario en{" "}
              <Link href="/cuenta" className="text-acc underline">Mi cuenta</Link>.
            </p>
          ) : relacion === "yo" ? (
            <div className="flex flex-wrap gap-2 text-sm">
              <Link href="/amigos" className="flex h-11 items-center rounded-[10px] bg-acc px-4 font-semibold text-bg">Mis amigos</Link>
              <Link href="/cuenta" className="flex h-11 items-center rounded-[10px] border border-line px-4 hover:text-acc">Cambiar mi usuario</Link>
            </div>
          ) : (
            <BotonesAmistad relacion={relacion ?? "ninguna"} usuarioId={perfil.id} volver={volver} />
          )}
        </div>
      </Card>

      <Card title="Desafíos con amigos">
        {duelos.total === 0 ? (
          <p className="text-sm text-mut">Todavía no jugó ningún desafío.</p>
        ) : (
          <>
            <p className="text-sm">
              <strong className="font-semibold">{duelos.ganados}</strong> ganados ·{" "}
              <strong className="font-semibold">{duelos.empatados}</strong> empatados ·{" "}
              <strong className="font-semibold">{duelos.perdidos}</strong> perdidos
            </p>
            <ul className="mt-3 flex flex-col">
              {datos.recientes.map((d) => (
                <li key={d.id} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                  <span className="truncate">
                    {d.resultado === "ganó" ? "Ganó" : d.resultado === "perdió" ? "Perdió" : "Empató"} contra{" "}
                    <Link href={`/perfil/${d.rival}`} className="hover:text-acc">@{d.rival}</Link>
                  </span>
                  <span className="shrink-0 tabular-nums text-mut">{d.yo} – {d.el}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>

      <Card title="Minijuegos">
        {datos.puntajes.filter((p) => NOMBRES[p.juego]).length === 0 ? (
          <p className="text-sm text-mut">Todavía no jugó minijuegos.</p>
        ) : (
          <ul className="flex flex-col">
            {datos.puntajes.filter((p) => NOMBRES[p.juego]).map((p) => (
              <li key={p.juego} className="flex items-center justify-between gap-2 border-b border-line py-2 text-sm last:border-0">
                <span className="truncate">{NOMBRES[p.juego]}</span>
                <span className="shrink-0 tabular-nums text-mut">
                  {p.elo} puntos · {p.aciertos}/{p.jugadas} aciertos
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

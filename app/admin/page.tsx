import Link from "next/link";
import { notFound } from "next/navigation";
import { BotonesTareas, FormFichas } from "@/components/admin/FormsAdmin";
import { Card, PageTitle } from "@/components/ui";
import { adminActual } from "@/lib/admin";
import { cuentas, erroresRecientes, estadoCompeticiones, porTarea, resumen } from "@/lib/admin-datos";

export const metadata = { title: "Administración", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const fecha = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
const f = (d: Date | string | null | undefined) => (d ? fecha.format(new Date(d)) : "—");
const n = (v: unknown) => Number(v ?? 0).toLocaleString("es-AR");

function Dato({ titulo, valor, detalle }: { titulo: string; valor: string; detalle?: string }) {
  return (
    <div className="rounded-[12px] border border-line bg-bg p-3">
      <p className="text-xs text-mut">{titulo}</p>
      <p className="font-display text-2xl font-bold tabular-nums">{valor}</p>
      {detalle && <p className="text-xs text-mut">{detalle}</p>}
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  // A quien no es administrador se le muestra «no existe», no «prohibido».
  if (!(await adminActual())) notFound();
  const { q = "" } = await searchParams;

  const [r, tareas, errores, lista, comps] = await Promise.all([
    resumen(),
    porTarea(),
    erroresRecientes(),
    cuentas(q),
    estadoCompeticiones(),
  ]);
  const usadas = Number(r.api?.usadas ?? 0);
  const limite = Number(r.api?.limite ?? 0);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Administración</PageTitle>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Dato titulo="Cuentas" valor={n(r.usuarios?.total)} detalle={`${n(r.usuarios?.hoy)} hoy · ${n(r.usuarios?.semana)} en 7 días`} />
        <Dato titulo="Activas (7 días)" valor={n(r.usuarios?.activos)} detalle={`${n(r.usuarios?.conUsuario)} con usuario público`} />
        <Dato titulo="Consultas API hoy" valor={`${n(usadas)} / ${n(limite)}`} detalle={limite ? `${Math.round((usadas / limite) * 100)}% del plan` : undefined} />
        <Dato titulo="Partidos" valor={n(r.partidos?.total)} detalle={`${n(r.partidos?.terminados)} terminados · ${n(r.partidos?.enVivo)} en vivo`} />
        <Dato titulo="Con estadísticas" valor={n(r.partidos?.conEstadisticas)} />
        <Dato titulo="Competiciones" valor={n(r.competiciones?.total)} detalle={`${n(r.competiciones?.conTabla)} con tabla · ${n(r.competiciones?.conLogo)} con logo`} />
        <Dato titulo="Noticias" valor={n(r.noticias?.total)} detalle={`última carga ${f(r.noticias?.ultima)}`} />
      </div>

      <Card title="Correr una tarea ahora">
        <p className="mb-3 text-xs text-mut">Hace lo mismo que el cron, al instante. Las que usan la API gastan consultas del plan.</p>
        <BotonesTareas />
      </Card>

      <Card title="Consultas por tarea (últimas 24 h)">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-mut">
              <th className="py-1 font-medium">Tarea</th>
              <th className="py-1 text-right font-medium">Vueltas</th>
              <th className="py-1 text-right font-medium">Consultas</th>
              <th className="py-1 text-right font-medium">Fallas</th>
              <th className="hidden py-1 text-right font-medium sm:table-cell">Última</th>
            </tr>
          </thead>
          <tbody>
            {tareas.map((t) => (
              <tr key={t.task} className="border-t border-line">
                <td className="py-1.5">{t.task}</td>
                <td className="py-1.5 text-right tabular-nums">{n(t.corridas)}</td>
                <td className="py-1.5 text-right tabular-nums">{n(t.consultas)}</td>
                <td className={`py-1.5 text-right tabular-nums ${Number(t.fallidas) > 0 ? "text-[color:var(--live,#FF8A7A)]" : ""}`}>{n(t.fallidas)}</td>
                <td className="hidden py-1.5 text-right text-xs text-mut sm:table-cell">{f(t.ultima)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      {errores.length > 0 && (
        <Card title="Últimos errores">
          <ul className="flex flex-col gap-2 text-xs">
            {errores.map((e, i) => (
              <li key={i} className="border-b border-line pb-2 last:border-0">
                <span className="font-semibold">{e.task}</span> <span className="text-mut">{f(e.startedAt)}</span>
                <p className="mt-0.5 break-words text-mut">{(e.message ?? "").slice(0, 300)}</p>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Cuentas">
        <form className="mb-3 flex gap-2">
          <input name="q" defaultValue={q} placeholder="Buscar por correo, usuario o nombre" className="h-10 min-w-0 flex-1 rounded-[10px] border border-line bg-bg px-3 text-sm" />
          <button className="h-10 rounded-[10px] border border-line px-4 text-sm hover:text-acc">Buscar</button>
        </form>
        {lista.length === 0 ? (
          <p className="text-sm text-mut">No hay cuentas que coincidan.</p>
        ) : (
          <ul className="flex flex-col">
            {lista.map((u) => (
              <li key={u.id} className="flex flex-col gap-2 border-b border-line py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 text-sm">
                  <p className="truncate font-medium">{u.email}</p>
                  <p className="text-xs text-mut">
                    {u.username ? (
                      <Link href={`/perfil/${u.username}`} className="text-acc hover:underline">@{u.username}</Link>
                    ) : (
                      "sin usuario"
                    )}
                    {u.displayName ? ` · ${u.displayName}` : ""} · {n(u.fichas)} fichas · {u.equipo ?? "sin equipo"}
                  </p>
                  <p className="text-xs text-mut">Creada {f(u.createdAt)} · último ingreso {f(u.lastLoginAt)}</p>
                </div>
                <FormFichas id={u.id} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Competiciones">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-mut">
                <th className="py-1 font-medium">Competición</th>
                <th className="py-1 text-right font-medium">Temporada</th>
                <th className="py-1 text-right font-medium">Tabla</th>
                <th className="py-1 text-right font-medium">Partidos</th>
                <th className="py-1 text-right font-medium">Jugados</th>
              </tr>
            </thead>
            <tbody>
              {comps.map((c) => (
                <tr key={c.slug} className="border-t border-line">
                  <td className="py-1.5">
                    <Link href={`/ligas/${c.slug}`} className="hover:text-acc">{c.name}</Link>
                  </td>
                  <td className="py-1.5 text-right tabular-nums">{c.season ?? "—"}</td>
                  <td className={`py-1.5 text-right tabular-nums ${Number(c.filas) === 0 ? "text-mut" : ""}`}>{n(c.filas)}</td>
                  <td className="py-1.5 text-right tabular-nums">{n(c.partidos)}</td>
                  <td className="py-1.5 text-right tabular-nums">{n(c.terminados)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

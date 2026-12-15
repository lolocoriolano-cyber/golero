import Link from "next/link";
import { estadoInstagram } from "@/lib/instagram/publicar";
import { notFound } from "next/navigation";
import { BotonesTareas, BotonPruebaInstagram, FormFichas } from "@/components/admin/FormsAdmin";
import { Card, PageTitle } from "@/components/ui";
import { adminActual } from "@/lib/admin";
import { MINUTOS_CONECTADO, RPM_MAX, RPM_MIN, visitas } from "@/lib/visitas";
import { cuentas, erroresRecientes, estadoCompeticiones, porTarea, resumen } from "@/lib/admin-datos";

export const metadata = { title: "Administración", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

const fecha = new Intl.DateTimeFormat("es-AR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
const f = (d: Date | string | null | undefined) => (d ? fecha.format(new Date(d)) : "—");
const n = (v: unknown) => Number(v ?? 0).toLocaleString("es-AR");
const usd = (v: number) => `US$ ${v.toLocaleString("es-AR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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

  const [r, tareas, errores, lista, comps, v] = await Promise.all([
    resumen(),
    porTarea(),
    erroresRecientes(),
    cuentas(q),
    estadoCompeticiones(),
    visitas().catch(() => null),
  ]);
  const ig = await estadoInstagram().catch(() => null);
  const hace = (d: Date | string) => {
    const s = Math.max(0, Math.round((Date.now() - new Date(d).getTime()) / 1000));
    return s < 60 ? `hace ${s} s` : `hace ${Math.round(s / 60)} min`;
  };
  const dur = (a: Date | string, b: Date | string) => {
    const m = Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
    return m < 1 ? "recién" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
  };
  const usadas = Number(r.api?.usadas ?? 0);
  const limite = Number(r.api?.limite ?? 0);

  return (
    <div className="flex flex-col gap-4">
      <PageTitle>Administración</PageTitle>

      {v ? (
        <Card title={`Conectados ahora (${n(v.conectados.length)})`}>
          <div className="mb-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <Dato titulo="Conectados ahora" valor={n(v.conectados.length)} detalle={`con la página abierta en los últimos ${MINUTOS_CONECTADO} min`} />
            <Dato titulo="Visitantes hoy" valor={n(v.hoy)} detalle={`${n(v.paginasHoy)} páginas vistas`} />
            <Dato titulo="Ayer" valor={n(v.ayer)} />
            <Dato titulo="Últimos 7 días" valor={n(v.semana)} />
          </div>
          <div className="mb-3 grid grid-cols-1 gap-3 md:grid-cols-3">
            <Dato titulo="Visitantes en el último mes" valor={n(v.mes)} detalle="personas distintas en 30 días" />
            <Dato
              titulo="Páginas vistas en el último mes"
              valor={n(v.paginasMes)}
              detalle={v.diasMes < 30 ? `en ${n(v.diasMes)} ${v.diasMes === 1 ? "día" : "días"} con datos` : "en 30 días"}
            />
            <Dato
              titulo="Dinero potencial (AdSense)"
              valor={`${usd((v.paginasMes * RPM_MIN) / 1000)} – ${usd((v.paginasMes * RPM_MAX) / 1000)}`}
              detalle={
                (v.diasMes > 0 && v.diasMes < 30
                  ? `a este ritmo, ${usd((v.paginasMes / v.diasMes) * 30 * RPM_MIN / 1000)} – ${usd((v.paginasMes / v.diasMes) * 30 * RPM_MAX / 1000)} por mes · `
                  : "") + `estimado con RPM de US$ ${RPM_MIN} a ${RPM_MAX}, no es lo que paga AdSense`
              }
            />
          </div>
          {v.conectados.length === 0 ? (
            <p className="text-sm text-mut">Nadie conectado en este momento.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-mut">
                    <th className="py-1 pr-3 font-normal">Quién</th>
                    <th className="py-1 pr-3 font-normal">Está en</th>
                    <th className="py-1 pr-3 font-normal">Dispositivo</th>
                    <th className="py-1 pr-3 font-normal">Páginas</th>
                    <th className="py-1 pr-3 font-normal">Tiempo</th>
                    <th className="py-1 font-normal">Última señal</th>
                  </tr>
                </thead>
                <tbody>
                  {v.conectados.map((c, i) => (
                    <tr key={i} className="border-t border-line">
                      <td className="py-1.5 pr-3">{c.usuario ?? <span className="text-mut">Visitante</span>}</td>
                      <td className="max-w-[220px] truncate py-1.5 pr-3">
                        {c.path ? <Link href={c.path} className="text-acc hover:underline">{c.path}</Link> : "—"}
                      </td>
                      <td className="py-1.5 pr-3 text-mut">{c.device ?? "—"}</td>
                      <td className="py-1.5 pr-3 tabular-nums">{n(c.pages)}</td>
                      <td className="py-1.5 pr-3 text-mut">{dur(c.firstAt, c.lastAt)}</td>
                      <td className="py-1.5 text-mut">{hace(c.lastAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div className="mt-4 grid gap-4 md:grid-cols-2">
            <div>
              <p className="mb-1 text-xs font-semibold text-mut">Visitantes por día (14 días)</p>
              <table className="w-full text-sm">
                <tbody>
                  {v.porDia.map((d) => (
                    <tr key={d.day} className="border-t border-line">
                      <td className="py-1 pr-3">{d.day.split("-").reverse().slice(0, 2).join("/")}</td>
                      <td className="py-1 pr-3 tabular-nums">{n(d.visitantes)} visitantes</td>
                      <td className="py-1 pr-3 text-mut tabular-nums">{n(d.paginas)} páginas</td>
                      <td className="py-1 text-mut tabular-nums">{n(d.conCuenta)} con cuenta</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div>
              <p className="mb-1 text-xs font-semibold text-mut">Páginas más visitadas hoy</p>
              <table className="w-full text-sm">
                <tbody>
                  {v.paginas.map((p) => (
                    <tr key={p.path} className="border-t border-line">
                      <td className="max-w-[260px] truncate py-1 pr-3">
                        <Link href={p.path} className="text-acc hover:underline">{p.path}</Link>
                      </td>
                      <td className="py-1 text-right tabular-nums">{n(p.visitantes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <p className="mt-3 text-xs text-mut">
            Se cuenta desde que se agregó este contador. Cada navegador es un visitante (no se guarda la IP). Para ver gente nueva conectada, recargá la página.
          </p>
        </Card>
      ) : (
        <Card title="Conectados ahora"><p className="text-sm text-mut">Todavía no hay datos de visitas.</p></Card>
      )}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Dato titulo="Cuentas" valor={n(r.usuarios?.total)} detalle={`${n(r.usuarios?.hoy)} hoy · ${n(r.usuarios?.semana)} en 7 días`} />
        <Dato titulo="Activas (7 días)" valor={n(r.usuarios?.activos)} detalle={`${n(r.usuarios?.conUsuario)} con usuario público`} />
        <Dato titulo="Consultas API hoy" valor={`${n(usadas)} / ${n(limite)}`} detalle={limite ? `${Math.round((usadas / limite) * 100)}% del plan` : undefined} />
        <Dato titulo="Partidos" valor={n(r.partidos?.total)} detalle={`${n(r.partidos?.terminados)} terminados · ${n(r.partidos?.enVivo)} en vivo`} />
        <Dato titulo="Con estadísticas" valor={n(r.partidos?.conEstadisticas)} />
        <Dato titulo="Competiciones" valor={n(r.competiciones?.total)} detalle={`${n(r.competiciones?.conTabla)} con tabla · ${n(r.competiciones?.conLogo)} con logo`} />
        <Dato titulo="Noticias" valor={n(r.noticias?.total)} detalle={`última carga ${f(r.noticias?.ultima)}`} />
      </div>

      <Card title="Instagram automático">
        {!ig ? (
          <p className="text-sm text-mut">Todavía no hay datos (falta aplicar la migración).</p>
        ) : (
          <div className="flex flex-col gap-3 text-sm">
            <p className={ig.configurado ? "text-acc" : "text-mut"}>
              {ig.configurado
                ? `Activo (${ig.modo === "make" ? "por Make.com" : "API de Instagram"}) · ${n(ig.feed)}/${n(ig.maxFeed)} publicaciones${ig.modo === "make" ? "" : ` y ${n(ig.historias)}/${n(ig.maxHistorias)} historias`} en las últimas 24 h`
                : "Desactivado: falta MAKE_WEBHOOK_URL (o IG_USER_ID e IG_ACCESS_TOKEN) en las variables del hosting."}
            </p>
            {ig.configurado && <BotonPruebaInstagram />}
            <p className="text-xs text-mut">
              Vista previa de las imágenes:{" "}
              <a className="hover:text-acc underline" href="/ig/promo/0" target="_blank">promoción</a>
            </p>
            {ig.ultimas.length > 0 && (
              <ul className="flex flex-col gap-1 text-xs">
                {ig.ultimas.map((u) => (
                  <li key={u.clave} className="flex flex-wrap gap-2">
                    <span className="text-mut">{f(u.creado_el)}</span>
                    <span>{u.clave}</span>
                    {u.error ? <span className="text-red-400">{u.error}</span> : <span className="text-acc">publicada</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Card>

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
